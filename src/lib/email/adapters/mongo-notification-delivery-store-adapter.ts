import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import { createUnsubscribeToken } from '../unsubscribe';
import { deliveryFromDocument } from '../notification-service';
import { getEligibleRecipients } from '../recipient-eligibility';
import type { NotificationDeliveryStorePort } from '../ports/notification-delivery-store-port';
import type { EmailRecipient, NotificationDelivery } from '../types';

function isDuplicateKeyError(cause: unknown): boolean {
	return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 11000;
}

export class MongoNotificationDeliveryStoreAdapter implements NotificationDeliveryStorePort {
	private uniqueIndexReady: Promise<void> | undefined;

	private async ensureUniqueIndex(): Promise<void> {
		if (!this.uniqueIndexReady) {
			const collection = this.database.collection('emailNotifications');
			if (typeof collection.createIndex !== 'function') return;
			this.uniqueIndexReady = collection
				.createIndex({ eventKey: 1, recipientId: 1 }, { unique: true })
				.then(() => undefined);
		}
		await this.uniqueIndexReady;
	}
	constructor(
		private readonly database: Db,
		private readonly claimLeaseMs = 5 * 60 * 1000
	) {}

	async get(eventKey: string, recipientId: string): Promise<NotificationDelivery | null> {
		const document = await this.database.collection('emailNotifications').findOne({ eventKey, recipientId });
		return document ? deliveryFromDocument(document as Record<string, unknown>) : null;
	}

	async claim(eventKey: string, recipientId: string) {
		await this.ensureUniqueIndex();
		const now = new Date();
		const claimToken = randomUUID();
		const staleClaimedAt = new Date(now.getTime() - this.claimLeaseMs);
		try {
			const result = await this.database.collection('emailNotifications').updateOne(
				{
					eventKey,
					recipientId,
					$or: [
						{ status: { $exists: false } },
						{ status: 'failed' },
						{ status: 'sending', claimedAt: { $lt: staleClaimedAt } }
					]
				},
				{
					$set: { status: 'sending', claimToken, claimedAt: now, updatedAt: now },
					$setOnInsert: { eventKey, recipientId, createdAt: now }
				},
				{ upsert: true }
			);
			if (result.modifiedCount === 1 || result.upsertedCount === 1) return { status: 'claimed' as const, claimToken };
		} catch (cause) {
			if (!isDuplicateKeyError(cause)) throw cause;
		}

		const existing = await this.database.collection('emailNotifications').findOne({ eventKey, recipientId });
		return existing?.status === 'sent' ? { status: 'sent' as const } : { status: 'in-flight' as const };
	}

	async save(delivery: NotificationDelivery, claimToken?: string): Promise<boolean> {
		const filter = claimToken
			? { eventKey: delivery.eventKey, recipientId: delivery.recipientId, status: 'sending', claimToken }
			: { eventKey: delivery.eventKey, recipientId: delivery.recipientId, status: { $ne: 'sent' } };
		const update = {
			$set: { ...delivery, updatedAt: new Date() },
			...(claimToken ? { $unset: { claimToken: '', claimedAt: '' } } : {}),
			$setOnInsert: { createdAt: new Date() }
		};
		const result = await this.database.collection('emailNotifications').updateOne(filter, update, { upsert: !claimToken });
		return result.matchedCount === 1 || result.upsertedCount === 1;
	}
}

export async function loadEligibleRecipients(database: Db): Promise<EmailRecipient[]> {
	const accounts = await database.collection('accounts').find({
		active: { $ne: false },
		roles: 'participant',
		notificationOptIn: true
	}).toArray();
	const eligible = getEligibleRecipients(accounts as Array<Record<string, unknown>>);
	const accountById = new Map(accounts.map((account) => [String(account.id), account]));
	for (const recipient of eligible) {
		const account = accountById.get(recipient.id);
		if (recipient.unsubscribeToken || !account) continue;
		const token = createUnsubscribeToken();
		recipient.unsubscribeToken = token;
		await database.collection('accounts').updateOne(
			{ id: recipient.id },
			{ $set: { unsubscribeToken: token, updatedAt: new Date() } }
		);
	}
	return eligible;
}

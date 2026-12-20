import { describe, expect, it, vi } from 'vitest';
import { NotificationService } from './notification-service';
import type { EmailDeliveryPort } from './ports/email-delivery-port';
import type { NotificationDeliveryStorePort } from './ports/notification-delivery-store-port';
import type { EmailMessage, NotificationDelivery } from './types';
import { getEligibleRecipients } from './recipient-eligibility';

class MemoryDeliveryStore implements NotificationDeliveryStorePort {
	private readonly deliveries = new Map<string, NotificationDelivery>();
	private readonly claims = new Map<string, string>();

	async get(eventKey: string, recipientId: string): Promise<NotificationDelivery | null> {
		return this.deliveries.get(`${eventKey}:${recipientId}`) ?? null;
	}

	async claim(eventKey: string, recipientId: string): Promise<{ status: 'claimed'; claimToken: string } | { status: 'sent' | 'in-flight' }> {
		const key = `${eventKey}:${recipientId}`;
		if (this.deliveries.get(key)?.status === 'sent') return { status: 'sent' };
		if (this.claims.has(key)) return { status: 'in-flight' };
		const claimToken = `claim-${this.claims.size + 1}`;
		this.claims.set(key, claimToken);
		return { status: 'claimed', claimToken };
	}

	async save(delivery: NotificationDelivery, claimToken?: string): Promise<boolean> {
		const key = `${delivery.eventKey}:${delivery.recipientId}`;
		if (claimToken && this.claims.get(key) !== claimToken) return false;
		this.claims.delete(key);
		this.deliveries.set(key, delivery);
		return true;
	}
}

class FakeEmailDelivery implements EmailDeliveryPort {
	readonly messages: EmailMessage[] = [];
	failuresRemaining = 0;

	async send(message: EmailMessage): Promise<{ messageId: string }> {
		this.messages.push(message);
		if (this.failuresRemaining > 0) {
			this.failuresRemaining -= 1;
			throw new Error('temporary provider failure');
		}
		return { messageId: `message-${this.messages.length}` };
	}
}

const accounts = [
	{
		id: 'google-account',
		email: 'google@example.com',
		name: 'Google Participant',
		roles: ['participant'],
		active: true,
		notificationOptIn: true,
		providerIdentities: [{ provider: 'google', providerId: 'google-1' }],
		unsubscribeToken: 'google-token'
	},
	{
		id: 'proton-account',
		email: 'proton@example.com',
		name: 'Proton Participant',
		roles: ['participant'],
		active: true,
		notificationOptIn: true,
		providerIdentities: [{ provider: 'proton', providerId: 'proton-1' }],
		unsubscribeToken: 'proton-token'
	},
	{
		id: 'custom-account',
		email: 'custom@example.com',
		roles: ['participant'],
		active: true,
		notificationOptIn: true,
		providerIdentities: [{ provider: 'configured-custom', providerId: 'custom-1' }],
		unsubscribeToken: 'custom-token'
	},
	{
		id: 'verified-without-consent',
		email: 'verified@example.com',
		roles: ['participant'],
		active: true,
		notificationOptIn: false,
		providerIdentities: [{ provider: 'google', providerId: 'google-2' }],
		unsubscribeToken: 'no-consent-token'
	},
	{
		id: 'inactive',
		email: 'inactive@example.com',
		roles: ['participant'],
		active: false,
		notificationOptIn: true,
		providerIdentities: [{ provider: 'google', providerId: 'google-3' }],
		unsubscribeToken: 'inactive-token'
	},
	{
		id: 'non-oauth',
		email: 'non-oauth@example.com',
		roles: ['participant'],
		active: true,
		notificationOptIn: true,
		unsubscribeToken: 'non-oauth-token'
	}
];

describe('notification recipient eligibility', () => {
	it('requires active participant accounts and explicit opt-in, including legacy accounts without provider identities', () => {
		const eligible = getEligibleRecipients(accounts);

		expect(eligible.map((recipient) => recipient.id)).toEqual([
			'google-account',
			'proton-account',
			'custom-account',
			'non-oauth'
		]);
	});
});

describe('NotificationService', () => {
	it('delivers one publication event once and skips a duplicate event delivery', async () => {
		const provider = new FakeEmailDelivery();
		const service = new NotificationService(provider, new MemoryDeliveryStore(), { appBaseUrl: 'https://survey.example' });
		const recipients = getEligibleRecipients(accounts);

		const first = await service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA');
		const duplicate = await service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA');

		expect(first.every((result) => result.status === 'sent')).toBe(true);
		expect(duplicate.every((result) => result.status === 'skipped')).toBe(true);
		expect(provider.messages).toHaveLength(4);
		expect(provider.messages[0]?.html).toContain('/unsubscribe?token=google-token');
	});

	it('retries a transient provider failure and records the successful delivery', async () => {
		const provider = new FakeEmailDelivery();
		provider.failuresRemaining = 1;
		const service = new NotificationService(provider, new MemoryDeliveryStore(), { maxAttempts: 2 });
		const recipients = getEligibleRecipients([accounts[0]!]);

		const results = await service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA');

		expect(results).toMatchObject([{ recipientId: 'google-account', status: 'sent' }]);
		expect(provider.messages).toHaveLength(2);
	});

	it('leaves failed delivery retryable on a later explicit attempt', async () => {
		const provider = new FakeEmailDelivery();
		provider.failuresRemaining = 2;
		const store = new MemoryDeliveryStore();
		const service = new NotificationService(provider, store, { maxAttempts: 2 });
		const recipients = getEligibleRecipients([accounts[0]!]);

		await expect(service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA')).resolves.toMatchObject([
			{ recipientId: 'google-account', status: 'failed' }
		]);
		provider.failuresRemaining = 0;

		await expect(service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA')).resolves.toMatchObject([
			{ recipientId: 'google-account', status: 'sent' }
		]);
		expect(provider.messages).toHaveLength(3);
	});

	it('rechecks notification opt-in before every provider attempt', async () => {
		const provider = new FakeEmailDelivery();
		provider.failuresRemaining = 1;
		const consent = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
		const service = new NotificationService(provider, new MemoryDeliveryStore(), {
			maxAttempts: 2,
			isRecipientOptedIn: consent
		} as never);
		const recipients = getEligibleRecipients([accounts[0]!]);

		const results = await service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA');

		expect(consent).toHaveBeenCalledTimes(2);
		expect(provider.messages).toHaveLength(1);
		expect(results).toMatchObject([{ recipientId: 'google-account', status: 'skipped' }]);
	});

	it('claims a delivery before sending so concurrent publication retries cannot duplicate mail', async () => {
		const provider = new FakeEmailDelivery();
		const store = new MemoryDeliveryStore();
		const service = new NotificationService(provider, store);
		const recipients = getEligibleRecipients([accounts[0]!]);

		const [first, second] = await Promise.all([
			service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA'),
			service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA')
		]);

		expect(provider.messages).toHaveLength(1);
		expect([first[0]?.status, second[0]?.status].sort()).toEqual(['sent', 'skipped']);
	});

	it('does not blindly retry an ambiguous provider failure', async () => {
		let attempts = 0;
		const provider: EmailDeliveryPort = {
			send: async () => {
				attempts += 1;
				throw Object.assign(new Error('connection lost after request'), { ambiguous: true });
			}
		};
		const service = new NotificationService(provider, new MemoryDeliveryStore(), { maxAttempts: 2 });
		const recipients = getEligibleRecipients([accounts[0]!]);

		const results = await service.sendSurveyLaunchNotifications(recipients, 'main-survey:v1', 'State of SA');

		expect(attempts).toBe(1);
		expect(results).toMatchObject([{ recipientId: 'google-account', status: 'failed' }]);
	});
});

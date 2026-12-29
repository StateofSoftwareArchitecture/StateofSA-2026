import { describe, expect, it, vi } from 'vitest';
import type { Db } from 'mongodb';
import type { EmailDeliveryPort } from '../email/ports/email-delivery-port';
import {
	SurveyPreviewInviteService,
	expiryForSurveyPreviewInvite,
	hashSurveyPreviewInviteToken,
	normalizeSurveyPreviewInviteEmails,
	surveyPreviewInviteExpiryPresets
} from './survey-preview-invites';

type InviteDocument = Record<string, unknown>;
type FakeEmailDelivery = EmailDeliveryPort & { send: ReturnType<typeof vi.fn> };

function createDatabase(seed: InviteDocument[] = []) {
	const documents = [...seed];
	const createIndex = vi.fn(async () => 'index');
	const collection = {
		createIndex,
		insertOne: vi.fn(async (document: InviteDocument) => {
			documents.push(document);
			return { acknowledged: true, insertedId: document.id };
		}),
		findOne: vi.fn(async (filter: InviteDocument) => documents.find((document) =>
			Object.entries(filter).every(([key, value]) => document[key] === value)
		) ?? null)
	};
	const database = { collection: vi.fn(() => collection) } as unknown as Db;
	return { database, documents, collection };
}

function createEmailDelivery(send: EmailDeliveryPort['send'] = async () => ({ messageId: 'message-1' })): FakeEmailDelivery {
	return { send: vi.fn(send) } as FakeEmailDelivery;
}

const now = new Date('2026-12-21T12:00:00.000Z');

describe('survey preview invite helpers', () => {
	it('normalizes, deduplicates, and rejects malformed addresses', () => {
		expect(normalizeSurveyPreviewInviteEmails([' Alice@Example.com ', 'alice@example.com', 'bob@example.com'])).toEqual([
			'alice@example.com',
			'bob@example.com'
		]);
		expect(() => normalizeSurveyPreviewInviteEmails('alice@example.com')).toThrow();
		expect(() => normalizeSurveyPreviewInviteEmails(['not-an-email'])).toThrow();
	});

	it('hashes tokens deterministically and applies exact preset durations', () => {
		expect(hashSurveyPreviewInviteToken('opaque-token')).toBe(
			'84d3f23da9b5f51b3269566eff05d3fb23607eeef89567f9cd280b90ca0dbc5c'
		);
		expect(expiryForSurveyPreviewInvite('1h', now).toISOString()).toBe('2026-12-21T13:00:00.000Z');
		expect(expiryForSurveyPreviewInvite('7d', now).getTime()).toBe(now.getTime() + surveyPreviewInviteExpiryPresets['7d']);
		expect(() => expiryForSurveyPreviewInvite('2h', now)).toThrow();
		expect(() => expiryForSurveyPreviewInvite('__proto__', now)).toThrow();
	});
});

describe('SurveyPreviewInviteService', () => {
	it('persists one hashed invite per normalized email and sends unique URLs', async () => {
		const { database, documents, collection } = createDatabase();
		const emailDelivery = createEmailDelivery();
		const service = new SurveyPreviewInviteService(database, emailDelivery, 'https://example.test');

		const results = await service.createInvites([' Alice@Example.com ', 'alice@example.com', 'BOB@example.com'], '1d', now);

		expect(results).toHaveLength(2);
		expect(results.map((result) => result.email)).toEqual(['alice@example.com', 'bob@example.com']);
		expect(new Set(results.map((result) => result.url)).size).toBe(2);
		expect(results.every((result) => result.delivery === 'sent')).toBe(true);
		expect(documents).toHaveLength(2);
		expect(documents.every((document) => !JSON.stringify(document).includes('invite='))).toBe(true);
		expect(documents.every((document) => typeof document.tokenHash === 'string' && !String(document.tokenHash).includes('opaque'))).toBe(true);
		expect(emailDelivery.send).toHaveBeenCalledTimes(2);
		expect(collection.createIndex).toHaveBeenCalledWith({ tokenHash: 1 }, { unique: true });
		expect(collection.createIndex).toHaveBeenCalledWith({ expiresAt: 1 }, { expireAfterSeconds: 0 });
	});

	it('reports failed and unavailable delivery without losing persisted links', async () => {
		const failed = createEmailDelivery(async () => { throw new Error('provider secret should not leak'); });
		const failedDatabase = createDatabase();
		const failedResults = await new SurveyPreviewInviteService(failedDatabase.database, failed, 'https://example.test').createInvites(['a@example.com'], '1h', now);
		expect(failedResults[0]).toMatchObject({ email: 'a@example.com', delivery: 'failed' });
		expect(failedResults[0]?.error).toBe('Email delivery failed');
		expect(failedDatabase.documents).toHaveLength(1);

		const unavailableDatabase = createDatabase();
		const unavailableResults = await new SurveyPreviewInviteService(unavailableDatabase.database, null, 'https://example.test').createInvites(['b@example.com'], '1h', now);
		expect(unavailableResults[0]).toMatchObject({ email: 'b@example.com', delivery: 'unavailable' });
		expect(unavailableDatabase.documents).toHaveLength(1);
	});

	it('resolves valid invites only before the exact expiry boundary', async () => {
		const rawToken = 'invite-token';
		const expiry = new Date(now.getTime() + surveyPreviewInviteExpiryPresets['1h']);
		const { database } = createDatabase([{
			id: 'invite-1',
			surveyId: 'main-survey',
			recipientEmail: 'alice@example.com',
			tokenHash: hashSurveyPreviewInviteToken(rawToken),
			createdAt: now,
			expiresAt: expiry,
			mode: 'preview'
		}]);
		const service = new SurveyPreviewInviteService(database, null);

		expect(await service.resolveInvite(rawToken, new Date(expiry.getTime() - 1))).toMatchObject({
			surveyId: 'main-survey',
			email: 'alice@example.com',
			expiresAt: expiry
		});
		expect(await service.resolveInvite(rawToken, expiry)).toEqual({ status: 'expired' });
		expect(await service.resolveInvite(rawToken, new Date(expiry.getTime() + 1))).toEqual({ status: 'expired' });
		expect(await service.resolveInvite('   ', now)).toBeNull();
		expect(await service.resolveInvite('unknown', now)).toBeNull();
	});
});

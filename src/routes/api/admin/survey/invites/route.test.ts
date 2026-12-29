import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SurveyPreviewInviteResult } from '../../../../../lib/server/survey-preview-invites';
import { getDatabase } from '../../../../../lib/server/mongodb';
import { createPostHandler } from './handler';

vi.mock('../../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };
const participantLocals = { user: { id: 'user-1', email: 'user@example.com', name: 'User', roles: ['participant'] } };

function request(body: unknown) {
	return new Request('http://localhost/api/admin/survey/invites', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
}

function result(email: string, index: number): SurveyPreviewInviteResult {
	return {
		email,
		url: `https://example.test/survey?invite=token-${index}`,
		expiresAt: '2026-12-22T12:00:00.000Z',
		delivery: 'sent'
	};
}

describe('POST /api/admin/survey/invites', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(getDatabase).mockResolvedValue({} as never);
	});

	it('requires administrator authorization', async () => {
		const createInvites = vi.fn();
		const POST = createPostHandler(() => ({ createInvites }));

		const response = await POST({ request: request({ emails: ['a@example.com'], expiry: '1d' }), locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(createInvites).not.toHaveBeenCalled();
	});

	it('rejects missing, malformed, and invalid-expiry input', async () => {
		const createInvites = vi.fn();
		const POST = createPostHandler(() => ({ createInvites }));

		for (const body of [null, {}, { emails: ['a@example.com'] }, { expiry: '1d' }, { emails: ['bad'], expiry: '1d' }, { emails: ['a@example.com'], expiry: '2h' }]) {
			const response = await POST({ request: request(body), locals: adminLocals } as never);
			expect(response.status).toBe(400);
			expect(await response.json()).toEqual({ error: body && (body as Record<string, unknown>).emails && (body as Record<string, unknown>).expiry ? 'Invalid invite request' : 'Invite email addresses and expiry are required' });
		}
		expect(createInvites).not.toHaveBeenCalled();
	});

	it('normalizes input, preserves order, and returns generated invite results', async () => {
		const createInvites = vi.fn(async (emails: readonly string[], expiry: string) => {
			expect(emails).toEqual(['alice@example.com', 'bob@example.com']);
			expect(expiry).toBe('1d');
			return [result('alice@example.com', 1), result('bob@example.com', 2)];
		});
		const POST = createPostHandler(() => ({ createInvites }));

		const response = await POST({
			request: request({ emails: [' Alice@Example.com ', 'alice@example.com', 'BOB@example.com'], expiry: '1d' }),
			locals: adminLocals
		} as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ invites: [result('alice@example.com', 1), result('bob@example.com', 2)] });
		expect(createInvites).toHaveBeenCalledOnce();
	});
});

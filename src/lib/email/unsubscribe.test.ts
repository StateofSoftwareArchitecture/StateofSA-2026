import { describe, expect, it } from 'vitest';
import { createUnsubscribeToken, unsubscribeByToken } from './unsubscribe';

describe('unsubscribe tokens', () => {
	it('creates an opaque high-entropy token', () => {
		const token = createUnsubscribeToken();

		expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
		expect(token).not.toContain('account');
	});

	it('revokes notification preference by token and does not require an account id', async () => {
		const updateOne = async (..._args: unknown[]) => ({ matchedCount: 1, modifiedCount: 1 });
		const database = { collection: () => ({ updateOne }) };

		await expect(unsubscribeByToken(database, 'opaque-token')).resolves.toBe(true);
		expect(await unsubscribeByToken(database, '')).toBe(false);
	});
});

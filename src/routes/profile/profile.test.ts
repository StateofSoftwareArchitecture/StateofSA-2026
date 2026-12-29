import { describe, expect, it, vi } from 'vitest';
import { getDatabase } from '../../lib/server/mongodb';
import { actions } from './+page.server';

vi.mock('../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

describe('profile deletion', () => {
	it('removes account-linked notification deliveries', async () => {
		const deleteMany = vi.fn().mockResolvedValue({ deletedCount: 1 });
		const collections = {
			submissions: { updateMany: vi.fn().mockResolvedValue({ modifiedCount: 1 }) },
			participantSessions: { deleteMany },
			socialIdentities: { deleteMany },
			authSessions: { deleteMany },
			emailNotifications: { deleteMany },
			accounts: { deleteOne: vi.fn().mockResolvedValue({ deletedCount: 1 }) }
		};
		vi.mocked(getDatabase).mockResolvedValue({
			collection: (name: keyof typeof collections) => collections[name]
		} as never);

		try {
			await actions.delete?.({
				request: new Request('http://localhost/profile?/delete', {
					method: 'POST',
					headers: { 'content-type': 'application/x-www-form-urlencoded' },
					body: 'confirm=delete'
				}),
				cookies: { delete: vi.fn(), get: () => undefined },
				locals: { user: { id: 'account-1', email: 'user@example.com', name: 'User', roles: ['participant'] } }
			} as never);
		} catch {
			// SvelteKit redirect after successful deletion is expected.
		}

		expect(collections.emailNotifications.deleteMany).toHaveBeenCalledWith({ recipientId: 'account-1' });
	});
});

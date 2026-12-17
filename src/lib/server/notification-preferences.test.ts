import { describe, expect, it } from 'vitest';
import { setNotificationOptIn } from './notification-preferences';

describe('notification preferences', () => {
	it('persists explicit opt-in state on the account', async () => {
		let update: { filter: Record<string, unknown>; values: Record<string, unknown> } | undefined;
		const database = {
			collection: () => ({
				updateOne: async (filter: Record<string, unknown>, values: { $set: Record<string, unknown> }) => {
					update = { filter, values: values.$set };
					return { matchedCount: 1, modifiedCount: 1 };
				}
			})
		};

		await setNotificationOptIn(database, 'account-1', true);

		expect(update?.filter).toEqual({ id: 'account-1' });
		expect(update?.values).toMatchObject({ notificationOptIn: true });
		expect(update?.values.notificationOptInUpdatedAt).toBeInstanceOf(Date);
	});
});

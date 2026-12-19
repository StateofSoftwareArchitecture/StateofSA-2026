import { afterEach, describe, expect, it, vi } from 'vitest';
import { initializeDemoAccounts, seedDemoAccounts } from './demo-auth';

afterEach(() => {
	vi.unstubAllEnvs();
});

function database() {
	const updateOne = vi.fn().mockResolvedValue({ acknowledged: true });
	const collection = vi.fn(() => ({ updateOne }));
	return { database: { collection } as never, collection, updateOne };
}

describe('seedDemoAccounts', () => {
	it('does not touch the database when demo auth is disabled', async () => {
		vi.stubEnv('DEMO_AUTH', 'false');
		const fake = database();

		await seedDemoAccounts(fake.database);

		expect(fake.collection).not.toHaveBeenCalled();
	});

	it('upserts deterministic staff and participant demo accounts when enabled', async () => {
		vi.stubEnv('DEMO_AUTH', 'true');
		const fake = database();

		await seedDemoAccounts(fake.database);

		expect(fake.updateOne).toHaveBeenCalledTimes(2);
		expect(fake.updateOne).toHaveBeenNthCalledWith(
			1,
			{ id: 'demo-staff' },
			expect.objectContaining({ $set: expect.objectContaining({ roles: ['admin'], active: true }) }),
			{ upsert: true }
		);
		expect(fake.updateOne).toHaveBeenNthCalledWith(
			2,
			{ id: 'demo-participant' },
			expect.objectContaining({ $set: expect.objectContaining({ roles: ['participant'], active: true }) }),
			{ upsert: true }
		);
	});

	it('remains idempotent when invoked repeatedly', async () => {
		vi.stubEnv('DEMO_AUTH', 'true');
		const fake = database();

		await seedDemoAccounts(fake.database);
		await seedDemoAccounts(fake.database);

		expect(fake.updateOne).toHaveBeenCalledTimes(4);
	});
});

describe('initializeDemoAccounts', () => {
	it('does not connect to MongoDB when demo auth is disabled', async () => {
		vi.stubEnv('DEMO_AUTH', 'false');
		const getDatabase = vi.fn();

		await initializeDemoAccounts(getDatabase);

		expect(getDatabase).not.toHaveBeenCalled();
	});

	it('surfaces startup seeding failures', async () => {
		vi.stubEnv('DEMO_AUTH', 'true');
		const failure = new Error('MongoDB unavailable');

		await expect(initializeDemoAccounts(async () => Promise.reject(failure))).rejects.toThrow('MongoDB unavailable');
	});
});

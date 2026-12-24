import { afterEach, describe, expect, it, vi } from 'vitest';
import { initializeDemoAccounts, isLocalDemoRequest, seedDemoAccounts } from './demo-auth';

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

	it('does not seed privileged demo accounts in a production runtime', async () => {
		vi.stubEnv('DEMO_AUTH', 'true');
		vi.stubEnv('NODE_ENV', 'production');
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

	describe('local demo requests', () => {
		it('allows the local container runtime but requires a local hostname and loopback client', () => {
			vi.stubEnv('DEMO_AUTH', 'true');
			vi.stubEnv('DEMO_AUTH_CONTAINER', 'false');
			const localhost = new URL('http://localhost:5173');
			expect(isLocalDemoRequest(localhost, () => '127.0.0.1')).toBe(true);
			expect(isLocalDemoRequest(localhost, () => '10.89.0.1')).toBe(false);
			expect(isLocalDemoRequest(localhost, () => '203.0.113.1')).toBe(false);
			expect(isLocalDemoRequest(new URL('http://example.com'), () => '127.0.0.1')).toBe(false);
		});

		it('allows the Podman bridge client when container mode is explicitly enabled', () => {
			vi.stubEnv('DEMO_AUTH', 'true');
			vi.stubEnv('DEMO_AUTH_CONTAINER', 'true');
			expect(isLocalDemoRequest(new URL('http://127.0.0.1'), () => '10.89.0.1')).toBe(true);
		});

		it('allows explicitly enabled demo auth when NODE_ENV is production', () => {
			vi.stubEnv('DEMO_AUTH', 'true');
			vi.stubEnv('NODE_ENV', 'production');
			expect(isLocalDemoRequest(new URL('http://localhost'), () => '127.0.0.1')).toBe(true);
		});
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

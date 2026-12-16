import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';

type AccountCollection = {
	find: (filter?: Record<string, unknown>) => { toArray: () => Promise<Record<string, unknown>[]> };
	insertMany: (documents: Record<string, unknown>[]) => Promise<unknown>;
};

type DemoDatabase = Pick<Db, 'collection'>;

export async function seedDemoAccountsIfEmpty(database: DemoDatabase): Promise<void> {
	const accounts = database.collection('accounts') as unknown as AccountCollection;
	if ((await accounts.find({}).toArray()).length > 0) return;

	const now = new Date();
	await accounts.insertMany([
		{
			id: 'demo-staff',
			email: 'staff@demo.invalid',
			name: 'Demo Staff',
			roles: ['admin'],
			active: true,
			notificationOptIn: false,
			createdAt: now,
			updatedAt: now,
			providerIdentities: [{ provider: 'demo', providerId: randomUUID() }]
		},
		{
			id: 'demo-participant',
			email: 'participant@demo.invalid',
			name: 'Demo Participant',
			roles: ['participant'],
			active: true,
			notificationOptIn: false,
			createdAt: now,
			updatedAt: now,
			providerIdentities: [{ provider: 'demo', providerId: randomUUID() }]
		}
	]);
}

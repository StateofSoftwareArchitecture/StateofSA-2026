import { dev } from '$app/env';
import type { Db } from 'mongodb';
import { getDatabase } from './mongodb';

type DemoAccount = {
	id: string;
	email: string;
	name: string;
	roles: string[];
};

const demoAccounts: DemoAccount[] = [
	{ id: 'demo-staff', email: 'demo-staff@example.com', name: 'Demo Staff', roles: ['admin'] },
	{ id: 'demo-participant', email: 'demo-participant@example.com', name: 'Demo Participant', roles: ['participant'] }
];

export function isDemoAuthEnabled(): boolean {
	return dev && process.env.NODE_ENV !== 'production' && process.env.DEMO_AUTH === 'true';
}

export function isLocalDemoRequest(url: URL, getClientAddress: () => string): boolean {
	return isDemoAuthEnabled()
		&& ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
		&& ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(getClientAddress());
}

export function isDemoAccount(id: string): boolean {
	return demoAccounts.some((account) => account.id === id);
}

export async function seedDemoAccounts(database: Pick<Db, 'collection'>): Promise<void> {
	if (!isDemoAuthEnabled()) return;

	const accounts = database.collection('accounts');
	const now = new Date();
	for (const account of demoAccounts) {
		await accounts.updateOne(
			{ id: account.id },
			{
				$set: { ...account, active: true, notificationOptIn: false, updatedAt: now },
				$setOnInsert: { createdAt: now }
			},
			{ upsert: true }
		);
	}
}

export async function initializeDemoAccounts(getDatabaseFn: () => Promise<Pick<Db, 'collection'>> = getDatabase): Promise<void> {
	if (!isDemoAuthEnabled()) return;
	await seedDemoAccounts(await getDatabaseFn());
}

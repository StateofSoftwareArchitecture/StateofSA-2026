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

export async function seedDemoAccounts(database: Pick<Db, 'collection'>): Promise<void> {
	if (process.env.DEMO_AUTH !== 'true') return;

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
	if (process.env.DEMO_AUTH !== 'true') return;
	await seedDemoAccounts(await getDatabaseFn());
}

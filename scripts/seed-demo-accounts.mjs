import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MongoClient } from 'mongodb';

export function demoAccounts(now = new Date()) {
	return [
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
	];
}

export function demoTeamMembers(now = new Date()) {
	return [
		{
			id: 'demo-maya-chen',
			name: 'Maya Chen',
			bio: 'Maya studies how architecture decisions become shared practice across teams and organizations.',
			createdAt: now,
			updatedAt: now
		},
		{
			id: 'demo-daniel-okafor',
			name: 'Daniel Okafor',
			bio: 'Daniel helps practitioners turn complex technical signals into useful, durable decisions.',
			createdAt: now,
			updatedAt: now
		},
		{
			id: 'demo-sofia-alvarez',
			name: 'Sofia Alvarez',
			bio: 'Sofia builds the conversations and partnerships that bring more perspectives into the research.',
			createdAt: now,
			updatedAt: now
		}
	];
}

async function seedCollection(database, name, documents) {
	const collection = database.collection(name);
	if (await collection.countDocuments() > 0) return { seeded: false, count: 0 };
	await collection.insertMany(documents);
	return { seeded: true, count: documents.length };
}

export async function seedDemoAccounts(database) {
	return seedCollection(database, 'accounts', demoAccounts());
}

export async function seedDemoTeamMembers(database) {
	return seedCollection(database, 'teamMembers', demoTeamMembers());
}

export async function main() {
	const uri = process.env.MONGODB_URI;
	const databaseName = process.env.MONGODB_DB;
	if (!uri || !databaseName) throw new Error('MONGODB_URI and MONGODB_DB must be configured');

	const client = new MongoClient(uri);
	try {
		await client.connect();
		const database = client.db(databaseName);
		const accounts = await seedDemoAccounts(database);
		const teamMembers = await seedDemoTeamMembers(database);
		console.log(`Accounts: ${accounts.seeded ? `seeded ${accounts.count}` : 'already populated'}.`);
		console.log(`Team members: ${teamMembers.seeded ? `seeded ${teamMembers.count}` : 'already populated'}.`);
	} finally {
		await client.close();
	}
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	await main();
}

import { MongoClient } from 'mongodb';

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const database = client.db(process.env.MONGODB_DB);
await database.dropDatabase();
await database.collection('accounts').insertMany([
	{
		id: 'demo-staff',
		email: 'demo-staff@example.com',
		name: 'Demo Staff',
		roles: ['admin'],
		active: true,
		notificationOptIn: false,
	},
	{
		id: 'demo-participant',
		email: 'demo-participant@example.com',
		name: 'Demo Participant',
		roles: ['participant'],
		active: true,
		notificationOptIn: false,
	},
]);
await database.collection('submissions').insertOne({
	id: 'e2e-fixture',
	accountId: 'demo-participant',
	surveyId: 'main-survey',
	submittedAt: new Date(),
	responses: {},
});
await client.close();

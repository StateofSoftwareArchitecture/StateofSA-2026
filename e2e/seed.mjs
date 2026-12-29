import { MongoClient } from 'mongodb';

const client = new MongoClient(process.env.MONGODB_URI);
await client.connect();
const database = client.db(process.env.MONGODB_DB);
await database.dropDatabase();
const publishedQuestion = {
	id: 'e2e-question',
	surveyId: 'main-survey',
	status: 'published',
	category: 'Context',
	type: 'shortText',
	prompt: { EN: 'What is your current role?' },
	required: false,
	page: 0,
	displayPosition: 0
};
await database.collection('surveys').insertOne({
	id: 'main-survey',
	title: { EN: 'State of Software Architecture Survey' },
	status: 'active',
	expectedLaunchDate: '',
	publishedQuestions: [publishedQuestion]
});
await database.collection('questions').insertOne(publishedQuestion);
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

import 'dotenv/config';
import { MongoClient, type Db } from 'mongodb';

let client: MongoClient | null = null;
let database: Db | null = null;

export async function getDatabase(): Promise<Db> {
	if (database) return database;

	const uri = process.env.MONGODB_URI;
	if (!uri) throw new Error('MONGODB_URI is not configured');

	client ??= new MongoClient(uri);
	await client.connect();
	database = client.db(process.env.MONGODB_DB);
	return database;
}

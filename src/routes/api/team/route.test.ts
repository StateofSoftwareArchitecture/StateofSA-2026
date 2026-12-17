import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDatabase } from '../../../lib/server/mongodb';
import { GET, POST } from './+server';

vi.mock('../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };
const participantLocals = { user: { id: 'user-1', email: 'user@example.com', name: 'User', roles: ['participant'] } };

function request(method: string, body?: unknown) {
	return new Request('http://localhost/api/team', {
		method,
		headers: { 'content-type': 'application/json' },
		body: body === undefined ? undefined : JSON.stringify(body)
	});
}

function database(documents: Record<string, unknown>[] = []) {
	const collection = {
		find: () => ({ sort: () => ({ toArray: vi.fn().mockResolvedValue(documents) }) }),
		findOne: vi.fn().mockResolvedValue(documents[0] ?? null),
		insertOne: vi.fn().mockImplementation(async (document) => { documents.push(document); }),
		updateOne: vi.fn(),
		deleteOne: vi.fn()
	};
	const accounts = {
		find: () => ({ sort: () => ({ toArray: vi.fn().mockResolvedValue([]) }) }),
		findOne: vi.fn().mockResolvedValue(null),
		insertOne: vi.fn(),
		updateOne: vi.fn(),
		deleteOne: vi.fn()
	};
	return { database: { collection: (name: string) => name === 'accounts' ? accounts : collection } as never, collection };
}

describe('/api/team', () => {
	beforeEach(() => vi.clearAllMocks());

	it('returns members publicly', async () => {
		const fixture = database([{ id: 'one', name: 'One', bio: 'Bio' }]);
		vi.mocked(getDatabase).mockResolvedValue(fixture.database);

		const response = await GET({ locals: { user: null } } as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ members: [{ id: 'one', name: 'One', bio: 'Bio' }] });
	});

	it('requires administrator authorization to create members', async () => {
		const fixture = database();
		vi.mocked(getDatabase).mockResolvedValue(fixture.database);

		const response = await POST({ request: request('POST', { name: 'Name', bio: 'Bio' }), locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(fixture.collection.insertOne).not.toHaveBeenCalled();
	});

	it('creates a member for an administrator', async () => {
		const fixture = database([{ id: 'seed', name: 'Seed', bio: 'Bio' }]);
		vi.mocked(getDatabase).mockResolvedValue(fixture.database);

		const response = await POST({ request: request('POST', { name: ' Name ', bio: ' Bio ' }), locals: adminLocals } as never);

		expect(response.status).toBe(201);
		expect(await response.json()).toMatchObject({ member: { name: 'Name', bio: 'Bio' } });
	});
});

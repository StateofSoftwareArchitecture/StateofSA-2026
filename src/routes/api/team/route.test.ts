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

function database(documents: Record<string, unknown>[] = [], accountDocuments: Record<string, unknown>[] = []) {
	const collection = {
		find: () => ({ sort: () => ({ toArray: vi.fn().mockResolvedValue(documents) }) }),
		findOne: vi.fn().mockResolvedValue(documents[0] ?? null),
		insertOne: vi.fn().mockImplementation(async (document) => { documents.push(document); }),
		updateOne: vi.fn(),
		deleteOne: vi.fn()
	};
	const accounts = {
		find: () => ({ sort: () => ({ toArray: vi.fn().mockResolvedValue(accountDocuments) }) }),
		findOne: vi.fn().mockImplementation(async (filter: Record<string, unknown>) => accountDocuments.find((account) => account.id === filter.id) ?? null),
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

	it('returns only a derived Gravatar URL for linked member accounts', async () => {
		const fixture = database(
			[{ id: 'one', accountId: 'admin-1', name: 'One', bio: 'Bio' }],
			[{ id: 'admin-1', email: 'staff@example.com' }]
		);
		vi.mocked(getDatabase).mockResolvedValue(fixture.database);

		const response = await GET({ locals: { user: null } } as never);
		const payload = await response.json();

		expect(response.status).toBe(200);
		expect(payload).toEqual({
			members: [{
				id: 'one',
				accountId: 'admin-1',
				name: 'One',
				bio: 'Bio',
				avatarUrl: 'https://gravatar.com/avatar/793c70b36612c39d122ada0306b6be2713279e904571977372e4c769e784b72a?s=144&d=404',
				isAdministrator: true
			}]
		});
		expect(JSON.stringify(payload)).not.toContain('staff@example.com');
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

	it('returns a Gravatar URL when creating a linked member', async () => {
		const fixture = database([], [{ id: 'admin-1', email: 'staff@example.com', roles: ['admin'], active: true }]);
		vi.mocked(getDatabase).mockResolvedValue(fixture.database);

		const response = await POST({
			request: request('POST', { name: 'Name', bio: 'Bio', accountId: 'admin-1' }),
			locals: adminLocals
		} as never);

		expect(response.status).toBe(201);
		expect(await response.json()).toMatchObject({
			member: {
				accountId: 'admin-1',
				avatarUrl: 'https://gravatar.com/avatar/793c70b36612c39d122ada0306b6be2713279e904571977372e4c769e784b72a?s=144&d=404'
			}
		});
	});
});

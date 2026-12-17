import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDatabase } from '../../../lib/server/mongodb';
import { DELETE, PUT } from './[id]/+server';

vi.mock('../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };

function request(method: string, body: unknown) {
	return new Request('http://localhost/api/team/member-1', {
		method,
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
}

function database() {
	const collection = {
		find: () => ({ sort: () => ({ toArray: vi.fn().mockResolvedValue([{ id: 'member-1', name: 'Old', bio: 'Old bio' }]) }) }),
		findOne: vi.fn().mockResolvedValue({ id: 'member-1', name: 'New', bio: 'New bio' }),
		insertOne: vi.fn(),
		updateOne: vi.fn().mockResolvedValue({ matchedCount: 1 }),
		deleteOne: vi.fn().mockResolvedValue({ deletedCount: 1 })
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

describe('/api/team/:id', () => {
	beforeEach(() => vi.clearAllMocks());

	it('updates a member for an administrator', async () => {
		const fixture = database();
		vi.mocked(getDatabase).mockResolvedValue(fixture.database);

		const response = await PUT({ params: { id: 'member-1' }, request: request('PUT', { name: 'New', bio: 'New bio' }), locals: adminLocals } as never);

		expect(response.status).toBe(200);
		expect(fixture.collection.updateOne).toHaveBeenCalled();
	});

	it('removes an administrator from the team without deleting the account', async () => {
		const fixture = database();
		const accountCollection = { findOne: vi.fn().mockResolvedValue({ id: 'member-1', roles: ['admin'], active: true }) };
		const databaseWithAdmin = { collection: (name: string) => name === 'accounts' ? accountCollection : fixture.collection } as never;
		vi.mocked(getDatabase).mockResolvedValue(databaseWithAdmin);

		const response = await DELETE({ params: { id: 'member-1' }, locals: adminLocals } as never);

		expect(response.status).toBe(204);
		expect(fixture.collection.deleteOne).toHaveBeenCalledWith({ id: 'member-1' });
	});

	it('deletes a member for an administrator', async () => {
		const fixture = database();
		vi.mocked(getDatabase).mockResolvedValue(fixture.database);

		const response = await DELETE({ params: { id: 'member-1' }, locals: adminLocals } as never);

		expect(response.status).toBe(204);
		expect(fixture.collection.deleteOne).toHaveBeenCalledWith({ id: 'member-1' });
	});
});

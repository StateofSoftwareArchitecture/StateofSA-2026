import { describe, expect, it } from 'vitest';
import { seedDemoAccountsIfEmpty } from './demo-accounts';

function database(documents: Record<string, unknown>[] = []) {
	const collection = {
		find: () => ({ toArray: async () => documents }),
		insertMany: async (next: Record<string, unknown>[]) => documents.push(...next)
	};
	return { database: { collection: () => collection } as never, documents };
}

describe('demo account bootstrap', () => {
	it('creates one admin and one participant in an empty database', async () => {
		const fixture = database();

		await seedDemoAccountsIfEmpty(fixture.database);

		expect(fixture.documents).toHaveLength(2);
		expect(fixture.documents.map((account) => account.roles)).toEqual([['admin'], ['participant']]);
	});

	it('does not overwrite existing accounts', async () => {
		const fixture = database([{ id: 'real-user', roles: ['participant'] }]);

		await seedDemoAccountsIfEmpty(fixture.database);

		expect(fixture.documents).toEqual([{ id: 'real-user', roles: ['participant'] }]);
	});
});

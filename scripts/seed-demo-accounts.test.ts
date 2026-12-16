import { describe, expect, it } from 'vitest';
import { demoAccounts, demoTeamMembers, seedDemoAccounts, seedDemoTeamMembers } from './seed-demo-accounts.mjs';

function database(documents: Record<string, unknown>[] = []) {
	const collection = {
		countDocuments: async () => documents.length,
		insertMany: async (next: Record<string, unknown>[]) => documents.push(...next)
	};
	return { database: { collection: () => collection } as never, documents };
}

describe('demo seed script', () => {
	it('defines staff and participant fixtures', () => {
		expect(demoAccounts()).toEqual(expect.arrayContaining([
			expect.objectContaining({ id: 'demo-staff', roles: ['admin'] }),
			expect.objectContaining({ id: 'demo-participant', roles: ['participant'] })
		]));
	});

	it('defines three team member fixtures', () => {
		expect(demoTeamMembers()).toHaveLength(3);
		expect(demoTeamMembers()).toEqual(expect.arrayContaining([
			expect.objectContaining({ name: 'Maya Chen', bio: expect.any(String) }),
		expect.objectContaining({ name: 'Daniel Okafor', bio: expect.any(String) }),
		expect.objectContaining({ name: 'Sofia Alvarez', bio: expect.any(String) })
		]));
	});

	it('seeds team members through the explicit command', async () => {
		const fixture = database();
		expect(await seedDemoTeamMembers(fixture.database)).toEqual({ seeded: true, count: 3 });
	});

	it('does not overwrite existing accounts', async () => {
		const fixture = database([{ id: 'existing' }]);
		expect(await seedDemoAccounts(fixture.database)).toEqual({ seeded: false, count: 0 });
		expect(fixture.documents).toEqual([{ id: 'existing' }]);
	});
});

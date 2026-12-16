import { describe, expect, it } from 'vitest';
import { createTeamMember, listTeamMembers, validateTeamMemberInput } from './team-members';

function collection() {
	const documents: Record<string, unknown>[] = [];
	return {
		documents,
		find: () => ({ sort: () => ({ toArray: async () => documents }) }),
		findOne: async (filter: Record<string, unknown>) => documents.find((document) => document.id === filter.id) ?? null,
		insertOne: async (document: Record<string, unknown>) => {
			documents.push(document);
			return { acknowledged: true };
		},
		updateOne: async () => ({ matchedCount: 0 }),
		deleteOne: async () => ({ deletedCount: 0 })
	};
}

describe('team member service', () => {
	it('rejects blank names and bios', () => {
		expect(validateTeamMemberInput({ name: ' ', bio: '' })).toEqual({
			name: 'Name is required',
			bio: 'Bio is required'
		});
	});

	it('seeds exactly three members once and preserves an empty list after deletion', async () => {
		const members = collection();
		const database = { collection: () => members } as never;

		expect(await listTeamMembers(database)).toHaveLength(3);
		members.documents.splice(0, 3);

		expect(await listTeamMembers(database)).toEqual([]);
	});

	it('creates a trimmed text-only member', async () => {
		const members = collection();
		const member = await createTeamMember({ collection: () => members } as never, { name: ' Maya Chen ', bio: ' Researches architecture. ' });

		expect(member).toMatchObject({ name: 'Maya Chen', bio: 'Researches architecture.' });
		expect(member.id).toBeTruthy();
		expect(members.documents).toHaveLength(1);
	});
});

import { describe, expect, it } from 'vitest';
import { createTeamMember, listTeamMembers, validateTeamMemberInput } from './team-members';

function collection(initial: Record<string, unknown>[] = []) {
	const documents: Record<string, unknown>[] = [...initial];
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

	it('returns an empty list when no members have been seeded', async () => {
		const members = collection();
		const database = { collection: () => members } as never;

		expect(await listTeamMembers(database)).toEqual([]);
	});

	it('includes an administrator only after explicit team membership', async () => {
		const team = collection([{ id: 'member-1', accountId: 'admin-1', name: 'Staff Admin', bio: 'Leads the study.' }]);
		const database = { collection: () => team } as never;

		expect(await listTeamMembers(database)).toContainEqual({ id: 'member-1', accountId: 'admin-1', name: 'Staff Admin', bio: 'Leads the study.', isAdministrator: true });
	});

	it('derives a Gravatar URL from a linked administrator email', async () => {
		const team = collection([{ id: 'member-1', accountId: 'admin-1', name: 'Staff Admin', bio: 'Leads the study.' }]);
		const accounts = collection([{ id: 'admin-1', email: ' Staff@Example.com ' }]);
		const database = { collection: (name: string) => name === 'accounts' ? accounts : team } as never;

		expect(await listTeamMembers(database)).toContainEqual({
			id: 'member-1',
			accountId: 'admin-1',
			name: 'Staff Admin',
			bio: 'Leads the study.',
			avatarUrl: 'https://gravatar.com/avatar/793c70b36612c39d122ada0306b6be2713279e904571977372e4c769e784b72a?s=144&d=404',
			isAdministrator: true
		});
	});

	it('creates a trimmed text-only member', async () => {
		const members = collection();
		const member = await createTeamMember({ collection: () => members } as never, { name: ' Maya Chen ', bio: ' Researches architecture. ' });

		expect(member).toMatchObject({ name: 'Maya Chen', bio: 'Researches architecture.' });
		expect(member.id).toBeTruthy();
		expect(members.documents).toHaveLength(1);
	});
});

import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type { TeamMember, TeamMemberInput } from '../team';

type TeamMemberDocument = TeamMember & { createdAt?: Date; updatedAt?: Date };

type TeamMemberCollection = {
	find: (filter?: Record<string, unknown>) => { sort: (sort: Record<string, number>) => { toArray: () => Promise<Record<string, unknown>[]> } };
	findOne: (filter: Record<string, unknown>) => Promise<TeamMemberDocument | null>;
	insertOne: (document: Record<string, unknown>) => Promise<unknown>;
	updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => Promise<{ matchedCount: number }>;
	deleteOne: (filter: Record<string, unknown>) => Promise<{ deletedCount: number }>;
};

type TeamDatabase = Pick<Db, 'collection'>;

function members(database: TeamDatabase): TeamMemberCollection {
	return database.collection('teamMembers') as unknown as TeamMemberCollection;
}

export function validateTeamMemberInput(input: unknown): Partial<Record<keyof TeamMemberInput, string>> {
	const value = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
	return {
		...(typeof value.name !== 'string' || !value.name.trim() ? { name: 'Name is required' } : {}),
		...(typeof value.bio !== 'string' || !value.bio.trim() ? { bio: 'Bio is required' } : {})
	};
}

function normalizeInput(input: TeamMemberInput): TeamMemberInput {
	return { name: input.name.trim(), bio: input.bio.trim() };
}

function toTeamMember(document: Record<string, unknown>): TeamMember {
	return { id: String(document.id), name: String(document.name), bio: String(document.bio) };
}

export async function listTeamMembers(database: TeamDatabase): Promise<TeamMember[]> {
	const [documents, administrators] = await Promise.all([
		members(database).find({}).sort({ createdAt: 1 }).toArray(),
		(database.collection('accounts') as unknown as TeamMemberCollection)
			.find({ roles: 'admin', active: { $ne: false } })
			.sort({ name: 1 })
			.toArray()
	]);

	const administratorMembers = administrators.map((account) => ({
		id: String(account.id),
		name: String(account.name ?? account.email),
		bio: typeof account.bio === 'string' ? account.bio : '',
		isAdministrator: true
	}));
	const explicitMembers = documents.map(toTeamMember);
	const seen = new Set<string>();
	return [...administratorMembers, ...explicitMembers].filter((member) => {
		if (seen.has(member.id)) return false;
		seen.add(member.id);
		return true;
	});
}

export async function createTeamMember(database: TeamDatabase, input: TeamMemberInput): Promise<TeamMember> {
	const normalized = normalizeInput(input);
	const errors = validateTeamMemberInput(normalized);
	if (Object.keys(errors).length) throw new TeamMemberValidationError(errors);

	const member: TeamMemberDocument = { id: randomUUID(), ...normalized, createdAt: new Date(), updatedAt: new Date() };
	await members(database).insertOne(member);
	return toTeamMember(member);
}

export async function updateTeamMember(database: TeamDatabase, id: string, input: TeamMemberInput): Promise<TeamMember | null> {
	const normalized = normalizeInput(input);
	const errors = validateTeamMemberInput(normalized);
	if (Object.keys(errors).length) throw new TeamMemberValidationError(errors);

	const accounts = database.collection('accounts') as unknown as TeamMemberCollection;
	const administrator = await accounts.findOne({ id, roles: 'admin', active: { $ne: false } });
	if (administrator) {
		const result = await accounts.updateOne({ id }, { $set: { ...normalized, updatedAt: new Date() } });
		return result.matchedCount === 1 ? { id, ...normalized, isAdministrator: true } : null;
	}

	const result = await members(database).updateOne(
		{ id },
		{ $set: { ...normalized, updatedAt: new Date() } }
	);
	if (result.matchedCount !== 1) return null;
	const updated = await members(database).findOne({ id });
	return updated ? toTeamMember(updated) : null;
}

export async function deleteTeamMember(database: TeamDatabase, id: string): Promise<boolean | 'protected'> {
	const administrator = await (database.collection('accounts') as unknown as TeamMemberCollection).findOne({ id, roles: 'admin', active: { $ne: false } });
	if (administrator) return 'protected';

	const result = await members(database).deleteOne({ id });
	return result.deletedCount === 1;
}

export class TeamMemberValidationError extends Error {
	constructor(public readonly fields: Partial<Record<keyof TeamMemberInput, string>>) {
		super('Team member input is invalid');
	}
}

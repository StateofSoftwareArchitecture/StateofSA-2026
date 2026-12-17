import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type { TeamMember, TeamMemberInput } from '../team';

type TeamMemberDocument = TeamMember & { createdAt?: Date; updatedAt?: Date };

type Collection = {
	find: (filter?: Record<string, unknown>) => { sort: (sort: Record<string, number>) => { toArray: () => Promise<Record<string, unknown>[]> } };
	findOne: (filter: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
	insertOne: (document: Record<string, unknown>) => Promise<unknown>;
	updateOne: (filter: Record<string, unknown>, update: Record<string, unknown>) => Promise<{ matchedCount: number }>;
	deleteOne: (filter: Record<string, unknown>) => Promise<{ deletedCount: number }>;
};

type TeamDatabase = Pick<Db, 'collection'>;

function collection(database: TeamDatabase, name: string): Collection {
	return database.collection(name) as unknown as Collection;
}

export function validateTeamMemberInput(input: unknown): Partial<Record<keyof TeamMemberInput, string>> {
	const value = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
	return {
		...(typeof value.name !== 'string' || !value.name.trim() ? { name: 'Name is required' } : {}),
		...(typeof value.bio !== 'string' || !value.bio.trim() ? { bio: 'Bio is required' } : {})
	};
}

function normalizeInput(input: TeamMemberInput): TeamMemberInput {
	return {
		name: input.name.trim(),
		bio: input.bio.trim(),
		...(input.accountId?.trim() ? { accountId: input.accountId.trim() } : {})
	};
}

function toTeamMember(document: Record<string, unknown>): TeamMember {
	return {
		id: String(document.id),
		name: String(document.name),
		bio: String(document.bio),
		...(typeof document.accountId === 'string' ? { accountId: document.accountId, isAdministrator: true } : {})
	};
}

export async function listTeamMembers(database: TeamDatabase): Promise<TeamMember[]> {
	const documents = await collection(database, 'teamMembers').find({}).sort({ createdAt: 1 }).toArray();
	return documents.map(toTeamMember);
}

export async function listAvailableAdministrators(database: TeamDatabase): Promise<Array<{ id: string; name: string; email: string }>> {
	const [administrators, members] = await Promise.all([
		collection(database, 'accounts').find({ roles: 'admin', active: { $ne: false } }).sort({ name: 1 }).toArray(),
		collection(database, 'teamMembers').find({ accountId: { $exists: true } }).sort({ createdAt: 1 }).toArray()
	]);
	const linked = new Set(members.map((member) => String(member.accountId)));
	return administrators
		.filter((account) => !linked.has(String(account.id)))
		.map((account) => ({ id: String(account.id), name: String(account.name ?? account.email), email: String(account.email) }));
}

export async function createTeamMember(database: TeamDatabase, input: TeamMemberInput): Promise<TeamMember> {
	const normalized = normalizeInput(input);
	const errors = validateTeamMemberInput(normalized);
	if (Object.keys(errors).length) throw new TeamMemberValidationError(errors);

	if (normalized.accountId) {
		const account = await collection(database, 'accounts').findOne({ id: normalized.accountId, roles: 'admin', active: { $ne: false } });
		if (!account) throw new TeamMemberAccountError('Administrator account not found');
		const existing = await collection(database, 'teamMembers').findOne({ accountId: normalized.accountId });
		if (existing) throw new TeamMemberAccountError('Administrator is already a team member');
	}

	const member: TeamMemberDocument = { id: randomUUID(), ...normalized, createdAt: new Date(), updatedAt: new Date() };
	await collection(database, 'teamMembers').insertOne(member);
	return toTeamMember(member);
}

export async function updateTeamMember(database: TeamDatabase, id: string, input: TeamMemberInput): Promise<TeamMember | null> {
	const normalized = normalizeInput(input);
	const errors = validateTeamMemberInput(normalized);
	if (Object.keys(errors).length) throw new TeamMemberValidationError(errors);

	const result = await collection(database, 'teamMembers').updateOne(
		{ id },
		{ $set: { ...normalized, updatedAt: new Date() } }
	);
	if (result.matchedCount !== 1) return null;
	const updated = await collection(database, 'teamMembers').findOne({ id });
	return updated ? toTeamMember(updated) : null;
}

export async function deleteTeamMember(database: TeamDatabase, id: string): Promise<boolean> {
	const result = await collection(database, 'teamMembers').deleteOne({ id });
	return result.deletedCount === 1;
}

export class TeamMemberValidationError extends Error {
	constructor(public readonly fields: Partial<Record<keyof TeamMemberInput, string>>) {
		super('Team member input is invalid');
	}
}

export class TeamMemberAccountError extends Error {}

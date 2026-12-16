import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type { TeamMember, TeamMemberInput } from '../team';
import { seedTeamMembers } from '../team';

type TeamMemberDocument = TeamMember & { createdAt?: Date; updatedAt?: Date };
const seedMarkerId = '__team_members_seeded__';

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

export async function seedTeamMembersIfEmpty(database: TeamDatabase): Promise<void> {
	const collection = members(database);
	const existing = await collection.find({}).sort({ createdAt: 1 }).toArray();
	const hasMembers = existing.some((document) => document.id !== seedMarkerId);
	const seeded = existing.some((document) => document.id === seedMarkerId);
	if (seeded) return;
	if (hasMembers) {
		await collection.insertOne({ id: seedMarkerId, kind: 'seed-marker', createdAt: new Date() });
		return;
	}

	const now = new Date();
	for (const input of seedTeamMembers) {
		await collection.insertOne({ id: randomUUID(), ...input, createdAt: now, updatedAt: now });
	}
	await collection.insertOne({ id: seedMarkerId, kind: 'seed-marker', createdAt: now });
}

export async function listTeamMembers(database: TeamDatabase): Promise<TeamMember[]> {
	await seedTeamMembersIfEmpty(database);
	const documents = await members(database).find({}).sort({ createdAt: 1 }).toArray();
	return documents.filter((document) => document.id !== seedMarkerId).map(toTeamMember);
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

	const result = await members(database).updateOne(
		{ id },
		{ $set: { ...normalized, updatedAt: new Date() } }
	);
	if (!('matchedCount' in result) || result.matchedCount !== 1) return null;
	const updated = await members(database).findOne({ id });
	return updated ? toTeamMember(updated) : null;
}

export async function deleteTeamMember(database: TeamDatabase, id: string): Promise<boolean> {
	const result = await members(database).deleteOne({ id });
	return result.deletedCount === 1;
}

export class TeamMemberValidationError extends Error {
	constructor(public readonly fields: Partial<Record<keyof TeamMemberInput, string>>) {
		super('Team member input is invalid');
	}
}

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Schema = {
	bsonType?: string | string[];
	required?: string[];
	properties?: Record<string, Schema>;
	enum?: unknown[];
	minLength?: number;
	minimum?: number;
	pattern?: string;
	items?: Schema;
};

const validators = new Map<string, Schema>();
const documents = new Map<string, Record<string, unknown>[]>();

// Loads the validator each collection actually gets from scripts/mongodb, so the test follows the real database rules.
function loadValidator(file: string) {
	const source = readFileSync(join(process.cwd(), 'scripts', 'mongodb', file), 'utf8');
	let name = '';
	const database = new Proxy({}, {
		get: (_target, property) => {
			if (property === 'getCollectionNames') return () => [];
			if (property === 'createCollection') return (collection: string, options: { validator: { $jsonSchema: Schema } }) => {
				name = collection;
				validators.set(collection, options.validator.$jsonSchema);
			};
			if (property === 'getName') return () => 'test';
			return { createIndex: () => undefined };
		}
	});
	new Function('db', 'print', source)({ getSiblingDB: () => database }, () => undefined);
	return name;
}

function matchesType(value: unknown, type: string): boolean {
	switch (type) {
		case 'string': return typeof value === 'string';
		case 'bool': return typeof value === 'boolean';
		case 'int': return typeof value === 'number' && Number.isInteger(value) && Math.abs(value) < 2 ** 31;
		case 'long': return typeof value === 'number' && Number.isInteger(value);
		case 'date': return value instanceof Date;
		case 'array': return Array.isArray(value);
		case 'null': return value === null;
		case 'object': return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
		default: return false;
	}
}

function validate(value: unknown, schema: Schema, path: string): string[] {
	const errors: string[] = [];
	if (schema.bsonType) {
		const types = Array.isArray(schema.bsonType) ? schema.bsonType : [schema.bsonType];
		if (!types.some((type) => matchesType(value, type))) return [`${path}: expected ${types.join('|')}, got ${JSON.stringify(value)}`];
	}
	if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: ${JSON.stringify(value)} is not an allowed value`);
	if (typeof value === 'string') {
		if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path}: shorter than ${schema.minLength}`);
		if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: does not match ${schema.pattern}`);
	}
	if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: below ${schema.minimum}`);
	if (Array.isArray(value) && schema.items) value.forEach((item, index) => errors.push(...validate(item, schema.items!, `${path}[${index}]`)));
	if (matchesType(value, 'object') && (schema.required || schema.properties)) {
		const record = value as Record<string, unknown>;
		for (const key of schema.required ?? []) if (!(key in record)) errors.push(`${path}.${key}: required`);
		for (const [key, child] of Object.entries(schema.properties ?? {})) if (key in record) errors.push(...validate(record[key], child, `${path}.${key}`));
	}
	return errors;
}

// Unique indexes from scripts/mongodb. MongoDB retries an upsert that loses an insert race only when the filter covers every key of the unique index.
const uniqueKeys: Record<string, string[]> = { questions: ['surveyId', 'id'], accounts: ['id'], centralAnswers: ['id'] };

vi.mock('../../../../lib/server/mongodb', () => ({
	getDatabase: async () => ({
		collection: (name: string) => ({
			updateOne: async (filter: Record<string, unknown>, update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown>; $setOnInsert?: Record<string, unknown> }) => {
				const stored = documents.get(name) ?? [];
				documents.set(name, stored);
				const find = () => stored.find((document) => Object.entries(filter).every(([key, value]) => document[key] === value));
				let existing = find();
				// Yield between the lookup and the insert so concurrent saves can interleave like real requests.
				await new Promise((resolve) => setTimeout(resolve, 0));
				const keys = uniqueKeys[name] ?? [];
				const duplicate = stored.find((document) => keys.length && keys.every((key) => document[key] === (existing ?? { ...filter, ...update.$setOnInsert })[key]));
				if (!existing && duplicate) {
					if (!keys.every((key) => key in filter)) throw new Error(`E11000 duplicate key error collection: ${name}`);
					existing = find();
				}
				const next = existing ?? { ...filter, ...update.$setOnInsert };
				Object.assign(next, update.$set);
				for (const key of Object.keys(update.$unset ?? {})) delete next[key];
				const schema = validators.get(name);
				const errors = schema ? validate(next, schema, name) : [];
				if (errors.length) throw new Error(`Document failed validation: ${errors.join('; ')}`);
				if (!existing) stored.push(next);
				documents.set(name, stored);
			}
		})
	})
}));

const { PUT } = await import('./+server');

function adminState(overrides: Record<string, unknown> = {}) {
	return {
		questions: [],
		users: [{ id: 'u1', name: 'Admin', email: 'admin@example.com', role: 'admin', active: true }],
		answers: [],
		locked: false,
		surveyPublished: false,
		expectedLaunchDate: '',
		publishedQuestions: [],
		...overrides
	};
}

async function save(state: Record<string, unknown>) {
	return PUT({ request: new Request('http://localhost/api/admin/state', { method: 'PUT', body: JSON.stringify(state) }) } as Parameters<typeof PUT>[0]);
}

describe('PUT /api/admin/state against the real collection validators', () => {
	beforeEach(() => {
		documents.clear();
		for (const file of ['create-questions.js', 'create-central-answers.js', 'create-accounts.js', 'create-surveys.js', 'create-answer-locks.js']) loadValidator(file);
	});

	it('saves the blank question created by the "Add question" button', async () => {
		const blank = { id: 'item-1a2b3c4d', category: 'New section', type: 'shortText', prompt: '', required: false, page: 0, status: 'draft' };

		const response = await save(adminState({ questions: [blank] }));

		expect(response.status).toBe(200);
		expect(documents.get('questions')?.[0]).toMatchObject({ id: 'item-1a2b3c4d', surveyId: 'main-survey', prompt: { EN: '' }, status: 'draft' });
	});

	it('saves edited questions with options, central answers and a published survey', async () => {
		const question = {
			id: 'q-1', category: 'Roles', type: 'single', prompt: 'What is your role?', description: 'Pick one', required: true, page: 1, status: 'published',
			options: [{ id: 'o1', label: 'Architect', answerId: 'a1' }]
		};
		const answers = [{ id: 'a1', text: 'Architect', active: true, usedBy: ['q-1'] }];

		const response = await save(adminState({
			questions: [question, { ...question, id: 'q-2', description: undefined }],
			answers,
			surveyPublished: true,
			publishedQuestions: [question],
			expectedLaunchDate: '2027-01-15',
			locked: true
		}));

		expect(response.status).toBe(200);
		expect(documents.get('questions')).toHaveLength(2);
		expect(documents.get('surveys')?.[0]).toMatchObject({
			id: 'main-survey',
			status: 'published',
			publishedQuestions: [{ id: 'q-1', prompt: { EN: 'What is your role?' }, status: 'published', surveyId: 'main-survey' }]
		});
		expect(documents.get('centralAnswers')?.[0]).toMatchObject({ text: { EN: 'Architect' }, usedByQuestionIds: ['q-1'] });
	});

	it('saves a currency question', async () => {
		const response = await save(adminState({ questions: [{ id: 'salary', category: 'Context', type: 'currency', prompt: 'Salary', required: false, page: 0, status: 'draft' }] }));

		expect(response.status).toBe(200);
		expect(documents.get('questions')?.[0]).toMatchObject({ id: 'salary', type: 'currency' });
	});

	it('saves a dropdown question', async () => {
		const dropdown = { id: 'country', category: 'Context', type: 'dropdown', prompt: 'Country', required: true, page: 0, status: 'draft', options: [{ id: 'ca', label: 'Canada' }] };

		const response = await save(adminState({ questions: [dropdown] }));

		expect(response.status).toBe(200);
		expect(documents.get('questions')?.[0]).toMatchObject({ id: 'country', type: 'dropdown' });
	});

	it('saves overlapping requests made after adding two draft questions in a row', async () => {
		const first = { id: 'item-1', category: 'New section', type: 'shortText', prompt: '', required: false, page: 0, status: 'draft' };
		const second = { ...first, id: 'item-2', page: 1 };

		const responses = await Promise.all([save(adminState({ questions: [first] })), save(adminState({ questions: [first, second] }))]);

		expect(responses.map((response) => response.status)).toEqual([200, 200]);
		expect(documents.get('questions')?.map((document) => document.id).sort()).toEqual(['item-1', 'item-2']);
	});

	it('keeps the original survey and creation data when an existing question is saved again', async () => {
		const blank = { id: 'item-1', category: 'New section', type: 'shortText', prompt: '', required: false, page: 0, status: 'draft' };
		await save(adminState({ questions: [blank] }));

		await save(adminState({ questions: [{ ...blank, prompt: 'Edited' }] }));

		expect(documents.get('questions')).toHaveLength(1);
		expect(documents.get('questions')?.[0]).toMatchObject({ surveyId: 'main-survey', prompt: { EN: 'Edited' } });
	});
	it('removes cleared display rules when an existing question is saved again', async () => {
		const withRules = {
			id: 'item-1',
			category: 'Context',
			type: 'shortText',
			prompt: 'Follow up',
			required: false,
			page: 0,
			status: 'draft',
			showWhen: { questionId: 'root', optionId: 'yes' },
			skipWhen: { questionId: 'other-root', optionId: 'no' }
		};
		await save(adminState({ questions: [withRules] }));

		const withoutRules = { ...withRules, showWhen: undefined, skipWhen: undefined };
		await save(adminState({ questions: [withoutRules] }));

		expect(documents.get('questions')?.[0]).not.toHaveProperty('showWhen');
		expect(documents.get('questions')?.[0]).not.toHaveProperty('skipWhen');
	});
});

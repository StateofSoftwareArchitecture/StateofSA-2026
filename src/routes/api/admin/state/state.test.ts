import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listCategories: listCategoriesMock } = vi.hoisted(() => ({ listCategories: vi.fn() }));
vi.mock('../../../../lib/server/categories', async (importOriginal) => {
	const original = await importOriginal() as Record<string, unknown>;
	return { ...original, listCategories: listCategoriesMock };
});

const documents = new Map<string, Record<string, unknown>[]>();

function matches(document: Record<string, unknown>, filter: Record<string, unknown>): boolean {
	return Object.entries(filter).every(([key, value]) => {
		if (key === '$or') return (value as Array<Record<string, unknown>>).some((branch) => matches(document, branch));
		if (value && typeof value === 'object' && !Array.isArray(value)) {
			if ('$exists' in value) return (key in document) === value.$exists;
			if ('$gt' in value) return Number(document[key] ?? 0) > Number(value.$gt);
		}
		return document[key] === value;
	});
}

// The mock models the endpoint's relevant unique-index behavior. MongoDB retries an upsert that loses an insert race only when the filter covers every key of the unique index.
const uniqueKeys: Record<string, string[]> = { questions: ['surveyId', 'id'], accounts: ['id'], centralAnswers: ['id'] };

vi.mock('../../../../lib/server/mongodb', () => ({
	getDatabase: async () => ({
		collection: (name: string) => ({
			find: (filter: Record<string, unknown> = {}) => {
				const result = () => (documents.get(name) ?? []).filter((document) => matches(document, filter));
				const cursor = { sort: () => cursor, limit: () => cursor, toArray: async () => result() };
				return cursor;
			},
			insertOne: async (document: Record<string, unknown>) => {
				const stored = documents.get(name) ?? [];
				stored.push(document);
				documents.set(name, stored);
			},
			findOne: async (filter: Record<string, unknown>) => {
				const stored = documents.get(name) ?? [];
				return stored.find((document) => matches(document, filter)) ?? null;
			},
			updateOne: async (
				filter: Record<string, unknown>,
				update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown>; $setOnInsert?: Record<string, unknown>; $inc?: Record<string, number> },
				options?: { upsert?: boolean }
			) => {
				const stored = documents.get(name) ?? [];
				documents.set(name, stored);
				const find = () => stored.find((document) => matches(document, filter));
				let existing = find();
				// Yield between the lookup and the insert so concurrent saves can interleave like real requests.
				await new Promise((resolve) => setTimeout(resolve, 0));
				// Re-evaluate the filter after the yield so concurrent updates observe the latest document state.
				existing = find();
				const keys = uniqueKeys[name] ?? [];
				const duplicate = stored.find((document) => keys.length && keys.every((key) => document[key] === (existing ?? { ...filter, ...update.$setOnInsert })[key]));
				if (!existing && duplicate) {
					if (!keys.every((key) => key in filter)) throw new Error(`E11000 duplicate key error collection: ${name}`);
					existing = find();
				}
				if (!existing && !options?.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
				const next = existing ?? { ...filter, ...update.$setOnInsert };
				Object.assign(next, update.$set);
				for (const [key, value] of Object.entries(update.$inc ?? {})) next[key] = Number(next[key] ?? 0) + Number(value);
				for (const key of Object.keys(update.$unset ?? {})) delete next[key];
				if (!existing) stored.push(next);
				documents.set(name, stored);
				return { acknowledged: true, matchedCount: existing ? 1 : 0, modifiedCount: 1, upsertedCount: existing ? 0 : 1 };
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

async function save(state: Record<string, unknown>, locale?: string) {
	const cookies = locale ? { get: () => locale } : undefined;
	return PUT({ request: new Request('http://localhost/api/admin/state', { method: 'PUT', body: JSON.stringify(state) }), cookies } as unknown as Parameters<typeof PUT>[0]);
}

describe('PUT /api/admin/state persistence', () => {
	const testCategories = [
		{ id: 'new-section-category', name: 'New section', displayPosition: 0, system: false },
		{ id: 'roles-category', name: 'Roles', displayPosition: 1, system: false },
		{ id: 'context-category', name: 'Context', displayPosition: 2, system: false },
		{ id: 'uncategorized-category', name: 'Uncategorized', displayPosition: 100, system: true },
		{ id: 'retired-category', name: 'Retired', displayPosition: 101, system: true }
	];

	beforeEach(() => {
		documents.clear();
		listCategoriesMock.mockResolvedValue(testCategories);
		documents.set('categories', testCategories.map((category) => ({
			...category,
			surveyId: 'main-survey',
			normalizedName: category.name.toLowerCase()
		})));
	});

	it('assigns page numbers from category display order so the survey groups questions by category', async () => {
		const q1 = { id: 'q-1', category: 'Roles', categoryId: 'roles-category', type: 'shortText', prompt: 'Role?', required: false, page: 99, status: 'draft' };
		const q2 = { id: 'q-2', category: 'Context', categoryId: 'context-category', type: 'shortText', prompt: 'Context?', required: false, page: 99, status: 'draft' };
		const q3 = { id: 'q-3', category: 'Roles', categoryId: 'roles-category', type: 'shortText', prompt: 'Title?', required: false, page: 99, status: 'draft' };

		const response = await save(adminState({ questions: [q1, q2, q3] }));

		expect(response.status).toBe(200);
		const saved = documents.get('questions') ?? [];
		// Roles is at displayPosition 1, Context is at displayPosition 2.
		expect(saved.find((document) => document.id === 'q-1')).toMatchObject({ page: 1 });
		expect(saved.find((document) => document.id === 'q-2')).toMatchObject({ page: 2 });
		expect(saved.find((document) => document.id === 'q-3')).toMatchObject({ page: 1 });
	});

	it('preserves other localized values when saving a selected locale', async () => {
		documents.set('questions', [{
			surveyId: 'main-survey',
			id: 'q-localized',
			category: 'Roles',
			categoryId: 'roles-category',
			type: 'shortText',
			prompt: { EN: 'Role?', es: '¿Rol?' },
			description: { EN: 'Pick one', es: 'Elige uno' },
			options: [{ id: 'o1', label: { EN: 'Architect', es: 'Arquitecto' } }],
			status: 'draft'
		}]);
		documents.set('centralAnswers', [{ id: 'a1', text: { EN: 'Yes', es: 'Sí' }, active: true, usedByQuestionIds: ['q-localized'] }]);

		const response = await save(adminState({
			questions: [{
				id: 'q-localized', category: 'Roles', categoryId: 'roles-category', type: 'shortText',
				prompt: '¿Rol actualizado?', description: 'Elige uno actualizado',
				options: [{ id: 'o1', label: 'Arquitecto actualizado' }], status: 'draft'
			}],
			answers: [{ id: 'a1', text: 'Sí actualizado', active: true, usedBy: ['q-localized'] }]
		}), 'es');

		expect(response.status).toBe(200);
		expect(documents.get('questions')?.[0]).toMatchObject({
			prompt: { EN: 'Role?', es: '¿Rol actualizado?' },
			description: { EN: 'Pick one', es: 'Elige uno actualizado' },
			options: [{ label: { EN: 'Architect', es: 'Arquitecto actualizado' } }]
		});
		expect(documents.get('centralAnswers')?.[0]).toMatchObject({ text: { EN: 'Yes', es: 'Sí actualizado' } });
	});

	it('automatically moves retired questions into Retired and restores active questions out of it', async () => {
		const retiredQuestion = {
			id: 'retired-q',
			category: 'Roles',
			categoryId: 'roles-category',
			type: 'shortText',
			prompt: 'Retired question',
			required: false,
			status: 'retired'
		};
		const misplacedActiveQuestion = {
			id: 'active-q',
			category: 'Retired',
			categoryId: 'retired-category',
			retiredFromCategoryId: 'roles-category',
			retiredFromCategory: 'Roles',
			type: 'shortText',
			prompt: 'Active question',
			required: false,
			status: 'draft'
		};

		const response = await save(adminState({ questions: [retiredQuestion, misplacedActiveQuestion] }));

		expect(response.status).toBe(200);
		const saved = documents.get('questions') ?? [];
		expect(saved.find((question) => question.id === retiredQuestion.id)).toMatchObject({
			categoryId: 'retired-category',
			category: 'Retired',
			status: 'retired',
			retiredFromCategoryId: 'roles-category',
			retiredFromCategory: 'Roles'
		});
		expect(saved.find((question) => question.id === misplacedActiveQuestion.id)).toMatchObject({
			categoryId: 'roles-category',
			category: 'Roles',
			status: 'draft'
		});
		expect(saved.find((question) => question.id === misplacedActiveQuestion.id)).not.toHaveProperty('retiredFromCategoryId');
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

		expect(responses.map((response) => response.status)).toEqual([200, 409]);
		expect(documents.get('questions')?.map((document) => document.id).sort()).toEqual(['item-1']);
		expect(documents.get('categories')?.[0]).toHaveProperty('activeWriters', 0);

		const later = { ...first, id: 'item-3', page: 2 };
		const laterResponse = await save(adminState({ questions: [later] }));

		expect(laterResponse.status).toBe(200);
		expect(documents.get('questions')?.map((document) => document.id).sort()).toEqual(['item-1', 'item-3']);
		// Page is assigned from the category display position, not the client-submitted value.
		expect(documents.get('questions')?.find((document) => document.id === 'item-3')).toMatchObject({ prompt: { EN: '' }, page: 0 });
		expect(documents.get('categories')?.[0]).toHaveProperty('activeWriters', 0);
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

	it('persists canonical category IDs for saved and published questions without changing question fields', async () => {
		const question = {
			id: 'category-question',
			category: 'Legacy category',
			categoryId: '  category-1  ',
			type: 'shortText',
			prompt: 'Keep this content',
			description: 'Keep this description',
			required: true,
			page: 2,
			status: 'published',
			showWhen: { questionId: 'root', optionId: 'yes' },
			skipWhen: { questionId: 'other-root', optionId: 'no' }
		};
		documents.set('categories', [{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Legacy category',
			normalizedName: 'legacy-category'
		}]);

		const response = await save(adminState({
			questions: [question],
			surveyPublished: true,
			publishedQuestions: [question]
		}));

		expect(response.status).toBe(200);
		expect(documents.get('questions')?.[0]).toMatchObject({
			id: question.id,
			category: question.category,
			categoryId: 'category-1',
			type: question.type,
			prompt: { EN: question.prompt },
			description: { EN: question.description },
			required: question.required,
			status: question.status,
			displayPosition: 0,
			showWhen: question.showWhen,
			skipWhen: question.skipWhen
		});
		const publishedQuestions = documents.get('surveys')?.[0]?.publishedQuestions as Array<Record<string, unknown>> | undefined;
		expect(publishedQuestions?.[0]).toMatchObject({
			id: question.id,
			category: question.category,
			categoryId: 'category-1',
			type: question.type,
			status: 'published',
			displayPosition: 0,
			showWhen: question.showWhen,
			skipWhen: question.skipWhen
		});
	});

	it('falls back to a managed legacy category when a question has a stale category ID', async () => {
		documents.set('categories', [{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Practice',
			normalizedName: 'practice'
		}]);

		const response = await save(adminState({
			questions: [{
				id: 'stale-question',
				category: ' practice ',
				categoryId: 'stale-category-id',
				type: 'shortText',
				prompt: 'Stale ID',
				required: false,
				page: 0,
				status: 'draft'
			}]
		}));

		expect(response.status).toBe(200);
		expect(documents.get('questions')?.[0]).toMatchObject({ id: 'stale-question', category: 'Practice', categoryId: 'category-1' });
		expect(documents.get('categories')).toEqual([expect.objectContaining({ id: 'category-1', activeWriters: 0 })]);
	});

	it('canonicalizes no-ID legacy names and published snapshots before writing', async () => {
		documents.set('categories', [{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Practice',
			normalizedName: 'practice'
		}]);

		const response = await save(adminState({
			questions: [{
				id: 'legacy-question',
				category: ' practice ',
				type: 'shortText',
				prompt: 'Legacy name',
				required: false,
				page: 0,
				status: 'draft'
			}],
			surveyPublished: true,
			publishedQuestions: [{
				id: 'stale-published',
				category: 'Practice',
				categoryId: 'stale-category-id',
				type: 'shortText',
				prompt: 'Published stale ID',
				required: false,
				page: 0,
				status: 'published'
			}]
		}));

		expect(response.status).toBe(200);
		expect(documents.get('questions')?.[0]).toMatchObject({
			id: 'legacy-question',
			category: 'Practice',
			categoryId: 'category-1'
		});
		expect(documents.get('surveys')?.[0]?.publishedQuestions).toEqual([
			expect.objectContaining({
				id: 'stale-published',
				category: 'Practice',
				categoryId: 'category-1'
			})
		]);
	});

	it('rejects an unknown category ID before writing state', async () => {
		documents.set('categories', [{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Practice',
			normalizedName: 'practice'
		}]);

		const response = await save(adminState({
			questions: [{
				id: 'unknown-category-question',
				category: 'Missing',
				categoryId: 'missing-category-id',
				type: 'shortText',
				prompt: 'Unknown category',
				required: false,
				page: 0,
				status: 'draft'
			}, {
				id: 'unknown-legacy-category-question',
				category: 'Missing by name',
				type: 'shortText',
				prompt: 'Unknown legacy category',
				required: false,
				page: 0,
				status: 'draft'
			}]
		}));

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual(expect.objectContaining({ saved: false }));
		expect(documents.get('questions')).toBeUndefined();
		expect(documents.get('surveys')).toBeUndefined();
	});

	it('rejects a state write that references a category marked for deletion', async () => {
		documents.set('categories', [{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Practice',
			normalizedName: 'practice',
			deletingAt: new Date()
		}]);

		const response = await save(adminState({
			questions: [{
				id: 'blocked-question',
				category: 'Practice',
				categoryId: 'category-1',
				type: 'shortText',
				prompt: 'Blocked',
				required: false,
				page: 0,
				status: 'draft'
			}],
			publishedQuestions: [{
				id: 'blocked-published',
				category: 'Practice',
				categoryId: 'category-1',
				type: 'shortText',
				prompt: 'Blocked published',
				required: false,
				page: 0,
				status: 'published'
			}]
		}));

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual(expect.objectContaining({ saved: false }));
		expect(documents.get('questions')).toBeUndefined();
	});

	it('releases acquired category writers when a later category blocks the state write', async () => {
		documents.set('categories', [
			{ id: 'category-1', surveyId: 'main-survey', name: 'Practice', normalizedName: 'practice' },
			{ id: 'category-2', surveyId: 'main-survey', name: 'Context', normalizedName: 'context', activeWriters: 1 }
		]);

		const response = await save(adminState({
			questions: [
				{ id: 'first', category: 'Practice', categoryId: 'category-1', type: 'shortText', prompt: 'First', required: false, page: 0, status: 'draft' },
				{ id: 'second', category: 'Context', categoryId: 'category-2', type: 'shortText', prompt: 'Second', required: false, page: 0, status: 'draft' }
			]
		}));

		expect(response.status).toBe(409);
		expect(documents.get('questions')).toBeUndefined();
		expect(documents.get('categories')).toEqual(expect.arrayContaining([
			expect.objectContaining({ id: 'category-1', activeWriters: 0 }),
			expect.objectContaining({ id: 'category-2', activeWriters: 1 })
		]));
	});

	it('releases category writers after a successful state write', async () => {
		documents.set('categories', [
			{ id: 'category-1', surveyId: 'main-survey', name: 'Practice', normalizedName: 'practice' }
		]);

		const response = await save(adminState({
			questions: [{
				id: 'leased-question',
				category: 'Practice',
				categoryId: 'category-1',
				type: 'shortText',
				prompt: 'Leased',
				required: false,
				page: 0,
				status: 'draft'
			}]
		}));

		expect(response.status).toBe(200);
		expect(documents.get('categories')).toEqual([expect.objectContaining({ id: 'category-1', activeWriters: 0 })]);
	});
});

import { describe, expect, it } from 'vitest';
import {
	CategoryDuplicateError,
	CategoryInUseError,
	categoryInPublishedSurveyMessage,
	CategoryNotFoundError,
	CategoryProtectedError,
	CategoryValidationError
} from '../admin/category-model';
import {
	acquireCategoryWriters,
	createCategory,
	deleteCategory,
	ensureCategories,
	ensureCategoryIndexes,
	listCategories,
	recoverCategoryDeletion,
	updateCategory
} from './categories';

const surveyId = 'main-survey';

type Document = Record<string, unknown>;
type Update = { $set?: Document; $setOnInsert?: Document; $unset?: Document; $inc?: Record<string, number> };
type FakeCollectionOptions = {
	yieldBeforeUpsertInsert?: boolean;
	afterDeletionMarker?: (documents: Document[]) => void | Promise<void>;
	beforeCategoryRename?: (documents: Document[]) => void | Promise<void>;
};

function matches(document: Document, filter: Document): boolean {
	return Object.entries(filter).every(([key, expected]) => {
		if (key === '$or') return (expected as Document[]).some((branch) => matches(document, branch));
		if (key === '$and') return (expected as Document[]).every((branch) => matches(document, branch));
		if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
			const operators = expected as Document;
			return Object.entries(operators).every(([operator, value]) => {
				if (operator === '$exists') return (key in document) === value;
				if (operator === '$ne') return document[key] !== value;
				if (operator === '$in') return (value as unknown[]).includes(document[key]);
				if (operator === '$gt') return Number(document[key] ?? 0) > Number(value);
				return document[key] === expected;
			});
		}
		return document[key] === expected;
	});
}

function applyUpdate(document: Document, update: Update): void {
	Object.assign(document, update.$setOnInsert ?? {}, update.$set ?? {});
	for (const [key, value] of Object.entries(update.$inc ?? {})) document[key] = Number(document[key] ?? 0) + Number(value);
	for (const key of Object.keys(update.$unset ?? {})) delete document[key];
}

function fakeCollection(initial: Document[] = [], collectionOptions: FakeCollectionOptions = {}) {
	const documents = [...initial];
	const indexes: Array<{ key: Document; options?: Document }> = [];
	let duplicateKeyCount = 0;
	return {
		documents,
		indexes,
		get duplicateKeyCount() {
			return duplicateKeyCount;
		},
		async createIndex(key: Document, options?: Document) {
			indexes.push({ key, options });
			return 'category_unique_index';
		},
		find(filter: Document = {}) {
			const selected = documents.filter((document) => matches(document, filter));
			return {
				sort(sort: Document) {
					const sorted = [...selected].sort((left, right) => {
						for (const [key, direction] of Object.entries(sort)) {
							const difference = String(left[key] ?? '').localeCompare(String(right[key] ?? ''), 'en', { numeric: true });
							if (difference) return Number(direction) * difference;
						}
						return 0;
					});
					return { toArray: async () => sorted };
				}
			};
		},
		async findOne(filter: Document) {
			return documents.find((document) => matches(document, filter)) ?? null;
		},
		async insertOne(document: Document) {
			if (documents.some((existing) => existing.surveyId === document.surveyId && existing.normalizedName === document.normalizedName)) {
				throw Object.assign(new Error('duplicate key'), { code: 11000 });
			}
			documents.push(document);
			return { acknowledged: true, insertedId: document.id };
		},
		async updateOne(filter: Document, update: Update, options?: { upsert?: boolean }) {
			const existing = documents.find((document) => matches(document, filter));
			if (existing) {
				if (update.$set?.name !== undefined && collectionOptions.beforeCategoryRename) {
					await collectionOptions.beforeCategoryRename(documents);
				}
				applyUpdate(existing, { $set: update.$set, $unset: update.$unset, $inc: update.$inc });
				if (update.$set?.deletingAt !== undefined && collectionOptions.afterDeletionMarker) {
					await collectionOptions.afterDeletionMarker(documents);
				}
				return { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
			}
			if (!options?.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
			const document: Document = { ...filter };
			applyUpdate(document, update);
			if (collectionOptions.yieldBeforeUpsertInsert) await Promise.resolve();
			if (update.$set?.deletingAt !== undefined && collectionOptions.afterDeletionMarker) {
				await collectionOptions.afterDeletionMarker(documents);
			}
			if (documents.some((candidate) => candidate.surveyId === document.surveyId && candidate.normalizedName === document.normalizedName)) {
				duplicateKeyCount += 1;
				throw Object.assign(new Error('duplicate key'), { code: 11000 });
			}
			documents.push(document);
			return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, upsertedId: document.id };
		},
		async updateMany(filter: Document, update: Update) {
			let modifiedCount = 0;
			for (const document of documents.filter((candidate) => matches(candidate, filter))) {
				applyUpdate(document, update);
				modifiedCount += 1;
			}
			return { acknowledged: true, matchedCount: modifiedCount, modifiedCount };
		},
		async deleteOne(filter: Document) {
			const index = documents.findIndex((document) => matches(document, filter));
			if (index < 0) return { acknowledged: true, deletedCount: 0 };
			documents.splice(index, 1);
			return { acknowledged: true, deletedCount: 1 };
		}
	};
}

function createDatabase(seed: { categories?: Document[]; questions?: Document[]; publishedQuestions?: Document[]; surveys?: Document[] } = {}, options: FakeCollectionOptions = {}) {
	const collections = {
		categories: fakeCollection(seed.categories, options),
		questions: fakeCollection(seed.questions),
		publishedQuestions: fakeCollection(seed.publishedQuestions),
		surveys: fakeCollection(seed.surveys)
	};
	return {
		collections,
		database: { collection(name: string) { return collections[name as keyof typeof collections]; } }
	};
}

describe('category persistence migration', () => {
	it('creates normalized categories and backfills only missing question IDs', async () => {
		const original = {
			surveyId,
			id: 'q1',
			category: '  Practice ',
			categoryId: undefined,
			prompt: 'Keep me',
			status: 'draft',
			displayPosition: 4,
			showWhen: { questionId: 'root', optionId: 'yes' }
		};
		const existingReference = { id: 'existing-id', surveyId, name: 'Existing', normalizedName: 'existing', displayPosition: 7, system: false };
		const { database, collections } = createDatabase({
			categories: [existingReference],
			questions: [
				original,
				{ surveyId, id: 'q2', category: 'practice', prompt: 'Second', status: 'published', displayPosition: 5 },
				{ surveyId, id: 'q3', category: ' ', prompt: 'Blank', status: 'draft', displayPosition: 6 },
				{ surveyId, id: 'q4', category: 'Existing', categoryId: 'existing-id', prompt: 'Referenced', status: 'draft', displayPosition: 8 }
			]
		});

		await ensureCategories(database as never);
		await ensureCategories(database as never);

		const categories = collections.categories.documents;
		// No new categories are derived from question text; only existing ones are matched.
		expect(categories.filter((category) => category.normalizedName === 'practice')).toHaveLength(0);
		const uncategorized = categories.find((category) => category.normalizedName === 'uncategorized');
		const retired = categories.find((category) => category.normalizedName === 'retired');
		expect(uncategorized).toBeDefined();
		expect(retired).toMatchObject({ system: true, skippable: false });
		expect(Number(retired!.displayPosition)).toBeGreaterThan(Number(uncategorized!.displayPosition));
		// Legacy questions without a matching category in the DB are assigned to Uncategorized.
		expect(collections.questions.documents.find((question) => question.id === 'q1')).toMatchObject({
			category: '  Practice ',
			prompt: 'Keep me',
			status: 'draft',
			displayPosition: 4,
			showWhen: original.showWhen,
			categoryId: uncategorized!.id
		});
		expect(collections.questions.documents.find((question) => question.id === 'q2')?.categoryId).toBe(uncategorized!.id);
		expect(collections.questions.documents.find((question) => question.id === 'q3')?.categoryId).toBe(uncategorized!.id);
		expect(collections.questions.documents.find((question) => question.id === 'q4')?.categoryId).toBe('existing-id');
		expect(collections.questions.documents.find((question) => question.id === 'q4')?.category).toBe('Existing');
	});

	it('moves retired questions into the reserved category and preserves their restoration category', async () => {
		const activeCategory = {
			id: 'practice-id',
			surveyId,
			name: 'Practice',
			normalizedName: 'practice',
			displayPosition: 1,
			system: false,
			skippable: true
		};
		const { database, collections } = createDatabase({
			categories: [activeCategory],
			questions: [
				{ surveyId, id: 'retired-q', categoryId: activeCategory.id, category: activeCategory.name, status: 'retired', skippable: true, prompt: 'Keep question' },
				{ surveyId, id: 'retired-legacy', category: 'Legacy category', status: 'retired', prompt: 'Legacy retired' },
				{ surveyId, id: 'active-q', categoryId: activeCategory.id, category: activeCategory.name, status: 'draft' }
			]
		});

		await ensureCategories(database as never);

		const retired = collections.categories.documents.find((category) => category.normalizedName === 'retired');
		const uncategorized = collections.categories.documents.find((category) => category.normalizedName === 'uncategorized');
		expect(retired).toBeDefined();
		expect(collections.questions.documents.find((question) => question.id === 'retired-q')).toMatchObject({
			categoryId: retired!.id,
			category: 'Retired',
			skippable: false,
			retiredFromCategoryId: activeCategory.id,
			retiredFromCategory: 'Practice'
		});
		expect(collections.questions.documents.find((question) => question.id === 'retired-legacy')).toMatchObject({
			categoryId: retired!.id,
			category: 'Retired',
			retiredFromCategory: 'Legacy category'
		});
		expect(collections.questions.documents.find((question) => question.id === 'active-q')?.categoryId).toBe(activeCategory.id);

		collections.questions.documents.splice(
			collections.questions.documents.findIndex((question) => question.id === 'active-q'),
			1
		);
		expect(await deleteCategory(database as never, activeCategory.id)).toBe(true);
		collections.questions.documents.find((question) => question.id === 'retired-q')!.status = 'draft';
		await ensureCategories(database as never);
		expect(collections.questions.documents.find((question) => question.id === 'retired-q')).toMatchObject({
			categoryId: uncategorized!.id,
			category: 'Uncategorized'
		});
		expect(collections.questions.documents.find((question) => question.id === 'retired-q')).not.toHaveProperty('retiredFromCategoryId');
	});

	it('converges concurrent initialization without creating phantom categories', async () => {
		const { database, collections } = createDatabase(
			{
				questions: [
					{ surveyId, id: 'q1', category: 'Practice' },
					{ surveyId, id: 'q2', category: 'practice' }
				]
			},
			{ yieldBeforeUpsertInsert: true }
		);
		const secondDatabase = { collection: database.collection };

		await Promise.all([ensureCategories(database as never), ensureCategories(secondDatabase as never)]);

		const categories = collections.categories.documents;
		// Legacy question text never creates managed categories.
		expect(categories.filter((category) => category.normalizedName === 'practice')).toHaveLength(0);
		const uncategorized = categories.find((category) => category.normalizedName === 'uncategorized');
		expect(uncategorized).toBeDefined();
		expect(collections.questions.documents.every((question) => question.categoryId === uncategorized!.id)).toBe(true);
	});

	it('creates the required unique index idempotently', async () => {
		const { database, collections } = createDatabase();

		await ensureCategoryIndexes(database as never);
		await ensureCategoryIndexes(database as never);

		expect(collections.categories.indexes[0]).toEqual({ key: { surveyId: 1, normalizedName: 1 }, options: { unique: true } });
	});
});

describe('category CRUD', () => {
	it('rejects blank names and case-insensitive duplicates', async () => {
		const { database } = createDatabase();

		await expect(createCategory(database as never, { surveyId, name: ' ' })).rejects.toBeInstanceOf(CategoryValidationError);
		await createCategory(database as never, { surveyId, name: 'Practice' });
		await expect(createCategory(database as never, { surveyId, name: ' practice ' })).rejects.toBeInstanceOf(CategoryDuplicateError);
	});

	it('persists the skippable category flag and defaults it to false', async () => {
		const { database } = createDatabase();
		const required = await createCategory(database as never, { surveyId, name: 'About You' });
		const optional = await createCategory(database as never, { surveyId, name: 'Web / Distributed - Patterns', skippable: true });

		expect(required.skippable).toBe(false);
		expect(optional.skippable).toBe(true);

		const updated = await updateCategory(database as never, required.id, { skippable: true });
		expect(updated.skippable).toBe(true);

		const retired = (await listCategories(database as never)).find((category) => category.name === 'Retired');
		expect(retired?.displayPosition).toBeGreaterThan(optional.displayPosition);
	});

	it('synchronizes skippability to draft, published, and embedded snapshot questions', async () => {
		const category = {
			id: 'web-patterns',
			surveyId,
			name: 'Web / Distributed - Patterns',
			normalizedName: 'web / distributed - patterns',
			displayPosition: 1,
			system: false,
			skippable: false
		};
		const { database, collections } = createDatabase({
			categories: [category],
			questions: [{ surveyId, id: 'draft-q', categoryId: category.id, category: category.name }],
			publishedQuestions: [{ surveyId, id: 'published-q', categoryId: category.id, category: category.name }],
			surveys: [{ id: surveyId, publishedQuestions: [{ id: 'snapshot-q', categoryId: category.id, category: category.name }] }]
		});

		await updateCategory(database as never, category.id, { skippable: true });

		expect(collections.questions.documents[0]?.skippable).toBe(true);
		expect(collections.publishedQuestions.documents[0]?.skippable).toBe(true);
		const embedded = collections.surveys.documents[0]?.publishedQuestions as Document[] | undefined;
		expect(embedded?.[0]?.skippable).toBe(true);
	});

	it('renames a category, synchronizes legacy strings, and updates display position', async () => {
		const { database, collections } = createDatabase({ questions: [
			{ surveyId, id: 'q1', category: 'Practice', categoryId: 'placeholder', prompt: 'Keep', status: 'draft', displayPosition: 2, showWhen: { questionId: 'root', optionId: 'yes' } }
		] });
		const category = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.questions.documents[0].categoryId = category.id;

		const updated = await updateCategory(database as never, category.id, { name: '  Architecture  ', displayPosition: 3 });

		expect(updated).toMatchObject({ id: category.id, name: 'Architecture', normalizedName: 'architecture', displayPosition: 3 });
		expect(collections.questions.documents[0]).toMatchObject({ categoryId: category.id, category: 'Architecture', prompt: 'Keep', status: 'draft', displayPosition: 2, showWhen: { questionId: 'root', optionId: 'yes' } });

		await updateCategory(database as never, category.id, { name: 'architecture' });
		expect(collections.questions.documents[0]?.category).toBe('architecture');
	});

	it('stores, trims, and clears a category skip button label', async () => {
		const { database, collections } = createDatabase();
		const category = await createCategory(database as never, { surveyId, name: 'Practice' });

		const updated = await updateCategory(database as never, category.id, { skipButtonText: '  Skip Practice  ' });
		expect(updated.skipButtonText).toBe('Skip Practice');
		expect(collections.categories.documents.find((document) => document.id === category.id)?.skipButtonText).toBe('Skip Practice');

		const cleared = await updateCategory(database as never, category.id, { skipButtonText: '' });
		expect(cleared.skipButtonText).toBeUndefined();
		expect(collections.categories.documents.find((document) => document.id === category.id)).not.toHaveProperty('skipButtonText');
		await expect(updateCategory(database as never, category.id, { skipButtonText: 'x'.repeat(81) }))
			.rejects.toThrow('Skip button text must be 80 characters or fewer');
	});

	it('backfills legacy question references before renaming a category', async () => {
		const category = { id: 'practice-id', surveyId, name: 'Practice', normalizedName: 'practice', displayPosition: 1, system: false };
		const { database, collections } = createDatabase({
			categories: [category],
			questions: [{ surveyId, id: 'q1', category: 'Practice', prompt: 'Keep' }]
		});

		const updated = await updateCategory(database as never, category.id, { surveyId, name: 'Architecture' });

		expect(updated).toMatchObject({ id: category.id, surveyId, name: 'Architecture', normalizedName: 'architecture' });
		expect(collections.questions.documents[0]).toMatchObject({ categoryId: category.id, category: 'Architecture' });
		expect(collections.categories.documents.filter((document) => document.surveyId === surveyId && document.id === category.id)).toHaveLength(1);
	});

	it('renames embedded published snapshots and stale question references by legacy normalized name', async () => {
		const category = { id: 'practice-id', surveyId, name: 'Practice', normalizedName: 'practice', displayPosition: 1, system: false };
		const { database, collections } = createDatabase({
			categories: [category],
			questions: [
				{ surveyId, id: 'stale-question', categoryId: 'stale-id', category: ' Practice ', prompt: 'Migrate stale' }
			],
			publishedQuestions: [
				{ surveyId, id: 'separate-canonical', categoryId: category.id, category: 'Practice', prompt: 'Keep separate canonical' },
				{ surveyId, id: 'separate-legacy', category: ' practice ', prompt: 'Migrate separate legacy' },
				{ surveyId, id: 'separate-stale', categoryId: 'stale-id', category: 'Practice', prompt: 'Migrate separate stale' },
				{ surveyId: 'other-survey', id: 'separate-other', categoryId: category.id, category: 'Practice', prompt: 'Leave other survey' }
			],
			surveys: [{
				id: surveyId,
				publishedQuestions: [
					{ id: 'canonical', categoryId: category.id, category: 'Practice', prompt: 'Keep canonical' },
					{ id: 'legacy', category: ' practice ', prompt: 'Migrate legacy' },
					{ id: 'stale', categoryId: 'stale-id', category: 'Practice', prompt: 'Migrate stale snapshot' },
					{ id: 'other', categoryId: 'other-id', category: 'Other', prompt: 'Leave other' }
				]
			}, {
				id: 'other-survey',
				publishedQuestions: [
					{ id: 'other-survey-question', categoryId: category.id, category: 'Practice', prompt: 'Leave other survey' }
				]
			}]
		});

		await updateCategory(database as never, category.id, { name: 'Architecture' });

		expect(collections.questions.documents[0]).toMatchObject({
			id: 'stale-question',
			categoryId: category.id,
			category: 'Architecture'
		});
		expect(collections.surveys.documents[0]?.publishedQuestions).toEqual([
			{ id: 'canonical', categoryId: category.id, category: 'Architecture', prompt: 'Keep canonical' },
			{ id: 'legacy', categoryId: category.id, category: 'Architecture', prompt: 'Migrate legacy' },
			{ id: 'stale', categoryId: category.id, category: 'Architecture', prompt: 'Migrate stale snapshot' },
			{ id: 'other', categoryId: 'other-id', category: 'Other', prompt: 'Leave other' }
		]);
		expect(collections.surveys.documents[1]?.publishedQuestions).toEqual([
			{ id: 'other-survey-question', categoryId: category.id, category: 'Practice', prompt: 'Leave other survey' }
		]);
		expect(collections.publishedQuestions.documents).toEqual([
			{ surveyId, id: 'separate-canonical', categoryId: category.id, category: 'Architecture', prompt: 'Keep separate canonical' },
			{ surveyId, id: 'separate-legacy', categoryId: category.id, category: 'Architecture', prompt: 'Migrate separate legacy' },
			{ surveyId, id: 'separate-stale', categoryId: category.id, category: 'Architecture', prompt: 'Migrate separate stale' },
			{ surveyId: 'other-survey', id: 'separate-other', categoryId: category.id, category: 'Practice', prompt: 'Leave other survey' }
		]);

		await expect(deleteCategory(database as never, category.id)).rejects.toBeInstanceOf(CategoryInUseError);
	});

	it('rejects renames while deletion is marked and holds the lease against concurrent deletion', async () => {
		const markedCategory = { id: 'marked-id', surveyId, name: 'Practice', normalizedName: 'practice', displayPosition: 1, system: false, deletingAt: new Date() };
		const marked = createDatabase({ categories: [markedCategory] });
		await expect(updateCategory(marked.database as never, markedCategory.id, { name: 'Architecture' }))
			.rejects.toBeInstanceOf(CategoryInUseError);
		expect(marked.collections.categories.documents[0]).toMatchObject({ name: 'Practice', deletingAt: markedCategory.deletingAt });

		const options: FakeCollectionOptions = {};
		const { database, collections } = createDatabase({}, options);
		const category = await createCategory(database as never, { surveyId, name: 'Practice' });
		options.beforeCategoryRename = async () => {
			await expect(deleteCategory(database as never, category.id)).rejects.toBeInstanceOf(CategoryInUseError);
		};

		await expect(updateCategory(database as never, category.id, { name: 'Architecture' })).resolves.toMatchObject({ name: 'Architecture' });
		expect(collections.categories.documents.find((document) => document.id === category.id)).toMatchObject({
			name: 'Architecture',
			activeWriters: 0
		});
	});

	it('returns the updated category from the requested survey when IDs overlap', async () => {
		const otherSurveyCategory = { id: 'shared-id', surveyId: 'other-survey', name: 'Other', normalizedName: 'other', displayPosition: 0, system: false };
		const requestedSurveyCategory = { id: 'shared-id', surveyId: surveyId, name: 'Practice', normalizedName: 'practice', displayPosition: 1, system: false };
		const { database, collections } = createDatabase({ categories: [otherSurveyCategory, requestedSurveyCategory] });

		const updated = await updateCategory(database as never, requestedSurveyCategory.id, { surveyId, name: 'Architecture' });

		expect(updated).toMatchObject({ id: requestedSurveyCategory.id, surveyId, name: 'Architecture', normalizedName: 'architecture' });
		expect(collections.categories.documents.find((document) => document.surveyId === 'other-survey')).toMatchObject({
			id: requestedSurveyCategory.id,
			surveyId: 'other-survey',
			name: 'Other',
			normalizedName: 'other'
		});
	});

	it('rejects duplicate renames and reports missing categories', async () => {
		const { database } = createDatabase();
		const first = await createCategory(database as never, { surveyId, name: 'Practice' });
		await createCategory(database as never, { surveyId, name: 'Architecture' });

		await expect(updateCategory(database as never, first.id, { name: ' architecture ' })).rejects.toBeInstanceOf(CategoryDuplicateError);
		await expect(updateCategory(database as never, 'missing', { name: 'Other' })).rejects.toBeInstanceOf(CategoryNotFoundError);
		await expect(deleteCategory(database as never, 'missing')).rejects.toBeInstanceOf(CategoryNotFoundError);
	});

	it('protects both reserved categories from changes and rejects deletion while a question references a category', async () => {
		const { database, collections } = createDatabase();
		const categories = await listCategories(database as never);
		const reserved = categories.filter((category) => category.system);
		expect(reserved.map((category) => category.name)).toEqual(expect.arrayContaining(['Uncategorized', 'Retired']));
		for (const category of reserved) {
			await expect(updateCategory(database as never, category.id, { name: 'Changed' })).rejects.toBeInstanceOf(CategoryProtectedError);
			await expect(updateCategory(database as never, category.id, { displayPosition: 10 })).rejects.toBeInstanceOf(CategoryProtectedError);
			await expect(updateCategory(database as never, category.id, { skippable: true })).rejects.toBeInstanceOf(CategoryProtectedError);
			await expect(deleteCategory(database as never, category.id)).rejects.toBeInstanceOf(CategoryProtectedError);
		}

		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.questions.documents.push({ surveyId, id: 'q1', categoryId: inUse.id, category: 'Practice' });
		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);

		collections.questions.documents.length = 0;
		expect(await deleteCategory(database as never, inUse.id)).toBe(true);
	});
	it('rejects deletion while a published snapshot references a category ID', async () => {
		const { database, collections } = createDatabase();
		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.publishedQuestions.documents.push({ surveyId, id: 'published-q1', categoryId: inUse.id, category: 'Practice' });

		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);
	});

	it('explains whether live questions or only the published survey block a deletion', async () => {
		const { database, collections } = createDatabase();
		const live = await createCategory(database as never, { surveyId, name: 'Live' });
		const stale = await createCategory(database as never, { surveyId, name: 'Stale' });
		collections.questions.documents.push({ surveyId, id: 'q-live', categoryId: live.id, category: 'Live' });
		collections.publishedQuestions.documents.push({ surveyId, id: 'q-stale', categoryId: stale.id, category: 'Stale' });

		await expect(deleteCategory(database as never, live.id)).rejects.toThrow('The category is in use by one or more questions');
		await expect(deleteCategory(database as never, stale.id)).rejects.toThrow(categoryInPublishedSurveyMessage);
	});

	it('rejects deletion while a published snapshot retains a legacy category name', async () => {
		const { database, collections } = createDatabase();
		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.publishedQuestions.documents.push({ surveyId, id: 'published-q2', category: ' practice ' });

		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);
	});
	it('rejects deletion when an unknown category ID retains the managed legacy name', async () => {
		const { database, collections } = createDatabase();
		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.questions.documents.push({
			surveyId,
			id: 'stale-category-question',
			categoryId: 'stale-category-id',
			category: ' practice '
		});

		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);
	});

	it('rejects deletion while the survey embeds a published snapshot by ID or legacy name', async () => {
		const { database, collections } = createDatabase({
			surveys: [{
				id: surveyId,
				publishedQuestions: [
					{ id: 'embedded-id', categoryId: 'practice-id', category: 'Practice' },
					{ id: 'embedded-name', category: ' practice ' }
				]
			}]
		});
		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.surveys.documents[0]!.publishedQuestions = [
			{ id: 'embedded-id', categoryId: inUse.id, category: 'Practice' },
			{ id: 'embedded-name', category: ' practice ' }
		];

		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);
	});

	it('clears the deletion marker when a pre-marker state write appears during the post-marker scan', async () => {
		const options: FakeCollectionOptions = {};
		const { database, collections } = createDatabase({}, options);
		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		options.afterDeletionMarker = () => {
			collections.questions.documents.push({ surveyId, id: 'race-question', categoryId: inUse.id, category: 'Practice' });
		};

		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);
		expect(collections.categories.documents.find((document) => document.id === inUse.id)).not.toHaveProperty('deletingAt');
	});

	it('blocks a deletion marker while a writer lease is active', async () => {
		const category = { id: 'practice-id', surveyId, name: 'Practice', normalizedName: 'practice', displayPosition: 1, system: false, activeWriters: 1 };
		const { database, collections } = createDatabase({ categories: [category] });

		await expect(deleteCategory(database as never, category.id)).rejects.toBeInstanceOf(CategoryInUseError);
		expect(collections.categories.documents[0]).not.toHaveProperty('deletingAt');
	});

	it('prevents a writer from acquiring a lease after deletion marks a category', async () => {
		const options: FakeCollectionOptions = {};
		const { database, collections } = createDatabase({}, options);
		const category = await createCategory(database as never, { surveyId, name: 'Practice' });
		let writerLease: string[] | null | undefined;
		options.afterDeletionMarker = async () => {
			writerLease = await acquireCategoryWriters(database as never, [{ categoryId: category.id }], surveyId);
		};

		await expect(deleteCategory(database as never, category.id)).resolves.toBe(true);
		expect(writerLease).toBeNull();
		expect(collections.categories.documents.find((document) => document.id === category.id)).toBeUndefined();
	});

	it('leaves a failed cleanup marker recoverable by an administrator', async () => {
		const { database, collections } = createDatabase();
		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		const cleanupError = new Error('category cleanup failed');
		const deleteOne = collections.categories.deleteOne;
		collections.categories.deleteOne = async () => {
			throw cleanupError;
		};

		await expect(deleteCategory(database as never, inUse.id)).rejects.toBe(cleanupError);
		expect(collections.categories.documents.find((document) => document.id === inUse.id)).toHaveProperty('deletingAt');

		collections.categories.deleteOne = deleteOne;
		expect(await recoverCategoryDeletion(database as never, inUse.id, surveyId)).toBe(true);
		expect(collections.categories.documents.find((document) => document.id === inUse.id)).not.toHaveProperty('deletingAt');
	});

	it('leaves a marker when cleanup cannot clear it, then recovers it', async () => {
		const { database, collections } = createDatabase();
		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.questions.documents.push({ surveyId, id: 'q1', categoryId: inUse.id, category: 'Practice' });
		const updateOne = collections.categories.updateOne;
		collections.categories.updateOne = async (filter, update, options) => {
			if (update.$unset?.deletingAt !== undefined) throw new Error('marker cleanup failed');
			return updateOne(filter, update, options);
		};

		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);
		expect(collections.categories.documents.find((document) => document.id === inUse.id)).toHaveProperty('deletingAt');

		collections.categories.updateOne = updateOne;
		expect(await recoverCategoryDeletion(database as never, inUse.id, surveyId)).toBe(true);
		expect(collections.categories.documents.find((document) => document.id === inUse.id)).not.toHaveProperty('deletingAt');
	});

	it('rejects recovery while active writers remain', async () => {
		const category = { id: 'practice-id', surveyId, name: 'Practice', normalizedName: 'practice', displayPosition: 1, system: false, deletingAt: new Date(), activeWriters: 1 };
		const { database } = createDatabase({ categories: [category] });

		await expect(recoverCategoryDeletion(database as never, category.id, surveyId)).rejects.toBeInstanceOf(CategoryInUseError);
	});

	it('lists categories in stable display order', async () => {
		const { database } = createDatabase();
		const later = await createCategory(database as never, { surveyId, name: 'Later', displayPosition: 9 });
		const earlier = await createCategory(database as never, { surveyId, name: 'Earlier', displayPosition: 1 });

		expect((await listCategories(database as never)).map((category) => category.id)).toEqual(expect.arrayContaining([later.id, earlier.id]));
		expect((await listCategories(database as never)).findIndex((category) => category.id === earlier.id)).toBeLessThan(
			(await listCategories(database as never)).findIndex((category) => category.id === later.id)
		);
	});
});

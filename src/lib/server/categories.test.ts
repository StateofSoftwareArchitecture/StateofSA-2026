import { describe, expect, it } from 'vitest';
import {
	CategoryDuplicateError,
	CategoryInUseError,
	CategoryNotFoundError,
	CategoryProtectedError,
	CategoryValidationError
} from '../admin/category-model';
import {
	createCategory,
	deleteCategory,
	ensureCategories,
	ensureCategoryIndexes,
	listCategories,
	updateCategory
} from './categories';

const surveyId = 'main-survey';

type Document = Record<string, unknown>;
type Update = { $set?: Document; $setOnInsert?: Document; $unset?: Document };
type FakeCollectionOptions = { yieldBeforeUpsertInsert?: boolean };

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
				return document[key] === expected;
			});
		}
		return document[key] === expected;
	});
}

function applyUpdate(document: Document, update: Update): void {
	Object.assign(document, update.$setOnInsert ?? {}, update.$set ?? {});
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
				applyUpdate(existing, { $set: update.$set, $unset: update.$unset });
				return { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
			}
			if (!options?.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };
			const document: Document = { ...filter };
			applyUpdate(document, update);
			if (collectionOptions.yieldBeforeUpsertInsert) await Promise.resolve();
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

function createDatabase(seed: { categories?: Document[]; questions?: Document[] } = {}, options: FakeCollectionOptions = {}) {
	const collections = {
		categories: fakeCollection(seed.categories, options),
		questions: fakeCollection(seed.questions)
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
		const practice = categories.filter((category) => category.normalizedName === 'practice');
		expect(practice).toHaveLength(1);
		expect(categories.filter((category) => category.normalizedName === 'uncategorized')).toHaveLength(1);
		expect(collections.questions.documents.find((question) => question.id === 'q1')).toMatchObject({
			category: '  Practice ',
			prompt: 'Keep me',
			status: 'draft',
			displayPosition: 4,
			showWhen: original.showWhen,
			categoryId: practice[0].id
		});
		expect(collections.questions.documents.find((question) => question.id === 'q2')?.categoryId).toBe(practice[0].id);
		expect(collections.questions.documents.find((question) => question.id === 'q3')?.categoryId).toBe(
			categories.find((category) => category.normalizedName === 'uncategorized')?.id
		);
		expect(collections.questions.documents.find((question) => question.id === 'q4')?.categoryId).toBe('existing-id');
		expect(collections.questions.documents.find((question) => question.id === 'q4')?.category).toBe('Existing');
	});

	it('converges concurrent initialization through duplicate-key recovery', async () => {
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
		const practice = categories.filter((category) => category.normalizedName === 'practice');
		expect(practice).toHaveLength(1);
		expect(collections.categories.duplicateKeyCount).toBeGreaterThan(0);
		expect(new Set(categories.map((category) => category.id))).toContain(practice[0].id);
		expect(collections.questions.documents.every((question) => {
			const categoryId = question.categoryId;
			return typeof categoryId === 'string' && categories.some((category) => category.id === categoryId);
		})).toBe(true);
		expect(new Set(collections.questions.documents.map((question) => question.categoryId))).toEqual(new Set([practice[0].id]));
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

	it('protects Uncategorized and rejects deletion while a question references a category', async () => {
		const { database, collections } = createDatabase();
		const categories = await listCategories(database as never);
		const uncategorized = categories.find((category) => category.system);
		expect(uncategorized).toBeDefined();
		await expect(deleteCategory(database as never, uncategorized!.id)).rejects.toBeInstanceOf(CategoryProtectedError);

		const inUse = await createCategory(database as never, { surveyId, name: 'Practice' });
		collections.questions.documents.push({ surveyId, id: 'q1', categoryId: inUse.id, category: 'Practice' });
		await expect(deleteCategory(database as never, inUse.id)).rejects.toBeInstanceOf(CategoryInUseError);

		collections.questions.documents.length = 0;
		expect(await deleteCategory(database as never, inUse.id)).toBe(true);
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

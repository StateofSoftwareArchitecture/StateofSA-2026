import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import {
	CategoryDuplicateError,
	CategoryInUseError,
	CategoryNotFoundError,
	CategoryProtectedError,
	CategoryValidationError,
	isProtectedCategory,
	normalizeCategoryKey,
	normalizeCategoryName,
	uncategorizedCategoryName,
	uncategorizedCategoryKey,
	type Category
} from '../admin/category-model';

export const defaultCategorySurveyId = 'main-survey';

export interface CategoryCreateInput {
	name: unknown;
	surveyId?: string;
	displayPosition?: number;
}

export interface CategoryUpdateInput {
	name?: unknown;
	surveyId?: string;
	displayPosition?: number;
}

type Document = Record<string, unknown>;
type Update = {
	$set?: Document;
	$setOnInsert?: Document;
	$unset?: Document;
};
type UpdateResult = { matchedCount?: number; modifiedCount?: number; upsertedCount?: number; deletedCount?: number };
type Cursor = { sort: (sort: Document) => { toArray: () => Promise<Document[]> } };
type Collection = {
	createIndex?: (key: Document, options?: Document) => Promise<string>;
	find: (filter?: Document) => Cursor;
	findOne: (filter: Document) => Promise<Document | null>;
	insertOne: (document: Document) => Promise<unknown>;
	updateOne: (filter: Document, update: Update, options?: { upsert?: boolean }) => Promise<UpdateResult>;
	updateMany?: (filter: Document, update: Update) => Promise<UpdateResult>;
	deleteOne: (filter: Document) => Promise<UpdateResult>;
};
type CategoryDatabase = Pick<Db, 'collection'>;

const initialization = new WeakMap<object, Map<string, Promise<void>>>();

function collection(database: CategoryDatabase, name: string): Collection {
	return database.collection(name) as unknown as Collection;
}

function surveyIdFor(value: unknown): string {
	return typeof value === 'string' && value.trim() ? value.trim() : defaultCategorySurveyId;
}

function categoryFromDocument(document: Document): Category {
	const name = normalizeCategoryName(document.name);
	return {
		id: String(document.id),
		surveyId: String(document.surveyId ?? defaultCategorySurveyId),
		name,
		displayPosition: Number.isInteger(document.displayPosition) ? Number(document.displayPosition) : 0,
		system: document.system === true,
		normalizedName: typeof document.normalizedName === 'string'
			? document.normalizedName
			: normalizeCategoryKey(name)
	};
}

function duplicateKey(cause: unknown): boolean {
	return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 11000;
}

async function toArray(collectionToRead: Collection, filter: Document): Promise<Document[]> {
	return collectionToRead.find(filter).sort({}).toArray();
}

async function highestPosition(database: CategoryDatabase, surveyId: string): Promise<number> {
	const categories = await toArray(collection(database, 'categories'), { surveyId });
	return categories.reduce((highest, category) => {
		const position = Number(category.displayPosition);
		return Number.isInteger(position) ? Math.max(highest, position) : highest;
	}, -1);
}

async function upsertCategory(
	database: CategoryDatabase,
	surveyId: string,
	name: string,
	system: boolean,
	displayPosition: number
): Promise<Category> {
	const normalizedName = normalizeCategoryKey(name);
	const categories = collection(database, 'categories');
	const filter = { surveyId, normalizedName };
	const now = new Date();
	const document = {
		id: randomUUID(),
		surveyId,
		name,
		normalizedName,
		displayPosition,
		system,
		createdAt: now,
		updatedAt: now
	};

	try {
		await categories.updateOne(filter, { $setOnInsert: document }, { upsert: true });
	} catch (cause) {
		if (!duplicateKey(cause)) throw cause;
	}

	const existing = await categories.findOne(filter);
	if (!existing) {
		throw new Error(`Category upsert did not return ${normalizedName}`);
	}
	return categoryFromDocument(existing);
}

async function migrateCategories(database: CategoryDatabase, surveyId: string): Promise<void> {
	await ensureCategoryIndexes(database);
	const categories = collection(database, 'categories');
	const questions = collection(database, 'questions');
	const known = new Map<string, Category>();
	const uncategorized = await upsertCategory(database, surveyId, uncategorizedCategoryName, true, 0);
	known.set(uncategorized.normalizedName, uncategorized);

	const legacyQuestions = await toArray(questions, { surveyId });
	let nextPosition = Math.max(0, await highestPosition(database, surveyId));
	for (const question of legacyQuestions) {
		const key = typeof question.categoryId === 'string' && question.categoryId.trim()
			? undefined
			: normalizeCategoryKey(normalizeCategoryName(question.category));
		if (!key) continue;

		let category = known.get(key);
		if (!category) {
			const existing = await categories.findOne({ surveyId, normalizedName: key });
			if (existing) {
				category = categoryFromDocument(existing);
			} else {
				nextPosition = Math.max(nextPosition + 1, 1);
				category = await upsertCategory(database, surveyId, normalizeCategoryName(question.category), false, nextPosition);
			}
			known.set(key, category);
		}

		if (typeof question.categoryId === 'string' && question.categoryId.trim()) continue;
		const filter = typeof question.id === 'string'
			? { surveyId, id: question.id }
			: question._id !== undefined
				? { _id: question._id }
				: undefined;
		if (!filter) continue;
		await questions.updateOne(filter, { $set: { categoryId: category.id } });
	}
}

export async function ensureCategoryIndexes(database: CategoryDatabase): Promise<void> {
	const categories = collection(database, 'categories');
	if (categories.createIndex) {
		await categories.createIndex({ surveyId: 1, normalizedName: 1 }, { unique: true });
	}
}

export async function ensureCategories(database: CategoryDatabase, surveyId = defaultCategorySurveyId): Promise<void> {
	const normalizedSurveyId = surveyIdFor(surveyId);
	let bySurvey = initialization.get(database as object);
	if (!bySurvey) {
		bySurvey = new Map();
		initialization.set(database as object, bySurvey);
	}
	const pending = bySurvey.get(normalizedSurveyId);
	if (pending) return pending;

	const run = migrateCategories(database, normalizedSurveyId);
	const tracked = run.finally(() => {
		if (bySurvey?.get(normalizedSurveyId) === tracked) bySurvey.delete(normalizedSurveyId);
	});
	bySurvey.set(normalizedSurveyId, tracked);
	return tracked;
}

export async function listCategories(database: CategoryDatabase, surveyId = defaultCategorySurveyId): Promise<Category[]> {
	const normalizedSurveyId = surveyIdFor(surveyId);
	await ensureCategories(database, normalizedSurveyId);
	const documents = await collection(database, 'categories').find({ surveyId: normalizedSurveyId }).sort({ displayPosition: 1, name: 1 }).toArray();
	return documents.map(categoryFromDocument);
}

export async function createCategory(database: CategoryDatabase, input: CategoryCreateInput): Promise<Category> {
	if (typeof input.name !== 'string' || !input.name.trim()) throw new CategoryValidationError();
	const surveyId = surveyIdFor(input.surveyId);
	const name = input.name.trim();
	const normalizedName = normalizeCategoryKey(name);
	if (input.displayPosition !== undefined && (!Number.isInteger(input.displayPosition) || input.displayPosition < 0)) {
		throw new CategoryValidationError('Category display position must be a non-negative integer');
	}
	await ensureCategories(database, surveyId);
	const categories = collection(database, 'categories');
	if (await categories.findOne({ surveyId, normalizedName })) throw new CategoryDuplicateError();
	const displayPosition = input.displayPosition ?? (await highestPosition(database, surveyId)) + 1;
	const now = new Date();
	const document = {
		id: randomUUID(),
		surveyId,
		name,
		normalizedName,
		displayPosition,
		system: false,
		createdAt: now,
		updatedAt: now
	};
	try {
		await categories.insertOne(document);
	} catch (cause) {
		if (duplicateKey(cause)) throw new CategoryDuplicateError();
		throw cause;
	}
	return categoryFromDocument(document);
}

export async function updateCategory(database: CategoryDatabase, id: string, input: CategoryUpdateInput): Promise<Category> {
	const categories = collection(database, 'categories');
	const filter = input.surveyId ? { id, surveyId: surveyIdFor(input.surveyId) } : { id };
	const existingDocument = await categories.findOne(filter);
	if (!existingDocument) throw new CategoryNotFoundError();
	const existing = categoryFromDocument(existingDocument);
	if (input.name !== undefined && (typeof input.name !== 'string' || !input.name.trim())) throw new CategoryValidationError();
	if (input.displayPosition !== undefined && (!Number.isInteger(input.displayPosition) || input.displayPosition < 0)) {
		throw new CategoryValidationError('Category display position must be a non-negative integer');
	}
	if (input.name !== undefined && isProtectedCategory(existing)) throw new CategoryProtectedError();

	await ensureCategories(database, existing.surveyId);

	const update: Document = {
		updatedAt: new Date(),
		...(input.name !== undefined ? {
			name: input.name.trim(),
			normalizedName: normalizeCategoryKey(input.name)
		} : {}),
		...(input.displayPosition !== undefined ? { displayPosition: input.displayPosition } : {})
	};
	if (input.name !== undefined) {
		const duplicate = await categories.findOne({ surveyId: existing.surveyId, normalizedName: normalizeCategoryKey(input.name) });
		if (duplicate && String(duplicate.id) !== existing.id) throw new CategoryDuplicateError();
	}
	try {
		await categories.updateOne(filter, { $set: update });
	} catch (cause) {
		if (duplicateKey(cause)) throw new CategoryDuplicateError();
		throw cause;
	}
	if (input.name !== undefined && input.name.trim() !== existing.name) {
		const questions = collection(database, 'questions');
		if (questions.updateMany) {
			await questions.updateMany({ surveyId: existing.surveyId, categoryId: existing.id }, { $set: { category: input.name.trim() } });
		} else {
			for (const question of await toArray(questions, { surveyId: existing.surveyId, categoryId: existing.id })) {
				if (question.id !== undefined) await questions.updateOne({ surveyId: existing.surveyId, id: question.id }, { $set: { category: input.name.trim() } });
			}
		}
	}
	const updated = await categories.findOne({ id: existing.id, surveyId: existing.surveyId });
	return updated ? categoryFromDocument(updated) : { ...existing, ...update, normalizedName: String(update.normalizedName ?? existing.normalizedName), name: String(update.name ?? existing.name), displayPosition: Number(update.displayPosition ?? existing.displayPosition) };
}

export async function deleteCategory(database: CategoryDatabase, id: string, surveyId?: string): Promise<boolean> {
	const categories = collection(database, 'categories');
	const filter = surveyId ? { id, surveyId: surveyIdFor(surveyId) } : { id };
	const document = await categories.findOne(filter);
	if (!document) throw new CategoryNotFoundError();
	const category = categoryFromDocument(document);
	if (isProtectedCategory(category)) throw new CategoryProtectedError();

	const questions = collection(database, 'questions');
	const byId = await questions.findOne({ surveyId: category.surveyId, categoryId: category.id });
	if (byId) throw new CategoryInUseError();
	const allQuestions = await toArray(questions, { surveyId: category.surveyId });
	if (allQuestions.some((question) => {
		if (question.categoryId === category.id) return true;
		return !(typeof question.categoryId === 'string' && question.categoryId.trim())
			&& normalizeCategoryKey(normalizeCategoryName(question.category)) === category.normalizedName;
	})) throw new CategoryInUseError();

	const result = await categories.deleteOne(filter);
	if (result.deletedCount !== 1) throw new CategoryNotFoundError();
	return true;
}

export type { Category } from '../admin/category-model';
export { uncategorizedCategoryKey };

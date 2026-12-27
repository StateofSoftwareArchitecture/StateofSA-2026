import { randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import {
	CategoryDuplicateError,
	CategoryInUseError,
	categoryInPublishedSurveyMessage,
	CategoryNotFoundError,
	CategoryProtectedError,
	CategoryValidationError,
	isProtectedCategory,
	normalizeCategoryKey,
	normalizeCategoryName,
	retiredCategoryKey,
	retiredCategoryName,
	uncategorizedCategoryName,
	type Category
} from '../admin/category-model';

export const defaultCategorySurveyId = 'main-survey';

export interface CategoryCreateInput {
	name: unknown;
	surveyId?: string;
	displayPosition?: number;
	skippable?: unknown;
}

export interface CategoryUpdateInput {
	name?: unknown;
	surveyId?: string;
	displayPosition?: number;
	skippable?: unknown;
	skipButtonText?: unknown;
}

type Document = Record<string, unknown>;
type Update = {
	$set?: Document;
	$setOnInsert?: Document;
	$unset?: Document;
	$inc?: Record<string, number>;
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

function optionalCollection(database: CategoryDatabase, name: string): Collection | undefined {
	const candidate = database.collection(name) as unknown as Collection | undefined;
	return candidate && typeof candidate.find === 'function' ? candidate : undefined;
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
		skippable: document.skippable === true,
		skipButtonText: typeof document.skipButtonText === 'string' && document.skipButtonText.trim()
			? document.skipButtonText.trim()
			: undefined,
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

function questionReferencesCategory(
	question: Document,
	category: Category,
	managedCategoryIds: ReadonlySet<string>
): boolean {
	const categoryId = typeof question.categoryId === 'string' ? question.categoryId.trim() : '';
	if (categoryId === category.id) return true;
	if (categoryId && managedCategoryIds.has(categoryId)) return false;
	return normalizeCategoryKey(normalizeCategoryName(question.category)) === category.normalizedName;
}
function questionDocumentFilter(question: Document, surveyId: string): Document | undefined {
	if (question.id !== undefined) return { surveyId, id: question.id };
	if (question._id !== undefined) return { surveyId, _id: question._id };
	return undefined;
}

async function migrateQuestionCollection(
	questions: Collection | undefined,
	surveyId: string,
	category: Category,
	renamedName: string,
	managedCategoryIds: ReadonlySet<string>
): Promise<void> {
	if (!questions) return;
	for (const question of await toArray(questions, { surveyId })) {
		if (!questionReferencesCategory(question, category, managedCategoryIds)) continue;
		const filter = questionDocumentFilter(question, surveyId);
		if (filter) await questions.updateOne(filter, { $set: { categoryId: category.id, category: renamedName } });
	}
}

async function updateQuestionSkippability(
	questions: Collection | undefined,
	surveyId: string,
	category: Category,
	managedCategoryIds: ReadonlySet<string>,
	skippable: boolean
): Promise<void> {
	if (!questions) return;
	for (const question of await toArray(questions, { surveyId })) {
		if (!questionReferencesCategory(question, category, managedCategoryIds)) continue;
		const filter = questionDocumentFilter(question, surveyId);
		if (filter) await questions.updateOne(filter, { $set: { skippable } });
	}
}

function surveyDocumentFilter(survey: Document, surveyId: string): Document {
	if (survey.id !== undefined) return { id: survey.id };
	if (survey.surveyId !== undefined) return { surveyId: survey.surveyId };
	return { surveyId };
}

async function categoryIsReferenced(
	collectionToRead: Collection | undefined,
	category: Category,
	managedCategoryIds: ReadonlySet<string>
): Promise<boolean> {
	if (!collectionToRead) return false;
	const byId = await collectionToRead.findOne({ surveyId: category.surveyId, categoryId: category.id });
	if (byId) return true;
	const allQuestions = await toArray(collectionToRead, { surveyId: category.surveyId });
	return allQuestions.some((question) => questionReferencesCategory(question, category, managedCategoryIds));
}

async function surveyContainsCategory(
	database: CategoryDatabase,
	category: Category,
	managedCategoryIds: ReadonlySet<string>
): Promise<boolean> {
	const surveys = optionalCollection(database, 'surveys');
	if (!surveys) return false;
	const allSurveys = await toArray(surveys, {});
	return allSurveys.some((survey) => {
		const surveyId = survey.id ?? survey.surveyId;
		if (surveyId !== undefined && String(surveyId) !== category.surveyId) return false;
		const publishedQuestions = survey.publishedQuestions;
		return Array.isArray(publishedQuestions)
			&& publishedQuestions.some((question): question is Document =>
				typeof question === 'object'
				&& question !== null
				&& questionReferencesCategory(question as Document, category, managedCategoryIds)
			);
	});
}

// Live questions and the published snapshot are reported separately because the administrator fixes them differently.
async function categoryReferenceSource(database: CategoryDatabase, category: Category): Promise<'questions' | 'published' | null> {
	const managedCategoryIds = new Set(
		(await toArray(collection(database, 'categories'), { surveyId: category.surveyId }))
			.map((document) => String(document.id))
	);
	if (await categoryIsReferenced(optionalCollection(database, 'questions'), category, managedCategoryIds)) return 'questions';
	if (await categoryIsReferenced(optionalCollection(database, 'publishedQuestions'), category, managedCategoryIds)
		|| await surveyContainsCategory(database, category, managedCategoryIds)) return 'published';
	return null;
}

async function categoryReferenceIds(
	database: CategoryDatabase,
	questions: Array<{ category?: unknown; categoryId?: unknown }>,
	surveyId: string
): Promise<string[] | null> {
	const categories = collection(database, 'categories');
	const ids = new Set<string>();
	for (const question of questions) {
		const categoryId = typeof question.categoryId === 'string' ? question.categoryId.trim() : '';
		const legacyName = typeof question.category === 'string' ? question.category.trim() : '';
		const categoryName = normalizeCategoryKey(normalizeCategoryName(legacyName));
		let document = categoryId
			? await categories.findOne({ surveyId, id: categoryId })
			: await categories.findOne({ surveyId, normalizedName: categoryName });
		if (!document && categoryId && legacyName) {
			document = await categories.findOne({ surveyId, normalizedName: categoryName });
		}
		if (!document && (categoryId || legacyName)) return null;
		if (document?.id !== undefined) ids.add(String(document.id));
	}
	return [...ids].sort();
}
export async function canonicalizeCategoryReferences(
	database: CategoryDatabase,
	questions: Array<Record<string, unknown>>,
	surveyId = defaultCategorySurveyId
): Promise<Array<Record<string, unknown>> | null> {
	const normalizedSurveyId = surveyIdFor(surveyId);
	const categories = collection(database, 'categories');
	const canonical = [];
	for (const question of questions) {
		const categoryId = typeof question.categoryId === 'string' ? question.categoryId.trim() : '';
		const legacyName = typeof question.category === 'string' ? question.category.trim() : '';
		const categoryName = normalizeCategoryKey(normalizeCategoryName(legacyName));
		const byId = categoryId
			? await categories.findOne({ surveyId: normalizedSurveyId, id: categoryId })
			: null;
		const document = byId ?? (
			(!categoryId || legacyName)
				? await categories.findOne({ surveyId: normalizedSurveyId, normalizedName: categoryName })
				: null
		);
		if (!document) return null;
		const category = categoryFromDocument(document);
		canonical.push({ ...question, categoryId: category.id, category: category.name });
	}
	return canonical;
}

export async function releaseCategoryWriters(
	database: CategoryDatabase,
	ids: string[],
	surveyId = defaultCategorySurveyId
): Promise<void> {
	const categories = collection(database, 'categories');
	let failure: unknown;
	for (const id of ids) {
		try {
			await categories.updateOne(
				{
					id,
					surveyId: surveyIdFor(surveyId),
					activeWriters: { $gt: 0 }
				},
				{ $inc: { activeWriters: -1 } }
			);
		} catch (cause) {
			failure ??= cause;
		}
	}
	if (failure) throw failure;
}

export async function acquireCategoryWriters(
	database: CategoryDatabase,
	questions: Array<{ category?: unknown; categoryId?: unknown }>,
	surveyId = defaultCategorySurveyId
): Promise<string[] | null> {
	const normalizedSurveyId = surveyIdFor(surveyId);
	const ids = await categoryReferenceIds(database, questions, normalizedSurveyId);
	if (ids === null) return null;
	const categories = collection(database, 'categories');
	const acquired: string[] = [];
	try {
		for (const id of ids) {
			const result = await categories.updateOne(
				{
					id,
					surveyId: normalizedSurveyId,
					deletingAt: { $exists: false },
					$or: [{ activeWriters: { $exists: false } }, { activeWriters: 0 }]
				},
				{ $inc: { activeWriters: 1 } }
			);
			if (result.matchedCount !== 1) {
				await releaseCategoryWriters(database, acquired, normalizedSurveyId);
				return null;
			}
			acquired.push(id);
		}
		return acquired;
	} catch (cause) {
		try {
			await releaseCategoryWriters(database, acquired, normalizedSurveyId);
		} finally {
			throw cause;
		}
	}
}

async function clearDeletingMarker(
	database: CategoryDatabase,
	filter: Document
): Promise<boolean> {
	const result = await collection(database, 'categories').updateOne(
		{
			...filter,
			deletingAt: { $exists: true },
			$or: [{ activeWriters: { $exists: false } }, { activeWriters: 0 }]
		},
		{ $unset: { deletingAt: '' } }
	);
	return result.matchedCount === 1;
}

export async function recoverCategoryDeletion(
	database: CategoryDatabase,
	id: string,
	surveyId?: string
): Promise<boolean> {
	const filter = surveyId ? { id, surveyId: surveyIdFor(surveyId) } : { id };
	const categories = collection(database, 'categories');
	const recovered = await clearDeletingMarker(database, filter);
	if (recovered) return true;

	const current = await categories.findOne(filter);
	if (!current) throw new CategoryNotFoundError();
	if (current.deletingAt === undefined) return false;
	throw new CategoryInUseError('The category has active writers and cannot be recovered yet');
}

export async function findDeletingCategoryId(
	database: CategoryDatabase,
	question: { category?: unknown; categoryId?: unknown },
	surveyId = defaultCategorySurveyId
): Promise<string | null> {
	const categoryId = typeof question.categoryId === 'string' ? question.categoryId.trim() : '';
	const categoryName = normalizeCategoryKey(normalizeCategoryName(question.category));
	const filter = {
		surveyId: surveyIdFor(surveyId),
		...(categoryId ? { id: categoryId } : { normalizedName: categoryName }),
		deletingAt: { $exists: true }
	};
	const deleting = await collection(database, 'categories').findOne(filter);
	return deleting ? String(deleting.id) : null;
}

async function highestPosition(database: CategoryDatabase, surveyId: string): Promise<number> {
	const categories = await toArray(collection(database, 'categories'), { surveyId });
	return categories.reduce((highest, category) => {
		if (normalizeCategoryKey(normalizeCategoryName(category.name)) === retiredCategoryKey) return highest;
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

async function ensureSystemCategory(
	database: CategoryDatabase,
	surveyId: string,
	name: string,
	displayPosition: number
): Promise<Category> {
	const category = await upsertCategory(database, surveyId, name, true, displayPosition);
	const categories = collection(database, 'categories');
	const existing = await categories.findOne({ surveyId, id: category.id });
	if (!existing) throw new Error(`System category ${category.name} could not be loaded`);
	const changes = {
		...(category.system ? {} : { system: true }),
		...(category.displayPosition === displayPosition ? {} : { displayPosition }),
		...(existing.skippable === false ? {} : { skippable: false })
	};
	if (Object.keys(changes).length) {
		await categories.updateOne(
			{ surveyId, id: category.id },
			{ $set: { ...changes, updatedAt: new Date() } }
		);
	}
	const updated = await categories.findOne({ surveyId, id: category.id });
	if (!updated) throw new Error(`System category ${category.name} could not be loaded`);
	return categoryFromDocument(updated);
}

async function migrateCategories(database: CategoryDatabase, surveyId: string): Promise<void> {
	await ensureCategoryIndexes(database);
	const categories = collection(database, 'categories');
	const questions = collection(database, 'questions');
	const uncategorized = await ensureSystemCategory(database, surveyId, uncategorizedCategoryName, 0);
	const beforeRetired = await toArray(categories, { surveyId });
	const retiredPosition = beforeRetired
		.filter((document) => normalizeCategoryKey(normalizeCategoryName(document.name)) !== 'retired')
		.reduce((highest, document) => {
			const position = Number(document.displayPosition);
			return Number.isInteger(position) ? Math.max(highest, position) : highest;
		}, -1) + 1;
	const retired = await ensureSystemCategory(database, surveyId, retiredCategoryName, retiredPosition);
	const managedCategories = (await toArray(categories, { surveyId })).map(categoryFromDocument);
	const categoriesById = new Map(managedCategories.map((category) => [category.id, category]));
	const known = new Map(managedCategories.map((category) => [category.normalizedName, category]));

	// Retired questions are moved to the reserved bucket while retaining their previous category for restoration.
	for (const question of await toArray(questions, { surveyId })) {
		const filter = questionDocumentFilter(question, surveyId);
		if (!filter) continue;
		const currentCategoryId = typeof question.categoryId === 'string' ? question.categoryId.trim() : '';
		const currentCategory = categoriesById.get(currentCategoryId);
		const key = normalizeCategoryKey(normalizeCategoryName(question.category));
		const categoryFromName = known.get(key);

		if (question.status === 'retired') {
			const savedCategoryId = typeof question.retiredFromCategoryId === 'string' && question.retiredFromCategoryId.trim()
				? question.retiredFromCategoryId.trim()
				: '';
			const savedCategoryName = typeof question.retiredFromCategory === 'string' && question.retiredFromCategory.trim()
				? question.retiredFromCategory.trim()
				: '';
			const previousCategory = (savedCategoryId ? categoriesById.get(savedCategoryId) : undefined)
				?? (savedCategoryName ? known.get(normalizeCategoryKey(savedCategoryName)) : undefined)
				?? (currentCategoryId !== retired.id ? currentCategory : undefined)
				?? (currentCategoryId !== retired.id ? categoryFromName : undefined)
				?? uncategorized;
			const retiredFromCategoryId = savedCategoryId || (
				currentCategoryId && currentCategoryId !== retired.id
					? currentCategoryId
					: previousCategory.id
			);
			const retiredFromCategory = savedCategoryName || (
				currentCategoryId !== retired.id && !currentCategory
					? normalizeCategoryName(question.category)
					: previousCategory.name
			);
			if (
				currentCategoryId !== retired.id
				|| question.category !== retired.name
				|| question.skippable !== false
				|| question.retiredFromCategoryId !== retiredFromCategoryId
				|| question.retiredFromCategory !== retiredFromCategory
			) {
				await questions.updateOne(filter, {
					$set: {
						categoryId: retired.id,
						category: retired.name,
						skippable: false,
						retiredFromCategoryId,
						retiredFromCategory
					}
				});
			}
			continue;
		}

		if (currentCategoryId === retired.id || key === retired.normalizedName) {
			const savedCategoryId = typeof question.retiredFromCategoryId === 'string' ? question.retiredFromCategoryId.trim() : '';
			const savedCategoryName = typeof question.retiredFromCategory === 'string' ? question.retiredFromCategory.trim() : '';
			const restoredCategory = (savedCategoryId ? categoriesById.get(savedCategoryId) : undefined)
				?? (savedCategoryName ? known.get(normalizeCategoryKey(savedCategoryName)) : undefined)
				?? uncategorized;
			await questions.updateOne(filter, {
				$set: {
					categoryId: restoredCategory.id,
					category: restoredCategory.name,
					skippable: restoredCategory.skippable
				},
				$unset: { retiredFromCategoryId: '', retiredFromCategory: '' }
			});
			continue;
		}

		if (currentCategoryId) continue;

		// The categories collection is authoritative — legacy names never create categories.
		let category = known.get(key);
		if (!category) {
			const existing = await categories.findOne({ surveyId, normalizedName: key });
			category = existing ? categoryFromDocument(existing) : uncategorized;
			known.set(key, category);
		}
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
	if (input.skippable !== undefined && typeof input.skippable !== 'boolean') {
		throw new CategoryValidationError('Category skippable flag must be boolean');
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
		skippable: input.skippable === true,
		createdAt: now,
		updatedAt: now
	};
	try {
		await categories.insertOne(document);
	} catch (cause) {
		if (duplicateKey(cause)) throw new CategoryDuplicateError();
		throw cause;
	}
	const retired = await categories.findOne({ surveyId, normalizedName: retiredCategoryKey });
	if (retired) {
		const retiredPosition = (await highestPosition(database, surveyId)) + 1;
		if (Number(retired.displayPosition) !== retiredPosition) {
			await categories.updateOne(
				{ surveyId, id: retired.id },
				{ $set: { displayPosition: retiredPosition, updatedAt: new Date() } }
			);
		}
	}
	return categoryFromDocument(document);
}

export async function updateCategory(database: CategoryDatabase, id: string, input: CategoryUpdateInput): Promise<Category> {
	const categories = collection(database, 'categories');
	const filter = input.surveyId ? { id, surveyId: surveyIdFor(input.surveyId) } : { id };
	let existingDocument = await categories.findOne(filter);
	if (!existingDocument) throw new CategoryNotFoundError();
	await ensureCategories(database, String(existingDocument.surveyId ?? defaultCategorySurveyId));
	existingDocument = await categories.findOne(filter);
	if (!existingDocument) throw new CategoryNotFoundError();
	const existing = categoryFromDocument(existingDocument);
	if (input.name !== undefined && (typeof input.name !== 'string' || !input.name.trim())) throw new CategoryValidationError();
	if (input.displayPosition !== undefined && (!Number.isInteger(input.displayPosition) || input.displayPosition < 0)) {
		throw new CategoryValidationError('Category display position must be a non-negative integer');
	}
	if (input.skippable !== undefined && typeof input.skippable !== 'boolean') {
		throw new CategoryValidationError('Category skippable flag must be boolean');
	}
	if (input.skipButtonText !== undefined && typeof input.skipButtonText !== 'string') {
		throw new CategoryValidationError('Skip button text must be text');
	}
	if (typeof input.skipButtonText === 'string' && input.skipButtonText.trim().length > 80) {
		throw new CategoryValidationError('Skip button text must be 80 characters or fewer');
	}
	if (
		isProtectedCategory(existing)
		&& (input.name !== undefined || input.displayPosition !== undefined || input.skippable !== undefined || input.skipButtonText !== undefined)
	) {
		throw new CategoryProtectedError();
	}

	const renamedName = input.name !== undefined ? input.name.trim() : undefined;
	const skipButtonText = typeof input.skipButtonText === 'string' ? input.skipButtonText.trim() : undefined;
	const isRename = renamedName !== undefined && renamedName !== existing.name;
	const skippabilityChanged = input.skippable !== undefined && input.skippable !== existing.skippable;
	if (renamedName !== undefined) {
		const duplicate = await categories.findOne({ surveyId: existing.surveyId, normalizedName: normalizeCategoryKey(renamedName) });
		if (duplicate && String(duplicate.id) !== existing.id) throw new CategoryDuplicateError();
	}

	const update: Document = {
		updatedAt: new Date(),
		...(renamedName !== undefined ? {
			name: renamedName,
			normalizedName: normalizeCategoryKey(renamedName)
		} : {}),
		...(input.displayPosition !== undefined ? { displayPosition: input.displayPosition } : {}),
		...(input.skippable !== undefined ? { skippable: input.skippable } : {}),
		...(skipButtonText ? { skipButtonText } : {})
	};
	const scopedFilter = { id: existing.id, surveyId: existing.surveyId };
	let categoryWriters: string[] = [];
	if (isRename) {
		const acquired = await acquireCategoryWriters(database, [{ categoryId: existing.id }], existing.surveyId);
		if (!acquired) throw new CategoryInUseError('The category is being deleted or has active writers');
		categoryWriters = acquired;
	}
	try {
		await ensureCategories(database, existing.surveyId);
		try {
			await categories.updateOne(
				isRename
					? { ...scopedFilter, deletingAt: { $exists: false }, activeWriters: { $gt: 0 } }
					: scopedFilter,
				{
					$set: update,
					...(input.skipButtonText !== undefined && !skipButtonText ? { $unset: { skipButtonText: '' } } : {})
				}
			);
		} catch (cause) {
			if (duplicateKey(cause)) throw new CategoryDuplicateError();
			throw cause;
		}
		if (isRename || skippabilityChanged) {
			const managedCategoryIds = new Set(
				(await toArray(categories, { surveyId: existing.surveyId }))
					.map((document) => String(document.id))
			);
			if (isRename) {
				await migrateQuestionCollection(collection(database, 'questions'), existing.surveyId, existing, renamedName!, managedCategoryIds);
				await migrateQuestionCollection(optionalCollection(database, 'publishedQuestions'), existing.surveyId, existing, renamedName!, managedCategoryIds);
			}
			if (skippabilityChanged) {
				await updateQuestionSkippability(collection(database, 'questions'), existing.surveyId, existing, managedCategoryIds, input.skippable as boolean);
				await updateQuestionSkippability(optionalCollection(database, 'publishedQuestions'), existing.surveyId, existing, managedCategoryIds, input.skippable as boolean);
			}

			const surveys = optionalCollection(database, 'surveys');
			if (surveys) {
				for (const survey of await toArray(surveys, {})) {
					const surveyId = survey.id ?? survey.surveyId;
					if (surveyId !== undefined && String(surveyId) !== existing.surveyId) continue;
					if (!Array.isArray(survey.publishedQuestions)) continue;
					let changed = false;
					const publishedQuestions = survey.publishedQuestions.map((value) => {
						if (!value || typeof value !== 'object') return value;
						const question = value as Document;
						if (!questionReferencesCategory(question, existing, managedCategoryIds)) return value;
						changed = true;
						return {
							...question,
							...(isRename ? { categoryId: existing.id, category: renamedName } : {}),
							...(skippabilityChanged ? { skippable: input.skippable } : {})
						};
					});
					if (!changed) continue;
					await surveys.updateOne(
						surveyDocumentFilter(survey, existing.surveyId),
						{ $set: { publishedQuestions } }
					);
				}
			}
		}
		const updated = await categories.findOne(scopedFilter);
		return updated ? categoryFromDocument(updated) : {
			...existing,
			...update,
			normalizedName: String(update.normalizedName ?? existing.normalizedName),
			name: String(update.name ?? existing.name),
			displayPosition: Number(update.displayPosition ?? existing.displayPosition),
			skippable: Boolean(update.skippable ?? existing.skippable),
			skipButtonText: skipButtonText || (input.skipButtonText !== undefined ? undefined : existing.skipButtonText)
		};
	} finally {
		if (categoryWriters.length) await releaseCategoryWriters(database, categoryWriters, existing.surveyId);
	}
}

export async function deleteCategory(database: CategoryDatabase, id: string, surveyId?: string): Promise<boolean> {
	const categories = collection(database, 'categories');
	const filter = surveyId ? { id, surveyId: surveyIdFor(surveyId) } : { id };
	let document = await categories.findOne(filter);
	if (!document) throw new CategoryNotFoundError();
	await ensureCategories(database, String(document.surveyId ?? defaultCategorySurveyId));
	document = await categories.findOne(filter);
	if (!document) throw new CategoryNotFoundError();
	const category = categoryFromDocument(document);
	if (isProtectedCategory(category)) throw new CategoryProtectedError();

	const marked = await categories.updateOne(
		{
			...filter,
			deletingAt: { $exists: false },
			$or: [{ activeWriters: { $exists: false } }, { activeWriters: 0 }]
		},
		{ $set: { deletingAt: new Date() } }
	);
	if (marked.matchedCount === 0) {
		const current = await categories.findOne(filter);
		if (!current) throw new CategoryNotFoundError();
		throw new CategoryInUseError('The category is already being deleted');
	}

	let deletionAttempted = false;
	try {
		const source = await categoryReferenceSource(database, category);
		if (source) throw new CategoryInUseError(source === 'published' ? categoryInPublishedSurveyMessage : undefined);
		deletionAttempted = true;
		const result = await categories.deleteOne({ ...filter, deletingAt: { $exists: true } });
		if (result.deletedCount !== 1) throw new CategoryNotFoundError();
		return true;
	} catch (cause) {
		if (!deletionAttempted) {
			try {
				await clearDeletingMarker(database, filter);
			} catch {
				// Leave the marker for explicit administrator recovery.
			}
		}
		throw cause;
	}
}

export type { Category } from '../admin/category-model';
export { uncategorizedCategoryKey } from '../admin/category-model';

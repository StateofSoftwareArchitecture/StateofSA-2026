export const uncategorizedCategoryName = 'Uncategorized';
export const uncategorizedCategoryKey = 'uncategorized';
export const retiredCategoryName = 'Retired';
export const retiredCategoryKey = 'retired';

export interface Category {
	id: string;
	surveyId: string;
	name: string;
	displayPosition: number;
	system: boolean;
	skippable: boolean;
	skipButtonText?: string;
	normalizedName: string;
}

export type CategoryErrorCode =
	| 'invalid-category-name'
	| 'duplicate-category-name'
	| 'category-not-found'
	| 'protected-category'
	| 'category-in-use';

export class CategoryError extends Error {
	readonly code: CategoryErrorCode;

	constructor(code: CategoryErrorCode, message: string) {
		super(message);
		this.name = new.target.name;
		this.code = code;
	}
}

export class CategoryValidationError extends CategoryError {
	constructor(message = 'Category name is required') {
		super('invalid-category-name', message);
	}
}

export class CategoryDuplicateError extends CategoryError {
	constructor(message = 'A category with this name already exists') {
		super('duplicate-category-name', message);
	}
}

export class CategoryNotFoundError extends CategoryError {
	constructor(message = 'Category not found') {
		super('category-not-found', message);
	}
}

export class CategoryProtectedError extends CategoryError {
	constructor(message = 'This reserved category cannot be changed') {
		super('protected-category', message);
	}
}

export const categoryInPublishedSurveyMessage = 'The published survey still lists questions in this category. Publish survey updates to refresh it, then delete the category.';

export class CategoryInUseError extends CategoryError {
	constructor(message = 'The category is in use by one or more questions') {
		super('category-in-use', message);
	}
}

export { CategoryValidationError as InvalidCategoryNameError };
export { CategoryDuplicateError as DuplicateCategoryNameError };
export { CategoryNotFoundError as MissingCategoryError };
export { CategoryProtectedError as ProtectedCategoryError };

export function normalizeCategoryName(value: unknown): string {
	if (typeof value !== 'string') return uncategorizedCategoryName;
	const trimmed = value.trim();
	return trimmed || uncategorizedCategoryName;
}

export function normalizeCategoryKey(name: string): string {
	return normalizeCategoryName(name).toLowerCase();
}

export function isUncategorizedCategory(category: Pick<Category, 'name' | 'system'>): boolean {
	return category.system && normalizeCategoryKey(category.name) === uncategorizedCategoryKey;
}

export function isRetiredCategory(category: Pick<Category, 'name' | 'system'>): boolean {
	return category.system && normalizeCategoryKey(category.name) === retiredCategoryKey;
}

export function isProtectedCategory(category: Pick<Category, 'name' | 'system'>): boolean {
	return isUncategorizedCategory(category) || isRetiredCategory(category);
}

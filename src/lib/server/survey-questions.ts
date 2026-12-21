import { normalizeQuestionCategory } from '../admin/admin-model';
import { isProtectedCategory, isRetiredCategory } from '../admin/category-model';
import { surveyUi } from '../locales/en';
import { normalizeSurveyOptions, type SurveyQuestion } from '../survey/model';
import { retiredQuestionStatus } from './admin-documents';
import { listCategories } from './categories';

type SurveyCategory = { name: string; skippable: boolean; hidden: boolean; retired: boolean };

export function toParticipantQuestion(document: Record<string, unknown>, categories: ReadonlyMap<string, SurveyCategory>): (SurveyQuestion & { status?: string }) | null {
	const categoryId = typeof document.categoryId === 'string' ? document.categoryId.trim() : '';
	const normalizedCategoryName = normalizeQuestionCategory(document.category);
	const category = categories.get(categoryId) ?? categories.get(normalizedCategoryName.toLowerCase());
	if (document.status === retiredQuestionStatus || category?.retired) return null;
	return {
		id: String(document.id),
		category: category?.hidden ? surveyUi.uncategorizedQuestionGroup : category?.name ?? normalizedCategoryName,
		categoryId: categoryId || undefined,
		type: document.type as SurveyQuestion['type'],
		prompt: typeof document.prompt === 'object' ? String((document.prompt as Record<string, unknown>).EN ?? '') : String(document.prompt ?? ''),
		description: typeof document.description === 'object' ? String((document.description as Record<string, unknown>).EN ?? '') : document.description as string | undefined,
		required: Boolean(document.required),
		options: document.type === 'familiarity' ? undefined : normalizeSurveyOptions(document.options),
		min: document.min as number | undefined,
		max: document.max as number | undefined,
		minLabel: document.minLabel as string | undefined,
		maxLabel: document.maxLabel as string | undefined,
		maxLength: document.maxLength as number | undefined,
		numericOnly: document.numericOnly as boolean | undefined,
		page: document.page as number | undefined,
		skippable: category?.skippable ?? (document.skippable === true),
		showWhen: document.showWhen as SurveyQuestion['showWhen'],
		skipWhen: document.skipWhen as SurveyQuestion['skipWhen'],
		status: document.status as string | undefined
	};
}

export async function surveyCategoriesFor(database: Parameters<typeof listCategories>[0], surveyId: string): Promise<ReadonlyMap<string, SurveyCategory>> {
	const result = new Map<string, SurveyCategory>();
	for (const category of await listCategories(database, surveyId)) {
		const value = {
			name: category.name,
			skippable: category.skippable,
			hidden: isProtectedCategory(category),
			retired: isRetiredCategory(category)
		};
		result.set(category.id, value);
		result.set(category.name.trim().toLowerCase(), value);
	}
	return result;
}

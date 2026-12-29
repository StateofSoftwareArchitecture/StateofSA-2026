import { normalizeQuestionCategory } from '../admin/admin-model';
import { isProtectedCategory, isRetiredCategory } from '../admin/category-model';
import { localizedText } from '../locales/text';
import { translationsFor, type Locale } from '../locales';
import { normalizeSurveyOptions, type SurveyQuestion } from '../survey/model';
import { retiredQuestionStatus } from './admin-documents';
import { listCategories } from './categories';

type SurveyCategory = { name: string; skippable: boolean; skipButtonText?: string; hidden: boolean; retired: boolean };
export type ParticipantQuestion = SurveyQuestion & { status?: string };

export function toParticipantQuestion(document: Record<string, unknown>, categories: ReadonlyMap<string, SurveyCategory>, locale: Locale = 'en'): ParticipantQuestion | null {
	const categoryId = typeof document.categoryId === 'string' ? document.categoryId.trim() : '';
	const normalizedCategoryName = normalizeQuestionCategory(document.category);
	const category = categories.get(categoryId) ?? categories.get(normalizedCategoryName.toLowerCase());
	if (document.status === retiredQuestionStatus || category?.retired) return null;
	return {
		id: String(document.id),
		category: category?.hidden ? translationsFor(locale).surveyUi.uncategorizedQuestionGroup : category?.name ?? normalizedCategoryName,
		categoryId: categoryId || undefined,
		categorySkipButtonText: category?.skipButtonText,
		type: document.type as SurveyQuestion['type'],
		prompt: localizedText(document.prompt, locale) ?? String(document.prompt ?? ''),
		description: localizedText(document.description, locale),
		required: Boolean(document.required),
		options: document.type === 'familiarity' ? undefined : normalizeSurveyOptions(document.options, locale),
		min: document.min as number | undefined,
		max: document.max as number | undefined,
		minLabel: localizedText(document.minLabel, locale),
		maxLabel: localizedText(document.maxLabel, locale),
		maxLength: document.maxLength as number | undefined,
		numericOnly: document.numericOnly as boolean | undefined,
		page: document.page as number | undefined,
		skippable: category?.skippable === true,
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
			skipButtonText: category.skipButtonText,
			hidden: isProtectedCategory(category),
			retired: isRetiredCategory(category)
		};
		result.set(category.id, value);
		result.set(category.name.trim().toLowerCase(), value);
	}
	return result;
}

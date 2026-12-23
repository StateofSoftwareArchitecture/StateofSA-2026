import { normalizeQuestionCategory } from '../admin/admin-model';
import { isProtectedCategory, isRetiredCategory } from '../admin/category-model';
import { localizedText } from '../locales/text';
import { translationsFor, type Locale } from '../locales';
import { normalizeSurveyOptions, type SurveyQuestion } from '../survey/model';
import { retiredQuestionStatus } from './admin-documents';
import { listCategories } from './categories';

type SurveyCategory = { name: string; skippable: boolean; hidden: boolean; retired: boolean };

function hasLocalizedValue(value: unknown, locale: Locale): boolean {
	if (!value || typeof value !== 'object') return false;
	const selected = (value as Record<string, unknown>)[locale];
	return typeof selected === 'string' && Boolean(selected.trim());
}

function hasLocalizedOptionValue(value: unknown, locale: Locale): boolean {
	if (!Array.isArray(value)) return false;
	return value.some((option) => {
		if (!option || typeof option !== 'object') return false;
		const raw = option as Record<string, unknown>;
		return hasLocalizedValue(raw.label, locale) || hasLocalizedOptionValue(raw.subOptions, locale);
	});
}

function localizedQuestionValue(value: unknown, fallback: unknown, locale: Locale): string | undefined {
	if (locale !== 'en' && !hasLocalizedValue(value, locale) && typeof fallback === 'string') return fallback;
	return localizedText(value, locale);
}

function localizedQuestionOptions(document: Record<string, unknown>, catalogQuestion: SurveyQuestion | undefined, locale: Locale): SurveyQuestion['options'] {
	if (document.type === 'familiarity') return undefined;
	const value = hasLocalizedOptionValue(document.options, locale) || !catalogQuestion?.options ? document.options : catalogQuestion.options;
	return normalizeSurveyOptions(value, locale);
}

function questionText(value: unknown, fallback: unknown, locale: Locale): string {
	return localizedQuestionValue(value, fallback, locale) ?? String(value ?? '');
}

function questionCategory(category: SurveyCategory | undefined, fallback: string, locale: Locale): string {
	return category?.hidden ? translationsFor(locale).surveyUi.uncategorizedQuestionGroup : category?.name ?? fallback;
}

function buildParticipantQuestion(
	document: Record<string, unknown>,
	category: SurveyCategory | undefined,
	normalizedCategoryName: string,
	catalogQuestion: SurveyQuestion | undefined,
	locale: Locale
): SurveyQuestion & { status?: string } {
	return {
		id: String(document.id),
		category: questionCategory(category, normalizedCategoryName, locale),
		categoryId: typeof document.categoryId === 'string' ? document.categoryId.trim() || undefined : undefined,
		type: document.type as SurveyQuestion['type'],
		prompt: questionText(document.prompt, catalogQuestion?.prompt, locale),
		description: localizedQuestionValue(document.description, catalogQuestion?.description, locale),
		required: Boolean(document.required),
		options: localizedQuestionOptions(document, catalogQuestion, locale),
		min: document.min as number | undefined,
		max: document.max as number | undefined,
		minLabel: localizedQuestionValue(document.minLabel, catalogQuestion?.minLabel, locale),
		maxLabel: localizedQuestionValue(document.maxLabel, catalogQuestion?.maxLabel, locale),
		maxLength: document.maxLength as number | undefined,
		numericOnly: document.numericOnly as boolean | undefined,
		page: document.page as number | undefined,
		skippable: category?.skippable ?? (document.skippable === true),
		showWhen: document.showWhen as SurveyQuestion['showWhen'],
		skipWhen: document.skipWhen as SurveyQuestion['skipWhen'],
		status: document.status as string | undefined
	};
}

export function toParticipantQuestion(document: Record<string, unknown>, categories: ReadonlyMap<string, SurveyCategory>, locale: Locale = 'en'): (SurveyQuestion & { status?: string }) | null {
	const categoryId = typeof document.categoryId === 'string' ? document.categoryId.trim() : '';
	const normalizedCategoryName = normalizeQuestionCategory(document.category);
	const category = categories.get(categoryId) ?? categories.get(normalizedCategoryName.toLowerCase());
	if (document.status === retiredQuestionStatus || category?.retired) return null;
	const catalogQuestion = translationsFor(locale).surveyQuestions.find((question) => question.id === String(document.id));
	return buildParticipantQuestion(document, category, normalizedCategoryName, catalogQuestion, locale);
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

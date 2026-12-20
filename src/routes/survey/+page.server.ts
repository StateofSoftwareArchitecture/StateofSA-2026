import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { getDatabase } from '../../lib/server/mongodb';
import { normalizeQuestionCategory } from '../../lib/admin/admin-model';
import { isProtectedCategory, isRetiredCategory } from '../../lib/admin/category-model';
import { listCategories } from '../../lib/server/categories';
import { resolveSurveyAvailability } from '../../lib/server/survey-availability';
import { defaultSurveyId, forthcomingSurveyStatuses, publishedQuestionStatus, publishedSurveyStatuses, retiredQuestionStatus, surveyStatuses } from '../../lib/server/admin-documents';
import { selectPublishedQuestionDocuments } from '../../lib/server/publication';
import { normalizeSponsors } from '../../lib/sponsors';
import { normalizeSurveyOptions, type SurveyQuestion } from '../../lib/survey/model';
import { surveyUi } from '../../lib/locales/en';

export const prerender = false;

type SurveyCategory = { name: string; skippable: boolean; hidden: boolean; retired: boolean };

function toQuestion(document: Record<string, unknown>, categories: ReadonlyMap<string, SurveyCategory>): (SurveyQuestion & { status?: string }) | null {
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

async function categoriesFor(database: Parameters<typeof listCategories>[0], surveyId: string): Promise<ReadonlyMap<string, SurveyCategory>> {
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

export const load: PageServerLoad = async ({ url, locals }) => {
	const previewQueryValue = '1';
	const ascendingSortDirection = 1;
	const preview = url.searchParams.get('preview') === previewQueryValue;

	if (preview && !locals.user?.roles.includes('admin')) error(403, 'Administrator access is required to preview drafts');

	const database = await getDatabase();
	if (preview) {
		const categories = await categoriesFor(database, defaultSurveyId);
		const documents = await database.collection('questions').find({ surveyId: defaultSurveyId, status: { $ne: retiredQuestionStatus } }).sort({ page: ascendingSortDirection, displayPosition: ascendingSortDirection }).toArray();
		return { routeMode: 'preview' as const, expectedLaunchDate: '', surveyClosed: false, questions: documents.flatMap((document) => {
			const question = toQuestion(document, categories);
			return question ? [question] : [];
		}), isAuthenticated: Boolean(locals.user), sponsors: normalizeSponsors(undefined) };
	}

	const survey = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: publishedSurveyStatuses } });
	if (!survey) {
		const closedSurvey = await database.collection('surveys').findOne({ id: defaultSurveyId, status: surveyStatuses.closed });
		if (closedSurvey) {
			return {
				routeMode: 'waiting' as const,
				expectedLaunchDate: '',
				surveyClosed: true,
				questions: [],
				isAuthenticated: Boolean(locals.user),
				sponsors: normalizeSponsors(closedSurvey?.sponsors)
			};
		}
		const forthcoming = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: forthcomingSurveyStatuses } });
		return {
			routeMode: 'waiting' as const,
			expectedLaunchDate: typeof forthcoming?.expectedLaunchDate === 'string' ? forthcoming.expectedLaunchDate : '',
			surveyClosed: false,
			questions: [],
			isAuthenticated: Boolean(locals.user),
			sponsors: normalizeSponsors(forthcoming?.sponsors)
		};
	}

	if (resolveSurveyAvailability({
		status: survey.status,
		expectedLaunchDate: survey.expectedLaunchDate
	}) !== 'open') {
		const launch = survey.expectedLaunchDate;
		const launchDate = launch instanceof Date ? launch : new Date(String(launch));
		return {
			routeMode: 'waiting' as const,
			expectedLaunchDate: launchDate.toISOString?.().slice(0, 10) ?? String(launch ?? ''),
			surveyClosed: false,
			questions: [],
			isAuthenticated: Boolean(locals.user),
			sponsors: normalizeSponsors((survey as Record<string, unknown>).sponsors)
		};
	}

	const surveyDocument = survey as Record<string, unknown>;
	const fallbackDocuments = Array.isArray(surveyDocument.publishedQuestions)
		? []
		: await database.collection('questions').find({ surveyId: defaultSurveyId, status: publishedQuestionStatus }).sort({ page: ascendingSortDirection, displayPosition: ascendingSortDirection }).toArray();
	const documents = selectPublishedQuestionDocuments(surveyDocument, fallbackDocuments);
	const categories = await categoriesFor(database, defaultSurveyId);
	return { routeMode: 'participant' as const, expectedLaunchDate: '', surveyClosed: false, questions: documents.flatMap((document) => {
		const question = toQuestion(document, categories);
		return question ? [question] : [];
	}), isAuthenticated: Boolean(locals.user), sponsors: normalizeSponsors(surveyDocument.sponsors) };
};

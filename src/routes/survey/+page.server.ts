import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { getDatabase } from '../../lib/server/mongodb';
import { normalizeQuestionCategory } from '../../lib/admin/admin-model';
import { listCategories } from '../../lib/server/categories';
import { resolveSurveyAvailability } from '../../lib/server/survey-availability';
import { defaultSurveyId, forthcomingSurveyStatuses, publishedQuestionStatus, publishedSurveyStatuses, retiredQuestionStatus } from '../../lib/server/admin-documents';
import { selectPublishedQuestionDocuments } from '../../lib/server/publication';
import type { SurveyQuestion } from '../../lib/survey/model';

export const prerender = false;

function toQuestion(document: Record<string, unknown>, categoryNames: ReadonlyMap<string, string>): SurveyQuestion & { status?: string } {
	const categoryId = typeof document.categoryId === 'string' ? document.categoryId.trim() : '';
	return {
		id: String(document.id),
		category: categoryId ? categoryNames.get(categoryId) ?? normalizeQuestionCategory(document.category) : normalizeQuestionCategory(document.category),
		categoryId: categoryId || undefined,
		type: document.type as SurveyQuestion['type'],
		prompt: typeof document.prompt === 'object' ? String((document.prompt as Record<string, unknown>).EN ?? '') : String(document.prompt ?? ''),
		description: typeof document.description === 'object' ? String((document.description as Record<string, unknown>).EN ?? '') : document.description as string | undefined,
		required: Boolean(document.required),
		options: document.options as SurveyQuestion['options'],
		min: document.min as number | undefined,
		max: document.max as number | undefined,
		minLabel: document.minLabel as string | undefined,
		maxLabel: document.maxLabel as string | undefined,
		maxLength: document.maxLength as number | undefined,
		numericOnly: document.numericOnly as boolean | undefined,
		page: document.page as number | undefined,
		showWhen: document.showWhen as SurveyQuestion['showWhen'],
		skipWhen: document.skipWhen as SurveyQuestion['skipWhen'],
		status: document.status as string | undefined
	};
}

async function categoryNamesFor(database: Parameters<typeof listCategories>[0], surveyId: string): Promise<ReadonlyMap<string, string>> {
	const categories = await listCategories(database, surveyId);
	return new Map(categories.map((category) => [category.id, category.name]));
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const previewQueryValue = '1';
	const ascendingSortDirection = 1;
	const preview = url.searchParams.get('preview') === previewQueryValue;

	if (preview && !locals.user?.roles.includes('admin')) error(403, 'Administrator access is required to preview drafts');

	const database = await getDatabase();
	if (preview) {
		const categoryNames = await categoryNamesFor(database, defaultSurveyId);
		const documents = await database.collection('questions').find({ surveyId: defaultSurveyId, status: { $ne: retiredQuestionStatus } }).sort({ page: ascendingSortDirection, displayPosition: ascendingSortDirection }).toArray();
		return { routeMode: 'preview' as const, expectedLaunchDate: '', questions: documents.map((document) => toQuestion(document, categoryNames)), isAuthenticated: Boolean(locals.user) };
	}

	const survey = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: publishedSurveyStatuses } });
	if (!survey) {
		const forthcoming = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: forthcomingSurveyStatuses } });
		return {
			routeMode: 'waiting' as const,
			expectedLaunchDate: typeof forthcoming?.expectedLaunchDate === 'string' ? forthcoming.expectedLaunchDate : '',
			questions: [],
			isAuthenticated: Boolean(locals.user)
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
			questions: [],
			isAuthenticated: Boolean(locals.user)
		};
	}

	const surveyDocument = survey as Record<string, unknown>;
	const fallbackDocuments = Array.isArray(surveyDocument.publishedQuestions)
		? []
		: await database.collection('questions').find({ surveyId: defaultSurveyId, status: publishedQuestionStatus }).sort({ page: ascendingSortDirection, displayPosition: ascendingSortDirection }).toArray();
	const documents = selectPublishedQuestionDocuments(surveyDocument, fallbackDocuments);
	const categoryNames = await categoryNamesFor(database, defaultSurveyId);
	return { routeMode: 'participant' as const, expectedLaunchDate: '', questions: documents.map((document) => toQuestion(document, categoryNames)), isAuthenticated: Boolean(locals.user) };
};

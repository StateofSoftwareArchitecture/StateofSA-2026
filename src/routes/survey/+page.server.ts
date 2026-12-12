import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { getDatabase } from '../../lib/server/mongodb';
import { resolveSurveyAvailability } from '../../lib/server/survey-availability';
import { defaultSurveyId } from '../../lib/server/admin-documents';
import { selectPublishedQuestionDocuments } from '../../lib/server/publication';
import type { SurveyQuestion } from '../../lib/survey/model';

export const prerender = false;

function toQuestion(document: Record<string, unknown>): SurveyQuestion & { status?: string } {
	return {
		id: String(document.id),
		category: String(document.category ?? ''),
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
		status: document.status as string | undefined
	};
}

export const load: PageServerLoad = async ({ url, locals }) => {
	const preview = url.searchParams.get('preview') === '1';

	if (preview && !locals.user?.roles.includes('admin')) error(403, 'Administrator access is required to preview drafts');

	const database = await getDatabase();
	if (preview) {
		const documents = await database.collection('questions').find({ surveyId: defaultSurveyId, status: { $ne: 'retired' } }).sort({ page: 1, displayPosition: 1 }).toArray();
		return { routeMode: 'preview' as const, expectedLaunchDate: '', questions: documents.map(toQuestion), isAuthenticated: Boolean(locals.user) };
	}

	const survey = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: ['published', 'active'] } });
	if (!survey) {
		const forthcoming = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: ['draft', 'forthcoming'] } });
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
		: await database.collection('questions').find({ surveyId: defaultSurveyId, status: 'published' }).sort({ page: 1, displayPosition: 1 }).toArray();
	const documents = selectPublishedQuestionDocuments(surveyDocument, fallbackDocuments);
	return { routeMode: 'participant' as const, expectedLaunchDate: '', questions: documents.map(toQuestion), isAuthenticated: Boolean(locals.user) };
};

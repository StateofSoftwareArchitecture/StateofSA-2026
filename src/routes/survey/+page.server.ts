import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { getDatabase } from '../../lib/server/mongodb';
import { resolveSurveyAvailability } from '../../lib/server/survey-availability';
import { defaultSurveyId, forthcomingSurveyStatuses, publishedQuestionStatus, publishedSurveyStatuses, retiredQuestionStatus, surveyStatuses } from '../../lib/server/admin-documents';
import { selectPublishedQuestionDocuments } from '../../lib/server/publication';
import { surveyCategoriesFor, toParticipantQuestion } from '../../lib/server/survey-questions';
import { type Locale } from '../../lib/locales';

export const prerender = false;

export const load: PageServerLoad = async ({ url, locals, parent }) => {
	const locale: Locale = typeof parent === 'function' ? (await parent()).locale : 'en';
	const previewQueryValue = '1';
	const ascendingSortDirection = 1;
	const preview = url.searchParams.get('preview') === previewQueryValue;

	if (preview && !locals.user?.roles.includes('admin')) error(403, 'Administrator access is required to preview drafts');

	const database = await getDatabase();
	if (preview) {
		const categories = await surveyCategoriesFor(database, defaultSurveyId);
		const documents = await database.collection('questions').find({ surveyId: defaultSurveyId, status: { $ne: retiredQuestionStatus } }).sort({ page: ascendingSortDirection, displayPosition: ascendingSortDirection }).toArray();
		return { routeMode: 'preview' as const, expectedLaunchDate: '', surveyClosed: false, questions: documents.flatMap((document) => {
			const question = toParticipantQuestion(document, categories, locale);
			return question ? [question] : [];
		}), isAuthenticated: Boolean(locals.user) };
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
				isAuthenticated: Boolean(locals.user)
			};
		}
		const forthcoming = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: forthcomingSurveyStatuses } });
		return {
			routeMode: 'waiting' as const,
			expectedLaunchDate: typeof forthcoming?.expectedLaunchDate === 'string' ? forthcoming.expectedLaunchDate : '',
			surveyClosed: false,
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
			surveyClosed: false,
			questions: [],
			isAuthenticated: Boolean(locals.user)
		};
	}

	const surveyDocument = survey as Record<string, unknown>;
	const fallbackDocuments = Array.isArray(surveyDocument.publishedQuestions)
		? []
		: await database.collection('questions').find({ surveyId: defaultSurveyId, status: publishedQuestionStatus }).sort({ page: ascendingSortDirection, displayPosition: ascendingSortDirection }).toArray();
	const documents = selectPublishedQuestionDocuments(surveyDocument, fallbackDocuments);
	const categories = await surveyCategoriesFor(database, defaultSurveyId);
	return { routeMode: 'participant' as const, expectedLaunchDate: '', surveyClosed: false, questions: documents.flatMap((document) => {
		const question = toParticipantQuestion(document, categories, locale);
		return question ? [question] : [];
	}), isAuthenticated: Boolean(locals.user) };
};

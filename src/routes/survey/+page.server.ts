import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { getDatabase } from '../../lib/server/mongodb';
import { resolveSurveyAvailability } from '../../lib/server/survey-availability';
import { defaultSurveyId, forthcomingSurveyStatuses, publishedQuestionStatus, publishedSurveyStatuses, retiredQuestionStatus, surveyStatuses } from '../../lib/server/admin-documents';
import { selectPublishedQuestionDocuments } from '../../lib/server/publication';
import { surveyCategoriesFor, toParticipantQuestion, type ParticipantQuestion } from '../../lib/server/survey-questions';
import { type Locale } from '../../lib/locales';
import { SurveyPreviewInviteService } from '../../lib/server/survey-preview-invites';
import type { Db } from 'mongodb';

export const prerender = false;

type Database = Db;
type SurveyLoadState = {
	routeMode: 'waiting' | 'participant';
	expectedLaunchDate: string;
	surveyClosed: boolean;
	questions: ParticipantQuestion[];
	isAuthenticated: boolean;
	locale: Locale;
};

async function loadDraftPreview(
	database: Parameters<typeof surveyCategoriesFor>[0],
	isAuthenticated: boolean,
	previewSource: 'admin' | 'invite',
	locale: Locale
) {
	const categories = await surveyCategoriesFor(database, defaultSurveyId);
	const documents = await database
		.collection('questions')
		.find({ surveyId: defaultSurveyId, status: { $ne: retiredQuestionStatus } })
		.sort({ page: 1, displayPosition: 1 })
		.toArray();
	return {
		routeMode: 'preview' as const,
		previewSource,
		expectedLaunchDate: '',
		surveyClosed: false,
		questions: documents.flatMap((document) => {
			const question = toParticipantQuestion(document, categories, 'en');
			return question ? [question] : [];
		}),
		isAuthenticated,
		locale
	};
}

function waitingState(expectedLaunchDate: string, surveyClosed: boolean, isAuthenticated: boolean, locale: Locale): SurveyLoadState {
	return { routeMode: 'waiting', expectedLaunchDate, surveyClosed, questions: [], isAuthenticated, locale };
}

async function loadUnavailableSurvey(
	database: Parameters<typeof surveyCategoriesFor>[0],
	isAuthenticated: boolean,
	locale: Locale
): Promise<SurveyLoadState> {
	const closedSurvey = await database.collection('surveys').findOne({ id: defaultSurveyId, status: surveyStatuses.closed });
	if (closedSurvey) return waitingState('', true, isAuthenticated, locale);

	const forthcoming = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: forthcomingSurveyStatuses } });
	return waitingState(typeof forthcoming?.expectedLaunchDate === 'string' ? forthcoming.expectedLaunchDate : '', false, isAuthenticated, locale);
}

function loadWaitingSurvey(survey: Record<string, unknown>, isAuthenticated: boolean, locale: Locale): SurveyLoadState {
	const launch = survey.expectedLaunchDate;
	const launchDate = launch instanceof Date ? launch : new Date(String(launch));
	return waitingState(launchDate.toISOString?.().slice(0, 10) ?? String(launch ?? ''), false, isAuthenticated, locale);
}

async function loadParticipantSurvey(
	database: Parameters<typeof surveyCategoriesFor>[0],
	survey: Record<string, unknown>,
	isAuthenticated: boolean,
	locale: Locale
): Promise<SurveyLoadState> {
	const ascendingSortDirection = 1;
	const surveyDocument = survey as Record<string, unknown>;
	const fallbackDocuments = Array.isArray(surveyDocument.publishedQuestions)
		? []
		: await database
				.collection('questions')
				.find({ surveyId: defaultSurveyId, status: publishedQuestionStatus })
				.sort({ page: ascendingSortDirection, displayPosition: ascendingSortDirection })
				.toArray();
	const documents = selectPublishedQuestionDocuments(surveyDocument, fallbackDocuments);
	const categories = await surveyCategoriesFor(database, defaultSurveyId);
	return {
		routeMode: 'participant',
		expectedLaunchDate: '',
		surveyClosed: false,
		questions: documents.flatMap((document) => {
			const question = toParticipantQuestion(document, categories, 'en');
			return question ? [question] : [];
		}),
		isAuthenticated,
		locale
	};
}

async function loadInvitePreview(
	database: Database,
	invite: string,
	isAuthenticated: boolean,
	locale: Locale
) {
	const inviteResult = await new SurveyPreviewInviteService(database, null).resolveInvite(invite);
	if (inviteResult === null) error(404, 'Preview invitation not found');
	if ('status' in inviteResult) error(410, 'Preview invitation has expired');
	return loadDraftPreview(database, isAuthenticated, 'invite', locale);
}

function ensureAdminPreviewAccess(preview: boolean, roles: string[] | undefined) {
	if (preview && !roles?.includes('admin')) error(403, 'Administrator access is required to preview drafts');
}

export const load: PageServerLoad = async ({ url, locals, parent }) => {
	const locale: Locale = typeof parent === 'function' ? (await parent()).locale : 'en';
	const invite = url.searchParams.get('invite');
	const preview = url.searchParams.get('preview') === '1';
	const isAuthenticated = Boolean(locals.user);
	ensureAdminPreviewAccess(invite === null && preview, locals.user?.roles);

	const database = await getDatabase();
	if (invite !== null) return loadInvitePreview(database, invite, isAuthenticated, locale);
	if (preview) return loadDraftPreview(database, isAuthenticated, 'admin', locale);

	const survey = await database.collection('surveys').findOne({ id: defaultSurveyId, status: { $in: publishedSurveyStatuses } });
	if (!survey) return loadUnavailableSurvey(database, isAuthenticated, locale);
	if (resolveSurveyAvailability({ status: survey.status, expectedLaunchDate: survey.expectedLaunchDate }) !== 'open') {
		return loadWaitingSurvey(survey as Record<string, unknown>, isAuthenticated, locale);
	}
	return loadParticipantSurvey(database, survey as Record<string, unknown>, isAuthenticated, locale);
};

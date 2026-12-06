import type { SurveyQuestion } from './model';

export const adminStorageKey = 'stateofsa-admin-preview-v1';

export type StoredQuestion = SurveyQuestion & { status?: 'draft' | 'published' | 'retired' };

export type StoredSurveyConfiguration = {
	questions?: StoredQuestion[];
	surveyPublished?: boolean;
	expectedLaunchDate?: string;
	publishedQuestions?: StoredQuestion[];
};

export type SurveyRouteState =
	| { mode: 'waiting'; expectedLaunchDate: string }
	| { mode: 'preview'; questions: SurveyQuestion[] }
	| { mode: 'participant'; questions: SurveyQuestion[] };

export function resolveSurveyRouteState(configuration: unknown, preview: boolean, now = new Date()): SurveyRouteState {
	const stored = isConfiguration(configuration) ? configuration : {};
	const expectedLaunchDate = stored.expectedLaunchDate ?? '';

	if (preview) {
		return {
			mode: 'preview',
			questions: (stored.questions ?? []).filter((question) => question.status !== 'retired')
		};
	}

	const publishedQuestions = (stored.publishedQuestions ?? []).filter((question) => question.status !== 'retired');
	const launchDate = expectedLaunchDate ? new Date(`${expectedLaunchDate}T00:00:00`) : null;
	const launchDateIsFuture = launchDate !== null && !Number.isNaN(launchDate.getTime()) && now < launchDate;
	if (stored.surveyPublished && publishedQuestions.length && !launchDateIsFuture) {
		return { mode: 'participant', questions: publishedQuestions };
	}

	return { mode: 'waiting', expectedLaunchDate };
}

function isConfiguration(value: unknown): value is StoredSurveyConfiguration {
	return typeof value === 'object' && value !== null;
}
export type SurveyAvailability = 'closed' | 'opening-soon' | 'open';

export const publishedSurveyStatuses = ['published', 'active'] as const;

export type SurveyLifecycleRecord = {
	status?: unknown;
	expectedLaunchDate?: unknown;
};

export function resolveSurveyAvailability(
	survey: SurveyLifecycleRecord | null | undefined,
	now = new Date()
): SurveyAvailability {
	if (!survey) return 'closed';

	const launchDate = toDate(survey.expectedLaunchDate);
	if (launchDate && launchDate > now) return 'opening-soon';

	return publishedSurveyStatuses.includes(survey.status as typeof publishedSurveyStatuses[number]) ? 'open' : 'closed';
}

function toDate(value: unknown): Date | null {
	if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
	if (typeof value !== 'string' || !value) return null;

	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date;
}

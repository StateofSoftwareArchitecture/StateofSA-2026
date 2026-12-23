export type PublicationTransition = {
	shouldNotify: boolean;
	publicationVersion: number;
};

export function isSurveyLive(status: unknown, expectedLaunchDate: unknown, now = new Date()): boolean {
	if (status !== 'published' && status !== 'active') return false;
	if (!expectedLaunchDate) return true;
	const launchDate = expectedLaunchDate instanceof Date
		? expectedLaunchDate
		: new Date(`${String(expectedLaunchDate).slice(0, 10)}T00:00:00`);
	return Number.isNaN(launchDate.getTime()) || launchDate <= now;
}

export function resolvePublicationTransition(
	previousStatus: unknown,
	nextPublished: boolean,
	previousVersion: unknown,
	expectedLaunchDate?: unknown,
	now = new Date()
): PublicationTransition {
	const wasPublished = previousStatus === 'published' || previousStatus === 'active' || previousStatus === 'closed';
	const version = typeof previousVersion === 'number' && Number.isInteger(previousVersion) && previousVersion >= 0 ? previousVersion : 0;
	const publishing = nextPublished && !wasPublished;
	const shouldNotify = publishing && isSurveyLive('published', expectedLaunchDate, now);
	return { shouldNotify, publicationVersion: publishing ? version + 1 : version };
}

export function publicationEventKey(surveyId: string, publicationVersion: number): string {
	return `${surveyId}:publication:${publicationVersion}`;
}

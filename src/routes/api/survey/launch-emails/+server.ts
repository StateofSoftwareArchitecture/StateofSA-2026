import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { dispatchSurveyLaunchNotifications } from '../../../../lib/email/launch-notifications';
import { isSurveyLive } from '../../../../lib/email/publication-trigger';
import { defaultSurveyId } from '../../../../lib/server/admin-documents';
import { getDatabase } from '../../../../lib/server/mongodb';

function localizedTitle(value: unknown): string {
	if (typeof value === 'string' && value.trim()) return value.trim();
	if (value && typeof value === 'object') {
		const english = (value as Record<string, unknown>).EN;
		if (typeof english === 'string' && english.trim()) return english.trim();
	}
	return 'State of Software Architecture Survey';
}

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user?.roles.includes('admin')) return json({ error: 'Administrator access is required' }, { status: 403 });

	const database = await getDatabase();
	const survey = await database.collection('surveys').findOne({ id: defaultSurveyId });
	if (!survey || !isSurveyLive(survey.status, survey.expectedLaunchDate)) {
		return json({ error: 'The survey is not currently live' }, { status: 409 });
	}
	const publicationVersion = typeof survey.publicationVersion === 'number' ? survey.publicationVersion : 0;
	if (publicationVersion < 1) return json({ error: 'The survey has no publication event' }, { status: 409 });

	let requestedTitle: unknown;
	try {
		requestedTitle = (await request.json() as Record<string, unknown>).surveyTitle;
	} catch {
		requestedTitle = undefined;
	}

	try {
		const result = await dispatchSurveyLaunchNotifications(
			database,
			defaultSurveyId,
			publicationVersion,
			localizedTitle(requestedTitle ?? survey.title)
		);
		return json(result);
	} catch (cause) {
		console.error('Survey launch email retry failed', cause);
		return json({ error: 'Survey launch email delivery is unavailable' }, { status: 503 });
	}
};

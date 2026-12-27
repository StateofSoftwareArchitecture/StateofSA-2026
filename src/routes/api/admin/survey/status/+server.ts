import type { RequestHandler } from './$types';
import { defaultSurveyId, publishedSurveyStatuses, surveyStatuses } from '../../../../../lib/server/admin-documents';
import { getDatabase } from '../../../../../lib/server/mongodb';

export const PATCH: RequestHandler = async ({ request, locals }) => {
	if (!locals.user?.roles.includes('admin')) return Response.json({ error: 'Administrator access is required' }, { status: 403 });

	let body: { closed?: unknown } | null;
	try {
		body = await request.json() as { closed?: unknown } | null;
	} catch {
		return Response.json({ error: 'Invalid survey status payload' }, { status: 400 });
	}
	if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.closed !== 'boolean') {
		return Response.json({ error: 'Invalid survey status payload' }, { status: 400 });
	}

	const database = await getDatabase();
	const surveys = database.collection('surveys');
	const survey = await surveys.findOne({ id: defaultSurveyId });
	if (!survey) return Response.json({ error: 'Survey configuration was not found' }, { status: 404 });

	if (body.closed) {
		if (survey.status === surveyStatuses.closed) return Response.json({ closed: true });
		if (!publishedSurveyStatuses.includes(survey.status as typeof publishedSurveyStatuses[number])) {
			return Response.json({ error: 'Publish the survey before closing participation' }, { status: 409 });
		}
		const result = await surveys.updateOne(
			{ id: defaultSurveyId, status: { $in: publishedSurveyStatuses } },
			{ $set: { status: surveyStatuses.closed, updatedAt: new Date() } }
		);
		if (!result.matchedCount) return Response.json({ error: 'Survey status changed; refresh and try again' }, { status: 409 });
		return Response.json({ closed: true });
	}

	if (survey.status !== surveyStatuses.closed) {
		if (publishedSurveyStatuses.includes(survey.status as typeof publishedSurveyStatuses[number])) return Response.json({ closed: false });
		return Response.json({ error: 'Only a closed, published survey can be reopened' }, { status: 409 });
	}
	const result = await surveys.updateOne(
		{ id: defaultSurveyId, status: surveyStatuses.closed },
		{ $set: { status: surveyStatuses.published, updatedAt: new Date() } }
	);
	if (!result.matchedCount) return Response.json({ error: 'Survey status changed; refresh and try again' }, { status: 409 });
	return Response.json({ closed: false });
};

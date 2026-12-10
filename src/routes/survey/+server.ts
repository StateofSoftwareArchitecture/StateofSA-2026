import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getDatabase } from '../../lib/server/mongodb';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) return json({ error: 'Authentication required' }, { status: 401 });

	const body = await request.json() as {
		participantRandomId?: string;
		responses?: Record<string, unknown>;
	};
	if (
		!body.participantRandomId ||
		!body.responses ||
		typeof body.responses !== 'object' ||
		Array.isArray(body.responses)
	) return json({ error: 'Invalid submission' }, { status: 400 });

	const database = await getDatabase();
	const survey = await database.collection('surveys').findOne({ status: { $in: ['published', 'active'] } }, { sort: { updatedAt: -1 } });
	if (!survey) return json({ error: 'Survey is not published' }, { status: 409 });

	const existing = await database.collection('submissions').findOne({ surveyId: String(survey.id), accountId: locals.user.id });
	if (existing) return json({ error: 'Submission already recorded' }, { status: 409 });

	await database.collection('submissions').insertOne({
		id: crypto.randomUUID(),
		surveyId: String(survey.id),
		accountId: locals.user.id,
		participantRandomId: body.participantRandomId,
		responses: body.responses,
		submittedAt: new Date(),
		status: 'submitted',
		deduplicationKey: `${survey.id}:${locals.user.id}`
	});

	return json({ submitted: true });
};

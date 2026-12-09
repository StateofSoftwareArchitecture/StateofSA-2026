import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getDatabase } from '../../lib/server/mongodb';

export const POST: RequestHandler = async ({ request }) => {
	const body = await request.json() as {
		participantRandomId?: string;
		responses?: Record<string, unknown>;
	};
	if (!body.participantRandomId || !body.responses) return json({ error: 'Invalid submission' }, { status: 400 });

	const database = await getDatabase();
	const survey = await database.collection('surveys').findOne({ status: { $in: ['published', 'active'] } }, { sort: { updatedAt: -1 } });
	if (!survey) return json({ error: 'Survey is not published' }, { status: 409 });

	const existing = await database.collection('submissions').findOne({ surveyId: String(survey.id), participantRandomId: body.participantRandomId });
	if (existing) return json({ error: 'Submission already recorded' }, { status: 409 });

	await database.collection('submissions').insertOne({
		id: crypto.randomUUID(),
		surveyId: String(survey.id),
		participantRandomId: body.participantRandomId,
		responses: body.responses,
		submittedAt: new Date(),
		status: 'submitted',
		deduplicationKey: `${survey.id}:${body.participantRandomId}`
	});

	return json({ submitted: true });
};

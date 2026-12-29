import type { RequestHandler } from './$types';
import { getDatabase } from '../../lib/server/mongodb';
import { defaultSurveyId, publishedQuestionStatus } from '../../lib/server/admin-documents';
import { selectPublishedQuestionDocuments } from '../../lib/server/publication';
import { addPlaintextAnswerValues, invalidSubmissionMessage, validatePublishedResponses } from '../../lib/server/submission-validation';
import { resolveSurveyAvailability } from '../../lib/server/survey-availability';
import { surveyCategoriesFor, toParticipantQuestion } from '../../lib/server/survey-questions';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) return Response.json({ error: 'Authentication required' }, { status: 401 });

	const body = await request.json() as {
		participantRandomId?: string;
		responses?: Record<string, unknown>;
	};
	if (
		!body.participantRandomId ||
		!body.responses ||
		typeof body.responses !== 'object' ||
		Array.isArray(body.responses)
	) return Response.json({ error: invalidSubmissionMessage }, { status: 400 });

	const database = await getDatabase();
	const survey = await database.collection('surveys').findOne(
		{ id: defaultSurveyId, status: { $in: ['published', 'active'] } },
		{ sort: { updatedAt: -1 } }
	);
	if (!survey || resolveSurveyAvailability({ status: survey.status, expectedLaunchDate: survey.expectedLaunchDate }) !== 'open') {
		return Response.json({ error: 'Survey is not published' }, { status: 409 });
	}

	const existing = await database.collection('submissions').findOne({ surveyId: String(survey.id), accountId: locals.user.id });
	if (existing) {
		const submissionId = typeof existing.id === 'string' ? existing.id : undefined;
		if (existing.participantRandomId === body.participantRandomId) {
			return Response.json({ submitted: true, alreadySubmitted: true, submissionId });
		}
		return Response.json({ error: 'Submission already recorded', submissionId }, { status: 409 });
	}

	const surveyDocument = survey as Record<string, unknown>;
	const fallbackQuestions = Array.isArray(surveyDocument.publishedQuestions)
		? []
		: await database.collection('questions')
			.find({ surveyId: defaultSurveyId, status: publishedQuestionStatus })
			.sort({ page: 1, displayPosition: 1 })
			.toArray();
	const categories = await surveyCategoriesFor(database, defaultSurveyId);
	const publishedQuestions = selectPublishedQuestionDocuments(surveyDocument, fallbackQuestions)
		.filter((question) => toParticipantQuestion(question, categories) !== null);
	if (!validatePublishedResponses(publishedQuestions, body.responses)) {
		return Response.json({ error: invalidSubmissionMessage }, { status: 400 });
	}

	await database.collection('submissions').insertOne({
		id: crypto.randomUUID(),
		surveyId: String(survey.id),
		accountId: locals.user.id,
		participantRandomId: body.participantRandomId,
		responses: addPlaintextAnswerValues(publishedQuestions, body.responses),
		submittedAt: new Date(),
		status: 'submitted',
		deduplicationKey: `${survey.id}:${locals.user.id}`
	});

	return Response.json({ submitted: true });
};

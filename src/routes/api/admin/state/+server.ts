import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getDatabase } from '../../../../lib/server/mongodb';
import { defaultSurveyId, defaultSurveyTitle, surveyStatuses, toCentralAnswerDocument, toPublishedQuestionDocuments, toQuestionDocument } from '../../../../lib/server/admin-documents';

export const PUT: RequestHandler = async ({ request }) => {
	const state = await request.json();
	const database = await getDatabase();

	const questions = state.questions as Array<Record<string, unknown>>;
	for (const [index, question] of questions.entries()) {
		const { surveyId: _surveyId, ...document } = toQuestionDocument(question, index);
		// The filter must match the unique index (surveyId, id) so MongoDB retries instead of failing when two saves insert the same question at once.
		await database.collection('questions').updateOne(
			{surveyId: defaultSurveyId, id: question.id},
			{$set: {...document, updatedAt: new Date()}, $setOnInsert: {createdAt: new Date()}},
			{upsert: true}
		);
	}

	for (const account of state.users as Array<Record<string, unknown>>) {
		await database.collection('accounts').updateOne(
			{id: account.id},
			{$set: {id: account.id, name: account.name, email: account.email, roles: [account.role], active: account.active, updatedAt: new Date()}, $setOnInsert: {createdAt: new Date()}},
			{upsert: true}
		);
	}

	for (const answer of state.answers as Array<Record<string, unknown>>) {
		await database.collection('centralAnswers').updateOne(
			{id: answer.id},
			{$set: {...toCentralAnswerDocument(answer), updatedAt: new Date()}, $setOnInsert: {createdAt: new Date()}},
			{upsert: true}
		);
	}

	if (typeof state.surveyPublished === 'boolean') {
		const publishedQuestions = state.surveyPublished && Array.isArray(state.publishedQuestions)
			? toPublishedQuestionDocuments(state.publishedQuestions as Array<Record<string, unknown>>)
			: [];
		await database.collection('surveys').updateOne(
			{ id: defaultSurveyId },
			{$set: {id: defaultSurveyId, title: {EN: defaultSurveyTitle}, status: state.surveyPublished ? surveyStatuses.published : surveyStatuses.draft, expectedLaunchDate: state.expectedLaunchDate || null, publishedQuestions, updatedAt: new Date()}, $setOnInsert: {createdAt: new Date()}},
			{upsert: true}
		);
	}

	await database.collection('answerLocks').updateOne(
		{surveyId: defaultSurveyId},
		{$set: {surveyId: defaultSurveyId, locked: Boolean(state.locked), lockedAt: new Date(), updatedAt: new Date()}},
		{upsert: true}
	);

	return json({ saved: true });
};

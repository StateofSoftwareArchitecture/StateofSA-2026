import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getDatabase } from '../../../../lib/server/mongodb';
import { defaultSurveyId, toCentralAnswerDocument, toQuestionDocument } from '../../../../lib/server/admin-documents';

export const PUT: RequestHandler = async ({ request }) => {
	const state = await request.json();
	const database = await getDatabase();

	const questions = state.questions as Array<Record<string, unknown>>;
	for (const [index, question] of questions.entries()) {
		const { surveyId: _surveyId, ...document } = toQuestionDocument(question, index);
		const unset = Object.fromEntries(['showWhen', 'skipWhen'].filter((field) => !(field in document)).map((field) => [field, '']));
		// The filter must match the unique index (surveyId, id) so MongoDB retries instead of failing when two saves insert the same question at once.
		await database.collection('questions').updateOne(
			{surveyId: defaultSurveyId, id: question.id},
			{
				$set: {...document, updatedAt: new Date()},
				...(Object.keys(unset).length ? {$unset: unset} : {}),
				$setOnInsert: {createdAt: new Date()}
			},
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
		await database.collection('surveys').updateOne(
			{ id: 'main-survey' },
			{$set: {id: 'main-survey', title: {EN: 'State of Software Architecture Survey'}, status: state.surveyPublished ? 'published' : 'draft', expectedLaunchDate: state.expectedLaunchDate || null, updatedAt: new Date()}, $setOnInsert: {createdAt: new Date()}},
			{upsert: true}
		);
	}

	await database.collection('answerLocks').updateOne(
		{surveyId: 'main-survey'},
		{$set: {surveyId: 'main-survey', locked: Boolean(state.locked), lockedAt: new Date(), updatedAt: new Date()}},
		{upsert: true}
	);

	return json({ saved: true });
};

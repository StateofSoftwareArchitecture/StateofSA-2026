import type { RequestHandler } from './$types';
import type { Db } from 'mongodb';
import { json } from '@sveltejs/kit';
import { getDatabase } from '../../../../lib/server/mongodb';
import { assignPagesByCategory, moveQuestionToRetiredCategory, restoreQuestionCategory } from '../../../../lib/admin/admin-model';
import { defaultSurveyId, defaultSurveyTitle, surveyStatuses, toCentralAnswerDocument, toPublishedQuestionDocuments, toQuestionDocument } from '../../../../lib/server/admin-documents';
import { SurveyLaunchNotificationAdapter } from '../../../../lib/email/adapters/survey-launch-notification-adapter';
import type { SurveyLaunchNotificationPort } from '../../../../lib/email/ports/survey-launch-notification-port';
import { resolvePublicationTransition } from '../../../../lib/email/publication-trigger';
import { acquireCategoryWriters, canonicalizeCategoryReferences, listCategories, releaseCategoryWriters } from '../../../../lib/server/categories';
import type { SurveyQuestion } from '../../../../lib/survey/model';
import { normalizeSponsors, parseSponsors } from '../../../../lib/sponsors';

export function createPutHandler(
	resolveLaunchNotifications: (database: Db) => SurveyLaunchNotificationPort = (database) => new SurveyLaunchNotificationAdapter(database)
): RequestHandler {
	return async ({ request }) => {
	const state = await request.json();
	const database = await getDatabase();
	const existingSurvey = await database.collection('surveys').findOne({ id: defaultSurveyId });
	const categories = await listCategories(database, defaultSurveyId);
	const retiredCategory = categories.find((category) => category.system && category.name.toLowerCase() === 'retired');
	const parsedSponsors = state.sponsors === undefined ? { sponsors: normalizeSponsors(existingSurvey?.sponsors) } : parseSponsors(state.sponsors);
	if ('error' in parsedSponsors) return json({ saved: false, error: parsedSponsors.error }, { status: 400 });

	const questions = state.questions as Array<Record<string, unknown>>;
	const incomingPublishedQuestions = Array.isArray(state.publishedQuestions)
		? state.publishedQuestions as Array<Record<string, unknown>>
		: [];
	const canonicalQuestions = await canonicalizeCategoryReferences(database, questions, defaultSurveyId);
	const canonicalPublishedQuestions = await canonicalizeCategoryReferences(database, incomingPublishedQuestions, defaultSurveyId);
	if (!canonicalQuestions || !canonicalPublishedQuestions) {
		return json(
			{ saved: false, error: 'One or more category references could not be resolved' },
			{ status: 409 }
		);
	}
	const reservedCategoryQuestions = canonicalQuestions.map((question) => {
		const typedQuestion = question as unknown as SurveyQuestion;
		if (question.status === 'retired' && retiredCategory) {
			return { ...moveQuestionToRetiredCategory(typedQuestion, categories), status: 'retired' };
		}
		if (retiredCategory && question.categoryId === retiredCategory.id) {
			return { ...restoreQuestionCategory(typedQuestion, categories), status: question.status };
		}
		return question;
	});
	const categoryWriters = await acquireCategoryWriters(
		database,
		[...reservedCategoryQuestions, ...canonicalPublishedQuestions],
		defaultSurveyId
	);
	if (!categoryWriters) {
		return json(
			{ saved: false, error: 'One or more categories are being deleted or are busy' },
			{ status: 409 }
		);
	}
	try {
		// Assign page numbers from category display order so the survey groups questions into sections by category.
		type QuestionLike = import('../../../../lib/survey/model').SurveyQuestion;
		const pagedQuestions = assignPagesByCategory(reservedCategoryQuestions as unknown as QuestionLike[], categories) as unknown as Array<Record<string, unknown>>;
		const pagedPublishedQuestions = assignPagesByCategory(canonicalPublishedQuestions as unknown as QuestionLike[], categories) as unknown as Array<Record<string, unknown>>;

		for (const [index, question] of pagedQuestions.entries()) {
		const { surveyId: _surveyId, ...document } = toQuestionDocument(question, index);
		const unset = Object.fromEntries(
			['showWhen', 'skipWhen', 'retiredFromCategoryId', 'retiredFromCategory']
				.filter((field) => !(field in document))
				.map((field) => [field, ''])
		);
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
		const transition = resolvePublicationTransition(
			existingSurvey?.status,
			state.surveyPublished,
			existingSurvey?.publicationVersion,
			state.expectedLaunchDate
		);
		const wasClosed = existingSurvey?.status === surveyStatuses.closed;
		const surveyTitle = typeof state.surveyTitle === 'string' && state.surveyTitle.trim()
			? state.surveyTitle.trim()
			: defaultSurveyTitle;
		const surveyFields: Record<string, unknown> = {
			id: defaultSurveyId,
			title: { EN: surveyTitle },
			expectedLaunchDate: state.expectedLaunchDate || null,
			sponsors: parsedSponsors.sponsors,
			updatedAt: new Date()
		};
		if (!wasClosed) {
			surveyFields.status = state.surveyPublished ? surveyStatuses.published : surveyStatuses.draft;
			surveyFields.publishedQuestions = state.surveyPublished && Array.isArray(state.publishedQuestions)
				? toPublishedQuestionDocuments(pagedPublishedQuestions as unknown as Array<Record<string, unknown>>)
				: [];
			surveyFields.publicationVersion = transition.publicationVersion;
		}

		const surveyWrite = await database.collection('surveys').updateOne(
			existingSurvey ? { id: defaultSurveyId, status: existingSurvey.status } : { id: defaultSurveyId },
			{
				$set: surveyFields,
				...(!existingSurvey ? { $setOnInsert: { createdAt: new Date() } } : {})
			},
			{ upsert: !existingSurvey }
		);
		if (existingSurvey && surveyWrite.matchedCount === 0) {
			return json({ saved: false, error: 'Survey status changed; reload before saving the configuration' }, { status: 409 });
		}

		if (transition.shouldNotify) {
			try {
				const delivery = await resolveLaunchNotifications(database).dispatch(defaultSurveyId, transition.publicationVersion, surveyTitle);
				if (delivery.failed > 0) {
					return json(
						{ saved: false, error: 'Survey saved, but launch email delivery failed', delivery },
						{ status: 502 }
					);
				}
			} catch (cause) {
				console.error('Survey launch email dispatch failed', cause);
				return json(
					{ saved: false, error: 'Survey saved, but launch email delivery failed' },
					{ status: 502 }
				);
			}
		}
	}

		await database.collection('answerLocks').updateOne(
			{surveyId: defaultSurveyId},
			{$set: {surveyId: defaultSurveyId, locked: Boolean(state.locked), lockedAt: new Date(), updatedAt: new Date()}},
			{upsert: true}
		);

		return json({ saved: true });
	} finally {
		await releaseCategoryWriters(database, categoryWriters, defaultSurveyId);
	}
	};
}


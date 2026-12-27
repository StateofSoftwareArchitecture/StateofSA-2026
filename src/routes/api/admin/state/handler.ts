import type { RequestHandler } from './$types';
import type { Db } from 'mongodb';
import { getDatabase } from '../../../../lib/server/mongodb';
import { assignPagesByCategory, moveQuestionToRetiredCategory, restoreQuestionCategory } from '../../../../lib/admin/admin-model';
import { defaultSurveyId, defaultSurveyTitle, surveyStatuses, toCentralAnswerDocument, toPublishedQuestionDocuments, toQuestionDocument } from '../../../../lib/server/admin-documents';
import { SurveyLaunchNotificationAdapter } from '../../../../lib/email/adapters/survey-launch-notification-adapter';
import type { SurveyLaunchNotificationPort } from '../../../../lib/email/ports/survey-launch-notification-port';
import { resolvePublicationTransition } from '../../../../lib/email/publication-trigger';
import { acquireCategoryWriters, canonicalizeCategoryReferences, listCategories, releaseCategoryWriters } from '../../../../lib/server/categories';
import type { SurveyQuestion } from '../../../../lib/survey/model';
import { localeCookieName, parseLocale, type Locale } from '../../../../lib/locales';

function mergeLocalizedValue(incoming: unknown, existing: unknown, locale: Locale): unknown {
	if (incoming === undefined || incoming === null) return existing;
	if (typeof incoming !== 'string') return incoming;
	const existingMap: Record<string, unknown> = existing && typeof existing === 'object' && !Array.isArray(existing)
		? { ...(existing as Record<string, unknown>) }
		: { EN: existing == null ? '' : String(existing) };
	existingMap[locale === 'en' ? 'EN' : locale] = incoming;
	return existingMap;
}

function mergeLocalizedOptions(incoming: unknown, existing: unknown, locale: Locale): unknown {
	if (!Array.isArray(incoming)) return incoming;
	const existingById = new Map(
		(Array.isArray(existing) ? existing : [])
			.filter((option): option is Record<string, unknown> => Boolean(option) && typeof option === 'object')
			.map((option) => [String(option.id), option])
	);
	return incoming.map((option) => {
		if (!option || typeof option !== 'object') return option;
		const current = option as Record<string, unknown>;
		const previous = existingById.get(String(current.id));
		return {
			...current,
			label: mergeLocalizedValue(current.label, previous?.label, locale),
			...(Array.isArray(current.subOptions)
				? { subOptions: mergeLocalizedOptions(current.subOptions, previous?.subOptions, locale) }
				: {})
		};
	});
}

function mergeLocalizedQuestion(question: Record<string, unknown>, existing: Record<string, unknown> | undefined, locale: Locale): Record<string, unknown> {
	return {
		...question,
		prompt: mergeLocalizedValue(question.prompt, existing?.prompt, locale),
		description: mergeLocalizedValue(question.description, existing?.description, locale),
		minLabel: mergeLocalizedValue(question.minLabel, existing?.minLabel, locale),
		maxLabel: mergeLocalizedValue(question.maxLabel, existing?.maxLabel, locale),
		options: mergeLocalizedOptions(question.options, existing?.options, locale)
	};
}

async function existingDocuments(database: Db, collectionName: string): Promise<Array<Record<string, unknown>>> {
	const collection = database.collection(collectionName) as unknown as {
		find?: (filter: Record<string, unknown>) => { toArray: () => Promise<unknown[]> };
	};
	return typeof collection.find === 'function' ? await collection.find({}).toArray() as Array<Record<string, unknown>> : [];
}

export function createPutHandler(
	resolveLaunchNotifications: (database: Db) => SurveyLaunchNotificationPort = (database) => new SurveyLaunchNotificationAdapter(database)
): RequestHandler {
	return async ({ request, cookies }) => {
	const state = await request.json();
	const database = await getDatabase();
	const locale = parseLocale(cookies?.get(localeCookieName));
	const existingSurvey = await database.collection('surveys').findOne({ id: defaultSurveyId });
	const categories = await listCategories(database, defaultSurveyId);
	const retiredCategory = categories.find((category) => category.system && category.name.toLowerCase() === 'retired');

	const questions = state.questions as Array<Record<string, unknown>>;
	const incomingPublishedQuestions = Array.isArray(state.publishedQuestions)
		? state.publishedQuestions as Array<Record<string, unknown>>
		: [];
	const canonicalQuestions = await canonicalizeCategoryReferences(database, questions, defaultSurveyId);
	const canonicalPublishedQuestions = await canonicalizeCategoryReferences(database, incomingPublishedQuestions, defaultSurveyId);
	if (!canonicalQuestions || !canonicalPublishedQuestions) {
		return Response.json(
			{ saved: false, error: 'One or more category references could not be resolved' },
			{ status: 409 }
		);
	}
	const existingQuestions = (await existingDocuments(database, 'questions')).filter((question) => question.surveyId === defaultSurveyId);
	const existingQuestionsById = new Map(existingQuestions.map((question) => [String(question.id), question]));
	const existingPublishedQuestions = Array.isArray(existingSurvey?.publishedQuestions)
		? existingSurvey.publishedQuestions as Array<Record<string, unknown>>
		: [];
	const existingPublishedQuestionsById = new Map(existingPublishedQuestions.map((question) => [String(question.id), question]));
	const localizedQuestions = canonicalQuestions.map((question) =>
		mergeLocalizedQuestion(question, existingQuestionsById.get(String(question.id)), locale)
	);
	const localizedPublishedQuestions = canonicalPublishedQuestions.map((question) =>
		mergeLocalizedQuestion(question, existingPublishedQuestionsById.get(String(question.id)) ?? existingQuestionsById.get(String(question.id)), locale)
	);
	const reservedCategoryQuestions = localizedQuestions.map((question) => {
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
		[...reservedCategoryQuestions, ...localizedPublishedQuestions],
		defaultSurveyId
	);
	if (!categoryWriters) {
		return Response.json(
			{ saved: false, error: 'One or more categories are being deleted or are busy' },
			{ status: 409 }
		);
	}
	try {
		// Assign page numbers from category display order so the survey groups questions into sections by category.
		type QuestionLike = import('../../../../lib/survey/model').SurveyQuestion;
		const pagedQuestions = assignPagesByCategory(reservedCategoryQuestions as unknown as QuestionLike[], categories) as unknown as Array<Record<string, unknown>>;
		const pagedPublishedQuestions = assignPagesByCategory(localizedPublishedQuestions as unknown as QuestionLike[], categories) as unknown as Array<Record<string, unknown>>;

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

	const existingAnswers = await existingDocuments(database, 'centralAnswers');
	const existingAnswersById = new Map(existingAnswers.map((answer) => [String(answer.id), answer]));
	for (const answer of state.answers as Array<Record<string, unknown>>) {
		const localizedAnswer = {
			...answer,
			text: mergeLocalizedValue(answer.text, existingAnswersById.get(String(answer.id))?.text, locale)
		};
		await database.collection('centralAnswers').updateOne(
			{id: answer.id},
			{$set: {...toCentralAnswerDocument(localizedAnswer), updatedAt: new Date()}, $setOnInsert: {createdAt: new Date()}},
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
			return Response.json({ saved: false, error: 'Survey status changed; reload before saving the configuration' }, { status: 409 });
		}

		if (transition.shouldNotify) {
			try {
				const delivery = await resolveLaunchNotifications(database).dispatch(defaultSurveyId, transition.publicationVersion, surveyTitle);
				if (delivery.failed > 0) {
					return Response.json(
						{ saved: false, error: 'Survey saved, but launch email delivery failed', delivery },
						{ status: 502 }
					);
				}
			} catch (cause) {
				console.error('Survey launch email dispatch failed', cause);
				return Response.json(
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

		return Response.json({ saved: true });
	} finally {
		await releaseCategoryWriters(database, categoryWriters, defaultSurveyId);
	}
	};
}


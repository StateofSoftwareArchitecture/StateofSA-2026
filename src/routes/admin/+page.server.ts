import type { PageServerLoad } from './$types';
import { getDatabase } from '../../lib/server/mongodb';
import { normalizeQuestionCategory } from '../../lib/admin/admin-model';
import { defaultSurveyId, publishedQuestionStatus, publishedSurveyStatuses } from '../../lib/server/admin-documents';

export const prerender = false;

export const load: PageServerLoad = async () => {
	const database = await getDatabase();
	const [surveys, questions, accounts, answers, locks] = await Promise.all([
		database.collection('surveys').find({ id: defaultSurveyId }).limit(1).toArray(),
		database.collection('questions').find({ surveyId: defaultSurveyId }).sort({ page: 1, displayPosition: 1 }).toArray(),
		database.collection('accounts').find({}).sort({ email: 1 }).toArray(),
		database.collection('centralAnswers').find({}).sort({ text: 1 }).toArray(),
		database.collection('answerLocks').find({}).limit(1).toArray()
	]);

	const survey = surveys[0] as Record<string, unknown> | undefined;
	const lock = locks[0] as Record<string, unknown> | undefined;
	const publishedQuestionDocuments = Array.isArray(survey?.publishedQuestions) ? survey.publishedQuestions as Array<Record<string, unknown>> : [];

	return {
		adminState: {
			questions: (questions as Array<Record<string, unknown>>).map((question) => ({
				id: String(question.id), category: normalizeQuestionCategory(question.category), type: question.type,
				prompt: typeof question.prompt === 'object' ? String((question.prompt as Record<string, unknown>).EN ?? '') : String(question.prompt ?? ''),
				description: typeof question.description === 'object' ? String((question.description as Record<string, unknown>).EN ?? '') : question.description,
				required: Boolean(question.required), options: question.options ?? [], min: question.min, max: question.max,
				minLabel: question.minLabel, maxLabel: question.maxLabel, maxLength: question.maxLength, numericOnly: question.numericOnly,
				page: question.page, showWhen: question.showWhen, skipWhen: question.skipWhen, status: question.status ?? 'draft'
			})),
			users: (accounts as Array<Record<string, unknown>>).map((account) => ({
				id: String(account.id), name: String(account.name ?? account.email), email: String(account.email),
				role: Array.isArray(account.roles) && account.roles.includes('admin') ? 'admin' : 'participant', active: account.active !== false
			})),
			answers: (answers as Array<Record<string, unknown>>).map((answer) => ({
				id: String(answer.id), text: typeof answer.text === 'object' ? String((answer.text as Record<string, unknown>).EN ?? '') : String(answer.text ?? ''),
				active: answer.active !== false, usedBy: (answer.usedByQuestionIds as string[] | undefined) ?? []
			})),
			locked: Boolean(lock?.locked),
			surveyPublished: Boolean(survey && publishedSurveyStatuses.includes(survey.status as typeof publishedSurveyStatuses[number])),
			expectedLaunchDate: typeof survey?.expectedLaunchDate === 'string' ? survey.expectedLaunchDate : survey?.expectedLaunchDate instanceof Date ? survey.expectedLaunchDate.toISOString().slice(0, 10) : '',
			publishedQuestions: publishedQuestionDocuments.map((question) => ({
				id: String(question.id), category: String(question.category ?? ''), type: question.type,
				prompt: typeof question.prompt === 'object' ? String((question.prompt as Record<string, unknown>).EN ?? '') : String(question.prompt ?? ''),
				description: typeof question.description === 'object' ? String((question.description as Record<string, unknown>).EN ?? '') : question.description,
				required: Boolean(question.required), options: question.options ?? [], min: question.min, max: question.max,
				minLabel: question.minLabel, maxLabel: question.maxLabel, maxLength: question.maxLength, numericOnly: question.numericOnly,
				page: question.page, showWhen: question.showWhen, status: publishedQuestionStatus
			}))
		}
	};
};

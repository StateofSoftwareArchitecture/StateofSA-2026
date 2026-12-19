import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getDatabase } from '../../../../lib/server/mongodb';
import { normalizeQuestionCategory } from '../../../../lib/admin/admin-model';
import { listCategories } from '../../../../lib/server/categories';
import type { Answer, SurveyQuestion } from '../../../../lib/survey/model';

export const prerender = false;

function localizedText(value: unknown): string {
	if (typeof value === 'string') return value;
	if (value && typeof value === 'object') {
		const translations = value as Record<string, unknown>;
		const english = translations.EN;
		if (typeof english === 'string') return english;
		const first = Object.values(translations).find((item): item is string => typeof item === 'string');
		if (first) return first;
	}
	return '';
}

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) redirect(303, '/login');

	const database = await getDatabase();
	const submission = await database.collection('submissions').findOne({ id: params.id, accountId: locals.user.id });
	if (!submission) error(404, 'Completed survey result not found');

	const survey = await database.collection('surveys').findOne({ id: String(submission.surveyId) });
	const categories = await listCategories(database, String(submission.surveyId));
	const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
	const questionDocuments = await database
		.collection('questions')
		.find({ surveyId: String(submission.surveyId) })
		.sort({ page: 1, displayPosition: 1 })
		.toArray();
	const questions = questionDocuments.map((question) => {
		const categoryId = typeof question.categoryId === 'string' ? question.categoryId.trim() : '';
		return {
			id: String(question.id),
			category: categoryId ? categoryNames.get(categoryId) ?? normalizeQuestionCategory(question.category) : normalizeQuestionCategory(question.category),
			categoryId: categoryId || undefined,
			type: question.type as SurveyQuestion['type'],
			prompt: localizedText(question.prompt),
			options: Array.isArray(question.options) ? question.options : []
		};
	});
	const responses =
		submission.responses && typeof submission.responses === 'object'
			? (submission.responses as Record<string, Answer>)
			: {};

	return {
		surveyTitle: localizedText(survey?.title) || 'Survey',
		submittedAt: submission.submittedAt instanceof Date ? submission.submittedAt.toISOString() : String(submission.submittedAt),
		questions: questions as SurveyQuestion[],
		responses
	};
};

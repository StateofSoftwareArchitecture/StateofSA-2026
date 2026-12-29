import { normalizeQuestionCategory } from '../admin/admin-model';

export const defaultSurveyId = 'main-survey';
export const defaultSurveyTitle = 'State of Software Architecture Survey';
export const surveyStatuses = {
	draft: 'draft',
	published: 'published',
	active: 'active',
	forthcoming: 'forthcoming',
	closed: 'closed'
} as const;
export const publishedSurveyStatuses = [surveyStatuses.published, surveyStatuses.active] as const;
export const forthcomingSurveyStatuses = [surveyStatuses.draft, surveyStatuses.forthcoming] as const;
export const publishedQuestionStatus = surveyStatuses.published;
export const retiredQuestionStatus = 'retired' as const;
export function toPublishedQuestionDocuments(questions: Array<Record<string, unknown>>): Record<string, unknown>[] {
	return questions
		.filter((question) => question.status !== retiredQuestionStatus)
		.map((question, displayPosition) => ({
			...toQuestionDocument({ ...question, surveyId: defaultSurveyId, status: publishedQuestionStatus }, displayPosition),
			surveyId: defaultSurveyId,
			status: publishedQuestionStatus
		}));
}


export function localizedText(value: unknown): string {
	if (value && typeof value === 'object') return String((value as Record<string, unknown>).EN ?? '');
	return value == null ? '' : String(value);
}

function localizedDocumentValue(value: unknown): Record<string, unknown> {
	if (value && typeof value === 'object' && !Array.isArray(value)) return { ...(value as Record<string, unknown>) };
	return { EN: localizedText(value) };
}

function omitUndefined(source: Record<string, unknown>): Record<string, unknown> {
	return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== undefined && value !== null));
}

function normalizeCategoryId(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const normalized = value.trim();
	return normalized || undefined;
}

// Matches the validators in scripts/mongodb: localized text is stored as { EN } and every question belongs to a survey.
export function toQuestionDocument(question: Record<string, unknown>, displayPosition: number): Record<string, unknown> {
	return omitUndefined({
		...question,
		prompt: localizedDocumentValue(question.prompt),
		description: question.description ? localizedDocumentValue(question.description) : undefined,
		required: Boolean(question.required),
		skippable: Boolean(question.skippable),
		displayPosition,
		status: question.status ?? surveyStatuses.draft,
		category: normalizeQuestionCategory(question.category),
		categoryId: normalizeCategoryId(question.categoryId)
	});
}

export function toCentralAnswerDocument(answer: Record<string, unknown>): Record<string, unknown> {
	return {
		id: answer.id,
		text: localizedDocumentValue(answer.text),
		active: answer.active !== false,
		usedByQuestionIds: answer.usedBy ?? []
	};
}

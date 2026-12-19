import { currencyAnswerLabel, isCurrencyAmount, isCurrencyCode, normalizeCurrencyAmount } from './currencies';

export type QuestionType = 'directions' | 'scale' | 'multi' | 'single' | 'essay' | 'shortText' | 'numeric' | 'familiarity' | 'dropdown' | 'currency';

export interface SurveyOption {
	id: string;
	label: string;
	answerId?: string;
	exclusive?: boolean;
	anchor?: boolean;
	hasDetail?: boolean;
	subOptions?: SurveyOption[];
}

export type ShowWhenOperator = 'selected' | 'not-selected' | 'count-at-least' | 'count-at-most' | 'count-equals';
export type LegacyShowWhen = { questionId: string; optionId: string };
export type ShowWhenCondition = {
	questionId: string;
	operator: ShowWhenOperator;
	optionId?: string;
	count?: number;
};
export type ShowWhenRule = { mode: 'all' | 'any'; conditions: ShowWhenCondition[] };
export type ShowWhen = LegacyShowWhen | ShowWhenRule;

export interface SurveyQuestion {
	id: string;
	category: string;
	categoryId?: string;
	type: QuestionType;
	prompt: string;
	description?: string;
	required?: boolean;
	options?: SurveyOption[];
	min?: number;
	max?: number;
	minLabel?: string;
	maxLabel?: string;
	maxLength?: number;
	numericOnly?: boolean;
	page?: number;
	showWhen?: ShowWhen;
	skipWhen?: ShowWhen;
}

export interface Answer {
	status: 'answered' | 'skipped';
	value?: string | string[];
	subValue?: string;
	detail?: string;
	// Currency questions store the ISO 4217 code in value and the amount here.
	amount?: string;
}

export type AnswerMap = Record<string, Answer>;

export function normalizeShowWhen(showWhen: ShowWhen | undefined): ShowWhenRule | undefined {
	if (!showWhen) return undefined;
	if ('mode' in showWhen && Array.isArray(showWhen.conditions)) {
		return {
			mode: showWhen.mode === 'any' ? 'any' : 'all',
			conditions: showWhen.conditions.map((condition) => ({
				...condition,
				operator: normalizeShowWhenOperator(condition.operator)
			}))
		};
	}
	const legacy = showWhen as LegacyShowWhen;
	return {
		mode: 'all',
		conditions: [{ questionId: legacy.questionId, optionId: legacy.optionId, operator: 'selected' }]
	};
}

function normalizeShowWhenOperator(operator: unknown): ShowWhenOperator {
	switch (operator) {
		case 'notSelected':
		case 'not-selected':
			return 'not-selected';
		case 'countAtLeast':
		case 'count-at-least':
			return 'count-at-least';
		case 'countAtMost':
		case 'count-at-most':
			return 'count-at-most';
		case 'countEquals':
		case 'count-equals':
			return 'count-equals';
		default:
			return 'selected';
	}
}

export function getVisibleQuestions(questions: SurveyQuestion[], answers: AnswerMap): SurveyQuestion[] {
	const indexById = new Map(questions.map((question, index) => [question.id, index]));
	const visibleIds = new Set<string>();
	const visible: SurveyQuestion[] = [];

	for (const [index, question] of questions.entries()) {
		if (question.showWhen && !matchesShowWhen(question.showWhen, index, indexById, visibleIds, answers)) continue;
		if (question.skipWhen && matchesShowWhen(question.skipWhen, index, indexById, visibleIds, answers)) continue;
		visible.push(question);
		visibleIds.add(question.id);
	}

	return visible;
}

function matchesShowWhen(
	showWhen: ShowWhen,
	questionIndex: number,
	indexById: Map<string, number>,
	visibleIds: Set<string>,
	answers: AnswerMap
): boolean {
	const rule = normalizeShowWhen(showWhen);
	if (!rule || rule.conditions.length === 0) return false;
	const matches = rule.conditions.map((condition) => {
		const controllingIndex = indexById.get(condition.questionId);
		if (controllingIndex === undefined || controllingIndex >= questionIndex || !visibleIds.has(condition.questionId)) return false;
		const answer = answers[condition.questionId];
		if (!answer || answer.status !== 'answered') return false;
		const selected = Array.isArray(answer.value)
			? answer.value.filter((value): value is string => typeof value === 'string')
			: answer.value === undefined ? [] : [String(answer.value)];
		switch (condition.operator) {
			case 'not-selected':
				return condition.optionId !== undefined && !selected.includes(condition.optionId);
			case 'count-at-least':
				return selected.length >= (condition.count ?? Number.POSITIVE_INFINITY);
			case 'count-at-most':
				return selected.length <= (condition.count ?? Number.NEGATIVE_INFINITY);
			case 'count-equals':
				return selected.length === condition.count;
			default:
				return condition.optionId !== undefined && selected.includes(condition.optionId);
		}
	});
	return rule.mode === 'any' ? matches.some(Boolean) : matches.every(Boolean);
}

	export function applyAnswer(
	questions: SurveyQuestion[],
	answers: AnswerMap,
	questionId: string,
	answer: Answer
): AnswerMap {
	const question = questions.find((item) => item.id === questionId);
	if (!question) return answers;

	return cleanupHiddenAnswers(questions, { ...answers, [questionId]: normalizeAnswer(question, answer) });
}

export function clearAnswer(questions: SurveyQuestion[], answers: AnswerMap, questionId: string): AnswerMap {
	const next = { ...answers };
	delete next[questionId];
	return cleanupHiddenAnswers(questions, next);
}

function cleanupHiddenAnswers(questions: SurveyQuestion[], answers: AnswerMap): AnswerMap {
	let changed = true;
	while (changed) {
		changed = false;
		const visible = new Set(getVisibleQuestions(questions, answers).map((item) => item.id));
		for (const id of Object.keys(answers)) {
			if (!visible.has(id)) {
				delete answers[id];
				changed = true;
			}
		}
	}
	return answers;
}

export const detailMaxLength = 120;

// A detail only belongs to the answer while an option that asks for one is selected.
function detailFor(question: SurveyQuestion, value: Answer['value'], detail: string | undefined): string | undefined {
	if (!detail?.trim()) return undefined;
	const selected = Array.isArray(value) ? value : [value];
	return question.options?.some((option) => option.hasDetail && selected.includes(option.id)) ? detail : undefined;
}

export function normalizeAnswer(question: SurveyQuestion, answer: Answer): Answer {
	if (answer.status === 'skipped') return { status: 'skipped' };
	if (question.type === 'currency') {
		const amount = normalizeCurrencyAmount(answer.amount);
		return { status: 'answered', value: answer.value, ...(amount ? { amount } : {}) };
	}
	if (question.type === 'multi' && Array.isArray(answer.value)) {
		const value = normalizeMultiSelection(question, answer.value);
		return { status: 'answered', value, detail: detailFor(question, value, answer.detail) };
	}
	if (question.type === 'familiarity' && answer.subValue) {
		const parent = question.options?.find((option) => option.id === answer.value);
		const validSubAnswer = parent?.subOptions?.some((option) => option.id === answer.subValue);
		return {
			status: 'answered',
			value: validSubAnswer ? parent?.id : answer.value,
			subValue: validSubAnswer ? answer.subValue : undefined
		};
	}
	const detail = detailFor(question, answer.value, answer.detail);
	const { detail: _detail, ...rest } = answer;
	return detail ? { ...rest, detail } : rest;
}

export function describeAnswer(question: SurveyQuestion, answer: Answer): string | undefined {
	if (question.type === 'currency') return currencyAnswerLabel(answer.value, answer.amount) || undefined;
	return undefined;
}

export const pipedPromptFallback = 'No response';

export function resolvePrompt(prompt: string, questions: SurveyQuestion[], answers: AnswerMap, currentQuestionId?: string): string {
	const currentIndex = currentQuestionId === undefined ? undefined : questions.findIndex((question) => question.id === currentQuestionId);
	return prompt.replace(/\{\{answer:([^{}]+)\}\}/g, (_token, rawQuestionId: string) => {
		const questionId = rawQuestionId.trim();
		const questionIndex = questions.findIndex((question) => question.id === questionId);
		if (questionIndex < 0 || (currentIndex !== undefined && currentIndex >= 0 && questionIndex >= currentIndex)) return pipedPromptFallback;
		return answerTextForPiping(questions[questionIndex], answers[questionId]);
	});
}

function answerTextForPiping(question: SurveyQuestion, answer: Answer | undefined): string {
	if (!answer || answer.status !== 'answered' || answer.value === undefined) return pipedPromptFallback;
	const described = describeAnswer(question, answer);
	if (described) return described;
	const value = Array.isArray(answer.value)
		? answer.value.map((id) => question.options?.find((option) => option.id === id)?.label ?? id).join(', ')
		: question.options?.find((option) => option.id === answer.value)?.label ?? String(answer.value);
	if (!value.trim()) return pipedPromptFallback;
	const subLabel = answer.subValue
		? question.options?.flatMap((option) => option.subOptions ?? []).find((option) => option.id === answer.subValue)?.label
		: undefined;
	return [value, subLabel, answer.detail].filter(Boolean).join(' · ');
}

export function normalizeMultiSelection(question: SurveyQuestion, selectedIds: string[]): string[] {
	const options = question.options ?? [];
	const unique = [...new Set(selectedIds)].filter((id) => options.some((option) => option.id === id));
	const selectedExclusive = unique.find((id) => options.find((option) => option.id === id)?.exclusive);
	if (selectedExclusive) return [selectedExclusive];
	const nonExclusive = unique.filter((id) => !options.find((option) => option.id === id)?.exclusive);
	return nonExclusive.slice(0, question.max ?? nonExclusive.length);
}

export function validatePage(questions: SurveyQuestion[], answers: AnswerMap): string[] {
	const unresolved: string[] = [];
	for (const question of getVisibleQuestions(questions, answers)) {
		if (question.type === 'directions') continue;
		const answer = answers[question.id];
		if (answer?.status === 'skipped') continue;
		if (!answer) {
			if (question.required) unresolved.push(question.id);
			continue;
		}
		if (answer.status !== 'answered' || !hasValidValue(question, answer)) unresolved.push(question.id);
	}
	return unresolved;
}

export function isPageComplete(questions: SurveyQuestion[], answers: AnswerMap): boolean {
	return validatePage(questions, answers).length === 0;
}

function hasValidValue(question: SurveyQuestion, answer: Answer): boolean {
	if (question.type === 'directions') return true;
	if (answer.detail && answer.detail.length > detailMaxLength) return false;
	if (question.type === 'currency') return isCurrencyCode(answer.value) && isCurrencyAmount(answer.amount);
	if (question.type === 'multi') {
		if (!Array.isArray(answer.value)) return false;
		if (answer.value.length === 0) return !question.required;
		return normalizeMultiSelection(question, answer.value).length === answer.value.length;
	}
	if (question.type === 'scale') {
		const value = Number(answer.value);
		return Number.isFinite(value) && value >= (question.min ?? 1) && value <= (question.max ?? 5);
	}
	if (question.type === 'numeric') {
		const value = Number(answer.value);
		return String(answer.value ?? '').trim() !== '' && Number.isFinite(value) && value >= (question.min ?? -Infinity) && value <= (question.max ?? Infinity);
	}
	if (question.type === 'shortText' && question.numericOnly) {
		if (!/^\d+$/.test(String(answer.value ?? ''))) return false;
	}
	if (question.type === 'familiarity') {
		const parent = question.options?.find((option) => option.id === answer.value);
		return Boolean(parent) && (!answer.subValue || Boolean(parent?.subOptions?.some((option) => option.id === answer.subValue)));
	}
	const value = String(answer.value ?? '').trim();
	if (!value) return false;
	if (question.type === 'dropdown' && !question.options?.some((option) => option.id === value)) return false;
	if (question.maxLength && value.length > question.maxLength) return false;
	return true;
}

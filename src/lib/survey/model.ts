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

export interface SurveyQuestion {
	id: string;
	category: string;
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
	showWhen?: { questionId: string; optionId: string };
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

export function getVisibleQuestions(questions: SurveyQuestion[], answers: AnswerMap): SurveyQuestion[] {
	return questions.filter((question) => {
		if (!question.showWhen) return true;
		const controllingAnswer = answers[question.showWhen.questionId];
		if (!controllingAnswer || controllingAnswer.status !== 'answered') return false;
		const selected = Array.isArray(controllingAnswer.value)
			? controllingAnswer.value
			: [controllingAnswer.value];
		return selected.includes(question.showWhen.optionId);
	});
}

export function applyAnswer(
	questions: SurveyQuestion[],
	answers: AnswerMap,
	questionId: string,
	answer: Answer
): AnswerMap {
	const question = questions.find((item) => item.id === questionId);
	if (!question) return answers;

	const next = { ...answers, [questionId]: normalizeAnswer(question, answer) };
	let changed = true;
	while (changed) {
		changed = false;
		const visible = new Set(getVisibleQuestions(questions, next).map((item) => item.id));
		for (const id of Object.keys(next)) {
			if (!visible.has(id)) {
				delete next[id];
				changed = true;
			}
		}
	}
	return next;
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
		if (!Array.isArray(answer.value) || answer.value.length === 0) return false;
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

import { currencyAnswerLabel, isCurrencyAmount, isCurrencyCode, normalizeCurrencyAmount } from './currencies';
import { localizedText, type SupportedLocale } from '../locales/text';

export type QuestionType = 'directions' | 'scale' | 'multi' | 'single' | 'essay' | 'shortText' | 'numeric' | 'familiarity' | 'dropdown' | 'currency';

export const familiarityChoices: readonly { id: string; subOptionIds: readonly string[] }[] = [
	{ id: 'never-heard', subOptionIds: ['not-interested', 'interested'] },
	{ id: 'heard', subOptionIds: ['not-interested', 'interested'] },
	{ id: 'used', subOptionIds: ['positive', 'negative'] }
];

const familiarityLabels: Record<string, string> = {
	'never-heard': 'Never heard of it',
	heard: 'Heard of it',
	used: 'Used it',
	'not-interested': 'Not interested',
	interested: 'Interested',
	positive: 'Positive experience',
	negative: 'Negative experience'
};

export interface SurveyOption {
	id: string;
	label: string;
	answerId?: string;
	exclusive?: boolean;
	anchor?: boolean;
	hasDetail?: boolean;
	subOptions?: SurveyOption[];
}

export type FamiliarityLabels = {
	neverHeard: string;
	heard: string;
	used: string;
	notInterested: string;
	interested: string;
	positive: string;
	negative: string;
};

export function getFamiliarityOptions(labels: FamiliarityLabels): SurveyOption[] {
	return [
		{
			id: familiarityChoices[0].id,
			label: labels.neverHeard,
			subOptions: [
				{ id: familiarityChoices[0].subOptionIds[0], label: labels.notInterested },
				{ id: familiarityChoices[0].subOptionIds[1], label: labels.interested }
			]
		},
		{
			id: familiarityChoices[1].id,
			label: labels.heard,
			subOptions: [
				{ id: familiarityChoices[1].subOptionIds[0], label: labels.notInterested },
				{ id: familiarityChoices[1].subOptionIds[1], label: labels.interested }
			]
		},
		{
			id: familiarityChoices[2].id,
			label: labels.used,
			subOptions: [
				{ id: familiarityChoices[2].subOptionIds[0], label: labels.positive },
				{ id: familiarityChoices[2].subOptionIds[1], label: labels.negative }
			]
		}
	];
}

export function normalizeSurveyOptions(value: unknown, locale: SupportedLocale = 'en'): SurveyOption[] {
	if (!Array.isArray(value)) return [];
	return value.map((option, index) => {
		const raw = option && typeof option === 'object' ? option as Record<string, unknown> : {};
		const localizedLabel = localizedText(raw.label, locale) ?? raw.label;
		return {
			...raw,
			id: typeof raw.id === 'string' && raw.id ? raw.id : `option-${index + 1}`,
			label: String(localizedLabel ?? ''),
			...(Array.isArray(raw.subOptions) ? { subOptions: normalizeSurveyOptions(raw.subOptions, locale) } : {})
		} as SurveyOption;
	});
}

export type ShowWhenOperator = 'selected' | 'not-selected' | 'count-at-least' | 'count-at-most' | 'count-equals';
export type ShowWhenMode = 'all' | 'any';
export type LegacyShowWhen = { questionId: string; optionId: string };
export type ShowWhenCondition = {
	questionId: string;
	operator: ShowWhenOperator;
	optionId?: string;
	count?: number;
};
export type ShowWhenBlock = {
	mode: ShowWhenMode;
	conditions: ShowWhenCondition[];
};
export type FlatShowWhenRule = { mode: ShowWhenMode; conditions: ShowWhenCondition[] };
export type GroupedShowWhenRule = { mode: ShowWhenMode; blocks: ShowWhenBlock[] };
export type ShowWhenRule = FlatShowWhenRule;
export type ShowWhen = LegacyShowWhen | FlatShowWhenRule | GroupedShowWhenRule;

export interface SurveyQuestion {
	id: string;
	category: string;
	categoryId?: string;
	categorySkipButtonText?: string;
	retiredFromCategoryId?: string;
	retiredFromCategory?: string;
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
	skippable?: boolean;
	showWhen?: ShowWhen;
	skipWhen?: ShowWhen;
}

export interface Answer {
	status: 'answered' | 'skipped';
	promptText?: string;
	value?: string | string[];
	valueText?: string | string[];
	subValue?: string;
	subValueText?: string;
	detail?: string;
	// Currency questions store the ISO 4217 code in value and the amount here.
	amount?: string;
}

export type AnswerMap = Record<string, Answer>;
export type NumericValidationError = 'invalid' | 'below-minimum' | 'above-maximum';

export function getNumericValidationError(question: SurveyQuestion, answer: Answer | undefined): NumericValidationError | undefined {
	if (question.type !== 'numeric' || !answer || answer.status !== 'answered') return undefined;

	const rawValue = String(answer.value ?? '').trim();
	if (!rawValue) return 'invalid';

	const value = Number(rawValue);
	if (!Number.isFinite(value)) return 'invalid';
	if (question.min !== undefined && value < question.min) return 'below-minimum';
	if (question.max !== undefined && value > question.max) return 'above-maximum';
	return undefined;
}

export function normalizeShowWhen(showWhen: ShowWhen | undefined): GroupedShowWhenRule | undefined {
	if (!showWhen) return undefined;
	const raw = showWhen as unknown as Record<string, unknown>;
	const outerMode = normalizeShowWhenMode(raw.mode) ?? 'all';

	if (Array.isArray(raw.blocks)) {
		return {
			mode: outerMode,
			blocks: raw.blocks.map((block) => {
				const blockRecord = block && typeof block === 'object' ? block as Record<string, unknown> : {};
				const blockMode = normalizeShowWhenMode(blockRecord.mode);
				return {
					mode: blockMode ?? 'all',
					conditions: blockMode ? normalizeShowWhenConditions(blockRecord.conditions) : []
				};
			})
		};
	}

	if (Array.isArray(raw.conditions)) {
		return {
			mode: outerMode,
			blocks: [{
				mode: outerMode,
				conditions: normalizeShowWhenConditions(raw.conditions)
			}]
		};
	}

	return {
		mode: 'all',
		blocks: [{
			mode: 'all',
			conditions: [{
				questionId: typeof raw.questionId === 'string' ? raw.questionId : '',
				optionId: typeof raw.optionId === 'string' ? raw.optionId : undefined,
				operator: 'selected'
			}]
		}]
	};
}

function normalizeShowWhenMode(mode: unknown): ShowWhenMode | undefined {
	if (mode === 'any') return 'any';
	if (mode === 'all') return 'all';
	return undefined;
}

function normalizeShowWhenConditions(conditions: unknown): ShowWhenCondition[] {
	if (!Array.isArray(conditions)) return [];
	return conditions.map((condition) => {
		const raw = condition && typeof condition === 'object' ? condition as Record<string, unknown> : {};
		return {
			questionId: typeof raw.questionId === 'string' ? raw.questionId : '',
			operator: normalizeShowWhenOperator(raw.operator),
			...(typeof raw.optionId === 'string' ? { optionId: raw.optionId } : {}),
			...(typeof raw.count === 'number' ? { count: raw.count } : {})
		};
	});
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
	if (!rule || rule.blocks.length === 0) return false;
	const blockMatches = rule.blocks.map((block) => {
		if (block.conditions.length === 0) return false;
		const matches = block.conditions.map((condition) => matchesShowWhenCondition(
			condition,
			questionIndex,
			indexById,
			visibleIds,
			answers
		));
		return combineShowWhenMatches(matches, block.mode);
	});
	return combineShowWhenMatches(blockMatches, rule.mode);
}

function matchesShowWhenCondition(
	condition: ShowWhenCondition,
	questionIndex: number,
	indexById: Map<string, number>,
	visibleIds: Set<string>,
	answers: AnswerMap
): boolean {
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
			return condition.count !== undefined && selected.length >= condition.count;
		case 'count-at-most':
			return condition.count !== undefined && selected.length <= condition.count;
		case 'count-equals':
			return condition.count !== undefined && selected.length === condition.count;
		default:
			return condition.optionId !== undefined && selected.includes(condition.optionId);
	}
}

function combineShowWhenMatches(matches: boolean[], mode: ShowWhenMode): boolean {
	if (matches.length === 0) return false;
	return mode === 'any' ? matches.some(Boolean) : matches.every(Boolean);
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
		const parent = familiarityChoices.find((option) => option.id === answer.value);
		const validSubAnswer = parent?.subOptionIds.includes(answer.subValue);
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
	if (question.type === 'familiarity' && typeof answer.value === 'string') {
		const value = answer.valueText ?? familiarityLabels[answer.value] ?? answer.value;
		const subValue = answer.subValueText ?? (answer.subValue ? familiarityLabels[answer.subValue] ?? answer.subValue : undefined);
		return [value, subValue].filter(Boolean).join(' · ');
	}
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
	if (answer.valueText !== undefined) {
		const value = Array.isArray(answer.valueText) ? answer.valueText.join(', ') : answer.valueText;
		return [value, answer.subValueText, answer.detail].filter(Boolean).join(' · ') || pipedPromptFallback;
	}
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
		return getNumericValidationError(question, answer) === undefined;
	}
	if (question.type === 'shortText' && question.numericOnly) {
		if (!/^\d+$/.test(String(answer.value ?? ''))) return false;
	}
	if (question.type === 'familiarity') {
		const parent = familiarityChoices.find((option) => option.id === answer.value);
		return parent !== undefined && (!answer.subValue || parent.subOptionIds.includes(answer.subValue));
	}
	const value = String(answer.value ?? '').trim();
	if (!value) return false;
	if (question.type === 'dropdown' && !question.options?.some((option) => option.id === value)) return false;
	if (question.maxLength && value.length > question.maxLength) return false;
	return true;
}

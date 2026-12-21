import { getFamiliarityOptions, getVisibleQuestions, normalizeSurveyOptions, validatePage, type Answer, type AnswerMap, type QuestionType, type SurveyQuestion } from '../survey/model';
import { surveyUi } from '../locales/en';

type Document = Record<string, unknown>;

export const invalidSubmissionMessage = 'Invalid submission';

const familiarityOptions = getFamiliarityOptions({
	neverHeard: surveyUi.familiarityNeverHeard,
	heard: surveyUi.familiarityHeard,
	used: surveyUi.familiarityUsed,
	notInterested: surveyUi.familiarityNotInterested,
	interested: surveyUi.familiarityInterested,
	positive: surveyUi.familiarityPositive,
	negative: surveyUi.familiarityNegative
});

function isDocument(value: unknown): value is Document {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSerialized(value: unknown): unknown {
	if (typeof value !== 'string') return value;
	const trimmed = value.trim();
	if (!trimmed) return value;
	try {
		return JSON.parse(trimmed) as unknown;
	} catch {
		return value;
	}
}

function unwrapLocalized(value: unknown): unknown {
	const parsed = parseSerialized(value);
	if (!isDocument(parsed)) return parsed;
	if ('EN' in parsed) return unwrapLocalized(parsed.EN);
	if ('en' in parsed) return unwrapLocalized(parsed.en);
	return parsed;
}

function stringValue(value: unknown): string | undefined {
	const unwrapped = unwrapLocalized(value);
	if (typeof unwrapped === 'string') return unwrapped;
	if (typeof unwrapped === 'number') return String(unwrapped);
	return undefined;
}

function arrayValue(value: unknown): unknown[] {
	const unwrapped = unwrapLocalized(value);
	return Array.isArray(unwrapped) ? unwrapped : [];
}

type MaxConfiguration = { valid: true; value?: number } | { valid: false };

function maxConfiguration(value: unknown): MaxConfiguration {
	const unwrapped = unwrapLocalized(value);
	if (unwrapped === undefined) return { valid: true };

	const number = typeof unwrapped === 'number'
		? unwrapped
		: typeof unwrapped === 'string' && unwrapped.trim() ? Number(unwrapped) : Number.NaN;
	return Number.isInteger(number) && number > 0 ? { valid: true, value: number } : { valid: false };
}

function isExclusive(value: unknown): boolean {
	const unwrapped = unwrapLocalized(value);
	return unwrapped === true || unwrapped === 'true';
}

function optionSets(question: Document): { configured: Set<string>; exclusive: Set<string> } {
	const configured = new Set<string>();
	const exclusive = new Set<string>();
	for (const optionValue of arrayValue(question.options)) {
		const option = unwrapLocalized(optionValue);
		if (!isDocument(option)) continue;
		const id = stringValue(option.id);
		if (id === undefined) continue;
		configured.add(id);
		if (isExclusive(option.exclusive)) exclusive.add(id);
	}
	return { configured, exclusive };
}

function validateSelectedIds(selected: string[], question: Document, max: number | undefined): boolean {
	const { configured, exclusive } = optionSets(question);
	if (selected.some((id) => !configured.has(id))) return false;
	if (new Set(selected).size !== selected.length) return false;
	if (selected.length > 1 && selected.some((id) => exclusive.has(id))) return false;

	return max === undefined || selected.length <= max;
}

const questionTypes: readonly QuestionType[] = [
	'directions', 'scale', 'multi', 'single', 'essay', 'shortText', 'numeric', 'familiarity', 'dropdown', 'currency'
];

function optionalNumber(value: unknown): number | undefined {
	const unwrapped = unwrapLocalized(value);
	if (unwrapped === undefined || unwrapped === null || unwrapped === '') return undefined;
	const result = typeof unwrapped === 'number' ? unwrapped : typeof unwrapped === 'string' ? Number(unwrapped) : NaN;
	return Number.isFinite(result) ? result : undefined;
}

function publishedQuestion(document: Document): SurveyQuestion | undefined {
	const id = stringValue(document.id);
	const type = stringValue(document.type);
	if (!id || !type || !questionTypes.includes(type as QuestionType)) return undefined;
	if (type === 'multi' && !maxConfiguration(document.max).valid) return undefined;
	for (const field of ['min', 'max', 'maxLength'] as const) {
		if (document[field] !== undefined && document[field] !== null && optionalNumber(document[field]) === undefined) return undefined;
	}
	return {
		id,
		category: stringValue(document.category) ?? '',
		type: type as QuestionType,
		prompt: stringValue(document.prompt) ?? '',
		required: isExclusive(document.required),
		options: normalizeSurveyOptions(arrayValue(document.options).map(unwrapLocalized)),
		min: optionalNumber(document.min),
		max: optionalNumber(document.max),
		maxLength: optionalNumber(document.maxLength),
		numericOnly: isExclusive(document.numericOnly),
		showWhen: unwrapLocalized(document.showWhen) as SurveyQuestion['showWhen'],
		skipWhen: unwrapLocalized(document.skipWhen) as SurveyQuestion['skipWhen']
	};
}

function readAnswer(value: unknown, question: SurveyQuestion, document: Document): Answer | undefined {
	if (!isDocument(value) || (value.status !== 'answered' && value.status !== 'skipped')) return undefined;
	if (value.status === 'skipped') {
		return Object.keys(value).every((key) => key === 'status') ? { status: 'skipped' } : undefined;
	}

	const allowed = new Set(['status', 'value']);
	if (question.type === 'single' || question.type === 'multi') allowed.add('detail');
	if (question.type === 'familiarity') allowed.add('subValue');
	if (question.type === 'currency') allowed.add('amount');
	if (Object.keys(value).some((key) => !allowed.has(key))) return undefined;
	if (question.type === 'multi') {
		if (!Array.isArray(value.value) || !value.value.every((id): id is string => typeof id === 'string')) return undefined;
		if (!validateSelectedIds(value.value, document, question.max)) return undefined;
	} else if (typeof value.value !== 'string') {
		return undefined;
	}

	if ((question.type === 'single' || question.type === 'dropdown') &&
		(typeof value.value !== 'string' || !validateSelectedIds([value.value], document, undefined))) return undefined;
	if (question.type === 'scale') {
		if (typeof value.value !== 'string' || !value.value.trim()) return undefined;
		const selected = Number(value.value);
		const min = question.min ?? 1;
		if (!Number.isFinite(selected) || selected !== min + Math.round(selected - min)) return undefined;
	}
	if ((question.type === 'shortText' || question.type === 'essay') &&
		typeof value.value === 'string' && question.maxLength !== undefined && value.value.length > question.maxLength) return undefined;
	if (value.detail !== undefined) {
		if (typeof value.detail !== 'string') return undefined;
		const selected = Array.isArray(value.value) ? value.value : [value.value];
		if (!question.options?.some((option) => option.hasDetail === true && selected.includes(option.id))) return undefined;
	}
	if (value.subValue !== undefined && typeof value.subValue !== 'string') return undefined;
	if (value.amount !== undefined && typeof value.amount !== 'string') return undefined;

	return {
		status: 'answered',
		value: value.value,
		...(typeof value.detail === 'string' ? { detail: value.detail } : {}),
		...(typeof value.subValue === 'string' ? { subValue: value.subValue } : {}),
		...(typeof value.amount === 'string' ? { amount: value.amount } : {})
	};
}

export function validatePublishedResponses(
	publishedQuestions: readonly Document[],
	responses: Record<string, unknown>
): boolean {
	const questions: SurveyQuestion[] = [];
	const documents = new Map<string, Document>();
	const byId = new Map<string, SurveyQuestion>();
	for (const document of publishedQuestions) {
		if (stringValue(document.status) === 'retired') continue;
		const question = publishedQuestion(document);
		if (!question || documents.has(question.id)) return false;
		questions.push(question);
		documents.set(question.id, document);
		byId.set(question.id, question);
	}

	const answers: AnswerMap = Object.create(null);
	for (const [id, value] of Object.entries(responses)) {
		const question = byId.get(id);
		const document = documents.get(id);
		if (!question || !document || question.type === 'directions') return false;
		const answer = readAnswer(value, question, document);
		if (!answer) return false;
		answers[id] = answer;
	}
	const visible = new Set(getVisibleQuestions(questions, answers).map((question) => question.id));
	if (Object.keys(answers).some((id) => !visible.has(id))) return false;
	return validatePage(questions, answers).length === 0;
}

export function addPlaintextAnswerValues(
	publishedQuestions: readonly Document[],
	responses: Record<string, unknown>
): Record<string, unknown> {
	const enriched = Object.fromEntries(Object.entries(responses).map(([id, value]) => {
		if (!isDocument(value)) return [id, value];
		const { promptText: _promptText, valueText: _valueText, subValueText: _subValueText, ...answer } = value;
		return [id, answer];
	}));

	for (const question of publishedQuestions) {
		const questionId = stringValue(question.id);
		if (!questionId) continue;
		const rawAnswer = enriched[questionId];
		if (!isDocument(rawAnswer)) continue;
		const promptText = stringValue(question.prompt);
		const answer = promptText === undefined ? rawAnswer : { ...rawAnswer, promptText };
		enriched[questionId] = answer;
		if (answer.status !== 'answered') continue;

		if (stringValue(question.type) === 'familiarity') {
			const option = familiarityOptions.find((item) => item.id === answer.value);
			if (!option) continue;
			const subOption = option.subOptions?.find((item) => item.id === answer.subValue);
			enriched[questionId] = {
				...answer,
				valueText: option.label,
				...(subOption ? { subValueText: subOption.label } : {})
			};
			continue;
		}

		const type = stringValue(question.type);
		if (type !== 'single' && type !== 'multi' && type !== 'dropdown') continue;
		const optionLabels = new Map(normalizeSurveyOptions(arrayValue(question.options)).map((option) => [option.id, option.label]));
		if (type === 'multi' && Array.isArray(answer.value) && answer.value.every((id) => typeof id === 'string')) {
			const labels = answer.value.map((id) => optionLabels.get(id));
			if (labels.every((label): label is string => label !== undefined)) {
				enriched[questionId] = { ...answer, valueText: labels };
			}
		} else if (typeof answer.value === 'string') {
			const label = optionLabels.get(answer.value);
			if (label !== undefined) enriched[questionId] = { ...answer, valueText: label };
		}
	}
	return enriched;
}

export function addPlaintextAnswerValues(
	publishedQuestions: readonly Document[],
	responses: Record<string, unknown>
): Record<string, unknown> {
	const enriched = Object.fromEntries(Object.entries(responses).map(([id, value]) => {
		if (!isDocument(value)) return [id, value];
		const { promptText: _promptText, valueText: _valueText, subValueText: _subValueText, ...answer } = value;
		return [id, answer];
	}));

	for (const question of publishedQuestions) {
		const questionId = stringValue(question.id);
		if (!questionId) continue;
		const rawAnswer = enriched[questionId];
		if (!isDocument(rawAnswer)) continue;
		const promptText = stringValue(question.prompt);
		const answer = promptText === undefined ? rawAnswer : { ...rawAnswer, promptText };
		enriched[questionId] = answer;
		if (answer.status !== 'answered') continue;

		if (stringValue(question.type) === 'familiarity') {
			const option = familiarityOptions.find((item) => item.id === answer.value);
			if (!option) continue;
			const subOption = option.subOptions?.find((item) => item.id === answer.subValue);
			enriched[questionId] = {
				...answer,
				valueText: option.label,
				...(subOption ? { subValueText: subOption.label } : {})
			};
			continue;
		}

		const type = stringValue(question.type);
		if (type !== 'single' && type !== 'multi' && type !== 'dropdown') continue;
		const optionLabels = new Map(normalizeSurveyOptions(arrayValue(question.options)).map((option) => [option.id, option.label]));
		if (type === 'multi' && Array.isArray(answer.value) && answer.value.every((id) => typeof id === 'string')) {
			const labels = answer.value.map((id) => optionLabels.get(id));
			if (labels.every((label): label is string => label !== undefined)) {
				enriched[questionId] = { ...answer, valueText: labels };
			}
		} else if (typeof answer.value === 'string') {
			const label = optionLabels.get(answer.value);
			if (label !== undefined) enriched[questionId] = { ...answer, valueText: label };
		}
	}
	return enriched;
}

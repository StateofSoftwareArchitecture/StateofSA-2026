import { getFamiliarityOptions, normalizeSurveyOptions } from '../survey/model';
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

function validateMultiAnswer(question: Document, answer: unknown, max: number | undefined): boolean {
	if (!isDocument(answer)) return false;
	if (answer.status !== 'answered' && answer.status !== 'skipped') return false;
	if (answer.status === 'skipped') return true;

	const selected = answer.value;
	if (!Array.isArray(selected) || !selected.every((value): value is string => typeof value === 'string')) return false;
	return validateSelectedIds(selected, question, max);
}

export function validatePublishedMultiResponses(
	publishedQuestions: readonly Document[],
	responses: Record<string, unknown>
): boolean {
	for (const question of publishedQuestions) {
		if (stringValue(question.type) !== 'multi') continue;
		const questionId = stringValue(question.id);
		if (questionId === undefined) continue;
		const max = maxConfiguration(question.max);
		if (!max.valid) return false;
		const answer = responses[questionId];
		if (answer === undefined) continue;
		if (!validateMultiAnswer(question, answer, max.value)) return false;
	}
	return true;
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

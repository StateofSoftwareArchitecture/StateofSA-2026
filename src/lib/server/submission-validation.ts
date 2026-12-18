type Document = Record<string, unknown>;

export const invalidSubmissionMessage = 'Invalid submission';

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

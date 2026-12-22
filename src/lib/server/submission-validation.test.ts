import { describe, expect, it } from 'vitest';
import { addPlaintextAnswerValues, validatePublishedResponses } from './submission-validation';

const options = [
	{ id: 'first', label: 'First' },
	{ id: 'second', label: 'Second' },
	{ id: 'none', label: 'None of these', exclusive: true }
];

function question(overrides: Record<string, unknown> = {}) {
	return { id: 'q1', type: 'multi', options, max: 2, ...overrides };
}

function responses(value: unknown) {
	return { q1: { status: 'answered', value } };
}

describe('published multi submission validation', () => {
	it('rejects selections over the configured limit', () => {
		expect(validatePublishedResponses([question()], responses(['first', 'second', 'third']))).toBe(false);
	});

	it.each([
		['fractional', 2.5],
		['zero', 0],
		['negative', -1],
		['NaN', Number.NaN]
	])('rejects a %s configured max as invalid', (_label, max) => {
		expect(validatePublishedResponses([question({ max })], responses(['first', 'second']))).toBe(false);
	});

	it('rejects an answer status other than answered or skipped', () => {
		expect(validatePublishedResponses([question()], { q1: { status: 'pending', value: ['first'] } })).toBe(false);
	});

	it('allows an omitted max to remain unlimited', () => {
		expect(validatePublishedResponses([question({ max: undefined })], responses(['first', 'second']))).toBe(true);
	});

	it('rejects a non-array multi answer', () => {
		expect(validatePublishedResponses([question()], responses('first'))).toBe(false);
	});

	it('rejects an option that is not configured', () => {
		expect(validatePublishedResponses([question()], responses(['first', 'unknown']))).toBe(false);
	});

	it('rejects duplicate option IDs', () => {
		expect(validatePublishedResponses([question()], responses(['first', 'first']))).toBe(false);
	});

	it('rejects exclusive options combined with another option', () => {
		expect(validatePublishedResponses([question()], responses(['none', 'first']))).toBe(false);
	});

	it('accepts a selection at the configured limit', () => {
		expect(validatePublishedResponses([question()], responses(['first', 'second']))).toBe(true);
	});

	it('allows skipped multi answers', () => {
		expect(validatePublishedResponses([question()], { q1: { status: 'skipped' } })).toBe(true);
	});

	it('rejects an array response for a non-multi question', () => {
		expect(validatePublishedResponses([{ id: 'q1', type: 'shortText' }], responses(['first', 'unknown', 'first']))).toBe(false);
	});

	it('reads serialized published multi fields', () => {
		expect(validatePublishedResponses([
			question({ options: JSON.stringify(options), max: JSON.stringify(2) })
		], responses(['first', 'second']))).toBe(true);
	});
});

describe('published submission validation', () => {
	const questions = [
		{ id: 'role', type: 'single', required: true, options },
		{ id: 'multi', type: 'multi', required: true, options, max: 2 },
		{ id: 'dropdown', type: 'dropdown', options },
		{ id: 'familiarity', type: 'familiarity' },
		{ id: 'scale', type: 'scale', min: 1, max: 5 },
		{ id: 'numeric', type: 'numeric', min: 1, max: 10 },
		{ id: 'shortText', type: 'shortText', maxLength: 4, numericOnly: true },
		{ id: 'essay', type: 'essay', maxLength: 10 },
		{ id: 'currency', type: 'currency' },
		{ id: 'branch', type: 'shortText', required: true, showWhen: { questionId: 'role', optionId: 'second' } }
	];
	const valid = {
		role: { status: 'answered', value: 'first' },
		multi: { status: 'answered', value: ['first', 'second'] },
		dropdown: { status: 'answered', value: 'second' },
		familiarity: { status: 'answered', value: 'used', subValue: 'positive' },
		scale: { status: 'answered', value: '3' },
		numeric: { status: 'answered', value: '7' },
		shortText: { status: 'answered', value: '1234' },
		essay: { status: 'answered', value: 'hello' },
		currency: { status: 'answered', value: 'USD', amount: '100.50' }
	};

	it('accepts a complete valid submission and permits skipped required questions', () => {
		expect(validatePublishedResponses(questions, valid)).toBe(true);
		expect(validatePublishedResponses(questions, { role: { status: 'skipped' }, multi: { status: 'skipped' } })).toBe(true);
		expect(validatePublishedResponses(questions, { ...valid, role: { status: 'answered', value: 'second' }, branch: { status: 'answered', value: 'yes' } })).toBe(true);
	});

	it.each([
		['unknown question', { extra: { status: 'answered', value: 'x' } }],
		['unknown single option', { role: { status: 'answered', value: 'unknown' } }],
		['unknown dropdown option', { dropdown: { status: 'answered', value: 'unknown' } }],
		['invalid familiarity follow-up', { familiarity: { status: 'answered', value: 'heard', subValue: 'positive' } }],
		['fractional scale', { scale: { status: 'answered', value: '2.5' } }],
		['out-of-range numeric', { numeric: { status: 'answered', value: '11' } }],
		['numeric-only text', { shortText: { status: 'answered', value: 'abc' } }],
		['overlong text', { essay: { status: 'answered', value: 'too long for limit' } }],
		['invalid currency', { currency: { status: 'answered', value: 'FAKE', amount: '10' } }],
		['injected label', { role: { status: 'answered', value: 'first', valueText: 'fake' } }],
		['unexpected detail', { role: { status: 'answered', value: 'first', detail: 'fake' } }],
		['hidden branch', { branch: { status: 'answered', value: 'hidden' } }]
	])('rejects %s', (_label, patch) => {
		expect(validatePublishedResponses(questions, { ...valid, ...patch })).toBe(false);
	});

	it('rejects missing visible required answers but permits missing optional answers', () => {
		expect(validatePublishedResponses(questions, {})).toBe(false);
		expect(validatePublishedResponses(questions, { role: { status: 'answered', value: 'second' }, multi: { status: 'skipped' } })).toBe(false);
		expect(validatePublishedResponses(questions, { role: { status: 'answered', value: 'first' }, multi: { status: 'skipped' } })).toBe(true);
	});

	it('accepts detail only when the selected option requests it', () => {
		const configured = [{ id: 'q', type: 'single', options: [{ id: 'other', label: 'Other', hasDetail: true }] }];
		expect(validatePublishedResponses(configured, { q: { status: 'answered', value: 'other', detail: 'details' } })).toBe(true);
		expect(validatePublishedResponses(configured, { q: { status: 'answered', value: 'other', detail: 'a'.repeat(121) } })).toBe(false);
	});

	it('accepts the configured scale steps when the minimum is fractional', () => {
		const configured = [{ id: 'scale', type: 'scale', min: 1.2, max: 3.2 }];
		expect(validatePublishedResponses(configured, { scale: { status: 'answered', value: '2.2' } })).toBe(true);
		expect(validatePublishedResponses(configured, { scale: { status: 'answered', value: '2.5' } })).toBe(false);
	});
});

describe('submission answer labels', () => {
	it('stores authoritative plaintext labels alongside option IDs and familiarity values', () => {
		const publishedQuestions = [
			{ id: 'single', type: 'single', prompt: 'What is your role?', options: [{ id: 'architect', label: { EN: 'Architect' } }] },
			{ id: 'multi', type: 'multi', prompt: { EN: 'Which apply?' }, options: JSON.stringify(options) },
			{ id: 'familiarity', type: 'familiarity', prompt: 'How familiar are you?' },
			{ id: 'text', type: 'shortText', prompt: 'What else should we know?' }
		];
		const responses = {
			single: { status: 'answered', value: 'architect', promptText: 'client-provided prompt', valueText: 'client-provided label' },
			multi: { status: 'answered', value: ['first', 'second'] },
			familiarity: { status: 'answered', value: 'used', subValue: 'positive' },
			text: { status: 'answered', value: 'More details' }
		};

		expect(addPlaintextAnswerValues(publishedQuestions, responses)).toEqual({
			single: { status: 'answered', value: 'architect', promptText: 'What is your role?', valueText: 'Architect' },
			multi: { status: 'answered', value: ['first', 'second'], promptText: 'Which apply?', valueText: ['First', 'Second'] },
			familiarity: {
				status: 'answered',
				value: 'used',
				promptText: 'How familiar are you?',
				valueText: 'Used it',
				subValue: 'positive',
				subValueText: 'Positive experience'
			},
			text: { status: 'answered', value: 'More details', promptText: 'What else should we know?' }
		});
		expect(responses.single.promptText).toBe('client-provided prompt');
		expect(responses.single.valueText).toBe('client-provided label');
	});

	it('does not add plaintext values for skipped or non-option answers', () => {
		const publishedQuestions = [
			{ id: 'multi', type: 'multi', prompt: 'Choose any that apply', options },
			{ id: 'text', type: 'shortText', prompt: 'Tell us more' }
		];
		const responses = {
			multi: { status: 'skipped', promptText: 'untrusted', valueText: 'untrusted' },
			text: { status: 'answered', value: 'Free text' }
		};

		expect(addPlaintextAnswerValues(publishedQuestions, responses)).toEqual({
			multi: { status: 'skipped', promptText: 'Choose any that apply' },
			text: { status: 'answered', value: 'Free text', promptText: 'Tell us more' }
		});
	});
});

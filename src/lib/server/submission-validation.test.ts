import { describe, expect, it } from 'vitest';
import { validatePublishedMultiResponses } from './submission-validation';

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
		expect(validatePublishedMultiResponses([question()], responses(['first', 'second', 'third']))).toBe(false);
	});

	it.each([
		['fractional', 2.5],
		['zero', 0],
		['negative', -1],
		['NaN', Number.NaN]
	])('rejects a %s configured max as invalid', (_label, max) => {
		expect(validatePublishedMultiResponses([question({ max })], responses(['first', 'second']))).toBe(false);
	});

	it('rejects an answer status other than answered or skipped', () => {
		expect(validatePublishedMultiResponses([question()], { q1: { status: 'pending', value: ['first'] } })).toBe(false);
	});

	it('allows an omitted max to remain unlimited', () => {
		expect(validatePublishedMultiResponses([question({ max: undefined })], responses(['first', 'second']))).toBe(true);
	});

	it('rejects a non-array multi answer', () => {
		expect(validatePublishedMultiResponses([question()], responses('first'))).toBe(false);
	});

	it('rejects an option that is not configured', () => {
		expect(validatePublishedMultiResponses([question()], responses(['first', 'unknown']))).toBe(false);
	});

	it('rejects duplicate option IDs', () => {
		expect(validatePublishedMultiResponses([question()], responses(['first', 'first']))).toBe(false);
	});

	it('rejects exclusive options combined with another option', () => {
		expect(validatePublishedMultiResponses([question()], responses(['none', 'first']))).toBe(false);
	});

	it('accepts a selection at the configured limit', () => {
		expect(validatePublishedMultiResponses([question()], responses(['first', 'second']))).toBe(true);
	});

	it('allows skipped multi answers', () => {
		expect(validatePublishedMultiResponses([question()], { q1: { status: 'skipped' } })).toBe(true);
	});

	it('allows responses when no published multi question exists', () => {
		expect(validatePublishedMultiResponses([{ id: 'q1', type: 'shortText' }], responses(['first', 'unknown', 'first']))).toBe(true);
	});

	it('reads serialized published multi fields', () => {
		expect(validatePublishedMultiResponses([
			question({ options: JSON.stringify(options), max: JSON.stringify(2) })
		], responses(['first', 'second']))).toBe(true);
	});
});

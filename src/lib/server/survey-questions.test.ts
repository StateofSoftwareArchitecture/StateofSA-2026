import { describe, expect, it } from 'vitest';
import { toParticipantQuestion } from './survey-questions';

type Category = { name: string; skippable: boolean; hidden: boolean; retired: boolean };

const question = { id: 'q1', categoryId: 'category-1', category: 'Registered category', type: 'shortText', prompt: 'Question', skippable: true };

function categories(category: Category): ReadonlyMap<string, Category> {
	return new Map([
		['category-1', category],
		[category.name.toLowerCase(), category]
	]);
}

describe('toParticipantQuestion category skip metadata', () => {
	it('uses the registered category value when the category is not skippable', () => {
		const result = toParticipantQuestion(question, categories({ name: 'Registered category', skippable: false, hidden: false, retired: false }));

		expect(result?.skippable).toBe(false);
	});

	it('enables category skipping only when the registered category is skippable', () => {
		const result = toParticipantQuestion(question, categories({ name: 'Registered category', skippable: true, hidden: false, retired: false }));

		expect(result?.skippable).toBe(true);
	});

	it('does not infer category skipping from an unresolved question document', () => {
		const result = toParticipantQuestion(question, new Map());

		expect(result?.skippable).toBe(false);
	});
});

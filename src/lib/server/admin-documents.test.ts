import { describe, expect, it } from 'vitest';
import { toCentralAnswerDocument, toPublishedQuestionDocuments, toQuestionDocument } from './admin-documents';

describe('admin document mapping', () => {
	it('stores prompts as localized objects with an integer position and drops empty fields', () => {
		const document = toQuestionDocument({ id: 'q1', type: 'shortText', prompt: '', description: undefined, min: undefined }, 4);

		expect(document).toMatchObject({ id: 'q1', prompt: { EN: '' }, displayPosition: 4, required: false, status: 'draft' });
		expect(document).not.toHaveProperty('description');
		expect(document).not.toHaveProperty('min');
	});

	it('persists a trimmed category value for question documents', () => {
		const document = toQuestionDocument({
			id: 'q1',
			type: 'shortText',
			category: '  Practice  ',
			prompt: 'Question'
		}, 0);

		expect(document).toMatchObject({ id: 'q1', category: 'Practice' });
	});
	it('uses Uncategorized for missing and blank question categories', () => {
		for (const category of [undefined, '', '   ']) {
			const document = toQuestionDocument({ id: 'q1', type: 'shortText', category, prompt: 'Question' }, 0);

			expect(document).toMatchObject({ id: 'q1', category: 'Uncategorized' });
		}
	});

	it('preserves a canonical category ID alongside the legacy category name', () => {
		const document = toQuestionDocument({
			id: 'q1',
			type: 'shortText',
			category: '  Legacy  ',
			categoryId: '  category-1  ',
			prompt: 'Question'
		}, 0);

		expect(document).toMatchObject({ id: 'q1', category: 'Legacy', categoryId: 'category-1' });
	});

	it('stores central answer text as a localized object', () => {
		expect(toCentralAnswerDocument({ id: 'a1', text: 'Yes', active: true, usedBy: ['q1'] })).toEqual({
			id: 'a1', text: { EN: 'Yes' }, active: true, usedByQuestionIds: ['q1']
		});
	});
	it('creates published question documents with the main survey identity', () => {
		expect(toPublishedQuestionDocuments([{ id: 'q1', type: 'shortText', prompt: 'Draft', status: 'draft' }])).toEqual([
			{ id: 'q1', type: 'shortText', prompt: { EN: 'Draft' }, status: 'published', category: 'Uncategorized', surveyId: 'main-survey', required: false, skippable: false, displayPosition: 0 }
		]);
	});

	it('persists skippable state when saving question documents', () => {
		const document = toQuestionDocument({ id: 'q1', type: 'shortText', prompt: 'Question', skippable: true }, 0);

		expect(document).toMatchObject({ id: 'q1', skippable: true });
	});

	it('preserves legacy and expanded display rules when saving questions', () => {
		const legacy = toQuestionDocument({ id: 'legacy', prompt: 'Legacy', showWhen: { questionId: 'root', optionId: 'yes' } }, 0);
		const expandedRule = { mode: 'any', conditions: [{ questionId: 'root', optionId: 'yes', operator: 'selected' }] };
		const skipRule = { mode: 'all', conditions: [{ questionId: 'root', optionId: 'no', operator: 'selected' }] };
		const expanded = toQuestionDocument({ id: 'expanded', prompt: 'Expanded', showWhen: expandedRule, skipWhen: skipRule }, 1);

		expect(legacy.showWhen).toEqual({ questionId: 'root', optionId: 'yes' });
		expect(expanded.showWhen).toEqual(expandedRule);
		expect(expanded.skipWhen).toEqual(skipRule);
	});

	it('preserves grouped display rules when saving question documents', () => {
		const grouped = {
			mode: 'all',
			blocks: [
				{ mode: 'any', conditions: [{ questionId: 'root-a', optionId: 'yes', operator: 'selected' }] },
				{ mode: 'all', conditions: [{ questionId: 'root-b', operator: 'count-at-least', count: 2 }] }
			]
		};
		const document = toQuestionDocument({ id: 'grouped', prompt: 'Grouped', showWhen: grouped }, 0);

		expect(document.showWhen).toEqual(grouped);
	});
});

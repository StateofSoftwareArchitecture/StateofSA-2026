import { describe, expect, it } from 'vitest';
import { toCentralAnswerDocument, toQuestionDocument } from './admin-documents';

describe('admin document mapping', () => {
	it('stores prompts as localized objects with an integer position and drops empty fields', () => {
		const document = toQuestionDocument({ id: 'q1', type: 'shortText', prompt: '', description: undefined, min: undefined }, 4);

		expect(document).toMatchObject({ id: 'q1', prompt: { EN: '' }, displayPosition: 4, required: false, status: 'draft' });
		expect(document).not.toHaveProperty('description');
		expect(document).not.toHaveProperty('min');
	});

	it('stores central answer text as a localized object', () => {
		expect(toCentralAnswerDocument({ id: 'a1', text: 'Yes', active: true, usedBy: ['q1'] })).toEqual({
			id: 'a1', text: { EN: 'Yes' }, active: true, usedByQuestionIds: ['q1']
		});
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
});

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
});

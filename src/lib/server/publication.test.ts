import { describe, expect, it } from 'vitest';
import { selectPublishedQuestionDocuments } from './publication';

describe('published question selection', () => {
	it('keeps participant results on the published snapshot after draft edits', () => {
		const published = { id: 'q1', prompt: { EN: 'Published text' }, status: 'published' };
		const draft = { ...published, prompt: { EN: 'Draft text' }, status: 'draft' };

		expect(selectPublishedQuestionDocuments({ publishedQuestions: [published] }, [draft])).toEqual([published]);
	});

	it('uses the live published questions only for legacy surveys without a snapshot', () => {
		const liveQuestions = [{ id: 'q1', prompt: { EN: 'Published text' }, status: 'published' }];

		expect(selectPublishedQuestionDocuments({}, liveQuestions)).toEqual(liveQuestions);
	});
});

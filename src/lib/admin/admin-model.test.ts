import { describe, expect, it } from 'vitest';
import {
	assignCentralAnswer,
	createDraftQuestion,
	createSampleQuestions,
	moveQuestion,
	normalizeQuestionCategory,
	questionCategoryLabel,
	updateQuestion,
	validateQuestion
} from './admin-model';
import type { SurveyQuestion } from '../survey/model';

const questions: SurveyQuestion[] = [
	{ id: 'ownership', category: 'Practice', type: 'single', prompt: 'Who owns architecture?', required: true, options: [{ id: 'hybrid', label: 'Hybrid' }] },
	{ id: 'follow-up', category: 'Practice', type: 'shortText', prompt: 'What is difficult?', required: true, showWhen: { questionId: 'ownership', optionId: 'hybrid' } },
	{ id: 'confidence', category: 'Practice', type: 'scale', prompt: 'How confident?', min: 1, max: 5, required: true }
];

describe('admin question model', () => {
	it('rejects a move that places a branch question before its root', () => {
		const result = moveQuestion(questions, 'follow-up', -1, false);
		expect(result.error).toBe('branch-order');
		expect(result.questions.map((question) => question.id)).toEqual(['ownership', 'follow-up', 'confidence']);
	});

	it('prevents question changes when the answer lock is active', () => {
		const result = updateQuestion(questions[0], { prompt: 'Changed prompt' }, true);
		expect(result.error).toBe('locked');
		expect(result.question.prompt).toBe('Who owns architecture?');
	});

	it('keeps question IDs immutable while applying draft edits', () => {
		const result = updateQuestion(questions[0], { id: 'replacement-id', prompt: 'Updated prompt' }, false);
		expect(result.question.id).toBe('ownership');
		expect(result.question.prompt).toBe('Updated prompt');
	});

	it('creates a draft with a category and applies category edits', () => {
		const created = createDraftQuestion('item-1234', 3);
		expect(created).toMatchObject({ id: 'item-1234', category: 'New section', page: 3, status: 'draft' });

		const edited = updateQuestion(created, { category: ' Practice ' }, false);
		expect(edited.question.category).toBe(' Practice ');
	});

	it('requires a non-empty question category', () => {
		expect(validateQuestion({ id: 'missing-category', category: ' ', type: 'shortText', prompt: 'Question text' })).toEqual(['category']);
	});

	it('normalizes legacy missing and blank categories for loaded questions', () => {
		expect(normalizeQuestionCategory(undefined)).toBe('Uncategorized');
		expect(normalizeQuestionCategory('')).toBe('Uncategorized');
		expect(normalizeQuestionCategory('   ')).toBe('Uncategorized');
		expect(normalizeQuestionCategory('  Practice  ')).toBe('Practice');
	});

	it('formats category values for the question table', () => {
		expect(questionCategoryLabel(' Practice ')).toBe('Practice');
		expect(questionCategoryLabel('', 'Uncategorized')).toBe('Uncategorized');
	});

	it('validates required prompt and response configuration', () => {
		expect(validateQuestion({ id: 'bad', category: 'Practice', type: 'single', prompt: ' ', required: true, options: [] })).toEqual(['prompt', 'options']);
		expect(validateQuestion({ id: 'scale', category: 'Practice', type: 'scale', prompt: 'Confidence', min: 5, max: 1 })).toEqual(['scale-range']);
		expect(validateQuestion({ id: 'country', category: 'Context', type: 'dropdown', prompt: 'Country', options: [] })).toEqual(['options']);
		expect(validateQuestion({ id: 'industry', category: 'Context', type: 'single', prompt: 'Industry', options: [{ id: 'a', label: 'Other', hasDetail: true }, { id: 'b', label: 'Another', hasDetail: true }] })).toEqual(['multiple-detail-options']);
	});

	it('assigns a central answer without changing the persistent option ID', () => {
		const result = assignCentralAnswer(questions[0], 'hybrid', 'answer-hybrid', 'Hybrid operating model');
		expect(result.options?.[0]).toMatchObject({ id: 'hybrid', answerId: 'answer-hybrid', label: 'Hybrid operating model' });
	});

	it('creates three valid sample questions after the current last page', () => {
		const samples = createSampleQuestions('action-123', 4);

		expect(samples).toHaveLength(3);
		expect(samples.map((question) => question.id)).toEqual([
			'sample-action-123-short-text',
			'sample-action-123-single-choice',
			'sample-action-123-scale'
		]);
		expect(samples.map((question) => question.page)).toEqual([4, 5, 6]);
		expect(samples.map((question) => question.type)).toEqual(['shortText', 'single', 'scale']);
		expect(samples.every((question) => validateQuestion(question).length === 0)).toBe(true);
	});

	it('creates a distinct sample set for each action ID', () => {
		const first = createSampleQuestions('action-1', 2);
		const second = createSampleQuestions('action-2', 2);
		const ids = [...first, ...second].map((question) => question.id);

		expect(new Set(ids).size).toBe(ids.length);
	});
});

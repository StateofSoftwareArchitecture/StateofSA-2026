import { describe, expect, it } from 'vitest';
import { summarizePublication } from './publication-state';
import type { SurveyQuestion } from '../survey/model';

type Question = SurveyQuestion & { status?: string };

function question(id: string, overrides: Partial<Question> = {}): Question {
	return { id, category: 'Context', categoryId: 'context', type: 'shortText', prompt: `${id} prompt`, required: false, status: 'published', ...overrides };
}

function stateOf(live: Question[], published: Question[], id: string, surveyPublished = true) {
	return summarizePublication(live, published, surveyPublished).byQuestion.get(id);
}

describe('summarizePublication', () => {
	it('treats every question as a draft until the survey is published', () => {
		const summary = summarizePublication([question('q1'), question('q2', { status: 'retired' })], [], false);

		expect(summary.byQuestion.get('q1')?.state).toBe('draft');
		expect(summary.byQuestion.get('q2')?.state).toBe('retired');
		expect(summary.pending).toBe(1);
	});

	it('reports a question identical to the live survey as live', () => {
		const summary = summarizePublication([question('q1')], [question('q1')], true);

		expect(summary.byQuestion.get('q1')).toEqual({ state: 'live', changes: [] });
		expect(summary.pending).toBe(0);
	});

	it('ignores differences a participant cannot see', () => {
		const live = question('q1', { status: 'draft', page: 4, description: '', options: [], skippable: undefined, minLabel: undefined });
		const published = question('q1', { status: 'published', page: 0, description: undefined, options: undefined, skippable: false });

		expect(stateOf([live], [published], 'q1')?.state).toBe('live');
	});

	it('names the fields that differ from the live version', () => {
		const live = question('q1', { prompt: 'New wording', required: true, options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] });
		const published = question('q1', { options: [{ id: 'a', label: 'A' }] });

		expect(stateOf([live], [published], 'q1')).toEqual({ state: 'changed', changes: ['prompt', 'required', 'options'] });
	});

	it('detects a rename of the category the question belongs to', () => {
		expect(stateOf([question('q1', { category: 'Renamed' })], [question('q1')], 'q1')?.changes).toEqual(['category']);
	});

	it('detects changed branching rules in either legacy or grouped form', () => {
		const rule = { questionId: 'root', optionId: 'yes' };
		const grouped = { mode: 'all' as const, blocks: [{ mode: 'all' as const, conditions: [{ questionId: 'root', optionId: 'yes', operator: 'selected' as const }] }] };

		expect(stateOf([question('q1', { showWhen: grouped })], [question('q1', { showWhen: rule })], 'q1')?.state).toBe('live');
		expect(stateOf([question('q1', { showWhen: { ...rule, optionId: 'no' } })], [question('q1', { showWhen: rule })], 'q1')?.changes).toEqual(['showWhen']);
	});

	it('separates new, retired-but-still-live, and already-retired questions', () => {
		const live = [question('kept'), question('fresh'), question('going', { status: 'retired' }), question('gone', { status: 'retired' })];
		const published = [question('kept'), question('going')];

		const summary = summarizePublication(live, published, true);

		expect(summary.byQuestion.get('fresh')?.state).toBe('new');
		expect(summary.byQuestion.get('going')?.state).toBe('removing');
		expect(summary.byQuestion.get('gone')?.state).toBe('retired');
		expect(summary.counts).toMatchObject({ live: 1, new: 1, removing: 1, retired: 1, changed: 0 });
		expect(summary.pending).toBe(2);
	});

	it('flags reordered questions but not ones that merely shifted because another was added', () => {
		const published = [question('a'), question('b'), question('c')];

		const reordered = summarizePublication([question('a'), question('c'), question('b')], published, true);
		expect(reordered.byQuestion.get('a')?.state).toBe('live');
		expect(reordered.byQuestion.get('b')).toEqual({ state: 'changed', changes: ['order'] });
		expect(reordered.byQuestion.get('c')).toEqual({ state: 'changed', changes: ['order'] });

		const inserted = summarizePublication([question('new'), question('a'), question('b'), question('c')], published, true);
		expect(['a', 'b', 'c'].map((id) => inserted.byQuestion.get(id)?.state)).toEqual(['live', 'live', 'live']);
		expect(inserted.byQuestion.get('new')?.state).toBe('new');
	});

	it('ignores global regrouping caused by automatic category page assignment', () => {
		const published = [
			question('a1', { category: 'Category A' }),
			question('a2', { category: 'Category A' }),
			question('b1', { category: 'Category B' }),
			question('b2', { category: 'Category B' })
		];
		const regroupedLive = [
			question('b1', { category: 'Category B' }),
			question('b2', { category: 'Category B' }),
			question('a1', { category: 'Category A' }),
			question('a2', { category: 'Category A' })
		];

		const summary = summarizePublication(regroupedLive, published, true);

		expect([...summary.byQuestion.values()].map(({ state }) => state)).toEqual(['live', 'live', 'live', 'live']);
		expect(summary.counts.changed).toBe(0);
		expect(summary.pending).toBe(0);
	});

	it('does not count the questions as reordered when one changes category', () => {
		const published = [
			question('a1', { category: 'Category A' }),
			question('a2', { category: 'Category A' }),
			question('b1', { category: 'Category B' })
		];
		const live = [
			question('a2', { category: 'Category A' }),
			question('a1', { category: 'Category B' }),
			question('b1', { category: 'Category B' })
		];

		const summary = summarizePublication(live, published, true);

		expect(summary.byQuestion.get('a1')).toEqual({ state: 'changed', changes: ['category'] });
		expect(summary.byQuestion.get('a2')).toEqual({ state: 'live', changes: [] });
		expect(summary.byQuestion.get('b1')).toEqual({ state: 'live', changes: [] });
	});
});

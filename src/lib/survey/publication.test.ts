import { describe, expect, it } from 'vitest';
import { resolveSurveyRouteState } from './publication';
import type { SurveyQuestion } from './model';

const questions: (SurveyQuestion & { status: 'draft' | 'published' | 'retired' })[] = [
	{ id: 'one', category: 'Context', type: 'shortText', prompt: 'Draft item', status: 'draft' },
	{ id: 'two', category: 'Context', type: 'shortText', prompt: 'Retired item', status: 'retired' }
];

describe('survey publication routing', () => {
	it('keeps participation closed and exposes the configured launch date before publication', () => {
		expect(resolveSurveyRouteState({ questions, expectedLaunchDate: '2027-01-15' }, false)).toEqual({
			mode: 'waiting',
			expectedLaunchDate: '2027-01-15'
		});
	});

	it('serves the published snapshot to participants rather than later draft edits', () => {
		const publishedQuestions = [questions[0]];
		expect(resolveSurveyRouteState({ surveyPublished: true, questions, publishedQuestions }, false)).toEqual({
			mode: 'participant',
			questions: publishedQuestions
		});
	});

	it('keeps a published survey closed until its expected launch date', () => {
		expect(resolveSurveyRouteState({
			surveyPublished: true,
			expectedLaunchDate: '2027-01-15',
			publishedQuestions: [questions[0]]
		}, false, new Date('2027-01-14T12:00:00'))).toEqual({
			mode: 'waiting',
			expectedLaunchDate: '2027-01-15'
		});
	});

	it('allows draft preview without publication and excludes retired questions', () => {
		expect(resolveSurveyRouteState({ questions }, true)).toEqual({
			mode: 'preview',
			questions: [questions[0]]
		});
	});

	it('waits when there is no stored survey configuration', () => {
		expect(resolveSurveyRouteState(null, false)).toEqual({ mode: 'waiting', expectedLaunchDate: '' });
	});
});
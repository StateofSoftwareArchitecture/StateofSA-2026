import { describe, expect, it } from 'vitest';
import { applyAnswer, getVisibleQuestions, isPageComplete, validatePage, type AnswerMap, type SurveyQuestion } from './model';

const questions: SurveyQuestion[] = [
	{ id: 'role', category: 'Context', type: 'single', prompt: 'Role', required: true, options: [{ id: 'team', label: 'Team' }, { id: 'hybrid', label: 'Hybrid' }] },
	{ id: 'challenge', category: 'Practice', type: 'shortText', prompt: 'Challenge', required: true, maxLength: 80, showWhen: { questionId: 'role', optionId: 'hybrid' } },
	{ id: 'familiarity', category: 'Outlook', type: 'familiarity', prompt: 'Familiarity', required: true, options: [
		{ id: 'never', label: 'Never heard of it', subOptions: [{ id: 'interested', label: 'Interested' }, { id: 'not-interested', label: 'Not interested' }] },
		{ id: 'used', label: 'Used it', subOptions: [{ id: 'positive', label: 'Positive experience' }, { id: 'negative', label: 'Negative experience' }] }
	] }
];

describe('survey model', () => {
	it('accepts a skipped required response as complete', () => {
		const answers: AnswerMap = { role: { status: 'skipped' } };
		expect(isPageComplete(questions.slice(0, 1), answers)).toBe(true);
		expect(validatePage(questions.slice(0, 1), answers)).toEqual([]);
	});

	it('requires a valid response when a required item is neither answered nor skipped', () => {
		expect(validatePage(questions.slice(0, 1), {})).toEqual(['role']);
	});

	it('validates malformed optional responses when a participant has entered a value', () => {
		const numericQuestion: SurveyQuestion = {
			id: 'amount',
			category: 'Context',
			type: 'numeric',
			prompt: 'Amount',
			required: false,
			min: 0,
			max: 10
		};
		expect(validatePage([numericQuestion], { amount: { status: 'answered', value: '12' } })).toEqual(['amount']);
	});

	it('shows conditional items only when their branch condition matches', () => {
		const teamAnswers: AnswerMap = { role: { status: 'answered', value: 'team' } };
		const hybridAnswers: AnswerMap = { role: { status: 'answered', value: 'hybrid' } };
		expect(getVisibleQuestions(questions, teamAnswers).map((question) => question.id)).toEqual(['role', 'familiarity']);
		expect(getVisibleQuestions(questions, hybridAnswers).map((question) => question.id)).toEqual(['role', 'challenge', 'familiarity']);
	});

	it('clears answers from a branch that is no longer active', () => {
		const answers: AnswerMap = {
			role: { status: 'answered', value: 'hybrid' },
			challenge: { status: 'answered', value: 'Coordination' }
		};
		expect(applyAnswer(questions, answers, 'role', { status: 'answered', value: 'team' })).toEqual({
			role: { status: 'answered', value: 'team' }
		});
	});

	it('keeps familiarity sub-answers paired with their parent answer', () => {
		const next = applyAnswer(questions, {}, 'familiarity', { status: 'answered', value: 'never', subValue: 'interested' });
		expect(next.familiarity).toMatchObject({ status: 'answered', value: 'never', subValue: 'interested' });
	});

	it('does not retain a familiarity sub-answer that belongs to another parent', () => {
		const next = applyAnswer(questions, {}, 'familiarity', { status: 'answered', value: 'used', subValue: 'interested' });
		expect(next.familiarity).toEqual({ status: 'answered', value: 'used', subValue: undefined });
	});
});

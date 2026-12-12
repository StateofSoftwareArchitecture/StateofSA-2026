import { describe, expect, it } from 'vitest';
import { applyAnswer, describeAnswer, getVisibleQuestions, isPageComplete, validatePage, type AnswerMap, type SurveyQuestion } from './model';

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

	it('accepts only a configured option for a dropdown question', () => {
		const country: SurveyQuestion = { id: 'country', category: 'Context', type: 'dropdown', prompt: 'Country', required: true, options: [{ id: 'ca', label: 'Canada' }, { id: 'us', label: 'United States' }] };

		expect(validatePage([country], { country: { status: 'answered', value: 'ca' } })).toEqual([]);
		expect(validatePage([country], { country: { status: 'answered', value: 'zz' } })).toEqual(['country']);
		expect(validatePage([country], {})).toEqual(['country']);
	});

	describe('currency questions', () => {
		const salary: SurveyQuestion = { id: 'salary', category: 'Context', type: 'currency', prompt: 'Salary', required: true };

		it('requires both a valid ISO 4217 code and a numeric amount', () => {
			expect(validatePage([salary], { salary: { status: 'answered', value: 'CAD', amount: '85,000' } })).toEqual([]);
			expect(validatePage([salary], { salary: { status: 'answered', value: 'CAD' } })).toEqual(['salary']);
			expect(validatePage([salary], { salary: { status: 'answered', value: '', amount: '100' } })).toEqual(['salary']);
			expect(validatePage([salary], { salary: { status: 'answered', value: 'ZZZ', amount: '100' } })).toEqual(['salary']);
			expect(validatePage([salary], { salary: { status: 'answered', value: 'CAD', amount: 'lots' } })).toEqual(['salary']);
			expect(validatePage([salary], {})).toEqual(['salary']);
		});

		it('stores the amount without separators', () => {
			expect(applyAnswer([salary], {}, 'salary', { status: 'answered', value: 'CAD', amount: '85,000.50' }).salary).toEqual({ status: 'answered', value: 'CAD', amount: '85000.50' });
		});

		it('describes the answer for review screens', () => {
			expect(describeAnswer(salary, { status: 'answered', value: 'CAD', amount: '85000' })).toBe('85000 CAD');
		});
	});

	describe('option text boxes', () => {
		const withOther = (type: 'single' | 'multi' | 'dropdown'): SurveyQuestion => ({
			id: 'industry', category: 'Context', type, prompt: 'Industry', required: true,
			options: [{ id: 'finance', label: 'Finance' }, { id: 'other', label: 'Other', hasDetail: true }]
		});

		it.each(['single', 'multi', 'dropdown'] as const)('keeps the detail while the "Other" option is selected on a %s question', (type) => {
			const question = withOther(type);
			const value = type === 'multi' ? ['other'] : 'other';

			expect(applyAnswer([question], {}, 'industry', { status: 'answered', value, detail: 'Aerospace' }).industry).toEqual({ status: 'answered', value, detail: 'Aerospace' });
		});

		it.each(['single', 'multi', 'dropdown'] as const)('drops the detail when another option is selected on a %s question', (type) => {
			const question = withOther(type);
			const value = type === 'multi' ? ['finance'] : 'finance';

			expect(applyAnswer([question], {}, 'industry', { status: 'answered', value, detail: 'Aerospace' }).industry).toEqual({ status: 'answered', value });
		});

		it('ignores a blank detail and rejects one that is too long', () => {
			const question = withOther('single');

			expect(applyAnswer([question], {}, 'industry', { status: 'answered', value: 'other', detail: '   ' }).industry).toEqual({ status: 'answered', value: 'other' });
			expect(validatePage([question], { industry: { status: 'answered', value: 'other', detail: 'x'.repeat(121) } })).toEqual(['industry']);
		});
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

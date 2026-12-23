import { describe, expect, it } from 'vitest';
import { applyAnswer, clearAnswer, describeAnswer, getNumericValidationError, getVisibleQuestions, isPageComplete, normalizeMultiSelection, normalizeShowWhen, resolvePrompt, validatePage, type AnswerMap, type SurveyQuestion } from './model';

describe('display rules', () => {
	const branchingQuestions: SurveyQuestion[] = [
		{
			id: 'role',
			category: 'Context',
			type: 'single',
			prompt: 'Role',
			options: [{ id: 'architect', label: 'Architect' }, { id: 'developer', label: 'Developer' }]
		},
		{
			id: 'practices',
			category: 'Practice',
			type: 'multi',
			prompt: 'Practices',
			options: [{ id: 'reviews', label: 'Reviews' }, { id: 'testing', label: 'Testing' }, { id: 'docs', label: 'Docs' }]
		},
		{
			id: 'follow-up',
			category: 'Practice',
			type: 'shortText',
			prompt: 'Follow up',
			showWhen: {
				mode: 'all',
				conditions: [
					{ questionId: 'role', optionId: 'architect', operator: 'selected' },
					{ questionId: 'practices', operator: 'count-at-least', count: 2 }
				]
			}
		},
		{
			id: 'other-follow-up',
			category: 'Practice',
			type: 'shortText',
			prompt: 'Other follow up',
			showWhen: {
				mode: 'any',
				conditions: [
					{ questionId: 'role', optionId: 'developer', operator: 'selected' },
					{ questionId: 'practices', optionId: 'docs', operator: 'selected' }
				]
			}
		}
	];

	it('evaluates all and any conditions, including multiselect counts', () => {
		const answers: AnswerMap = {
			role: { status: 'answered', value: 'architect' },
			practices: { status: 'answered', value: ['reviews', 'testing'] }
		};

		expect(getVisibleQuestions(branchingQuestions, answers).map((question) => question.id)).toEqual([
			'role',
			'practices',
			'follow-up'
		]);

		expect(getVisibleQuestions(branchingQuestions, {
			role: { status: 'answered', value: 'developer' },
			practices: { status: 'answered', value: [] }
		}).map((question) => question.id)).toEqual(['role', 'practices', 'other-follow-up']);
	});
	it('normalizes legacy and flat rules into one grouped block without changing visibility', () => {
		const legacy = { questionId: 'role', optionId: 'architect' } as const;
		const flat = { mode: 'all' as const, conditions: [{ questionId: 'role', optionId: 'architect', operator: 'selected' as const }] };
		expect(normalizeShowWhen(legacy)).toEqual({
			mode: 'all',
			blocks: [{ mode: 'all', conditions: flat.conditions }]
		});
		expect(normalizeShowWhen(flat)).toEqual({
			mode: 'all',
			blocks: [{ mode: 'all', conditions: flat.conditions }]
		});
		expect(getVisibleQuestions([
			...branchingQuestions.slice(0, 2),
			{ ...branchingQuestions[2], showWhen: legacy }
		], { role: { status: 'answered', value: 'architect' } }).map((question) => question.id)).toEqual(['role', 'practices', 'follow-up']);
		expect(getVisibleQuestions([
			...branchingQuestions.slice(0, 2),
			{ ...branchingQuestions[2], showWhen: flat }
		], { role: { status: 'answered', value: 'architect' } }).map((question) => question.id)).toEqual(['role', 'practices', 'follow-up']);
	});

	it('does not show a dependent question for invalid or missing grouped block modes', () => {
		const condition = { questionId: 'controller', optionId: 'yes', operator: 'selected' as const };
		const malformedBlocks: unknown[] = [
			{ mode: 'invalid', conditions: [condition] },
			{ conditions: [condition] }
		];

		for (const block of malformedBlocks) {
			const questions: SurveyQuestion[] = [
				{ id: 'controller', category: 'Context', type: 'single', prompt: 'Controller', options: [{ id: 'yes', label: 'Yes' }] },
				{
					id: 'dependent',
					category: 'Practice',
					type: 'shortText',
					prompt: 'Dependent',
					showWhen: { mode: 'all', blocks: [block] } as SurveyQuestion['showWhen']
				}
			];

			expect(getVisibleQuestions(questions, {
				controller: { status: 'answered', value: 'yes' }
			}).map((question) => question.id)).toEqual(['controller']);
		}
	});

	it('evaluates an any-condition block together with another block using the outer all mode', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'a', category: 'Context', type: 'single', prompt: 'A', options: [{ id: 'yes', label: 'Yes' }] },
			{ id: 'b', category: 'Context', type: 'single', prompt: 'B', options: [{ id: 'yes', label: 'Yes' }] },
			{ id: 'c', category: 'Context', type: 'single', prompt: 'C', options: [{ id: 'yes', label: 'Yes' }] },
			{
				id: 'target',
				category: 'Practice',
				type: 'shortText',
				prompt: 'Target',
				showWhen: {
					mode: 'all',
					blocks: [
						{ mode: 'any', conditions: [{ questionId: 'a', optionId: 'yes', operator: 'selected' }, { questionId: 'b', optionId: 'yes', operator: 'selected' }] },
						{ mode: 'all', conditions: [{ questionId: 'c', optionId: 'yes', operator: 'selected' }] }
					]
				} as SurveyQuestion['showWhen']
			}
		];

		expect(getVisibleQuestions(questions, {
			b: { status: 'answered', value: 'yes' },
			c: { status: 'answered', value: 'yes' }
		}).map((question) => question.id)).toEqual(['a', 'b', 'c', 'target']);
		expect(getVisibleQuestions(questions, {
			b: { status: 'answered', value: 'yes' }
		}).map((question) => question.id)).toEqual(['a', 'b', 'c']);
	});

	it('supports outer any with count and not-selected conditions inside blocks', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'root', category: 'Context', type: 'multi', prompt: 'Root', options: [{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }] },
			{
				id: 'target',
				category: 'Practice',
				type: 'shortText',
				prompt: 'Target',
				showWhen: {
					mode: 'any',
					blocks: [
						{ mode: 'all', conditions: [{ questionId: 'root', operator: 'count-at-least', count: 2 }] },
						{ mode: 'all', conditions: [{ questionId: 'root', optionId: 'two', operator: 'not-selected' }] }
					]
				} as SurveyQuestion['showWhen']
			}
		];

		expect(getVisibleQuestions(questions, { root: { status: 'answered', value: ['one', 'two'] } }).map((question) => question.id)).toEqual(['root', 'target']);
		expect(getVisibleQuestions(questions, { root: { status: 'answered', value: ['two'] } }).map((question) => question.id)).toEqual(['root']);
	});

	it('cleans answers hidden by a grouped skip rule after the controlling answer changes', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'root-a', category: 'Context', type: 'single', prompt: 'A', options: [{ id: 'yes', label: 'Yes' }] },
			{ id: 'root-b', category: 'Context', type: 'single', prompt: 'B', options: [{ id: 'yes', label: 'Yes' }] },
			{
				id: 'target',
				category: 'Practice',
				type: 'shortText',
				prompt: 'Target',
				skipWhen: {
					mode: 'all',
					blocks: [
						{ mode: 'any', conditions: [{ questionId: 'root-a', optionId: 'yes', operator: 'selected' }, { questionId: 'root-b', optionId: 'yes', operator: 'selected' }] },
						{ mode: 'all', conditions: [{ questionId: 'root-a', optionId: 'yes', operator: 'selected' }] }
					]
				} as SurveyQuestion['skipWhen']
			}
		];
		const answers: AnswerMap = {
			'root-a': { status: 'answered', value: 'yes' },
			'root-b': { status: 'answered', value: 'yes' },
			target: { status: 'answered', value: 'stale' }
		};

		expect(applyAnswer(questions, answers, 'root-b', { status: 'answered', value: 'yes' })).toEqual({
			'root-a': { status: 'answered', value: 'yes' },
			'root-b': { status: 'answered', value: 'yes' }
		});
	});

	it('supports not-selected conditions and removes hidden answers', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'role', category: 'Context', type: 'single', prompt: 'Role', options: [{ id: 'architect', label: 'Architect' }] },
			{
				id: 'follow-up',
				category: 'Practice',
				type: 'shortText',
				prompt: 'Follow up',
				showWhen: { mode: 'all', conditions: [{ questionId: 'role', optionId: 'architect', operator: 'not-selected' }] }
			}
		];
		const answers: AnswerMap = {
			role: { status: 'answered', value: 'architect' },
			'follow-up': { status: 'answered', value: 'stale' }
		};

		expect(getVisibleQuestions(questions, answers).map((question) => question.id)).toEqual(['role']);
		expect(applyAnswer(questions, answers, 'role', { status: 'answered', value: 'architect' })).toEqual({
			role: { status: 'answered', value: 'architect' }
		});
	});
	it('keeps an explicit empty multiselect answer for not-selected and count-at-most rules', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'root', category: 'Context', type: 'multi', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] },
			{ id: 'not-selected', category: 'Practice', type: 'shortText', prompt: 'Not selected', showWhen: { mode: 'all', conditions: [{ questionId: 'root', optionId: 'yes', operator: 'not-selected' }] } },
			{ id: 'none-selected', category: 'Practice', type: 'shortText', prompt: 'None selected', showWhen: { mode: 'all', conditions: [{ questionId: 'root', operator: 'count-at-most', count: 0 }] } }
		];

		const answers = applyAnswer(questions, {}, 'root', { status: 'answered', value: [] });

		expect(answers.root).toEqual({ status: 'answered', value: [] });
		expect(getVisibleQuestions(questions, answers).map((question) => question.id)).toEqual(['root', 'not-selected', 'none-selected']);
	});

	it('does not evaluate a rule against a future question', () => {
		const questions: SurveyQuestion[] = [
			{
				id: 'follow-up',
				category: 'Practice',
				type: 'shortText',
				prompt: 'Follow up',
				showWhen: { mode: 'all', conditions: [{ questionId: 'later', optionId: 'yes', operator: 'selected' }] }
			},
			{ id: 'later', category: 'Context', type: 'single', prompt: 'Later', options: [{ id: 'yes', label: 'Yes' }] }
		];

		expect(getVisibleQuestions(questions, { later: { status: 'answered', value: 'yes' } }).map((question) => question.id)).toEqual(['later']);
	});

	it('hides a question when its skip rule matches and cleans its answer', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'skip', label: 'Skip' }, { id: 'keep', label: 'Keep' }] },
			{
				id: 'follow-up',
				category: 'Practice',
				type: 'shortText',
				prompt: 'Follow up',
				skipWhen: { mode: 'all', conditions: [{ questionId: 'root', optionId: 'skip', operator: 'selected' }] }
			}
		];
		const answers: AnswerMap = {
			root: { status: 'answered', value: 'skip' },
			'follow-up': { status: 'answered', value: 'stale' }
		};

		expect(getVisibleQuestions(questions, answers).map((question) => question.id)).toEqual(['root']);
		expect(applyAnswer(questions, answers, 'root', { status: 'answered', value: 'skip' })).toEqual({
			root: { status: 'answered', value: 'skip' }
		});
	});
});

describe('piped prompts', () => {
	const questions: SurveyQuestion[] = [
		{ id: 'role', category: 'Context', type: 'single', prompt: 'Role', options: [{ id: 'architect', label: 'Architect' }] },
		{ id: 'practices', category: 'Practice', type: 'multi', prompt: 'Practices', options: [{ id: 'reviews', label: 'Reviews' }, { id: 'testing', label: 'Testing' }] },
		{ id: 'salary', category: 'Context', type: 'currency', prompt: 'Salary' },
		{ id: 'notes', category: 'Practice', type: 'shortText', prompt: 'Notes' },
		{ id: 'later', category: 'Practice', type: 'shortText', prompt: 'Later' }
	];

	it('uses labels and familiar values when resolving answer tokens', () => {
		const answers: AnswerMap = {
			role: { status: 'answered', value: 'architect' },
			practices: { status: 'answered', value: ['reviews', 'testing'] },
			salary: { status: 'answered', value: 'CAD', amount: '85000' },
			notes: { status: 'answered', value: 'A plain-text note' }
		};

		expect(resolvePrompt(
			'{{answer:role}} / {{answer:practices}} / {{answer:salary}} / {{answer:notes}}',
			questions,
			answers,
			'later'
		)).toBe('Architect / Reviews, Testing / 85000 CAD / A plain-text note');
	});

	it('uses a fallback for missing and skipped answers in one non-recursive pass', () => {
		const questionsWithToken: SurveyQuestion[] = [...questions, { id: 'value', category: 'Practice', type: 'shortText', prompt: 'Value' }];
		const answers: AnswerMap = {
			notes: { status: 'answered', value: '{{answer:role}}' },
			value: { status: 'skipped' }
		};

		expect(resolvePrompt('{{answer:missing}} / {{answer:value}} / {{answer:notes}}', questionsWithToken, answers, 'later'))
			.toBe('No response / No response / {{answer:role}}');
	});
});

const questions: SurveyQuestion[] = [
	{ id: 'role', category: 'Context', type: 'single', prompt: 'Role', required: true, options: [{ id: 'team', label: 'Team' }, { id: 'hybrid', label: 'Hybrid' }] },
	{ id: 'challenge', category: 'Practice', type: 'shortText', prompt: 'Challenge', required: true, maxLength: 80, showWhen: { questionId: 'role', optionId: 'hybrid' } },
	{ id: 'familiarity', category: 'Outlook', type: 'familiarity', prompt: 'Familiarity', required: true }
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
	it('allows an optional empty multiselect but rejects an empty required multiselect', () => {
		const optional: SurveyQuestion = {
			id: 'optional',
			category: 'Context',
			type: 'multi',
			prompt: 'Optional',
			options: [{ id: 'one', label: 'One' }]
		};
		const required: SurveyQuestion = { ...optional, id: 'required', required: true };

		expect(validatePage([optional], { optional: { status: 'answered', value: [] } })).toEqual([]);
		expect(validatePage([required], { required: { status: 'answered', value: [] } })).toEqual(['required']);
	});
	it('keeps multiselect normalization and completion feedback aligned with the configured maximum', () => {
		const limited: SurveyQuestion = {
			id: 'limited',
			category: 'Practice',
			type: 'multi',
			prompt: 'Practices',
			max: 2,
			options: [{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }, { id: 'three', label: 'Three' }]
		};

		expect(normalizeMultiSelection(limited, ['one', 'two', 'three'])).toEqual(['one', 'two']);
		expect(validatePage([limited], { limited: { status: 'answered', value: ['one', 'two'] } })).toEqual([]);
		expect(validatePage([limited], { limited: { status: 'answered', value: ['one', 'two', 'three'] } })).toEqual(['limited']);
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

	it('reports numeric range failures while preserving inclusive boundaries', () => {
		const numericQuestion: SurveyQuestion = {
			id: 'amount',
			category: 'Context',
			type: 'numeric',
			prompt: 'Amount',
			required: true,
			min: 10,
			max: 100
		};

		expect(getNumericValidationError(numericQuestion, { status: 'answered', value: '5' })).toBe('below-minimum');
		expect(getNumericValidationError(numericQuestion, { status: 'answered', value: '101' })).toBe('above-maximum');
		expect(getNumericValidationError(numericQuestion, { status: 'answered', value: '10' })).toBeUndefined();
		expect(getNumericValidationError(numericQuestion, { status: 'answered', value: '100' })).toBeUndefined();
		expect(getNumericValidationError(numericQuestion, { status: 'answered', value: 'not-a-number' })).toBe('invalid');
		expect(validatePage([numericQuestion], { amount: { status: 'answered', value: '5' } })).toEqual(['amount']);
		expect(validatePage([numericQuestion], { amount: { status: 'answered', value: '101' } })).toEqual(['amount']);
		expect(validatePage([numericQuestion], { amount: { status: 'answered', value: '10' } })).toEqual([]);
		expect(validatePage([numericQuestion], { amount: { status: 'answered', value: '100' } })).toEqual([]);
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
	it('clears a removed answer and any dependent answers through the visibility cleanup path', () => {
		const answers: AnswerMap = {
			role: { status: 'answered', value: 'hybrid' },
			challenge: { status: 'answered', value: 'Coordination' }
		};

		expect(clearAnswer(questions, answers, 'role')).toEqual({});
	});

	it('accepts each built-in familiarity answer without configured options', () => {
		for (const value of ['never-heard', 'heard', 'used']) {
			expect(validatePage([questions[2]!], { familiarity: { status: 'answered', value } })).toEqual([]);
		}
	});

	it('can use a built-in familiarity answer to show a conditional question', () => {
		const familiarity = questions[2]!;
		const followUp: SurveyQuestion = {
			id: 'familiarity-follow-up',
			category: 'Outlook',
			type: 'shortText',
			prompt: 'Follow-up',
			showWhen: { mode: 'all', conditions: [{ questionId: 'familiarity', operator: 'selected', optionId: 'never-heard' }] }
		};

		expect(getVisibleQuestions([familiarity, followUp], {
			familiarity: { status: 'answered', value: 'never-heard' }
		}).map((question) => question.id)).toEqual(['familiarity', 'familiarity-follow-up']);
	});

	it('keeps familiarity follow-ups paired with their fixed parent answer', () => {
		for (const [value, subValue] of [
			['never-heard', 'not-interested'],
			['never-heard', 'interested'],
			['heard', 'not-interested'],
			['heard', 'interested'],
			['used', 'positive'],
			['used', 'negative']
		]) {
			const answers = applyAnswer(questions, {}, 'familiarity', { status: 'answered', value, subValue });
			expect(answers.familiarity).toMatchObject({ status: 'answered', value, subValue });
			expect(validatePage([questions[2]!], answers)).toEqual([]);
		}
	});

	it('uses persisted familiarity text when displaying submitted responses', () => {
		expect(describeAnswer(questions[2]!, {
			status: 'answered',
			value: 'used',
			valueText: 'Used it',
			subValue: 'positive',
			subValueText: 'Positive experience'
		})).toBe('Used it · Positive experience');
	});

	it('drops a familiarity follow-up that does not belong to its fixed parent answer', () => {
		const next = applyAnswer(questions, {}, 'familiarity', { status: 'answered', value: 'used', subValue: 'interested' });
		expect(next.familiarity).toEqual({ status: 'answered', value: 'used', subValue: undefined });
	});
});

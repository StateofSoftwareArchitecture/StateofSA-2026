import { describe, expect, it } from 'vitest';
import {
	assignPagesByCategory,
	assignCentralAnswer,
	canDeleteCategory,
	categoryHasReferences,
	cloneQuestion,
	createCloneIdFactory,
	createDraftQuestion,
	createSampleQuestions,
	filterQuestions,
	getDisplayRuleRoots,
	getQuestionCategories,
	getQuestionCategorySelection,
	countQuestionsInCategory,
	moveQuestion,
	moveQuestionToRetiredCategory,
	normalizeQuestionCategory,
	questionCategoryLabel,
	reconcileCentralAnswerUsage,
	renameQuestionCategory,
	renameQuestionCategoryFilter,
	restoreQuestionCategory,
	setQuestionCategory,
	updateQuestion,
	validateImportedPipedPrompts,
	validateQuestion,
	collectQuestionValidationIssues,
	questionsToExportRows,
	questionCsvColumns
} from './admin-model';
import type { SurveyQuestion } from '../survey/model';

describe('questionsToExportRows', () => {
	const categories = [
		{ id: 'context', name: 'Context', displayPosition: 0, system: false },
		{ id: 'practice', name: 'Practice', displayPosition: 1, system: false }
	];

	it('produces rows with the exact columns the import expects', () => {
		expect(questionCsvColumns).toEqual(['id', 'category', 'type', 'prompt', 'required', 'options', 'max']);
	});

	it('serializes questions into the import-compatible CSV row format', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'q1', category: 'Context', categoryId: 'context', type: 'single', prompt: 'What is your role?', required: true, options: [{ id: 'a', label: 'Architect' }, { id: 'b', label: 'Developer' }] },
			{ id: 'q2', category: 'Practice', categoryId: 'practice', type: 'multi', prompt: 'Which tools?', required: false, options: [{ id: 'c', label: 'UML' }], max: 3 },
			{ id: 'q3', category: 'Context', categoryId: 'context', type: 'essay', prompt: 'Describe your work', required: false },
			{ id: 'q4', category: 'Context', categoryId: 'context', type: 'familiarity', prompt: 'Familiarity', options: [{ id: 'legacy', label: 'Legacy option' }] }
		];

		const rows = questionsToExportRows(questions, categories);

		expect(rows).toEqual([
			{ id: 'q1', category: 'Context', type: 'single', prompt: 'What is your role?', required: 'true', options: 'Architect|Developer', max: '' },
			{ id: 'q2', category: 'Practice', type: 'multi', prompt: 'Which tools?', required: 'false', options: 'UML', max: '3' },
			{ id: 'q3', category: 'Context', type: 'essay', prompt: 'Describe your work', required: 'false', options: '', max: '' },
			{ id: 'q4', category: 'Context', type: 'familiarity', prompt: 'Familiarity', required: 'false', options: '', max: '' }
		]);
	});

	it('only includes max for multi questions', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'q1', category: 'Context', categoryId: 'context', type: 'scale', prompt: 'Rate', min: 1, max: 5 }
		];

		const rows = questionsToExportRows(questions, categories);

		expect(rows[0].max).toBe('');
	});
});

describe('advanced question administration', () => {
	it('moves retired questions into the reserved category and restores their previous category when available', () => {
		const categories = [
			{ id: 'uncategorized', name: 'Uncategorized', displayPosition: 0, system: true },
			{ id: 'practice', name: 'Practice', displayPosition: 1, system: false, skippable: true },
			{ id: 'retired', name: 'Retired', displayPosition: 2, system: true }
		];
		const question: SurveyQuestion = {
			id: 'q1',
			category: 'Practice',
			categoryId: 'practice',
			type: 'shortText',
			prompt: 'Question'
		};

		const retired = moveQuestionToRetiredCategory(question, categories);
		expect(retired).toMatchObject({
			categoryId: 'retired',
			category: 'Retired',
			skippable: false,
			retiredFromCategoryId: 'practice',
			retiredFromCategory: 'Practice'
		});
		expect(restoreQuestionCategory(retired, categories)).toMatchObject({
			categoryId: 'practice',
			category: 'Practice',
			skippable: true,
			retiredFromCategoryId: undefined,
			retiredFromCategory: undefined
		});
		expect(restoreQuestionCategory(retired, categories.filter((category) => category.id !== 'practice'))).toMatchObject({
			categoryId: 'uncategorized',
			category: 'Uncategorized'
		});
	});

	it('collects readable structured issues for active questions', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'root', category: 'Context', type: 'single', prompt: 'Role', options: [{ id: 'yes', label: 'Yes' }] },
			{
				id: 'branch',
				category: 'Routing',
				type: 'shortText',
				prompt: 'Follow-up question',
				showWhen: { mode: 'all', conditions: [{ questionId: 'later', optionId: 'yes', operator: 'selected' }] }
			},
			{ id: 'later', category: 'Context', type: 'single', prompt: 'Later question', options: [{ id: 'yes', label: 'Yes' }] },
			{ id: 'retired', category: 'Old', type: 'shortText', prompt: '', status: 'retired' } as SurveyQuestion
		];

		expect(collectQuestionValidationIssues(questions)).toEqual([
			{
				questionId: 'branch',
				questionPrompt: 'Follow-up question',
				questionCategory: 'Routing',
				code: 'branch-forward-reference',
				message: 'This conditional question refers to a later question. Move the controlling question earlier in the survey.'
			}
		]);
	});

	it('validates rule references against the ordered question list', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] },
			{
				id: 'branch',
				category: '',
				type: 'shortText',
				prompt: 'Branch',
				showWhen: { mode: 'all', conditions: [{ questionId: 'missing', optionId: 'yes', operator: 'selected' }] }
			},
			{
				id: 'future-ref',
				category: 'Context',
				type: 'shortText',
				prompt: 'Future',
				showWhen: { mode: 'all', conditions: [{ questionId: 'later', optionId: 'yes', operator: 'selected' }] }
			},
			{ id: 'later', category: 'Context', type: 'single', prompt: 'Later', options: [{ id: 'yes', label: 'Yes' }] }
		];

		expect(validateQuestion(questions[1], questions)).toContain('branch-unknown-question');
		expect(validateQuestion(questions[2], questions)).toContain('branch-forward-reference');
	});

	it('requires multiselect count rules to use a non-negative count', () => {
		const root: SurveyQuestion = { id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] };
		const branch: SurveyQuestion = {
			id: 'branch',
			category: 'Context',
			type: 'shortText',
			prompt: 'Branch',
			showWhen: { mode: 'all', conditions: [{ questionId: 'root', operator: 'count-at-least', count: -1 }] }
		};

		expect(validateQuestion(branch, [root, branch])).toContain('branch-count');
	});

	it('rejects self references and options missing from the controlling question', () => {
		const root: SurveyQuestion = { id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] };
		const self: SurveyQuestion = {
			id: 'self',
			category: 'Context',
			type: 'shortText',
			prompt: 'Self',
			showWhen: { mode: 'all', conditions: [{ questionId: 'self', optionId: 'yes', operator: 'selected' }] }
		};
		const missingOption: SurveyQuestion = {
			id: 'branch',
			category: 'Context',
			type: 'shortText',
			prompt: 'Branch',
			showWhen: { mode: 'all', conditions: [{ questionId: 'root', optionId: 'no', operator: 'selected' }] }
		};

		expect(validateQuestion(self, [self])).toContain('branch-self-reference');
		expect(validateQuestion(missingOption, [root, missingOption])).toContain('branch-option');
	});

	it('allows display rules to use built-in familiarity choices without configured options', () => {
		const root: SurveyQuestion = { id: 'familiarity', category: 'Context', type: 'familiarity', prompt: 'Familiarity' };
		const branch: SurveyQuestion = {
			id: 'branch',
			category: 'Context',
			type: 'shortText',
			prompt: 'Branch',
			showWhen: { mode: 'all', conditions: [{ questionId: root.id, optionId: 'never-heard', operator: 'selected' }] }
		};
		const invalidBranch = {
			...branch,
			showWhen: { mode: 'all' as const, conditions: [{ questionId: root.id, optionId: 'custom-option', operator: 'selected' as const }] }
		};

		expect(getDisplayRuleRoots([root, branch], branch.id)).toEqual([root]);
		expect(validateQuestion(branch, [root, branch])).not.toContain('branch-option');
		expect(validateQuestion(invalidBranch, [root, invalidBranch])).toContain('branch-option');
	});

	it('rejects rules controlled by retired questions', () => {
		const retiredRoot = { id: 'retired-root', category: 'Context', type: 'single', prompt: 'Retired root', status: 'retired', options: [{ id: 'yes', label: 'Yes' }] } as SurveyQuestion;
		const branch: SurveyQuestion = {
			id: 'branch',
			category: 'Context',
			type: 'shortText',
			prompt: 'Branch',
			showWhen: { mode: 'all', conditions: [{ questionId: retiredRoot.id, optionId: 'yes', operator: 'selected' }] }
		};

		expect(validateQuestion(branch, [retiredRoot, branch])).toContain('branch-retired-question');
	});

	it('excludes retired questions from rule roots', () => {
		const questions = [
			{ id: 'active', category: 'Context', type: 'single' as const, prompt: 'Active', options: [{ id: 'yes', label: 'Yes' }] },
			{ id: 'retired', category: 'Context', type: 'single' as const, prompt: 'Retired', status: 'retired' as const, options: [{ id: 'yes', label: 'Yes' }] },
			{ id: 'branch', category: 'Context', type: 'shortText' as const, prompt: 'Branch' }
		];

		expect(getDisplayRuleRoots(questions, 'branch').map((question) => question.id)).toEqual(['active']);
	});

	it('validates skip-rule references using the same ordered rule checks', () => {
		const root: SurveyQuestion = { id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] };
		const branch: SurveyQuestion = {
			id: 'branch',
			category: 'Context',
			type: 'shortText',
			prompt: 'Branch',
			skipWhen: { mode: 'all', conditions: [{ questionId: 'missing', optionId: 'yes', operator: 'selected' }] }
		};

		expect(validateQuestion(branch, [root, branch])).toContain('branch-unknown-question');
	});
	it('rejects empty compound condition blocks and conditions', () => {
		const root: SurveyQuestion = { id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] };
		const emptyBlock = {
			id: 'empty-block',
			category: 'Context',
			type: 'shortText',
			prompt: 'Empty block',
			showWhen: { mode: 'all', blocks: [{ mode: 'all', conditions: [] }] }
		} as SurveyQuestion;
		const emptyRule = {
			id: 'empty-rule',
			category: 'Context',
			type: 'shortText',
			prompt: 'Empty rule',
			showWhen: { mode: 'all', blocks: [] }
		} as SurveyQuestion;

		expect(validateQuestion(emptyBlock, [root, emptyBlock])).toContain('branch-condition');
		expect(validateQuestion(emptyRule, [root, emptyRule])).toContain('branch-block');
	});

	it('validates references in every condition block', () => {
		const root: SurveyQuestion = { id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] };
		const branch = {
			id: 'branch',
			category: 'Context',
			type: 'shortText',
			prompt: 'Grouped branch',
			showWhen: {
				mode: 'all',
				blocks: [
					{ mode: 'any', conditions: [{ questionId: 'root', optionId: 'yes', operator: 'selected' }] },
					{ mode: 'all', conditions: [{ questionId: 'missing', optionId: 'yes', operator: 'selected' }] }
				]
			}
		} as SurveyQuestion;

		expect(validateQuestion(branch, [root, branch])).toContain('branch-unknown-question');
	});

	it('validates piped prompt references against ordered questions', () => {
		const root: SurveyQuestion = { id: 'root', category: 'Context', type: 'single', prompt: 'Root', options: [{ id: 'yes', label: 'Yes' }] };
		const unknown: SurveyQuestion = { id: 'unknown', category: 'Context', type: 'shortText', prompt: 'Why {{answer:missing}}?' };
		const forward: SurveyQuestion = { id: 'forward', category: 'Context', type: 'shortText', prompt: 'Why {{answer:later}}?' };
		const later: SurveyQuestion = { id: 'later', category: 'Context', type: 'shortText', prompt: 'Later' };

		expect(validateQuestion(unknown, [root, unknown])).toContain('pipe-unknown-question');
		expect(validateQuestion(forward, [root, forward, later])).toContain('pipe-forward-reference');
	});

	it('validates staged import prompts against existing and staged questions', () => {
		const existing: SurveyQuestion[] = [
			{ id: 'existing', category: 'Context', type: 'shortText', prompt: 'Existing' }
		];
		const imported: SurveyQuestion[] = [
			{ id: 'unknown', category: 'Context', type: 'shortText', prompt: 'Unknown {{answer:missing}}' },
			{ id: 'self', category: 'Context', type: 'shortText', prompt: 'Self {{answer:self}}' },
			{ id: 'forward', category: 'Context', type: 'shortText', prompt: 'Forward {{answer:later}}' },
			{ id: 'later', category: 'Context', type: 'shortText', prompt: 'Later' }
		];

		const issues = validateImportedPipedPrompts(imported, existing);

		expect(issues[0]).toContain('pipe-unknown-question');
		expect(issues[1]).toContain('pipe-self-reference');
		expect(issues[2]).toContain('pipe-forward-reference');
		expect(issues[3]).toEqual([]);
	});

	it('filters questions by canonical category ID and text and lists dynamic categories', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'one', category: 'Context', categoryId: 'context', type: 'shortText', prompt: 'Architecture role' },
			{ id: 'two', category: 'Practice', categoryId: 'practice', type: 'shortText', prompt: 'Architecture challenge' },
			{ id: 'three', category: '', type: 'shortText', prompt: 'Career path' }
		];
		const categories = [
			{ id: 'uncategorized', name: 'Uncategorized', displayPosition: 0, system: true },
			{ id: 'context', name: 'Context', displayPosition: 1, system: false },
			{ id: 'practice', name: 'Practice', displayPosition: 2, system: false }
		];

		expect(filterQuestions(questions, 'architecture', 'practice', categories).map((question) => question.id)).toEqual(['two']);
		expect(getQuestionCategories(questions)).toEqual(['Context', 'Practice', 'Uncategorized']);
	});

	it('keeps migrated questions visible when their category text is stale but category ID is canonical', () => {
		const categories = [
			{ id: 'practice', name: 'Practice', displayPosition: 1, system: false }
		];
		const migrated: SurveyQuestion = {
			id: 'migrated',
			category: 'Old practice name',
			categoryId: 'practice',
			type: 'shortText',
			prompt: 'Architecture challenge'
		};

		expect(filterQuestions([migrated], '', 'practice', categories).map((question) => question.id)).toEqual(['migrated']);
		expect(filterQuestions([migrated], 'Practice', '', categories).map((question) => question.id)).toEqual(['migrated']);
		expect(getQuestionCategories([migrated], categories)).toEqual(['Practice']);
	});

	it('deep-clones a question tree with fresh IDs and draft status', () => {
		const source = {
			id: 'source',
			category: 'Practice',
			type: 'single' as const,
			prompt: 'Prompt {{answer:root}}',
			required: true,
			showWhen: { questionId: 'root', optionId: 'yes' },
			status: 'published' as const,
			options: [{ id: 'option', label: 'Option', subOptions: [{ id: 'sub-option', label: 'Sub option', subOptions: [{ id: 'nested', label: 'Nested' }] }] }]
		};

		const ids = ['clone-question', 'clone-option', 'clone-suboption', 'clone-nested-suboption'];
		const clone = cloneQuestion(source, () => ids.shift() ?? 'unexpected');

		expect(clone).toMatchObject({ category: 'Practice', prompt: 'Prompt {{answer:root}}', required: true, status: 'draft', showWhen: source.showWhen });
		expect(clone.id).toBe('clone-question');
		expect(clone.options?.[0].id).toBe('clone-option');
		expect(clone.options?.[0].subOptions?.[0].id).toBe('clone-suboption');
		expect(clone.options?.[0].subOptions?.[0].label).toBe('Sub option');
		expect(clone.options?.[0].subOptions?.[0].subOptions?.[0].id).toBe('clone-nested-suboption');
		expect(clone.id).not.toBe(source.id);
		expect(clone.options?.[0].id).not.toBe(source.options?.[0].id);
	});

	it('reconciles central answer usage after a duplicate question is inserted', () => {
		const source = {
			id: 'source',
			category: 'Practice',
			type: 'single' as const,
			prompt: 'Prompt',
			options: [{ id: 'source-option', label: 'Option', answerId: 'answer-1' }]
		};
		const clone = cloneQuestion(source, () => 'clone-option') as SurveyQuestion;
		const answers = reconcileCentralAnswerUsage([{ id: 'answer-1', text: 'Option', active: true, usedBy: ['stale'] }], [source, clone]);

		expect(answers).toEqual([{ id: 'answer-1', text: 'Option', active: true, usedBy: ['source', 'clone-option'] }]);
	});

	it('generates clone IDs that avoid every existing question-tree ID', () => {
		const source: SurveyQuestion = {
			id: 'question-existing-id',
			category: 'Practice',
			type: 'single',
			prompt: 'Prompt',
			options: [{ id: 'option-existing-option', label: 'Option', subOptions: [{ id: 'suboption-existing-suboption', label: 'Sub option' }] }]
		};
		const ids = ['existing-id', 'fresh-id', 'existing-option', 'fresh-option', 'existing-suboption', 'fresh-suboption'];
		const createId = createCloneIdFactory([source], () => ids.shift() ?? 'fallback');
		const clone = cloneQuestion(source, createId);

		expect(clone.id).toBe('question-fresh-id');
		expect(clone.options?.[0].id).toBe('option-fresh-option');
		expect(clone.options?.[0].subOptions?.[0].id).toBe('suboption-fresh-suboption');
	});
});

const questions: SurveyQuestion[] = [
	{ id: 'ownership', category: 'Practice', type: 'single', prompt: 'Who owns architecture?', required: true, options: [{ id: 'hybrid', label: 'Hybrid' }] },
	{ id: 'follow-up', category: 'Practice', type: 'shortText', prompt: 'What is difficult?', required: true, showWhen: { questionId: 'ownership', optionId: 'hybrid' } },
	{ id: 'confidence', category: 'Practice', type: 'scale', prompt: 'How confident?', min: 1, max: 5, required: true }
];

describe('assignPagesByCategory', () => {
	const categories = [
		{ id: 'uncategorized', name: 'Uncategorized', displayPosition: 0, system: true },
		{ id: 'context', name: 'Context', displayPosition: 1, system: false },
		{ id: 'practice', name: 'Practice', displayPosition: 2, system: false }
	];

	it('assigns the same page to questions in the same category, ordered by category displayPosition', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'q1', category: 'Practice', categoryId: 'practice', type: 'shortText', prompt: 'A', page: 99 },
			{ id: 'q2', category: 'Context', categoryId: 'context', type: 'shortText', prompt: 'B', page: 99 },
			{ id: 'q3', category: 'Practice', categoryId: 'practice', type: 'shortText', prompt: 'C', page: 99 }
		];

		const result = assignPagesByCategory(questions, categories);

		expect(result.map((question) => question.page)).toEqual([2, 1, 2]);
		expect(questions[0].page).toBe(99);
	});

	it('gives uncategorized questions a stable fallback page', () => {
		const questions: SurveyQuestion[] = [
			{ id: 'q1', category: 'Unknown', type: 'shortText', prompt: 'A' }
		];

		const result = assignPagesByCategory(questions, categories);

		expect(result[0].page).toBe(0);
	});
});

describe('admin category model', () => {
	const categories = [
		{ id: 'uncategorized', name: 'Uncategorized', displayPosition: 0, system: true, questionCount: 0 },
		{ id: 'context', name: 'Context', displayPosition: 1, system: false, questionCount: 2 },
		{ id: 'practice', name: 'Practice', displayPosition: 2, system: false, questionCount: 0 }
	];

	it('resolves a legacy question to its persisted category and synchronizes both fields', () => {
		const selection = getQuestionCategorySelection({ category: ' Practice ', categoryId: undefined }, categories);

		expect(selection).toEqual({ categoryId: 'practice', category: 'Practice' });
	});

	it('falls back legacy questions to Uncategorized when their category is not persisted', () => {
		const selection = getQuestionCategorySelection({ category: 'Legacy section', categoryId: undefined }, categories);

		expect(selection).toEqual({ categoryId: 'uncategorized', category: 'Uncategorized' });
	});

	it('applies a persisted category selection to both draft fields', () => {
		const question = { id: 'q1', category: 'Context', categoryId: 'context', type: 'shortText' as const, prompt: 'Question' };
		const updated = setQuestionCategory(question, 'practice', categories);

		expect(updated).toMatchObject({ categoryId: 'practice', category: 'Practice' });
	});

	it('detects saved and unsaved references before deletion', () => {
		const savedLegacy = { id: 'legacy', category: 'Practice', type: 'shortText' as const, prompt: 'Legacy' };
		const savedById = { id: 'saved', category: 'Other', categoryId: 'practice', type: 'shortText' as const, prompt: 'Saved' };
		const staleByName = { id: 'stale', category: 'Practice', categoryId: 'stale-id', type: 'shortText' as const, prompt: 'Stale' };
		const draft = { id: 'draft', category: 'Practice', categoryId: 'practice', type: 'shortText' as const, prompt: 'Draft' };
		const unrelated = { id: 'other', category: 'Other', type: 'shortText' as const, prompt: 'Other' };

		expect(categoryHasReferences(categories[2], [savedLegacy], null)).toBe(true);
		expect(categoryHasReferences(categories[2], [savedById], null)).toBe(true);
		expect(categoryHasReferences(categories[2], [staleByName], null, categories)).toBe(true);
		expect(categoryHasReferences(categories[2], [unrelated], draft)).toBe(true);
		expect(categoryHasReferences(categories[2], [unrelated], null)).toBe(false);
	});

	it('updates both category fields for ID-backed, stale-ID, and legacy questions after a rename', () => {
		const managedCategories = categories;
		const renamed = { id: 'q1', category: 'Practice', categoryId: 'practice', type: 'shortText' as const, prompt: 'Question' };
		const legacy = { id: 'q2', category: ' Practice ', type: 'shortText' as const, prompt: 'Legacy' };
		const stale = { id: 'q3', category: 'Practice', categoryId: 'stale-id', type: 'shortText' as const, prompt: 'Stale' };
		const other = { id: 'q4', category: 'Practice', categoryId: 'context', type: 'shortText' as const, prompt: 'Other' };

		expect(renameQuestionCategory(renamed, { id: 'practice', name: 'Delivery' }, 'Practice', managedCategories)).toMatchObject({ categoryId: 'practice', category: 'Delivery' });
		expect(renameQuestionCategory(legacy, { id: 'practice', name: 'Delivery' }, 'Practice', managedCategories)).toMatchObject({ categoryId: 'practice', category: 'Delivery' });
		expect(renameQuestionCategory(stale, { id: 'practice', name: 'Delivery' }, 'Practice', managedCategories)).toMatchObject({ categoryId: 'practice', category: 'Delivery' });
		expect(renameQuestionCategory(other, { id: 'practice', name: 'Delivery' }, 'Practice', managedCategories)).toEqual(other);
	});

	it('rejects deletion of protected or used categories', () => {
		expect(canDeleteCategory(categories[0])).toBe(false);
		expect(canDeleteCategory(categories[1])).toBe(false);
		expect(canDeleteCategory(categories[2])).toBe(true);
	});
	it('updates an active category filter when a rename changes only its letter case', () => {
		expect(renameQuestionCategoryFilter('pRACTICE', 'Practice', 'Delivery')).toBe('Delivery');
		expect(renameQuestionCategoryFilter('Other', 'Practice', 'Delivery')).toBe('Other');
	});

	it('derives a zero category count after moving its final question', () => {
		const currentQuestions = [{ id: 'q1', category: 'Practice', categoryId: 'practice', type: 'shortText' as const, prompt: 'Question' }];
		const movedQuestions = currentQuestions.map((question) => ({ ...question, category: 'Context', categoryId: 'context' }));

		expect(countQuestionsInCategory(currentQuestions, categories[2], categories)).toBe(1);
		expect(countQuestionsInCategory(movedQuestions, categories[2], categories)).toBe(0);
	});

	it('rejects deletion of protected or used categories', () => {
		expect(canDeleteCategory(categories[0])).toBe(false);
		expect(canDeleteCategory(categories[1])).toBe(false);
		expect(canDeleteCategory(categories[2])).toBe(true);
	});
});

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
		expect(validateQuestion({ id: 'familiarity', category: 'Context', type: 'familiarity', prompt: 'Familiarity' })).toEqual([]);
		expect(validateQuestion({ id: 'legacy-familiarity', category: 'Context', type: 'familiarity', prompt: 'Familiarity', options: [{ id: 'duplicate', label: '' }, { id: 'duplicate', label: '' }] })).toEqual([]);
		expect(validateQuestion({ id: 'industry', category: 'Context', type: 'single', prompt: 'Industry', options: [{ id: 'a', label: 'Other', hasDetail: true }, { id: 'b', label: 'Another', hasDetail: true }] })).toEqual(['multiple-detail-options']);
	});
	it('validates imported multiselect maxima as positive integers without changing scale or numeric max semantics', () => {
		const imported: SurveyQuestion = {
			id: 'practices',
			category: 'Practice',
			type: 'multi',
			prompt: 'Which practices?',
			options: [{ id: 'reviews', label: 'Reviews' }, { id: 'testing', label: 'Testing' }]
		};

		expect(validateQuestion({ ...imported, max: 1 })).toEqual([]);
		expect(validateQuestion({ ...imported, max: undefined })).toEqual([]);
		expect(validateQuestion({ ...imported, max: 0 })).toContain('multi-max');
		expect(validateQuestion({ ...imported, max: -1 })).toContain('multi-max');
		expect(validateQuestion({ ...imported, max: 1.5 })).toContain('multi-max');
		expect(validateQuestion({ ...imported, max: Number.NaN })).toContain('multi-max');
		expect(validateQuestion({ ...imported, max: Number.POSITIVE_INFINITY })).toContain('multi-max');
		expect(validateQuestion({ ...imported, type: 'scale', min: 5, max: 1 })).toEqual(['scale-range']);
		expect(validateQuestion({ ...imported, type: 'numeric', min: 5, max: 1 })).toEqual(['numeric-range']);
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

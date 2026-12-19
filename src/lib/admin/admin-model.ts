import { normalizeShowWhen, type ShowWhenCondition, type ShowWhenOperator, type SurveyOption, type SurveyQuestion } from '../survey/model';

export interface QuestionChangeResult {
	questions: SurveyQuestion[];
	error?: 'locked' | 'branch-order';
}

export interface QuestionUpdateResult {
	question: SurveyQuestion;
	error?: 'locked';
}

export function createDraftQuestion(id: string, page: number): SurveyQuestion & { status: 'draft' } {
	return {
		id,
		category: 'New section',
		type: 'shortText',
		prompt: '',
		required: false,
		page,
		status: 'draft'
	};
}

export function normalizeQuestionCategory(category: unknown): string {
	if (typeof category !== 'string') return 'Uncategorized';
	const normalized = category.trim();
	return normalized || 'Uncategorized';
}

export function questionCategoryLabel(category: string | undefined, fallback = 'Uncategorized'): string {
	const normalized = category?.trim();
	return normalized || fallback;
}

type AdminQuestion = SurveyQuestion & { status?: 'draft' | 'published' | 'retired' };
type CloneIdKind = 'question' | 'option' | 'suboption';
type CentralAnswer = { id: string; usedBy: string[] };

export function reconcileCentralAnswerUsage<T extends CentralAnswer>(answers: T[], questions: SurveyQuestion[]): T[] {
	const usedBy = new Map<string, string[]>();
	for (const question of questions) {
		const answerIds = collectOptionAnswerIds(question.options);
		for (const answerId of answerIds) {
			const questionIds = usedBy.get(answerId) ?? [];
			if (!questionIds.includes(question.id)) questionIds.push(question.id);
			usedBy.set(answerId, questionIds);
		}
	}
	return answers.map((answer) => ({ ...answer, usedBy: usedBy.get(answer.id) ?? [] }));
}

function collectOptionAnswerIds(options?: SurveyOption[]): string[] {
	return (options ?? []).flatMap((option) => [
		...(option.answerId ? [option.answerId] : []),
		...collectOptionAnswerIds(option.subOptions)
	]);
}


export function assignCentralAnswer(
	question: SurveyQuestion,
	optionId: string,
	answerId: string | undefined,
	label: string
): SurveyQuestion {
	return {
		...question,
		options: question.options?.map((option) =>
			option.id === optionId ? { ...option, answerId, label } : option
		)
	};
}

export function moveQuestion(
	questions: SurveyQuestion[],
	questionId: string,
	direction: -1 | 1,
	locked: boolean
): QuestionChangeResult {
	if (locked) return { questions, error: 'locked' };
	const currentIndex = questions.findIndex((question) => question.id === questionId);
	const targetIndex = currentIndex + direction;
	if (currentIndex < 0 || targetIndex < 0 || targetIndex >= questions.length) return { questions };

	const reordered = [...questions];
	[reordered[currentIndex], reordered[targetIndex]] = [reordered[targetIndex], reordered[currentIndex]];
	if (hasInvalidBranchOrder(reordered)) return { questions, error: 'branch-order' };
	return { questions: reordered };
}

export function updateQuestion(
	question: SurveyQuestion,
	patch: Partial<SurveyQuestion>,
	locked: boolean
): QuestionUpdateResult {
	if (locked) return { question, error: 'locked' };
	return { question: { ...question, ...patch, id: question.id } };
}

const sampleQuestionIdPrefix = 'sample';
const sampleQuestionCategory = 'Sample questions';
const sampleShortTextType = 'shortText' as const;
const sampleSingleChoiceType = 'single' as const;
const sampleScaleType = 'scale' as const;
const sampleQuestionPageStep = 1;
const sampleScalePageOffset = 2;
const sampleScaleMinimum = 1;
const sampleScaleMaximum = 5;
const sampleShortTextPrompt = 'What is one architecture decision your team is revisiting?';
const sampleSingleChoicePrompt = 'Which architecture style best describes your primary system?';
const sampleScalePrompt = 'How confident are you in your current architecture direction?';
const sampleScaleMinimumLabel = 'Not confident';
const sampleScaleMaximumLabel = 'Very confident';
const sampleShortTextSuffix = 'short-text';
const sampleSingleChoiceSuffix = 'single-choice';
const sampleScaleSuffix = 'scale';
const sampleModularMonolithSuffix = 'modular-monolith';
const sampleServicesSuffix = 'services';
const sampleOtherSuffix = 'other';
const sampleModularMonolithLabel = 'Modular monolith';
const sampleServicesLabel = 'Distributed services';
const sampleOtherLabel = 'Something else';

export function createSampleQuestions(actionId: string, firstPage: number): SurveyQuestion[] {
	return [
		{
			id: `${sampleQuestionIdPrefix}-${actionId}-${sampleShortTextSuffix}`,
			category: sampleQuestionCategory,
			type: sampleShortTextType,
			prompt: sampleShortTextPrompt,
			required: true,
			page: firstPage
		},
		{
			id: `${sampleQuestionIdPrefix}-${actionId}-${sampleSingleChoiceSuffix}`,
			category: sampleQuestionCategory,
			type: sampleSingleChoiceType,
			prompt: sampleSingleChoicePrompt,
			required: true,
			options: [
				{ id: `${sampleQuestionIdPrefix}-${actionId}-${sampleModularMonolithSuffix}`, label: sampleModularMonolithLabel },
				{ id: `${sampleQuestionIdPrefix}-${actionId}-${sampleServicesSuffix}`, label: sampleServicesLabel },
				{ id: `${sampleQuestionIdPrefix}-${actionId}-${sampleOtherSuffix}`, label: sampleOtherLabel }
			],
			page: firstPage + sampleQuestionPageStep
		},
		{
			id: `${sampleQuestionIdPrefix}-${actionId}-${sampleScaleSuffix}`,
			category: sampleQuestionCategory,
			type: sampleScaleType,
			prompt: sampleScalePrompt,
			required: true,
			min: sampleScaleMinimum,
			max: sampleScaleMaximum,
			minLabel: sampleScaleMinimumLabel,
			maxLabel: sampleScaleMaximumLabel,
			page: firstPage + sampleScalePageOffset
		}
	];
}

export type QuestionValidationIssue = {
	questionId: string;
	questionPrompt: string;
	questionCategory: string;
	code: string;
	message: string;
};

const validationMessages: Record<string, string> = {
	category: 'Add a category so this question can be found and managed.',
	prompt: 'Add question text before publishing.',
	options: 'Add at least one response option.',
	'scale-range': 'The minimum must be lower than the maximum.',
	'numeric-range': 'The minimum cannot be greater than the maximum.',
	'multi-max': 'The maximum selections must be a positive whole number.',
	'max-length': 'The character limit must be a positive number.',
	'duplicate-option-id': 'Each response option needs a unique ID.',
	'empty-option': 'Every response option needs a label.',
	'multiple-detail-options': 'Only one response option can collect extra detail.',
	'branch-block': 'Add at least one condition to this conditional rule.',
	'branch-condition': 'Complete every condition in this conditional rule.',
	'branch-count': 'Use a non-negative whole number for the selected-count condition.',
	'branch-option': 'Choose an option for this conditional rule.',
	'branch-forward-reference': 'This conditional question refers to a later question. Move the controlling question earlier in the survey.',
	'branch-order': 'Move the controlling question earlier in the survey.',
	'branch-retired-question': 'Choose an active question as the controlling question.',
	'branch-self-reference': 'A question cannot use itself as its controlling question.',
	'branch-unknown-question': 'Choose an existing question as the controlling question.',
	'pipe-forward-reference': 'This prompt references a later question. Move the referenced question earlier in the survey.',
	'pipe-self-reference': 'A prompt cannot reference itself.',
	'pipe-unknown-question': 'This prompt references a question that does not exist.'
};

export function getQuestionValidationMessage(code: string): string {
	return validationMessages[code] ?? 'Review this question configuration before publishing.';
}

export function collectQuestionValidationIssues(questions: Array<SurveyQuestion & { status?: string }>): QuestionValidationIssue[] {
	const seen = new Set<string>();
	const issues: QuestionValidationIssue[] = [];
	for (const question of questions) {
		if (question.status === 'retired') continue;
		for (const code of validateQuestion(question, questions)) {
			const key = `${question.id}:${code}`;
			if (seen.has(key)) continue;
			seen.add(key);
			issues.push({
				questionId: question.id,
				questionPrompt: question.prompt,
				questionCategory: questionCategoryLabel(question.category),
				code,
				message: getQuestionValidationMessage(code)
			});
		}
	}
	return issues;
}

export function validateQuestion(question: SurveyQuestion, questions?: SurveyQuestion[]): string[] {
	const errors = [
		...validateBasicQuestion(question),
		...validateShowWhen(question, questions),
		...(questions ? validatePipedPrompt(question, questions) : [])
	];
	return [...new Set(errors)];
}
export function validateImportedPipedPrompts(imported: SurveyQuestion[], existing: SurveyQuestion[]): string[][] {
	const allQuestions = [...existing, ...imported];
	return imported.map((question) => validatePipedPrompt(question, allQuestions));
}


function validateBasicQuestion(question: SurveyQuestion): string[] {
	const errors: string[] = [];
	if (!question.category.trim()) errors.push('category');
	if (!question.prompt.trim()) errors.push('prompt');
	if (requiresOptions(question) && !question.options?.length) errors.push('options');
	if (question.type === 'scale' && (question.min ?? 1) >= (question.max ?? 5)) errors.push('scale-range');
	if (question.type === 'numeric' && (question.min ?? 0) > (question.max ?? Number.MAX_SAFE_INTEGER)) errors.push('numeric-range');
	if (question.maxLength !== undefined && question.maxLength < 1) errors.push('max-length');
	const optionIds = question.options?.map((option) => option.id) ?? [];
	if (new Set(optionIds).size !== optionIds.length) errors.push('duplicate-option-id');
	if (question.options?.some((option) => !option.label.trim())) errors.push('empty-option');
	if ((question.options?.filter((option) => option.hasDetail).length ?? 0) > 1) errors.push('multiple-detail-options');
	return errors;
}

function requiresOptions(question: SurveyQuestion): boolean {
	return ['single', 'multi', 'familiarity', 'dropdown'].includes(question.type);
}

function validatePipedPrompt(question: SurveyQuestion, questions: SurveyQuestion[]): string[] {
	const questionIndex = questions.findIndex((item) => item.id === question.id);
	const indexById = new Map(questions.map((item, index) => [item.id, index]));
	const errors: string[] = [];
	for (const match of question.prompt.matchAll(/\{\{answer:([^{}]+)\}\}/g)) {
		const referencedId = match[1]?.trim() ?? '';
		const referencedIndex = indexById.get(referencedId);
		if (referencedIndex === undefined) errors.push('pipe-unknown-question');
		else if (referencedId === question.id) errors.push('pipe-self-reference');
		else if (referencedIndex >= questionIndex) errors.push('pipe-forward-reference');
	}
	return errors;
}

function validateShowWhen(question: SurveyQuestion, questions?: SurveyQuestion[]): string[] {
	const rules = [question.showWhen, question.skipWhen];
	const errors = rules.flatMap((rule) => (normalizeShowWhen(rule)?.conditions ?? []).flatMap(validateConditionShape));
	return questions ? [...errors, ...rules.flatMap((rule) => validateBranchReferences(question, questions, rule))] : errors;
}

function validateConditionShape(condition: ShowWhenCondition): string[] {
	const errors: string[] = [];
	if (isCountOperator(condition.operator) && (!Number.isInteger(condition.count) || (condition.count ?? 0) < 0)) errors.push('branch-count');
	if (isOptionOperator(condition.operator) && !condition.optionId) errors.push('branch-option');
	return errors;
}

export function getDisplayRuleRoots<T extends SurveyQuestion & { status?: string }>(questions: T[], draftId: string | undefined): T[] {
	const draftIndex = questions.findIndex((question) => question.id === draftId);
	return (draftIndex < 0 ? [] : questions.slice(0, draftIndex)).filter((question) => question.status !== 'retired' && question.options?.length);
}

export function filterQuestions<T extends SurveyQuestion>(questions: T[], search: string, category = ''): T[] {
	const query = search.trim().toLowerCase();
	return questions.filter((question) => {
		const matchesCategory = !category || questionCategoryLabel(question.category) === category;
		const haystack = `${question.id} ${question.prompt} ${question.category} ${question.type}`.toLowerCase();
		return matchesCategory && (!query || haystack.includes(query));
	});
}

export function getQuestionCategories(questions: SurveyQuestion[]): string[] {
	return [...new Set(questions.map((question) => questionCategoryLabel(question.category)))].sort((left, right) => left.localeCompare(right));
}

export function createCloneIdFactory(questions: SurveyQuestion[], randomId: () => string = () => crypto.randomUUID()): (kind: CloneIdKind) => string {
	const usedIds = new Set<string>();
	for (const question of questions) {
		usedIds.add(question.id);
		for (const option of flattenOptions(question.options)) usedIds.add(option.id);
	}
	return (kind) => {
		let id = `${kind}-${randomId()}`;
		while (usedIds.has(id)) id = `${kind}-${randomId()}`;
		usedIds.add(id);
		return id;
	};
}

function flattenOptions(options?: SurveyOption[]): SurveyOption[] {
	return (options ?? []).flatMap((option) => [option, ...flattenOptions(option.subOptions)]);
}
export function cloneQuestion<T extends AdminQuestion>(question: T, createId: (kind: CloneIdKind) => string = (kind) => `${kind}-${crypto.randomUUID().slice(0, 8)}`): T {
	function cloneOption(option: SurveyOption, kind: CloneIdKind): SurveyOption {
		return {
			...option,
			id: createId(kind),
			subOptions: option.subOptions?.map((subOption) => cloneOption(subOption, 'suboption'))
		};
	}

	return {
		...question,
		id: createId('question'),
		status: 'draft',
		options: question.options?.map((option) => cloneOption(option, 'option'))
	};
}

function isOptionOperator(operator: ShowWhenOperator): boolean {
	return operator === 'selected' || operator === 'not-selected';
}

function isCountOperator(operator: ShowWhenOperator): boolean {
	return operator === 'count-at-least' || operator === 'count-at-most' || operator === 'count-equals';
}

function validateBranchReferences(
	question: SurveyQuestion,
	questions: SurveyQuestion[],
	rule: SurveyQuestion['showWhen']
): string[] {
	const questionIndex = questions.findIndex((item) => item.id === question.id);
	const indexById = new Map(questions.map((item, index) => [item.id, index]));
	return (normalizeShowWhen(rule)?.conditions ?? []).flatMap((condition) =>
		validateBranchCondition(condition, question, questionIndex, indexById, questions)
	);
}

function validateBranchCondition(
	condition: ShowWhenCondition,
	question: SurveyQuestion,
	questionIndex: number,
	indexById: Map<string, number>,
	questions: SurveyQuestion[]
): string[] {
	const controlling = questions.find((item) => item.id === condition.questionId);
	if (!controlling) return ['branch-unknown-question'];
	if (controlling.id === question.id) return ['branch-self-reference'];
	if ('status' in controlling && controlling.status === 'retired') return ['branch-retired-question'];

	const errors: string[] = [];
	if ((indexById.get(controlling.id) ?? Number.MAX_SAFE_INTEGER) >= questionIndex) errors.push('branch-forward-reference');
	if (isOptionOperator(condition.operator) && !controlling.options?.some((option) => option.id === condition.optionId)) errors.push('branch-option');
	if (isCountOperator(condition.operator) && controlling.type !== 'multi') errors.push('branch-count');
	return errors;
}

function hasInvalidBranchOrder(questions: SurveyQuestion[]): boolean {
	const indexById = new Map(questions.map((question, index) => [question.id, index]));
	return questions.some((question, branchIndex) =>
		[question.showWhen, question.skipWhen].some((rule) =>
			(normalizeShowWhen(rule)?.conditions ?? []).some((condition) => {
				const rootIndex = indexById.get(condition.questionId);
				return rootIndex === undefined || rootIndex >= branchIndex;
			})
		)
	);
}

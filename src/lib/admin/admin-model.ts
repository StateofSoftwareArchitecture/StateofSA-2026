import type { SurveyQuestion } from '../survey/model';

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

export function validateQuestion(question: SurveyQuestion): string[] {
	const errors: string[] = [];
	if (!question.category.trim()) errors.push('category');
	if (!question.prompt.trim()) errors.push('prompt');
	if (['single', 'multi', 'familiarity', 'dropdown'].includes(question.type) && (!question.options || question.options.length === 0)) {
		errors.push('options');
	}
	if (question.type === 'scale' && (question.min ?? 1) >= (question.max ?? 5)) errors.push('scale-range');
	if (question.type === 'numeric' && (question.min ?? 0) > (question.max ?? Number.MAX_SAFE_INTEGER)) errors.push('numeric-range');
	if (question.maxLength !== undefined && question.maxLength < 1) errors.push('max-length');
	const optionIds = question.options?.map((option) => option.id) ?? [];
	if (new Set(optionIds).size !== optionIds.length) errors.push('duplicate-option-id');
	if (question.options?.some((option) => !option.label.trim())) errors.push('empty-option');
	// An answer stores a single detail value, so only one option can collect it.
	if ((question.options?.filter((option) => option.hasDetail).length ?? 0) > 1) errors.push('multiple-detail-options');
	return errors;
}

function hasInvalidBranchOrder(questions: SurveyQuestion[]): boolean {
	const indexById = new Map(questions.map((question, index) => [question.id, index]));
	return questions.some((question) => {
		if (!question.showWhen) return false;
		const rootIndex = indexById.get(question.showWhen.questionId);
		const branchIndex = indexById.get(question.id);
		return rootIndex === undefined || branchIndex === undefined || rootIndex >= branchIndex;
	});
}

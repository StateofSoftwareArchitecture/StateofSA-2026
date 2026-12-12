import type { SurveyQuestion } from '../survey/model';

export interface QuestionChangeResult {
	questions: SurveyQuestion[];
	error?: 'locked' | 'branch-order';
}

export interface QuestionUpdateResult {
	question: SurveyQuestion;
	error?: 'locked';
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

export function createSampleQuestions(actionId: string, firstPage: number): SurveyQuestion[] {
	return [
		{
			id: `sample-${actionId}-short-text`,
			category: 'Sample questions',
			type: 'shortText',
			prompt: 'What is one architecture decision your team is revisiting?',
			required: true,
			page: firstPage
		},
		{
			id: `sample-${actionId}-single-choice`,
			category: 'Sample questions',
			type: 'single',
			prompt: 'Which architecture style best describes your primary system?',
			required: true,
			options: [
				{ id: `sample-${actionId}-modular-monolith`, label: 'Modular monolith' },
				{ id: `sample-${actionId}-services`, label: 'Distributed services' },
				{ id: `sample-${actionId}-other`, label: 'Something else' }
			],
			page: firstPage + 1
		},
		{
			id: `sample-${actionId}-scale`,
			category: 'Sample questions',
			type: 'scale',
			prompt: 'How confident are you in your current architecture direction?',
			required: true,
			min: 1,
			max: 5,
			minLabel: 'Not confident',
			maxLabel: 'Very confident',
			page: firstPage + 2
		}
	];
}

export function validateQuestion(question: SurveyQuestion): string[] {
	const errors: string[] = [];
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

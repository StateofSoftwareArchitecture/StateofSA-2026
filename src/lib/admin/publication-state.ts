import { normalizeQuestionCategory } from './admin-model';
import { normalizeShowWhen, type SurveyQuestion } from '../survey/model';

// draft: the survey is not published. new/changed/removing: differs from the live survey. live/retired: nothing to publish.
export type PublicationState = 'draft' | 'new' | 'live' | 'changed' | 'removing' | 'retired';

type ComparableQuestion = SurveyQuestion & { status?: string };

export interface QuestionPublication {
	state: PublicationState;
	changes: string[];
}

export interface PublicationSummary {
	byQuestion: ReadonlyMap<string, QuestionPublication>;
	counts: Record<PublicationState, number>;
	// Questions whose live version will change the next time the survey is published.
	pending: number;
}

// Only fields a participant can notice; status, page and timestamps are bookkeeping.
const participantFacingFields = [
	'category', 'type', 'prompt', 'description', 'required', 'skippable', 'options',
	'min', 'max', 'minLabel', 'maxLabel', 'maxLength', 'numericOnly', 'showWhen', 'skipWhen'
] as const;

function canonical(value: unknown): unknown {
	if (value === undefined || value === null || value === '') return null;
	if (Array.isArray(value)) return value.length ? value.map((item) => canonical(item)) : null;
	if (typeof value === 'object') {
		const entries = Object.entries(value as Record<string, unknown>)
			.map(([key, child]) => [key, canonical(child)] as const)
			.filter(([, child]) => child !== null)
			.sort(([left], [right]) => left.localeCompare(right));
		return entries.length ? Object.fromEntries(entries) : null;
	}
	return value;
}

function comparable(question: ComparableQuestion, field: (typeof participantFacingFields)[number]): unknown {
	switch (field) {
		case 'category': return normalizeQuestionCategory(question.category).toLowerCase();
		case 'required':
		case 'skippable':
		case 'numericOnly': return Boolean(question[field]);
		case 'showWhen':
		case 'skipWhen': return canonical(normalizeShowWhen(question[field]));
		default: return canonical(question[field]);
	}
}

function categoryKey(question: ComparableQuestion): string {
	return normalizeQuestionCategory(question.category).toLowerCase();
}

function changedFields(live: ComparableQuestion, published: ComparableQuestion): string[] {
	return participantFacingFields.filter((field) => JSON.stringify(comparable(live, field)) !== JSON.stringify(comparable(published, field)));
}

export function summarizePublication(
	questions: readonly ComparableQuestion[],
	publishedQuestions: readonly ComparableQuestion[],
	surveyPublished: boolean
): PublicationSummary {
	const byQuestion = new Map<string, QuestionPublication>();
	const counts: Record<PublicationState, number> = { draft: 0, new: 0, live: 0, changed: 0, removing: 0, retired: 0 };
	const snapshot = new Map(publishedQuestions.map((question) => [question.id, question]));

	// Compare order only within a category; automatic page assignment can regroup categories globally.
	const commonByCategory = new Map<string, string[]>();
	for (const question of questions) {
		const published = snapshot.get(question.id);
		if (question.status === 'retired' || !published || categoryKey(question) !== categoryKey(published)) continue;
		const categoryQuestions = commonByCategory.get(categoryKey(question)) ?? [];
		categoryQuestions.push(question.id);
		commonByCategory.set(categoryKey(question), categoryQuestions);
	}
	const moved = new Set<string>();
	for (const categoryQuestions of commonByCategory.values()) {
		const commonIds = new Set(categoryQuestions);
		const snapshotOrder = publishedQuestions.filter((question) => commonIds.has(question.id)).map((question) => question.id);
		categoryQuestions.forEach((id, index) => {
			if (snapshotOrder[index] !== id) moved.add(id);
		});
	}

	for (const question of questions) {
		const published = snapshot.get(question.id);
		const retired = question.status === 'retired';
		let publication: QuestionPublication;
		if (!surveyPublished) publication = { state: retired ? 'retired' : 'draft', changes: [] };
		else if (retired) publication = { state: published ? 'removing' : 'retired', changes: [] };
		else if (!published) publication = { state: 'new', changes: [] };
		else {
			const changes = [...changedFields(question, published), ...(moved.has(question.id) ? ['order'] : [])];
			publication = { state: changes.length ? 'changed' : 'live', changes };
		}
		byQuestion.set(question.id, publication);
		counts[publication.state] += 1;
	}

	return { byQuestion, counts, pending: surveyPublished ? counts.new + counts.changed + counts.removing : counts.draft };
}

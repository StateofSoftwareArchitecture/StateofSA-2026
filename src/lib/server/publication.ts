function isQuestionDocument(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function selectPublishedQuestionDocuments(
	survey: Record<string, unknown>,
	fallbackQuestions: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
	const snapshot = survey.publishedQuestions;
	return Array.isArray(snapshot) ? snapshot.filter(isQuestionDocument) : fallbackQuestions;
}

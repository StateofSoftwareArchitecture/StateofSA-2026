import type { ExhaustiveDataCollection } from '@sentry/core';

const dataCollection = {
	userInfo: false,
	cookies: false,
	httpHeaders: { request: false, response: false },
	httpBodies: [],
	urlQueryParams: false,
	graphQL: { document: false, variables: false },
	genAI: { inputs: false, outputs: false },
	mcp: { inputs: false, outputs: false },
	databaseQueryData: false,
	queues: false,
	stackFrameVariables: false,
	frameContextLines: 5
} satisfies ExhaustiveDataCollection;

export function createSentryOptions(dsn: string | undefined) {
	return {
		dsn,
		tracesSampleRate: 0.1,
		dataCollection
	};
}

import type { ErrorEvent, EventHint, ExhaustiveDataCollection } from '@sentry/core';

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

function beforeSend(event: ErrorEvent, _hint: EventHint): ErrorEvent | null {
	const message = event.exception?.values?.[0]?.value ?? event.message;
	return typeof message === 'string' && /^aborted$/i.test(message.trim()) ? null : event;
}

export function createSentryOptions(dsn: string | undefined, environment?: string, release?: string) {
	return {
		dsn,
		environment,
		release,
		tracesSampleRate: 0.1,
		dataCollection,
		beforeSend
	};
}

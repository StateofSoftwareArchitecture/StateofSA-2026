import { describe, expect, it } from 'vitest';
import { createSentryOptions } from './sentry';

describe('createSentryOptions', () => {
	it('passes through the DSN and uses the fixed tracing sample rate', () => {
		const options = createSentryOptions('https://public@example.ingest.sentry.io/123', 'staging', 'v0.10.0');

		expect(options.dsn).toBe('https://public@example.ingest.sentry.io/123');
		expect(options.environment).toBe('staging');
		expect(options.release).toBe('v0.10.0');
		expect(options.tracesSampleRate).toBe(0.1);
	});

	it('disables privacy-sensitive data collection categories', () => {
		const options = createSentryOptions('https://public@example.ingest.sentry.io/123');

		expect(options.dataCollection).toEqual({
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
		});
	});

	it('drops request-aborted errors but keeps actionable errors', () => {
		const beforeSend = createSentryOptions(undefined).beforeSend!;
		const aborted = { exception: { values: [{ value: 'aborted' }] } } as never;
		const actionable = { exception: { values: [{ value: 'database unavailable' }] } } as never;

		expect(beforeSend(aborted, {} as never)).toBeNull();
		expect(beforeSend(actionable, {} as never)).toBe(actionable);
	});

	it('returns a valid no-credential configuration without a DSN', () => {
		expect(() => createSentryOptions(undefined)).not.toThrow();
		expect(createSentryOptions(undefined).dsn).toBeUndefined();
	});
});

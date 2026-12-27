import { describe, expect, it, vi } from 'vitest';

const options = { dsn: 'configured-dsn', tracesSampleRate: 0.1 };
const publicDsn = 'https://public@example.ingest.sentry.io/123';
const publicEnvironment = 'staging';
const publicRelease = 'v0.10.0';
const createSentryOptionsCalls: Array<[string | undefined, string | undefined, string | undefined]> = [];
const initCalls: unknown[] = [];
const handleErrorWithSentryCalls: true[] = [];
const errorHandler = () => undefined;

const createSentryOptions = (
	dsn: string | undefined,
	environment: string | undefined,
	release: string | undefined
) => {
	createSentryOptionsCalls.push([dsn, environment, release]);
	return options;
};
const handleErrorWithSentry = () => {
	handleErrorWithSentryCalls.push(true);
	return errorHandler;
};
const init = (receivedOptions: unknown) => {
	initCalls.push(receivedOptions);
};

vi.mock('@sentry/sveltekit', () => ({
	handleErrorWithSentry,
	init
}));

vi.mock('$app/env/public', () => ({
	PUBLIC_SENTRY_DSN: publicDsn,
	PUBLIC_SENTRY_ENVIRONMENT: publicEnvironment,
	PUBLIC_SENTRY_RELEASE: publicRelease
}));

vi.mock('./lib/sentry', () => ({ createSentryOptions }));

const { handleError } = await import('./hooks.client');

describe('client Sentry entrypoint', () => {
	it('initializes Sentry with options created from the public DSN', () => {
		expect(createSentryOptionsCalls).toEqual([[publicDsn, publicEnvironment, publicRelease]]);
		expect(initCalls).toHaveLength(1);
		expect(initCalls[0]).toBe(options);
	});

	it('exports the Sentry error handler returned by the SDK', () => {
		expect(handleErrorWithSentryCalls).toHaveLength(1);
		expect(handleError).toBe(errorHandler);
	});
});

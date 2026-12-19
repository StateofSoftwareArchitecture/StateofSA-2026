import { describe, expect, it, vi } from 'vitest';

const options = { dsn: 'configured-dsn', tracesSampleRate: 0.1 };
const publicDsn = 'https://public@example.ingest.sentry.io/123';
const createSentryOptionsCalls: Array<string | undefined> = [];
const initCalls: unknown[] = [];

const createSentryOptions = (dsn: string | undefined) => {
	createSentryOptionsCalls.push(dsn);
	return options;
};
const init = (receivedOptions: unknown) => {
	initCalls.push(receivedOptions);
};

vi.mock('@sentry/sveltekit', () => ({ init }));

vi.mock('$app/env/public', () => ({ PUBLIC_SENTRY_DSN: publicDsn }));

vi.mock('./lib/sentry', () => ({ createSentryOptions }));

await import('./instrumentation.server');

describe('server Sentry entrypoint', () => {
	it('initializes Sentry with options created from the public DSN', () => {
		expect(createSentryOptionsCalls).toEqual([publicDsn]);
		expect(initCalls).toHaveLength(1);
		expect(initCalls[0]).toBe(options);
	});
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

class FakeStorage implements Storage {
	private readonly values = new Map<string, string>();

	readonly length = 0;

	clear(): void {
		this.values.clear();
	}

	getItem(key: string): string | null {
		return this.values.get(key) ?? null;
	}

	key(index: number): string | null {
		return [...this.values.keys()][index] ?? null;
	}

	removeItem(key: string): void {
		this.values.delete(key);
	}

	setItem(key: string, value: string): void {
		this.values.set(key, value);
	}
}

const storage = new FakeStorage();
const count = vi.fn();
const dispatchEvent = vi.fn<(event: CustomEvent<{ choice: 'granted' | 'denied' }>) => boolean>(
	() => true
);

vi.mock('@sentry/core', () => ({ metrics: { count } }));

Object.defineProperty(globalThis, 'window', {
	configurable: true,
	value: { localStorage: storage, dispatchEvent }
});

async function loadAnalytics(clearStorage = true) {
	if (clearStorage) storage.clear();
	vi.resetModules();
	return import('./analytics');
}

describe('consent-gated analytics', () => {
	beforeEach(() => {
		count.mockReset();
		dispatchEvent.mockReset();
	});

	it('starts unknown and does not emit before consent', async () => {
		const analytics = await loadAnalytics();

		expect(analytics.analyticsConsent).toBe('unknown');
		analytics.pageView('public');
		expect(analytics.getAnalyticsConsent()).toBe('unknown');

		expect(count).not.toHaveBeenCalled();
	});

	it('denies analytics and persists only the versioned choice', async () => {
		const analytics = await loadAnalytics();

		analytics.setAnalyticsConsent('denied');
		analytics.surveyStart();

		expect(analytics.analyticsConsent).toBe('denied');
		expect(analytics.getAnalyticsConsent()).toBe('denied');
		expect(storage.getItem('stateofsa.analytics-consent.v1')).toBe(
			JSON.stringify({ version: 1, choice: 'denied' })
		);
		expect(count).not.toHaveBeenCalled();
	});

	it('restores a granted choice and revocation blocks subsequent events', async () => {
		const analytics = await loadAnalytics();

		analytics.setAnalyticsConsent('granted');
		expect(analytics.analyticsConsent).toBe('granted');
		expect(storage.getItem('stateofsa.analytics-consent.v1')).toBe(
			JSON.stringify({ version: 1, choice: 'granted' })
		);

		const restored = await loadAnalytics(false);
		expect(restored.analyticsConsent).toBe('granted');
		restored.pageView('public');
		restored.setAnalyticsConsent('denied');
		restored.surveyCompletion();

		expect(count).toHaveBeenCalledTimes(1);
		expect(count).toHaveBeenLastCalledWith('page_view', 1, {
			attributes: { route_category: 'public' }
		});
		expect(storage.getItem('stateofsa.analytics-consent.v1')).toBe(
			JSON.stringify({ version: 1, choice: 'denied' })
		);
	});

	it('emits exactly the five bounded metrics and attributes', async () => {
		const analytics = await loadAnalytics();
		analytics.setAnalyticsConsent('granted');

		analytics.pageView('survey');
		analytics.surveyStart();
		analytics.surveyCompletion();
		analytics.adminSave('success');
		analytics.adminPublish('failure');

		expect(count.mock.calls).toEqual([
			['page_view', 1, { attributes: { route_category: 'survey' } }],
			['survey_start', 1, { attributes: {} }],
			['survey_completion', 1, { attributes: {} }],
			['admin_save', 1, { attributes: { result: 'success' } }],
			['admin_publish', 1, { attributes: { result: 'failure' } }]
		]);
	});

	it('dispatches consent events for granted and denied choices', async () => {
		const analytics = await loadAnalytics();

		analytics.setAnalyticsConsent('granted');
		analytics.setAnalyticsConsent('denied');

		expect(dispatchEvent).toHaveBeenCalledTimes(2);
		expect(dispatchEvent.mock.calls.map(([event]) => ({
			type: event.type,
			detail: event.detail
		}))).toEqual([
			{
				type: 'stateofsa:analytics-consent',
				detail: { choice: 'granted' }
			},
			{
				type: 'stateofsa:analytics-consent',
				detail: { choice: 'denied' }
			}
		]);
	});

	it('rejects unbounded route and result values without emitting', async () => {
		const analytics = await loadAnalytics();
		analytics.setAnalyticsConsent('granted');

		analytics.pageView('private' as never);
		analytics.adminSave('unexpected' as never);
		analytics.adminPublish('unexpected' as never);

		expect(count).not.toHaveBeenCalled();
	});

	it('does not expose an arbitrary event API', async () => {
		const analytics = await loadAnalytics();

		expect(Object.keys(analytics).sort()).toEqual([
			'adminPublish',
			'adminSave',
			'analyticsConsent',
			'getAnalyticsConsent',
			'pageView',
			'setAnalyticsConsent',
			'surveyCompletion',
			'surveyStart'
		]);
		expect('track' in analytics).toBe(false);
		expect('emit' in analytics).toBe(false);
	});

	it('swallows metric emission errors', async () => {
		const analytics = await loadAnalytics();
		analytics.setAnalyticsConsent('granted');
		count.mockImplementationOnce(() => {
			throw new Error('metrics unavailable');
		});

		expect(() => analytics.surveyStart()).not.toThrow();
		expect(count).toHaveBeenCalledWith('survey_start', 1, { attributes: {} });
	});
});

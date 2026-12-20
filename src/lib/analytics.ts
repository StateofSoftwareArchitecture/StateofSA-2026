import { metrics } from '@sentry/core';

const CONSENT_KEY = 'stateofsa.analytics-consent.v1';
const CONSENT_VERSION = 1;
const ROUTE_CATEGORIES = ['public', 'survey', 'admin'] as const;
const RESULTS = ['success', 'failure'] as const;

type StoredConsent = {
	version: typeof CONSENT_VERSION;
	choice: Exclude<AnalyticsConsent, 'unknown'>;
};

export type AnalyticsConsent = 'unknown' | 'granted' | 'denied';
export type AnalyticsRouteCategory = (typeof ROUTE_CATEGORIES)[number];
export type AnalyticsResult = (typeof RESULTS)[number];

function isConsentChoice(value: unknown): value is StoredConsent['choice'] {
	return value === 'granted' || value === 'denied';
}

function parseStoredConsent(raw: string): AnalyticsConsent {
	try {
		const parsed = JSON.parse(raw) as StoredConsent;
		return parsed.version === CONSENT_VERSION && isConsentChoice(parsed.choice)
			? parsed.choice
			: 'unknown';
	} catch {
		return 'unknown';
	}
}

function readAnalyticsConsent(): AnalyticsConsent {
	if (typeof window === 'undefined') return 'unknown';

	try {
		const raw = window.localStorage?.getItem(CONSENT_KEY);
		return raw ? parseStoredConsent(raw) : 'unknown';
	} catch {
		return 'unknown';
	}
}

function persistAnalyticsConsent(choice: Exclude<AnalyticsConsent, 'unknown'>): void {
	if (typeof window === 'undefined') return;

	try {
		window.localStorage?.setItem(
			CONSENT_KEY,
			JSON.stringify({ version: CONSENT_VERSION, choice } satisfies StoredConsent)
		);
	} catch {
		return;
	}
}

export let analyticsConsent: AnalyticsConsent = readAnalyticsConsent();

export function getAnalyticsConsent(): AnalyticsConsent {
	return analyticsConsent;
}

export function setAnalyticsConsent(choice: Exclude<AnalyticsConsent, 'unknown'>): void {
	if (!isConsentChoice(choice)) return;

	analyticsConsent = choice;
	persistAnalyticsConsent(choice);

	if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
		window.dispatchEvent(new CustomEvent('stateofsa:analytics-consent', { detail: { choice } }));
	}
}

function emit(name: string, attributes: Record<string, string>): void {
	if (typeof window === 'undefined' || analyticsConsent !== 'granted') return;

	try {
		metrics.count(name, 1, { attributes });
	} catch {
		return;
	}
}

export function pageView(routeCategory: AnalyticsRouteCategory): void {
	if (!ROUTE_CATEGORIES.includes(routeCategory)) return;

	emit('page_view', { route_category: routeCategory });
}

export function surveyStart(): void {
	emit('survey_start', {});
}

export function surveyCompletion(): void {
	emit('survey_completion', {});
}

export function adminSave(result: AnalyticsResult): void {
	if (!RESULTS.includes(result)) return;

	emit('admin_save', { result });
}

export function adminPublish(result: AnalyticsResult): void {
	if (!RESULTS.includes(result)) return;

	emit('admin_publish', { result });
}

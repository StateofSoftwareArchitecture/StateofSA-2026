export type AnalyticsConsent = 'unknown' | 'granted' | 'denied';

export interface AnalyticsStorage {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

export type AnalyticsGtag = (...args: unknown[]) => void;

export interface AnalyticsPageViewInput {
	url: URL | string;
	title?: string;
	referrer?: string;
}

export interface AnalyticsPageView {
	page_path: string;
	page_location: string;
	page_title?: string;
	page_referrer?: string;
	source?: string;
	medium?: string;
	campaign?: string;
}

export type AnalyticsEvent = AnalyticsPageView;

export interface AnalyticsClient {
	trackPageView(input: AnalyticsPageViewInput): boolean;
	revoke(): void;
}

export interface AnalyticsClientOptions {
	measurementId?: string;
	consent?: AnalyticsConsent;
	gtag?: AnalyticsGtag;
}

export const ANALYTICS_CONSENT_STORAGE_KEY = 'stateofsa.analytics.consent';

const privacyConfig = {
	send_page_view: false,
	client_storage: 'none',
	allow_google_signals: false,
	allow_ad_personalization_signals: false,
	anonymize_ip: true
} as const;

const publicAnalyticsPaths: Record<string, true> = {
	'/': true,
	'/about': true,
	'/contact': true,
	'/survey': true
};

const multiLabelPublicSuffixes: Record<string, true> = {
	'co.uk': true,
	'com.au': true,
	'co.nz': true,
	'co.za': true,
	'com.br': true,
	'co.jp': true
};

export function getAnalyticsStorage(): AnalyticsStorage | undefined {
	if (typeof localStorage === 'undefined') return undefined;

	return {
		getItem: (key) => localStorage.getItem(key),
		setItem: (key, value) => localStorage.setItem(key, value),
		removeItem: (key) => localStorage.removeItem(key)
	};
}

export function getAnalyticsConsent(storage: AnalyticsStorage | undefined): AnalyticsConsent {
	if (!storage) return 'unknown';

	try {
		const value = storage.getItem(ANALYTICS_CONSENT_STORAGE_KEY);
		return value === 'granted' || value === 'denied' ? value : 'unknown';
	} catch {
		return 'unknown';
	}
}

export function setAnalyticsConsent(storage: AnalyticsStorage | undefined, consent: Exclude<AnalyticsConsent, 'unknown'>): void {
	if (!storage) return;

	try {
		storage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, consent);
	} catch {
		// Storage can be unavailable or blocked by browser privacy settings.
	}
}

export function getConfiguredMeasurementId(env: Record<string, unknown> = import.meta.env): string | undefined {
	const value = typeof env.PUBLIC_ANALYTICS_MEASUREMENT_ID === 'string' ? env.PUBLIC_ANALYTICS_MEASUREMENT_ID : '';
	return normalizeMeasurementId(value);
}

export function createAnalyticsClient(options: AnalyticsClientOptions): AnalyticsClient | null {
	if (options.consent !== 'granted') return null;

	const measurementId = normalizeMeasurementId(options.measurementId) ?? getConfiguredMeasurementId();
	if (!measurementId) return null;

	const transport = options.gtag ?? createBrowserGtag(measurementId);
	if (!transport) return null;

	transport('config', measurementId, privacyConfig);
	if (typeof window !== 'undefined') {
		(window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = false;
	}
	let enabled = true;

	return {
		trackPageView: (input) => {
			if (!enabled) return false;
			const pageView = createPageViewEvent(input);
			if (!pageView) return false;
			transport('event', 'page_view', pageView);
			return true;
		},
		revoke: () => {
			enabled = false;
			if (typeof window !== 'undefined') {
				(window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = true;
			}
		}
	};
}

export function createPageViewEvent(input: AnalyticsPageViewInput): AnalyticsPageView | null {
	const url = parseUrl(input.url);
	if (!url) return null;

	const pagePath = sanitizePagePath(url);
	if (!pagePath) return null;

	const pageView: AnalyticsPageView = {
		page_path: pagePath,
		page_location: `${url.origin}${pagePath}`
	};
	const title = sanitizeText(input.title);
	const referrer = sanitizeReferrer(input.referrer);
	if (title) pageView.page_title = title;
	if (referrer) pageView.page_referrer = referrer;

	for (const [parameter, field] of [
		['utm_source', 'source'],
		['utm_medium', 'medium'],
		['utm_campaign', 'campaign']
	] as const) {
		const value = sanitizeCampaignValue(url.searchParams.get(parameter));
		if (value) pageView[field] = value;
	}

	return pageView;
}

function sanitizePagePath(url: URL): string | undefined {
	const normalized = url.pathname.replace(/\/+$/, '') || '/';
	if (!publicAnalyticsPaths[normalized]) return undefined;
	if (normalized === '/survey' && url.searchParams.has('preview')) return undefined;
	return normalized;
}

function normalizeMeasurementId(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const normalized = value.trim();
	return /^G-[A-Z0-9]+$/i.test(normalized) ? normalized : undefined;
}

function parseUrl(value: URL | string): URL | null {
	try {
		return value instanceof URL ? value : new URL(value, 'https://stateofsa.invalid');
	} catch {
		return null;
	}
}

function sanitizeText(value: string | undefined): string | undefined {
	if (!value) return undefined;
	const normalized = value.trim();
	if (!/^[\w .,:;!?()/'"&+/-]{1,200}$/u.test(normalized)) return undefined;
	return looksLikeIdentifier(normalized) ? undefined : normalized;
}

function sanitizeCampaignValue(value: string | null): string | undefined {
	if (!value) return undefined;
	const normalized = value.trim();
	if (!/^[A-Za-z][A-Za-z0-9 ._-]{0,99}$/.test(normalized)) return undefined;
	return looksLikeIdentifier(normalized) ? undefined : normalized;
}

function sanitizeReferrer(value: string | undefined): string | undefined {
	if (!value) return undefined;

	try {
		const referrer = new URL(value);
		if (referrer.protocol !== 'http:' && referrer.protocol !== 'https:') return undefined;

		const labels = referrer.hostname.split('.').filter(Boolean);
		const suffix = labels.slice(-2).join('.');
		const registrableLabelCount = multiLabelPublicSuffixes[suffix] ? 3 : 2;
		if (labels.length < registrableLabelCount) return undefined;

		const registrableLabels = labels.slice(-registrableLabelCount);
		if (registrableLabels.some((label) => looksLikeHostIdentifier(label))) return undefined;

		const subdomains = labels.slice(0, -registrableLabelCount);
		const host = subdomains.some((label) => looksLikeHostIdentifier(label))
			? registrableLabels.join('.')
			: labels.join('.');
		return `${referrer.protocol}//${host}${referrer.port ? `:${referrer.port}` : ''}`;
	} catch {
		return undefined;
	}
}

function looksLikeIdentifier(value: string): boolean {
	const normalized = value.trim();
	const compact = normalized.replace(/[\s._-]/g, '');
	if (normalized.includes('@')) return true;
	if (/(^|[-_.])(id|uid|user|account|member|participant|session|token|auth|profile|customer)([-_.]|$)/i.test(normalized)) {
		return true;
	}
	if (/^\d+$/.test(compact)) return true;
	if (/^[a-z]+\d+$/i.test(compact)) return true;
	return compact.length >= 16 && /[a-z]/i.test(compact) && /\d/.test(compact);
}

function looksLikeHostIdentifier(value: string): boolean {
	return looksLikeIdentifier(value) || /^[a-f0-9]{8,}$/i.test(value);
}

function createBrowserGtag(measurementId: string): AnalyticsGtag | null {
	if (typeof window === 'undefined' || typeof document === 'undefined') return null;

	const browserWindow = window as typeof window & { dataLayer?: unknown[]; gtag?: AnalyticsGtag };
	if (browserWindow.gtag) return browserWindow.gtag;

	const dataLayer = browserWindow.dataLayer ?? [];
	browserWindow.dataLayer = dataLayer;
	const gtag: AnalyticsGtag = (...args) => dataLayer.push(args);
	browserWindow.gtag = gtag;

	const script = document.createElement('script');
	script.async = true;
	script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
	script.setAttribute('data-stateofsa-analytics', measurementId);
	document.head.appendChild(script);
	gtag('js', new Date());

	return gtag;
}

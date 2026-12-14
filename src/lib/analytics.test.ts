import { describe, expect, it, vi } from 'vitest';
import {
	ANALYTICS_CONSENT_STORAGE_KEY,
	createAnalyticsClient,
	getAnalyticsConsent,
	setAnalyticsConsent,
	type AnalyticsStorage
} from './analytics';
import { analyticsUi } from './locales/en';

function createStorage(): AnalyticsStorage {
	const values = new Map<string, string>();
	return {
		getItem: (key) => values.get(key) ?? null,
		setItem: (key, value) => values.set(key, value),
		removeItem: (key) => values.delete(key)
	};
}

describe('analytics privacy boundary', () => {
	it('keeps consent unknown until the visitor makes an explicit choice', () => {
		const storage = createStorage();

		expect(getAnalyticsConsent(storage)).toBe('unknown');

		setAnalyticsConsent(storage, 'granted');
		expect(storage.getItem(ANALYTICS_CONSENT_STORAGE_KEY)).toBe('granted');
		expect(getAnalyticsConsent(storage)).toBe('granted');

		setAnalyticsConsent(storage, 'denied');
		expect(getAnalyticsConsent(storage)).toBe('denied');
	});

	it('does not initialize or send analytics without granted consent', () => {
		const gtag = vi.fn();

		expect(createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'unknown', gtag })).toBeNull();
		expect(createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'denied', gtag })).toBeNull();
		expect(gtag).not.toHaveBeenCalled();
	});

	it('is a safe no-op when the public measurement id is not configured', () => {
		const gtag = vi.fn();

		expect(createAnalyticsClient({ consent: 'granted', gtag })).toBeNull();
		expect(gtag).not.toHaveBeenCalled();
	});

	it('configures the analytics provider without persistent or advertising identifiers', () => {
		const gtag = vi.fn();
		const client = createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag });

		expect(client).not.toBeNull();
		expect(gtag).toHaveBeenCalledWith(
			'config',
			'G-TEST123',
			expect.objectContaining({
				send_page_view: false,
				client_storage: 'none',
				allow_google_signals: false,
				allow_ad_personalization_signals: false,
				anonymize_ip: true
			})
		);
	});

	it('sends only public page and coarse referrer data after consent', () => {
		const gtag = vi.fn();
		const client = createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag });

		client?.trackPageView({
			url: 'https://survey.example/about?email=person@example.com&utm_source=newsletter&utm_medium=email&utm_campaign=Alice',
			title: 'Alice',
			referrer: 'https://search.example/results?q=person@example.com'
		});

		expect(gtag).toHaveBeenCalledWith('event', 'page_view', {
			page_path: '/about',
			page_location: 'https://survey.example/about',
			page_referrer: 'https://search.example'
		});
		const pageViewCall = gtag.mock.calls.find(([command, eventName]) => command === 'event' && eventName === 'page_view');
		expect(JSON.stringify(pageViewCall)).not.toContain('Alice');
		expect(JSON.stringify(pageViewCall)).not.toContain('person@example.com');
	});

	it('does not track authenticated survey, account, or administration paths', () => {
		const gtag = vi.fn();
		const client = createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag });

		expect(client?.trackPageView({ url: 'https://survey.example/survey' })).toBe(false);
		expect(client?.trackPageView({ url: 'https://survey.example/survey?preview=1' })).toBe(false);
		expect(client?.trackPageView({ url: 'https://survey.example/profile/results/participant-123' })).toBe(false);
		expect(gtag).toHaveBeenCalledTimes(1);
	});

	it('redacts query and hash identifiers from page locations', () => {
		const gtag = vi.fn();
		const client = createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag });

		client?.trackPageView({
			url: 'https://survey.example/about?email=person@example.com&utm_source=newsletter#token-123',
			title: 'Alice'
		});

		expect(gtag).toHaveBeenCalledWith('event', 'page_view', expect.objectContaining({
			page_path: '/about',
			page_location: 'https://survey.example/about'
		}));
		const pageViewCall = gtag.mock.calls.find(([command, eventName]) => command === 'event' && eventName === 'page_view');
		expect(JSON.stringify(pageViewCall)).not.toContain('person@example.com');
		expect(JSON.stringify(pageViewCall)).not.toContain('token-123');
	});

	it('does not send campaign values from public page URLs', () => {
		const gtag = vi.fn();
		const client = createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag });

		client?.trackPageView({
			url: 'https://survey.example/about?utm_source=member-123456789&utm_medium=email&utm_campaign=Alice'
		});

		expect(gtag).toHaveBeenCalledWith('event', 'page_view', {
			page_path: '/about',
			page_location: 'https://survey.example/about'
		});
	});

	it('strips identifier-bearing referrer subdomains and query strings', () => {
		const gtag = vi.fn();
		const client = createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag });

		client?.trackPageView({
			url: 'https://survey.example/about',
			referrer: 'https://member-123.example.com/results?email=person@example.com#token'
		});

		expect(gtag).toHaveBeenCalledWith('event', 'page_view', {
			page_path: '/about',
			page_location: 'https://survey.example/about',
			page_referrer: 'https://example.com'
		});
	});

	it('does not track preview or administrative paths', () => {
		const gtag = vi.fn();
		const client = createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag });

		expect(client?.trackPageView({ url: 'https://survey.example/survey?preview=1' })).toBe(false);
		expect(client?.trackPageView({ url: 'https://survey.example/admin?utm_source=newsletter' })).toBe(false);
		expect(client?.trackPageView({ url: 'https://survey.example/login?returnTo=%2Fprofile' })).toBe(false);
		expect(gtag).toHaveBeenCalledTimes(1);
	});

	it('exposes an explicit analytics disclosure for the consent UI', () => {
		expect(analyticsUi.consentDescription).toContain('Google Analytics');
		expect(analyticsUi.consentDescription).toContain('page paths');
		expect(analyticsUi.consentDescription).toContain('coarse referrer domain');
		expect(analyticsUi.consentDescription).toContain('survey responses');
		expect(analyticsUi.consentDescription).toContain('account details');
		expect(analyticsUi.consentPrivacyLink).toBe('Read the analytics privacy details');
		expect(analyticsUi.consentPrivacyHref).toBe('/about#analytics-privacy');
	});

	it('clears the provider disable flag when consent is granted again', () => {
		const browserWindow: Record<string, unknown> = { 'ga-disable-G-TEST123': true };
		vi.stubGlobal('window', browserWindow);

		try {
			createAnalyticsClient({ measurementId: 'G-TEST123', consent: 'granted', gtag: vi.fn() });
			expect(browserWindow['ga-disable-G-TEST123']).toBe(false);
		} finally {
			vi.unstubAllGlobals();
		}
	});
});

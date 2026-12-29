import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';
import { describe, expect, it } from 'vitest';

const CONSENT_KEY = 'stateofsa.analytics-consent.v1';
const SCRIPT_ID = 'stateofsa-google-tag-manager';
const GTM_URL = 'https://www.googletagmanager.com/gtm.js?id=GTM-TMBN4S6K';
const loaderSource = readFileSync(
	fileURLToPath(new URL('../../static/analytics-loader.js', import.meta.url)),
	'utf8'
);

function createWindow(consentRecord?: string): DOMWindow {
	const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
		url: 'https://stateofsa.test/',
		runScripts: 'dangerously'
	});

	if (consentRecord !== undefined) {
		dom.window.localStorage.setItem(CONSENT_KEY, consentRecord);
	}

	dom.window.eval(loaderSource);
	return dom.window;
}

function getGtmScripts(window: DOMWindow): HTMLScriptElement[] {
	return [...window.document.querySelectorAll<HTMLScriptElement>(`#${SCRIPT_ID}`)];
}

describe('consent-gated Google Tag Manager loader', () => {
	it('loads one async GTM script and initializes the data layer for granted persisted consent', () => {
		const window = createWindow(JSON.stringify({ version: 1, choice: 'granted' }));

		const scripts = getGtmScripts(window);
		expect(scripts).toHaveLength(1);
		expect(scripts[0].async).toBe(true);
		expect(scripts[0].getAttribute('src')).toBe(GTM_URL);
		expect(window.dataLayer).toHaveLength(1);
		const initialization = Array.from(window.dataLayer[0] as ArrayLike<unknown>);
		expect(initialization[0]).toBe('js');
		expect(initialization[1]).toBeInstanceOf(window.Date);
	});

	it.each([
		['denied', JSON.stringify({ version: 1, choice: 'denied' })],
		['unknown', JSON.stringify({ version: 1, choice: 'unknown' })],
		['missing', undefined],
		['malformed', '{not-json'],
		['stale version', JSON.stringify({ version: 2, choice: 'granted' })]
	])('does not load GTM for %s persisted consent', (_label, consentRecord) => {
		const window = createWindow(consentRecord);

		expect(getGtmScripts(window)).toHaveLength(0);
	});

	it('loads GTM after a granted consent event without persisted consent', () => {
		const window = createWindow();

		window.dispatchEvent(
			new window.CustomEvent('stateofsa:analytics-consent', { detail: { choice: 'granted' } })
		);

		expect(getGtmScripts(window)).toHaveLength(1);
	});

	it('does not duplicate the GTM script for repeated grant events', () => {
		const window = createWindow();
		const grant = () =>
			window.dispatchEvent(
				new window.CustomEvent('stateofsa:analytics-consent', { detail: { choice: 'granted' } })
			);

		grant();
		grant();

		expect(getGtmScripts(window)).toHaveLength(1);
	});

	it('does not load GTM for a denial event', () => {
		const window = createWindow();

		window.dispatchEvent(
			new window.CustomEvent('stateofsa:analytics-consent', { detail: { choice: 'denied' } })
		);

		expect(getGtmScripts(window)).toHaveLength(0);
	});

	it('still loads GTM after a grant event when storage reads fail', () => {
		const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', {
			url: 'https://stateofsa.test/',
			runScripts: 'dangerously'
		});
		Object.defineProperty(dom.window, 'localStorage', {
			configurable: true,
			value: { getItem: () => { throw new Error('storage unavailable'); } }
		});

		dom.window.eval(loaderSource);
		dom.window.dispatchEvent(
			new dom.window.CustomEvent('stateofsa:analytics-consent', { detail: { choice: 'granted' } })
		);

		expect(getGtmScripts(dom.window)).toHaveLength(1);
	});
});

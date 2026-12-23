import { getContext, setContext } from 'svelte';
import { localeCookieName, type Locale } from './index';

const localeContextKey = Symbol('stateofsa-locale');
const localeCookieLifetimeSeconds = 31_536_000;

export type LocaleContext = {
	readonly locale: Locale;
	setLocale: (locale: Locale) => void;
};

export function persistLocaleCookie(locale: Locale): void {
	if (typeof document === 'undefined') return;
	document.cookie = `${localeCookieName}=${encodeURIComponent(locale)}; Path=/; Max-Age=${localeCookieLifetimeSeconds}; SameSite=Lax`;
}

export function provideLocaleContext(initialLocale: Locale): LocaleContext {
	let current = $state(initialLocale);
	const context: LocaleContext = {
		get locale() {
			return current;
		},
		setLocale(nextLocale) {
			current = nextLocale;
			persistLocaleCookie(nextLocale);
		}
	};
	setContext(localeContextKey, context);
	return context;
}

export function getLocaleContext(): LocaleContext | undefined {
	return getContext<LocaleContext>(localeContextKey);
}

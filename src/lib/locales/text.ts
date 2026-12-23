import type { Locale } from './index';

export type SupportedLocale = Locale;

export function localizedText(value: unknown, locale: SupportedLocale): string | undefined {
	if (typeof value === 'string') return value;
	if (!value || typeof value !== 'object') return undefined;
	const localized = value as Record<string, unknown>;
	const selected = localized[locale];
	if (typeof selected === 'string' && selected.trim()) return selected;
	const english = localized.EN;
	if (typeof english === 'string' && english.trim()) return english;
	return Object.values(localized).find((candidate): candidate is string => typeof candidate === 'string' && Boolean(candidate.trim()));
}

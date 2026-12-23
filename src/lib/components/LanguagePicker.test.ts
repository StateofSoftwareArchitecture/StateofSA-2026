/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/svelte';
import { expect, it, vi } from 'vitest';
import LanguagePicker from './LanguagePicker.svelte';
import { persistLocaleCookie } from '../locales/context.svelte';
import type { Locale } from '../locales';

it('selects canonical PT-BR, exposes an accessible language label, and persists the locale cookie', async () => {
	const onLocaleChange = vi.fn((locale: Locale) => persistLocaleCookie(locale));
	const cookieSetter = vi.spyOn(Document.prototype, 'cookie', 'set');

	render(LanguagePicker, { locale: 'en', onLocaleChange });

	expect(screen.getByLabelText('Language')).toBeTruthy();
	await fireEvent.change(screen.getByLabelText('Language'), { target: { value: 'pt-BR' } });

	expect(onLocaleChange).toHaveBeenCalledWith('pt-BR');
	expect(cookieSetter).toHaveBeenCalledWith(expect.stringContaining('stateofsa-locale=pt-BR'));
	expect(cookieSetter).toHaveBeenCalledWith(expect.stringContaining('Path=/'));
	expect(cookieSetter).toHaveBeenCalledWith(expect.stringContaining('SameSite=Lax'));
	expect(cookieSetter).toHaveBeenCalledWith(expect.stringContaining('Max-Age=31536000'));
});

it('exposes Spanish and Ukrainian as enabled canonical options', () => {
	render(LanguagePicker, { locale: 'en', onLocaleChange: vi.fn() });

	expect(screen.getByRole('option', { name: 'ES' })).toBeTruthy();
	expect(screen.getByRole('option', { name: 'UK-UA' })).toBeTruthy();
	expect(screen.getByRole('option', { name: 'ES' }).getAttribute('disabled')).toBeNull();
	expect(screen.getByRole('option', { name: 'UK-UA' }).getAttribute('disabled')).toBeNull();
});

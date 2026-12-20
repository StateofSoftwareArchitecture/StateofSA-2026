/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import HomePage from '../../routes/+page.svelte';

it('makes the entire sponsor card the IcePanel link', () => {
	render(HomePage, { data: { surveyStatus: 'open' } } as never);

	const card = screen.getByRole('link', { name: 'Icepanel sponsorship' });
	expect(card.classList.contains('sponsor-name')).toBe(true);
	expect(card.classList.contains('sponsor-white-bg')).toBe(true);
	expect(card.querySelector('img')?.getAttribute('alt')).toBe('Icepanel sponsorship');
	expect(card.getAttribute('href')).toBe('https://icepanel.io');
});

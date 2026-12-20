/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import Sponsors from './Sponsors.svelte';
import { defaultSponsors } from '../sponsors';

type Sponsor = {
	id: string;
	name: string;
	href: string;
	imageUrl?: string;
	imageAlt: string;
};

it('keeps the default sponsor logo on a stable public URL', () => {
	expect(defaultSponsors[0]?.imageUrl).toBe('/icepanel_logo.png');
});

it('renders each configured sponsor as a secure external link', () => {
	render(Sponsors, {
		sponsors: [{
			id: 'icepanel',
			name: 'IcePanel',
			href: 'https://icepanel.io/',
			imageUrl: '/icepanel-logo.png',
			imageAlt: 'Icepanel sponsorship'
		}] satisfies Sponsor[]
	} as never);

	const link = screen.getByRole('link', { name: 'Icepanel sponsorship' });
	expect(link.getAttribute('href')).toBe('https://icepanel.io/');
	expect(link.getAttribute('target')).toBe('_blank');
	expect(link.getAttribute('rel')).toBe('noopener noreferrer');
	expect(screen.getByRole('img', { name: 'Icepanel sponsorship' }).getAttribute('src')).toBe('/icepanel-logo.png');
});

it('renders a text fallback when a sponsor has no image', () => {
	render(Sponsors, {
		sponsors: [{ id: 'custom', name: 'Custom sponsor', href: 'https://example.com/', imageAlt: 'Custom sponsor' }]
	} as never);

	expect(screen.getByRole('link', { name: 'Custom sponsor' })).toBeTruthy();
});

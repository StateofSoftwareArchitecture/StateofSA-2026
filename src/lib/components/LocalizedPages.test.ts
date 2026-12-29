/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';

const testState = vi.hoisted(() => ({
	locale: 'pt-BR' as const,
	fetchTeamMembers: vi.fn(async () => []),
	fetchAvailableAdministrators: vi.fn(async () => [])
}));

vi.mock('../locales/context.svelte', () => ({
	getLocaleContext: () => ({ locale: testState.locale, setLocale: vi.fn() })
}));
vi.mock('../team-client', () => ({
	fetchTeamMembers: testState.fetchTeamMembers,
	fetchAvailableAdministrators: testState.fetchAvailableAdministrators
}));

import ContactPage from '../../routes/contact/+page.svelte';
import LoginPage from '../../routes/login/+page.svelte';
import AdminTeamPage from '../../routes/admin/team/+page.svelte';
import ProfilePage from '../../routes/profile/+page.svelte';

afterEach(() => {
	cleanup();
	vi.clearAllMocks();
});

it('renders translated contact copy', () => {
	render(ContactPage);

	expect(screen.getByText('visão mais clara.')).toBeTruthy();
});

it('renders translated login copy', () => {
	render(LoginPage, {
		data: {
			providers: [],
			auth0Configured: false,
			demoAuthEnabled: false,
			redirectTo: '/survey',
			errorMessage: '',
			statusMessage: ''
		}
	} as never);

	expect(screen.getByRole('heading', { name: 'Entrar' })).toBeTruthy();
});

it('renders translated admin team copy', () => {
	render(AdminTeamPage, { data: { user: { name: 'Admin', email: 'admin@example.com' } } } as never);

	expect(screen.getByRole('heading', { name: 'Membros da equipe' })).toBeTruthy();
});

it('renders translated profile copy', () => {
	render(ProfilePage, {
		data: {
			user: { id: 'user-1', name: 'Ana', email: 'ana@example.com' },
			submissions: [],
			notificationOptIn: false
		},
		form: null
	} as never);

	expect(screen.getByRole('heading', { name: 'Seu perfil' })).toBeTruthy();
});

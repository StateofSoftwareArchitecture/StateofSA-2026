/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import LoginPage from '../../routes/login/+page.svelte';

it('keeps the requested destination for demo participant sign-in', () => {
	render(LoginPage, {
		data: {
			providers: [],
			auth0Configured: false,
			demoAuthEnabled: true,
			redirectTo: '/survey',
			errorMessage: '',
			statusMessage: ''
		}
	} as never);

	expect(screen.getByRole('link', { name: /sign in as demo participant/i }).getAttribute('href')).toBe(
		'/auth/demo/participant?redirectTo=%2Fsurvey'
	);
});

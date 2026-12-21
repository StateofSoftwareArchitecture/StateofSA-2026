import { building } from '$app/env';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getAuth0ServerConfig, getConfiguredOAuthProviders, isSafeReturnPath } from '../../lib/server/auth';
import { isLocalDemoRequest } from '../../lib/server/demo-auth';

const errors: Record<string, string> = {
	oauth_denied: 'Sign-in was cancelled or declined by the provider. You can try again.',
	oauth_failed: 'The provider could not complete sign-in. Please try again.',
	oauth_state: 'The sign-in request could not be verified. Please try again.',
	account_inactive: 'This account is inactive. Contact the survey team for assistance.',
	provider_unavailable: 'That sign-in provider is not configured. Choose another option.'
};

const messages: Record<string, string> = {
	account_deleted: 'Your profile was permanently deleted. Completed survey responses were retained without an account link.'
};

export const prerender = false;

export const load: PageServerLoad = ({ locals, url, getClientAddress }) => {
	if (locals.user) redirect(303, '/profile');

	const searchParams = building ? new URLSearchParams() : url.searchParams;
	const requestedReturnPath = searchParams.get('redirectTo') ?? undefined;
	return {
		providers: getConfiguredOAuthProviders(),
		auth0Configured: Boolean(getAuth0ServerConfig()),
		demoAuthEnabled: !building && isLocalDemoRequest(url, getClientAddress),
		redirectTo: isSafeReturnPath(requestedReturnPath) ? requestedReturnPath : '/profile',
		errorMessage: errors[searchParams.get('error') ?? ''] ?? '',
		statusMessage: messages[searchParams.get('status') ?? ''] ?? ''
	};
};

import { building } from '$app/env';
import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getAuth0ServerConfig, getConfiguredOAuthProviders, isSafeReturnPath } from '../../lib/server/auth';
import { isLocalDemoRequest } from '../../lib/server/demo-auth';
import { localeCookieName, parseLocale, translationsFor } from '../../lib/locales';

export const prerender = false;

export const load: PageServerLoad = ({ locals, url, getClientAddress, cookies }) => {
	if (locals.user) redirect(303, '/profile');

	const authUi = translationsFor(parseLocale(cookies.get(localeCookieName))).pageUi.auth;
	const errors: Record<string, string> = {
		oauth_denied: authUi.errors.oauthDenied,
		oauth_failed: authUi.errors.oauthFailed,
		oauth_state: authUi.errors.oauthState,
		account_inactive: authUi.errors.accountInactive,
		provider_unavailable: authUi.errors.providerUnavailable
	};
	const messages: Record<string, string> = { account_deleted: authUi.messages.accountDeleted };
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

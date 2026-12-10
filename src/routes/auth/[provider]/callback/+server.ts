import { redirect, type RequestHandler } from '@sveltejs/kit';
import {
	clearOAuthCookie,
	createLoginSession,
	fetchOAuthProfile,
	findOrCreateOAuthAccount,
	getOAuthCallbackUrl,
	getOAuthProvider,
	isSafeReturnPath,
	matchesOAuthState,
	OAuthAccountError,
	setLoginCookie
} from '../../../../lib/server/auth';

export const GET: RequestHandler = async ({ params, url, cookies }) => {
	const provider = getOAuthProvider(params.provider ?? '');
	if (!provider) redirect(303, '/login?error=provider_unavailable');

	const stateCookie = `oauth_state_${provider.id}`;
	const returnCookie = `oauth_return_to_${provider.id}`;
	const expectedState = cookies.get(stateCookie);
	const returnPath = cookies.get(returnCookie);
	clearOAuthCookie(cookies, provider.id, 'state');
	clearOAuthCookie(cookies, provider.id, 'return_to');

	if (url.searchParams.has('error')) redirect(303, '/login?error=oauth_denied');
	if (!matchesOAuthState(expectedState, url.searchParams.get('state'))) redirect(303, '/login?error=oauth_state');

	const code = url.searchParams.get('code');
	if (!code) redirect(303, '/login?error=oauth_failed');

	let profile;
	try {
		profile = await fetchOAuthProfile(provider, code, getOAuthCallbackUrl(provider, url));
	} catch (cause) {
		console.error('Social OAuth profile retrieval failed', cause);
		redirect(303, '/login?error=oauth_failed');
	}

	let account;
	try {
		account = await findOrCreateOAuthAccount(provider, profile);
	} catch (cause) {
		if (cause instanceof OAuthAccountError) {
			if (cause.message === 'This account is inactive') {
				redirect(303, '/login?error=account_inactive');
			}
			redirect(303, '/login?error=oauth_failed');
		}
		throw cause;
	}

	const sessionId = await createLoginSession(account.id);
	setLoginCookie(cookies, sessionId, process.env.NODE_ENV === 'production');
	redirect(303, isSafeReturnPath(returnPath) ? returnPath : '/profile');
};

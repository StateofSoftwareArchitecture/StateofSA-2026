import { redirect, type RequestHandler } from '@sveltejs/kit';
import {
	clearOAuthCookie,
	createLoginSession,
	exchangeAuth0Code,
	fetchAuth0Profile,
	findOrCreateOAuthAccount,
	getAuth0ServerConfig,
	isSafeReturnPath,
	matchesOAuthState,
	OAuthAccountError,
	type OAuthProfile,
	setLoginCookie
} from '../../../../lib/server/auth';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const expectedState = cookies.get('oauth_state_auth0');
	const codeVerifier = cookies.get('oauth_code_verifier_auth0');
	const returnPath = cookies.get('oauth_return_to_auth0');
	clearOAuthCookie(cookies, 'auth0', 'state');
	clearOAuthCookie(cookies, 'auth0', 'code_verifier');
	clearOAuthCookie(cookies, 'auth0', 'return_to');

	if (url.searchParams.has('error')) redirect(303, '/login?error=oauth_denied');
	if (!matchesOAuthState(expectedState, url.searchParams.get('state'))) {
		redirect(303, '/login?error=oauth_state');
	}

	const code = url.searchParams.get('code');
	if (!code || !codeVerifier) redirect(303, '/login?error=oauth_failed');

	const config = getAuth0ServerConfig();
	if (!config) redirect(303, '/login?error=provider_unavailable');

	let profile: OAuthProfile;
	try {
		const accessToken = await exchangeAuth0Code(config, code, codeVerifier);
		profile = await fetchAuth0Profile(accessToken);
	} catch (cause) {
		console.error('Auth0 authorization-code flow failed', cause);
		redirect(303, '/login?error=oauth_failed');
	}

	let account;
	try {
		account = await findOrCreateOAuthAccount({ id: 'auth0' }, profile);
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

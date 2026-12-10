import { redirect, type RequestHandler } from '@sveltejs/kit';
import {
	createAuth0AuthorizationUrl,
	createOAuthPkce,
	createOAuthState,
	getAuth0ServerConfig,
	isSafeReturnPath
} from '../../../../lib/server/auth';

export const GET: RequestHandler = ({ url, cookies }) => {
	const config = getAuth0ServerConfig();
	if (!config) redirect(303, '/login?error=provider_unavailable');

	const state = createOAuthState();
	const { verifier, challenge } = createOAuthPkce();
	const cookieOptions = {
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'lax' as const,
		path: '/auth/auth0/callback',
		maxAge: 600
	};
	const requestedReturnPath = url.searchParams.get('redirectTo') ?? undefined;

	cookies.set('oauth_state_auth0', state, cookieOptions);
	cookies.set('oauth_code_verifier_auth0', verifier, cookieOptions);
	cookies.set(
		'oauth_return_to_auth0',
		isSafeReturnPath(requestedReturnPath) ? requestedReturnPath : '/profile',
		cookieOptions
	);

	redirect(302, createAuth0AuthorizationUrl(config, state, challenge), { external: true });
};

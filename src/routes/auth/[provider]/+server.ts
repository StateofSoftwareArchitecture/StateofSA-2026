import { error, redirect, type RequestHandler } from '@sveltejs/kit';
import {
	createAuthorizationUrl,
	createOAuthState,
	getOAuthCallbackUrl,
	getOAuthProvider,
	isSafeReturnPath
} from '../../../lib/server/auth';

export const GET: RequestHandler = ({ params, url, cookies }) => {
	const provider = getOAuthProvider(params.provider ?? '');
	if (!provider) error(404, 'The requested social sign-in provider is not configured');

	const callbackUrl = getOAuthCallbackUrl(provider, url);
	const state = createOAuthState();
	const cookiePath = `/auth/${provider.id}/callback`;
	const cookieOptions = {
		httpOnly: true,
		secure: process.env.NODE_ENV === 'production',
		sameSite: 'lax' as const,
		path: cookiePath,
		maxAge: 600
	};
	const requestedReturnPath = url.searchParams.get('redirectTo') ?? undefined;

	cookies.set(`oauth_state_${provider.id}`, state, cookieOptions);
	cookies.set(
		`oauth_return_to_${provider.id}`,
		isSafeReturnPath(requestedReturnPath) ? requestedReturnPath : '/profile',
		cookieOptions
	);

	redirect(302, createAuthorizationUrl(provider, callbackUrl, state));
};

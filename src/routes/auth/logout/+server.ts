import { redirect, type RequestHandler } from '@sveltejs/kit';
import { deleteLoginSession, getAuth0IssuerUrl } from '../../../lib/server/auth';

export const POST: RequestHandler = async ({ cookies, url }) => {
	await deleteLoginSession(cookies);

	const clientId = process.env.client_id;
	if (!process.env.issuer_base_url || !clientId) redirect(303, '/');

	const logoutUrl = new URL('/v2/logout', getAuth0IssuerUrl());
	logoutUrl.searchParams.set('client_id', clientId);

	const appUrl = new URL(process.env.base_url || url.origin);
	const port = process.env.port;
	if (port && !appUrl.port && ['localhost', '127.0.0.1', '[::1]'].includes(appUrl.hostname)) {
		appUrl.port = port;
	}
	logoutUrl.searchParams.set('returnTo', new URL('/', appUrl).toString());
	redirect(303, logoutUrl.toString(), { external: [logoutUrl.origin] });
};

import * as Sentry from '@sentry/sveltekit';
import { error, redirect } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import type { Handle } from '@sveltejs/kit/hooks';
import { getAuthenticatedUser } from './lib/server/auth';
import { initializeDemoAccounts, isDemoAccount, isLocalDemoRequest } from './lib/server/demo-auth';

const protectedRoutes = new Set(['/survey', '/admin', '/admin/team', '/api/admin/state', '/api/admin/categories', '/api/admin/categories/[id]', '/api/admin/categories/[id]/recover', '/api/survey/launch-emails', '/api/admin/survey/invites', '/profile', '/profile/results/[id]']);
const adminRoutes = new Set(['/admin', '/admin/team', '/api/admin/state', '/api/admin/categories', '/api/admin/categories/[id]', '/api/admin/categories/[id]/recover', '/api/survey/launch-emails', '/api/admin/survey/invites']);
let demoAuthInitialization: Promise<void> | undefined;

function ensureDemoAuthInitialized(): Promise<void> {
	demoAuthInitialization ??= process.env['DEMO_AUTH'] === 'true' ? initializeDemoAccounts() : Promise.resolve();
	return demoAuthInitialization;
}

const applicationHandle: Handle = async ({ event, resolve }) => {
	await ensureDemoAuthInitialized();
	event.locals.user = await getAuthenticatedUser(event.cookies);
	if (event.locals.user && isDemoAccount(event.locals.user.id) && !isLocalDemoRequest(event.url, event.getClientAddress)) {
		event.locals.user = null;
	}

	const routeId = event.route.id;
	const allowInvitePreview = routeId === '/survey' && event.request.method === 'GET' && event.url.searchParams.has('invite');
	if (routeId && protectedRoutes.has(routeId)) {
		if (!event.locals.user && !allowInvitePreview) {
			const requestSearch = new URL(event.request.url).search;
			const redirectTo = `${event.url.pathname}${requestSearch}`;
			redirect(303, `/login?redirectTo=${encodeURIComponent(redirectTo)}`);
		}
		if (adminRoutes.has(routeId) && !event.locals.user?.roles.includes('admin')) {
			error(403, 'Administrator access is required');
		}
	}

	return resolve(event);
};

export const handle = sequence(Sentry.sentryHandle(), applicationHandle);
export const handleError = Sentry.handleErrorWithSentry();

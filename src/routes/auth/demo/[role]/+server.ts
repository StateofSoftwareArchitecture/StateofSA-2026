import type { RequestHandler } from './$types';
import { getDatabase } from '../../../../lib/server/mongodb';
import { createLoginSession, isLocalDemoAuthEnabled, isSafeReturnPath, setLoginCookie } from '../../../../lib/server/auth';

const demoAccounts = {
	staff: { id: 'demo-staff', role: 'admin' },
	participant: { id: 'demo-participant', role: 'participant' }
} as const;

export const GET: RequestHandler = async ({ params, url, cookies }) => {
	if (!isLocalDemoAuthEnabled(url)) return new Response('Not found', { status: 404 });

	const demoAccount = demoAccounts[params.role as keyof typeof demoAccounts];
	if (!demoAccount) return new Response('Not found', { status: 404 });

	const account = await (await getDatabase()).collection('accounts').findOne({ id: demoAccount.id, active: { $ne: false } });
	const roles = Array.isArray(account?.roles) ? account.roles : [];
	if (!account || !roles.includes(demoAccount.role)) return new Response('Not found', { status: 404 });

	const sessionId = await createLoginSession(demoAccount.id);
	setLoginCookie(cookies, sessionId, false);
	const redirectTo = isSafeReturnPath(url.searchParams.get('redirectTo') ?? undefined)
		? url.searchParams.get('redirectTo')!
		: '/profile';
	return new Response(null, { status: 303, headers: { location: redirectTo } });
};

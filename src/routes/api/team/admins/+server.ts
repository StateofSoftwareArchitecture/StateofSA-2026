import type { RequestHandler } from './$types';
import { getDatabase } from '../../../../lib/server/mongodb';
import { listAvailableAdministrators } from '../../../../lib/server/team-members';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user?.roles.includes('admin')) return Response.json({ error: 'Administrator access is required' }, { status: 403 });
	return Response.json({ administrators: await listAvailableAdministrators(await getDatabase()) });
};

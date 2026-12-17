import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getDatabase } from '../../../../lib/server/mongodb';
import { listAvailableAdministrators } from '../../../../lib/server/team-members';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user?.roles.includes('admin')) return json({ error: 'Administrator access is required' }, { status: 403 });
	return json({ administrators: await listAvailableAdministrators(await getDatabase()) });
};

import type { RequestHandler } from './$types';
import { json } from '@sveltejs/kit';
import { getDatabase } from '../../../../lib/server/mongodb';
import {
	deleteTeamMember,
	TeamMemberValidationError,
	updateTeamMember
} from '../../../../lib/server/team-members';

function requireAdmin(locals: App.Locals): Response | null {
	return locals.user?.roles.includes('admin') ? null : json({ error: 'Administrator access is required' }, { status: 403 });
}

export const PUT: RequestHandler = async ({ params, request, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const member = await updateTeamMember(await getDatabase(), params.id, await request.json());
		return member ? json({ member }) : json({ error: 'Team member not found' }, { status: 404 });
	} catch (cause) {
		if (cause instanceof TeamMemberValidationError) return json({ error: cause.fields }, { status: 400 });
		throw cause;
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	const deleted = await deleteTeamMember(await getDatabase(), params.id);
	if (deleted === 'protected') return json({ error: 'Administrator users cannot be removed from the team' }, { status: 409 });
	return deleted ? new Response(null, { status: 204 }) : json({ error: 'Team member not found' }, { status: 404 });
};

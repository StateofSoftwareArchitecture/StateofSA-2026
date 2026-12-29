import type { RequestHandler } from './$types';
import { getDatabase } from '../../../../lib/server/mongodb';
import {
	deleteTeamMember,
	TeamMemberValidationError,
	updateTeamMember
} from '../../../../lib/server/team-members';

function requireAdmin(locals: App.Locals): Response | null {
	return locals.user?.roles.includes('admin') ? null : Response.json({ error: 'Administrator access is required' }, { status: 403 });
}

export const PUT: RequestHandler = async ({ params, request, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const member = await updateTeamMember(await getDatabase(), params.id, await request.json());
		return member ? Response.json({ member }) : Response.json({ error: 'Team member not found' }, { status: 404 });
	} catch (cause) {
		if (cause instanceof TeamMemberValidationError) return Response.json({ error: cause.fields }, { status: 400 });
		throw cause;
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	const deleted = await deleteTeamMember(await getDatabase(), params.id);
	return deleted ? new Response(null, { status: 204 }) : Response.json({ error: 'Team member not found' }, { status: 404 });
};

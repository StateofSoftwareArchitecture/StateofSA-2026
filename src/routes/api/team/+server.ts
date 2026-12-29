import type { RequestHandler } from './$types';
import { getDatabase } from '../../../lib/server/mongodb';
import {
	createTeamMember,
	listTeamMembers,
	TeamMemberAccountError,
	TeamMemberValidationError
} from '../../../lib/server/team-members';

function requireAdmin(locals: App.Locals): Response | null {
	return locals.user?.roles.includes('admin') ? null : Response.json({ error: 'Administrator access is required' }, { status: 403 });
}

export const GET: RequestHandler = async () => {
	const database = await getDatabase();
	return Response.json({ members: await listTeamMembers(database) });
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	try {
		const member = await createTeamMember(await getDatabase(), await request.json());
		return Response.json({ member }, { status: 201 });
	} catch (cause) {
		if (cause instanceof TeamMemberValidationError) return Response.json({ error: cause.fields }, { status: 400 });
		if (cause instanceof TeamMemberAccountError) return Response.json({ error: cause.message }, { status: 409 });
		throw cause;
	}
};

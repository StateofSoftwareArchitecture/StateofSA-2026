import type { TeamMember } from './team';

export async function fetchTeamMembers(fetcher: typeof fetch = fetch): Promise<TeamMember[]> {
	const response = await fetcher('/api/team');
	if (!response.ok) throw new Error('Unable to load team members');

	const body = await response.json() as { members?: unknown };
	if (!Array.isArray(body.members)) throw new Error('Unable to load team members');
	return body.members as TeamMember[];
}

export async function fetchAvailableAdministrators(fetcher: typeof fetch = fetch): Promise<Array<{ id: string; name: string; email: string }>> {
	const response = await fetcher('/api/team/admins');
	if (!response.ok) throw new Error('Unable to load administrator accounts');
	const body = await response.json() as { administrators?: unknown };
	if (!Array.isArray(body.administrators)) throw new Error('Unable to load administrator accounts');
	return body.administrators as Array<{ id: string; name: string; email: string }>;
}

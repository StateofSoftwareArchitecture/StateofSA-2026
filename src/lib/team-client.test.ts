import { describe, expect, it, vi } from 'vitest';
import { fetchAvailableAdministrators, fetchTeamMembers } from './team-client';

describe('fetchTeamMembers', () => {
	it('returns members from the team API', async () => {
		const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ members: [{ id: 'one', name: 'Maya Chen', bio: 'Bio' }] }), { status: 200 }));

		await expect(fetchTeamMembers(fetcher)).resolves.toEqual([{ id: 'one', name: 'Maya Chen', bio: 'Bio' }]);
		expect(fetcher).toHaveBeenCalledWith('/api/team');
	});

	it('returns available administrator accounts', async () => {
		const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ administrators: [{ id: 'admin-1', name: 'Staff Admin', email: 'staff@example.com' }] }), { status: 200 }));

		await expect(fetchAvailableAdministrators(fetcher)).resolves.toEqual([{ id: 'admin-1', name: 'Staff Admin', email: 'staff@example.com' }]);
	});

	it('throws when the API fails', async () => {
		const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));

		await expect(fetchTeamMembers(fetcher)).rejects.toThrow('Unable to load team members');
	});
});

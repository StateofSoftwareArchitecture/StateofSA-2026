import { describe, expect, it, vi } from 'vitest';
import { fetchTeamMembers } from './team-client';

describe('fetchTeamMembers', () => {
	it('returns members from the team API', async () => {
		const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ members: [{ id: 'one', name: 'Maya Chen', bio: 'Bio' }] }), { status: 200 }));

		await expect(fetchTeamMembers(fetcher)).resolves.toEqual([{ id: 'one', name: 'Maya Chen', bio: 'Bio' }]);
		expect(fetcher).toHaveBeenCalledWith('/api/team');
	});

	it('throws when the API fails', async () => {
		const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));

		await expect(fetchTeamMembers(fetcher)).rejects.toThrow('Unable to load team members');
	});
});

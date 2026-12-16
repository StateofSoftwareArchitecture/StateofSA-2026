import { describe, expect, it } from 'vitest';
import { seedTeamMembers } from './team';

describe('team members', () => {
	it('contains exactly three complete fixture members', () => {
		expect(seedTeamMembers).toHaveLength(3);

		for (const member of seedTeamMembers) {
			expect(member.name).toBeTruthy();
			expect(member.bio).toBeTruthy();
		}
	});
});

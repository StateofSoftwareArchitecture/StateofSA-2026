import { describe, expect, it } from 'vitest';
import { teamMembers } from './team';

describe('team members', () => {
	it('contains exactly three complete fixture members', () => {
		expect(teamMembers).toHaveLength(3);

		for (const member of teamMembers) {
			expect(member.id).toBeTruthy();
			expect(member.name).toBeTruthy();
			expect(member.role).toBeTruthy();
			expect(member.bio).toBeTruthy();
			expect(member.initials).toBeTruthy();
		}
	});
});

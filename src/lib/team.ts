export type TeamMember = {
	id: string;
	name: string;
	bio: string;
};

export type TeamMemberInput = Pick<TeamMember, 'name' | 'bio'>;

export const seedTeamMembers: readonly TeamMemberInput[] = [
	{
		name: 'Maya Chen',
		bio: 'Maya studies how architecture decisions become shared practice across teams and organizations.'
	},
	{
		name: 'Daniel Okafor',
		bio: 'Daniel helps practitioners turn complex technical signals into useful, durable decisions.'
	},
	{
		name: 'Sofia Alvarez',
		bio: 'Sofia builds the conversations and partnerships that bring more perspectives into the research.'
	}
];

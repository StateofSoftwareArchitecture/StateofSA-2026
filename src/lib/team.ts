export type TeamMember = {
	id: string;
	name: string;
	role: string;
	bio: string;
	initials: string;
};

export const teamMembers: readonly TeamMember[] = [
	{
		id: 'maya-chen',
		name: 'Maya Chen',
		role: 'Research Director',
		bio: 'Maya studies how architecture decisions become shared practice across teams and organizations.',
		initials: 'MC'
	},
	{
		id: 'daniel-okafor',
		name: 'Daniel Okafor',
		role: 'Architecture Practice Lead',
		bio: 'Daniel helps practitioners turn complex technical signals into useful, durable decisions.',
		initials: 'DO'
	},
	{
		id: 'sofia-alvarez',
		name: 'Sofia Alvarez',
		role: 'Community & Partnerships Lead',
		bio: 'Sofia builds the conversations and partnerships that bring more perspectives into the research.',
		initials: 'SA'
	}
];

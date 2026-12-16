export type TeamMember = {
	id: string;
	name: string;
	bio: string;
};

export type TeamMemberInput = Pick<TeamMember, 'name' | 'bio'>;

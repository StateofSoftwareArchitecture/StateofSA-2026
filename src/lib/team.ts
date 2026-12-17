export type TeamMember = {
	id: string;
	name: string;
	bio: string;
	accountId?: string;
	isAdministrator?: boolean;
};

export type TeamMemberInput = Pick<TeamMember, 'name' | 'bio'> & { accountId?: string };

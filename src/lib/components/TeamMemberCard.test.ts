/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import TeamMemberCard from './TeamMemberCard.svelte';

describe('TeamMemberCard', () => {
	it('renders injected member data without fetching', () => {
		render(TeamMemberCard, { member: { id: 'one', name: 'Maya Chen', bio: 'Researches architecture.' } });

		expect(screen.getByRole('heading', { name: 'Maya Chen' })).toBeTruthy();
		expect(screen.getByText('Researches architecture.')).toBeTruthy();
	});
});

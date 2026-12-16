/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import TeamMemberForm from './TeamMemberForm.svelte';

describe('TeamMemberForm', () => {
	it('submits injected form values through its callback', async () => {
		const onsubmit = vi.fn();
		render(TeamMemberForm, { onsubmit });

		await fireEvent.input(screen.getByLabelText('Name'), { target: { value: 'Maya Chen' } });
		await fireEvent.input(screen.getByLabelText('Bio'), { target: { value: 'Researches architecture.' } });
		await fireEvent.submit(screen.getByRole('button', { name: 'Save member' }));

		expect(onsubmit).toHaveBeenCalledWith({ name: 'Maya Chen', bio: 'Researches architecture.' });
	});
});

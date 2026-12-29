/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/svelte';
import { expect, it } from 'vitest';
import ProfileResultsPage from '../../routes/profile/results/[id]/+page.svelte';

it('shows the saved plaintext answer if the question option label later changes', () => {
	render(ProfileResultsPage, {
		data: {
			surveyTitle: 'Survey',
			submittedAt: '2026-12-20T00:00:00.000Z',
			questions: [{
				id: 'tool',
				category: 'Practice',
				type: 'single',
				prompt: 'Which tool?',
				options: [{ id: 'tool-id', label: 'Renamed label' }]
			}],
			responses: {
				tool: { status: 'answered', value: 'tool-id', valueText: 'Original label' }
			}
		}
	} as never);

	expect(screen.getByText('Original label')).toBeTruthy();
	expect(screen.queryByText('Renamed label')).toBeNull();
});

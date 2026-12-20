/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';
import SurveyPage from '../../routes/survey/+page.svelte';
import type { SurveyQuestion } from '../survey/model';

const questions: SurveyQuestion[] = [
	{
		id: 'category-a-first',
		category: 'Category A',
		type: 'shortText',
		prompt: 'Category A first question',
		required: false,
		page: 0
	},
	{
		id: 'category-a-second',
		category: 'Category A',
		type: 'shortText',
		prompt: 'Category A second question',
		required: false,
		page: 4
	},
	{
		id: 'skippable-web-pattern',
		category: 'Web / Distributed - Patterns',
		type: 'shortText',
		prompt: 'Web pattern question',
		required: true,
		skippable: true,
		page: 8
	},
	{
		id: 'skippable-web-hidden',
		category: 'Web / Distributed - Patterns',
		type: 'shortText',
		prompt: 'Hidden web pattern question',
		required: true,
		skippable: true,
		showWhen: { mode: 'all', conditions: [{ questionId: 'category-a-first', operator: 'count-at-least', count: 1 }] },
		page: 9
	},
	{
		id: 'category-b-question',
		category: 'Category B',
		type: 'shortText',
		prompt: 'Category B question',
		required: false,
		page: 12
	}
];

function renderPreview() {
	vi.stubGlobal('scrollTo', vi.fn());
	return render(SurveyPage, {
		data: {
			routeMode: 'preview',
			expectedLaunchDate: '',
			questions,
			categories: [
				{ id: 'category-a', name: 'Category A', skippable: false },
				{ id: 'web-patterns', name: 'Web / Distributed - Patterns', skippable: true },
				{ id: 'category-b', name: 'Category B', skippable: false }
			],
			isAuthenticated: true
		}
	} as never);
}

afterEach(() => {
	vi.unstubAllGlobals();
});

it('shows every question in a category on one page while keeping category progress grouped', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));

	expect(screen.getByRole('heading', { level: 1, name: 'Category A' })).toBeTruthy();
	expect(screen.getByRole('textbox', { name: 'Category A first question' })).toBeTruthy();
	expect(screen.getByRole('textbox', { name: 'Category A second question' })).toBeTruthy();
	expect(screen.queryByText('Category B question')).toBeNull();
	expect(screen.queryByRole('button', { name: /skip.*categor/i })).toBeNull();
	expect(screen.getByText('0 of 2 questions complete')).toBeTruthy();

	await fireEvent.input(screen.getByRole('textbox', { name: 'Category A second question' }), { target: { value: 'Answered out of order' } });
	expect(screen.getByText('1 of 2 questions complete')).toBeTruthy();

	const navigation = screen.getByRole('navigation', { name: 'Survey categories' });
	for (const category of ['Category A', 'Web / Distributed - Patterns', 'Category B']) {
		expect(within(navigation).getAllByText(category, { exact: true })).toHaveLength(1);
	}

	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));
	expect(screen.getByRole('heading', { level: 1, name: 'Web / Distributed - Patterns' })).toBeTruthy();
});

it('reveals a conditional question in place on the same page when its rule becomes true', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	expect(screen.getByRole('textbox', { name: 'Web pattern question' })).toBeTruthy();
	expect(screen.queryByText('Hidden web pattern question')).toBeNull();
	await fireEvent.click(screen.getByRole('button', { name: /^← Back$/i }));
	await fireEvent.input(screen.getByRole('textbox', { name: 'Category A first question' }), { target: { value: 'Show the conditional question' } });
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	expect(screen.getByRole('textbox', { name: 'Web pattern question' })).toBeTruthy();
	expect(screen.getByRole('textbox', { name: 'Hidden web pattern question' })).toBeTruthy();
});

it('does not move past a category until every visible question on it is valid', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	expect(screen.getByRole('heading', { level: 1, name: 'Web / Distributed - Patterns' })).toBeTruthy();
	expect(screen.getByRole('alert').textContent).toContain('A few responses need attention');
	expect(document.querySelector('.question-card.invalid')).toBeTruthy();
	expect(screen.queryByRole('heading', { level: 1, name: 'Category B' })).toBeNull();
});

it('skips every question in a configured category, including conditional questions', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.input(screen.getByRole('textbox', { name: 'Category A first question' }), { target: { value: 'Show the conditional question' } });
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	expect(screen.getByRole('heading', { level: 1, name: 'Web / Distributed - Patterns' })).toBeTruthy();
	expect(screen.getByRole('textbox', { name: 'Web pattern question' })).toBeTruthy();
	expect(screen.getByRole('textbox', { name: 'Hidden web pattern question' })).toBeTruthy();

	await fireEvent.click(screen.getByRole('button', { name: /skip.*categor/i }));
	expect(screen.getByRole('heading', { level: 1, name: 'Category B' })).toBeTruthy();

	await fireEvent.click(screen.getByRole('button', { name: /^← Back$/i }));
	expect(screen.getByRole('heading', { level: 1, name: 'Web / Distributed - Patterns' })).toBeTruthy();
	expect(screen.getByText('This category is marked skipped. You can answer it again before completing the survey.')).toBeTruthy();
	expect(screen.getByRole('heading', { level: 2, name: 'Hidden web pattern question' })).toBeTruthy();
});

it('preserves an answered question when skipping the rest of a category', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	const input = screen.getByRole('textbox', { name: 'Web pattern question' });
	await fireEvent.input(input, { target: { value: 'Keep this response' } });
	await fireEvent.click(screen.getByRole('button', { name: /skip.*categor/i }));
	await fireEvent.click(screen.getByRole('button', { name: /^← Back$/i }));

	expect((screen.getByRole('textbox', { name: 'Web pattern question' }) as HTMLInputElement).value).toBe('Keep this response');
});

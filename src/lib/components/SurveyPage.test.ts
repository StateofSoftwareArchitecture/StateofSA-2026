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

const categories = [
	{ id: 'category-a', name: 'Category A', skippable: false },
	{ id: 'web-patterns', name: 'Web / Distributed - Patterns', skippable: true },
	{ id: 'category-b', name: 'Category B', skippable: false }
];

const numericQuestion: SurveyQuestion = {
	id: 'years',
	category: 'Category A',
	type: 'numeric',
	prompt: 'Years of experience',
	required: true,
	min: 10,
	max: 100,
	page: 0
};

const numericCategories = [{ id: 'category-a', name: 'Category A', skippable: false }];

function renderPreview(previewQuestions: SurveyQuestion[] = questions, previewCategories = categories) {
	vi.stubGlobal('scrollTo', vi.fn());
	return render(SurveyPage, {
		data: {
			routeMode: 'preview',
			expectedLaunchDate: '',
			questions: previewQuestions,
			categories: previewCategories,
			isAuthenticated: true
		}
	} as never);
}

afterEach(() => {
	vi.unstubAllGlobals();
});

it('shows one question at a time while keeping category progress grouped', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));

	expect(screen.getByRole('textbox', { name: 'Category A first question' })).toBeTruthy();
	expect(screen.queryByText('Category A second question')).toBeNull();
	expect(screen.queryByRole('button', { name: /skip.*categor/i })).toBeNull();
	expect(screen.getByText('0 of 2 questions complete')).toBeTruthy();

	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));
	expect(screen.getByRole('textbox', { name: 'Category A second question' })).toBeTruthy();
	expect(screen.queryByText('Category A first question')).toBeNull();

	const navigation = screen.getByRole('navigation', { name: 'Survey categories' });
	for (const category of ['Category A', 'Web / Distributed - Patterns', 'Category B']) {
		expect(within(navigation).getAllByText(category, { exact: true })).toHaveLength(1);
	}
});

it('skips every question in a configured category, including conditional questions', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.input(screen.getByRole('textbox', { name: 'Category A first question' }), { target: { value: 'Show the conditional question' } });
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	expect(screen.getByRole('heading', { level: 1, name: 'Web / Distributed - Patterns' })).toBeTruthy();
	expect(screen.queryByText('Hidden web pattern question')).toBeNull();
	const questionHead = screen.getByRole('heading', { name: 'Web pattern question' }).closest('.question-card-head');
	expect(questionHead).toBeTruthy();
	expect(within(questionHead as HTMLElement).getByRole('button', { name: /skip.*categor/i })).toBeTruthy();

	await fireEvent.click(within(questionHead as HTMLElement).getByRole('button', { name: /skip.*categor/i }));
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
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	const input = screen.getByRole('textbox', { name: 'Web pattern question' });
	await fireEvent.input(input, { target: { value: 'Keep this response' } });
	await fireEvent.click(screen.getByRole('button', { name: /skip.*categor/i }));
	await fireEvent.click(screen.getByRole('button', { name: /^← Back$/i }));

	expect((screen.getByRole('textbox', { name: 'Web pattern question' }) as HTMLInputElement).value).toBe('Keep this response');
});
it('shows a field-level numeric range error after an invalid answer blocks navigation', async () => {
	renderPreview([numericQuestion], numericCategories);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	const input = screen.getByRole('spinbutton', { name: 'Years of experience' });
	await fireEvent.input(input, { target: { value: '5' } });
	await fireEvent.click(screen.getByRole('button', { name: /continue|review answers/i }));

	expect(screen.getByRole('heading', { level: 2, name: 'Years of experience' })).toBeTruthy();
	const message = 'Enter a number from 10 to 100.';
	const error = screen.getByText(message);
	expect(error).toBeTruthy();
	expect(input.getAttribute('aria-invalid')).toBe('true');
	const describedBy = input.getAttribute('aria-describedby');
	expect(describedBy).toBe('years-numeric-error');
	expect(document.getElementById(describedBy ?? '')?.textContent).toContain(message);
});

it.each(['10', '100'])('advances to review for inclusive numeric boundary %s', async (value) => {
	renderPreview([numericQuestion], numericCategories);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.input(screen.getByRole('spinbutton', { name: 'Years of experience' }), { target: { value } });
	await fireEvent.click(screen.getByRole('button', { name: /continue|review answers/i }));

	expect(screen.getByRole('heading', { level: 1, name: 'Review your responses' })).toBeTruthy();
	expect(screen.queryByText(/Enter a number/)).toBeNull();
});

it('shows the configured minimum in a one-sided numeric range error', async () => {
	renderPreview([{ ...numericQuestion, max: undefined }], numericCategories);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.input(screen.getByRole('spinbutton', { name: 'Years of experience' }), { target: { value: '5' } });
	await fireEvent.click(screen.getByRole('button', { name: /continue|review answers/i }));

	expect(screen.getByText('Enter a number of at least 10.')).toBeTruthy();
});

it('shows the configured maximum in a one-sided numeric range error', async () => {
	renderPreview([{ ...numericQuestion, min: undefined }], numericCategories);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.input(screen.getByRole('spinbutton', { name: 'Years of experience' }), { target: { value: '101' } });
	await fireEvent.click(screen.getByRole('button', { name: /continue|review answers/i }));

	expect(screen.getByText('Enter a number no greater than 100.')).toBeTruthy();
});

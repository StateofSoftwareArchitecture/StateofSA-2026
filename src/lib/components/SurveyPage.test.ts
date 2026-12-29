/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';

const localeState = vi.hoisted(() => ({ goto: vi.fn(), selectedLocale: 'en' as 'en' | 'pt-BR' | 'es' | 'uk-UA' }));
const goto = localeState.goto;
vi.mock('$app/navigation', () => ({ goto: localeState.goto }));
vi.mock('../locales/context.svelte', () => ({
	getLocaleContext: () => ({ locale: localeState.selectedLocale, setLocale: vi.fn() })
}));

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
			previewSource: 'admin',
			expectedLaunchDate: '',
			questions: previewQuestions,
			categories: previewCategories,
			isAuthenticated: true
		}
	} as never);
}

afterEach(() => {
	localeState.selectedLocale = 'en';
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

it('keeps the selected locale for the intro and switches active survey copy to English', async () => {
	localeState.selectedLocale = 'pt-BR';
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /Abrir prévia do rascunho/ }));

	expect(screen.getByRole('button', { name: /Continue/ })).toBeTruthy();
	expect(screen.getByRole('heading', { level: 2, name: 'Category A first question' })).toBeTruthy();
	expect(screen.getAllByPlaceholderText('Type your response').length).toBeGreaterThan(0);
	expect(localeState.selectedLocale).toBe('pt-BR');
});

it('shows the survey language notice before the participant starts', () => {
	render(SurveyPage, {
		data: {
			routeMode: 'participant',
			expectedLaunchDate: '',
			questions: [questions[0]],
			categories: [categories[0]],
			isAuthenticated: true
		}
	} as never);

	expect(screen.getByText(/questions are currently available in english/i)).toBeTruthy();
});

it('keeps the survey language notice above the first questions', async () => {
	vi.stubGlobal('scrollTo', vi.fn());
	render(SurveyPage, {
		data: {
			routeMode: 'participant',
			expectedLaunchDate: '',
			questions: [questions[0]],
			categories: [categories[0]],
			isAuthenticated: true
		}
	} as never);

	await fireEvent.click(screen.getByRole('button', { name: /start the survey/i }));

	expect(screen.getByText(/questions are currently available in english/i)).toBeTruthy();
	expect(screen.getByRole('heading', { name: 'Category A first question' })).toBeTruthy();
});

it('shows the language notice in the admin question preview', async () => {
	vi.stubGlobal('scrollTo', vi.fn());
	renderPreview([questions[0]], [categories[0]]);

	expect(screen.getByText(/questions are currently available in english/i)).toBeTruthy();
	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	expect(screen.getByText(/questions are currently available in english/i)).toBeTruthy();
});

it('lets an invited preview reach review without submitting and exits to the public site', async () => {
	vi.stubGlobal('scrollTo', vi.fn());
	const fetch = vi.fn();
	vi.stubGlobal('fetch', fetch);
	goto.mockClear();

	render(SurveyPage, {
		data: {
			routeMode: 'preview',
			previewSource: 'invite',
			expectedLaunchDate: '',
			questions: [questions[0]],
			categories: [categories[0]],
			isAuthenticated: false
		}
	} as never);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.click(screen.getByRole('button', { name: /continue|review answers/i }));

	expect(screen.getByRole('heading', { level: 1, name: 'Review your responses' })).toBeTruthy();
	expect(screen.queryByRole('button', { name: /submit/i })).toBeNull();
	expect(fetch).not.toHaveBeenCalled();

	await fireEvent.click(screen.getByRole('button', { name: /exit preview/i }));
	expect(goto).toHaveBeenCalledWith('/');
});

it('keeps configured answer order and scale direction without randomization', async () => {
	const random = vi.spyOn(Math, 'random').mockReturnValue(0);
	vi.stubGlobal('scrollTo', vi.fn());
	render(SurveyPage, {
		data: {
			routeMode: 'preview',
			expectedLaunchDate: '',
			questions: [
				{
					id: 'single-order',
					category: 'Ordering',
					type: 'single',
					prompt: 'Single-order question',
					options: [
						{ id: 'first', label: 'First' },
						{ id: 'anchored', label: 'Configured middle', anchor: true },
						{ id: 'last', label: 'Last' }
					]
				},
				{
					id: 'multi-order',
					category: 'Ordering',
					type: 'multi',
					prompt: 'Multi-order question',
					options: [
						{ id: 'one', label: 'One' },
						{ id: 'two', label: 'Two' }
					]
				},
				{
					id: 'scale-order',
					category: 'Ordering',
					type: 'scale',
					prompt: 'Scale-order question',
					min: 2,
					max: 4,
					minLabel: 'Lowest',
					maxLabel: 'Highest'
				}
			] satisfies SurveyQuestion[],
			isAuthenticated: true
		}
	} as never);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));

	const singleGroup = screen.getByRole('group', { name: /Single-order question/ });
	expect(within(singleGroup).getAllByRole('radio').map((input) => (input as HTMLInputElement).value)).toEqual([
		'first',
		'anchored',
		'last'
	]);

	const multiGroup = screen.getByRole('group', { name: /Multi-order question/ });
	expect(within(multiGroup).getAllByRole('checkbox').map((input) => (input as HTMLInputElement).id)).toEqual([
		'multi-order-one',
		'multi-order-two'
	]);

	const scaleGroup = screen.getByRole('group', { name: /Scale-order question/ });
	expect(within(scaleGroup).getAllByRole('radio').map((input) => (input as HTMLInputElement).value)).toEqual(['2', '3', '4']);
	expect(within(scaleGroup).getByText('Lowest')).toBeTruthy();
	expect(within(scaleGroup).getByText('Highest')).toBeTruthy();
	expect(random).not.toHaveBeenCalled();
});

it('shows the detail input after selecting a radio option that requests customization', async () => {
	renderPreview([
		{
			id: 'radio-detail',
			category: 'Radio details',
			type: 'single',
			prompt: 'Choose a radio option',
			required: true,
			options: [
				{ id: 'standard', label: 'Standard' },
				{ id: 'custom', label: 'Custom', hasDetail: true }
			]
		}
	], [{ id: 'radio-details', name: 'Radio details', skippable: false }]);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	expect(screen.queryByLabelText('Add a short detail')).toBeNull();

	await fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
	expect(screen.getByLabelText('Add a short detail')).toBeTruthy();
});

it('shows localized descriptions for each familiarity follow-up under its selected main choice', async () => {
	renderPreview([
		{ id: 'familiarity', category: 'Outlook', type: 'familiarity', prompt: 'Familiarity', required: true }
	], [{ id: 'outlook', name: 'Outlook', skippable: false }]);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	const group = screen.getByRole('group', { name: 'Familiarity' });
	expect(within(group).getAllByRole('radio')).toHaveLength(3);
	expect(within(group).queryByText('I am interested in learning more about this.')).toBeNull();

	await fireEvent.click(within(group).getByRole('radio', { name: 'Never heard of it' }));
	expect(within(group).getByRole('radio', { name: 'Not interested' })).toBeTruthy();
	expect(within(group).getByRole('radio', { name: 'Interested' })).toBeTruthy();
	expect(within(group).getByText('I am interested in learning more about this.')).toBeTruthy();
	expect(within(group).getByText('I am not interested in learning more about this.')).toBeTruthy();
	expect(within(group).queryByRole('radio', { name: 'Positive experience' })).toBeNull();
	expect(within(group).queryByText('I am interested in using this in the future.')).toBeNull();

	await fireEvent.click(within(group).getByRole('radio', { name: 'Heard of it' }));
	expect(within(group).getByRole('radio', { name: 'Not interested' })).toBeTruthy();
	expect(within(group).getByRole('radio', { name: 'Interested' })).toBeTruthy();
	expect(within(group).getByText('I am interested in using this in the future.')).toBeTruthy();
	expect(within(group).getByText('I am not interested in using this in the future.')).toBeTruthy();
	expect(within(group).queryByText('I am interested in learning more about this.')).toBeNull();

	await fireEvent.click(within(group).getByRole('radio', { name: 'Used it' }));
	expect(within(group).getByRole('radio', { name: 'Positive experience' })).toBeTruthy();
	expect(within(group).getByRole('radio', { name: 'Negative experience' })).toBeTruthy();
	expect(within(group).getByText('My experience using this was positive.')).toBeTruthy();
	expect(within(group).getByText('My experience using this was negative.')).toBeTruthy();
	expect(within(group).queryByRole('radio', { name: 'Interested' })).toBeNull();
});

it('shows required questions as required and exposes category skip only for skippable categories', async () => {
	const firstRender = renderPreview([
		{ id: 'required', category: 'Required category', type: 'shortText', prompt: 'Required question', required: true },
		{ id: 'optional', category: 'Required category', type: 'shortText', prompt: 'Optional question', required: false }
	], [{ id: 'required-category', name: 'Required category', skippable: false }]);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	const requiredArticle = screen.getByRole('heading', { name: 'Required question' }).closest('article');
	const optionalArticle = screen.getByRole('heading', { name: 'Optional question' }).closest('article');
	expect(requiredArticle).toBeTruthy();
	expect(optionalArticle).toBeTruthy();
	expect(within(requiredArticle as HTMLElement).getByText('Required')).toBeTruthy();
	expect(within(requiredArticle as HTMLElement).queryByText('Optional')).toBeNull();
	expect(within(optionalArticle as HTMLElement).getByText('Optional')).toBeTruthy();
	expect(screen.queryByRole('button', { name: /skip.*categor/i })).toBeNull();
	firstRender.unmount();

	renderPreview([
		{ id: 'skippable', category: 'Skippable category', type: 'shortText', prompt: 'Skippable question', required: true, skippable: true }
	], [{ id: 'skippable-category', name: 'Skippable category', skippable: true }]);
	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	const sectionIntro = screen.getByRole('heading', { level: 1, name: 'Skippable category' }).parentElement?.parentElement;
	expect(sectionIntro?.querySelector('.category-skip')).toBeTruthy();
	expect(within(sectionIntro as HTMLElement).getByRole('button', { name: /skip this category/i })).toBeTruthy();
});

it('confirms an existing submission and links to the saved response', async () => {
	vi.stubGlobal('scrollTo', vi.fn());
	vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({
		error: 'Submission already recorded',
		submissionId: 'submission-1'
	}), {
		status: 409,
		headers: { 'content-type': 'application/json' }
	}))));
	render(SurveyPage, {
		data: {
			routeMode: 'participant',
			expectedLaunchDate: '',
			questions: [{ id: 'optional', category: 'Only category', type: 'shortText', prompt: 'Optional question', required: false, page: 0 }],
			categories: [{ id: 'only-category', name: 'Only category', skippable: false }],
			isAuthenticated: true
		}
	} as never);

	await fireEvent.click(screen.getByRole('button', { name: /start the survey/i }));
	await fireEvent.click(screen.getByRole('button', { name: /review answers/i }));
	await fireEvent.click(screen.getByRole('button', { name: /submit response/i }));

	expect(await screen.findByText('A response for this survey was already recorded for your account.')).toBeTruthy();
	expect(screen.getByRole('link', { name: 'View your saved response' }).getAttribute('href'))
		.toBe('/profile/results/submission-1');
	expect(screen.queryByText('Your response could not be submitted. Check your connection and try again.')).toBeNull();
});

it('shows a distinct closed-survey message without an expected launch date', () => {
	render(SurveyPage, {
		data: {
			routeMode: 'waiting',
			expectedLaunchDate: '',
			surveyClosed: true,
			questions: [],
			isAuthenticated: false
		}
	} as never);

	expect(screen.getByRole('heading', { name: 'Survey participation is closed.' })).toBeTruthy();
	expect(screen.getByText('The survey is no longer accepting responses.')).toBeTruthy();
	expect(screen.queryByText('Expected launch date')).toBeNull();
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
	expect(screen.getByRole('heading', { level: 2, name: 'Web pattern question' })).toBeTruthy();
	expect(screen.getByRole('heading', { level: 2, name: 'Hidden web pattern question' })).toBeTruthy();
	expect(document.querySelectorAll('.skipped-question')).toHaveLength(2);
	expect(screen.queryByRole('textbox', { name: 'Web pattern question' })).toBeNull();
	expect(screen.getByText(/Skipped questions are marked below/)).toBeTruthy();
});

it('goes to the review page when the last category is skipped', async () => {
	vi.stubGlobal('scrollTo', vi.fn());
	render(SurveyPage, {
		data: {
			routeMode: 'preview',
			expectedLaunchDate: '',
			questions: [{ id: 'only', category: 'Only category', categorySkipButtonText: 'Skip onboarding', type: 'shortText', prompt: 'Only question', required: true, skippable: true, page: 0 }],
			categories: [{ id: 'only-category', name: 'Only category', skippable: true }],
			isAuthenticated: true
		}
	} as never);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	const skipButton = screen.getByRole('button', { name: 'Skip onboarding' });
	expect(skipButton.className).toContain('category-skip-button');
	await fireEvent.click(skipButton);

	expect(screen.getByRole('heading', { level: 1, name: /review/i })).toBeTruthy();
	expect(screen.getByText('Only question')).toBeTruthy();
});

it('lets a participant reopen a single skipped question without reopening the rest', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.input(screen.getByRole('textbox', { name: 'Category A first question' }), { target: { value: 'Show the conditional question' } });
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));
	await fireEvent.click(screen.getByRole('button', { name: /skip.*categor/i }));
	await fireEvent.click(screen.getByRole('button', { name: /^← Back$/i }));

	const reopen = screen.getAllByRole('button', { name: 'Answer this question' });
	expect(reopen).toHaveLength(2);
	await fireEvent.click(reopen[0]);

	expect(screen.getByRole('textbox', { name: 'Web pattern question' })).toBeTruthy();
	expect(screen.queryByRole('textbox', { name: 'Hidden web pattern question' })).toBeNull();
	expect(document.querySelectorAll('.skipped-question')).toHaveLength(1);
	expect(screen.getByRole('button', { name: /skip.*categor/i })).toBeTruthy();

	await fireEvent.input(screen.getByRole('textbox', { name: 'Web pattern question' }), { target: { value: 'Answered after skipping' } });
	// A skipped question still counts as complete for survey flow, so both are done here.
	expect(document.querySelector('.survey-controls')?.textContent).toContain('2 of 2 questions complete');
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));
	expect(screen.getByRole('heading', { level: 1, name: 'Category B' })).toBeTruthy();
});

it('reopens every skipped question in the category with Answer this category', async () => {
	renderPreview();

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));
	await fireEvent.click(screen.getByRole('button', { name: /skip.*categor/i }));
	await fireEvent.click(screen.getByRole('button', { name: /^← Back$/i }));
	expect(document.querySelectorAll('.skipped-question')).toHaveLength(1);

	await fireEvent.click(screen.getByRole('button', { name: 'Answer this category' }));

	expect(document.querySelectorAll('.skipped-question')).toHaveLength(0);
	expect(screen.getByRole('textbox', { name: 'Web pattern question' })).toBeTruthy();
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
	expect(document.querySelectorAll('.skipped-question')).toHaveLength(0);
	expect(screen.getByRole('button', { name: /skip.*categor/i })).toBeTruthy();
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
it('submits a selected single-choice answer when Enter is pressed', async () => {
	renderPreview(
		[
			{
				id: 'single-enter',
				category: 'Category A',
				type: 'single',
				prompt: 'Single-choice question',
				required: true,
				options: [
					{ id: 'first', label: 'First option' },
					{ id: 'second', label: 'Second option' }
				]
			}
		],
		[{ id: 'category-a', name: 'Category A', skippable: false }]
	);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	const radio = screen.getByRole('radio', { name: 'First option' });
	await fireEvent.click(radio);
	await fireEvent.keyDown(radio, { key: 'Enter' });

	expect(screen.getByRole('heading', { level: 1, name: 'Review your responses' })).toBeTruthy();
	expect(screen.getByText('First option')).toBeTruthy();
});

it('preserves the viewport when continuing to the next category', async () => {
	renderPreview(
		[
			{
				id: 'category-a-single',
				category: 'Category A',
				type: 'single',
				prompt: 'Category A question',
				required: true,
				options: [{ id: 'first', label: 'First option' }]
			},
			{
				id: 'category-b-question',
				category: 'Category B',
				type: 'shortText',
				prompt: 'Category B question',
				required: false
			}
		],
		[
			{ id: 'category-a', name: 'Category A', skippable: false },
			{ id: 'category-b', name: 'Category B', skippable: false }
		]
	);

	await fireEvent.click(screen.getByRole('button', { name: /open draft preview/i }));
	const scrollToSpy = vi.fn();
	vi.stubGlobal('scrollTo', scrollToSpy);

	await fireEvent.click(screen.getByRole('radio', { name: 'First option' }));
	await fireEvent.click(screen.getByRole('button', { name: /continue/i }));

	expect(screen.getByRole('heading', { level: 1, name: 'Category B' })).toBeTruthy();
	expect(scrollToSpy).not.toHaveBeenCalled();
});

/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { afterEach, expect, it, vi } from 'vitest';
import AdminPage from '../../routes/admin/+page.svelte';

type Category = {
	id: string;
	name: string;
	displayPosition: number;
	system: boolean;
	skippable?: boolean;
	skipButtonText?: string;
	questionCount?: number;
};

type Question = {
	id: string;
	category: string;
	categoryId?: string;
	type: 'shortText' | 'single' | 'familiarity';
	prompt: string;
	required: boolean;
	page: number;
	status: 'draft' | 'published' | 'retired';
	options?: { id: string; label: string }[];
	retiredFromCategoryId?: string;
	retiredFromCategory?: string;
};
type AdminUser = { id: string; name: string; email: string; role: 'participant' | 'admin'; active: boolean };
type PageDataFixture = {
	categories: Category[];
	adminState: {
		questions: Question[];
		users: AdminUser[];
		answers: never[];
		locked: boolean;
		surveyPublished: boolean;
		surveyClosed: boolean;
		expectedLaunchDate: string;
		publishedQuestions: Question[];
	};
};
type FetchCall = [RequestInfo | URL, RequestInit?];
type FetchMock = { mock: { calls: FetchCall[] } };

const uncategorized: Category = { id: 'uncategorized', name: 'Uncategorized', displayPosition: 0, system: true };
const retired: Category = { id: 'retired', name: 'Retired', displayPosition: 3, system: true };

function category(id: string, name: string, displayPosition: number, skippable = false): Category {
	return { id, name, displayPosition, system: false, skippable };
}

function question(id: string, categoryName: string, categoryId: string): Question {
	return {
		id,
		category: categoryName,
		categoryId,
		type: 'shortText',
		prompt: `${id} prompt`,
		required: false,
		page: 0,
		status: 'draft'
	};
}

function pageData(input: { categories?: Category[]; questions?: Question[]; publishedQuestions?: Question[]; users?: AdminUser[] } = {}): PageDataFixture {
	return {
		categories: input.categories ?? [uncategorized],
		adminState: {
			questions: input.questions ?? [],
			users: input.users ?? [],
			answers: [],
			locked: false,
			surveyPublished: false,
			surveyClosed: false,
			expectedLaunchDate: '',
			publishedQuestions: input.publishedQuestions ?? []
		}
	};
}

function publishedSurvey(live: Question[], published: Question[]): PageDataFixture {
	const data = pageData({ categories: [uncategorized, category('practice', 'Practice', 1)], questions: live, publishedQuestions: published });
	data.adminState.surveyPublished = true;
	return data;
}

function response(body?: unknown, status = 200): Response {
	return new Response(body === undefined ? null : JSON.stringify(body), {
		status,
		headers: body === undefined ? undefined : { 'content-type': 'application/json' }
	});
}

function renderAdmin(data: PageDataFixture) {
	return render(AdminPage, { data } as never);
}

function callsFor(fetchMock: FetchMock, method: string) {
	return fetchMock.mock.calls.filter(([, init]) => {
		const requestMethod = (init as RequestInit | undefined)?.method;
		return method === 'GET' ? !requestMethod || requestMethod === 'GET' : requestMethod === method;
	});
}

it('generates normalized preview invites after saving the current draft and renders delivery results', async () => {
	const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
		if (String(input) === '/api/admin/state') return Promise.resolve(response());
		return Promise.resolve(response({
			invites: [
				{
					email: 'alice@example.com',
					url: 'https://example.test/survey?invite=alice-token',
					expiresAt: '2026-12-22T12:00:00.000Z',
					delivery: 'sent'
				},
				{
					email: 'bob@example.com',
					url: 'https://example.test/survey?invite=bob-token',
					expiresAt: '2026-12-22T12:00:00.000Z',
					delivery: 'unavailable'
				}
			]
		}));
	});
	vi.stubGlobal('fetch', fetchMock);
	const writeText = vi.fn(async () => undefined);
	Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
	renderAdmin(pageData({ questions: [question('q1', 'Uncategorized', 'uncategorized')] }));

	await fireEvent.input(screen.getByLabelText('Invite email addresses'), { target: { value: ' Alice@Example.com\nbob@example.com, alice@example.com ' } });
	await fireEvent.change(screen.getByLabelText('Invite expiry'), { target: { value: '1d' } });
	await fireEvent.click(screen.getByRole('button', { name: 'Generate & send preview invites' }));

	await waitFor(() => expect(callsFor(fetchMock, 'POST')).toHaveLength(1));
	const calls = fetchMock.mock.calls;
	expect(calls.findIndex(([input]) => String(input) === '/api/admin/state')).toBeLessThan(calls.findIndex(([input]) => String(input) === '/api/admin/survey/invites'));
	expect(JSON.parse(String(callsFor(fetchMock, 'POST')[0]![1]?.body))).toEqual({
		emails: ['alice@example.com', 'bob@example.com'],
		expiry: '1d'
	});
	expect(screen.getByText('alice@example.com')).toBeTruthy();
	expect(screen.getByText('https://example.test/survey?invite=alice-token')).toBeTruthy();
	expect(screen.getByText('sent')).toBeTruthy();
	expect(screen.getByText('unavailable')).toBeTruthy();

	await fireEvent.click(screen.getAllByRole('button', { name: 'Copy invite link' })[0]!);
	expect(writeText).toHaveBeenCalledWith('https://example.test/survey?invite=alice-token');
});

it('renders invite validation feedback without sending a request', async () => {
	const fetchMock = vi.fn(() => Promise.resolve(response()));
	vi.stubGlobal('fetch', fetchMock);
	renderAdmin(pageData());

	await fireEvent.click(screen.getByRole('button', { name: 'Generate & send preview invites' }));

	expect(screen.getByText('Enter at least one email address.')).toBeTruthy();
	expect(fetchMock).not.toHaveBeenCalled();
});

it('closes and reopens participation without changing the published configuration state', async () => {
	const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(response({ closed: true })));
	vi.stubGlobal('fetch', fetchMock);
	const data = publishedSurvey([], []);
	renderAdmin(data);

	await fireEvent.click(screen.getByRole('button', { name: 'Close participation' }));
	await waitFor(() => expect(callsFor(fetchMock, 'PATCH')).toHaveLength(1));
	expect(JSON.parse(String(callsFor(fetchMock, 'PATCH')[0][1]?.body))).toEqual({ closed: true });
	expect(screen.getByText('Published · Closed')).toBeTruthy();

	fetchMock.mockResolvedValue(response({ closed: false }));
	await fireEvent.click(screen.getByRole('button', { name: 'Reopen participation' }));
	await waitFor(() => expect(callsFor(fetchMock, 'PATCH')).toHaveLength(2));
	expect(JSON.parse(String(callsFor(fetchMock, 'PATCH')[1][1]?.body))).toEqual({ closed: false });
	expect(screen.getByText('Published')).toBeTruthy();
});

afterEach(() => {
	vi.unstubAllGlobals();
});

it('hides configurable options and removes legacy options when changing a question to familiarity', async () => {
	const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(response()));
	vi.stubGlobal('fetch', fetchMock);
	const configuredQuestion = {
		...question('familiarity', 'Practice', 'practice'),
		type: 'single' as const,
		options: [{ id: 'legacy', label: 'Legacy option' }]
	};
	renderAdmin(pageData({
		categories: [uncategorized, category('practice', 'Practice', 1)],
		questions: [configuredQuestion]
	}));

	await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
	await fireEvent.click(screen.getAllByRole('button', { name: /familiarity prompt/ })[0]);
	await fireEvent.change(screen.getByLabelText('Question type'), { target: { value: 'familiarity' } });

	expect(screen.queryByRole('button', { name: 'Add option' })).toBeNull();

	await fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
	await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));
	const savedState = JSON.parse(String(callsFor(fetchMock, 'PUT')[0]![1]?.body)) as { questions: Question[] };
	expect(savedState.questions[0]).not.toHaveProperty('options');
});

	it('waits for the final question save before deleting its former category', async () => {
		const save = Promise.withResolvers<Response>();
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/state') return save.promise;
			if (String(input).endsWith('/categories/practice') && init?.method === 'DELETE') return Promise.resolve(response(undefined, 204));
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1)],
			questions: [question('q1', 'Practice', 'practice')]
		}));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await fireEvent.click(screen.getAllByRole('button', { name: /q1 prompt/ })[0]);
		await fireEvent.change(screen.getByLabelText('Category', { selector: 'select#draft-category' }), { target: { value: 'uncategorized' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		await fireEvent.click(within(practiceRow as HTMLTableRowElement).getByRole('button', { name: 'Delete category' }));
		expect(callsFor(fetchMock, 'DELETE')).toHaveLength(0);

		save.resolve(response());
		await waitFor(() => expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1));
	});

	it('queues a category rename with updated published snapshots', async () => {
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input).endsWith('/categories/practice') && init?.method === 'PATCH') {
				return Promise.resolve(response({
					category: { ...category('practice', 'Architecture', 1) }
				}));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1)],
			questions: [question('draft', 'Practice', 'stale-practice-id')],
			publishedQuestions: [question('published', 'Practice', 'stale-practice-id')]
		}));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		await fireEvent.change(within(practiceRow as HTMLTableRowElement).getByLabelText('Category name: Practice'), {
			target: { value: 'Architecture' }
		});
		await fireEvent.click(within(practiceRow as HTMLTableRowElement).getByRole('button', { name: 'Save name' }));

		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));
		const putBody = JSON.parse(String((callsFor(fetchMock, 'PUT')[0]![1] as RequestInit).body)) as {
			questions: Question[];
			publishedQuestions: Question[];
		};
		expect(putBody.questions[0]).toMatchObject({ categoryId: 'practice', category: 'Architecture' });
		expect(putBody.publishedQuestions[0]).toMatchObject({ categoryId: 'practice', category: 'Architecture' });
	});

	it('compensates a successful reorder PATCH when the sibling PATCH fails', async () => {
		const categories = [uncategorized, category('practice', 'Practice', 1), category('delivery', 'Delivery', 2)];
		const canonical = categories.map((item) => ({ ...item }));
		let patchCount = 0;
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			const url = String(input);
			if (init?.method === 'PATCH') {
				patchCount += 1;
				if (patchCount === 1) return Promise.resolve(response({ category: { ...categories[1], displayPosition: 2 } }));
				if (patchCount === 2) return Promise.resolve(response({ error: 'Delivery reorder failed' }, 500));
				return Promise.resolve(response({ category: { ...categories[1], displayPosition: 1 } }));
			}
			if (url === '/api/admin/categories') return Promise.resolve(response({ categories: canonical }));
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories }));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		await fireEvent.click(within(practiceRow as HTMLTableRowElement).getByRole('button', { name: 'Move question down' }));

		const status = await screen.findByRole('status');
		expect(status.textContent).toContain('Delivery reorder failed');
		expect(callsFor(fetchMock, 'PATCH')).toHaveLength(3);
		expect(callsFor(fetchMock, 'GET')).toHaveLength(1);
		const patchBodies = callsFor(fetchMock, 'PATCH').map(([, init]) => JSON.parse(String((init as RequestInit).body)) as { displayPosition: number });
		expect(patchBodies.map((body) => body.displayPosition)).toEqual([2, 1, 1]);
	});

	it('persists the category skippable checkbox', async () => {
		const categories = [uncategorized, category('practice', 'Practice', 1)];
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input).endsWith('/categories/practice') && init?.method === 'PATCH') {
				return Promise.resolve(response({ category: { ...categories[1], skippable: true } }));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories }));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		const checkbox = within(practiceRow as HTMLTableRowElement).getByRole('checkbox', { name: 'Practice' });
		await fireEvent.click(checkbox);

		await waitFor(() => expect(callsFor(fetchMock, 'PATCH')).toHaveLength(1));
		const body = JSON.parse(String((callsFor(fetchMock, 'PATCH')[0]![1] as RequestInit).body)) as { skippable: boolean };
		expect(body).toEqual({ skippable: true });
	});

	it('saves custom category skip button text', async () => {
		const categories = [uncategorized, category('practice', 'Practice', 1, true)];
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input).endsWith('/categories/practice') && init?.method === 'PATCH') {
				return Promise.resolve(response({ category: { ...categories[1], skipButtonText: 'Skip practice' } }));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories }));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const input = screen.getByLabelText(/Skip button text: Practice/);
		await fireEvent.change(input, { target: { value: 'Skip practice' } });

		await waitFor(() => expect(callsFor(fetchMock, 'PATCH')).toHaveLength(1));
		const body = JSON.parse(String((callsFor(fetchMock, 'PATCH')[0]![1] as RequestInit).body)) as { skipButtonText: string };
		expect(body).toEqual({ skipButtonText: 'Skip practice' });
	});

	it('shows both reserved categories as hidden and disables their configuration controls', async () => {
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1), retired]
		}));
		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));

		const categoryTable = screen.getByRole('table');
		expect(within(categoryTable).getAllByText('RESERVED')).toHaveLength(2);
		expect(within(categoryTable).getAllByText(/Hidden from participants/)).toHaveLength(2);
		expect(within(categoryTable).getByText(/Automatically stores retired questions/)).toBeTruthy();

		for (const name of ['Uncategorized', 'Retired']) {
			const row = within(categoryTable).getByText(name).closest('tr');
			expect(row).toBeTruthy();
			expect(within(row as HTMLTableRowElement).queryByLabelText(`Category name: ${name}`)).toBeNull();
			expect((within(row as HTMLTableRowElement).getByRole('checkbox', { name }) as HTMLInputElement).disabled).toBe(true);
			expect((within(row as HTMLTableRowElement).getByRole('button', { name: 'Save name' }) as HTMLButtonElement).disabled).toBe(true);
			expect((within(row as HTMLTableRowElement).getByRole('button', { name: 'Move question up' }) as HTMLButtonElement).disabled).toBe(true);
			expect((within(row as HTMLTableRowElement).getByRole('button', { name: 'Move question down' }) as HTMLButtonElement).disabled).toBe(true);
			expect((within(row as HTMLTableRowElement).getByRole('button', { name: 'Delete category' }) as HTMLButtonElement).disabled).toBe(true);
		}
	});

	it('automatically moves retired questions into Retired and restores their prior category', async () => {
		const fetchMock = vi.fn((..._request: [RequestInfo | URL, RequestInit?]) => Promise.resolve(response()));
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1, true), retired],
			questions: [question('q1', 'Practice', 'practice')]
		}));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await fireEvent.click(screen.getAllByRole('button', { name: /q1 prompt/ })[0]);
		expect(Array.from((screen.getByLabelText('Category', { selector: 'select#draft-category' }) as HTMLSelectElement).options).map((option) => option.value)).not.toContain('retired');
		await fireEvent.click(screen.getByRole('button', { name: 'Retire question' }));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));

		const retiredState = JSON.parse(String((callsFor(fetchMock, 'PUT')[0]![1] as RequestInit).body)) as { questions: Question[] };
		expect(retiredState.questions[0]).toMatchObject({
			status: 'retired',
			categoryId: 'retired',
			category: 'Retired',
			retiredFromCategoryId: 'practice',
			retiredFromCategory: 'Practice'
		});

		await fireEvent.click(screen.getByRole('button', { name: 'Restore question' }));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(2));
		const restoredState = JSON.parse(String((callsFor(fetchMock, 'PUT')[1]![1] as RequestInit).body)) as { questions: Question[] };
		expect(restoredState.questions[0]).toMatchObject({
			status: 'draft',
			categoryId: 'practice',
			category: 'Practice'
		});
		expect(restoredState.questions[0]).not.toHaveProperty('retiredFromCategoryId');
	});

	it('clears the active question category filter after deleting that category', async () => {
		const categories = [uncategorized, category('practice', 'Practice', 1)];
		const questions = [question('q1', 'Practice', 'practice'), question('legacy', 'Practice', 'uncategorized')];
		const fetchMock = vi.fn((...request: [RequestInfo | URL, RequestInit?]) =>
			request[1]?.method === 'DELETE' ? Promise.resolve(response(undefined, 204)) : Promise.resolve(response())
		);
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories, questions }));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Practice' } });
		await fireEvent.click(screen.getAllByRole('button', { name: /q1 prompt/ })[0]);
		await fireEvent.change(screen.getByLabelText('Category', { selector: 'select#draft-category' }), { target: { value: 'uncategorized' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		await fireEvent.click(within(practiceRow as HTMLTableRowElement).getByRole('button', { name: 'Delete category' }));
		await waitFor(() => expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await waitFor(() => expect((screen.getByLabelText('Category', { selector: 'select#question-category' }) as HTMLSelectElement).value).toBe(''));
	});

	it('persists and edits a new question with canonical Uncategorized fields', async () => {
		const canonical = { id: 'uncat-id', name: 'Uncategorized', displayPosition: 0, system: true };
		const fetchMock = vi.fn((..._request: [RequestInfo | URL, RequestInit?]) => Promise.resolve(response()));
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [canonical] }));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await fireEvent.click(screen.getAllByRole('button', { name: 'New question' })[0]);
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));

		const stateCall = callsFor(fetchMock, 'PUT')[0];
		const savedState = JSON.parse(String((stateCall[1] as RequestInit).body)) as { questions: Question[] };
		expect(savedState.questions.at(-1)).toMatchObject({ categoryId: 'uncat-id', category: 'Uncategorized' });
		expect((screen.getByLabelText('Category', { selector: 'select#draft-category' }) as HTMLSelectElement).value).toBe('uncat-id');
	});
	it('blocks question mutation controls while category deletion is pending, then clears the block on failure', async () => {
		const save = Promise.withResolvers<Response>();
		const deleteRequest = Promise.withResolvers<Response>();
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/state') return save.promise;
			if (String(input).endsWith('/categories/practice') && init?.method === 'DELETE') return deleteRequest.promise;
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1)],
			questions: [question('q1', 'Practice', 'practice')]
		}));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await fireEvent.click(screen.getAllByRole('button', { name: /q1 prompt/ })[0]);
		await fireEvent.change(screen.getByLabelText('Category', { selector: 'select#draft-category' }), { target: { value: 'uncategorized' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		await fireEvent.click(within(practiceRow as HTMLTableRowElement).getByRole('button', { name: 'Delete category' }));
		save.resolve(response());
		await waitFor(() => expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		expect((screen.getAllByRole('button', { name: 'New question' })[0] as HTMLButtonElement).disabled).toBe(true);
		deleteRequest.resolve(response({ error: 'delete failed' }, 500));
		await screen.findByText('delete failed');
		expect((screen.getAllByRole('button', { name: 'New question' })[0] as HTMLButtonElement).disabled).toBe(false);
	});

	it('filters migrated questions by category ID while showing the managed category name', async () => {
		const fetchMock = vi.fn((..._request: [RequestInfo | URL, RequestInit?]) => Promise.resolve(response()));
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1)],
			questions: [question('migrated', 'Old practice name', 'practice')]
		}));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		const filter = screen.getByLabelText('Category', { selector: 'select#question-category' }) as HTMLSelectElement;
		expect(Array.from(filter.options).map((option) => [option.value, option.textContent])).toContainEqual(['practice', 'Practice']);
		await fireEvent.change(filter, { target: { value: 'practice' } });
		expect(screen.getAllByRole('button', { name: /migrated prompt/ })[0]).toBeTruthy();
	});

	it('lets an administrator unlock the configuration after locking it', async () => {
		const fetchMock = vi.fn((..._request: [RequestInfo | URL, RequestInit?]) => Promise.resolve(response({ saved: true })));
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized, category('practice', 'Practice', 1)] }));
		const lockToggle = screen.getByRole('button', { name: 'Unlocked' });

		await fireEvent.click(lockToggle);
		await waitFor(() => expect(screen.getByRole('button', { name: 'Locked' }).getAttribute('aria-pressed')).toBe('true'));
		expect((screen.getByRole('button', { name: 'Locked' }) as HTMLButtonElement).disabled).toBe(false);

		await fireEvent.click(screen.getByRole('button', { name: 'Locked' }));
		await waitFor(() => expect(screen.getByRole('button', { name: 'Unlocked' }).getAttribute('aria-pressed')).toBe('false'));
		const saves = callsFor(fetchMock, 'PUT').map(([, init]) => JSON.parse(String(init?.body)).locked);
		expect(saves).toEqual([true, false]);
	});

	it('marks each question as live, edited or new against the published survey and counts what is pending', async () => {
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response())));
		const same = { ...question('same', 'Practice', 'practice'), status: 'published' as never };
		const edited = { ...question('edited', 'Practice', 'practice'), prompt: 'A new prompt', status: 'published' as never };
		const added = question('added', 'Practice', 'practice');
		renderAdmin(publishedSurvey([same, edited, added], [same, { ...edited, prompt: 'The old prompt' }]));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));

		const badgeFor = (id: string) => screen.getByText(`${id} prompt`, { exact: false }).closest('.question-admin-row')?.querySelector('.question-status')?.textContent?.trim();
		expect(badgeFor('same')).toBe('Live');
		expect(badgeFor('added')).toBe('New');
		expect(screen.getByText('A new prompt').closest('.question-admin-row')?.querySelector('.question-status')?.textContent?.trim()).toBe('Edited');
		expect(screen.getByText('A new prompt').closest('.question-admin-row')?.querySelector('.question-status')?.getAttribute('title')).toContain('question text');
		expect(screen.getByText(/2 unpublished changes/)).toBeTruthy();

		await fireEvent.change(document.querySelector('select#question-publication') as HTMLSelectElement, { target: { value: 'pending' } });
		expect(screen.queryByText('same prompt')).toBeNull();
		expect(screen.getByText('added prompt')).toBeTruthy();
	});

	it('says nothing is live yet before the survey is published, and has nothing to publish once it matches', async () => {
		vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response())));
		const draftSurvey = pageData({ categories: [uncategorized, category('practice', 'Practice', 1)], questions: [question('q1', 'Practice', 'practice')] });
		const view = renderAdmin(draftSurvey);

		expect(screen.getByText(/The survey is not published/)).toBeTruthy();
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		expect(document.querySelector('.question-admin-row .question-status')?.textContent?.trim()).toBe('Draft');
		view.unmount();

		const live = { ...question('q1', 'Practice', 'practice'), status: 'published' as never };
		renderAdmin(publishedSurvey([live], [live]));
		expect(screen.getByText(/matches this configuration/)).toBeTruthy();
		expect((screen.getByRole('button', { name: 'Nothing to publish' }) as HTMLButtonElement).disabled).toBe(true);
	});

	it('shows a loading state on a button until its database save finishes', async () => {
		const save = Promise.withResolvers<Response>();
		const fetchMock = vi.fn((input: RequestInfo | URL) => String(input) === '/api/admin/state' ? save.promise : Promise.resolve(response()));
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized, category('practice', 'Practice', 1)] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));

		await fireEvent.click(screen.getAllByRole('button', { name: 'New question' })[0]);

		const busyButtons = await screen.findAllByRole('button', { name: 'Saving…' });
		for (const busyButton of busyButtons) {
			expect(busyButton.getAttribute('aria-busy')).toBe('true');
			expect((busyButton as HTMLButtonElement).disabled).toBe(true);
		}
		expect(screen.getByText('Saving to the database…')).toBeTruthy();

		save.resolve(response({ saved: true }));
		await waitFor(() => expect(screen.queryByRole('button', { name: 'Saving…' })).toBeNull());
		expect(screen.queryByText('Saving to the database…')).toBeNull();
		expect(screen.getAllByRole('button', { name: 'New question' })[0].getAttribute('aria-busy')).not.toBe('true');
	});

	it('blocks category deletion when a published snapshot references it', async () => {
		const fetchMock = vi.fn((..._request: [RequestInfo | URL, RequestInit?]) => Promise.resolve(response()));
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1)],
			publishedQuestions: [question('published', 'Practice', 'stale-practice-id')]
		}));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		await fireEvent.click(within(practiceRow as HTMLTableRowElement).getByRole('button', { name: 'Delete category' }));

		expect(callsFor(fetchMock, 'DELETE')).toHaveLength(0);
		expect(screen.getByRole('status').textContent).toContain('Publish survey updates to refresh it');
	});

	it('registers the sample category before persisting sample questions', async () => {
		const sampleCategory = category('sample', 'Sample questions', 1);
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') {
				return Promise.resolve(response({ category: sampleCategory }, 201));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized] }));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await fireEvent.click(screen.getByRole('button', { name: 'Add sample questions' }));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));

		expect(callsFor(fetchMock, 'POST')).toHaveLength(1);
		const postBody = JSON.parse(String((callsFor(fetchMock, 'POST')[0][1] as RequestInit).body)) as { name: string };
		expect(postBody.name).toBe('Sample questions');
		const savedState = JSON.parse(String((callsFor(fetchMock, 'PUT')[0][1] as RequestInit).body)) as { questions: Question[] };
		expect(savedState.questions).toHaveLength(3);
		expect(savedState.questions.every((item) => item.categoryId === 'sample' && item.category === 'Sample questions')).toBe(true);
	});

	it('refreshes managed categories after a duplicate registration during CSV import', async () => {
		const importedCategory = category('operations', 'Operations', 1);
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') {
				return Promise.resolve(response({ error: 'Category already exists' }, 409));
			}
			if (String(input) === '/api/admin/categories') {
				return Promise.resolve(response({ categories: [uncategorized, importedCategory] }));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));

		const csv = new File(
			['id,category,type,prompt,required,options\nimported, operations ,shortText,Imported prompt,false,'],
			'questions.csv',
			{ type: 'text/csv' }
		);
		const input = screen.getByLabelText('Import CSV') as HTMLInputElement;
		await fireEvent.change(input, { target: { files: [csv] } });
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));

		expect(callsFor(fetchMock, 'POST')).toHaveLength(1);
		expect(callsFor(fetchMock, 'GET')).toHaveLength(1);
		const savedState = JSON.parse(String((callsFor(fetchMock, 'PUT')[0][1] as RequestInit).body)) as { questions: Question[] };
		expect(savedState.questions.at(-1)).toMatchObject({ categoryId: 'operations', category: 'Operations' });
	});

	it('does not persist CSV questions when category registration fails', async () => {
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') {
				return Promise.resolve(response({ error: 'Category service unavailable' }, 503));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));

		const csv = new File(
			['id,category,type,prompt,required,options\nfailed,Unavailable,shortText,No save,false,'],
			'questions.csv',
			{ type: 'text/csv' }
		);
		await fireEvent.change(screen.getByLabelText('Import CSV'), { target: { files: [csv] } });
		await waitFor(() => expect(screen.getAllByRole('status').some((node) => node.textContent?.includes('Category service unavailable'))).toBe(true));
		expect(callsFor(fetchMock, 'PUT')).toHaveLength(0);
	});
	it('deletes categories created before a later CSV category registration fails', async () => {
		const firstCategory = category('operations', 'Operations', 1);
		let registrations = 0;
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') {
				registrations += 1;
				return registrations === 1
					? Promise.resolve(response({ category: firstCategory }, 201))
					: Promise.resolve(response({ error: 'Category service unavailable' }, 503));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));

		const csv = new File(
			['id,category,type,prompt,required,options\nfirst,Operations,shortText,First,false,\nsecond,Architecture,shortText,Second,false,'],
			'questions.csv',
			{ type: 'text/csv' }
		);
		await fireEvent.change(screen.getByLabelText('Import CSV'), { target: { files: [csv] } });
		await waitFor(() => expect(screen.getAllByRole('status').some((node) => node.textContent?.includes('Category service unavailable'))).toBe(true));

		expect(callsFor(fetchMock, 'PUT')).toHaveLength(0);
		const deletes = callsFor(fetchMock, 'DELETE');
		expect(deletes).toHaveLength(1);
		expect(String(deletes[0][0])).toBe('/api/admin/categories/operations');
		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		expect(screen.queryByDisplayValue('Operations')).not.toBeNull();
	});

	it('rolls back managed categories when the state save fails and preserves that error', async () => {
		const importedCategory = category('operations', 'Operations', 1);
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') {
				return Promise.resolve(response({ category: importedCategory }, 201));
			}
			if (String(input) === '/api/admin/state' && init?.method === 'PUT') {
				return Promise.resolve(response({ error: 'State write failed' }, 503));
			}
			if (String(input) === '/api/admin/categories/operations' && init?.method === 'DELETE') {
				return Promise.resolve(response({ error: 'Cleanup failed' }, 503));
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));

		const csv = new File(
			['id,category,type,prompt,required,options\nimported,Operations,shortText,Imported,false,'],
			'questions.csv',
			{ type: 'text/csv' }
		);
		await fireEvent.change(screen.getByLabelText('Import CSV'), { target: { files: [csv] } });
		await waitFor(() => expect(screen.getAllByRole('status').some((node) => node.textContent?.includes('State write failed'))).toBe(true));

		expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1);
		expect(screen.getAllByRole('status').some((node) => node.textContent?.includes('Cleanup failed'))).toBe(false);
		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		expect(screen.queryByDisplayValue('Operations')).not.toBeNull();
	});

	it('retains created categories when cleanup and refresh both fail during rollback', async () => {
		const importedCategory = category('operations', 'Operations', 1);
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') {
				return Promise.resolve(response({ category: importedCategory }, 201));
			}
			if (String(input) === '/api/admin/state' && init?.method === 'PUT') {
				return Promise.resolve(response({ error: 'State write failed' }, 503));
			}
			if (String(input) === '/api/admin/categories/operations' && init?.method === 'DELETE') {
				return Promise.resolve(response({ error: 'Cleanup failed' }, 503));
			}
			if (String(input) === '/api/admin/categories') return Promise.resolve(response({ error: 'Refresh failed' }, 503));
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized] }));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		const csv = new File(
			['id,category,type,prompt,required,options\nimported,Operations,shortText,Imported,false,'],
			'questions.csv',
			{ type: 'text/csv' }
		);
		await fireEvent.change(screen.getByLabelText('Import CSV'), { target: { files: [csv] } });
		await waitFor(() => expect(screen.getAllByRole('status').some((node) => node.textContent?.includes('State write failed'))).toBe(true));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		expect(screen.queryByDisplayValue('Operations')).not.toBeNull();
	});

	it('locks question and import controls for the whole sample registration and save flow', async () => {
		const registration = Promise.withResolvers<Response>();
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') return registration.promise;
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized] }));

		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		void fireEvent.click(screen.getByRole('button', { name: 'Add sample questions' }));
		await waitFor(() => expect(callsFor(fetchMock, 'POST')).toHaveLength(1));

		expect((screen.getAllByRole('button', { name: 'New question' })[0] as HTMLButtonElement).disabled).toBe(true);
		expect((screen.getByLabelText('Import CSV') as HTMLInputElement).disabled).toBe(true);
		registration.resolve(response({ category: category('sample', 'Sample questions', 1) }, 201));
	});

	it('defers unrelated user saves while category deletion is pending', async () => {
		const deletion = Promise.withResolvers<Response>();
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input).endsWith('/categories/practice') && init?.method === 'DELETE') return deletion.promise;
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({
			categories: [uncategorized, category('practice', 'Practice', 1)],
			users: [{ id: 'u1', name: 'Admin', email: 'admin@example.com', role: 'admin', active: true }]
		}));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		const practiceRow = screen.getByLabelText('Category name: Practice').closest('tr');
		expect(practiceRow).toBeTruthy();
		await fireEvent.click(within(practiceRow as HTMLTableRowElement).getByRole('button', { name: 'Delete category' }));
		await waitFor(() => expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Users & access' }));
		const role = screen.getByLabelText('Role: Admin') as HTMLSelectElement;
		expect(role.disabled).toBe(true);
		expect(role.value).toBe('admin');
		deletion.resolve(response());
	});

	it('serializes category deletion behind sample registration and persistence', async () => {
		const registration = Promise.withResolvers<Response>();
		const deletion = Promise.withResolvers<Response>();
		const sampleCategory = category('sample', 'Sample questions', 1);
		let deleteCount = 0;
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') return registration.promise;
			if (String(input).startsWith('/api/admin/categories/') && init?.method === 'DELETE') {
				deleteCount += 1;
				return deleteCount === 1 ? deletion.promise : Promise.resolve(response());
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized, category('existing', 'Existing', 1)] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		void fireEvent.click(screen.getByRole('button', { name: 'Add sample questions' }));
		await waitFor(() => expect(callsFor(fetchMock, 'POST')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		void fireEvent.click(screen.getAllByRole('button', { name: 'Delete category' })[1]);
		expect(callsFor(fetchMock, 'DELETE')).toHaveLength(0);

		registration.resolve(response({ category: sampleCategory }, 201));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));
		await waitFor(() => expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1));
		expect(screen.getAllByRole('button', { name: /What is one architecture decision/ })[0]).toBeTruthy();
		deletion.resolve(response());
	});

	it('serializes category deletion behind import file reading and persistence', async () => {
		const fileText = Promise.withResolvers<string>();
		const deletion = Promise.withResolvers<Response>();
		const importedCategory = category('operations', 'Operations', 1);
		const file = new File(
			['id,category,type,prompt,required,options\nimported,Operations,shortText,Imported,false,'],
			'questions.csv',
			{ type: 'text/csv' }
		);
		vi.spyOn(file, 'text').mockReturnValue(fileText.promise);
		let deleteCount = 0;
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') {
				return Promise.resolve(response({ category: importedCategory }, 201));
			}
			if (String(input).startsWith('/api/admin/categories/') && init?.method === 'DELETE') {
				deleteCount += 1;
				return deleteCount === 1 ? deletion.promise : Promise.resolve(response());
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized, category('existing', 'Existing', 1)] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		await fireEvent.change(screen.getByLabelText('Import CSV'), { target: { files: [file] } });
		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		void fireEvent.click(screen.getAllByRole('button', { name: 'Delete category' })[1]);
		expect(callsFor(fetchMock, 'DELETE')).toHaveLength(0);

		fileText.resolve(await file.arrayBuffer().then((bytes) => new TextDecoder().decode(bytes)));
		await waitFor(() => expect(callsFor(fetchMock, 'POST')).toHaveLength(1));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));
		await waitFor(() => expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1));
		deletion.resolve(response());
	});

	it('serializes category deletion behind import registration and persistence', async () => {
		const registration = Promise.withResolvers<Response>();
		const deletion = Promise.withResolvers<Response>();
		const importedCategory = category('operations', 'Operations', 1);
		let deleteCount = 0;
		const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
			if (String(input) === '/api/admin/categories' && init?.method === 'POST') return registration.promise;
			if (String(input).startsWith('/api/admin/categories/') && init?.method === 'DELETE') {
				deleteCount += 1;
				return deleteCount === 1 ? deletion.promise : Promise.resolve(response());
			}
			return Promise.resolve(response());
		});
		vi.stubGlobal('fetch', fetchMock);
		renderAdmin(pageData({ categories: [uncategorized, category('existing', 'Existing', 1)] }));
		await fireEvent.click(screen.getByRole('button', { name: 'Question engine' }));
		const csv = new File(
			['id,category,type,prompt,required,options\nimported,Operations,shortText,Imported,false,'],
			'questions.csv',
			{ type: 'text/csv' }
		);
		await fireEvent.change(screen.getByLabelText('Import CSV'), { target: { files: [csv] } });
		await waitFor(() => expect(callsFor(fetchMock, 'POST')).toHaveLength(1));

		await fireEvent.click(screen.getByRole('button', { name: 'Categories' }));
		void fireEvent.click(screen.getAllByRole('button', { name: 'Delete category' })[1]);
		expect(callsFor(fetchMock, 'DELETE')).toHaveLength(0);

		registration.resolve(response({ category: importedCategory }, 201));
		await waitFor(() => expect(callsFor(fetchMock, 'PUT')).toHaveLength(1));
		await waitFor(() => expect(callsFor(fetchMock, 'DELETE')).toHaveLength(1));
		deletion.resolve(response());
	});

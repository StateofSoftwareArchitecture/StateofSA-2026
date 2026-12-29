import { describe, expect, it, vi } from 'vitest';

const { getDatabase, listCategories, resolveInvite } = vi.hoisted(() => ({
	getDatabase: vi.fn(),
	listCategories: vi.fn(),
	resolveInvite: vi.fn()
}));
vi.mock('../../lib/server/mongodb', () => ({ getDatabase }));
vi.mock('../../lib/server/categories', () => ({ listCategories }));
vi.mock('../../lib/server/survey-preview-invites', () => {
	class MockSurveyPreviewInviteService {
		resolveInvite(token: string) {
			return resolveInvite(token);
		}
	}
	return { SurveyPreviewInviteService: MockSurveyPreviewInviteService };
});

const { load } = await import('./+page.server');

const publishedQuestion: {
	id: string;
	category: string;
	type: string;
	prompt: Record<string, string>;
	status: string;
	surveyId: string;
	categoryId?: string;
	options?: Array<Record<string, unknown>>;
} = {
	id: 'q1',
	category: 'Context',
	type: 'shortText',
	prompt: { EN: 'Published text' },
	status: 'published',
	surveyId: 'main-survey'
};
const draftQuestion = { ...publishedQuestion, prompt: { EN: 'Draft text' } };
type SurveyRouteResult = {
	routeMode: string;
	previewSource?: string;
	questions: Array<{ id: string; category?: string; prompt: string; skippable?: boolean }>;
	locale: 'en' | 'pt-BR' | 'es' | 'uk-UA';
};

function setupDatabase() {
	listCategories.mockResolvedValue([]);
	const findQuestions = vi.fn(() => ({
		sort: () => ({ toArray: async () => [draftQuestion] })
	}));
	getDatabase.mockResolvedValue({
		collection: (name: string) => ({
			findOne: async () => name === 'surveys' ? {
				id: 'main-survey',
				status: 'published',
				expectedLaunchDate: '',
				publishedQuestions: [publishedQuestion]
			} : null,
			find: findQuestions
		})
	});
	return findQuestions;
}

describe('survey publication route', () => {
	it('keeps participants on the immutable snapshot while preview reads current drafts', async () => {
		const findQuestions = setupDatabase();
		const participant = await load({
			url: new URL('http://localhost/survey'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0]) as SurveyRouteResult;

		expect(participant.routeMode).toBe('participant');
		expect(participant.questions[0]?.prompt).toBe('Published text');
		expect(findQuestions).not.toHaveBeenCalled();

		const preview = await load({
			url: new URL('http://localhost/survey?preview=1'),
			locals: { user: { roles: ['admin'] } }
		} as unknown as Parameters<typeof load>[0]) as SurveyRouteResult;

		expect(preview.routeMode).toBe('preview');
		expect(preview.questions[0]?.prompt).toBe('Draft text');
		expect(findQuestions).toHaveBeenCalledOnce();
	});

	it('localizes published prompts and options from the selected parent locale', async () => {
		setupDatabase();
		publishedQuestion.prompt = { EN: 'Published text', es: 'Texto publicado' };
		publishedQuestion.options = [{ id: 'yes', label: { EN: 'Yes', es: 'Sí' } }];

		const participant = await load({
			url: new URL('http://localhost/survey'),
			locals: { user: null },
			parent: async () => ({ locale: 'es' })
		} as unknown as Parameters<typeof load>[0]) as SurveyRouteResult & {
			questions: Array<{ prompt: string; options?: Array<{ label: string }> }>;
		};

		expect(participant.questions[0]).toMatchObject({
			prompt: 'Published text',
			options: [{ label: 'Yes' }]
		});
		expect(participant.locale).toBe('es');
	});

	it('keeps preview=1 administrator-only before accessing survey data', async () => {
		setupDatabase();
		getDatabase.mockClear();

		await expect(load({
			url: new URL('http://localhost/survey?preview=1'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0])).rejects.toMatchObject({
			status: 403
		});
		expect(getDatabase).not.toHaveBeenCalled();
	});

	it('loads current drafts for a valid invite without authenticating the visitor', async () => {
		const findQuestions = setupDatabase();
		resolveInvite.mockResolvedValue({
			surveyId: 'main-survey',
			email: 'reviewer@example.com',
			expiresAt: new Date('2026-12-21T13:00:00.000Z')
		});

		const preview = await load({
			url: new URL('http://localhost/survey?invite=opaque-token'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0]) as SurveyRouteResult;

		expect(preview).toMatchObject({
			routeMode: 'preview',
			previewSource: 'invite',
			questions: [{ prompt: 'Draft text' }]
		});
		expect(resolveInvite).toHaveBeenCalledWith('opaque-token');
		expect(findQuestions).toHaveBeenCalledOnce();
	});

	it('returns not found for an unknown invite token', async () => {
		setupDatabase();
		resolveInvite.mockResolvedValue(null);

		await expect(load({
			url: new URL('http://localhost/survey?invite=unknown'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0])).rejects.toMatchObject({ status: 404 });
	});

	it('returns gone at the exact invite expiry boundary', async () => {
		setupDatabase();
		resolveInvite.mockResolvedValue({ status: 'expired' });

		await expect(load({
			url: new URL('http://localhost/survey?invite=expired'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0])).rejects.toMatchObject({ status: 410 });
	});

	it('resolves a renamed category from the canonical ID while preserving the legacy fallback', async () => {
		setupDatabase();
		listCategories.mockResolvedValue([{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Architecture',
			displayPosition: 1,
			system: false,
			skippable: true,
			normalizedName: 'architecture'
		}]);
		publishedQuestion.category = 'Legacy category';
		publishedQuestion.categoryId = 'category-1';

		const participant = await load({
			url: new URL('http://localhost/survey'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0]) as SurveyRouteResult & {
			questions: Array<{ category: string; categoryId?: string }>
		};

		expect(participant.questions[0]).toMatchObject({ category: 'Architecture', categoryId: 'category-1', skippable: true });
	});

	it('loads the category-specific skip button label into survey questions', async () => {
		setupDatabase();
		listCategories.mockResolvedValue([{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Context',
			displayPosition: 1,
			system: false,
			skippable: true,
			skipButtonText: 'Skip context',
			normalizedName: 'context'
		}]);
		publishedQuestion.categoryId = 'category-1';

		const participant = await load({
			url: new URL('http://localhost/survey'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0]) as SurveyRouteResult & {
			questions: Array<{ categorySkipButtonText?: string }>
		};

		expect(participant.questions[0]?.categorySkipButtonText).toBe('Skip context');
	});

	it('hides reserved categories from participants without dropping uncategorized question content', async () => {
		setupDatabase();
		listCategories.mockResolvedValue([
			{ id: 'uncategorized', surveyId: 'main-survey', name: 'Uncategorized', displayPosition: 0, system: true, skippable: false, normalizedName: 'uncategorized' },
			{ id: 'retired', surveyId: 'main-survey', name: 'Retired', displayPosition: 3, system: true, skippable: false, normalizedName: 'retired' },
			{ id: 'context', surveyId: 'main-survey', name: 'Context', displayPosition: 1, system: false, skippable: false, normalizedName: 'context' }
		]);
		const published = [
			{ ...publishedQuestion, id: 'uncat-q', category: 'Uncategorized', categoryId: 'uncategorized' },
			{ ...publishedQuestion, id: 'retired-q', category: 'Retired', categoryId: 'retired' },
			{ ...publishedQuestion, id: 'retired-status-q', status: 'retired' },
			{ ...publishedQuestion, id: 'context-q', category: 'Context', categoryId: 'context' }
		];
		getDatabase.mockResolvedValue({
			collection: (name: string) => ({
				findOne: async () => name === 'surveys' ? {
					id: 'main-survey',
					status: 'published',
					expectedLaunchDate: '',
					publishedQuestions: published
				} : null,
				find: vi.fn()
			})
		});

		const participant = await load({
			url: new URL('http://localhost/survey'),
			locals: { user: null }
		} as unknown as Parameters<typeof load>[0]) as SurveyRouteResult & {
			questions: Array<{ id: string; category: string }>;
		};

		expect(participant.questions.map((question) => question.id)).toEqual(['uncat-q', 'context-q']);
		expect(participant.questions[0]?.category).toBe('Additional questions');
		expect(participant.questions.map((question) => question.category)).not.toContain('Uncategorized');
		expect(participant.questions.map((question) => question.category)).not.toContain('Retired');
	});
});

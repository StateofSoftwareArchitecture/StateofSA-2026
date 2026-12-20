import { describe, expect, it, vi } from 'vitest';

const { getDatabase, listCategories } = vi.hoisted(() => ({ getDatabase: vi.fn(), listCategories: vi.fn() }));
vi.mock('../../lib/server/mongodb', () => ({ getDatabase }));
vi.mock('../../lib/server/categories', () => ({ listCategories }));

const { load } = await import('./+page.server');

const publishedQuestion: {
	id: string;
	category: string;
	type: string;
	prompt: { EN: string };
	status: string;
	surveyId: string;
	categoryId?: string;
} = {
	id: 'q1',
	category: 'Context',
	type: 'shortText',
	prompt: { EN: 'Published text' },
	status: 'published',
	surveyId: 'main-survey'
};
const draftQuestion = { ...publishedQuestion, prompt: { EN: 'Draft text' } };
type SurveyRouteResult = { routeMode: string; questions: Array<{ prompt: string; skippable?: boolean }> };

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
});

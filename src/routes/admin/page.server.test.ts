import { describe, expect, it, vi } from 'vitest';

const events: string[] = [];
const categories = [
	{
		id: 'category-second',
		surveyId: 'main-survey',
		name: 'Second',
		displayPosition: 2,
		system: false,
		normalizedName: 'second'
	},
	{
		id: 'category-first',
		surveyId: 'main-survey',
		name: 'First',
		displayPosition: 1,
		system: false,
		normalizedName: 'first'
	}
];
const { getDatabase, ensureCategories, listCategories } = vi.hoisted(() => ({
	getDatabase: vi.fn(),
	ensureCategories: vi.fn(),
	listCategories: vi.fn()
}));
vi.mock('../../lib/server/mongodb', () => ({ getDatabase }));
vi.mock('../../lib/server/categories', () => ({ ensureCategories, listCategories }));

const { load } = await import('./+page.server');

function cursor(documents: Record<string, unknown>[], name: string) {
	return {
		limit: () => ({ toArray: async () => documents }),
		sort: () => ({
			toArray: async () => {
				if (name === 'questions') events.push('questions');
				return documents;
			}
		})
	};
}

function setupDatabase() {
	events.length = 0;
	ensureCategories.mockImplementation(async () => {
		events.push('ensure');
	});
	listCategories.mockImplementation(async () => {
		events.push('list');
		return categories;
	});
	const questions = [{
		id: 'q1',
		category: 'Legacy First',
		categoryId: 'category-first',
		type: 'shortText',
		prompt: { EN: 'Question' },
		options: [{ id: 'legacy-option', label: { EN: 'Legacy option' } }],
		status: 'draft',
		surveyId: 'main-survey'
	}];
	getDatabase.mockResolvedValue({
		collection: (name: string) => ({
			find: () => cursor(name === 'questions' ? questions : [], name)
		})
	});
}

describe('admin page loader categories', () => {
	it('ensures categories before mapping questions and returns ordered counts', async () => {
		setupDatabase();

		const result = await load({} as Parameters<typeof load>[0]) as unknown as {
			categories: Array<{ id: string; name: string; displayPosition: number; questionCount: number }>;
			adminState: { questions: Array<Record<string, unknown>> };
		};

		expect(events.indexOf('ensure')).toBeGreaterThanOrEqual(0);
		expect(events.indexOf('ensure')).toBeLessThan(events.indexOf('questions'));
		expect(result.categories.map(({ id, name, displayPosition, questionCount }) => ({
			id,
			name,
			displayPosition,
			questionCount
		}))).toEqual([
			{ id: 'category-first', name: 'First', displayPosition: 1, questionCount: 1 },
			{ id: 'category-second', name: 'Second', displayPosition: 2, questionCount: 0 }
		]);
		expect(result.adminState.questions[0]).toMatchObject({ category: 'Legacy First', categoryId: 'category-first' });
		expect((result.adminState.questions[0].options as Array<{ label: unknown }>)[0]?.label).toBe('Legacy option');
	});
});

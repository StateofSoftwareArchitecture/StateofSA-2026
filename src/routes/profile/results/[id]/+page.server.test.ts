import { describe, expect, it, vi } from 'vitest';

const { getDatabase, listCategories } = vi.hoisted(() => ({ getDatabase: vi.fn(), listCategories: vi.fn() }));
vi.mock('../../../../lib/server/mongodb', () => ({ getDatabase }));
vi.mock('../../../../lib/server/categories', () => ({ listCategories }));

const { load } = await import('./+page.server');

describe('profile results category read model', () => {
	it('uses the current category name by ID and falls back to legacy names', async () => {
		listCategories.mockResolvedValue([{
			id: 'category-1',
			surveyId: 'main-survey',
			name: 'Architecture',
			displayPosition: 1,
			system: false,
			normalizedName: 'architecture'
		}]);
		getDatabase.mockResolvedValue({
			collection: (name: string) => {
				if (name === 'submissions') return { findOne: async () => ({
					id: 'submission-1',
					surveyId: 'main-survey',
					accountId: 'account-1',
					submittedAt: new Date('2026-01-01T00:00:00.000Z'),
					responses: {}
				}) };
				if (name === 'surveys') return { findOne: async () => ({ title: { EN: 'Survey' } }) };
				return {
					find: () => ({ sort: () => ({ toArray: async () => [
						{ id: 'q1', category: 'Legacy category', categoryId: 'category-1', type: 'shortText', prompt: { EN: 'Renamed' } },
						{ id: 'q2', category: 'Legacy only', type: 'shortText', prompt: { EN: 'Fallback' } }
					] }) })
				};
			}
		});

		const result = await load({
			params: { id: 'submission-1' },
			locals: { user: { id: 'account-1' } }
		} as unknown as Parameters<typeof load>[0]) as unknown as {
			questions: Array<{ id: string; category: string; categoryId?: string }>;
		};

		expect(result.questions).toEqual([
			expect.objectContaining({ id: 'q1', category: 'Architecture', categoryId: 'category-1' }),
			expect.objectContaining({ id: 'q2', category: 'Legacy only' })
		]);
	});
});

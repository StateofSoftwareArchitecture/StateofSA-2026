import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDatabase } from '../../lib/server/mongodb';
import { load } from './+page.server';

vi.mock('../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

const closedSurvey = {
	id: 'main-survey',
	status: 'closed',
	publishedQuestions: [{ id: 'published-q', prompt: { EN: 'Published prompt' } }]
};

beforeEach(() => {
	vi.mocked(getDatabase).mockResolvedValue({
		collection: (name: string) => ({
			findOne: async (filter: Record<string, unknown>) => {
				if (name !== 'surveys') return null;
				if (filter.status === 'closed') return closedSurvey;
				return null;
			}
		})
	} as never);
});

describe('GET /survey page load', () => {
	it('shows the closed state instead of loading the published question snapshot', async () => {
		const result = await load({
			url: new URL('http://localhost/survey'),
			locals: { user: null }
		} as never);

		expect(result).toMatchObject({
			routeMode: 'waiting',
			surveyClosed: true,
			expectedLaunchDate: '',
			questions: []
		});
	});
});

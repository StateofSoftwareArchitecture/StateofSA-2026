import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDatabase } from '../../../../../lib/server/mongodb';
import { PATCH } from './+server';

vi.mock('../../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

let survey: Record<string, unknown> | null;
const updateOne = vi.fn(async (
	filter: Record<string, unknown>,
	update: { $set?: Record<string, unknown> }
) => {
	if (!survey || survey.id !== filter.id) return { matchedCount: 0 };
	const statusFilter = filter.status as { $in?: string[] } | string | undefined;
	if (typeof statusFilter === 'string' && survey.status !== statusFilter) return { matchedCount: 0 };
	if (statusFilter && typeof statusFilter === 'object' && statusFilter.$in && !statusFilter.$in.includes(String(survey.status))) {
		return { matchedCount: 0 };
	}
	survey = { ...survey, ...update.$set };
	return { matchedCount: 1 };
});

vi.mocked(getDatabase).mockImplementation(async () => ({
	collection: () => ({
		findOne: async () => survey,
		updateOne
	})
} as never));

const adminLocals = { user: { id: 'admin', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };

function patch(closed: unknown, locals: typeof adminLocals | { user: null } = adminLocals) {
	return PATCH({
		request: new Request('http://localhost/api/admin/survey/status', {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ closed })
		}),
		locals
	} as never);
}

describe('PATCH /api/admin/survey/status', () => {
	beforeEach(() => {
		survey = {
			id: 'main-survey',
			status: 'published',
			publicationVersion: 3,
			publishedQuestions: [{ id: 'published-q', prompt: { EN: 'Published prompt' } }]
		};
		updateOne.mockClear();
	});

	it('closes participation without changing the published configuration', async () => {
		const publishedQuestions = survey?.publishedQuestions;

		const response = await patch(true);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ closed: true });
		expect(survey).toMatchObject({ status: 'closed', publicationVersion: 3, publishedQuestions });
	});

	it('reopens a closed survey without republishing its configuration', async () => {
		survey = { ...survey, status: 'closed' };
		const publishedQuestions = survey.publishedQuestions;

		const response = await patch(false);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ closed: false });
		expect(survey).toMatchObject({ status: 'published', publicationVersion: 3, publishedQuestions });
	});

	it('requires an administrator and a published survey', async () => {
		const unauthorized = await patch(true, { user: null });
		expect(unauthorized.status).toBe(403);

		survey = { id: 'main-survey', status: 'draft' };
		const unpublished = await patch(true);
		expect(unpublished.status).toBe(409);
		expect(survey.status).toBe('draft');
	});

	it('rejects a payload without a boolean closed value', async () => {
		const response = await patch('yes');

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid survey status payload' });
		expect(updateOne).not.toHaveBeenCalled();
	});
});

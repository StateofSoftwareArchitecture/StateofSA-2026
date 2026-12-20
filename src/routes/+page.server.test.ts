import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/server/mongodb', () => ({
	getDatabase: vi.fn()
}));

const { getDatabase } = await import('../lib/server/mongodb');
const { load } = await import('./+page.server');

describe('homepage server load', () => {
	beforeEach(() => {
		vi.mocked(getDatabase).mockReset();
	});

	it('returns unavailable when the survey status lookup cannot reach MongoDB', async () => {
		vi.mocked(getDatabase).mockRejectedValueOnce(new Error('MONGODB_URI is not configured'));

		await expect(load({} as Parameters<typeof load>[0])).resolves.toMatchObject({
			surveyStatus: 'unavailable',
			sponsors: [{ id: 'icepanel', href: 'https://icepanel.io/' }]
		});
	});

	it('checks availability for the same configured survey participants can access', async () => {
		const findOne = vi.fn().mockResolvedValue(null);
		vi.mocked(getDatabase).mockResolvedValue({
			collection: () => ({ findOne })
		} as never);

		await expect(load({} as Parameters<typeof load>[0])).resolves.toMatchObject({
			surveyStatus: 'closed',
			sponsors: [{ id: 'icepanel', href: 'https://icepanel.io/' }]
		});

		expect(findOne).toHaveBeenNthCalledWith(1, {
			id: 'main-survey',
			status: { $in: ['published', 'active'] }
		}, { sort: { updatedAt: -1 } });
		expect(findOne).toHaveBeenNthCalledWith(2, {
			id: 'main-survey',
			status: { $in: ['draft', 'forthcoming'] }
		}, { sort: { updatedAt: -1 } });
	});
});

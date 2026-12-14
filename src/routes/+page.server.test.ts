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

		await expect(load({} as Parameters<typeof load>[0])).resolves.toEqual({
			surveyStatus: 'unavailable'
		});
	});
});

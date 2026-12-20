import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchSurveyLaunchNotifications } from '../../../../lib/email/launch-notifications';
import { getDatabase } from '../../../../lib/server/mongodb';
import { PUT } from './+server';

vi.mock('../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../../../lib/email/launch-notifications', () => ({ dispatchSurveyLaunchNotifications: vi.fn() }));
vi.mock('../../../../lib/server/categories', async (importOriginal) => {
	const original = await importOriginal() as Record<string, unknown>;
	return { ...original, listCategories: vi.fn().mockResolvedValue([]) };
});

let survey = { id: 'main-survey', status: 'draft', publicationVersion: 0 };

vi.mocked(getDatabase).mockImplementation(async () => ({
	collection: (name: string) => ({
		findOne: async () => name === 'surveys' ? survey : null,
		updateOne: async (_filter: Record<string, unknown>, update: { $set?: Record<string, unknown> }) => {
			if (name === 'surveys' && update.$set) survey = { ...survey, ...update.$set } as typeof survey;
			return { matchedCount: 1, modifiedCount: 1 };
		}
	})
} as never));

const baseState = (surveyPublished: boolean, expectedLaunchDate = '') => ({
	questions: [],
	users: [],
	answers: [],
	locked: false,
	surveyPublished,
	expectedLaunchDate
});

async function save(surveyPublished: boolean, expectedLaunchDate = '') {
	return PUT({
		request: new Request('http://localhost/api/admin/state', { method: 'PUT', body: JSON.stringify(baseState(surveyPublished, expectedLaunchDate)) }),
		locals: { user: { id: 'admin', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } }
	} as never);
}

describe('admin publication email trigger', () => {
	beforeEach(() => {
		survey = { id: 'main-survey', status: 'draft', publicationVersion: 0 };
		vi.clearAllMocks();
		vi.mocked(dispatchSurveyLaunchNotifications).mockResolvedValue({ sent: 0, failed: 0, skipped: true });
	});

	it('dispatches once when publication changes from false to true', async () => {
		await save(true);

		expect(dispatchSurveyLaunchNotifications).toHaveBeenCalledTimes(1);
		expect(dispatchSurveyLaunchNotifications).toHaveBeenCalledWith(
		expect.anything(),
		'main-survey',
		1,
		'State of Software Architecture Survey'
	);
	});

	it('does not dispatch when a published survey is saved again', async () => {
		await save(true);
		await save(true);

		expect(dispatchSurveyLaunchNotifications).toHaveBeenCalledTimes(1);
	});

	it('does not send launch email while the expected launch date is in the future', async () => {
		await save(true, '2099-01-15');

		expect(dispatchSurveyLaunchNotifications).not.toHaveBeenCalled();
	});

	it('reports launch email delivery failure instead of claiming the save succeeded', async () => {
		vi.mocked(dispatchSurveyLaunchNotifications).mockRejectedValueOnce(new Error('provider unavailable'));

		const response = await save(true);

		expect(response.status).toBe(502);
		expect(await response.json()).toMatchObject({ saved: false });
	});
});

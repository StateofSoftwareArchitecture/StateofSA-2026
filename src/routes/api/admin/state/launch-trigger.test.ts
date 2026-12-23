import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LaunchNotificationResult } from '../../../../lib/email/types';
import type { SurveyLaunchNotificationPort } from '../../../../lib/email/ports/survey-launch-notification-port';
import { getDatabase } from '../../../../lib/server/mongodb';
import { createPutHandler } from './handler';

vi.mock('../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../../../lib/server/categories', async (importOriginal) => {
	const original = await importOriginal() as Record<string, unknown>;
	return { ...original, listCategories: vi.fn().mockResolvedValue([]) };
});

let survey: Record<string, unknown> = { id: 'main-survey', status: 'draft', publicationVersion: 0 };

class FakeSurveyLaunchNotificationPort implements SurveyLaunchNotificationPort {
	readonly calls: Array<{ surveyId: string; publicationVersion: number; surveyTitle: string }> = [];
	result: LaunchNotificationResult = { sent: 0, failed: 0, skipped: true };

	async dispatch(surveyId: string, publicationVersion: number, surveyTitle: string): Promise<LaunchNotificationResult> {
		this.calls.push({ surveyId, publicationVersion, surveyTitle });
		return this.result;
	}
}

let launchNotifications: FakeSurveyLaunchNotificationPort;
let PUT: ReturnType<typeof createPutHandler>;

vi.mocked(getDatabase).mockImplementation(async () => ({
	collection: (name: string) => ({
		findOne: async () => name === 'surveys' ? survey : null,
		updateOne: async (filter: Record<string, unknown>, update: { $set?: Record<string, unknown> }) => {
			if (name === 'surveys' && filter.status !== undefined && survey.status !== filter.status) return { matchedCount: 0 };
			if (name === 'surveys' && update.$set) survey = { ...survey, ...update.$set };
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
		launchNotifications = new FakeSurveyLaunchNotificationPort();
		PUT = createPutHandler(() => launchNotifications);
	});

	it('dispatches once when publication changes from false to true', async () => {
		await save(true);

		expect(launchNotifications.calls).toEqual([{
			surveyId: 'main-survey',
			publicationVersion: 1,
			surveyTitle: 'State of Software Architecture Survey'
		}]);
	});

	it('does not dispatch when a published survey is saved again', async () => {
		await save(true);
		await save(true);

		expect(launchNotifications.calls).toHaveLength(1);
	});

	it('does not send launch email while the expected launch date is in the future', async () => {
		await save(true, '2099-01-15');

		expect(launchNotifications.calls).toHaveLength(0);
	});

	it('keeps a closed survey closed and preserves its published snapshot during ordinary saves', async () => {
		const publishedQuestions = [{ id: 'published-q', prompt: { EN: 'Published prompt' }, status: 'published' }];
		survey = { id: 'main-survey', status: 'closed', publicationVersion: 2, publishedQuestions };

		await save(false);

		expect(survey).toMatchObject({
			status: 'closed',
			publicationVersion: 2,
			publishedQuestions
		});
		expect(launchNotifications.calls).toHaveLength(0);
	});

	it('reports launch email delivery failure instead of claiming the save succeeded', async () => {
		launchNotifications.result = { sent: 0, failed: 1, skipped: false };

		const response = await save(true);

		expect(response.status).toBe(502);
		expect(await response.json()).toMatchObject({ saved: false });
	});
});

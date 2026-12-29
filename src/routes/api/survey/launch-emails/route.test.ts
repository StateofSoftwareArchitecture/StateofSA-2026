import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LaunchNotificationResult } from '../../../../lib/email/types';
import type { SurveyLaunchNotificationPort } from '../../../../lib/email/ports/survey-launch-notification-port';
import { getDatabase } from '../../../../lib/server/mongodb';
import { createPostHandler } from './handler';

vi.mock('../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };
const participantLocals = { user: { id: 'user-1', email: 'user@example.com', name: 'User', roles: ['participant'] } };

class FakeSurveyLaunchNotificationPort implements SurveyLaunchNotificationPort {
	readonly calls: Array<{ surveyId: string; publicationVersion: number; surveyTitle: string }> = [];
	result: LaunchNotificationResult = { sent: 1, failed: 0, skipped: false };

	async dispatch(surveyId: string, publicationVersion: number, surveyTitle: string): Promise<LaunchNotificationResult> {
		this.calls.push({ surveyId, publicationVersion, surveyTitle });
		return this.result;
	}
}

function request(body: unknown = {}) {
	return new Request('http://localhost/api/survey/launch-emails', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
}

let launchNotifications: FakeSurveyLaunchNotificationPort;
let POST: ReturnType<typeof createPostHandler>;

describe('POST /api/survey/launch-emails', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		launchNotifications = new FakeSurveyLaunchNotificationPort();
		POST = createPostHandler(() => launchNotifications);
		vi.mocked(getDatabase).mockResolvedValue({
			collection: () => ({ findOne: vi.fn().mockResolvedValue({ id: 'main-survey', status: 'published', publicationVersion: 2, title: { EN: 'Survey' } }) })
		} as never);
	});

	it('requires administrator authorization for an explicit retry', async () => {
		const response = await POST({ request: request(), locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(launchNotifications.calls).toHaveLength(0);
	});

	it('retries the current published event version without creating a new event', async () => {
		const response = await POST({ request: request(), locals: adminLocals } as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ sent: 1, failed: 0, skipped: false });
		expect(launchNotifications.calls).toEqual([{
			surveyId: 'main-survey',
			publicationVersion: 2,
			surveyTitle: 'Survey'
		}]);
	});

	it('does not retry launch email before the expected launch date', async () => {
		vi.mocked(getDatabase).mockResolvedValue({
			collection: () => ({
				findOne: vi.fn().mockResolvedValue({
					id: 'main-survey',
					status: 'published',
					publicationVersion: 2,
					expectedLaunchDate: '2099-01-15',
					title: { EN: 'Survey' }
				})
			})
		} as never);

		const response = await POST({ request: request(), locals: adminLocals } as never);

		expect(response.status).toBe(409);
		expect(launchNotifications.calls).toHaveLength(0);
	});
});

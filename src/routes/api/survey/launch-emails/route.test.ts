import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatchSurveyLaunchNotifications } from '../../../../lib/email/launch-notifications';
import { getDatabase } from '../../../../lib/server/mongodb';
import { POST } from './+server';

vi.mock('../../../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));
vi.mock('../../../../lib/email/launch-notifications', () => ({ dispatchSurveyLaunchNotifications: vi.fn() }));

const adminLocals = { user: { id: 'admin-1', email: 'admin@example.com', name: 'Admin', roles: ['admin'] } };
const participantLocals = { user: { id: 'user-1', email: 'user@example.com', name: 'User', roles: ['participant'] } };

function request(body: unknown = {}) {
	return new Request('http://localhost/api/survey/launch-emails', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
}

describe('POST /api/survey/launch-emails', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.mocked(getDatabase).mockResolvedValue({
			collection: () => ({ findOne: vi.fn().mockResolvedValue({ id: 'main-survey', status: 'published', publicationVersion: 2, title: { EN: 'Survey' } }) })
		} as never);
		vi.mocked(dispatchSurveyLaunchNotifications).mockResolvedValue({ sent: 1, failed: 0, skipped: false });
	});

	it('requires administrator authorization for an explicit retry', async () => {
		const response = await POST({ request: request(), locals: participantLocals } as never);

		expect(response.status).toBe(403);
		expect(dispatchSurveyLaunchNotifications).not.toHaveBeenCalled();
	});

	it('retries the current published event version without creating a new event', async () => {
		const response = await POST({ request: request(), locals: adminLocals } as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ sent: 1, failed: 0, skipped: false });
		expect(dispatchSurveyLaunchNotifications).toHaveBeenCalledWith(
		await getDatabase(),
		'main-survey',
		2,
		'Survey'
		);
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
		expect(dispatchSurveyLaunchNotifications).not.toHaveBeenCalled();
	});
});

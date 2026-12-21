import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDatabase } from '../../lib/server/mongodb';
import { POST } from './+server';

vi.mock('../../lib/server/mongodb', () => ({ getDatabase: vi.fn() }));

const participantLocals = { user: { id: 'user-1', email: 'user@example.com', name: 'User', roles: ['participant'] } };
const publishedQuestion = {
	id: 'q1',
	type: 'multi',
	prompt: 'Which options describe your role?',
	options: JSON.stringify([
		{ id: 'first', label: { EN: 'First' } },
		{ id: 'second', label: { EN: 'Second' } },
		{ id: 'none', label: { EN: 'None of these' }, exclusive: true }
	]),
	max: '2',
	status: 'published'
};

function request(
	responses: unknown = { q1: { status: 'answered', value: ['first'] } },
	participantRandomId = 'participant-1'
) {
	return new Request('http://localhost/survey', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ participantRandomId, responses })
	});
}

function setupDatabase(
	survey: Record<string, unknown> | null = { id: 'survey-1', status: 'published', publishedQuestions: [publishedQuestion] },
	fallbackQuestions: Array<Record<string, unknown>> = [publishedQuestion],
	existingSubmission: Record<string, unknown> | null = null
) {
	const surveyCollection = {
		findOne: vi.fn(async (filter: Record<string, unknown>) => {
			if (!survey) return null;
			const statusFilter = filter.status as { $in?: string[] } | undefined;
			return statusFilter?.$in && !statusFilter.$in.includes(String(survey.status)) ? null : survey;
		})
	};
	const questionsCollection = {
		find: vi.fn(),
		sort: vi.fn(),
		toArray: vi.fn().mockResolvedValue(fallbackQuestions)
	};
	questionsCollection.find.mockReturnValue(questionsCollection);
	questionsCollection.sort.mockReturnValue(questionsCollection);
	const submissionsCollection = {
		findOne: vi.fn().mockResolvedValue(existingSubmission),
		insertOne: vi.fn().mockResolvedValue(undefined)
	};
	const database = {
		collection: vi.fn((name: string) => name === 'surveys' ? surveyCollection : name === 'questions' ? questionsCollection : submissionsCollection)
	};
	vi.mocked(getDatabase).mockResolvedValue(database as never);
	return { database, surveyCollection, questionsCollection, submissionsCollection };
}

describe('POST /survey', () => {
	beforeEach(() => vi.clearAllMocks());

	it('returns a stable 400 body for an over-limit multi answer without inserting', async () => {
		const { submissionsCollection } = setupDatabase();

		const response = await POST({ request: request({ q1: { status: 'answered', value: ['first', 'second', 'none'] } }), locals: participantLocals } as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid submission' });
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});

	it('returns the same stable 400 body for a non-array multi answer', async () => {
		const { submissionsCollection } = setupDatabase();

		const response = await POST({ request: request({ q1: { status: 'answered', value: 'first' } }), locals: participantLocals } as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid submission' });
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});

	it('loads legacy published questions before validating responses', async () => {
		const { questionsCollection, submissionsCollection } = setupDatabase({ id: 'main-survey', status: 'published' });

		const response = await POST({
			request: request({ q1: { status: 'answered', value: ['first', 'second', 'none'] } }),
			locals: participantLocals
		} as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid submission' });
		expect(questionsCollection.find).toHaveBeenCalledWith({ surveyId: 'main-survey', status: 'published' });
		expect(questionsCollection.sort).toHaveBeenCalledWith({ page: 1, displayPosition: 1 });
		expect(questionsCollection.toArray).toHaveBeenCalledOnce();
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});

	it('rejects answer statuses other than answered or skipped', async () => {
		const { submissionsCollection } = setupDatabase();

		const response = await POST({
			request: request({ q1: { status: 'pending', value: ['first'] } }),
			locals: participantLocals
		} as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid submission' });
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});

	it.each([
		['fractional', 2.5],
		['zero', 0],
		['negative', -1],
		['NaN', Number.NaN]
	])('returns a stable 400 for a %s published max', async (_label, max) => {
		const { submissionsCollection } = setupDatabase({
			id: 'survey-1',
			status: 'published',
			publishedQuestions: [{ ...publishedQuestion, max }]
		});

		const response = await POST({
			request: request({ q1: { status: 'answered', value: ['first', 'second'] } }),
			locals: participantLocals
		} as never);

		expect(response.status).toBe(400);
		expect(await response.json()).toEqual({ error: 'Invalid submission' });
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});

	it('accepts a valid multi answer at the configured limit', async () => {
		const { submissionsCollection } = setupDatabase();

		const response = await POST({
			request: request({ q1: { status: 'answered', value: ['first', 'second'] } }),
			locals: participantLocals
		} as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ submitted: true });
		expect(submissionsCollection.insertOne).toHaveBeenCalledOnce();
		expect(submissionsCollection.insertOne).toHaveBeenCalledWith(expect.objectContaining({
			responses: {
				q1: {
					status: 'answered',
					value: ['first', 'second'],
					promptText: 'Which options describe your role?',
					valueText: ['First', 'Second']
				}
			}
		}));
	});

	it('treats a retry from the same participant attempt as already submitted', async () => {
		const { submissionsCollection } = setupDatabase(undefined, undefined, {
			id: 'submission-1',
			participantRandomId: 'participant-1'
		});

		const response = await POST({ request: request(), locals: participantLocals } as never);

		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({
			submitted: true,
			alreadySubmitted: true,
			submissionId: 'submission-1'
		});
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});

	it('returns the saved response ID when this account submitted in another attempt', async () => {
		const { submissionsCollection } = setupDatabase(undefined, undefined, {
			id: 'submission-1',
			participantRandomId: 'previous-attempt'
		});

		const response = await POST({
			request: request(undefined, 'participant-2'),
			locals: participantLocals
		} as never);

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({
			error: 'Submission already recorded',
			submissionId: 'submission-1'
		});
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});

	it('preserves authentication and unpublished-survey conflicts', async () => {
		const unauthenticated = await POST({ request: request(), locals: { user: null } } as never);
		expect(unauthenticated.status).toBe(401);
		expect(await unauthenticated.json()).toEqual({ error: 'Authentication required' });

		setupDatabase(null);
		const unpublished = await POST({ request: request(), locals: participantLocals } as never);
		expect(unpublished.status).toBe(409);
		expect(await unpublished.json()).toEqual({ error: 'Survey is not published' });
	});

	it('rejects submissions when participation has been closed', async () => {
		const { surveyCollection, submissionsCollection } = setupDatabase({ id: 'survey-1', status: 'closed', publishedQuestions: [publishedQuestion] });

		const response = await POST({ request: request(), locals: participantLocals } as never);

		expect(response.status).toBe(409);
		expect(await response.json()).toEqual({ error: 'Survey is not published' });
		expect(surveyCollection.findOne).toHaveBeenCalledWith({ id: 'main-survey', status: { $in: ['published', 'active'] } }, { sort: { updatedAt: -1 } });
		expect(submissionsCollection.insertOne).not.toHaveBeenCalled();
	});
});

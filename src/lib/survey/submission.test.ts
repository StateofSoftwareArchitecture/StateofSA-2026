import { describe, expect, it } from 'vitest';
import { submitParticipantResponse } from './submission';

function response(status: number, body: unknown) {
	return {
		ok: status >= 200 && status < 300,
		status,
		json: async () => body
	};
}

describe('submitParticipantResponse', () => {
	it('reports failure when the survey service rejects the response', async () => {
		const submitted = await submitParticipantResponse(async () => response(400, { error: 'Invalid submission' }), {
			participantRandomId: 'participant-1',
			responses: {}
		});

		expect(submitted).toEqual({ status: 'failed' });
	});

	it('reports failure when the survey request cannot be completed', async () => {
		const submitted = await submitParticipantResponse(async () => {
			throw new Error('network unavailable');
		}, {
			participantRandomId: 'participant-1',
			responses: {}
		});

		expect(submitted).toEqual({ status: 'failed' });
	});

	it('returns true when the survey service accepts the response', async () => {
		const submitted = await submitParticipantResponse(async () => response(200, { submitted: true }), {
			participantRandomId: 'participant-1',
			responses: {}
		});

		expect(submitted).toEqual({ status: 'submitted' });
	});

	it('returns the saved response when the server reports an existing submission', async () => {
		const submitted = await submitParticipantResponse(async () => response(409, {
			error: 'Submission already recorded',
			submissionId: 'submission-1'
		}), {
			participantRandomId: 'participant-2',
			responses: {}
		});

		expect(submitted).toEqual({ status: 'already-submitted', submissionId: 'submission-1' });
	});

	it('recognizes an idempotent retry of a submitted attempt', async () => {
		const submitted = await submitParticipantResponse(async () => response(200, {
			submitted: true,
			alreadySubmitted: true,
			submissionId: 'submission-1'
		}), {
			participantRandomId: 'participant-1',
			responses: {}
		});

		expect(submitted).toEqual({ status: 'already-submitted', submissionId: 'submission-1' });
	});
});

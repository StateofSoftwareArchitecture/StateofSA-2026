import { describe, expect, it } from 'vitest';
import { submitParticipantResponse } from './submission';

describe('submitParticipantResponse', () => {
	it('returns false when the survey service rejects the response', async () => {
		const submitted = await submitParticipantResponse(async () => ({ ok: false }), {
			participantRandomId: 'participant-1',
			responses: {}
		});

		expect(submitted).toBe(false);
	});

	it('returns false when the survey request cannot be completed', async () => {
		const submitted = await submitParticipantResponse(async () => {
			throw new Error('network unavailable');
		}, {
			participantRandomId: 'participant-1',
			responses: {}
		});

		expect(submitted).toBe(false);
	});

	it('returns true when the survey service accepts the response', async () => {
		const submitted = await submitParticipantResponse(async () => ({ ok: true }), {
			participantRandomId: 'participant-1',
			responses: {}
		});

		expect(submitted).toBe(true);
	});
});

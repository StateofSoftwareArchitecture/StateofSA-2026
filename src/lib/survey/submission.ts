import type { AnswerMap } from './model';

const participantSubmissionPath = '/survey';
const postMethod = 'POST' as const;
const jsonContentType = 'application/json';

export type ParticipantSubmission = {
	participantRandomId: string;
	responses: AnswerMap;
};

type SubmissionResponse = { ok: boolean; status: number; json: () => Promise<unknown> };
type SubmissionFetcher = (input: string, init: { method: 'POST'; headers: Record<string, string>; body: string }) => Promise<SubmissionResponse>;
export type SubmissionResult =
	| { status: 'submitted' }
	| { status: 'already-submitted'; submissionId?: string }
	| { status: 'failed' };

export async function submitParticipantResponse(fetcher: SubmissionFetcher, payload: ParticipantSubmission): Promise<SubmissionResult> {
	try {
		const response = await fetcher(participantSubmissionPath, {
			method: postMethod,
			headers: { 'content-type': jsonContentType },
			body: JSON.stringify(payload)
		});
		const body = await response.json() as { alreadySubmitted?: unknown; error?: unknown; submissionId?: unknown };
		const submissionId = typeof body.submissionId === 'string' ? body.submissionId : undefined;
		if (body.alreadySubmitted === true || (response.status === 409 && body.error === 'Submission already recorded')) {
			return { status: 'already-submitted', submissionId };
		}
		return response.ok ? { status: 'submitted' } : { status: 'failed' };
	} catch {
		return { status: 'failed' };
	}
}

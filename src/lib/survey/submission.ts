import type { AnswerMap } from './model';

const participantSubmissionPath = '/survey';
const postMethod = 'POST' as const;
const jsonContentType = 'application/json';

export type ParticipantSubmission = {
	participantRandomId: string;
	responses: AnswerMap;
};

type SubmissionResponse = { ok: boolean };
type SubmissionFetcher = (input: string, init: { method: 'POST'; headers: Record<string, string>; body: string }) => Promise<SubmissionResponse>;

export async function submitParticipantResponse(fetcher: SubmissionFetcher, payload: ParticipantSubmission): Promise<boolean> {
	try {
		const response = await fetcher(participantSubmissionPath, {
			method: postMethod,
			headers: { 'content-type': jsonContentType },
			body: JSON.stringify(payload)
		});
		return response.ok;
	} catch {
		return false;
	}
}

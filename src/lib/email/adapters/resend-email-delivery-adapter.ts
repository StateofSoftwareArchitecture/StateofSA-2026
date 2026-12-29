import type { EmailDeliveryPort } from '../ports/email-delivery-port';
import type { EmailMessage } from '../types';

export class EmailDeliveryAdapterError extends Error {
	readonly ambiguous: boolean;
	readonly retryable: boolean;

	constructor(message: string, options: { ambiguous: boolean; retryable: boolean }) {
		super(message);
		this.name = 'EmailDeliveryAdapterError';
		this.ambiguous = options.ambiguous;
		this.retryable = options.retryable;
	}
}

async function requestEmail(endpoint: string, apiKey: string, from: string, message: EmailMessage, signal: AbortSignal): Promise<Response> {
	try {
		return await fetch(endpoint, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${apiKey}`,
				'Content-Type': 'application/json',
				...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {})
			},
			signal,
			body: JSON.stringify({
				from,
				to: [message.to],
				subject: message.subject,
				html: message.html,
				text: message.text,
				headers: message.headers
			})
		});
	} catch {
		if (signal.aborted) {
			throw new EmailDeliveryAdapterError('Email provider request timed out', { ambiguous: true, retryable: false });
		}
		throw new EmailDeliveryAdapterError('Email provider request failed', { ambiguous: true, retryable: false });
	}
}

async function messageIdFromResponse(response: Response): Promise<string> {
	if (!response.ok) {
		const ambiguous = response.status >= 500 || response.status === 408;
		const retryable = response.status === 429;
		throw new EmailDeliveryAdapterError(
			`Email provider failed with status ${response.status}`,
			{ ambiguous, retryable }
		);
	}
	let body: { id?: unknown };
	try {
		body = await response.json() as { id?: unknown };
	} catch {
		throw new EmailDeliveryAdapterError('Email provider returned an invalid response', { ambiguous: true, retryable: false });
	}
	if (typeof body.id !== 'string' || !body.id) {
		throw new EmailDeliveryAdapterError('Email provider returned no message id', { ambiguous: true, retryable: false });
	}
	return body.id;
}
export class ResendEmailDeliveryAdapter implements EmailDeliveryPort {
	private readonly timeoutMs: number;

	constructor(
		private readonly apiKey: string,
		private readonly from: string,
		private readonly endpoint = 'https://api.resend.com/emails',
		timeoutMs = 10_000
	) {
		this.timeoutMs = Math.max(1, timeoutMs);
	}

	async send(message: EmailMessage): Promise<{ messageId: string }> {
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
		try {
			const response = await requestEmail(this.endpoint, this.apiKey, this.from, message, controller.signal);
			return { messageId: await messageIdFromResponse(response) };
		} finally {
			clearTimeout(timeout);
		}
	}
}

export function createConfiguredEmailDeliveryAdapter(env: NodeJS.ProcessEnv = process.env): EmailDeliveryPort | null {
	const provider = env.EMAIL_PROVIDER?.trim().toLowerCase();
	if (!provider) return null;
	if (provider !== 'resend') throw new Error(`Unsupported email provider: ${provider}`);

	const apiKey = env.RESEND_API_KEY?.trim();
	const from = env.EMAIL_FROM?.trim();
	if (!apiKey || !from) throw new Error('RESEND_API_KEY and EMAIL_FROM must be configured for Resend delivery');
	return new ResendEmailDeliveryAdapter(apiKey, from);
}

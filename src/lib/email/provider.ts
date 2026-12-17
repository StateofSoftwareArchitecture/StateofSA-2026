import type { EmailMessage, EmailProvider } from './types';

export class EmailProviderError extends Error {
	readonly ambiguous: boolean;
	readonly retryable: boolean;

	constructor(message: string, options: { ambiguous: boolean; retryable: boolean }) {
		super(message);
		this.name = 'EmailProviderError';
		this.ambiguous = options.ambiguous;
		this.retryable = options.retryable;
	}
}

export class ResendEmailProvider implements EmailProvider {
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
			let response: Response;
			try {
				const headers = {
					Authorization: `Bearer ${this.apiKey}`,
					'Content-Type': 'application/json',
					...(message.idempotencyKey ? { 'Idempotency-Key': message.idempotencyKey } : {})
				};
				response = await fetch(this.endpoint, {
					method: 'POST',
					headers,
					signal: controller.signal,
					body: JSON.stringify({
						from: this.from,
						to: [message.to],
						subject: message.subject,
						html: message.html,
						text: message.text,
						headers: message.headers
					})
				});
			} catch (cause) {
				if (controller.signal.aborted) {
					throw new EmailProviderError('Email provider request timed out', { ambiguous: true, retryable: false });
				}
				throw new EmailProviderError('Email provider request failed', { ambiguous: true, retryable: false });
			}

			if (!response.ok) {
				const ambiguous = response.status >= 500 || response.status === 408;
				const retryable = response.status === 429;
				throw new EmailProviderError(
					`Email provider failed with status ${response.status}`,
					{ ambiguous, retryable }
				);
			}
			let body: { id?: unknown };
			try {
				body = await response.json() as { id?: unknown };
			} catch {
				throw new EmailProviderError('Email provider returned an invalid response', { ambiguous: true, retryable: false });
			}
			if (typeof body.id !== 'string' || !body.id) {
				throw new EmailProviderError('Email provider returned no message id', { ambiguous: true, retryable: false });
			}
			return { messageId: body.id };
		} finally {
			clearTimeout(timeout);
		}
	}
}

export function createConfiguredEmailProvider(env: NodeJS.ProcessEnv = process.env): EmailProvider | null {
	const provider = env.EMAIL_PROVIDER?.trim().toLowerCase();
	if (!provider) return null;
	if (provider !== 'resend') throw new Error(`Unsupported email provider: ${provider}`);

	const apiKey = env.RESEND_API_KEY?.trim();
	const from = env.EMAIL_FROM?.trim();
	if (!apiKey || !from) throw new Error('RESEND_API_KEY and EMAIL_FROM must be configured for Resend delivery');
	return new ResendEmailProvider(apiKey, from);
}

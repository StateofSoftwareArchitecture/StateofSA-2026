import type { EmailMessage, EmailRecipient, EmailSendResult, NotificationDelivery } from './types';
import type { EmailDeliveryPort } from './ports/email-delivery-port';
import type { NotificationDeliveryStorePort } from './ports/notification-delivery-store-port';

export type NotificationServiceOptions = {
	maxAttempts?: number;
	appBaseUrl?: string;
	isRecipientOptedIn?: (recipientId: string) => Promise<boolean>;
};

function escapeHtml(value: string): string {
	const replacements: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
	let escaped = '';
	for (const character of value) escaped += replacements[character] ?? character;
	return escaped;
}

function hasBooleanProperty(value: unknown, property: string): boolean {
	return typeof value === 'object' && value !== null && (value as Record<string, unknown>)[property] === true;
}

export class NotificationService {
	private readonly maxAttempts: number;
	private readonly appBaseUrl: string;
	private readonly isRecipientOptedIn?: (recipientId: string) => Promise<boolean>;

	constructor(
		private readonly emailDeliveryPort: EmailDeliveryPort,
		private readonly deliveryStore: NotificationDeliveryStorePort,
		options: NotificationServiceOptions = {}
	) {
		this.maxAttempts = Math.max(1, options.maxAttempts ?? 2);
		this.appBaseUrl = (options.appBaseUrl ?? process.env.PUBLIC_APP_URL ?? process.env.base_url ?? '').replace(/\/$/, '');
		this.isRecipientOptedIn = options.isRecipientOptedIn;
	}

	async sendSurveyLaunchNotifications(
		recipients: readonly EmailRecipient[],
		eventKey: string,
		surveyTitle: string
	): Promise<EmailSendResult[]> {
		const results: EmailSendResult[] = [];
		for (const recipient of recipients) {
			const claim = await this.deliveryStore.claim(eventKey, recipient.id);
			if (claim.status !== 'claimed') {
				results.push({ recipientId: recipient.id, status: 'skipped' });
				continue;
			}

			let lastError = 'Email provider failed';
			let delivered: EmailSendResult | undefined;
			let consentRevoked = false;
			const message = this.buildMessage(recipient, surveyTitle, eventKey);

			for (let attempt = 0; attempt < this.maxAttempts; attempt += 1) {
				if (this.isRecipientOptedIn) {
					try {
						if (!(await this.isRecipientOptedIn(recipient.id))) {
							consentRevoked = true;
							break;
						}
					} catch {
						lastError = 'Could not verify notification opt-in';
						break;
					}
				}

				try {
					const sent = await this.emailDeliveryPort.send(message);
					const sentAt = new Date();
					delivered = { recipientId: recipient.id, status: 'sent', messageId: sent.messageId, sentAt };
					break;
				} catch (cause) {
					lastError = cause instanceof Error ? cause.message : 'Email provider failed';
					const retryable = typeof cause === 'object' && cause !== null && 'retryable' in cause
						? (cause as { retryable?: unknown }).retryable
						: undefined;
					if (hasBooleanProperty(cause, 'ambiguous') || retryable === false) break;
				}
			}

			if (delivered) {
				const committed = await this.deliveryStore.save(
					{ eventKey, recipientId: recipient.id, status: 'sent', messageId: delivered.messageId, sentAt: delivered.sentAt },
					claim.claimToken
				);
				results.push(committed ? delivered : { recipientId: recipient.id, status: 'skipped' });
				continue;
			}

			if (consentRevoked) {
				await this.deliveryStore.save(
					{ eventKey, recipientId: recipient.id, status: 'failed', error: 'Notification opt-in was revoked before delivery' },
					claim.claimToken
				);
				results.push({ recipientId: recipient.id, status: 'skipped' });
				continue;
			}

			const committed = await this.deliveryStore.save(
				{ eventKey, recipientId: recipient.id, status: 'failed', error: lastError },
				claim.claimToken
			);
			results.push(committed
				? { recipientId: recipient.id, status: 'failed', error: lastError }
				: { recipientId: recipient.id, status: 'skipped' });
		}
		return results;
	}

	private buildMessage(recipient: EmailRecipient, surveyTitle: string, eventKey: string): EmailMessage {
		const safeName = escapeHtml(recipient.name ?? recipient.email.split('@')[0] ?? 'participant');
		const safeTitle = escapeHtml(surveyTitle);
		const unsubscribeUrl = recipient.unsubscribeToken
			? `${this.appBaseUrl}/unsubscribe?token=${encodeURIComponent(recipient.unsubscribeToken)}`
			: undefined;
		const unsubscribeMarkup = unsubscribeUrl
			? `<p><a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe from future survey notifications</a></p>`
			: '';
		return {
			to: recipient.email,
			subject: `The "${surveyTitle}" survey is now live`,
			html: `<p>Hello ${safeName},</p><p>The <strong>${safeTitle}</strong> survey is now live.</p><p><a href="${this.appBaseUrl}/survey">Start the survey</a></p>${unsubscribeMarkup}`,
			text: `The "${surveyTitle}" survey is now live. Visit ${this.appBaseUrl}/survey${unsubscribeUrl ? ` or unsubscribe at ${unsubscribeUrl}` : ''}.`,
			headers: unsubscribeUrl ? { 'List-Unsubscribe': `<${unsubscribeUrl}>` } : undefined,
			idempotencyKey: `${eventKey}:${recipient.id}`
		};
	}
}

export function deliveryFromDocument(document: Record<string, unknown>): NotificationDelivery | null {
	if (typeof document.eventKey !== 'string' || typeof document.recipientId !== 'string') return null;
	if (document.status !== 'sending' && document.status !== 'sent' && document.status !== 'failed') return null;
	return {
		eventKey: document.eventKey,
		recipientId: document.recipientId,
		status: document.status,
		messageId: typeof document.messageId === 'string' ? document.messageId : undefined,
		sentAt: document.sentAt instanceof Date ? document.sentAt : undefined,
		error: typeof document.error === 'string' ? document.error : undefined,
		claimToken: typeof document.claimToken === 'string' ? document.claimToken : undefined,
		claimedAt: document.claimedAt instanceof Date ? document.claimedAt : undefined
	};
}

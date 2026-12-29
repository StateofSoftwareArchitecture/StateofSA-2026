import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Db } from 'mongodb';
import type { EmailDeliveryPort } from '../email/ports/email-delivery-port';
import type { EmailMessage } from '../email/types';
import { defaultSurveyId } from './admin-documents';

export const surveyPreviewInviteExpiryPresets = {
	'1h': 60 * 60 * 1000,
	'4h': 4 * 60 * 60 * 1000,
	'1d': 24 * 60 * 60 * 1000,
	'3d': 3 * 24 * 60 * 60 * 1000,
	'7d': 7 * 24 * 60 * 60 * 1000
} as const;

export type SurveyPreviewInviteExpiry = keyof typeof surveyPreviewInviteExpiryPresets;
export type SurveyPreviewInviteDeliveryStatus = 'sent' | 'failed' | 'unavailable';
export type SurveyPreviewInviteResult = {
	email: string;
	url: string;
	expiresAt: string;
	delivery: SurveyPreviewInviteDeliveryStatus;
	error?: string;
};

type SurveyPreviewInviteDocument = {
	id: string;
	surveyId: string;
	recipientEmail: string;
	tokenHash: string;
	createdAt: Date;
	expiresAt: Date;
	mode: 'preview';
};

function escapeHtml(value: string): string {
	const replacements: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
	let escaped = '';
	for (const character of value) escaped += replacements[character] ?? character;
	return escaped;
}

function safeDeliveryError(): string {
	return 'Email delivery failed';
}

export function normalizeSurveyPreviewInviteEmails(value: unknown): string[] {
	if (!Array.isArray(value) || value.length === 0 || value.some((entry) => typeof entry !== 'string')) {
		throw new Error('Invite email addresses must be a non-empty array of strings');
	}
	const normalized: string[] = [];
	const seen = new Set<string>();
	for (const entry of value) {
		const email = entry.trim().toLowerCase();
		if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invite email address is malformed');
		if (!seen.has(email)) {
			seen.add(email);
			normalized.push(email);
		}
	}
	return normalized;
}

export function createSurveyPreviewInviteToken(): string {
	return randomBytes(32).toString('base64url');
}

export function hashSurveyPreviewInviteToken(token: string): string {
	return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function expiryForSurveyPreviewInvite(preset: unknown, now: Date): Date {
	if (
		typeof preset !== 'string' ||
		!Object.prototype.hasOwnProperty.call(surveyPreviewInviteExpiryPresets, preset)
	) {
		throw new Error('Invite expiry preset is invalid');
	}
	return new Date(now.getTime() + surveyPreviewInviteExpiryPresets[preset as SurveyPreviewInviteExpiry]);
}

export class SurveyPreviewInviteService {
	private readonly appBaseUrl: string;

	constructor(
		private readonly database: Db,
		private readonly emailDelivery: EmailDeliveryPort | null,
		appBaseUrl?: string
	) {
		this.appBaseUrl = (appBaseUrl ?? process.env.PUBLIC_APP_URL ?? process.env.base_url ?? '').replace(/\/$/, '');
	}

	async createInvites(
		emails: readonly string[],
		expiry: SurveyPreviewInviteExpiry,
		now = new Date()
	): Promise<SurveyPreviewInviteResult[]> {
		const normalizedEmails = normalizeSurveyPreviewInviteEmails(emails);
		const expiresAt = expiryForSurveyPreviewInvite(expiry, now);
		const collection = this.database.collection<SurveyPreviewInviteDocument>('surveyInvites');
		await collection.createIndex({ tokenHash: 1 }, { unique: true });
		await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

		const results: SurveyPreviewInviteResult[] = [];
		for (const email of normalizedEmails) {
			const rawToken = createSurveyPreviewInviteToken();
			const invite: SurveyPreviewInviteDocument = {
				id: randomUUID(),
				surveyId: defaultSurveyId,
				recipientEmail: email,
				tokenHash: hashSurveyPreviewInviteToken(rawToken),
				createdAt: new Date(now.getTime()),
				expiresAt: new Date(expiresAt.getTime()),
				mode: 'preview'
			};
			await collection.insertOne(invite);
			const url = `${this.appBaseUrl}/survey?invite=${encodeURIComponent(rawToken)}`;
			let delivery: SurveyPreviewInviteDeliveryStatus = 'unavailable';
			let error: string | undefined;
			if (this.emailDelivery) {
				try {
					const message: EmailMessage = {
						to: email,
						subject: 'Survey preview invitation',
						html: `<p>You have been invited to review a draft of the State of Software Architecture Survey.</p><p><a href="${escapeHtml(url)}">Open the preview</a></p><p>This preview expires at ${escapeHtml(expiresAt.toISOString())}. Responses are not submitted.</p>`,
						text: `Open the survey preview: ${url}\n\nThis preview expires at ${expiresAt.toISOString()}. Responses are not submitted.`,
						idempotencyKey: `survey-preview-invite:${invite.id}`
					};
					await this.emailDelivery.send(message);
					delivery = 'sent';
				} catch {
					delivery = 'failed';
					error = safeDeliveryError();
				}
			}
			results.push({ email, url, expiresAt: expiresAt.toISOString(), delivery, ...(error ? { error } : {}) });
		}
		return results;
	}

	async resolveInvite(token: string, now = new Date()): Promise<{ surveyId: string; email: string; expiresAt: Date } | { status: 'expired' } | null> {
		const normalizedToken = token.trim();
		if (!normalizedToken) return null;
		const document = await this.database.collection<SurveyPreviewInviteDocument>('surveyInvites').findOne({
			tokenHash: hashSurveyPreviewInviteToken(normalizedToken),
			mode: 'preview'
		});
		if (!document) return null;
		if (!(document.expiresAt instanceof Date) || Number.isNaN(document.expiresAt.getTime()) || document.expiresAt.getTime() <= now.getTime()) {
			return { status: 'expired' };
		}
		if (typeof document.surveyId !== 'string' || typeof document.recipientEmail !== 'string') return null;
		return { surveyId: document.surveyId, email: document.recipientEmail, expiresAt: document.expiresAt };
	}
}

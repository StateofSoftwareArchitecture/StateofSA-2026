import type { RequestHandler } from './$types';
import type { Db } from 'mongodb';
import { createConfiguredEmailDeliveryAdapter } from '../../../../../lib/email/adapters/resend-email-delivery-adapter';
import {
	expiryForSurveyPreviewInvite,
	normalizeSurveyPreviewInviteEmails,
	SurveyPreviewInviteService,
	type SurveyPreviewInviteExpiry,
	type SurveyPreviewInviteResult
} from '../../../../../lib/server/survey-preview-invites';
import { getDatabase } from '../../../../../lib/server/mongodb';

type InviteService = Pick<SurveyPreviewInviteService, 'createInvites'>;
type InviteServiceResolver = (database: Db) => InviteService;

function hasOwn(value: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(value, key);
}

export function createPostHandler(
	resolveService: InviteServiceResolver = (database) => new SurveyPreviewInviteService(database, createConfiguredEmailDeliveryAdapter())
): RequestHandler {
	return async ({ request, locals }) => {
		if (!locals.user?.roles.includes('admin')) return Response.json({ error: 'Administrator access is required' }, { status: 403 });

		let body: unknown;
		try {
			body = await request.json();
		} catch {
			return Response.json({ error: 'Invite email addresses and expiry are required' }, { status: 400 });
		}
		if (typeof body !== 'object' || body === null || Array.isArray(body) || !hasOwn(body, 'emails') || !hasOwn(body, 'expiry')) {
			return Response.json({ error: 'Invite email addresses and expiry are required' }, { status: 400 });
		}

		let emails: string[];
		let expiry: SurveyPreviewInviteExpiry;
		try {
			emails = normalizeSurveyPreviewInviteEmails((body as Record<string, unknown>).emails);
			const rawExpiry = (body as Record<string, unknown>).expiry;
			expiryForSurveyPreviewInvite(rawExpiry, new Date());
			expiry = rawExpiry as SurveyPreviewInviteExpiry;
		} catch {
			return Response.json({ error: 'Invalid invite request' }, { status: 400 });
		}

		try {
			const database = await getDatabase();
			const invites: SurveyPreviewInviteResult[] = await resolveService(database).createInvites(emails, expiry);
			return Response.json({ invites });
		} catch (cause) {
			console.error('Survey preview invite generation failed', cause);
			return Response.json({ error: 'Survey preview invite delivery is unavailable' }, { status: 503 });
		}
	};
}

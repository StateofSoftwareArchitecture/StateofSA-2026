import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDatabase } from '../../lib/server/mongodb';
import { setNotificationOptIn } from '../../lib/server/notification-preferences';
import { localeCookieName, parseLocale, translationsFor } from '../../lib/locales';

export const prerender = false;

function localizedTitle(title: unknown, fallback: string): string {
	if (typeof title === 'string') return title;
	if (title && typeof title === 'object') {
		const translations = title as Record<string, unknown>;
		const english = translations.EN;
		if (typeof english === 'string') return english;
		const first = Object.values(translations).find((value): value is string => typeof value === 'string');
		if (first) return first;
	}
	return fallback;
}

export const load: PageServerLoad = async ({ locals, cookies }) => {
	if (!locals.user) redirect(303, '/login');

	const profileUi = translationsFor(parseLocale(cookies.get(localeCookieName))).pageUi.profile;
	const database = await getDatabase();
	const [submissions, account] = await Promise.all([
		database.collection('submissions').find({ accountId: locals.user.id }).sort({ submittedAt: -1 }).toArray(),
		database.collection('accounts').findOne({ id: locals.user.id })
	]);
	const surveyIds = [...new Set(submissions.map((submission) => String(submission.surveyId)))];
	const surveys = await database.collection('surveys').find({ id: { $in: surveyIds } }).toArray();
	const surveyTitles = new Map(surveys.map((survey) => [String(survey.id), localizedTitle(survey.title, profileUi.surveyTitleFallback)]));

	return {
		user: locals.user,
		notificationOptIn: account?.notificationOptIn === true,
		submissions: submissions.map((submission) => ({
			id: String(submission.id),
			surveyTitle: surveyTitles.get(String(submission.surveyId)) ?? profileUi.surveyTitleFallback,
			submittedAt: submission.submittedAt instanceof Date ? submission.submittedAt.toISOString() : String(submission.submittedAt),
			responseCount:
				submission.responses && typeof submission.responses === 'object'
					? Object.keys(submission.responses).length
					: 0
		}))
	};
};

export const actions: Actions = {
	notifications: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const formData = await request.formData();
		await setNotificationOptIn(
			await getDatabase(),
			locals.user.id,
			formData.get('notificationOptIn') === 'on'
		);
		return { notificationSaved: true };
	},
	delete: async ({ request, cookies, locals }) => {
		if (!locals.user) redirect(303, '/login');

		const formData = await request.formData();
		const profileUi = translationsFor(parseLocale(cookies.get(localeCookieName))).pageUi.profile;
		if (formData.get('confirm') !== 'delete') {
			return fail(400, { deleteError: profileUi.deleteConfirmationRequired });
		}

		const database = await getDatabase();
		const accountId = locals.user.id;

		try {
			await database.collection('submissions').updateMany(
				{ accountId },
				[
					{ $set: { deduplicationKey: { $concat: ['$surveyId', ':', '$participantRandomId'] } } },
					{ $unset: 'accountId' }
				]
			);
			await database.collection('participantSessions').deleteMany({ accountId });
			await database.collection('socialIdentities').deleteMany({ accountId });
			await database.collection('authSessions').deleteMany({ accountId });
			await database.collection('emailNotifications').deleteMany({ recipientId: accountId });

			const result = await database.collection('accounts').deleteOne({ id: accountId });
			if (result.deletedCount !== 1) {
				return fail(404, { deleteError: profileUi.profileNotFound });
			}
		} catch (cause) {
			console.error('Permanent profile deletion failed', cause);
			return fail(500, { deleteError: profileUi.deleteFailure });
		}

		cookies.delete('stateofsa_session', { path: '/' });
		redirect(303, '/login?status=account_deleted');
	}
};

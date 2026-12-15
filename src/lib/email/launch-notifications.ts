import type { Db } from 'mongodb';
import { createConfiguredEmailProvider } from './provider';
import { publicationEventKey } from './publication-trigger';
import { loadEligibleRecipients, MongoNotificationDeliveryStore } from './mongo-store';
import { NotificationService } from './notification-service';

export type LaunchNotificationResult = {
	sent: number;
	failed: number;
	skipped: boolean;
};

export async function dispatchSurveyLaunchNotifications(
	database: Db,
	surveyId: string,
	publicationVersion: number,
	surveyTitle: string
): Promise<LaunchNotificationResult> {
	const provider = createConfiguredEmailProvider();
	if (!provider) return { sent: 0, failed: 0, skipped: true };

	const recipients = await loadEligibleRecipients(database);
	if (recipients.length === 0) return { sent: 0, failed: 0, skipped: false };

	const service = new NotificationService(provider, new MongoNotificationDeliveryStore(database), {
		isRecipientOptedIn: async (recipientId) => {
			const account = await database.collection('accounts').findOne(
				{ id: recipientId },
				{ projection: { notificationOptIn: 1, active: 1 } }
			);
			return account?.active !== false && account?.notificationOptIn === true;
		}
	});
	const results = await service.sendSurveyLaunchNotifications(
		recipients,
		publicationEventKey(surveyId, publicationVersion),
		surveyTitle
	);
	return {
		sent: results.filter((result) => result.status === 'sent').length,
		failed: results.filter((result) => result.status === 'failed').length,
		skipped: false
	};
}

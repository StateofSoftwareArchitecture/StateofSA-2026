import type { Db } from 'mongodb';
import { createConfiguredEmailDeliveryAdapter } from './resend-email-delivery-adapter';
import { MongoNotificationDeliveryStoreAdapter, loadEligibleRecipients } from './mongo-notification-delivery-store-adapter';
import { publicationEventKey } from '../publication-trigger';
import { NotificationService } from '../notification-service';
import type { SurveyLaunchNotificationPort } from '../ports/survey-launch-notification-port';
import type { LaunchNotificationResult } from '../types';

export class SurveyLaunchNotificationAdapter implements SurveyLaunchNotificationPort {
	constructor(private readonly database: Db) {}

	async dispatch(surveyId: string, publicationVersion: number, surveyTitle: string): Promise<LaunchNotificationResult> {
		const emailDeliveryPort = createConfiguredEmailDeliveryAdapter();
		if (!emailDeliveryPort) return { sent: 0, failed: 0, skipped: true };

		const recipients = await loadEligibleRecipients(this.database);
		if (recipients.length === 0) return { sent: 0, failed: 0, skipped: false };

		const service = new NotificationService(emailDeliveryPort, new MongoNotificationDeliveryStoreAdapter(this.database), {
			isRecipientOptedIn: async (recipientId) => {
				const account = await this.database.collection('accounts').findOne(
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
}

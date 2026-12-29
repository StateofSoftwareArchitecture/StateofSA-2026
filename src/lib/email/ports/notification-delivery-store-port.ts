import type { DeliveryClaim, NotificationDelivery } from '../types';

export interface NotificationDeliveryStorePort {
	get(eventKey: string, recipientId: string): Promise<NotificationDelivery | null>;
	claim(eventKey: string, recipientId: string): Promise<DeliveryClaim>;
	save(delivery: NotificationDelivery, claimToken?: string): Promise<boolean>;
}

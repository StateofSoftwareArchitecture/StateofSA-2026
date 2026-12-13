export type EmailStatus = 'sent' | 'failed' | 'skipped';

export interface EmailRecipient {
	id: string;
	email: string;
	name?: string;
	unsubscribeToken?: string;
}

export interface EmailMessage {
	to: string;
	subject: string;
	html: string;
	text?: string;
	headers?: Record<string, string>;
	idempotencyKey?: string;
}

export interface EmailProvider {
	send(message: EmailMessage): Promise<{ messageId: string }>;
}

export interface EmailSendResult {
	recipientId: string;
	status: EmailStatus;
	messageId?: string;
	sentAt?: Date;
	error?: string;
}

export type NotificationDeliveryStatus = 'sending' | 'sent' | 'failed';

export interface NotificationDelivery {
	eventKey: string;
	recipientId: string;
	status: NotificationDeliveryStatus;
	messageId?: string;
	sentAt?: Date;
	error?: string;
	claimToken?: string;
	claimedAt?: Date;
}

export type DeliveryClaim =
	| { status: 'claimed'; claimToken: string }
	| { status: 'sent' | 'in-flight' };

export interface NotificationDeliveryStore {
	get(eventKey: string, recipientId: string): Promise<NotificationDelivery | null>;
	claim(eventKey: string, recipientId: string): Promise<DeliveryClaim>;
	save(delivery: NotificationDelivery, claimToken?: string): Promise<boolean>;
}

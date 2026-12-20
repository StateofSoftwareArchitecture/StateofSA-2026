import type { EmailMessage } from '../types';

export interface EmailDeliveryPort {
	send(message: EmailMessage): Promise<{ messageId: string }>;
}

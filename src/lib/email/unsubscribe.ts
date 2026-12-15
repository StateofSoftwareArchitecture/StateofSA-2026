import { randomBytes } from 'node:crypto';

export function createUnsubscribeToken(): string {
	return randomBytes(32).toString('base64url');
}

export async function unsubscribeByToken(
	database: { collection(name: string): { updateOne(filter: Record<string, unknown>, update: Record<string, unknown>): Promise<{ matchedCount?: number }> } },
	token: string
): Promise<boolean> {
	const normalized = token.trim();
	if (!normalized) return false;
	const result = await database.collection('accounts').updateOne(
		{ unsubscribeToken: normalized },
		{ $set: { notificationOptIn: false, notificationOptInUpdatedAt: new Date(), updatedAt: new Date() } }
	);
	return result.matchedCount === 1;
}

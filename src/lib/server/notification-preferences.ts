export async function setNotificationOptIn(
	database: { collection(name: string): { updateOne(filter: Record<string, unknown>, update: Record<string, unknown>): Promise<unknown> } },
	accountId: string,
	optedIn: boolean
): Promise<void> {
	await database.collection('accounts').updateOne(
		{ id: accountId },
		{ $set: { notificationOptIn: optedIn, notificationOptInUpdatedAt: new Date(), updatedAt: new Date() } }
	);
}

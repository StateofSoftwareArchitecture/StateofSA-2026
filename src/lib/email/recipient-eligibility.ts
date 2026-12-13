import type { EmailRecipient } from './types';

type AccountRecord = {
	id?: unknown;
	email?: unknown;
	name?: unknown;
	active?: unknown;
	roles?: unknown;
	notificationOptIn?: unknown;
	providerIdentities?: unknown;
	unsubscribeToken?: unknown;
};

function hasOAuthIdentity(value: unknown): boolean {
	if (!Array.isArray(value)) return false;
	return value.some((identity) => isOAuthIdentity(identity));
}

function isOAuthIdentity(identity: unknown): boolean {
	if (typeof identity === 'string') return identity.trim().length > 0;
	if (!identity || typeof identity !== 'object') return false;
	const provider = (identity as Record<string, unknown>).provider;
	return typeof provider === 'string' && provider.trim().length > 0;
}

function accountId(account: AccountRecord): string {
	return typeof account.id === 'string' || typeof account.id === 'number' ? String(account.id) : '';
}

function accountEmail(account: AccountRecord): string {
	return typeof account.email === 'string' ? account.email.trim() : '';
}

function isEligibleAccount(account: AccountRecord): boolean {
	const roles = Array.isArray(account.roles) ? account.roles : [];
	return Boolean(accountId(account)) &&
		Boolean(accountEmail(account)) &&
		account.active !== false &&
		roles.includes('participant') &&
		account.notificationOptIn === true &&
		hasOAuthIdentity(account.providerIdentities);
}

function toRecipient(account: AccountRecord): EmailRecipient | null {
	if (!isEligibleAccount(account)) return null;
	const recipient: EmailRecipient = { id: accountId(account), email: accountEmail(account) };
	if (typeof account.name === 'string' && account.name.trim()) recipient.name = account.name.trim();
	if (typeof account.unsubscribeToken === 'string' && account.unsubscribeToken.trim()) {
		recipient.unsubscribeToken = account.unsubscribeToken.trim();
	}
	return recipient;
}

export function getEligibleRecipients(accounts: readonly AccountRecord[]): EmailRecipient[] {
	return accounts.map(toRecipient).filter((recipient): recipient is EmailRecipient => recipient !== null);
}

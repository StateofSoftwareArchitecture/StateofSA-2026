import { createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { getDatabase } from './mongodb';

export type AuthenticatedUser = {
	id: string;
	email: string;
	name: string;
	roles: string[];
};

export type OAuthProvider = {
	id: 'google' | 'linkedin' | 'auth0';
	name: string;
	clientId: string;
	clientSecret: string;
	authorizationUrl: string;
	tokenUrl: string;
	userInfoUrl: string;
	scope: string;
};

export type OAuthProfile = {
	providerId: string;
	email: string;
	name: string;
};

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isLocalDemoAuthEnabled(url: URL): boolean {
	return process.env.DEMO_AUTH === 'true' && localHosts.has(url.hostname);
}

export class OAuthAccountError extends Error {}
export class OAuthIdentityError extends Error {}

export type Auth0ServerConfig = {
	issuerUrl: URL;
	clientId: string;
	clientSecret: string;
	callbackUrl: string;
};

export function getAuth0IssuerUrl(): URL {
	const issuerBaseUrl = process.env.issuer_base_url;
	if (!issuerBaseUrl) throw new Error('issuer_base_url must be configured for Auth0 sign-in');

	const issuerUrl = new URL(
		/^[a-z][a-z\d+.-]*:\/\//i.test(issuerBaseUrl) ? issuerBaseUrl : `https://${issuerBaseUrl}`
	);
	if (issuerUrl.protocol !== 'https:') throw new Error('issuer_base_url must use HTTPS');
	return issuerUrl;
}

export function getAuth0ServerConfig(): Auth0ServerConfig | null {
	const clientId = process.env.client_id;
	const clientSecret = process.env.secret;
	const baseUrl = process.env.base_url;
	if (!process.env.issuer_base_url || !clientId || !clientSecret || !baseUrl) return null;

	const appUrl = new URL(baseUrl);
	if (process.env.port && !appUrl.port && localHosts.has(appUrl.hostname)) {
		appUrl.port = process.env.port;
	}
	if (appUrl.protocol !== 'https:' && !localHosts.has(appUrl.hostname)) {
		throw new Error('base_url must use HTTPS outside localhost');
	}

	return {
		issuerUrl: getAuth0IssuerUrl(),
		clientId,
		clientSecret,
		callbackUrl: new URL('/auth/auth0/callback', appUrl).toString()
	};
}

type AccountDocument = {
	id: string;
	email: string;
	name?: string;
	roles?: unknown;
	active?: boolean;
	notificationOptIn?: boolean;
	providerIdentities?: Array<{ provider: string; providerId: string }>;
};

const SESSION_COOKIE = 'stateofsa_session';
const SESSION_DURATION_SECONDS = 7 * 24 * 60 * 60;

const providerDefinitions = [
	{
		id: 'google',
		name: 'Google',
		clientIdVariable: 'OAUTH_GOOGLE_CLIENT_ID',
		clientSecretVariable: 'OAUTH_GOOGLE_CLIENT_SECRET',
		authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
		tokenUrl: 'https://oauth2.googleapis.com/token',
		userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
		scope: 'openid email profile'
	},
	{
		id: 'linkedin',
		name: 'LinkedIn',
		clientIdVariable: 'OAUTH_LINKEDIN_CLIENT_ID',
		clientSecretVariable: 'OAUTH_LINKEDIN_CLIENT_SECRET',
		authorizationUrl: 'https://www.linkedin.com/oauth/v2/authorization',
		tokenUrl: 'https://www.linkedin.com/oauth/v2/accessToken',
		userInfoUrl: 'https://api.linkedin.com/v2/userinfo',
		scope: 'openid email profile'
	}
] as const;

export function getConfiguredOAuthProviders(): Pick<OAuthProvider, 'id' | 'name'>[] {
	return providerDefinitions
		.filter((definition) => process.env[definition.clientIdVariable] && process.env[definition.clientSecretVariable])
		.map(({ id, name }) => ({ id, name }));
}

export function getOAuthProvider(id: string): OAuthProvider | null {
	const definition = providerDefinitions.find((provider) => provider.id === id);
	if (!definition) return null;

	const clientId = process.env[definition.clientIdVariable];
	const clientSecret = process.env[definition.clientSecretVariable];
	if (!clientId || !clientSecret) return null;

	return {
		id: definition.id,
		name: definition.name,
		clientId,
		clientSecret,
		authorizationUrl: definition.authorizationUrl,
		tokenUrl: definition.tokenUrl,
		userInfoUrl: definition.userInfoUrl,
		scope: definition.scope
	};
}

export function getOAuthCallbackUrl(provider: OAuthProvider, requestUrl: URL): string {
	const configuredOrigin = process.env.AUTH_BASE_URL ?? process.env.ORIGIN;
	if (!configuredOrigin && process.env.NODE_ENV === 'production') {
		throw new Error('AUTH_BASE_URL must be configured for OAuth sign-in in production');
	}

	const origin = configuredOrigin ? new URL(configuredOrigin).origin : requestUrl.origin;
	return new URL(`/auth/${provider.id}/callback`, origin).toString();
}

export function createOAuthState(): string {
	return randomBytes(32).toString('base64url');
}

export function createOAuthPkce(): { verifier: string; challenge: string } {
	const verifier = randomBytes(32).toString('base64url');
	const challenge = createHash('sha256').update(verifier).digest('base64url');
	return { verifier, challenge };
}

export function createAuthorizationUrl(provider: OAuthProvider, callbackUrl: string, state: string): string {
	const authorizationUrl = new URL(provider.authorizationUrl);
	authorizationUrl.search = new URLSearchParams({
		client_id: provider.clientId,
		redirect_uri: callbackUrl,
		response_type: 'code',
		scope: provider.scope,
		state
	}).toString();
	return authorizationUrl.toString();
}

export function createAuth0AuthorizationUrl(
	config: Auth0ServerConfig,
	state: string,
	codeChallenge: string
): string {
	const authorizationUrl = new URL('/authorize', config.issuerUrl);
	authorizationUrl.search = new URLSearchParams({
		client_id: config.clientId,
		redirect_uri: config.callbackUrl,
		response_type: 'code',
		scope: 'openid profile email',
		state,
		code_challenge: codeChallenge,
		code_challenge_method: 'S256'
	}).toString();
	return authorizationUrl.toString();
}

export async function exchangeAuth0Code(
	config: Auth0ServerConfig,
	code: string,
	codeVerifier: string
): Promise<string> {
	const response = await fetch(new URL('/oauth/token', config.issuerUrl), {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code,
			redirect_uri: config.callbackUrl,
			client_id: config.clientId,
			client_secret: config.clientSecret,
			code_verifier: codeVerifier
		}),
		signal: AbortSignal.timeout(10_000)
	});

	if (!response.ok) throw new Error(`Auth0 authorization-code exchange failed with status ${response.status}`);
	const token = (await response.json()) as Record<string, unknown>;
	if (typeof token.access_token !== 'string' || token.access_token.length === 0) {
		throw new Error('Auth0 did not return an access token');
	}
	return token.access_token;
}

export function matchesOAuthState(expected: string | undefined, received: string | null): boolean {
	if (!expected || !received || expected.length !== received.length) return false;
	let difference = 0;
	for (let index = 0; index < expected.length; index += 1) {
		difference |= expected.charCodeAt(index) ^ received.charCodeAt(index);
	}
	return difference === 0;
}

export async function fetchOAuthProfile(
	provider: OAuthProvider,
	code: string,
	callbackUrl: string
): Promise<OAuthProfile> {
	const tokenResponse = await fetch(provider.tokenUrl, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code,
			redirect_uri: callbackUrl,
			client_id: provider.clientId,
			client_secret: provider.clientSecret
		}),
		signal: AbortSignal.timeout(10_000)
	});

	if (!tokenResponse.ok) throw new Error(`OAuth token exchange failed with status ${tokenResponse.status}`);
	const token = (await tokenResponse.json()) as Record<string, unknown>;
	if (typeof token.access_token !== 'string' || token.access_token.length === 0) {
		throw new Error('OAuth provider did not return an access token');
	}

	const profileResponse = await fetch(provider.userInfoUrl, {
		headers: { authorization: `Bearer ${token.access_token}` },
		signal: AbortSignal.timeout(10_000)
	});
	if (!profileResponse.ok) throw new Error(`OAuth user information request failed with status ${profileResponse.status}`);

	return normalizeOAuthProfile((await profileResponse.json()) as Record<string, unknown>);
}

export async function fetchAuth0Profile(accessToken: string): Promise<OAuthProfile> {
	const profileResponse = await fetch(new URL('/userinfo', getAuth0IssuerUrl()), {
		headers: { authorization: `Bearer ${accessToken}` },
		signal: AbortSignal.timeout(10_000)
	});
	if (!profileResponse.ok) throw new OAuthIdentityError('Auth0 access token could not be verified');

	return normalizeOAuthProfile((await profileResponse.json()) as Record<string, unknown>);
}

function normalizeOAuthProfile(profile: Record<string, unknown>): OAuthProfile {
	const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
	const emailVerified = profile.email_verified === true || profile.email_verified === 'true';
	const providerId = typeof profile.sub === 'string' ? profile.sub : '';
	const name =
		typeof profile.name === 'string'
			? profile.name.trim()
			: [profile.given_name, profile.family_name].filter((part): part is string => typeof part === 'string').join(' ').trim();

	if (!providerId || !email || !emailVerified || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
		throw new OAuthIdentityError('OAuth provider must return a verified email address and a stable identity');
	}

	return { providerId, email, name: name || email };
}

function isDuplicateKeyError(cause: unknown): boolean {
	return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 11000;
}

export async function findOrCreateOAuthAccount(
	provider: Pick<OAuthProvider, 'id'>,
	profile: OAuthProfile
): Promise<AuthenticatedUser> {
	const database = await getDatabase();
	const accounts = database.collection<AccountDocument>('accounts');
	const identities = database.collection('socialIdentities');
	const existingIdentity = await identities.findOne({ provider: provider.id, providerId: profile.providerId });

	let account: AccountDocument | null = existingIdentity
		? await accounts.findOne({ id: existingIdentity.accountId })
		: await accounts.findOne({ email: profile.email }, { collation: { locale: 'en', strength: 2 } });
	let createdAccount = false;

	if (!account && existingIdentity) {
		throw new OAuthAccountError('OAuth identity refers to an account that no longer exists');
	}

	if (!account) {
		const now = new Date();
		const newAccount = {
			id: crypto.randomUUID(),
			email: profile.email,
			name: profile.name,
			roles: ['participant'],
			active: true,
			providerIdentities: [{ provider: provider.id, providerId: profile.providerId }],
			notificationOptIn: false,
			createdAt: now,
			updatedAt: now
		};

		try {
			await accounts.insertOne(newAccount);
			account = newAccount;
			createdAccount = true;
		} catch (cause) {
			if (!isDuplicateKeyError(cause)) throw cause;
			account = await accounts.findOne({ email: profile.email }, { collation: { locale: 'en', strength: 2 } });
			if (!account) throw cause;
		}
	}

	if (!account) throw new Error('Unable to resolve OAuth account');
	if (account.active === false) throw new OAuthAccountError('This account is inactive');
	if (existingIdentity && existingIdentity.accountId !== account.id) {
		throw new OAuthAccountError('OAuth identity is already linked to another account');
	}

	await accounts.updateOne(
		{ id: account.id },
		{
			$addToSet: { providerIdentities: { provider: provider.id, providerId: profile.providerId } },
			$set: { updatedAt: new Date() }
		}
	);

	if (!existingIdentity) {
		try {
			await identities.insertOne({
				provider: provider.id,
				providerId: profile.providerId,
				accountId: String(account.id),
				verifiedEmail: profile.email,
				createdAt: new Date(),
				updatedAt: new Date()
			});
		} catch (cause) {
			if (!isDuplicateKeyError(cause)) throw cause;
			const identityAfterRace = await identities.findOne({ provider: provider.id, providerId: profile.providerId });
			if (identityAfterRace?.accountId !== account.id) {
				if (createdAccount) await accounts.deleteOne({ id: account.id });
				throw new OAuthAccountError('OAuth identity is already linked to another account');
			}
		}
	}

	const roles = Array.isArray(account.roles) ? account.roles.filter((role): role is string => typeof role === 'string') : [];
	return {
		id: String(account.id),
		email: String(account.email),
		name: typeof account.name === 'string' ? account.name : profile.name,
		roles
	};
}

export async function createLoginSession(accountId: string): Promise<string> {
	const database = await getDatabase();
	const id = randomBytes(32).toString('base64url');
	const now = new Date();
	await database.collection('authSessions').insertOne({
		id,
		accountId,
		createdAt: now,
		expiresAt: new Date(now.getTime() + SESSION_DURATION_SECONDS * 1000)
	});
	return id;
}

export async function getAuthenticatedUser(cookies: Cookies): Promise<AuthenticatedUser | null> {
	const sessionId = cookies.get(SESSION_COOKIE);
	if (!sessionId) return null;

	const database = await getDatabase();
	const session = await database.collection('authSessions').findOne({ id: sessionId, expiresAt: { $gt: new Date() } });
	if (!session) {
		cookies.delete(SESSION_COOKIE, { path: '/' });
		return null;
	}

	const account = await database.collection('accounts').findOne({ id: session.accountId, active: { $ne: false } });
	if (!account) {
		await database.collection('authSessions').deleteOne({ id: sessionId });
		cookies.delete(SESSION_COOKIE, { path: '/' });
		return null;
	}

	return {
		id: String(account.id),
		email: String(account.email),
		name: typeof account.name === 'string' ? account.name : String(account.email),
		roles: Array.isArray(account.roles) ? account.roles.filter((role): role is string => typeof role === 'string') : []
	};
}

export async function deleteLoginSession(cookies: Cookies): Promise<void> {
	const sessionId = cookies.get(SESSION_COOKIE);
	if (sessionId) {
		const database = await getDatabase();
		await database.collection('authSessions').deleteOne({ id: sessionId });
	}
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

export function setLoginCookie(cookies: Cookies, sessionId: string, secure: boolean): void {
	cookies.set(SESSION_COOKIE, sessionId, {
		httpOnly: true,
		secure,
		sameSite: 'lax',
		path: '/',
		maxAge: SESSION_DURATION_SECONDS
	});
}

export function clearOAuthCookie(
	cookies: Cookies,
	providerId: string,
	cookieName: 'state' | 'return_to' | 'code_verifier'
): void {
	cookies.delete(`oauth_${cookieName}_${providerId}`, { path: `/auth/${providerId}/callback` });
}

export function isSafeReturnPath(path: string | undefined): path is string {
	return Boolean(path && path.startsWith('/') && !path.startsWith('//') && !path.includes('\\'));
}

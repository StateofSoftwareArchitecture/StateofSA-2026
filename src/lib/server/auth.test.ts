import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	createAuth0AuthorizationUrl,
	createAuthorizationUrl,
	createOAuthPkce,
	exchangeAuth0Code,
	fetchAuth0Profile,
	fetchOAuthProfile,
	getAuth0ServerConfig,
	isSafeReturnPath,
	matchesOAuthState,
	type OAuthProvider
} from './auth';

const provider: OAuthProvider = {
	id: 'google',
	name: 'Google',
	clientId: 'client-id',
	clientSecret: 'client-secret',
	authorizationUrl: 'https://accounts.example.test/authorize',
	tokenUrl: 'https://accounts.example.test/token',
	userInfoUrl: 'https://accounts.example.test/userinfo',
	scope: 'openid email profile'
};

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe('social authentication helpers', () => {
	it('builds an authorization URL with the configured callback and anti-forgery state', () => {
		const result = new URL(createAuthorizationUrl(provider, 'https://survey.example/auth/google/callback', 'expected-state'));

		expect(result.searchParams.get('client_id')).toBe('client-id');
		expect(result.searchParams.get('redirect_uri')).toBe('https://survey.example/auth/google/callback');
		expect(result.searchParams.get('state')).toBe('expected-state');
		expect(result.searchParams.get('scope')).toBe('openid email profile');
	});

	it('accepts only a matching non-empty OAuth state value', () => {
		expect(matchesOAuthState('state-value', 'state-value')).toBe(true);
		expect(matchesOAuthState('state-value', 'other-value')).toBe(false);
		expect(matchesOAuthState(undefined, 'state-value')).toBe(false);
		expect(matchesOAuthState('state-value', null)).toBe(false);
	});

	it('rejects external or malformed post-login return paths', () => {
		expect(isSafeReturnPath('/profile/results/123')).toBe(true);
		expect(isSafeReturnPath('//external.example')).toBe(false);
		expect(isSafeReturnPath('/\\external.example')).toBe(false);
		expect(isSafeReturnPath(undefined)).toBe(false);
	});

	it('builds a Regular Web Auth0 config from server environment variables', () => {
		vi.stubEnv('issuer_base_url', 'https://survey.example.auth0.com/');
		vi.stubEnv('client_id', 'client-id');
		vi.stubEnv('secret', 'server-secret');
		vi.stubEnv('base_url', 'http://localhost');
		vi.stubEnv('port', '5173');

		const config = getAuth0ServerConfig();

		expect(config).toMatchObject({
			clientId: 'client-id',
			clientSecret: 'server-secret',
			callbackUrl: 'http://localhost:5173/auth/auth0/callback'
		});
	});

	it('creates a PKCE authorization URL for the Regular Web callback', () => {
		const config = {
			issuerUrl: new URL('https://survey.example.auth0.com/'),
			clientId: 'client-id',
			clientSecret: 'server-secret',
			callbackUrl: 'http://localhost:5173/auth/auth0/callback'
		};
		const { verifier, challenge } = createOAuthPkce();
		const result = new URL(createAuth0AuthorizationUrl(config, 'expected-state', challenge));

		expect(verifier).toHaveLength(43);
		expect(result.origin).toBe('https://survey.example.auth0.com');
		expect(result.pathname).toBe('/authorize');
		expect(result.searchParams.get('client_id')).toBe('client-id');
		expect(result.searchParams.get('redirect_uri')).toBe(config.callbackUrl);
		expect(result.searchParams.get('state')).toBe('expected-state');
		expect(result.searchParams.get('code_challenge')).toBe(challenge);
		expect(result.searchParams.get('code_challenge_method')).toBe('S256');
	});

	it('exchanges the authorization code server-side using the client secret and PKCE verifier', async () => {
		vi.stubEnv('issuer_base_url', 'https://survey.example.auth0.com/');
		const fetchMock = vi.fn().mockResolvedValue(Response.json({ access_token: 'access-token' }));
		vi.stubGlobal('fetch', fetchMock);
		const config = {
			issuerUrl: new URL('https://survey.example.auth0.com/'),
			clientId: 'client-id',
			clientSecret: 'server-secret',
			callbackUrl: 'http://localhost:5173/auth/auth0/callback'
		};

		await expect(exchangeAuth0Code(config, 'authorization-code', 'code-verifier')).resolves.toBe('access-token');

		const request = fetchMock.mock.calls[0]?.[1];
		const body = new URLSearchParams(String(request?.body));
		expect(fetchMock).toHaveBeenCalledWith(
			new URL('https://survey.example.auth0.com/oauth/token'),
			expect.objectContaining({ method: 'POST' })
		);
		expect(body.get('client_id')).toBe('client-id');
		expect(body.get('client_secret')).toBe('server-secret');
		expect(body.get('code_verifier')).toBe('code-verifier');
		expect(body.get('redirect_uri')).toBe(config.callbackUrl);
	});

	it('normalizes a verified social profile before account creation', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn()
				.mockResolvedValueOnce(Response.json({ access_token: 'access-token' }))
				.mockResolvedValueOnce(
					Response.json({
						sub: 'provider-user-1',
						email: ' PARTICIPANT@EXAMPLE.COM ',
						email_verified: true,
						name: 'Survey Participant'
					})
				)
		);

		await expect(fetchOAuthProfile(provider, 'authorization-code', 'https://survey.example/callback')).resolves.toEqual({
			providerId: 'provider-user-1',
			email: 'participant@example.com',
			name: 'Survey Participant'
		});
	});

	it('rejects an OAuth profile without a verified email', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn()
				.mockResolvedValueOnce(Response.json({ access_token: 'access-token' }))
				.mockResolvedValueOnce(
					Response.json({
						sub: 'provider-user-1',
						email: 'participant@example.com',
						email_verified: false
					})
				)
		);

		await expect(fetchOAuthProfile(provider, 'authorization-code', 'https://survey.example/callback')).rejects.toThrow(
			'verified email address'
		);
	});

	it('verifies Auth0 access tokens through its userinfo endpoint', async () => {
		vi.stubEnv('issuer_base_url', 'https://survey.example.auth0.com/');
		const fetchMock = vi.fn().mockResolvedValue(
			Response.json({
				sub: 'auth0|participant-1',
				email: 'participant@example.com',
				email_verified: true,
				name: 'Survey Participant'
			})
		);
		vi.stubGlobal('fetch', fetchMock);

		await expect(fetchAuth0Profile('access-token')).resolves.toEqual({
			providerId: 'auth0|participant-1',
			email: 'participant@example.com',
			name: 'Survey Participant'
		});
		expect(fetchMock).toHaveBeenCalledWith(
			new URL('https://survey.example.auth0.com/userinfo'),
			expect.objectContaining({ headers: { authorization: 'Bearer access-token' } })
		);
	});

	it('rejects an Auth0 identity without a verified email', async () => {
		vi.stubEnv('issuer_base_url', 'https://survey.example.auth0.com/');
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(
				Response.json({
					sub: 'auth0|participant-1',
					email: 'participant@example.com',
					email_verified: false
				})
			)
		);

		await expect(fetchAuth0Profile('access-token')).rejects.toThrow('verified email address');
	});
});

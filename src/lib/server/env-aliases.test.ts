import { describe, expect, it } from 'vitest';
import { applyEnvAliases } from './env-aliases';

describe('applyEnvAliases', () => {
	it('fills canonical names from any casing without overriding existing values', () => {
		const env: Record<string, string | undefined> = {
			ISSUER_BASE_URL: 'https://upper.example.auth0.com',
			CLIENT_ID: 'upper-id',
			client_id: 'lower-id',
			SECRET: 'upper-secret',
			mongodb_uri: 'mongodb://example/db',
			Mongodb_Db: 'stateofsa-2026'
		};

		applyEnvAliases(env);

		expect(env.issuer_base_url).toBe('https://upper.example.auth0.com');
		expect(env.client_id).toBe('lower-id');
		expect(env.secret).toBe('upper-secret');
		expect(env.MONGODB_URI).toBe('mongodb://example/db');
		expect(env.MONGODB_DB).toBe('stateofsa-2026');
		expect(env.port).toBeUndefined();
	});
});

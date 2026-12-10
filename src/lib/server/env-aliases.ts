const CANONICAL_VARIABLES = ['issuer_base_url', 'client_id', 'secret', 'base_url', 'port', 'MONGODB_URI', 'MONGODB_DB'];

// Linux environments are case-sensitive, so accept any casing of these names (for example ISSUER_BASE_URL or mongodb_uri).
export function applyEnvAliases(env: Record<string, string | undefined> = process.env): void {
	for (const name of CANONICAL_VARIABLES) {
		if (env[name]) continue;
		const alias = Object.keys(env).find((key) => key.toUpperCase() === name.toUpperCase() && env[key]);
		if (alias) env[name] = env[alias];
	}
}

import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_SENTRY_DSN: {
		public: true,
		static: false,
		schema: (value) => value || undefined,
		description: 'Optional public Sentry DSN for error monitoring and tracing.'
	}
});

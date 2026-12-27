import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	PUBLIC_SENTRY_DSN: {
		public: true,
		static: false,
		schema: (value) => value || undefined,
		description: 'Optional public Sentry DSN for error monitoring and tracing.'
	},
	PUBLIC_SENTRY_ENVIRONMENT: {
		public: true,
		static: false,
		schema: (value) => value || undefined,
		description: 'Sentry environment label, such as staging or production.'
	},
	PUBLIC_SENTRY_RELEASE: {
		public: true,
		static: false,
		schema: (value) => value || undefined,
		description: 'Sentry release identifier matching the vX.Y.Z deployment tag.'
	}
});

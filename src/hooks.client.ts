import * as Sentry from '@sentry/sveltekit';
import { PUBLIC_SENTRY_DSN, PUBLIC_SENTRY_ENVIRONMENT, PUBLIC_SENTRY_RELEASE } from '$app/env/public';
import { createSentryOptions } from './lib/sentry';

Sentry.init(createSentryOptions(PUBLIC_SENTRY_DSN, PUBLIC_SENTRY_ENVIRONMENT, PUBLIC_SENTRY_RELEASE));

export const handleError = Sentry.handleErrorWithSentry();

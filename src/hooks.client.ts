import * as Sentry from '@sentry/sveltekit';
import { PUBLIC_SENTRY_DSN } from '$app/env/public';
import { createSentryOptions } from './lib/sentry';

Sentry.init(createSentryOptions(PUBLIC_SENTRY_DSN));

export const handleError = Sentry.handleErrorWithSentry();

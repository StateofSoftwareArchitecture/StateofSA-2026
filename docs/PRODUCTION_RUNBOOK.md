# Production deployment runbook

[Documentation index](README.md) · [Release guide](RELEASES.md) · [Production environment](PRODUCTION_ENVIRONMENT.md) · [Sentry troubleshooting](SENTRY_TROUBLESHOOTING.md)

This application is a SvelteKit Node server packaged by `Containerfile`. The image contains the compiled application and production dependencies; deployment configuration is supplied at runtime by the hosting platform.

## Before deploying

- Promote changes through `feature/<name> -> staging -> main`.
- For a release, bump `package.json.version` before creating `release/vX.Y.Z`; the bare package version must equal the branch version.
- Run `pnpm check`, `pnpm test`, and `pnpm build` in CI.
- Configure the production variables in [PRODUCTION_ENVIRONMENT.md](PRODUCTION_ENVIRONMENT.md).
- Use a managed MongoDB database or a separately persisted MongoDB service. Do not rely on the container filesystem for database persistence.
- Configure at least one OAuth provider and register the production callback URL.
- Set `PUBLIC_SENTRY_DSN` if production errors and traces must reach Sentry.
- Keep `DEMO_AUTH` disabled.

## Container contract

The production image runs:

```text
node build
```

It listens on `0.0.0.0:4175` by default. The platform must expose or proxy that port. `HOST` and `PORT` may be overridden by the platform when required.

The image does not contain application secrets. Pass database, OAuth, Sentry, and email configuration through the platform's runtime environment settings. Changing those values requires a restart or redeploy because the application reads configuration during process startup.

## Health and smoke checks

After deployment:

1. Confirm the container or application instance is running and healthy.
2. Open the public home page and confirm it returns HTTP 200.
3. Open `/login` and confirm each intentionally configured OAuth provider is shown.
4. Complete an OAuth sign-in in a non-production test account and confirm the callback returns to the canonical HTTPS origin.
5. Open `/survey` as an authenticated participant and `/admin` as an administrator.
6. If email delivery is enabled, launch a test survey notification and confirm the delivery record and provider message ID.
7. Trigger a controlled test error using an existing safe test path, then confirm an event appears in the correct Sentry project and environment.

Do not expose a debug route or print credentials to perform these checks.

## MongoDB and sessions

`MONGODB_URI` selects the MongoDB server and `MONGODB_DB` selects the database. The application stores accounts, OAuth sessions, survey configuration, responses, roles, and notification delivery records there. Back up the database using the provider's backup facility and verify restore procedures separately.

The session cookie is backed by MongoDB and expires after seven days. Losing the database or clearing its session collections invalidates active sign-ins.

## OAuth callback requirements

The public origin must be stable and HTTPS in production. Configure the corresponding callback at each provider:

- Google: `https://<host>/auth/google/callback`
- LinkedIn: `https://<host>/auth/linkedin/callback`
- Auth0: `https://<host>/auth/auth0/callback`

For Auth0, also configure the production origin as an allowed logout URL. A mismatch between the platform URL, `AUTH_BASE_URL`/`base_url`, and the provider dashboard causes callback or redirect failures.

## Email delivery

Email delivery is disabled when `EMAIL_PROVIDER` is empty. To enable Resend, set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, and a verified `EMAIL_FROM`. The API key must remain server-only. The notification service honors recipient opt-in and records delivery attempts in MongoDB.

## Sentry releases

The application SDK sends events when `PUBLIC_SENTRY_DSN` is configured. Set `PUBLIC_SENTRY_ENVIRONMENT` to `staging` or `production` and set `PUBLIC_SENTRY_RELEASE` to the deployed GitHub tag, such as `v0.10.0`. Both browser and server events then carry the same environment and release identity.

A merged `release/vX.Y.Z` pull request into `staging` runs the repository release workflow. It validates the branch against `package.json`, versions the generated changelog, publishes the `vX.Y.Z` GitHub release, and triggers the Sentry release workflow using `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, and `SENTRY_PROJECT` repository secrets. Release automation does not configure the running server and does not replace `PUBLIC_SENTRY_DSN`.

After deployment, verify one controlled event in the Sentry project and confirm its `environment` and `release` values. Discord issue alerts include those values plus transaction, URL, and level tags where supported by the integration.

The Sentry release workflow uploads source maps during its authenticated build, so production stack traces can resolve to source files. Use the release workflow for release identity and source maps, and use the runtime DSN for event delivery.

## Rollback

If a published release must be rolled back, deploy the previous known-good image and set `PUBLIC_SENTRY_RELEASE` back to that release tag. Do not republish the same GitHub tag; record any corrective fix as a new semver release.

1. Select the previous known-good image or commit.
2. Restore the same runtime environment variables and database connection.
3. Redeploy and repeat the smoke checks.
4. Inspect Sentry and application logs for errors introduced by the failed release.

Do not roll back by deleting MongoDB data. Schema or data migrations must have an explicit rollback or compatibility plan before deployment.

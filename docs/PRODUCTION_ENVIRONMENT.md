# Production environment variables

[Documentation index](README.md) · [Release guide](RELEASES.md) · [Production runbook](PRODUCTION_RUNBOOK.md) · [Sentry troubleshooting](SENTRY_TROUBLESHOOTING.md)

The production server must receive these variables through the hosting platform's environment settings. Do not commit a production `.env` file or put secrets in the image, Compose file, logs, or source control.

## Required runtime configuration

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Yes | MongoDB connection string used by the application. |
| `MONGODB_DB` | Yes | Database name used for accounts, sessions, surveys, responses, and notifications. |
| `AUTH_BASE_URL` | Yes for OAuth | Canonical public HTTPS origin used to build OAuth callback URLs in production. `ORIGIN` can be used as the SvelteKit fallback, but `AUTH_BASE_URL` is preferred and explicit. |
| `issuer_base_url` | If Auth0 is enabled | Auth0 tenant issuer URL. It must use HTTPS. |
| `client_id` | If Auth0 is enabled | Auth0 application client ID. |
| `secret` | If Auth0 is enabled | Auth0 application client secret. Keep this server-only. |
| `OAUTH_GOOGLE_CLIENT_ID` | If Google sign-in is enabled | Google OAuth client ID. |
| `OAUTH_GOOGLE_CLIENT_SECRET` | If Google sign-in is enabled | Google OAuth client secret. Keep this server-only. |
| `OAUTH_LINKEDIN_CLIENT_ID` | If LinkedIn sign-in is enabled | LinkedIn OAuth client ID. |
| `OAUTH_LINKEDIN_CLIENT_SECRET` | If LinkedIn sign-in is enabled | LinkedIn OAuth client secret. Keep this server-only. |
| `PUBLIC_SENTRY_DSN` | Yes for Sentry monitoring | Public Sentry DSN used by both browser and server SDK initialization. If it is empty or missing, Sentry is disabled and no events will appear in the project dashboard. |
| `PUBLIC_SENTRY_ENVIRONMENT` | Yes when separating deployments | Sentry environment label, normally `production` for the production host and `staging` for the staging host. |
| `PUBLIC_SENTRY_RELEASE` | Yes for release correlation | Sentry release name in the `vX.Y.Z` form, matching the GitHub release tag deployed to this host. |

At least one OAuth provider must be configured for sign-in. Provider credentials are only offered when both the client ID and client secret are present. Register callbacks on the provider using the production host:

- Google: `https://<host>/auth/google/callback`
- LinkedIn: `https://<host>/auth/linkedin/callback`
- Auth0: `https://<host>/auth/auth0/callback`

The Auth0 variables use the existing lower-case names because that is the canonical configuration in this application. The server also accepts case-insensitive aliases for the canonical variables, including `ISSUER_BASE_URL`, `CLIENT_ID`, `SECRET`, `BASE_URL`, `PORT`, `MONGODB_URI`, and `MONGODB_DB`.

## Optional runtime configuration

| Variable | Default / behavior | Purpose |
| --- | --- | --- |
| `DEMO_AUTH` | `false` | Enables local demo accounts. Keep this unset or set to `false` in production. |
| `EMAIL_PROVIDER` | Empty means disabled | Set to `resend` to enable survey-launch email notifications. |
| `RESEND_API_KEY` | Required when `EMAIL_PROVIDER=resend` | Server-only Resend API key. |
| `EMAIL_FROM` | `State of Software Architecture <no-reply@example.com>` | Verified sender used for Resend delivery. |
| `PUBLIC_APP_URL` | Falls back to `base_url` | Optional canonical URL used in notification links. Set it when notification links must use a specific public origin. |
| `base_url` | Required for Auth0; otherwise legacy Auth0 configuration | Auth0 callback origin. In production it must be HTTPS. |
| `port` | Usually supplied by the host as `PORT` | Used only to add a port to localhost Auth0 URLs. It is not normally needed in production. |
| `HOST` | `0.0.0.0` in the production image | Network bind address. Leave the image default unless the host requires another value. |
| `PORT` | `4175` in the production image | HTTP port used by the Node adapter. The hosting platform must route traffic to this port. |

If `EMAIL_PROVIDER` is set to `resend`, both `RESEND_API_KEY` and `EMAIL_FROM` are mandatory; otherwise application startup or notification setup will fail rather than silently sending mail without configuration.

## GitHub Actions Sentry release secrets

These are CI secrets, not production server variables:

- `SENTRY_AUTH_TOKEN` — token used by the release workflow to create Sentry releases.
- `SENTRY_ORG` — Sentry organization slug.
- `SENTRY_PROJECT` — Sentry project slug.

The release workflow runs for published GitHub releases. It does not configure the running application. `PUBLIC_SENTRY_DSN`, `PUBLIC_SENTRY_ENVIRONMENT`, and `PUBLIC_SENTRY_RELEASE` still must be configured on the production server.

## Promotion and release flow

Changes move through the repository in this order:

```text
feature/<name> -> staging -> main
```

Before a release, create `release/vX.Y.Z` from the intended staging state and set `package.json.version` to the same bare version (`X.Y.Z`). Open the normal pull request into `staging`; the release workflow rejects a release branch when its version does not match `package.json`.

When a `release/vX.Y.Z` pull request is merged into `staging`, GitHub Actions:

1. converts `CHANGELOG.md`'s `Unreleased` section into `[X.Y.Z]` and starts a new `Unreleased` section;
2. publishes the GitHub release and `vX.Y.Z` tag;
3. triggers the Sentry release workflow, which creates the matching Sentry release.

Ordinary merges into `staging` or `main` regenerate the `Unreleased` section from conventional commits using Git Cliff. Do not edit generated changelog entries manually. Promote the resulting staging state to `main` through the normal pull request flow.

## Deployment checklist

1. Set `MONGODB_URI` and `MONGODB_DB`.
2. Set `AUTH_BASE_URL` to the canonical HTTPS origin.
3. Configure at least one OAuth provider and register its callback URL.
4. Set `PUBLIC_SENTRY_DSN` if production monitoring is expected.
5. Set `PUBLIC_SENTRY_ENVIRONMENT=production`.
6. Set `PUBLIC_SENTRY_RELEASE=vX.Y.Z` to the tag being deployed.
7. Keep `DEMO_AUTH=false`.
8. Configure Resend variables only if launch email delivery is required.
9. Restart or redeploy the application after changing environment variables; SvelteKit reads the Sentry settings at process startup.

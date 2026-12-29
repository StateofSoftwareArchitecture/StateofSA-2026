# State of Software Architecture Survey

A survey platform for collecting and sharing a clear picture of software architecture practice. The product separates public research information from participant survey-taking and protected administration.

## Product Experiences

- **Public website**: Static home, about, and contact pages provide survey background, methodology, privacy information, sponsor recognition, and approved published findings.
- **Participant survey**: Social sign-in creates or retrieves a MongoDB-backed account. Participants can complete the active published questionnaire, review submissions, revisit completed surveys from their profile, and permanently delete their account.
- **Administration**: Authorized administrators manage accounts and roles, configure survey questions and reusable answers, publish survey versions, and review or export results.

The public website is informational. Survey participation and administration belong to the separate survey application.

## Survey Lifecycle

An administrator can preview a valid draft without publishing it. A survey must be explicitly published before it can accept participant responses. The participant entry point displays a waiting page while no survey is published or before a configured expected launch date. The waiting page does not allow participants to start, answer, or submit the survey.

Publishing makes a validated survey version available for participation during its configured period. A published questionnaire version is kept separate from later draft edits so changes do not silently alter the active survey.

## Survey Capabilities

The questionnaire supports directions, scale, single-select, multiselect, essay, short-text, numeric, and familiarity questions. Familiarity questions use built-in response choices; other option-based questions can be configured by administrators along with required status, validation, ordering, branching, display and skip rules, response randomization, and reusable answer options. Participants can review their responses before submitting, and skipped items retain a distinct response status.

The platform uses OAuth2-compatible social sign-in, MongoDB-backed accounts and survey configuration, participant roles, administrator authorization, response recovery, privacy-preserving result aggregation, and authorized data exports. Public findings are approved content and are not live views of private submissions.

## Localization and Accessibility

User-facing content is designed for locale-based translation, including question text, validation, navigation, results, sponsor content, and accessibility labels. The specification calls for keyboard and screen-reader support, mobile layouts, locale-aware date and number formatting, and right-to-left language support.

## Authentication Configuration

Configure at least one provider and the MongoDB connection in `.env.local` (the server also falls back to `.env`; variables already set in the host environment always take precedence):

```dotenv
MONGODB_URI=
MONGODB_DB=stateofsa-2026-stg
AUTH_BASE_URL=http://localhost:5173
DEMO_AUTH=false
OAUTH_GOOGLE_CLIENT_ID=
OAUTH_GOOGLE_CLIENT_SECRET=
OAUTH_LINKEDIN_CLIENT_ID=
OAUTH_LINKEDIN_CLIENT_SECRET=
issuer_base_url=https://your-tenant.auth0.com/
client_id=
secret=
base_url=http://localhost:5173
port=5173
```

Register the callback URL `https://<your-host>/auth/google/callback` or `https://<your-host>/auth/linkedin/callback` with each enabled provider. For Auth0, register `${base_url}/auth/auth0/callback` as an allowed callback and `base_url/` as an allowed logout URL. Auth0 uses a server-side Authorization Code Flow with PKCE; the server exchanges the code using `client_id` and `secret`, then verifies the access token through Auth0's userinfo endpoint before creating the existing MongoDB session. The Auth0 variable names may also be provided in uppercase (for example `ISSUER_BASE_URL`), which matters on case-sensitive Linux hosts. The client secret is only read by server code and is never sent to the browser. In production, set `base_url` to the canonical HTTPS origin. Providers without their required configuration are not offered on the sign-in page.
Set `DEMO_AUTH=true` only for local testing. With that single setting, the Compose stack enables demo authentication for its local container bridge automatically; no second demo-auth variable is required. Demo authentication still requires a localhost URL and is disabled in production. When enabled, the server idempotently creates the `demo-staff` administrator and `demo-participant` accounts, and the login page shows their demo sign-in buttons for local requests.

## Error Monitoring

Sentry error monitoring and server tracing are optional and disabled when `PUBLIC_SENTRY_DSN` is empty. The DSN is intentionally public configuration, not a secret:

```sh
export PUBLIC_SENTRY_DSN='https://public@example.ingest.sentry.io/123'
pnpm dev
```

The same variable can be exported before starting the Compose stack. This integration intentionally does not upload source maps; keep Sentry credentials and all other secret values out of `compose.yml`, images, logs, and committed files.

## Error Monitoring

Sentry error monitoring and server tracing are optional and disabled when `PUBLIC_SENTRY_DSN` is empty. The DSN is intentionally public configuration, not a secret:

```sh
export PUBLIC_SENTRY_DSN='https://public@example.ingest.sentry.io/123'
pnpm dev
```

The same variable can be exported before starting the Compose stack. This integration intentionally does not upload source maps; keep Sentry credentials and all other secret values out of `compose.yml`, images, logs, and committed files.

## Error Monitoring

Sentry error monitoring and server tracing are optional and disabled when `PUBLIC_SENTRY_DSN` is empty. The DSN is intentionally public configuration, not a secret:

```sh
export PUBLIC_SENTRY_DSN='https://public@example.ingest.sentry.io/123'
pnpm dev
```

The same variable can be exported before starting the Compose stack. This integration intentionally does not upload source maps; keep Sentry credentials and all other secret values out of `compose.yml`, images, logs, and committed files.

## Error Monitoring

Sentry error monitoring and server tracing are optional and disabled when `PUBLIC_SENTRY_DSN` is empty. The DSN is intentionally public configuration, not a secret:

```sh
export PUBLIC_SENTRY_DSN='https://public@example.ingest.sentry.io/123'
pnpm dev
```

The same variable can be exported before starting the Compose stack. This integration intentionally does not upload source maps; keep Sentry credentials and all other secret values out of `compose.yml`, images, logs, and committed files.

## Error Monitoring

Sentry error monitoring and server tracing are optional and disabled when `PUBLIC_SENTRY_DSN` is empty. The DSN is intentionally public configuration, not a secret:

```sh
export PUBLIC_SENTRY_DSN='https://public@example.ingest.sentry.io/123'
pnpm dev
```

The same variable can be exported before starting the Compose stack. This integration intentionally does not upload source maps; keep Sentry credentials and all other secret values out of `compose.yml`, images, logs, and committed files.

## Current Application

This repository runs SvelteKit with the Node adapter. Survey, profile, and admin route loads read MongoDB server-side; survey submissions and admin mutations are sent to MongoDB-backed endpoints. The application database defaults to `stateofsa-2026-stg` and can be changed with `MONGODB_DB`. Sign-in sessions are stored in MongoDB and protected routes enforce participant or administrator access on the server.

Permanent profile deletion removes the account, linked social identities, and active sessions. Completed survey responses are retained with their account association removed.

The full product requirements are documented in [specs/001-survey-platform/spec.md](specs/001-survey-platform/spec.md).

## Documentation

- [Contributing guide](docs/CONTRIBUTING.md) — local setup, pull-request expectations, and optional Sentry MCP access
- [Local container bootstrap](docs/LOCAL_CONTAINER_BOOTSTRAP.md) — Docker, Podman, and nerdctl development stack
- [Production environment](docs/PRODUCTION_ENVIRONMENT.md) — production variables, secrets, and deployment checklist
- [Production runbook](docs/PRODUCTION_RUNBOOK.md) — container contract, smoke checks, rollback, and operational behavior
- [Sentry troubleshooting](docs/SENTRY_TROUBLESHOOTING.md) — diagnose missing events and dashboard configuration
- [Survey platform specification](specs/001-survey-platform/spec.md) — product requirements and acceptance scenarios

## Routes

- `/` — Public home page
- `/about` — Survey background and methodology
- `/contact` — Contact information
- `/login` — Social sign-in
- `/profile` — Account details and completed survey history
- `/profile/results/<id>` — A participant's own completed survey responses
- `/survey` — Authenticated participant entry point; closed until a survey is published and open
- `/survey?preview=1` — Administrator-only draft preview
- `/survey?invite=<temporary-token>` — Expiring preview invitation link for a draft reviewer; answers are temporary and never submitted
- `/admin` — Administrator-only portal

## Development

Requires Node.js and pnpm.

```sh
pnpm install
pnpm dev
```

The development server prints its local URL when ready.

## Checks and Build

```sh
pnpm check
pnpm test
pnpm build
pnpm start
```

`pnpm check` runs Svelte and TypeScript diagnostics. `pnpm test` runs the Vitest suite. `pnpm build` creates the Node-server production build. `pnpm start` starts that server and requires `MONGODB_URI` and `MONGODB_DB` in `.env.local` or the host environment.

## MongoDB Initialization

MongoDB collection scripts are stored in `scripts/mongodb/`. Each script creates or updates one collection with JSON Schema validation and indexes. The scripts do not contain database credentials.

Using `mongosh` with the URI from `.env.local`, initialize every spec entity collection with:

```javascript
load('scripts/mongodb/init-all.js')
```

The initialization includes `authSessions` for revocable sign-in sessions, `centralAnswers` for the reusable answer store, and the `roles` collection seeded with `participant` and `admin` records.
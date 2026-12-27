# State of Software Architecture Survey

A SvelteKit survey platform for collecting and sharing a clear picture of software architecture practice. It includes a public research site, participant survey experience, and protected administration portal.

## Contents

- [Documentation](#documentation)
- [Product](#product)
- [Routes](#routes)
- [Quick start](#quick-start)
- [Checks](#checks)
- [Architecture](#architecture)

## Documentation

This README is the GitHub entrypoint. Use the task-specific guides below or open the [full documentation index](docs/README.md).

### Develop

- [Contributing](docs/CONTRIBUTING.md) — setup, pull requests, and repository conventions
- [Local container bootstrap](docs/LOCAL_CONTAINER_BOOTSTRAP.md) — production-like app and MongoDB stack
- [Survey specification](specs/001-survey-platform/spec.md) — product requirements and acceptance scenarios

### Release and deploy

- [Release guide](docs/RELEASES.md) — version bumps, release branches, changelog automation, and rollback
- [Production environment](docs/PRODUCTION_ENVIRONMENT.md) — runtime variables, secrets, and promotion flow
- [Production runbook](docs/PRODUCTION_RUNBOOK.md) — deployment checks, Sentry verification, and operations
- [Changelog](CHANGELOG.md) — generated from conventional commits with Git Cliff

### Operate

- [Sentry troubleshooting](docs/SENTRY_TROUBLESHOOTING.md) — event delivery, release identity, and alert tags
- [Team member and administrator flow](docs/TEAM_MEMBER_ADMIN_FLOW.md) — account and role workflows
- [Team members design](docs/team-members-design.md) — team member CRUD design notes

## Product

- **Public website** — survey background, methodology, privacy information, sponsors, and approved findings.
- **Participant survey** — social sign-in, survey completion, response review, and profile management.
- **Administration** — account/role management, survey configuration, publishing, and result export.

The application uses MongoDB-backed accounts, sessions, survey configuration, responses, roles, and notification records. See the [survey specification](specs/001-survey-platform/spec.md) for requirements.

## Routes

- `/` — public home
- `/about` — survey background and methodology
- `/contact` — contact information
- `/login` — social sign-in
- `/profile` — account and completed surveys
- `/survey` — participant entry point
- `/survey?preview=1` — administrator draft preview
- `/survey?invite=<temporary-token>` — expiring draft-review invitation
- `/admin` — administration portal

## Quick start

Requires Node.js and pnpm.

```sh
pnpm install
pnpm dev
```

For MongoDB-backed local development, use the [local container bootstrap guide](docs/LOCAL_CONTAINER_BOOTSTRAP.md).

## Checks

```sh
pnpm check
pnpm test
pnpm test:release
pnpm build
pnpm start
```

`pnpm start` requires `MONGODB_URI` and `MONGODB_DB` in `.env.local` or the host environment.

## Architecture

SvelteKit runs with the Node adapter. Route loads and API endpoints use MongoDB server-side; browser and server errors/traces are sent to Sentry when `PUBLIC_SENTRY_DSN` is configured. Release identity is propagated through `PUBLIC_SENTRY_RELEASE`; deployment details are documented in the [production runbook](docs/PRODUCTION_RUNBOOK.md).

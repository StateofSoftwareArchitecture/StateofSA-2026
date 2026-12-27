# Documentation Index

The repository [README](../README.md) is the GitHub documentation entrypoint. Use this page as the expanded index after choosing a guide, then follow its related links.

## Start here

- [Contributing](CONTRIBUTING.md) — local development, pull requests, and documentation conventions.
- [Local container bootstrap](LOCAL_CONTAINER_BOOTSTRAP.md) — run the production-like app and MongoDB stack locally.
- [Changelog](../CHANGELOG.md) — generated from conventional commits by Git Cliff.

## Deploy and release

- [Release guide](RELEASES.md) — version bumps, release branches, merge automation, changelog behavior, and rollback.
- [Production environment](PRODUCTION_ENVIRONMENT.md) — runtime variables, secrets, promotion flow, and deployment checklist.
- [Production runbook](PRODUCTION_RUNBOOK.md) — pre-deploy checks, smoke tests, Sentry verification, and rollback operations.

## Sentry operations

- [Sentry troubleshooting](SENTRY_TROUBLESHOOTING.md) — DSN, environment, release identity, alert tags, and missing-event diagnosis.

## Product and administration

- [Team member and administrator flow](TEAM_MEMBER_ADMIN_FLOW.md) — account, role, and administrator workflows.
- [Survey platform specification](../specs/001-survey-platform/spec.md) — product requirements and acceptance scenarios.
- [Team members design](team-members-design.md) — design notes for team member CRUD.

## Recommended reading order for a deployment

1. [Release guide](RELEASES.md)
2. [Production environment](PRODUCTION_ENVIRONMENT.md)
3. [Production runbook](PRODUCTION_RUNBOOK.md)
4. [Sentry troubleshooting](SENTRY_TROUBLESHOOTING.md) if verification fails

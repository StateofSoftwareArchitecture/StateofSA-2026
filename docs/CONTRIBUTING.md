# Contributing

[Documentation index](README.md) · [Release guide](RELEASES.md) · [Production runbook](PRODUCTION_RUNBOOK.md)

Start with the [project README](../README.md) for the product overview, routes, environment variables, and standard checks.

## Local setup

Install dependencies and start the development server:

```sh
pnpm install
pnpm dev
```

Before opening a pull request, run the checks that cover your change:

```sh
pnpm check
pnpm test
pnpm build
```

For a local MongoDB-backed application, follow [Local Container Bootstrap](LOCAL_CONTAINER_BOOTSTRAP.md). The survey requirements are in the [survey platform specification](../specs/001-survey-platform/spec.md).

## Optional Sentry MCP access

This repository's Sentry project exposes an optional, project-scoped MCP endpoint for contributors who need to inspect error issues, traces, or release diagnostics. Copy the current project-scoped endpoint from the Sentry project settings into the client configuration:

```json
{
  "mcpServers": {
    "sentry": {
      "url": "<copy-current-project-mcp-url-here>"
    }
  }
}
```

Add the equivalent entry to the MCP-capable client you use. The client may open an OAuth or browser login flow; complete authentication there rather than copying credentials into this repository. If the project endpoint changes, use the current MCP URL shown by the Sentry project instead.

MCP access is optional and is not required to run, test, build, or review the application. Keep the following out of commits, logs, screenshots, and issue comments:

- Sentry auth tokens and private credentials
- OAuth client secrets and database connection strings
- Participant identities, survey answers, or other personal data

Prefer read-only investigation. Do not resolve, delete, modify, or publish Sentry resources unless the task explicitly authorizes that action and you have confirmed the exact target.

## Pull requests

- Keep changes focused and preserve the existing authentication and survey lifecycle behavior.
- Do not commit local environment files, generated build output, credentials, or temporary Sentry verification routes.
- Describe the checks you ran and call out known external-fixture failures separately from regressions.
- Link relevant requirements or issue discussions when behavior changes.

## Documentation map

- [Documentation index](README.md)
- [README](../README.md)
- [Local container bootstrap](LOCAL_CONTAINER_BOOTSTRAP.md)
- [Release guide](RELEASES.md)
- [Production environment](PRODUCTION_ENVIRONMENT.md)
- [Production runbook](PRODUCTION_RUNBOOK.md)
- [Sentry troubleshooting](SENTRY_TROUBLESHOOTING.md)
- [Survey platform specification](../specs/001-survey-platform/spec.md)

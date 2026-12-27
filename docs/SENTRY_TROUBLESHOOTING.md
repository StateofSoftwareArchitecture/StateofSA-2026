# Sentry production troubleshooting

[Documentation index](README.md) · [Release guide](RELEASES.md) · [Production environment](PRODUCTION_ENVIRONMENT.md) · [Production runbook](PRODUCTION_RUNBOOK.md)

## Symptom: the Sentry dashboard is empty

The most common cause is that the production server does not define `PUBLIC_SENTRY_DSN`. This application initializes both the browser and server Sentry SDKs from that variable. An empty or missing DSN intentionally disables event delivery, so the application can run normally while the Sentry project receives nothing.

Set the **DSN from the intended Sentry project**, not a Sentry auth token:

```sh
PUBLIC_SENTRY_DSN=https://<public-key>@<org>.ingest.sentry.io/<project-id>
```

The DSN is public configuration and may be exposed to browser code. It is not a replacement for `SENTRY_AUTH_TOKEN`, which belongs only in GitHub Actions secrets.

After changing the variable:

1. Save it in the production hosting platform's application environment settings.
2. Restart or redeploy the application; changing the platform setting without restarting does not update the running process.
3. Exercise a real browser route and a server request.
4. Check the Sentry project selected by the DSN, including its environment, release, and time range filters. Set `PUBLIC_SENTRY_ENVIRONMENT=staging` on staging and `PUBLIC_SENTRY_ENVIRONMENT=production` on production; set `PUBLIC_SENTRY_RELEASE=vX.Y.Z` to the deployed GitHub tag.

## Verify configuration without leaking secrets

Never print the DSN, auth token, database URI, or OAuth secrets. Verify only whether the variable is present and non-empty:

```sh
node -e "process.exit(process.env.PUBLIC_SENTRY_DSN ? 0 : 1)"
```

Run the check inside the production container or through the hosting platform's safe environment inspection facility. Do not paste the value into issue comments, logs, screenshots, or chat.

## If the DSN is present but events still do not appear

Check these boundaries in order:

1. **Runtime propagation** — confirm the variable is attached to the running application, not only to a build job or local shell.
2. **Restart** — confirm the process was restarted after the variable was added or changed.
3. **Correct project** — compare the DSN's organization and project ID with the dashboard being viewed.
4. **Filters** — clear Sentry time-range, environment, release, and issue filters.
5. **Browser delivery** — use browser developer tools to check for blocked requests to the Sentry ingest endpoint, restrictive content-security policies, or network failures.
6. **Server delivery** — inspect application logs for outbound network or DNS failures. The server must be able to reach Sentry's ingest endpoint.
7. **Sampling** — tracing uses a `0.1` sample rate, so not every request becomes a trace. Error events are separate from trace sampling.
8. **Release identity** — GitHub release automation creates release metadata only. It does not send application events or enable the runtime SDK. The running app must receive `PUBLIC_SENTRY_RELEASE`, and its value must match the published `vX.Y.Z` tag.

## Privacy and security behavior

The SDK is configured with conservative data collection: user information, cookies, request/response headers and bodies, URL query parameters, database query data, queue data, and stack-frame variables are disabled. The authenticated Sentry release workflow uploads source maps during its build.

Keep `SENTRY_AUTH_TOKEN` in GitHub repository or organization secrets only. Do not add it to the production server unless a separately authorized deployment tool requires it. Discord alerts use the Sentry issue tags `environment`, `release`, `transaction`, `url`, and `level`; if a tag is absent, inspect the event details because Sentry only renders tags present on that event.

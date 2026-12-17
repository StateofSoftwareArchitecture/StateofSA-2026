# Local Container Bootstrap

This repository includes a production SvelteKit image and a Compose stack with MongoDB. The app is exposed at `http://127.0.0.1:4177/`.

- [Application README](../README.md)
- [Environment example](../.env.example)
- [Compose definition](../compose.yml)
- [Survey platform specification](../specs/001-survey-platform/spec.md)

## Start

Run from the checkout containing `Containerfile` and `compose.yml`. Use one CLI consistently for the whole stack.

### Docker

```bash
docker compose -p stateofsa-local -f compose.yml up --build -d
docker compose -p stateofsa-local -f compose.yml ps
```

### Podman

```bash
podman compose -p stateofsa-local -f compose.yml up --build -d
podman compose -p stateofsa-local -f compose.yml ps
```

### nerdctl

```bash
nerdctl compose -p stateofsa-local -f compose.yml up --build -d
nerdctl compose -p stateofsa-local -f compose.yml ps
```

Both `app` and `mongo` should report `healthy`. Open `http://127.0.0.1:4177/`.

### Optional Resend delivery

The image declares empty email environment defaults, so delivery stays disabled unless enabled at runtime. Export the values before starting Compose; the API key is passed to the app container without being written into the image:

```bash
export EMAIL_PROVIDER=resend
export RESEND_API_KEY='your-resend-api-key'
export EMAIL_FROM='State of Software Architecture <no-reply@example.com>'
podman compose -p stateofsa-local -f compose.yml up --build -d
```

Do not put the API key in `Containerfile`, `compose.yml`, or committed files. Verify only that the variable is present inside the running container; never print its value.

### Optional Sentry monitoring

Export the public DSN before starting Compose to enable error monitoring and tracing without rebuilding the image:

```bash
export PUBLIC_SENTRY_DSN='https://public@example.ingest.sentry.io/123'
podman compose -p stateofsa-local -f compose.yml up -d
```

`PUBLIC_SENTRY_DSN` is public configuration, not a secret. This integration intentionally does not upload source maps. Never print or commit secret values.

## Stop

Use the same CLI used to start the stack:

```bash
docker compose -p stateofsa-local -f compose.yml down
```

Replace `docker compose` with `podman compose` or `nerdctl compose` when applicable.

## Browser review

- `/` — homepage lifecycle status; an empty local database shows `CLOSED`.
- `/survey` — participant entry point.
- `/survey?preview=1` — draft preview.
- `/admin` — administration portal.

OAuth and MongoDB seed scripts are not included in the local bootstrap. Protected routes therefore redirect to `/login` until staging-like credentials and data are configured. The MongoDB image is pinned to `7.0.16` because MongoDB 8.0 is incompatible with some supported host kernels.

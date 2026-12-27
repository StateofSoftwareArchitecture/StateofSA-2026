# Releases

This project promotes changes through:

```text
feature/<name> -> staging -> main
```

This document describes the release-specific part of that flow. For runtime variables and post-deploy checks, continue to the [production environment](PRODUCTION_ENVIRONMENT.md) and [production runbook](PRODUCTION_RUNBOOK.md).

## Release conventions

- `package.json` stores the bare semantic version, such as `0.10.0`.
- Release branches use the `release/vX.Y.Z` form, such as `release/v0.10.0`.
- The release branch version must exactly match `package.json.version`.
- GitHub release tags and Sentry release names use the `vX.Y.Z` form.
- Changelog headings use the bare `X.Y.Z` form.
- Do not reuse a published tag. A correction requires a new patch version.

## Prepare a release

1. Start from the intended `staging` state.
2. Create a release branch:

   ```sh
   git switch staging
   git pull --ff-only origin staging
   git switch -c release/v0.10.1
   ```

3. Change `package.json` from the current version to `0.10.1`.
4. Run the local checks:

   ```sh
   pnpm check
   pnpm test
   pnpm test:release
   pnpm build
   ```

5. Commit the version bump with a conventional commit, for example:

   ```sh
   git add package.json
   git commit -m "chore(release): bump package version"
   ```

6. Push the branch and open the normal pull request into `staging`:

   ```sh
   git push -u fork release/v0.10.1
   gh pr create --base staging --head <your-user>:release/v0.10.1
   ```

The release workflow does not create this pull request for you. It starts only after the release pull request is merged.

## What automation does

### Ordinary merges

After a non-release pull request is merged into `staging` or `main`, the changelog workflow:

1. installs the pinned Git Cliff installer (`taiki-e/install-action@v2.91.11`);
2. runs `scripts/release/update-unreleased.mjs`;
3. regenerates the `Unreleased` section from conventional commits;
4. preserves published version sections;
5. commits the generated changelog back to the merged branch only when it changed.

The workflow intentionally skips release branches so it cannot race the release workflow.

### Release merges

After a `release/vX.Y.Z` pull request is merged into `staging`, the release workflow:

1. checks out the merge commit;
2. validates the strict branch name;
3. verifies that the branch version equals `package.json.version`;
4. runs `scripts/release/prepare-release.mjs`;
5. changes the current `Unreleased` section to `[X.Y.Z]` and adds a new empty `Unreleased` section;
6. commits the versioned changelog to `staging`;
7. publishes the GitHub release with tag `vX.Y.Z`.

The published GitHub release then triggers the Sentry release workflow. That workflow builds with authenticated Sentry source-map upload and creates the matching Sentry release.

## Runtime deployment values

The deployed application must receive:

```env
PUBLIC_SENTRY_ENVIRONMENT=staging
PUBLIC_SENTRY_RELEASE=v0.10.1
```

Use `production` for the production environment. `PUBLIC_SENTRY_RELEASE` must match the published GitHub tag so browser and server events link to the correct Sentry release. The DSN is configured separately with `PUBLIC_SENTRY_DSN`.

See [Sentry troubleshooting](SENTRY_TROUBLESHOOTING.md) for safe verification and alert details.

## Dry-run the scripts locally

The scripts can be exercised without publishing a GitHub release:

```sh
pnpm test:release
pnpm release:changelog
GITHUB_HEAD_REF=release/v0.10.1 pnpm release:prepare
```

`release:prepare` writes `CHANGELOG.md`; run it only in a disposable checkout or restore the file afterward when you are not preparing a real release.

## Failure behavior

- A branch not matching `release/vX.Y.Z` is rejected by the release script.
- A branch version different from `package.json.version` is rejected before changelog publication or GitHub release creation.
- A missing `Unreleased` section is treated as a changelog integrity error.
- A missing or incorrect `PUBLIC_SENTRY_RELEASE` does not prevent the app from starting, but Sentry events cannot be reliably correlated with the published release.

## Rollback

Deploy the previous known-good image and set `PUBLIC_SENTRY_RELEASE` back to that previous tag. Do not delete or republish the GitHub/Sentry release. Create a new patch release for the corrective change.

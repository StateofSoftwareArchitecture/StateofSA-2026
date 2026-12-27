# Team Member and Administrator Flow

[Documentation index](README.md) · [Contributing](CONTRIBUTING.md)

This document explains how an authenticated user becomes an account, how an administrator publishes that person in the public team section, and how the Gravatar avatar is resolved.

> **Deployment prerequisite:** The bio formatting, `/about#team` placement, removal of `/team`, initials fallback, and Gravatar behavior described here are delivered by PR #43. Merge and deploy PR #43 before using those portions of this guide. The administrator/OAuth and team CRUD flow is the baseline behavior on `staging`.

## What each record means

The application keeps two related MongoDB documents:

- `accounts`: an authenticated application identity. The OAuth email is stored here with the account name, roles, active state, and provider identity.
- `teamMembers`: public content. A team member stores a display name, bio, and optional `accountId` linking it to an administrator account.

The link is by ID, not by display name or by email:

```text
teamMembers.accountId -> accounts.id
```

The public API returns the team member content and the linked account ID/status. It does not return account email addresses.

## Normal user and account flow

1. The person opens `/login` and chooses a configured OAuth provider.
2. The provider returns a verified email, stable provider ID, and display name.
3. The server looks for an existing provider identity first, then an account with the same email.
4. If neither exists, it creates an `accounts` document with the participant role and records the provider identity in `socialIdentities`.
5. The server creates a login session and redirects the person into the application.
6. Returning users resolve to the same account through the provider identity or normalized email.

A person does not create an administrator account from the public UI. An existing account must be provisioned with the `admin` role and remain active before it can be linked to a team member.

## Administrator flow: add a team member

### Prerequisites

- Sign in through `/login` with an account that has `roles: ['admin']`.
- Confirm the person to publish has an active administrator account if their account should provide the avatar and be shown as an administrator-linked member.
- Start the local stack if needed; see [`LOCAL_CONTAINER_BOOTSTRAP.md`](LOCAL_CONTAINER_BOOTSTRAP.md).

### Add the record

1. Open `/admin/team`.
2. Select **Add member**.
3. Enter the public display name.
4. Enter the bio. The public card supports:
   - blank lines for paragraph breaks;
   - ordinary newlines for line breaks;
   - `- item`, `* item`, or `+ item` for bullet lists;
   - `1. item` for numbered lists.
5. If the member should be linked to an administrator account, choose that account in **Administrator account (optional)**.
6. Save the member.

The browser sends `POST /api/team`. The server validates the name and bio, verifies that a selected account exists, is active, has the administrator role, and is not already linked, then stores the `teamMembers` document. The account email is not copied into the team document.

The admin list reloads after save. Editing uses `PUT /api/team/:id`; removal uses `DELETE /api/team/:id` after confirmation.

## Authorization boundaries

- `GET /api/team` is public and powers the public About-page team section.
- `POST /api/team`, `PUT /api/team/:id`, and `DELETE /api/team/:id` require an active administrator session.
- `/admin/team` is protected by the same administrator authorization.
- `/api/team/admins` returns available active administrator accounts for the selector and is administrator-only.

The public `/about#team` page fetches `GET /api/team` and renders loading, error, empty, and member-card states. The old standalone `/team` route is intentionally removed.

## Gravatar avatar flow

The Gravatar avatar behavior is supplied by the team/Gravatar implementation in PR #43 and must be deployed before relying on this section in a staging environment.

When the `teamMembers.accountId` link exists:

1. The server loads the linked account's email from `accounts`.
2. It trims and lowercases the email.
3. It computes the SHA-256 digest required by Gravatar.
4. It adds an `avatarUrl` such as:

   ```text
   https://gravatar.com/avatar/<sha256>?s=144&d=404
   ```

5. The public API returns `avatarUrl`, never the email address.
6. The card loads the image with the member name as `alt` text.
7. If Gravatar has no image or the request fails, the card falls back to the member initials.

Because the avatar is derived at read time from the linked account, changing the account email changes the next generated Gravatar URL without a team-member migration.

Unlinked members have no email source in the current model and therefore use initials. There is no public form field for arbitrary personal email addresses, and adding one would require a separate privacy/storage decision.

## Local verification

The compose stack publishes the app at `http://127.0.0.1:4177/`. After MongoDB and the app are healthy:

```bash
podman compose -p stateofsa-local -f compose.yml ps
```

Verify the public flow:

- Open `http://127.0.0.1:4177/about#team`.
- Confirm the team card is visible.
- Inspect `GET /api/team` and confirm a linked member has `avatarUrl` but no email field.
- Confirm `/team` returns the framework not-found response.

For a local-only database fixture, create or locate an active administrator account first, then create a `teamMembers` document whose `accountId` equals that account's `id`. Do not commit personal email addresses, account documents, or MongoDB data to the repository.

## Troubleshooting

### The account does not appear in the administrator selector

Check that the account:

- exists in `accounts`;
- has `active` not equal to `false`;
- contains the `admin` role;
- is not already referenced by another `teamMembers.accountId`.

### The member appears but shows initials

Check that:

- the `teamMembers.accountId` value exactly matches `accounts.id`;
- the linked account has a non-empty email;
- the email has a Gravatar avatar;
- the API response contains `avatarUrl`;
- the browser can reach `gravatar.com`.

A missing Gravatar image is expected to produce the initials fallback because the URL uses `d=404`.

### The admin page redirects to login

The current session is not recognized as an active administrator. Sign in through the configured OAuth provider or provision the account's administrator role through the approved operations path. Do not grant administrator access from the public team form.

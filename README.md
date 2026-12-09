# State of Software Architecture Survey

A survey platform for collecting and sharing a clear picture of software architecture practice. The product separates public research information from participant survey-taking and protected administration.

## Product Experiences

- **Public website**: Static home, about, and contact pages provide survey background, methodology, privacy information, sponsor recognition, and approved published findings.
- **Participant survey**: The survey application presents the active published questionnaire, validates responses, supports review and submission, and provides an accessible, localized experience.
- **Administration**: Authorized administrators manage accounts and roles, configure survey questions and reusable answers, publish survey versions, and review or export results.

The public website is informational. Survey participation and administration belong to the separate survey application.

## Survey Lifecycle

An administrator can preview a valid draft without publishing it. A survey must be explicitly published before it can accept participant responses. The participant entry point displays a waiting page while no survey is published or before a configured expected launch date. The waiting page does not allow participants to start, answer, or submit the survey.

Publishing makes a validated survey version available for participation during its configured period. A published questionnaire version is kept separate from later draft edits so changes do not silently alter the active survey.

## Survey Capabilities

The questionnaire supports directions, scale, single-select, multiselect, essay, short-text, numeric, and familiarity questions. Administrators can configure required questions, validation, ordering, branching, display and skip rules, response randomization, and reusable answer options. Participants can review their responses before submitting, and skipped items retain a distinct response status.

The platform is intended to support OAuth2-compatible social sign-in, MongoDB-backed accounts and survey configuration, participant roles, administrator authorization, response recovery, privacy-preserving result aggregation, and authorized data exports. Public findings are approved content and are not live views of private submissions.

## Localization and Accessibility

User-facing content is designed for locale-based translation, including question text, validation, navigation, results, sponsor content, and accessibility labels. The specification calls for keyboard and screen-reader support, mobile layouts, locale-aware date and number formatting, and right-to-left language support.

## Current Prototype

This repository runs SvelteKit with the Node adapter. Survey and admin route loads read MongoDB server-side, and survey submissions and admin mutations are sent to MongoDB-backed endpoints. The application database defaults to `stateofsa-2026-stg` and can be changed with `MONGODB_DB`.

OAuth sign-in and server-enforced authorization are not yet connected. The local routes must not be used as a security boundary for sensitive drafts or participant data until authentication and role enforcement are implemented.

The full product requirements are documented in [specs/001-survey-platform/spec.md](specs/001-survey-platform/spec.md).

## Routes

- `/` — Public home page
- `/about` — Survey background and methodology
- `/contact` — Contact information
- `/survey` — Participant entry point; closed until a survey is published and open
- `/survey?preview=1` — Local draft-preview mode
- `/admin` — Local administration prototype

## Development

Requires Node.js and npm.

```sh
npm install
npm run dev
```

The development server prints its local URL when ready.

## Checks and Build

```sh
npm run check
npm test
npm run build
npm start
```

`npm run check` runs Svelte and TypeScript diagnostics. `npm test` runs the Vitest suite. `npm run build` creates the Node-server production build. `npm start` starts that server and requires `MONGODB_URI` and `MONGODB_DB` in `.env`.

## MongoDB Initialization

MongoDB collection scripts are stored in `scripts/mongodb/`. Each script creates or updates one collection with JSON Schema validation and indexes. The scripts do not contain database credentials.

Using `mongosh` with the URI from `.env`, initialize every spec entity collection with:

```javascript
load('scripts/mongodb/init-all.js')
```

The initialization includes `centralAnswers` for the reusable answer store described by the specification. The `roles` collection is also seeded with `participant` and `admin` records.
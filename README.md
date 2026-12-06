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

This repository currently provides a local SvelteKit prototype of the public website, participant survey flow, and admin workspace. The admin demo stores configuration in the current browser's `localStorage`; its published snapshot and expected launch date are therefore not shared with other browsers or users. Demo survey answers are also local to the browser.

OAuth sign-in, MongoDB persistence, server-enforced roles, shared publication state, live submissions, production exports, and production result aggregation are not connected. The local preview routes are not an authorization boundary and must not be used to protect sensitive drafts or participant data.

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
npm run preview
```

`npm run check` runs Svelte and TypeScript diagnostics. `npm test` runs the Vitest suite. `npm run build` creates the production build using the configured SvelteKit adapter.
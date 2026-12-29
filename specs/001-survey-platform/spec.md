# Feature Specification: State of Software Architecture Survey Platform

**Feature Branch**: `[001-survey-platform]`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "The State of Software Architecture Survey will serve as the main system intaking information from survey users, providing background, and results."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Complete the Architecture Survey (Priority: P1)

A survey participant signs in with a configured social identity provider, reviews the survey background and instructions, answers the available questions, reviews their responses, and submits the survey.

**Why this priority**: Survey response collection is the primary purpose of the platform and produces the evidence needed to generate results.

**Independent Test**: Can be fully tested by entering a new participant session, completing every required question, and confirming that one valid submission is recorded.

**Acceptance Scenarios**:

1. **Given** a participant signs in and opens the active survey, **When** they review the background and begin, **Then** the survey presents the applicable questions and explains how responses will be used.
2. **Given** a participant is answering required questions, **When** they omit a required response or provide an invalid response, **Then** the system identifies the affected questions without discarding entered answers.
3. **Given** a participant has completed all required questions, **When** they review and confirm submission, **Then** the system records the submission once and provides confirmation.
4. **Given** a participant is answering a survey page, **When** they advance or return through the survey, **Then** the page header displays the survey categories and visually progresses through categories as applicable questions are answered.
5. **Given** a survey page contains a list of questions, **When** the participant scrolls through the page, **Then** the system displays and updates an accessible indicator of the participant's relative scroll position within that question list.
6. **Given** a participant chooses the Skip option for a question, **When** the option is selected, **Then** the question is marked complete for survey-flow purposes and the response is recorded with a skipped status.
7. **Given** a visitor selects the take-survey entry point before a survey has been published, **When** the survey application opens, **Then** the system displays a wait page with the expected launch date and does not allow the visitor to begin, answer, or submit the survey.

---

### User Story 2 - Learn About the Survey (Priority: P2)

A visitor reads the survey's background, purpose, scope, methodology summary, participation expectations, and privacy information before deciding whether to participate.

**Why this priority**: Clear context builds participant trust and helps users provide informed, accurate responses.

**Independent Test**: Can be fully tested by opening the background area as a visitor and confirming that all required informational sections are available and understandable.

**Acceptance Scenarios**:

1. **Given** a visitor opens the platform, **When** they select the background or about section, **Then** the system presents the survey purpose, scope, and participation information.
2. **Given** a visitor reaches the privacy information, **When** they review it, **Then** the system explains how submitted information is handled and what participation implies.

---

### User Story 3 - Browse Public Survey Information (Priority: P1)

A visitor browses the statically generated content website, which consists of a home page, an about page, and a contact page. The home and about pages provide approved survey background and any published findings; the contact page provides contact information. The website does not provide survey-taking or administration operations.

**Why this priority**: A small static public site provides durable, unauthenticated survey information while keeping interactive survey and administration capabilities in the authenticated application.

**Independent Test**: Can be fully tested by visiting the home, about, and contact pages without signing in and verifying that no survey-taking or administration operations are available.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor opens the content website, **When** they browse its navigation, **Then** they can access the statically generated home, about, and contact pages.
2. **Given** approved published findings are included in the public content, **When** a visitor opens the relevant static page, **Then** they can read those findings and their collection context without signing in.
3. **Given** a visitor wants to take the survey or administer it, **When** they select the relevant entry point, **Then** they are directed to the separate dynamic survey application.

---

### User Story 4 - Sign In and Participate (Priority: P1)

A survey participant uses OAuth2 social login to authenticate, receives a role-based participant identity, resumes authorized survey work, and submits a response through the protected survey-taking runtime. The participant's email address is the primary key for the account, so the same person is recognized across social identity sources such as LinkedIn and Google.

**Why this priority**: OAuth2 social login provides a persistent, secure identity while role assignments separate participants from administrators.

**Independent Test**: Can be fully tested by signing in through a configured social identity provider, confirming that the resulting MongoDB-backed identity is assigned the participant role, completing the survey, and preventing access to administrator features.

**Acceptance Scenarios**:

1. **Given** a visitor selects a configured social login, **When** OAuth2 authentication succeeds and the provider supplies a verified email, **Then** the system creates or retrieves the participant account using that email as its canonical key and begins an authorized survey session.
2. **Given** OAuth2 authentication fails or is cancelled, **When** the visitor returns to the survey runtime, **Then** the system provides an actionable error and does not create or authorize an account.
3. **Given** an authenticated participant attempts to open an administration route, **When** authorization is checked, **Then** the system denies access unless the account has an administrator role.

---

### User Story 5 - Administer Users (Priority: P1)

An authorized administrator signs in with a configured social identity provider and manages participant accounts and role assignments from the protected admin portal. Access to administration features requires an active administrator role stored in the database.

**Why this priority**: Basic user administration protects account operations and is required to maintain trusted access to the survey and administration runtime.

**Independent Test**: Can be fully tested by an administrator searching, viewing, changing a role, or disabling an account while MongoDB records the resulting account state.

**Acceptance Scenarios**:

1. **Given** an administrator opens user administration, **When** they search or select a user, **Then** the system displays authorized account and role information.
2. **Given** an administrator updates a user's role or access state, **When** the change is confirmed, **Then** the system persists the update in MongoDB and enforces it for subsequent sessions.

---

### User Story 6 - Configure Survey Questions (Priority: P1)

An authorized administrator creates, updates, reorders, activates, and retires questions through a question configuration engine in the admin panel. The question configuration engine provides a clear list view with an interactable row for each question and an additional graphical flow view that shows question connections beginning with the first question.

**Why this priority**: Centralized question configuration enables survey evolution without relying on source-code changes for ordinary questionnaire updates. The list and graphical views let administrators manage question details and understand the complete survey flow.

**Independent Test**: Can be fully tested by creating and publishing a question configuration, completing a matching participant survey, and confirming that the configuration is stored in MongoDB and controls the rendered questions.

**Acceptance Scenarios**:

1. **Given** an administrator opens question configuration, **When** they view the list, **Then** each question appears as a clear interactable row that exposes its configuration and editing actions.
2. **Given** an administrator creates or edits a question, **When** they validate the question, **Then** the system stores the draft in MongoDB.
3. **Given** a valid question configuration is published, **When** participants open the active survey, **Then** the system renders only applicable active questions.
4. **Given** an administrator retires a question, **When** the configuration is published, **Then** the system excludes it from new submissions while preserving historical submission meaning.
5. **Given** an administrator opens the graphical flow view, **When** the configured question flow is rendered, **Then** the system graphically connects each question in sequence beginning with the first question and represents optional questions with dotted connecting lines.
6. **Given** an administrator reorders questions in the graphical flow view, **When** the new order is saved and published, **Then** the question sequence is updated consistently across the list view and participant experience.
7. **Given** an administrator proposes a graph move that would place a branched question before or parallel to its branch root, **When** the proposed order is validated, **Then** the system prevents publication and identifies the graph conflict unless the administrator also updates the branch rules into a valid, unambiguous flow.
8. **Given** an administrator configures a question, **When** they add an optional informational block, **Then** the block is displayed below the question text and above the answer controls, with localized text and approved links or images.
9. **Given** an administrator adds answers to a supported choice-based question, **When** an existing central answer matches the required text, **Then** the administrator can select it for reuse instead of creating a duplicate.
10. **Given** an administrator creates or edits a question, **When** no suitable central answer exists, **Then** the administrator can create a new answer in the central store and assign it to the question.
11. **Given** an administrator opens the central answer store, **When** they view it, **Then** the system presents all answers in a clear list with interactable inline elements for editing, retiring, and reviewing usage.
12. **Given** an administrator has a valid unpublished survey draft, **When** they select preview, **Then** they can review the draft without publishing it, and the preview cannot accept or submit participant responses.
13. **Given** an administrator has a valid survey draft, **When** they publish it, **Then** it becomes available for participation according to its configured participation period; an unpublished draft is never live.

---

### User Story 7 - Review and Download Results (Priority: P1)

An authorized administrator views aggregated survey results and downloads result data or reports from the admin panel.

**Why this priority**: Controlled result access is a core administrative function and supports analysis, reporting, and evidence review.

**Independent Test**: Can be fully tested by an administrator viewing MongoDB-backed submissions through an aggregated results view and downloading a report containing the selected data.

**Acceptance Scenarios**:

1. **Given** finalized submissions exist, **When** an administrator opens results, **Then** the system displays aggregation summaries and collection context from MongoDB.
2. **Given** an administrator requests a download, **When** a supported export is selected and authorized, **Then** the system provides the requested result data while applying the configured privacy and export rules.

---

### User Story 8 - View and Understand Survey Results (Priority: P2)

A participant views published survey results in the authenticated dynamic survey application, or a public visitor reads approved published findings included as static content on the home or about page. Both audiences can understand the summary context without submitting a response.

**Why this priority**: Publishing results provides value to people who contribute context and supports broader learning across the software architecture community.

**Independent Test**: Can be fully tested by viewing published results as an authenticated participant and confirming approved static findings are readable to an unauthenticated public visitor on the home or about page.

**Acceptance Scenarios**:

1. **Given** published results are available, **When** an authenticated participant opens the results view or a public visitor opens the relevant static page, **Then** the system presents an understandable summary and the conditions under which the results were collected.
2. **Given** result categories are available in a published view, **When** an authorized viewer chooses a supported group or filter, **Then** the system updates the displayed results while clearly indicating the selected view and its limitations.

---

### User Story 9 - Build and Operate a Configurable Survey (Priority: P1)

An authorized administrator builds a complete survey from configurable question types and rules, while participants receive the configured flow with stable identifiers, accessibility, localization, and appropriate randomization.

**Why this priority**: The question engine is the core authoring and delivery mechanism for collecting consistent, reusable survey data.

**Independent Test**: Can be fully tested by creating a CSV or manually configured survey containing all supported question types and rules, publishing it, completing it as two randomized participants, and exporting the complete answer data.

**Acceptance Scenarios**:

1. **Given** an administrator selects a supported question type, **When** they configure text, validation, options, and placement, **Then** the system persists a valid question with a unique item ID and ready-to-preview configuration.
2. **Given** a participant enters the survey, **When** the participant session is created, **Then** the system assigns a non-user-facing random ID and applies the configured scale direction and option randomization consistently for that participant.
3. **Given** display, skip, and piping rules are configured, **When** prior answers change, **Then** the system updates the visible questions and subsequent text or response sets according to the rules.
4. **Given** response collection is locked, **When** an administrator attempts to change answer-affecting configuration, **Then** the system prevents changes that would invalidate or alter previously stored answers.
5. **Given** a participant answers mutually exclusive branches A or B, **When** they return to the branching question and change their selection to activate the other branch, **Then** the system removes or deactivates answers from the previously selected branch and stores only answers applicable to the newly selected branch.
6. **Given** a participant changes answers on a survey page, **When** they navigate within the page or switch answers for branch or display-rule changes, **Then** the system retrieves the applicable stored values from the current page's client-side cache without writing them to MongoDB until page navigation occurs.
7. **Given** a participant exits the survey or continues to another survey page, **When** page navigation occurs, **Then** the system persists all answers from the departing page to the database and clears that page's client-side answer cache before the next page is loaded.
8. **Given** a participant returns to a previously completed or departing survey page, **When** that page is loaded, **Then** the system restores the participant's answers from MongoDB and initializes a new client-side cache for that page only.
9. **Given** a participant answers a familiarity question at the main-answer level, **When** they do not choose a sub-answer, **Then** the system stores only the selected main answer and leaves sub-answer data empty.
10. **Given** a participant selects a familiarity sub-answer, **When** the sub-answer is selected, **Then** the system also selects and stores its parent main answer and stores no conflicting main or sub-answer.

---

### User Story 10 - View Survey Sponsors (Priority: P2)

A visitor sees the survey sponsors prominently beneath the public website hero image and can understand or follow sponsor-provided links when available.

**Why this priority**: Sponsor recognition communicates support for the survey and may lead visitors to sponsor information.

**Independent Test**: Can be fully tested by opening the public home page and confirming that the sponsor section appears directly below the hero and that each configured sponsor is accessible and readable.

**Acceptance Scenarios**:

1. **Given** the public website loads, **When** the visitor reaches the content immediately beneath the hero, **Then** the system displays the sponsor section and active sponsor entries.
2. **Given** a sponsor provides a logo and optional link, **When** the visitor activates the sponsor entry, **Then** the system opens the configured sponsor destination in an accessible manner.
3. **Given** a sponsor entry does not have a link or is text-only, **When** the visitor views it, **Then** the system presents the sponsor name and any approved image or description without implying an action.

---

### User Story 11 - Switch the Website Language (Priority: P1)

A visitor or participant selects a supported language and receives the complete public or protected experience in that language from a single modular language file.

**Why this priority**: A consistent, reusable localization module enables the project to support many languages without duplicating or restructuring the website.

**Independent Test**: Can be fully tested by enabling two languages, switching locale, and confirming that navigation, survey content, results, forms, validation messages, and accessibility text come from the corresponding language file.

**Acceptance Scenarios**:

1. **Given** a locale file exists for a supported language, **When** a visitor selects that language, **Then** the system applies its text across applicable public and protected pages.
2. **Given** a new language file is added, **When** all required keys are present, **Then** the system makes the language available without source changes to page components.
3. **Given** a locale key is missing or unavailable, **When** the page renders, **Then** the system reports or records the gap and uses an explicitly configured fallback without leaking untranslated placeholders.
4. **Given** a supported language uses right-to-left layout, **When** that locale is selected, **Then** the system applies corresponding text direction and mirrored reading behavior without changing meaning or functionality.

---

### User Story 12 - Manage Profile and Survey History (Priority: P1)

An authenticated participant can review their profile, open their own completed survey responses, and permanently delete their profile when they no longer want an account.

**Why this priority**: Participants need control over their account and a private way to revisit their previous submissions.

**Independent Test**: Can be fully tested by signing in, opening the profile, following a completed-survey link, confirming another participant's result is inaccessible, and deleting the account.

**Acceptance Scenarios**:

1. **Given** a visitor signs in through a configured social provider with a verified email, **When** no account exists for that identity or verified email, **Then** the system creates a participant account in MongoDB and establishes an authenticated session.
2. **Given** a returning participant signs in with a linked social identity, **When** authentication succeeds, **Then** the participant is returned to the existing account rather than receiving a duplicate account.
3. **Given** an authenticated participant opens their profile, **When** they have completed surveys, **Then** the system lists those surveys and provides a link to view each participant-owned submission.
4. **Given** a participant opens a completed-survey link, **When** the submission belongs to their account, **Then** the system displays their submitted responses; a different participant's submission is not accessible.
5. **Given** a participant confirms permanent profile deletion, **When** the deletion succeeds, **Then** the account, linked social identities, and active sign-in sessions are removed, completed submissions and their account-derived identifiers are unlinked while retained anonymously, and the deleted account can no longer access profile or survey data.
6. **Given** social sign-in is cancelled, fails, or does not provide a verified email, **When** the visitor returns to the application, **Then** no account or authenticated session is created and an actionable message is shown.

---

### Edge Cases

- A participant closes or loses connectivity during the survey and attempts to resume or submit from another session.
- A participant attempts to submit the same response more than once.
- A survey is closed or not yet open for participation.
- A survey has no published version, or its expected launch date has not been announced.
- An administrator previews an unpublished survey and must not make it available to participants inadvertently.
- A participant submits incomplete or conflicting required responses.
- A participant selects Skip for a required or optional question and later reviews or edits the response.
- Results are not yet published or include too few responses to display responsibly.
- Account registration or sign-in fails because the MongoDB repository is unavailable or credentials are rejected.
- A participant requests password recovery or attempts to access another participant's account.
- Survey content or published results are opened on assistive technology or small-screen devices.
- OAuth2 sign-in is unavailable, cancelled, or rejected by a social provider.
- A social provider identity has conflicting account details or is not authorized for a protected route.
- An administrator role is removed while an existing session remains active.
- A social provider returns an unverified email, no stable identity, or an identity already linked to another account.
- A participant attempts to open another participant's profile or completed-survey result.
- Profile deletion is retried after a partial service failure or while the participant has multiple active sessions.
- A participant deletes their profile after completing a survey; retained responses must no longer identify or link to the deleted account.
- MongoDB data is unavailable during user administration, question configuration, or result export.
- Randomized scale direction or response-option order must remain stable within an active participant session.
- Exclusive multiselect options conflict with another selected option or open-text details are incomplete.
- A participant changes mutually exclusive branch answers and returns to the branching point before navigating away from the page.
- A participant exits or continues to another survey page before page-level in-memory answers are persisted.
- Display or skip rules reference an answer, question, or response option that was deleted or changed.
- CSV question import contains missing IDs, unsupported types, invalid validation, or conflicting answer options.
- An administrator attempts to edit answer-affecting configuration after the survey database has been locked.
- A requested locale is incomplete or an accessibility requirement cannot be met for a localized asset.
- A language is added or updated without corresponding changes to the locale configuration or approved review.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST present survey background, purpose, scope, participation guidance, and privacy information before or during participation.
- **FR-002**: The system MUST display only the survey questions that apply to the participant's selected context and remain within an active survey period.
- **FR-003**: The system MUST support text, choice, multi-choice, numeric, and optional open-ended survey responses where defined by the survey.
- **FR-004**: The system MUST validate required and format-specific responses and identify the specific unresolved questions before submission.
- **FR-005**: The system MUST allow participants to review and return to any question to edit all entered responses before final submission.
- **FR-005a**: While the survey is in progress, the system MUST display the applicable survey categories at the top of each survey page and update their visual progress state as the participant answers questions and moves through pages.
- **FR-005b**: On each survey page, the system MUST display the questions in a clear list and provide an accessible indicator of the participant's relative scroll position within that question list.
- **FR-005c**: Every question MUST provide a visible Skip option that marks the question complete in the participant flow without requiring an answer.
- **FR-005d**: Selecting Skip MUST record the question's response status as skipped and MUST preserve that status with the participant random ID and item ID so administrators can exclude skipped questions from result aggregation and exports.
- **FR-006**: The system MUST record a participant's final survey submission once and provide an acknowledgement of successful submission.
- **FR-006a**: For each submitted question response, the final submission MUST store the published prompt text alongside the response. For option-based answers, it MUST also store the selected plaintext label alongside each option ID. Familiarity submissions MUST store plaintext labels for both the main answer and any selected follow-up.
- **FR-006b**: Before recording a submission, the server MUST validate responses and conditional visibility against the published question configuration, reject unknown or invalid answers, and enforce the survey's participation period.
- **FR-007**: The system MUST prevent duplicate submissions unless the survey explicitly authorizes a participant to revise or resubmit.
- **FR-008**: The system MUST preserve entered responses for recovery after an interruption when the participant resumes in the same available session.
- **FR-009**: The system MUST present published survey results with collection context, effective date, and applicable sample limitations.
- **FR-010**: The system MUST support a public or participant-accessible results view without requiring submission of a new response.
- **FR-011**: The system MUST aggregate responses only into published views that protect individual participant privacy.
- **FR-012**: The system MUST prevent unpublished, incomplete, or insufficiently sized result groups from being displayed publicly.
- **FR-013**: The system MUST distinguish active, closed, forthcoming, and unpublished survey states with appropriate participant-facing messages.
- **FR-014**: The system MUST provide usable navigation for assistive technologies and small-screen devices.
- **FR-015**: The system MUST maintain an audit trail of survey configuration changes and final submission counts without exposing participant responses publicly.
- **FR-016**: The system MUST make survey and results content available in a format understandable to non-technical stakeholders.
- **FR-017**: The dynamic survey application MUST require successful authentication through a configured OAuth2-compatible social identity provider before granting access to the participant survey portal or admin portal.
- **FR-018**: The system MUST resolve a returning participant's verified social identity to the existing account and restore access to authorized survey work.
- **FR-019**: The system MUST store account identity and role data in MongoDB, use verified email as the canonical account key across providers, and prevent duplicate accounts for the same verified email.
- **FR-020**: The implementation stack MUST use the latest stable version of SvelteKit available when development begins.
- **FR-021**: The user interface MUST use the following project color palette consistently:
  - Pure white: `#FFFFFF` for the pure-white role
  - Primary: `#1F2833`
  - Secondary: `#0B0C10`
  - Tertiary: `#66FCF1`
  - Accent: `#C5C6C7`
  - Headings: `#66FCF1`
  - Body text: `#C5C6C7`
  - Interactive hover state: `#45A29E`
- **FR-022**: The system MUST provide two distinct experiences: a statically generated public content website and a fully dynamic survey application.
- **FR-022a**: The public content website MUST consist of a home page, an about page, and a contact page, be statically generated, and be accessible without authentication. It MAY include approved published survey findings as static content.
- **FR-023**: Survey participation and all administration features MUST run through the separate dynamic survey application and MUST NOT be available through the public content website.
- **FR-024**: The dynamic survey application MUST require OAuth2-compatible social login for access to both the participant survey portal and the admin portal.
- **FR-025**: The system MUST assign and enforce roles stored in MongoDB for protected routes. An authenticated participant account MUST receive participant access, and access to the admin portal MUST additionally require an active administrator role.
- **FR-026**: Administrators MUST be able to view and manage basic user accounts and role assignments from the admin panel.
- **FR-027**: Administrators MUST be able to create, edit, validate, reorder, activate, and retire survey questions through a configuration engine.
- **FR-028**: Administrators MUST be able to view aggregated results and download authorized result exports from the admin panel.
- **FR-029**: User administration, question configuration, and result storage and export metadata MUST be backed by MongoDB.
- **FR-030**: A participant MUST NOT access administration routes or data unless authorization confirms an administrator role.
- **FR-031**: The question engine MUST support directions, scale, multiselect, single select, essay, short text, and familiarity question types.
- **FR-031a**: Familiarity questions MUST use the same built-in three mutually exclusive main answers: "Never heard of it," "Heard of it," and "Used it." Administrators MUST NOT need to configure response options for this question type. Selecting a main answer without a follow-up MUST store that main answer and no follow-up.
- **FR-031b**: The "Never heard of it" and "Heard of it" answers MUST each show "Not interested" and "Interested"; "Used it" MUST show "Positive experience" and "Negative experience." Selecting a follow-up MUST store it with its parent main answer and MUST NOT retain a follow-up that belongs to a different main answer.
- **FR-032**: Directions MUST display localized informational text without collecting a participant response.
- **FR-032a**: Each question MAY include a small optional informational block displayed below the question text and above the answer controls.
- **FR-032b**: An informational block MUST support localized text, accessible links, and embedded approved images, with no required participant response.
- **FR-033**: Scale questions MUST support configurable minimum and maximum values and optional labels for each value.
- **FR-034**: Scale questions MUST support random participant assignment to forward or backward scale direction so labels remain consistently ordered for that participant.
- **FR-035**: Multiselect questions MUST support display randomization, anchored bottom options, exclusive options, maximum limit of selectable answers, and open-text detail associated with a selected option.
- **FR-036**: Single-select questions MUST support display randomization and anchored bottom options.
- **FR-037**: Essay questions MUST provide a large text response area.
- **FR-038**: Short-text questions MUST provide a small text response area with configurable numeric-only, character-limit, format, and submission-format validation.
- **FR-039**: The system MUST assign every participant a random participant ID and every survey item and response option a persistent item ID or option ID that does not change upon editing. Deleted question IDs and response-option IDs MUST remain retired and MUST NOT be reused for subsequently created questions or options.
- **FR-040**: Administrators MUST be able to mark survey items required.
- **FR-041**: Administrators MUST be able to move questions before or after another selected question. The system MUST validate every proposed move against the configured question graph and MUST prevent or clearly require remediation for moves that place a branched question before or in parallel with its branch root, unless the move also updates the graph rules into a valid, unambiguous flow.
- **FR-042**: The question engine MUST support display rules and skip rules based on configured prior-answer conditions.
- **FR-043**: Administrators MUST be able to edit question text, question type, and response options after creation and add or delete response options.
- **FR-043a**: The admin panel MUST provide a centralized answer store for reusable localized answer text and persistent answer IDs.
- **FR-043b**: When configuring a choice-based question, administrators MUST be able to search and reuse central answers or create and immediately assign a new central answer.
- **FR-043c**: The central answer store MUST provide a list view with interactable inline controls for viewing, editing, retiring, and identifying where each answer is used.
- **FR-044**: Administrators MUST be able to delete questions or response options while preserving the meaning and integrity of existing submissions. Deleted question IDs and response-option IDs MUST remain retired and MUST NOT be reassigned to later-created questions or options.
- **FR-045**: Administrators MUST be able to bulk upload survey questions and options through CSV files.
- **FR-046**: Administrators MUST be able to export all survey answers, including complete response detail, in an authorized export format.
- **FR-047**: Administrators MUST be able to lock the answer database against answer-affecting configuration changes after collection begins or at a configured lock point.
- **FR-048**: The system MUST support localized survey text, instructions, question content, response options, results, marketing material, newsletters, and branding labels.
- **FR-049**: Public and survey-facing material MUST meet ADA and the strictest applicable worldwide accessibility guidelines.
- **FR-050**: The question engine MUST support piping selected options or answer values into subsequent question text or subsequent response sets.
- **FR-051**: Administrators MUST be able to download complete survey data as an Excel document.
- **FR-052**: The public content website MUST display a sponsor section immediately below the hero image.
- **FR-053**: The sponsor section MUST support approved sponsor names, localized text or descriptions, and accessible logo assets.
- **FR-054**: Each sponsor entry MUST support an optional configured destination link and MUST preserve an accessible text name when the entry is graphic-only.
- **FR-055**: Sponsor content MUST use the project's color palette and meet the same accessibility requirements as all public-facing and survey-facing material.
- **FR-056**: Each supported language MUST be defined in a single self-contained locale file containing all user-facing text for that language.
- **FR-057**: Website code MUST reference stable localization keys rather than embedding translated strings in individual components or pages.
- **FR-058**: Adding or updating a language MUST require changes only to that language's locale file and approved locale configuration, not duplicated changes across page components.
- **FR-059**: The system MUST provide a visible locale selector in applicable public and protected experiences.
- **FR-060**: The system MUST preserve the selected locale for navigation and participant sessions, where applicable.
- **FR-061**: Locale files MUST use the same key structure and MUST be automatically validated for missing, duplicate, or unused keys.
- **FR-062**: Missing translated content MUST use an explicitly configured fallback locale and MUST be identified by a localization validation report.
- **FR-063**: The system MUST support locale-specific formatting for dates, numbers, and text direction, including right-to-left languages.
- **FR-064**: Localized output MUST include accessibility text, labels, validation messages, navigation, forms, survey content, results, marketing content, newsletters, and sponsor content.
- **FR-065**: A survey MUST be explicitly published before it can go live or accept participant responses. Previewing an unpublished survey MUST NOT publish it or make it available through the participant entry point.
- **FR-066**: When a visitor selects the take-survey entry point and no survey has been published, the system MUST display a wait page instead of the survey-taking flow. The wait page MUST show the configured expected launch date; if no date has been announced, it MUST clearly state that the date has not been announced.
- **FR-067**: The unpublished-survey wait state MUST prevent survey participation, including starting a participant session, answering questions, and submitting responses.
- **FR-068**: An authorized administrator MUST be able to preview a valid unpublished survey draft without publishing it. The preview MUST be clearly distinguished from participant mode and MUST NOT record participant responses or submissions.
- **FR-069**: When a visitor successfully authenticates through a configured social provider using a verified email, the system MUST create or retrieve the corresponding MongoDB account, assign participant access to a new account, and establish an authenticated session.
- **FR-070**: The system MUST provide an authenticated participant profile that lists their completed surveys and links to their own submitted responses.
- **FR-071**: The system MUST prevent participants from viewing another account's profile or completed survey responses.
- **FR-072**: The system MUST require explicit confirmation before permanent profile deletion. On success, it MUST remove the account and its linked social identities and active sign-in sessions, delete the account's in-progress participant sessions, and remove account associations and account-derived identifiers from completed submissions while retaining those submissions anonymously.
- **FR-073**: After profile deletion, all existing sign-in sessions for that account MUST be invalidated, and the deleted account MUST no longer be able to access profile or participant survey data.

### Key Entities *(include if feature involves data)*

- **Survey**: A questionnaire with draft or published state, including title, background, instructions, expected launch date, participation period, status, and privacy notice. Only a published survey can go live for participant responses.
- **Question**: A survey item with a unique item ID, localized text, type, validation, required state, display position, display or skip rules, and publication state.
- **Response Option**: A localized selectable answer assignment for a question, with a unique option ID, display position, anchoring behavior, exclusivity, open-text behavior, and optional piped use.
- **Participant Session**: A participant's in-progress interaction with a survey, including temporary responses and recovery state.
- **Submission**: A participant's final set of responses, submission time, and deduplication or revision state; an account association supports private result history and can be removed to retain anonymous results after profile deletion.
- **Published Result**: An aggregated, reviewable representation of submissions, including context, collection period, and privacy safeguards.
- **Account**: A registered participant's persistent identity, including verified email, linked social identities, role assignments, account state, and participation settings.
- **Profile**: The private participant-facing view of account details and links to that account's completed survey submissions.
- **Role**: An authorization classification assigned to an account, including participant and administrator permissions.
- **Social Identity**: The provider-issued OAuth2 identity information used to authenticate and link an account.
- **Question Configuration**: A versioned MongoDB record controlling question text, response type, validation, applicability, display order, and publication state.
- **Result Export**: An authorized generated or downloadable result artifact, including format, filters, export time, administrator identity, and privacy scope.
- **Participant Randomization**: The assigned random participant ID and stable scale-direction or option-order assignments used throughout an active participant session.
- **Survey Rule**: A display, skip, or piping condition referencing prior questions and selected response options.
- **Localization**: A locale-specific version of survey text, results, marketing material, newsletters, and branding content.
- **Answer Lock**: A configured immutable collection state that prevents answer-affecting survey configuration changes.
- **Sponsor**: A public survey sponsor record containing localized name, approved logo or text branding, optional destination link, display order, and active state.
- **Locale File**: A single self-contained language resource containing the complete key-value translation set for one supported language and its locale formatting metadata.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of participants can complete and submit the active survey on their first attempt without operator assistance.
- **SC-002**: Participants can find survey purpose, background, and privacy information within two navigational actions.
- **SC-003**: 95% of valid submissions are acknowledged successfully and recorded exactly once.
- **SC-004**: In-progress responses remain recoverable for at least 24 hours in a participant's available session.
- **SC-005**: Published results are available to visitors within three navigational actions and include collection context and limitations.
- **SC-006**: 90% of tested participants understand the meaning of a published result without requiring technical assistance.
- **SC-007**: No participant-level response is exposed through public results, and all insufficient or sensitive result groups remain withheld.
- **SC-008**: Core survey and results journeys pass accessibility review for keyboard use, screen-reader navigation, and mobile viewport use.
- **SC-009**: At least 90% of participants who attempt social sign-in can authenticate and resume authorized survey work successfully.
- **SC-010**: No duplicate accounts are created for registered participants, and all account-related errors are handled gracefully.
- **SC-011**: Public visitors can reach survey background and published results without authentication in at least 95% of tested sessions.
- **SC-012**: OAuth2 sign-in success and denial scenarios complete without exposing protected account or administration data.
- **SC-013**: 100% of participant attempts to access administrator-only routes are denied unless the account has an active administrator role.
- **SC-014**: Administrators can complete user role updates, question publication, and authorized result exports through MongoDB-backed workflows in a single session.
- **SC-015**: An administrator can configure every supported question type, including randomization and validation, in a single survey draft and publish it without source-code changes.
- **SC-016**: 100% of active participants receive a stable random scale direction or response ordering for the duration of their survey session.
- **SC-017**: Display, skip, and piping rules produce the expected question flow in at least 99% of tested branch combinations.
- **SC-018**: Complete answer exports and Excel downloads include participant random IDs, survey item IDs, response option IDs, plaintext option labels, and all submitted response detail.
- **SC-019**: Published localized survey and results content passes the applicable ADA and strictest selected worldwide accessibility review for each supported locale.
- **SC-020**: Answer-affecting configuration changes are blocked 100% of the time while the answer database is locked.
- **SC-021**: In at least 95% of tested public desktop and mobile sessions, the sponsor section appears immediately beneath the hero and every active sponsor entry has readable text or an accessible image alternative.
- **SC-022**: Sponsor entries are accessible and readable, with 100% compliance to the configured display order and active state.
- **SC-023**: Sponsor logos and text branding are displayed correctly, and destination links, when available, open as configured.
- **SC-024**: Adding a supported language requires only one locale file and locale registration, with no component-level duplicate translation text.
- **SC-025**: 100% of locale keys used by the public and protected experiences exist in the reference locale and are reported for any missing fallback in a language file.
- **SC-026**: At least 95% of participants can select, see, and retain a supported language across the survey flow on the first attempt.
- **SC-027**: Right-to-left locales render correctly across navigation, forms, survey questions, results, and sponsor content without overlapping or inaccessible controls.
- **SC-028**: Every successful first-time social sign-in with a verified email creates exactly one participant account, and repeat sign-ins resolve to that same account.
- **SC-029**: 100% of completed surveys linked to an account are listed on that participant's profile and open the correct submission.
- **SC-030**: 100% of attempts to access another participant's profile or survey responses are denied.
- **SC-031**: After confirmed profile deletion, no account, linked social identity, or active session remains, and retained completed submissions contain neither an account link nor account-derived identifiers.

## Assumptions

- Survey participation requires social sign-in through a configured provider; the public content website remains accessible without authentication.
- The platform is initially public-facing and serves one active survey at a time.
- Survey questions, answer choices, publication schedules, and result definitions are approved external survey content rather than specified by this request.
- Participants have a private profile for account management and access to their own completed survey responses; profiles and individual responses are never publicly accessible.
- Completed submissions are retained anonymously after profile deletion, while identity, login, and profile access are permanently removed.
- In-progress response recovery depends on browser or participant-session continuity and does not override privacy or consent requirements.
- Social identity providers authenticate participants; the application does not provide guest survey access or local password registration.
- Google and LinkedIn are supported when their social sign-in credentials are configured; additional providers are outside this specification.
- Accounts are stored in MongoDB and linked to verified provider identities; provider credentials are not stored by the application.
- The implementation stack MUST use the latest stable version of SvelteKit available when development begins.
- The interface visual palette is fixed by the project values: primary `#1F2833`, secondary `#0B0C10`, tertiary `#66FCF1`, accent `#C5C6C7`, pure white `#FFFFFF`, heading `#66FCF1`, text `#C5C6C7`, and hover `#45A29E`.
- The public content website consists of statically generated home, about, and contact pages for unauthenticated informational browsing and does not expose protected survey or admin operations. Approved published findings included on those pages are static content, not live survey or administration views.
- OAuth2 social providers supply authentication, while MongoDB stores linked account and role state for authorization decisions.
- Authenticated accounts receive participant access; admin portal authorization additionally requires an active administrator role stored in MongoDB.
- Question text, option labels, survey rules, locale content, and answer exports remain administrator-configurable within the protected runtime.
- Randomized scale directions and response option orders are assigned consistently to a participant rather than changing on every page refresh.
- CSV bulk import validates and reports invalid question or option records without partially corrupting the active survey configuration.

- Sponsor names, descriptions, logos, links, display order, and active state are administrator-configurable approved content.

- Each language is maintained in one locale file, while dynamic survey and sponsor translations are stored in MongoDB using stable localization keys or locale-specific fields.
- A reference locale and a fallback locale are designated before new language files are enabled.
- Locale files contain approved translations and formatting metadata; untranslated content is not published silently.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor opens the content website, **When** they browse its navigation, **Then** they can access the statically generated home, about, and contact pages.
2. **Given** approved published findings are included in the public content, **When** a visitor opens the relevant static page, **Then** they can read those findings and their collection context without signing in.
3. **Given** a visitor wants to take the survey or administer it, **When** they select the relevant entry point, **Then** they are directed to the separate dynamic survey application.

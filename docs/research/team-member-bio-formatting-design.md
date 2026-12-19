# Team Member Bio Formatting Design

## Goal

Allow team-member bios to express paragraphs, line breaks, unordered lists, and ordered lists while retaining the existing textarea editor, MongoDB string field, API contract, and reusable `TeamMemberCard` component.

## Decision

Keep `TeamMember.bio` as a plain string and define a deliberately small, dependency-free format:

- blank lines delimit paragraphs;
- non-list newlines render as line breaks within a paragraph;
- contiguous lines beginning with `-`, `*`, or `+` followed by whitespace render as an unordered list;
- contiguous lines beginning with a number, a period, and whitespace render as an ordered list;
- empty bios continue to show the existing fallback text;
- all other content is literal text, including HTML-looking strings.

The initial format does not support links, emphasis, headings, images, raw HTML, or arbitrary Markdown.

## Architecture and data flow

`TeamMemberCard.svelte` will contain a pure parser that converts the bio string into typed blocks: paragraphs with line arrays, unordered lists with item arrays, and ordered lists with item arrays. The component will render those blocks with normal Svelte text expressions and semantic `<p>`, `<ul>`, `<ol>`, and `<br>` elements. It will not use `{@html}` or a client-side HTML sanitizer.

The admin form continues to submit `{ name, bio, accountId? }` unchanged. A short help hint near the textarea documents blank lines, bullet prefixes, and numbered prefixes. Existing API and database records remain valid without migration.

## Parsing semantics

Normalize CRLF and CR input to LF. Read lines in order and group contiguous content:

1. Blank lines terminate the current paragraph or list.
2. A list item starts a list block. Consecutive items of the same list type join that block.
3. Switching between list types or ordinary text terminates the current block.
4. Ordinary lines join the current paragraph; the renderer inserts `<br>` between those lines.
5. List marker prefixes are removed from rendered item text; item content is otherwise unchanged.

This is intentionally not a general Markdown implementation. Ambiguous text remains ordinary text unless it matches the explicit line-start grammar.

## Accessibility and security

Semantic lists preserve list structure for assistive technology. Normal Svelte interpolation escapes user-provided text, so attempted tags such as `<script>` remain visible text and cannot become markup. No raw HTML sink is introduced.

## Testing

Extend `TeamMemberCard.test.ts` to verify:

- legacy plain bios render unchanged;
- multiline text renders a line break;
- unordered and ordered lists render the correct semantic elements and item text;
- mixed paragraphs and lists preserve block order;
- HTML-looking input is rendered as text rather than interpreted markup;
- an empty bio still renders the fallback.

Add or update `TeamMemberForm` assertions only if the help hint is covered by existing component tests. Run the focused card/form tests, the existing team-client tests, and `pnpm check` after implementation.

## Alternatives rejected

- **Full Markdown plus sanitization:** supports more syntax but adds parser and sanitizer dependencies and an HTML rendering boundary for a requirement currently limited to line breaks and lists.
- **Rich-text editor with structured JSON:** offers the best authoring experience for extensive formatting, but changes storage shape and introduces editor, persistence, migration, and accessibility work disproportionate to this bio field.

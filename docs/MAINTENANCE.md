# SMITAA Pulse | Maintenance guide

[Presenter workflow](PRESENTER.md) · [Setup and configuration](../README.md) · [Release instructions](../AGENTS.md)

## Architecture

The Vinext app uses a Cloudflare Worker and D1 database. The public root and /admin share app/page.tsx. The URL parameter ?join=live selects the permanent attendee view. Admin controls depend on server authorisation. app/admin-ui.tsx contains sign-in, the three tabs, preview, account, session dialogs and aggregate CSV output. app/page.tsx owns the question editor, projector controls, QR download, charts and phone polling. app/shared.ts holds the default questions and common option labels. app/globals.css contains responsive styling.

### Database vocabulary

| Table | Purpose and invariants |
|---|---|
| surveys | Editable definitions. One ID per library survey. Content lives in JSON. |
| audiences | One teaching session per row. A partial unique index permits one row with a null ended timestamp. The day is a local YYYY-MM-DD label. The practice flag is 0 or 1. |
| sessions | Historical table name for a chapter run. Carries a copy of the survey JSON plus optional audience and survey IDs. The pair is unique for new runs. |
| votes | One row per run and browser identifier. The answers array uses zero-based choice indexes in question order. The composite primary key prevents duplicates. |
| admin_checks | Server-side challenge and verification state. See app/api/verification.ts. Never export these rows into documentation. |

Session creation uses a single D1 batch. A conditional insert claims the active audience. An insert-select copies each survey to a fresh run with a random ID only if that claim succeeded. A run can move from ready to live to closed. Start requires the active audience and no other live run. Voting checks live status inside the insert, so a late request cannot move to another group. Ending an audience requires no live run. Ended groups retain all snapshots. Unused runs are hidden and cannot be reopened.

The JSON shape includes chapter, title, prompt, qs and optional takeaway. Each question has title, body and a. B and C are shared code constants. Keep their semantics and order stable. If options change, introduce a versioned schema and snapshot all labels. Decode old versions using the original labels. Editing an existing template never changes an existing run.

## Server contract

POST /api with JSON and the x-pulse header set to 1. The header is a request-format check. Hosted identity and verification enforce access. A login or verify response directs the client back through authentication.

| Actions | Behaviour |
|---|---|
| join, vote | Public. Join with id live and a browser identifier. Vote with the returned run ID and an answer for every question. No audience endpoint returns results. Earlier direct run links remain scoped to their run. |
| security, sendCode, verifyCode, logout | Presenter identity required. Hosting secrets control test mode and delivery. |
| read | Without an ID, initialise the library and return dashboard state. With a run ID, return the saved survey and response count. Counts by answer are computed after closing. |
| history | Return groups, surveys and runs. Set data.results to true to aggregate closed votes by run, question and choice with SQLite json_each. |
| create, edit | Write a survey definition. Edit uses a survey ID. |
| begin, end | Begin accepts name, day and practice inside data. End uses an audience ID. |
| start, close | Use the immutable run ID. Close is final. |

The phone and live presenter check approximately every 2.5 seconds while visible. Sessions refreshes approximately every six seconds. Results loads on entry. Practice filtering occurs in the authenticated UI. The overview CSV uses the filtered records. Per-run CSV uses the selected chart. Never log verification data, voter IDs or raw responses to the public repository.

## Migration and recovery

Apply drizzle files in lexical order exactly once per database. Never edit an applied file. 0002_teaching.sql adds tables, indexes and two nullable columns. No existing response data is rewritten. At first authenticated read or history, if the library is empty, the handler imports distinct existing JSON definitions and fills missing Chapter 1 and 2 defaults. On authenticated dashboard entry, Chapters 3, 4 and 5 are also added to already populated libraries. Their stable template keys prevent repeated inserts and preserve edits. A matching pre-existing question set is skipped. New definitions are copied only to future sessions. The import preserves original run keys. Ready legacy definitions appear in Surveys. Closed legacy runs appear under Earlier surveys. An earlier live vote must be closed before creating a group.

Before a release, check for a live class, retain the current release ID and take a restorable database backup through authorised hosting controls when available. A CSV is an aggregate report and cannot restore the database. Use schema-compatible rollback only. Older code may ignore audience boundaries. Prefer a forward fix when new sessions exist. Never delete votes to clear a stuck session. Close the live chapter through the presenter screen, then end the audience. If the database and UI disagree, inspect the active audience and live run before repairing anything.

## Regression and release checklist

1. Run the setup and checks in README.md. tests/admin.mjs exercises presenter gates and mocked delivery. tests/legacy.mjs verifies import and old results. tests/room.mjs covers two audiences, practice, late votes, duplicate submissions, snapshot edits and single-live constraints. tests/screens.mjs checks server-rendered markup and CSV. Tests use Node SQLite and React in isolation. They do not replace a hosted browser rehearsal.
2. Rehearse on local D1 with separate presenter and audience tabs. Verify the waiting page, both chapters, confirmation after voting, no results on the phone and a fresh count in a second group. Check narrow phone and projector widths. Try the downloaded QR and CSV. Verify zero responses, practice exclusion, historical results, account sign-out and reload during voting.
3. Compare GitHub main against the current Sites checkout. Preserve the private hosting ID only in Sites. Commit tested changes, migrations and documentation together. Verify the remote tree, then save and deploy the matching Sites application. Keep the existing public audience policy and presenter gate. Verify deployment status and perform a practice session outside class hours.
4. For future enhancements, update the presenter guide for changed workflows and add a regression test for each data invariant. At larger scale, paginate history and aggregate only the selected groups. Today the authenticated history endpoint loads the entire history. If access must be limited to a particular class, add admission controls before using the permanent QR for confidential sessions.

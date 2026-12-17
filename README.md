# SMITAA Pulse

Run live chapter reflections with a QR code. The presenter starts voting, monitors the response count, and closes voting to reveal a chart for each question. Attendees can join before the start. All chapters use one audience link. Results are stored separately for each session.

[Presenter guide](docs/PRESENTER.md) · [Maintenance guide](docs/MAINTENANCE.md) · [Admin dashboard](https://smitaa-pulse.praba.chatgpt.site/admin)

## Present a session

1. In **Surveys**, preview or edit your reusable chapter questions.
2. In **Sessions**, select **New session**, enter a name, confirm the date and choose whether this is a rehearsal. Every chapter starts with zero votes.
3. Show **Audience QR** once. Select **Open survey** and **Start survey** for each chapter. Close voting to reveal results.
4. Select **End session** after class. Create a separate session for the next audience. The previous results remain in **Results**.

The three choices measure reinforcement, increased conscious awareness, and new knowledge. The app uses a browser identifier to limit repeat submissions per session. Switching browsers or clearing storage can allow another response.

## Local development

Use Node.js 24 and npm. For a fresh database only, run the following from the repository root:

```sh
npm ci
npx tsc --noEmit
npm run build
for file in drizzle/*.sql; do
  node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file "$file" || exit 1
done
for file in tests/*.mjs; do node "$file" || exit 1; done
npm run dev
```

For existing databases, replace the migration loop with only unapplied files in filename order. Open the local URL and use **Open audience view** in the expanded QR dialog to test in a second tab. Development mode grants presenter access locally. Keep the development server private.

## Source and deployment

- `app/page.tsx` implements presenter and attendee views. `app/shared.ts` supplies the initial survey and reflection choices.
- `app/api/route.ts` enforces presenter permissions, session state and voting. `drizzle/` holds the Cloudflare D1 schema.
- Production requires the Sites identity layer, D1 binding `DB`, and a server-side secret named `PRESENTER_EMAIL`. Only trust identity headers supplied by the hosting platform.
- The GitHub hosting manifest uses a placeholder. Keep the existing project's real ID in its Sites checkout. Runtime data and secrets are managed separately.

GitHub tracks the code history. Publishing a Sites release is a separate step. See [AGENTS.md](AGENTS.md) for the change workflow.

## Admin workspace

Visit /admin as the configured presenter. The three tabs manage reusable surveys, named sessions and results. Account opens as a dialog. Completed results have an aggregate CSV download.

The hosting identity check always applies in production. The extra verification screen activates when both delivery services and both destinations are configured. When delivery is pending, setting a private four-digit ADMIN_TEST_PIN with both destination settings enables test mode after presenter sign-in. This mode never sends messages. Omit the test PIN and delivery configuration to use only the original presenter sign-in. Remove the test PIN before enabling real delivery. Check Account for the configuration status.

Use private Sites environment settings for ADMIN_EMAIL, ADMIN_MOBILE (international format), RESEND_API_KEY, RESEND_FROM, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM. Use authorised senders. Never commit actual values. Redeploy after configuration. Both providers must accept the same code, which can be used once in the requesting browser. Codes expire after five minutes and five failed attempts. Resend is limited to once per minute. Successful verification lasts up to eight hours while the presenter remains signed in.

## Version 9

Presenters can export and permanently delete ended sessions in **Sessions → Past sessions**. See the [presenter guide](docs/PRESENTER.md#delete-past-sessions).

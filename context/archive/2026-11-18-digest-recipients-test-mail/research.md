---
date: 2026-11-18T20:45:00+01:00
researcher: Claude (autonomous run 2026-11-18-silent-fallbacks-s09, research step)
git_commit: 25b1044d2bd09bf9445d74e70115ad66fa64d324
branch: feat/digest-recipients-test-mail
repository: ai-digest
topic: "S-09 digest-recipients-test-mail: stored digest recipients, how send reads them, the test-mail transport, caps, words, rollback, UI"
tags: [research, settings, send, smtp, portal, deploy, s-09]
status: complete
last_updated: 2026-11-18
last_updated_by: Claude (autonomous run, research step)
---

# Research: digest recipients set in the portal, and a test mail

**Date**: 2026-11-18T20:45:00+01:00 · **Git Commit**: `25b1044` · **Branch**: `feat/digest-recipients-test-mail`

## Research Question

From `change.md` (scope, decisions 1–8, open unknowns) and the step prompt: (a) which transport the test mail uses;
(b) how `send` gets the stored list (one effective read, one mail vs one per address, `MAIL_TO` fallback, store fault
word and alarm, `notify-failure`/`check-mail` unchanged); (c) caps, validation, journal words, backup meta, no address
logged; (d) whether filters-prompts-model follow-ups 11 and 13 fold in; plus rollback proof without a migration, the
design binding and a coarse phase cut. Answers are anchored on file + symbol (no line numbers). Requirements:
`context/foundation/prd-v3.md` FR-013 (owner sets digest address(es) and sends a test mail; the login address is set
only on the server), FR-014 (engine reads portal settings on every run, also without the portal), FR-015 (one engine
operation, two entries), FR-016 (data survives).

## Summary

- **(a) Test mail: portal transport only, said so in the UI copy; one operation with a CLI entry.** The operation
  takes its transport from the env it is given (`readTransportConfig`), so the portal action proves the `portal.env`
  copy and the CLI `test-mail` proves whichever env runs it (`.env` locally, `--env-file secrets.env` if the
  maintainer runs it in the engine container). The Friday path's own SMTP credentials are already proven every day by
  the daily `check-mail` step (`deploy/systemd/ai-digest-run.sh` `daily_alerts` adds `check-mail` on exit 1). A
  manual-run spool kind `test-mail` is rejected for this slice: it changes the shared grammar
  `deploy/manual-fixtures.ts` `REQUEST_NAME`/`KINDS`, needs the wrapper reinstalled before the button works, and turns a
  one-click check into an async poll. PRD FR-013 asks for "wysłać mail testowy" and is silent on the transport.
- **(b) `send` reads the list through one effective read** (`effectiveRecipients`, sibling of
  `src/core/settings/effective.ts` `effectiveSummariseConfig`: never throws, never creates `settings.db`, retries
  `SQLITE_BUSY` twice). Stored valid list → that list; key absent → `MAIL_TO`; store `too_new|unreadable` or a stored
  value that fails `parseRecipients` → `MAIL_TO` plus a word. **One mail, all recipients in `To`** (as `sendShare`
  does), so the per-week `send_started_at` marker keeps its meaning. A store-fault fallback still sends (to `MAIL_TO`)
  but exits 1, which fails the Friday unit (`OnFailure=` alert), and the wrapper records the reason
  `recipients-store`. `MAIL_TO` stays required by `readMailConfig`; `notify-failure` and `check-mail` are untouched.
- **(c) Reuse `parseRecipients`** (CR/LF/NUL refused, `,;`/whitespace split, lower-case, dedupe, `RECIPIENTS_MAX` 10).
  Store the normalised list comma-joined in key `digest_recipients` and re-validate on every read with the same
  parser. Test-mail cap: 5 per Warsaw day in key `test_mail_day`. Words: `settings_save=… kind=recipients|recipients_default`
  (already passes the `ad-ops-root` filter), new `test_mail=<word> recipients=<n>`. Every stored address enters the
  `send` redactor. No backup meta change is needed.
- **Rollback without a migration is safe**: the only readers of the `settings` table are
  `src/core/db/settings.ts` `readSettingsState` (reads every row into a map, uses only `model`,
  `active_summarise`, `active_summarise_post`), `pruneVersions` (one named key) and `readPoolRows` (`WHERE key IN`).
  The previous image ignores `digest_recipients` and `test_mail_day`; its `send` keeps `MAIL_TO`.
- **(d) Fold in follow-up 11** (one transaction for a prompt save; the slice edits `src/core/db/settings.ts` anyway)
  **and 13** (`settings-props.ts` log words; the slice edits that file and the `ad-ops-root` word list anyway).
- **Phases (5):** 1 store + effective read + `send` (tdd); 2 test-mail operation + CLI (tdd); 3 `/settings` card and
  Server Actions (impl, UI); 4 E2E through the SMTP sink (e2e, UI); 5 wrapper/ops words + runbook + AGENTS (impl).

## Detailed Findings

### 1. How `send` addresses mail today

- `src/core/run-send.ts` `runSend` reads `readMailConfig(deps.env)` once, builds `redactor(config)`, then for each
  week `sendOneWeek` calls `transport.sendMail({ from: config.from, to: config.to, ...mail })` — one string address.
- `src/core/mail/smtp.ts` `readMailConfig` requires the six names; `MAIL_TO` must pass `isSingleAddress` (no `,;`, no
  whitespace, one `@`). `readTransportConfig` reads the five transport names only (no recipient) — this is what the
  portal mails use.
- `MailTransport.sendMail` already types `to: string | string[]` (`src/core/mail/smtp.ts` `MailTransport`).
- `src/core/mail/smtp.ts` `redactor` masks host, user, pass, from and `to` — a single value. With a list, each stored
  address must be added (nodemailer's all-rejected error text carries the RCPT replies; see § 3).
- Other `MAIL_TO` consumers that stay unchanged (decision 3 of `change.md`): `src/core/run-notify-failure.ts`
  (alert mails) and `src/core/run-check-mail.ts` (daily transport verify), both via `readMailConfig`.

### 2. The settings store and the effective-read pattern

- `src/core/db/settings-migrations/0001_settings.sql`: `settings(key TEXT PRIMARY KEY, value TEXT NOT NULL,
  updated_at TEXT NOT NULL)` — no CHECK on `key`, so new keys need no migration.
- `src/core/db/settings.ts`: `readSettingsState` (never throws; `absent` / `too_new` / `unreadable` / `ok`),
  `upsert` (private), `setPoolRows` (two keys in one `db.transaction`), `readPoolRows` (throws on a newer/unreadable
  file, `{}` when absent). The precedent for a new key without a migration is the usage pool (`pool_thread`,
  `pool_day`), shipped by usage-metering.
- `src/core/settings/effective.ts` `effectiveSummariseConfig`: `BUSY_RETRIES = 2`, `isBusy` on
  `SQLITE_BUSY*`, store word in the result. `effectiveRecipients` should copy this shape:
  `{ list: string[]; source: "data" | "env"; store: "ok" | "absent" | "too_new" | "unreadable" | "invalid" }`.
- `src/core/settings/operations.ts`: `guardStore` refuses a `too_new`/`unreadable` store before any write;
  `setPool` validates before `guardStore`, so a refused input never creates `settings.db`. `setRecipients(env, text)`
  and `resetRecipients(env)` (delete the key) follow that order and return `SettingsResult`.
- Store format: **comma-joined normalised list** (`a@example.invalid,b@example.invalid`). Rejected: JSON array (needs
  a second parse plus the same validation). Reading back through `parseRecipients` means one parser for write and
  read; a hand-edited or truncated value fails it and becomes the `invalid` fallback.

### 3. Sending to several recipients

- Precedent: `src/core/share/operations.ts` `sendShare` sends one mail with `to: rcpt.list`; on success it reads
  `info.rejected`/`info.accepted` and returns `partial` when some were rejected (`share_send=partial … accepted=
  rejected=`).
- nodemailer 10.5.0 (`node_modules/.pnpm/nodemailer@10.5.0/.../smtp-connection/index.js`): when **every** RCPT is
  rejected it fails with `"Can't send mail - all recipients were rejected"`, code `EENVELOPE`, command `RCPT TO`, and
  the RCPT replies in `rejectedErrors`; when some are accepted it resolves and lists the rest in `rejected`.
  `EENVELOPE` is in `src/core/mail/smtp.ts` `CERTAIN_CODES`, so `isCertainlyUndelivered` is true and `sendOneWeek`
  clears the marker — correct for "nothing delivered".
- **One mail, `To`** (recommended): keeps `send_started_at`/`markSent` per week (`src/core/db/digests.ts`) as they are.
  One mail per address was rejected: a failure after the first address would need per-recipient send state (a schema
  change on the engine track) to avoid duplicates on retry. `Bcc` was rejected for now: the audience is the owner's
  own choice (the kit's share composer also shows typed recipients), and `To` matches `sendShare`.
- **Partial rejection** (recommended): the mail left, so `markSent` as today; the `sent` line gains
  ` rejected=<n>` and `send` exits 1, so the Friday unit fails and `OnFailure=` mails the alert. Never the address.

### 4. Words on the `send:` lines, and the Friday alarm

- Proposed: one line before the week lines, counts and fixed words only:
  `send: recipients=data count=<n>` or `send: recipients=env count=1[ store=<too_new|unreadable|invalid>]`
  (`store=` only for a fault; `absent` is the normal pre-setup state and prints nothing extra).
- Exit: a `store=` fallback makes the run's worst code at least 1 (mail still sent to `MAIL_TO`). Today
  `deploy/systemd/ai-digest-friday.service` has `OnFailure=ai-digest-alert@%n.service` and no `SuccessExitStatus`, so
  any non-zero `ai-digest-run friday` exit mails the alert (`mode_friday` → `finish "$WORST"`).
- Wrapper: `mode_friday` has no reason classifier today (only `daily_alerts` for `MODE=daily`); `record_run` sends
  `RUN_REASONS` for non-daily modes. Add one fixed grep after `step send`:
  `^send: recipients=env .*store=(too_new|unreadable|invalid)( |$)` → reason `recipients-store` (fits the
  `record-run` token grammar `^(?!sk-)[a-z0-9-]{1,40}$`). Mirrors `settings-store` of `fix:silent-fallback-alarms`
  (`daily_alerts`, `only_advisory_reasons`). The daily run already alarms `settings-store` for a whole-store fault
  through the `summarise:` header, so a broken store is usually seen before Friday; an `invalid` value is only seen by
  `send`.
- Rollback: an old wrapper never greps the new line (the exit code still alerts); a new wrapper over an old image
  never sees the line (silent both ways).

### 5. The test mail: transport options

| Option | Proves | Cost / risk | Verdict |
|---|---|---|---|
| A. Portal transport (`readTransportConfig(process.env)` = `portal.env`), Server Action | delivery of a real mail to the stored list through the portal's SMTP copy | none on the server; copy must say it is the portal's configuration | **chosen** |
| B. Manual-run kind `test-mail` served by `ai-digest-run manual` with `secrets.env` | the exact Friday credentials | `deploy/manual-fixtures.ts` `REQUEST_NAME` (`^(fetch|build-digest)\.…`) and `KINDS` change; wrapper `mode_manual`, `src/core/manual/config.ts` `MANUAL_KINDS`, the E2E fake pickup and `pickup-parity.test.ts` change; the button works only after a reinstall; result arrives by polling | rejected for this slice |
| C. Both | both | sum of A and B | rejected |

- Evidence that the gap A leaves is small: `deploy/README.md` § 16 step 5 says `portal.env` holds a separate copy of
  `SMTP_*`/`MAIL_FROM`; the Friday copy in `secrets.env` is verified (connect + AUTH) every day by the daily
  `check-mail` step, and a failure is the alert reason `check-mail` (`daily_alerts`). What A adds is the part
  `check-mail` cannot: the recipients accept a real message.
- FR-015: one operation `sendTestMail(env, deps)` in `src/core/` with two entries — the portal action and the CLI
  `pnpm run test-mail`. Recipients come from `effectiveRecipients(env)`: in the portal `MAIL_TO` is absent
  (`portal.env` has seven names, no `MAIL_TO`), so with no stored list the portal answers `refused reason=no_list`;
  the CLI with `MAIL_TO` in its env falls back to it. The runbook may document the engine-path proof as an optional
  maintainer step (`docker run … --env-file secrets.env <image> test-mail`); no wrapper mode.
- UI copy (DESIGN-GAP G2, proposal): „Mail testowy idzie przez konfigurację SMTP portalu. Piątkowy digest wysyła
  silnik z własną kopią tej konfiguracji, którą codziennie sprawdza poranny przebieg.”
- Reversal: the owner wants the Friday credentials proven from the portal, or the two copies diverge in practice →
  option B in its own slice.

### 6. Caps, validation and words

- Validation: `src/core/share/rules.ts` `parseRecipients` (`RecipientsResult` with `reason: "empty" | "invalid" |
  "too_many"`, the invalid addresses for the owner's message). Recommendation: move it with `RECIPIENTS_MAX` to a
  neutral module (e.g. `src/core/mail/recipients.ts`) and re-export from `share/rules.ts`, so `send` does not import
  the share module; the share tests keep passing. Max 10 recipients (same constant).
- Test-mail cap: **5 per Warsaw day** (proposal; `SENDS_PER_DAY` 10 is the share cap), stored as key `test_mail_day`
  = `<YYYY-MM-DD> <count>` and incremented in one `db.transaction` before the send (counted even when the send fails —
  the cap bounds abuse, not success). Day boundary: `src/core/share/operations.ts` `warsawDayStart` /
  `src/core/digest/week.ts` `warsawDate`. Over the cap: `cap`.
- Journal words (fixed words and counts only, never an address): `portal: settings_save=<ok|refused|busy|failed>
  kind=recipients|recipients_default[ reason=empty|invalid|too_many|unchanged]` (through `src/app/settings/actions.ts`
  `journal`; the `settings_save=` prefix already passes `deploy/ops/ad-ops-root`'s `portal:` filter), and
  `portal: test_mail=<sent|partial|failed|uncertain|refused|cap|busy> recipients=<n>[ reason=<w>][ smtp=<code>]`
  (new; `ad-ops-root` filter learns `test_mail=`; `smtp=` like `share_send`'s `smtpWord`). CLI lines:
  `test-mail: <word> recipients=<n> source=<data|env>`; `settings show` prints `recipients=<data|env> count=<n>`,
  never the list.
- The owner sees the addresses only on `/settings` (server-rendered props behind `requireSession`) and the invalid
  ones in the action result, as on the share page.
- Backup: `src/core/run-backup.ts` snapshots `data/settings.db` whole when it exists; meta carries
  `settings_user_version=` and `settings_versions=` (counted table `prompt_versions`). The new keys ride inside the
  file; no meta key is needed, and the wrapper/Pi file regexes (`SNAP_FILE_RE`, `SUMS_LINE_RE`) are unaffected. Note:
  the snapshot now holds the digest addresses (personal data), as `share.db` already holds share recipients.

### 7. Rollback with no migration (proof by readers)

- Readers of `settings` (grep `FROM settings` over `src`, `deploy`, `scripts`, non-test): `readSettingsState`
  (`SELECT key, value FROM settings`, map, only three known keys used), `pruneVersions` (`WHERE key = ?` with an
  active-pointer key), `readPoolRows` (`WHERE key IN ('pool_thread','pool_day')`). None enumerates or validates the
  key set, so the previous image ignores `digest_recipients` and `test_mail_day`.
- The previous image's `send` uses `MAIL_TO` from `secrets.env`, which stays required; after a rollback the digest
  goes to `MAIL_TO` only (expected, document in § 7 of the runbook).
- The `settings-migrations` track stays at `0001`, so the migration-triggered follow-ups (filters-prompts-model 8,
  usage-metering 4 and 7) do not fire.

### 8. Follow-ups 11 and 13 (filters-prompts-model)

- 11: `src/core/settings/operations.ts` `savePromptVersion`/`restorePromptVersion` call `insertVersion`, `setActive`,
  `pruneVersions` as three transactions. Trigger met (the slice edits both files). Fold in as a store helper (e.g.
  `commitPromptVersion`) in one `db.transaction`, tested by the existing `operations.test.ts` plus one fault case.
- 13: `src/app/settings/settings-props.ts` `filtersView` logs `settings_db=sources`, `promptView` logs
  `settings_db=default_prompt`. Trigger met (the slice edits that file and the `ad-ops-root` list). Fold in:
  `sources=<cause>` (word already in the filter) and a dedicated word for the missing image prompt (e.g.
  `prompt_image=missing`), added to the filter in the same edit; update `settings-props.test.ts` and the AGENTS.md /
  runbook word lists. Nothing parses `settings_db=sources|default_prompt` (grep over `deploy/`, `scripts/`: only the
  runbook text).
- 14 (filters form reset) is not triggered, but the new recipients form must keep the submitted text on a refusal.

### 9. Design binding (profile § 6)

- Bound view: `/settings` only (`src/app/settings/page.tsx` `SECTIONS` + one new `Card`), plus the test mail itself
  (`src/core/mail/`, through `compose.ts` `htmlShell`, like `login-mail.ts`).
- Reuse: `Card`, `EmptyState` (unavailable), `src/components/ui/input.tsx`, `button.tsx`, `src/app/settings/form-message.tsx`
  `FormMessage`, `useActionState` as in `pool-form.tsx`; copy strings in `src/app/settings/copy.ts`.
- Exact kit copy (`designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` `RecipientForm`, `MailAction`;
  `designs/src/components/reading-desk/primitives.tsx` `SentConfirmation`): label „Odbiorcy”; hint „Kolejne oddziel
  przecinkiem lub średnikiem.”; error „Podaj co najmniej jeden poprawny adres.”; success „Przekazano do wysyłki” +
  „Serwer SMTP przyjął wiadomość. Nie jest to potwierdzenie dostarczenia.” `SentConfirmation` is not in `src/`; the
  share page renders its own sent copy (`src/app/items/[id]/share/status-copy.ts`). The kit's first hint sentence
  („Adresy z ustawień są wstępnie wpisane.”) belongs to the share composer, not here.
- DESIGN-GAPs: G1 the card (title „Adresy digestu”, intro incl. „Adres logowania ustawia się tylko na serwerze”, the
  server-default state „Obowiązuje adres z serwera (`MAIL_TO`)” without the value, „Przywróć adres z serwera”);
  G2 the test button and its states (pending, sent, partial, failed, uncertain, cap, no_list) and the transport note
  of § 5; G3 the test mail's subject/body (proposal „AI Digest — mail testowy”, Polish body naming the source:
  portal or engine).

## Code References

- `src/core/run-send.ts` `runSend`, `sendOneWeek`, `failureLine` — where the list, words and exit change
- `src/core/mail/smtp.ts` `readMailConfig`, `readTransportConfig`, `isSingleAddress`, `redactor`, `isCertainlyUndelivered`, `CERTAIN_CODES`
- `src/core/share/rules.ts` `parseRecipients`, `RECIPIENTS_MAX`, `SENDS_PER_DAY`
- `src/core/share/operations.ts` `sendShare` (multi-recipient precedent, `partial`, `smtpWord`, `warsawDayStart`)
- `src/core/db/settings.ts` `readSettingsState`, `readPoolRows`, `setPoolRows`, `upsert`, `pruneVersions`
- `src/core/settings/effective.ts` `effectiveSummariseConfig`, `isBusy`; `src/core/settings/operations.ts` `guardStore`, `setPool`, `savePromptVersion`
- `src/app/settings/actions.ts` `journal`, `finish`; `page.tsx` `SECTIONS`; `settings-props.ts` `settingsProps`, `filtersView`, `promptView`; `pool-form.tsx`
- `src/core/run-settings.ts` `USAGE`; `src/core/cli.ts` lazy command imports
- `deploy/systemd/ai-digest-run.sh` `mode_friday`, `step`, `daily_alerts`, `only_advisory_reasons`, `record_run`, `RUN_REASONS`
- `deploy/systemd/ai-digest-friday.service` (`OnFailure=`, no `SuccessExitStatus`)
- `deploy/ops/ad-ops-root` `portal:` word filter; `deploy/manual-fixtures.ts` `REQUEST_NAME`, `KINDS`
- `src/core/run-backup.ts` settings snapshot and meta; `tests/e2e/support/seed-constants.ts` `SINK_REJECT_ADDRESS`

## Architecture Insights

- New engine-read settings follow one pattern: a never-throwing effective read with a store word, a loud fallback
  (word on the summary line + wrapper reason), and key/value rows without a migration.
- Portal mails share `readTransportConfig` + `createTransport`; a portal operation never sees `secrets.env`.
- Personal data stays out of logs by construction: counts and fixed words only, redaction as a second line of defence.

## Historical Context (from prior changes)

- `context/archive/2026-11-17-usage-metering/` — pool keys added to `settings` without a migration (supported: `readPoolRows`/`setPoolRows`).
- `context/archive/2026-11-18-silent-fallback-alarms/` — `settings-store` daily reason for a summarise fallback (supported: `daily_alerts`).
- `context/archive/2026-11-16-team-summary-share/` — `parseRecipients`, caps, `partial`/`uncertain` semantics (supported: `sendShare`).
- `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` items 11, 13, 14 (open, triggered/considered above).

## Related Research

- `context/changes/digest-recipients-test-mail/change.md` (claims table, decisions 1–8).

## Open Questions

- Owner product values (candidate `[human]` rows): test-mail cap 5/day; `To` vs `Bcc`; DESIGN-GAP G1–G3 copy;
  whether the share composer should prefill from the digest list (out of scope, decision 8).
- Server step after ship: reinstall `deploy/` for `test_mail=`, the follow-up-13 word and the Friday reason
  `recipients-store` (runbook § 15).

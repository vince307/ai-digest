# digest-recipients-test-mail Implementation Plan

## Overview

Roadmap slice S-09 (PRD `prd-v3.md` FR-013, with FR-014, FR-015, FR-016): the owner sets the digest's destination
address(es) on `/settings` and sends a test mail; the login address stays a server-only setting. The list is one key in
the existing `settings.db` key/value table (no migration); the Friday `send` reads it through one never-throwing
effective read and falls back to `MAIL_TO` loudly on a store fault; one test-mail operation in `src/core/` has two
entries (portal Server Action, CLI `test-mail`). `MAIL_TO` stays required and stays the alert address.

## Current State Analysis

- `send` mails exactly one address: `src/core/run-send.ts` `runSend` reads `readMailConfig(deps.env)`, `sendOneWeek`
  calls `transport.sendMail({ from: config.from, to: config.to, … })`; `src/core/mail/smtp.ts` `readMailConfig` requires
  the six names and `isSingleAddress(MAIL_TO)`. `MailTransport.sendMail` already types `to: string | string[]`.
- `redactor(config)` masks one `to` value only.
- `MAIL_TO` is also the target of `notify-failure` (`src/core/run-notify-failure.ts`) and part of `check-mail`
  (`src/core/run-check-mail.ts`); both stay as they are.
- `settings.db` exists since S-07 (`src/core/db/settings.ts`, track `settings-migrations/0001`, table
  `settings(key, value, updated_at)` with no key constraint). The usage pool added `pool_thread`/`pool_day` without a
  migration (`readPoolRows`/`setPoolRows`) — the precedent for new keys.
- The effective-read pattern: `src/core/settings/effective.ts` `effectiveSummariseConfig` (never throws, never creates the
  file, retries `SQLITE_BUSY*` twice, carries a store word). Its silent fallback was made loud by
  `fix:silent-fallback-alarms` (daily reason `settings-store`, `deploy/systemd/ai-digest-run.sh` `daily_alerts`).
- Recipient parsing exists once: `src/core/share/rules.ts` `parseRecipients` (`RECIPIENTS_MAX` 10, CR/LF/NUL refused,
  `,;`/whitespace split, lower-case, dedupe, `reason: empty|invalid|too_many` with the invalid addresses).
  Multi-recipient precedent: `src/core/share/operations.ts` `sendShare` (one mail, `To`, `partial` from `info.rejected`,
  private `smtpWord`, exported `warsawDayStart`).
- Portal mails (login, share) use `readTransportConfig(process.env)` from `portal.env` (seven names, no `MAIL_TO`). The
  E2E portal env (`playwright.config.ts` `webServer` env) does set `MAIL_TO=unused@e2e.invalid`.
- `/settings` (`src/app/settings/page.tsx` `SECTIONS`, `Card` per section, `settings-props.ts` `settingsProps`,
  `actions.ts` `journal`/`finish`, client leaves like `pool-form.tsx` with `useActionState`, copy in `copy.ts`).
- Friday wrapper `mode_friday` has no output classifier; `step` captures each step's output in `$OUT_FILE`;
  `deploy/systemd/ai-digest-friday.service` alerts on any non-zero exit (`OnFailure=`).
- `deploy/ops/ad-ops-root` keeps `portal:` lines by a fixed word list (`settings_save=` already listed, `test_mail=` not).
- Open follow-ups triggered by the files this slice edits: filters-prompts-model 11 (prompt save in one transaction) and
  13 (`settings_db=sources|default_prompt` misuse the store word) —
  `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md`.

## Desired End State

- `/settings` has a card „Adresy digestu”: the stored list (or „Obowiązuje adres z serwera (MAIL_TO)” when none is
  stored, never the value), save, „Przywróć adres z serwera”, and „Wyślij mail testowy” with honest copy that the test
  goes through the portal's SMTP configuration.
- The Friday `send` prints `send: recipients=data count=<n>` (or `recipients=env count=1[ store=<word>]`) before the
  week lines and sends one mail with every stored address in `To`; a store fault still sends to `MAIL_TO` and exits ≥ 1
  with wrapper reason `recipients-store`; a partial RCPT rejection marks the week sent, appends ` rejected=<n>`, exits 1
  with reason `recipients-rejected`.
- `pnpm run settings set-recipients <list> | default-recipients` and `pnpm run test-mail` run the same operations as the
  portal; `settings show` prints `recipients=<data|env> count=<n>`.
- No address appears in any log line, journal word, CLI output or wrapper record; every stored address is redacted.
- Rollback both ways is quiet: the previous image ignores the new keys and keeps mailing `MAIL_TO`.

Verify: unit suite and E2E suite green (baseline + delta), wrapper dry-run rows, `install-ops.test.sh` `ALL PASSED`, the
visual gate, and the post-ship `[human]` rows.

### Key Discoveries:

- `src/core/db/settings.ts` readers (`readSettingsState` reads all rows into a map and uses three keys; `pruneVersions`
  one named key; `readPoolRows` `WHERE key IN (…)`) never enumerate keys → new keys are invisible to the previous image.
- nodemailer 10.5.0: all RCPT rejected → `EENVELOPE` (in `CERTAIN_CODES` → marker cleared); some rejected → resolves with
  `info.rejected` (research § 3).
- `deploy/systemd/ai-digest-run.sh` `step` captures the output in `$OUT_FILE` and **deletes it before `step` returns**
  (`rm -f "$OUT_FILE"` after the `daily_alerts`/`manual_log` calls); `daily_alerts` is called from inside `step` and is
  the fixed-grep pattern to mirror for Friday (plan review F1).
- `src/core/run-send.ts` `defaultRunSendDeps` sets `env: process.env`, and `settingsDbPath(env)` resolves the root only
  from `AI_DIGEST_ENGINE_ROOT`/`AI_DIGEST_ROOT`; `run-summarise.ts` therefore calls `effectiveSummariseConfig({
  AI_DIGEST_ROOT: root })` (plan review F2).
- `src/app/settings/actions.ts` `journal` already emits `settings_save=<word> kind=<kind>[ reason=]`; only the `Saved`
  union grows.
- No `context/foundation/lessons.md` exists (checked); no lesson applied.

## What We're NOT Doing

- Moving `PORTAL_LOGIN_EMAIL` or the alert address (`MAIL_TO` for `notify-failure`) into the store; `MAIL_TO` stays
  required by `readMailConfig`.
- A manual-run spool kind `test-mail` that would test the Friday (`secrets.env`) transport from the portal (research § 5
  option B); the daily `check-mail` keeps proving that copy.
- Per-recipient mails, `Bcc`, per-address language/format, a recipients history table (`settings-migrations/0002`).
- Prefilling the share composer from the digest list (team-summary follow-up „recent-recipients”): different audience.
- Resend/forward of a digest (FR-005, parked); a cost line in the mail (owner: „nie teraz”).
- A backup `meta` key for recipients (the key rides inside `settings.db`); wrapper/Pi regexes stay.
- Fixing filters-prompts-model follow-up 14 (filters form reset): not triggered; the new form must not repeat it.

## Implementation Approach

Engine first, test-first: the store accessors and `effectiveRecipients`, then `send` on the list (Phase 1); the
test-mail operation with its cap and CLI entry (Phase 2). Then the portal card as a thin edge over those operations
(Phase 3), the wrapper/ops words with runbook and the seam sweep (Phase 4), and the browser journey last (Phase 5), when
everything it drives exists. Every new word is a fixed word or a count.

## Critical Implementation Details

- **Portal never falls back to `MAIL_TO`.** `sendTestMail` takes `fallback: "env" | "none"`; the portal entry passes
  `"none"` so production (`portal.env` has no `MAIL_TO`) and E2E (whose env does set `MAIL_TO`) behave the same: no stored
  list → `refused reason=no_list`. The CLI passes `"env"`.
- **Store-fault exit ordering.** In `runSend` the recipients line is printed once, before any week; a `store=` fallback
  raises the run's worst code to at least 1 but never stops a send, and `sent` week lines stay byte-identical when
  `rejected` is 0 (existing `run-send.test.ts` rows pin them).
- **Cap counted before the send, in one transaction**, and also when the send then fails (the cap bounds abuse, not
  success); a refusal (`no_list`, `smtp_config`, `store`) is decided before the cap and never consumes it.

## Phase 1: Recipients store, effective read and `send` on the list

Driver: tdd
Driver why: no recipients key, `effectiveRecipients` or list send exists; each contract has a failing row first.
Full e2e in phase gate: no

### Overview

One key `digest_recipients` in `settings`, written by `setRecipients`/`resetRecipients`, read by `effectiveRecipients`;
`send` uses it; the parser moves to a neutral module; the CLI `settings` learns the two commands; follow-up 11 folds in.

### Changes Required:

#### 1. Neutral recipient parser

**File**: `src/core/mail/recipients.ts` (new); `src/core/share/rules.ts`

**Intent**: `send` and settings must not import the share module; one parser for write and read.

**Contract**: `parseRecipients`, `RecipientsResult`, `RECIPIENTS_MAX` move to `src/core/mail/recipients.ts`;
`share/rules.ts` re-exports them unchanged (share tests untouched). Also `formatRecipients(list): string` (comma-joined,
the stored form).

#### 2. Store accessors and follow-up 11

**File**: `src/core/db/settings.ts`

**Intent**: Read/write/delete the key like the pool keys; prompt save in one transaction.

**Contract**: `readRecipientsRow(env): string | undefined` (throws like `readPoolRows` on a newer/unreadable file,
`undefined` when absent); `setRecipientsRow(env, value, now)`; `deleteRecipientsRow(env)`. Follow-up 11:
`commitPromptVersion(env, kind, text, sha256, origin, restoredFrom, keep, now): number` runs `insertVersion`,
`setActive`, `pruneVersions` in one `db.transaction`; `savePromptVersion`/`restorePromptVersion` call it. The follow-up
gets a `Closed by digest-recipients-test-mail (p1)` line.

#### 3. Operations

**File**: `src/core/settings/operations.ts`

**Intent**: The one write path both entries call (FR-015).

**Contract**: `setRecipients(env, text, now?): SettingsResult` — `parseRecipients` first (refused `empty|invalid|too_many`,
the invalid addresses returned as `invalid: string[]` on the refused result for the owner's message only), then
`guardStore`, then upsert the normalised comma-joined list; an identical stored value → `refused reason=unchanged`.
`resetRecipients(env, now?)` — `guardStore`, delete the key (absent key → `ok`, idempotent). A refused input never
creates `settings.db` (the `setPool` order).

#### 4. Effective read

**File**: `src/core/settings/recipients.ts` (new; beside `effective.ts`, reusing its `isBusy`)

**Intent**: FR-014 — the engine reads the list on every run, never throws, never creates the file.

**Contract**: `effectiveRecipients(env, deps?: { read? }): { list: string[]; source: "data" | "env" | "none"; store: "ok" |
"absent" | "too_new" | "unreadable" | "invalid" }`. Stored and valid → `data`; absent → `MAIL_TO` (`env`, store
`absent`); `too_new|unreadable` (after up to 2 BUSY retries) or a stored value failing `parseRecipients` → `MAIL_TO` with
that store word; no `MAIL_TO` in env for a fallback → `source: "none"`, empty list. An env with no engine root
(`settingsDbPath` null) is `unreadable`, never `absent` (a missing root must not read as „nothing stored”; plan review F2).
Busy detection: export a small fault-code helper from `src/core/db/settings.ts` (or generalise `effective.ts` `isBusy`,
today private and `SettingsState`-typed) so `recipients.ts` does not pull `effective.ts` → `summarise/agent` into the
`send` module graph (plan review F8).

#### 5. `send` on the list

**File**: `src/core/run-send.ts`, `src/core/mail/smtp.ts`

**Intent**: One mail to all recipients; counts and words only; every address redacted.

**Contract**: `RunSendDeps` gains `recipients?: (env) => EffectiveRecipients` (default `effectiveRecipients`), always
called as `recipients({ AI_DIGEST_ROOT: deps.root, MAIL_TO: deps.env.MAIL_TO })` like `run-summarise.ts` does — never with
`deps.env` itself, whose root may be unset (CLI from the repo) or point elsewhere (plan review F2). After the
config check, one stdout line `send: recipients=<data|env> count=<n>[ store=<too_new|unreadable|invalid>]` (no `store=`
for `ok`/`absent`). `sendOneWeek` sends `to: list`. `redactor` takes `{ …TransportConfig, to?: string | string[] }` and
masks each address. On success with `info.rejected.length > 0` the week is marked sent as today and the `sent` line gains
` rejected=<n>` (last on the line, after `response="…"`, so a reply text can never end the line with it); that week
returns `{ code: 1, stop: false }` — a partial older week never stops the current week (plan review F3). A `store=` fallback raises the worst code to ≥ 1. Exit codes otherwise unchanged.

#### 6. CLI `settings`

**File**: `src/core/run-settings.ts`

**Intent**: The emergency entry (FR-015).

**Contract**: `set-recipients <list>` (one argument; quoting is the caller's) and `default-recipients`; exit 0 ok, 1 refused
(`settings: refused reason=<w>[ invalid=<n>]` — a count, never the addresses), 2 usage/busy/failed. `show` adds
`recipients=<data|env> count=<n>` (never the list; with no `MAIL_TO` and no list `recipients=none count=0`). `USAGE`
names both commands.

#### 7. Tests

**File**: `src/core/mail/recipients.test.ts` (moved rows), `src/core/db/settings.test.ts`, `src/core/settings/operations.test.ts`,
`src/core/settings/recipients.test.ts`, `src/core/run-send.test.ts`, `src/core/mail/smtp.test.ts`,
`src/core/run-settings.test.ts`, `src/core/portal/login.test.ts`, `src/core/run-notify-failure.test.ts`

**Intent**: Pin the contracts and what must not move.

**Contract**:
- `setRecipients` refusals do not create `settings.db`; `unchanged`; round-trip normalisation (`A@x.invalid; b@x.invalid`
  → `a@x.invalid,b@x.invalid`).
- `effectiveRecipients`: data / absent / too_new / unreadable (non-database file) / invalid (hand-written `a@b@c`) / BUSY
  twice then ok / no `MAIL_TO`.
- `runSend` with an in-process `smtp-server`: two stored addresses → one message with both in `To`, line
  `send: recipients=data count=2`, no address in any line; a recipient refused at RCPT → ` rejected=1`, marked sent, exit
  1; store `unreadable` → mail to `MAIL_TO`, `store=unreadable`, exit 1; absent → byte-identical week line, exit 0.
- Root wiring: `deps.env` without `AI_DIGEST_ROOT` but `deps.root` holding a stored list → `recipients=data` (F2); a
  partial older week → the current week is still sent (F3).
- Rollback proof: a `settings.db` holding `digest_recipients` and `test_mail_day` rows reads `ok` through
  `readSettingsState` and `readPoolRows` with the same prompts/model/pool as without them.
- Login untouched: with a stored list, `requestLoginLink` mails only `PORTAL_LOGIN_EMAIL`; `notify-failure` with a stored
  list sends only to `MAIL_TO`.
- Follow-up 11: a fault injected in `pruneVersions` leaves neither the new version nor the active pointer.

### Success Criteria:

#### Automated Verification:

- New rows (store accessors, setRecipients refusals and no-file, effectiveRecipients words, send list/partial/fallback lines, CLI set/default/show, commitPromptVersion fault) written first and seen red, green after
- Byte identity: existing `run-send.test.ts` week lines and `share/rules.test.ts` rows green without edits; rollback-proof row green; login and notify-failure rows show no recipient from the store
- Deliberate breaks, each red then restored: (a) send `to: config.to` → the two-recipient row red; (b) drop the `store=` exit raise → the fallback exit row red; (c) redactor masks only the first address → the no-address row red; (d) prompt save back to three transactions → the follow-up 11 fault row red. Meta-check: (a)–(c) run through a real in-process SMTP server, so they prove the envelope, not a mocked call
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] No address in any output line, error tail or test snapshot; `MAIL_TO` still required by `readMailConfig`; `notify-failure`/`check-mail` unchanged

**Implementation Note**: phase commit only on the local gate (contract § Verification). Rollback: image-only, no
migration; the previous image ignores the key.

---

## Phase 2: Test-mail operation, cap and CLI

Driver: tdd
Driver why: no test-mail operation, compose or cap key exists; the in-process SMTP rows fail first.
Full e2e in phase gate: no

### Overview

`sendTestMail` — one operation, two entries — composes the Polish test mail (DESIGN-GAP G3), enforces 5 per Warsaw day in
key `test_mail_day`, sends one mail to the effective list and returns a fixed word.

### Changes Required:

#### 1. Shared mail helpers

**File**: `src/core/mail/smtp.ts` (or `src/core/mail/day.ts`); `src/core/share/operations.ts`

**Intent**: No duplicated day-boundary or SMTP-code helper.

**Contract**: `warsawDayStart` and `smtpWord` move to `src/core/mail/`; `share/operations.ts` imports them (re-export
`warsawDayStart` keeps its importers).

#### 2. Compose (G3)

**File**: `src/core/mail/test-mail.ts` (new, through `compose.ts` `htmlShell` like `login-mail.ts`)

**Intent**: A short Polish message that names its source.

**Contract**: `composeTestMail(source: "portal" | "cli")` → `{ subject, text, html }`. Subject „AI Digest — mail
testowy”; text „To jest mail testowy AI Digest wysłany z portalu.” / „… z wiersza poleceń.” + „Na ten adres trafi
piątkowy digest.” `DESIGN-GAP G3` comment at the top.

#### 3. Cap key

**File**: `src/core/db/settings.ts`

**Intent**: Bound portal-triggered mail without a migration.

**Contract**: `claimTestMailSlot(env, day: string, cap: number, now): "ok" | "cap"` (`day` = `warsawDate(now)`, the
Warsaw calendar date `YYYY-MM-DD`; `warsawDayStart` returns a `Date` and is not needed here) — one `db.transaction` reads
`test_mail_day` (`<YYYY-MM-DD> <count>`), resets on a new Warsaw day, refuses at `cap`, else increments; a malformed value
counts as a new day. Creates `settings.db` only through the normal writer (the owner has stored a list before, so the file
exists in practice).

#### 4. Operation

**File**: `src/core/settings/test-mail.ts` (new)

**Intent**: FR-015: the portal action and the CLI run this, nothing else.

**Contract**: `TEST_MAILS_PER_DAY = 5`. `sendTestMail(env, opts: { fallback: "env" | "none"; source: "portal" | "cli" },
deps?: { transport?, read?, now?, log? }): Promise<TestMailResult>` with `TestMailResult = { result: "sent"; count } |
{ result: "partial"; count; accepted; rejected: string[] } | { result: "failed" | "uncertain"; count; smtp?: string } |
{ result: "refused"; reason: "no_list" | "smtp_config" | "store" } | { result: "cap" } | { result: "busy" }`. Order:
`effectiveRecipients` (store `too_new|unreadable|invalid` → `refused store`; with `fallback: "none"` only `source:
data` counts, else `no_list`) → `readTransportConfig` (`smtp_config` on any problem) → `claimTestMailSlot` (`BUSY` →
`busy`, `cap`) → one `sendMail` with all in `To` → `sent | partial` (from `info.rejected`), `failed` when
`isCertainlyUndelivered`, else `uncertain`. `rejected` addresses are returned for the owner's screen only, never logged.
In-flight guard (plan review F4): a module-level flag (the `active-turn.ts` idea, process-local) is taken before
`claimTestMailSlot` and released in `finally`; a second call while one is in flight answers `busy` without claiming the
cap or opening a connection. Across processes (CLI vs portal) the cap transaction is the bound; a double test mail is
harmless, the digest marker is never involved.

#### 5. CLI `test-mail`

**File**: `src/core/run-test-mail.ts` (new), `src/core/cli.ts` (lazy import, usage string), `package.json` (`"test-mail"`)

**Intent**: The emergency/maintainer entry; with `--env-file secrets.env` it proves the Friday copy end to end.

**Contract**: `pnpm run test-mail` (no argument): `fallback: "env"`, `source: "cli"`; one line
`test-mail: <word> recipients=<n> source=<data|env>[ reason=<w>][ rejected=<n>][ smtp=<code>]`; exit 0 sent, 1
partial/failed/uncertain/refused/cap/busy, 2 usage. Same root rules as `send`; output redacted.

#### 6. Tests

**File**: `src/core/settings/test-mail.test.ts`, `src/core/mail/test-mail.test.ts`, `src/core/db/settings.test.ts`,
`src/core/run-test-mail.test.ts`, `src/core/share/operations.test.ts` (unchanged rows)

**Intent**: Every result word through a real in-process `smtp-server`.

**Contract**: sent to two; partial (one refused at RCPT); failed (all refused → `EENVELOPE`); uncertain (socket closed
after DATA); refused `no_list` with `fallback: "none"` even when `MAIL_TO` is set; `smtp_config`; `store`; cap: the 6th
call on one Warsaw day → `cap`, the next day → `sent` (DST boundary via `warsawDate`); a refusal never consumes the
cap; two concurrent calls with a held SMTP reply → one `sent`, one `busy`, the cap counts one; the CLI line carries no
address.

### Success Criteria:

#### Automated Verification:

- New rows (each result word, cap 5 + day reset + refusal not counted, fallback none vs env, CLI line) written first and seen red, green after
- Share tests green unchanged after the helper move; one `warsawDayStart` and one `smtpWord` in `src/` (grep)
- Deliberate breaks, each red then restored: (a) claim the slot before the refusals → the refusal-not-counted row red; (b) let `fallback: "none"` use `MAIL_TO` → the no_list row red; (c) cap 6 → the 6th-call row red. Meta-check: (b) is the row that makes the E2E env (which sets `MAIL_TO`) behave like production
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] The test mail's text is Polish, names its source, carries no server value; `rejected` addresses never reach a log call

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: `/settings` card „Adresy digestu” and Server Actions

Driver: impl
Driver why: a rendered client form over operations Phases 1–2 built; its behaviour is driven by the E2E phase and the visual gate.
Full e2e in phase gate: yes

### Overview

One `Card` with the list form, the server-default state, reset and the test button; three Server Actions with
`requireSession` first; `settings-props` gains the view; follow-up 13 folds in.

### Changes Required:

#### 1. Props and types

**File**: `src/app/settings/settings-props.ts`, `src/app/settings/types.ts`

**Intent**: Server-rendered view of the stored list; degrades to „niedostępne”.

**Contract**: `RecipientsView = { state: "ok" | "unavailable"; source: "data" | "server"; text: string; count: number; max:
number; testCap: number }` (`text` is the stored comma-joined list for the owner's own form, empty for `server`; the value
of `MAIL_TO` is never read). Follow-up 13: `filtersView` logs `sources=<cause>` and `promptView` logs
`prompt_image=missing` instead of `settings_db=sources|default_prompt`; the follow-up gets a `Closed by
digest-recipients-test-mail (p3)` line.

#### 2. Actions

**File**: `src/app/settings/actions.ts`

**Intent**: Thin edges over the core (FR-015, access control).

**Contract**: `saveRecipientsAction`, `resetRecipientsAction` (`Saved` gains `recipients | recipients_default`; journal
through `finish`), `sendTestMailAction` (`sendTestMail(env, { fallback: "none", source: "portal" })`, journal
`portal: test_mail=<word> recipients=<n>[ reason=<w>][ accepted=<a> rejected=<r>][ smtp=<code>]`, counts only). Each
calls `requireSession` first. The refused state returns the submitted text and the invalid addresses so the form keeps
what the owner typed (not follow-up 14's bug); partial returns the rejected addresses once.

#### 3. Client leaf and copy (G1, G2)

**File**: `src/app/settings/recipients-form.tsx` (new, `"use client"`), `src/app/settings/copy.ts`,
`src/app/settings/page.tsx` (`SECTIONS` gains `{ id: "recipients", label: "Adresy digestu" }` first; a `Card`)

**Intent**: Reuse `Card`, `Input`, `Button`, `FormMessage`, `useActionState` as in `pool-form.tsx`; no new token.

**Contract**: copy (DESIGN-GAP G1/G2 comments; kit strings exact where they exist):
- title „Adresy digestu”; intro „Na te adresy silnik wysyła piątkowy digest. Adres logowania i adres alertów ustawia się
  tylko na serwerze.”; label „Odbiorcy”; hint „Kolejne oddziel przecinkiem lub średnikiem.” (kit); server state
  „Obowiązuje adres z serwera (MAIL_TO).”; buttons „Zapisz adresy”, „Przywróć adres z serwera”; saved „Zapisano. Piątkowy
  digest pójdzie na te adresy.”; refusals `empty|invalid` „Podaj co najmniej jeden poprawny adres.” (kit, plus the
  invalid ones), `too_many` „Najwyżej 10 adresów.”, `unchanged` „Te adresy są już zapisane.”
- test: button „Wyślij mail testowy”, pending „Wysyłanie…”, sent „Przekazano do wysyłki” + „Serwer SMTP przyjął
  wiadomość. Nie jest to potwierdzenie dostarczenia.” (kit), partial „Serwer SMTP odrzucił część adresów: …”, failed „Nie
  udało się wysłać. Spróbuj później.”, uncertain „Nie wiadomo, czy wiadomość wyszła. Sprawdź skrzynkę przed kolejną
  próbą.”, cap „Wyczerpano dzisiejszy limit maili testowych (5).”, `no_list` „Najpierw zapisz adresy: portal nie widzi
  adresu z serwera.”, `smtp_config` „Portal nie ma konfiguracji SMTP.”, `store` the existing unavailable copy, `busy` „Mail testowy jest już
wysyłany. Poczekaj na wynik.” (G2);
  transport note under the button: „Mail testowy idzie przez konfigurację SMTP portalu. Piątkowy digest wysyła silnik z
  własną kopią tej konfiguracji, którą codziennie sprawdza poranny przebieg.”
- The test button is disabled while the form text differs from the stored list (it tests what is saved).

#### 4. Tests

**File**: `src/app/settings/actions.test.ts`, `settings-props.test.ts`, `settings-imports.test.ts`, `src/app/settings/copy` tests if present

**Intent**: Session first, journal words, import boundary.

**Contract**: each new action without a session calls no operation; journal lines carry no `@`; `test_mail=` words per
result; `recipients-form.tsx` imports nothing from `src/core` (import test); props never read `MAIL_TO`; follow-up 13
words.

### Success Criteria:

#### Automated Verification:

- Action, props and import rows green; no journal line or prop contains `MAIL_TO`'s value or an `@` outside the owner's own stored list prop
- `scripts/ui-literals.test.ts` green (no literal colour, no arbitrary value)
- Deliberate breaks, each red then restored: (a) drop `requireSession` from `sendTestMailAction` → the session row red; (b) import `src/core/settings/test-mail` into `recipients-form.tsx` → the import row red; (c) pass `fallback: "env"` from the action → the Phase 2 meta row stays green but the portal no_list action row red. Meta-check: (c) proves the action's argument, not the operation
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E (existing settings specs unchanged) green; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [human] Owner confirms the product defaults this run chose: test-mail cap 5 per Warsaw day, all recipients in `To` (not `Bcc`), a store fault still sends to `MAIL_TO` and alerts (`recipients-store`), a partial RCPT rejection alerts (`recipients-rejected`), DESIGN-GAP copy G1–G3
- [human] Owner confirms the PRD reading (FR-013 „wysłać mail testowy”): the portal's test mail goes through the portal's SMTP copy (`portal.env`), not the Friday one, and needs a saved list — the portal cannot test `MAIL_TO`
- [visual] „Adresy digestu” screenshots at 1280 and 400 px, light and dark, of every state: server default (MAIL_TO in force), saved list, validation refusal keeping the typed text, test mail sending, sent, partial, failed, uncertain, cap, SMTP not configured, store unavailable — reached as the Implementation Note below says, never through `data/`
- [reviewer] Card reuses `Card`/`Input`/`Button`/`FormMessage`; copy matches G1/G2 above; DESIGN-GAP comments present

**Implementation Note**: phase commit only on the local gate. Visual gate (plan review F6), one scratch engine root only
(an E2E run's `$AI_DIGEST_E2E_DIR/root` after `engine-seed` and `setup`, whose `portal.db` holds the saved session), the
visual portal `scripts/portal-local.sh serve 3101` with the E2E `webServer` env and the sink on its port, never `data/`:
- through the product: server default, saved, refusal, sending, sent; partial = a list with `SINK_REJECT_ADDRESS` and
  one accepted address; **failed** = a list holding only `SINK_REJECT_ADDRESS` (every RCPT refused → `EENVELOPE`, a
  certain failure); cap = five sends, then the sixth click;
- **uncertain**: restart the visual portal with `SMTP_PORT` pointing at a port nothing listens on (connection error
  without a reply code is not certain → `uncertain`);
- **SMTP not configured**: restart it without `SMTP_HOST` — the session survives, `readSessionConfig` needs no SMTP name;
- **store unavailable**: in that scratch root only, replace `data/settings.db` (and `-wal`/`-shm`) by a non-database file
  and reload. This edits a throw-away test root, not product data (profile § 9's rule is about `data/` and real stores);
  the screenshot names the method.

---

## Phase 4: Wrapper and ops words, runbook, AGENTS and the seam sweep

Driver: tdd (mixed: wrapper reasons and filter test-first, runbook/AGENTS/seam sweep inline)
Driver why: `mode_friday` has no reason classifier and `ad-ops-root` drops `test_mail=`; dry-run and filter rows fail first.
Full e2e in phase gate: no

### Overview

The Friday run records why it alerted; the journal keeps the new portal word; the docs match Phases 1–4.

### Changes Required:

#### 1. Friday reasons

**File**: `deploy/systemd/ai-digest-run.sh` (`mode_friday`, a `friday_reasons` helper beside `daily_alerts`, header comment)

**Intent**: Mirror `settings-store`: a fixed grep on the captured `send` output.

**Contract**: `friday_alerts "$name" "$rc"` is called **inside `step`**, beside `if [[ "$MODE" == daily ]]; then
daily_alerts …`, before `rm -f "$OUT_FILE"` (the capture file does not survive `step`; plan review F1), for any `rc`:
`^send: recipients=env .*store=(too_new|unreadable|invalid)( |$)` → reason `recipients-store`;
`^send: week=[0-9]{4}-W[0-9]{2} sent .* rejected=[1-9][0-9]*$` → `recipients-rejected` (anchored at the line end, where
Phase 1 puts the word); both through `check_fail`'s form into `RUN_REASONS` (the Friday record), each at most once. Exit
unchanged (the step's code already alerts).

#### 2. Journal filter

**File**: `deploy/ops/ad-ops-root` (`portal:` word list)

**Contract**: adds `test_mail=`, `sources=` (if not already matched) and `prompt_image=`.

#### 3. Tests

**File**: `deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/ad-ops.test.ts`

**Contract**: friday dry runs with stubbed `send` output: store fallback → `recipients-store`; rejected → `recipients-rejected`;
`recipients=data count=2` → no reason; an old image's output (no `recipients=` line) → no reason (rollback: new wrapper,
old image). `ad-ops runs` keeps a `portal: test_mail=sent recipients=2` line and the follow-up-13 words.

#### 4. Docs and seam sweep

**File**: `deploy/README.md` (§ 7 `MAIL_TO` becomes the fallback digest address and stays the alert address; § 15 Friday
reasons, `test_mail=`, `sources=`/`prompt_image=`; § 16 `/settings` „Adresy digestu” and the transport note, optional
engine-path proof `docker run … --env-file secrets.env <image> test-mail`; rollback note: the previous image mails
`MAIL_TO` only), `AGENTS.md` (Settings bullet: recipients, `test_mail=`, new words; Commands: `settings
set-recipients|default-recipients`, `test-mail`, the `send: recipients=` line and ` rejected=`), `.env.example` comment on
`MAIL_TO`

**Intent**: Runbook and agent guide match the code; no stale helper or comment.

**Contract**: grep finds one `parseRecipients`, one `warsawDayStart`, one `smtpWord` definition; no comment still says
`MAIL_TO` is the only digest address; no address, host name or IP in the diff (placeholders `owner@example.invalid`).
Follow-up bookkeeping (plan review F9): `context/archive/2026-11-16-team-summary-share/follow-ups/review-fixes.md`
„recent-recipients” (Trigger names S-09) gets `Re-deferred by digest-recipients-test-mail: the digest list is a different
audience (plan „What We're NOT Doing”)`; `context/archive/2026-11-13-portal-proc-lookup/follow-ups/review-fixes.md` § 1
(Trigger: an edit of `ai-digest-run.test.ts`) gets `Closed in substance: afterAll removes only the dirs in made[]
(checked by digest-recipients-test-mail p4)`.

### Success Criteria:

#### Automated Verification:

- Friday dry-run and ad-ops filter rows written first and seen red, green after; existing friday rows green unchanged
- Deliberate breaks, each red then restored: (a) run the greps only when `send` exits 0 → the store-fallback row (send exits 1) red; (b) drop `test_mail=` from the filter → the ad-ops row red. Meta-check: the rollback row (old image output) proves the new wrapper stays quiet over an old image
- Shellcheck v0.11.0 over the shell files clean (sandbox disabled)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` (sandbox disabled)
- Seam sweep grep: one definition each of `parseRecipients`, `warsawDayStart`, `smtpWord`; no stale `MAIL_TO`-only text in `deploy/README.md`, `AGENTS.md`, `src/core/run-send.ts`
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] Seam sweep: wrapper header, `ad-ops-root`, runbook §§ 7, 15, 16 and AGENTS.md match Phases 1–4; no address, host name or IP in the diff
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha, 40 hex> ops-check` shows `::: shellcheck (<n> files)` with no finding and ends `ALL PASSED` (as `.ci-local/9a9db14…/ops-check.log`: `::: shellcheck (21 files)`, `ALL PASSED`)
- [human] After the verified deploy, reinstall `deploy/` (runbook § 15 „Reinstalacja po zmianie w `deploy/`”): rsync `deploy/` to the server's deploy directory and run `install-ops.sh`; until then the Friday alert still fires on exit 1 but records no reason, and `test_mail=` lines are cut from `ssh ad-ops runs`
- [human] First Friday send after the owner stores a list: `ssh ad-ops runs` shows `run: mode=friday step=send exit=0` and no `recipients-*` reason (it keeps only `run: mode=` lines, never `send:`); the maintainer reads `send: recipients=data count=<n>` and `sent` in the Friday unit's journal on the server, and every stored address received the digest
- [human] One live test mail from production `/settings` arrives at every stored address; `ssh ad-ops runs` shows `portal: test_mail=sent recipients=<n>`

**Implementation Note**: phase commit only on the local gate. Rollback: an old wrapper never greps the new lines (the exit
code still alerts); the new wrapper over an old image sees no `recipients=` line and stays quiet.

---

## Phase 5: E2E — recipients and the test mail in the browser

Driver: e2e
Driver why: the journey crosses the session, Server Actions, `settings.db` and the SMTP sink, built by Phases 1–3 (test-plan risk #1: the digest must not silently go to the wrong place; #7 for no secret in the page).
Full e2e in phase gate: yes

### Overview

One reviewed spec group in `tests/e2e/settings.spec.ts` (serial, shared `settings.db`), plus an anonymous row.

### Changes Required:

#### 1. Specs

**File**: `tests/e2e/settings.spec.ts`, `tests/e2e/settings.anon.spec.ts`

**Intent**: Prove what only the rendered page shows.

**Contract** (titles carry the risk id):
- `digest-recipients (risk #1): with nothing stored the card says the server address is in force and the test mail asks for a saved list` — „Obowiązuje adres z serwera (MAIL_TO).” visible, the env's `MAIL_TO` value not in the page; the test click → no_list copy; the sink gets nothing.
- `digest-recipients (risk #1): an invalid list is refused and the typed text stays; a valid list survives a reload` — `a@e2e.invalid, nope` → refusal copy naming `nope`, the input still holds the text; then two addresses → saved, reload shows them normalised.
- `digest-recipients (risk #1): the test mail reaches every saved address through the SMTP sink, a refused one is reported` — sent: one sink mail with both in `To`, subject „AI Digest — mail testowy”, copy „Przekazano do wysyłki”; then with `SINK_REJECT_ADDRESS` added → partial copy names it.
- `digest-recipients (risk #1): restoring the server address removes the stored list` — reset → server-state copy after reload.
- anon: `settings-gate: an anonymous Server Action POST to /settings sends no test mail` — no existing spec calls a Server
  Action anonymously (plan review F7): `request.post("/settings", { headers: { "Next-Action": "<any 40-hex id>" }, maxRedirects: 0 })`
  is answered by the proxy (redirect to `/login?next=…`, never 200 with data) and the sink's mailbox gains no mail;
  `requireSession` inside the action itself is proven by the Phase 3 unit row, not here.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/settings.spec.ts tests/e2e/settings.anon.spec.ts` green with the new tests
- Deliberate breaks, each red then restored: (a) send `to: list[0]` in `sendTestMail` → the both-in-To row red; (b) clear the form on refusal → the typed-text row red; (c) render `MAIL_TO` in the server state → the no-value row red. Meta-check: all three breaks are product code, read through the sink and the page, so the spec proves delivery addressing and the page, not a mock
- Full suite `pnpm exec playwright test` = baseline + delta, green; ports 3102 and 3103 free after
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green

#### Manual Verification:

- [reviewer] Specs follow `.claude/skills/10x-e2e/references/e2e-quality-rules.md`: role/text locators, no fixed sleeps, state through the product and the sink only; the serial group restores the server default at its end so other specs see no list

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Parser (moved), store accessors, `setRecipients`/`resetRecipients`, `effectiveRecipients` words, cap claim and day
  reset, compose, every `sendTestMail` result, CLI lines, redaction of a list.

### Integration Tests:

- `runSend` and `sendTestMail` against an in-process `smtp-server` (never a real host).
- Wrapper Friday dry runs; `ad-ops-root` filter; `install-ops.test.sh` in a container.

### Manual Testing Steps:

1. Visual gate of the card (Phase 3 row).
2. After deploy and reinstall: one live test mail; the first Friday `send: recipients=data`.

## Performance Considerations

One extra small read of `settings.db` per `send` run and per test mail; nothing hot.

## Migration Notes

None: two new keys in the existing `settings` table (`digest_recipients`, `test_mail_day`), track stays `0001`, so the
migration-triggered follow-ups (filters-prompts-model 8, usage-metering 4 and 7) do not fire. Rollback: the previous
image's readers ignore the keys and its `send` mails `MAIL_TO`; the backup snapshot now carries the digest addresses
inside `settings.db` (personal data, like `share.db` recipients).

## References

- Research: `context/changes/digest-recipients-test-mail/research.md`
- Change identity and scope: `context/changes/digest-recipients-test-mail/change.md`
- PRD: `context/foundation/prd-v3.md` FR-013–FR-016; test plan `context/foundation/test-plan.md` risks #1, #6, #7
- Precedents: `src/core/settings/effective.ts` `effectiveSummariseConfig`; `src/core/share/operations.ts` `sendShare`;
  `src/core/db/settings.ts` `readPoolRows`/`setPoolRows`; `deploy/systemd/ai-digest-run.sh` `daily_alerts`
- Follow-ups 11, 13, 14: `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md`
- Format examples: `context/archive/2026-11-17-filters-prompts-model/plan.md`, `context/archive/2026-11-18-silent-fallback-alarms/plan.md`

## Open Risks & Assumptions

- The portal test proves the portal's SMTP copy, not the Friday one; the daily `check-mail` proves the Friday copy can
  connect and authenticate, and the CLI `test-mail` under `--env-file secrets.env` is the maintainer's optional full proof.
- `To` shows every recipient to every other; acceptable for the owner's own list (owner row below).
- A typo-but-valid address (`owner@exmaple.invalid`) is stored; the test mail is the owner's way to catch it.
- Until the reinstall, the Friday record carries no reason for a recipients alert (the alert itself fires).

## Known risks

From the plan review (`reviews/plan-review.md`):
- Phase 1 is the largest phase (parser move, store, operations, effective read, `send`, CLI, follow-up 11, nine test
  files). If its agent nears the context limit, the CLI `settings` commands (§ 6) are the part to hand over as a
  continuation, not a new phase.
- E2E under `CI=1` retries a failed serial group twice; each attempt sends two test mails, so a third attempt could meet
  the cap of 5 (`settings.db`, and with it `test_mail_day`, is wiped per run by `engine-seed`). Local runs use no retries
  and E2E is not a `ci-local` job yet; a cap refusal in a retry reads as a cap failure, not a flake.
- The test mail has no cross-process in-flight guard (CLI and portal); the cap bounds it and a duplicate test mail is
  harmless.

## Autonomous decisions

- **Test mail through the portal transport only, copy says so** (research § 5). Rejected: manual-run spool kind, both.
  Why: no grammar change or reinstall dependency; daily `check-mail` covers the Friday credentials. Would change: the owner
  wants the Friday credentials proven from the portal, or the two copies diverge.
- **Portal test needs a stored list (`fallback: "none"`); CLI falls back to `MAIL_TO`.** Rejected: one fallback for both
  (the E2E env sets `MAIL_TO`, production `portal.env` does not, so the portal would behave differently in tests).
  Would change: `MAIL_TO` added to `portal.env` by owner decision. This narrows FR-013's „wysłać mail testowy” to „after
  saving a list” in the portal — `[human]` row 3.6.
- **Test-mail cap 5 per Warsaw day, counted before the send, refusals not counted.** Rejected: share's 10; no cap. Would
  change: the owner sets another value.
- **Store fault → send to `MAIL_TO`, `store=` word, exit ≥ 1, Friday reason `recipients-store`.** Rejected: silent
  fallback; refusing to send. Why: a digest still goes out and the alert says why. Would change: the owner accepts silence.
- **Partial RCPT rejection → marked sent, ` rejected=<n>`, exit 1, reason `recipients-rejected`.** Rejected: treat as
  failure (would resend to the accepted ones). Would change: the owner wants no alert for a partial.
- **One mail, all in `To`.** Rejected: one mail per address (needs per-recipient send state, an engine migration);
  `Bcc`. Would change: the owner wants recipients hidden from each other.
- **Storage: comma-joined normalised list, re-validated on read** (research § 2). Would change: per-address metadata.
- **Follow-ups 11 and 13 folded in** (Phases 1 and 3). Would change: plan review finding them larger.
- **Second reason `recipients-rejected`** added beyond research (one grep, same helper). Would change: plan review
  preferring the exit code alone.
- **Five phases: tdd, tdd, impl, tdd, e2e**; wrapper/docs phase before E2E so the seam sweep sits in the last non-E2E
  phase. Rejected: a separate docs/review phase. Would change: plan review asking a split.
- **DESIGN-GAP copy G1–G3** proposed in Phases 2–3 (kit strings kept where they exist); owner confirmation is the
  `[human]` row 3.5.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run
  (contract rule 1); answers from research, `change.md`, the handoff and the step prompt.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Recipients store, effective read and `send` on the list

#### Automated

- [x] 1.1 New rows (store accessors, setRecipients refusals and no-file, effectiveRecipients words, send list/partial/fallback lines, CLI set/default/show, commitPromptVersion fault) written first, seen red, green after — a59a22f
- [x] 1.2 Byte identity: existing run-send week lines and share rules rows unchanged; rollback-proof row green; login and notify-failure ignore the stored list — a59a22f
- [x] 1.3 Deliberate breaks: to config.to, no store= exit raise, redactor masks first address only, three-transaction prompt save — each red then restored — a59a22f
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — a59a22f

#### Manual

- [x] 1.5 [reviewer] No address in any output, tail or snapshot; MAIL_TO still required; notify-failure and check-mail unchanged — impl-review 2026-11-18

### Phase 2: Test-mail operation, cap and CLI

#### Automated

- [x] 2.1 New rows (each result word, cap 5 + day reset + refusal not counted, fallback none vs env, CLI line) written first, seen red, green after — f259e8e
- [x] 2.2 Share tests unchanged after the helper move; one warsawDayStart and one smtpWord in src/ — f259e8e
- [x] 2.3 Deliberate breaks: slot claimed before refusals, fallback none using MAIL_TO, cap 6 — each red then restored — f259e8e
- [x] 2.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — f259e8e

#### Manual

- [x] 2.5 [reviewer] Test mail is Polish, names its source, carries no server value; rejected addresses never logged — impl-review 2026-11-18

### Phase 3: `/settings` card „Adresy digestu” and Server Actions

#### Automated

- [x] 3.1 Action, props and import rows green; no journal line or prop carries MAIL_TO's value or an address outside the owner's own list prop — 0104a25
- [x] 3.2 ui-literals test green — 0104a25
- [x] 3.3 Deliberate breaks: requireSession dropped, core import in the client leaf, fallback env from the action — each red then restored — 0104a25
- [x] 3.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — 0104a25

#### Manual

- [x] 3.5 [human] Owner confirms the product defaults: test-mail cap 5/day, To (not Bcc), store-fault send to MAIL_TO with alert, partial rejection alerts, DESIGN-GAP copy G1–G3 — decyzja właściciela 2026-11-18: akceptuję (limit 5/dzień, To, MAIL_TO + alarm przy awarii listy, osobny alarm odrzuceń, teksty G1–G3)
- [x] 3.6 [human] Owner confirms the PRD reading: the portal test mail goes through the portal's SMTP copy and needs a saved list (the portal cannot test MAIL_TO) — decyzja właściciela 2026-11-18: akceptuję (test przez SMTP portalu, kopię silnika sprawdza check-mail)
- [x] 3.7 [visual] Adresy digestu screenshots 1280 and 400 px, light and dark: server default, saved list, validation refusal, sending, sent, partial, failed, uncertain, cap, SMTP not configured, store unavailable (scratch root per the Phase 3 note)
- [x] 3.8 [reviewer] Card reuses Card/Input/Button/FormMessage; copy matches G1/G2; DESIGN-GAP comments present — impl-review 2026-11-18

### Phase 4: Wrapper and ops words, runbook, AGENTS and the seam sweep

#### Automated

- [x] 4.1 Friday dry-run and ad-ops filter rows written first, seen red, green after; existing friday rows unchanged — db8d11a
- [x] 4.2 Deliberate breaks: greps only on send exit 0, test_mail= dropped from the filter — each red then restored; rollback row (old image output) quiet — db8d11a
- [x] 4.3 Shellcheck v0.11.0 over the shell files clean — db8d11a
- [x] 4.4 install-ops.test.sh in ubuntu:24.04 ends ALL PASSED — db8d11a
- [x] 4.5 Seam sweep grep: one parseRecipients, warsawDayStart, smtpWord; no stale MAIL_TO-only text — db8d11a
- [x] 4.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — db8d11a

#### Manual

- [x] 4.7 [reviewer] Seam sweep: wrapper header, ad-ops-root, runbook §§ 7, 15, 16 and AGENTS.md match the code; no address, host name or IP — impl-review 2026-11-18
- [x] 4.8 [reviewer] (CI at ship) ci-local ops-check log shows the shellcheck section with no finding and ends ALL PASSED — CI ci-local@5a5ae54 (reused for 89b3b8e): ops-check `::: shellcheck (21 files)`, ends `ALL PASSED`
- [x] 4.9 [human] After the verified deploy, reinstall deploy/ per runbook § 15 — 2026-11-18 orchestrator after verify 0 on 89b3b8e: install-ops changed ad-ops-root + ai-digest-run; pull script unchanged
- [x] 4.10 [human] First Friday send after a list is stored: ssh ad-ops runs shows the friday send step exit 0 with no recipients reason; the server journal shows send: recipients=data count=<n> and sent; every address received the digest — zweryfikowane 2026-12-04: piątek 04.12 `step=send exit=0`, `alert=no` bez powodów `recipients-*`; właściciel potwierdził, że wszyscy adresaci dostali W49
- [x] 4.11 [human] One live test mail from production /settings reaches every stored address; ssh ad-ops runs shows portal: test_mail=sent recipients=<n> — zweryfikowane 2026-11-26: test_mail=sent recipients=1, właściciel potwierdził doręczenie (H-023)

### Phase 5: E2E — recipients and the test mail in the browser

#### Automated

- [x] 5.1 settings.spec.ts and settings.anon.spec.ts green with the new tests — 406f664
- [x] 5.2 Deliberate breaks: test mail to the first address only, form cleared on refusal, MAIL_TO rendered — each red then restored — 406f664
- [x] 5.3 Full suite baseline + delta green; ports 3102 and 3103 free — 406f664
- [x] 5.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green — 406f664

#### Manual

- [x] 5.5 [reviewer] Specs follow e2e-quality-rules; the serial group restores the server default at its end — impl-review 2026-11-18

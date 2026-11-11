# Digest e-mail delivery and explicit re-send (S-06) Implementation Plan

## Overview

Roadmap slice S-06 (PRD FR-010, FR-011, US-01 e-mail half; test-plan risks #6 and #7): the stored weekly Markdown
digest is sent by e-mail as HTML (same bytes, rendered with HTML disabled) plus a plain-text part, with the subject
`AI Digest W<ww> — <n> warto obejrzeć`. A new command `send [<week>]` sends the current week at most once
(automatic path) and re-sends a chosen week only when the week is named explicitly. A send marker (migration 0006)
closes the window between the SMTP accept and the `sent_at` write, so a repeated or interrupted automatic run never
sends twice. A sent week stops growing. Configuration is six environment variables; without them `send` fails
closed, so production stays inactive until the owner adds them. Reader-facing text is Polish; code and comments
English.

## Current State Analysis

From `research.md` (anchors are file + symbol):

- `src/core/run-build-digest.ts` `runBuildDigest`: one `db.transaction(...).immediate()` does `store.eligible(now)`,
  `store.saveDigest` (upsert), `store.claim`, `store.entries`, `renderDigest`, `deps.writeFile` into
  `digest/<YYYY>-W<ww>.md` for `isoWeek(now)`. A same-week rebuild always appends and rewrites the file
  (markdown-weekly-digest follow-up #1).
- `src/core/db/digests.ts` `createDigestStore`: no reader of a `digests` row and no writer of `sent_at`.
  `src/core/db/migrations/0004_digests.sql`: `digests (week PK with a GLOB check, path, created_at, built_at,
  sent_at)`. Latest migration is `0005_summary_failures.sql`; `src/core/db/open.ts` `migrate` runs one transaction
  per file with gapless numbering; proof pattern `src/core/db/db.test.ts` `describe("migrations")`
  ("applies 0005 to a populated v4 database …").
- `src/core/digest/render.ts` `renderDigest` writes the summary line
  `${total} nowych · ${watch} warto obejrzeć · ${skim} przejrzeć · ${skip} pomiń` as the second block; `counts` are
  not stored. `linkText`/`oneLine` escape no HTML (follow-up #8). There is no HTML anywhere.
- `src/core/cli.ts` `main`: command allowlist + usage string, `.env` loaded with `process.loadEnvFile` (does not
  override the process environment), `summarise` imported lazily. `src/core/fatal.ts` `describeError(err, redact)`
  already takes a redactor; `scrubUserinfo` hides URL userinfo.
- Server: `/opt/ai-digest/secrets.env` (`root:root` 600) reaches the engine through `docker run --env-file`
  (`deploy/README.md` § 7, which says "tylko dwa sekrety"); no `ad-ops` command runs an engine command except the
  probe, and no scheduler exists (S-07). So nothing in production sends after this slice merges.
- Libraries (research § 1, observed in a scratchpad): `nodemailer@10.3.1`, `markdown-it@15.0.3` (ship their own
  types), devDependency `smtp-server@3.21.3` (depends on `nodemailer` exactly `10.3.1` → one copy). pnpm 12.18.0's
  default release-age guard is 1 day and non-strict: a too-new version is silently appended to
  `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`.
- markdown-it `{ html: false }` escapes `<div>`, `<script>`, `<img onerror>` and refuses `javascript:` links;
  `marked` passes all of them through (research § 2).
- nodemailer errors carry `code`, `command`, `response`, `responseCode`; a 535 message can carry the user name and an
  `EENVELOPE` message an address, never observed the password (research § 4, § 7).
- No `context/foundation/lessons.md` exists (nothing to apply). E2E off, no UI, no DESIGN-GAP.

## Desired End State

- `pnpm run send` (automatic path, current ISO week of `now`):
  - six variables missing/blank/invalid → one stderr line naming them, exit 2, no database opened, nothing sent;
  - no `digests` row for the week → `send: week=<label> not built; run build-digest first`, exit 1;
  - `sent_at` set → `send: week=<label> already sent at <iso>; nothing sent`, exit 0, no SMTP connection;
  - `send_started_at` set and `sent_at` NULL → `send: week=<label> uncertain: a send started at <iso> was not
    confirmed; check the inbox, then run send <label>`, exit 1, no SMTP connection;
  - otherwise: compose from the stored file (fail fast), `verify()` the SMTP connection and login (a failure here
    writes nothing, exit 1), then in one immediate transaction re-read the row and the file, compose again and write
    `send_started_at` (committed), send that composition, write `sent_at`, print `send: week=<label> sent`, exit 0; an
    empty week is sent too;
  - every older week with a row and no `sent_at` prints `send: unsent older week=<label>` (exit code unaffected).
- `pnpm run send <YYYY-Www>` (explicit): sends that week whatever its state (sent, uncertain, older); no row → exit 2.
- A send failure prints `send: week=<label> failed stage=<command|-> code=<code|-> marker=cleared|kept | <redacted
  description>` and exits 1; the marker is cleared only when delivery certainly did not happen (rule below).
- `pnpm run build-digest` in a week whose row has `sent_at` or `send_started_at` claims nothing, does not rewrite the
  file, prints `build-digest: week=<label> already sent; nothing added`, exits 0; eligible items wait for the next
  week's build.
- No secret value appears in any output line (tested on values, not names).
- Verify: Vitest green (baseline + 3 files, + new tests); image builds and `scripts/image-smoke.sh` passes with a new
  `send` fail-closed check; live check on a copied database against a local fake SMTP server.

### Key Discoveries:

- The same Markdown file is the source of both parts (`text` = file bytes, `html` = markdown-it of the file), so the
  mail cannot drift from the file; the subject count is parsed from the file's summary line.
- SMTP has no idempotency key: "send, then write `sent_at`" alone is at-least-once (test-plan #6's false
  assumption). The `send_started_at` marker makes the automatic path at-most-once.
- Membership (`digest_items`) stays the claim; the sent-week rule only stops claiming, it invents no time boundary.

## What We're NOT Doing

- No scheduler, no chained `digest` command, no failure e-mail (S-07). No `ad-ops` command for `send`.
- No send history/log table; `sent_at` = the last confirmed delivery.
- No list of recipients (one `MAIL_TO`), no attachments, no images, no per-item HTML template (the HTML is the
  rendered Markdown inside one wrapper).
- No change to `src/core/digest/render.ts` or the Markdown file format; failed-item-retries follow-up #7 (its
  trigger is an edit of `render.ts`) stays open, carried with the reason.
- No folding of an older unsent week into the current one and no automatic catch-up send.
- No real SMTP server, no real mailbox, no credentials written anywhere by the run; no `.env` or `secrets.env` edit.
- No `marked` (plan § 5 named it; replaced by markdown-it, `[human]` row 4.15).

## Implementation Approach

Composition first (pure, test-first, with the dependencies pinned), then the persistent send state and the
sent-week rule in the build (schema + store + build runner), then the `send` runner over SMTP against an in-process
fake server, then ops/docs, image, live check and the seam sweep. Each phase is green on its own.

## Critical Implementation Details

- **State sequencing (automatic path)**: compose (read file, parse subject, render HTML) *before* any write and
  before any SMTP traffic, so a local failure writes nothing (exit 2); then `transport.verify()` (connect, STARTTLS,
  login, quit — nodemailer `Transporter.verify`): any failure → exit 1, nothing written, no marker; then in one
  `.immediate()` transaction re-read the row, re-read the file and compose again (synchronous `readFile`), and only if
  `sent_at` and `send_started_at` are both NULL set `send_started_at` — the composition sent is this in-transaction
  one, so a concurrent `build-digest` (same immediate lock, writes the file inside its transaction) can never add an
  item to the week after the mail was composed and before the marker stops the week from growing (plan-review F2);
  this also makes two concurrent automatic sends safe (the second sees the marker → "uncertain", exit 1); then
  `sendMail`; then `sent_at`. A throw from the `sent_at` write leaves the marker → the next automatic run refuses
  (exit 1), only `send <week>` re-sends.
- **Marker clear rule** (`isCertainlyUndelivered(err)`, applied only to a `sendMail` failure): clear when (a) the
  server sent an explicit refusal (`responseCode` 400–599) to any command, including the end of `DATA` (RFC 5321: a
  non-2xx reply to the end of data means the server did not take responsibility for the message); or (b) `code` ∈
  {`ECONFIG`, `EDNS`, `ETLS`, `EAUTH`, `ENOAUTH`, `EENVELOPE`} (nodemailer 10.3.1 raises these only before the
  message payload: `EENVELOPE` at `MAIL FROM`/`RCPT TO`/the `DATA` command itself, `ETLS` only while upgrading).
  Keep it for everything else — in particular **every `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` without a 4xx/5xx
  `responseCode`, whatever its `command`**: nodemailer 10.3.1 `smtp-connection/index.js` tags socket errors
  (`_onSocketError`), the socket idle timeout (`_onTimeout`) and an unexpected close (`_onClose`) with `command:
  'CONN'` at any stage, including while waiting for the reply to the end of `DATA` (plan-review F1), so `command`
  cannot tell a connect failure from a lost final reply. Connection failures before any SMTP exchange are caught by
  the `verify()` step above, before the marker exists. Also kept: `EMESSAGE`, `ESTREAM`, `EPROTOCOL`, unknown shapes,
  non-objects. Explicit mode on a certain failure restores the row's previous `send_started_at` (the row reads
  exactly as before the attempt).
- **Secrets**: nodemailer `logger`/`debug` stay unset (they would log the AUTH exchange). Every printed error goes
  through `describeError(err, redact)` where `redact` replaces each non-empty value of `SMTP_HOST`, `SMTP_USER`,
  `SMTP_PASS`, `MAIL_FROM`, `MAIL_TO` with `***`, longest first, case-insensitively (a server may echo the login
  or an address in another case; plan-review F5), each value regex-escaped. No line ever prints an address.
- **TLS**: `SMTP_PORT` 465 → `secure: true`; any other port → `requireTLS: true` (never plaintext AUTH). Certificate
  verification stays on; tests inject `tls: { rejectUnauthorized: false }` through deps only, never through env.

## Phase 1: Dependencies and mail composition, test-first

Driver: tdd
Driver why: no HTML rendering, subject parser or mail module exists; pure composition tests can fail first.
Full e2e in phase gate: no

### Overview

Pin the three libraries and build `composeDigestMail`: subject from the stored file's summary line, plain text = the
file, HTML = markdown-it with HTML disabled inside a minimal Polish wrapper (follow-ups markdown-weekly-digest #2,
#8).

### Changes Required:

#### 1. Dependencies

**Files**: `package.json`, `pnpm-lock.yaml`

**Intent**: Exact pins from research, old enough for pnpm's default 1-day guard, no new release-age exclude.

**Contract**: `pnpm add --save-exact nodemailer@10.3.1 markdown-it@15.0.3` and `pnpm add --save-exact -D
smtp-server@3.21.3` (sandbox disabled: pnpm + network). No `@types/*` (all three ship types). `pnpm-workspace.yaml`
must be byte-identical afterwards.

#### 2. Tests (red first)

**File**: `src/core/mail/compose.test.ts` (new)

**Intent**: Pin subject, parts and escaping before writing them.

**Contract**: cases —
- subject: a file produced by `renderDigest` with 3 watch entries for `2026-W45` →
  `AI Digest W45 — 3 warto obejrzeć`; 0 watch → `… — 0 warto obejrzeć`; week `2027-W03` → `W03`; round trip: for
  counts {0, 1, 5} the parsed count equals `renderDigest`'s `counts.watch`; a file without the summary line (or with a
  non-numeric count) throws a `ComposeError` naming the week (nothing to send);
- text part: byte-identical to the input Markdown;
- HTML: starts with `<!doctype html>`, `lang="pl"`, `charset="utf-8"`, a `<style>` block; headings and links render
  (`<h1>`, `<h2>`, `<a href="https://…">`);
- escaping end to end (follow-up #8): an entry titled `Why <div> soup & <script>alert(1)</script>` and a
  `verdict_reason`/`tldr` holding `<img src=x onerror=alert(1)>` and `[t](javascript:alert(1))`, rendered by
  `renderDigest` → HTML contains `&lt;div&gt;`, `&amp;`, `&lt;script&gt;`, and no `<script`, no `<img`, no
  `<div`, no `href="javascript:`;
- an empty week ("Brak nowych pozycji od poprzedniego digestu.") composes normally.

#### 3. Composition

**File**: `src/core/mail/compose.ts` (new)

**Intent**: One pure function; the summary-line pattern lives here and is checked against `renderDigest` by the
round-trip test (render.ts is not edited).

**Contract**: `composeDigestMail(input: { week: string; markdown: string }): { subject: string; text: string; html:
string }`; markdown-it constructed once with `{ html: false, linkify: false, typographer: false }` (set explicitly);
`ComposeError extends Error`. Subject format exactly `AI Digest W${ww} — ${n} warto obejrzeć` (`ww` = the two
digits of the label).

### Success Criteria:

#### Automated Verification:

- After `pnpm add`: `git diff --exit-code pnpm-workspace.yaml` exits 0; `package.json` lists `"nodemailer": "10.3.1"`, `"markdown-it": "15.0.3"` in dependencies and `"smtp-server": "3.21.3"` in devDependencies; `grep -oE "^  nodemailer@[0-9][0-9.]*" pnpm-lock.yaml | sort -u | wc -l` prints 1 (one nodemailer version resolved in the lockfile)
- Red first: with only the test added, `node_modules/.bin/vitest run src/core/mail/compose.test.ts` fails (module missing); every other test file passes
- Green: the same command passes
- Deliberate break + meta-check: (a) `html: true` → the escaping case red (meta-check: the test feeds text through `renderDigest`, so it proves the real file path, not a hand-written Markdown string); (b) take the count from the `przejrzeć` number → the round-trip case red; (c) send `text` through markdown-it → the byte-identical case red. Each restored
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline + 1 file, + new tests); `pnpm build`

#### Manual Verification:

- [reviewer] HTML comes only from markdown-it with `html: false` set explicitly; no other HTML string concatenates third-party text; `render.ts` unchanged

---

## Phase 2: Send state (migration 0006) and the sent-week rule, test-first

Driver: tdd
Driver why: no `send_started_at` column, no send-state store methods and no sent-week guard in the build exist; migration, store and build tests on temporary files can fail first.
Full e2e in phase gate: no

### Overview

Add the send marker with its proof on a populated v5 database (profile § 4), the store methods the sender needs,
and stop a sent or sending week from growing (follow-up #1).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/db/db.test.ts` (`describe("migrations")`), `src/core/db/digests.test.ts`,
`src/core/run-build-digest.test.ts`

**Intent**: Pin the schema change on real data, the state transitions and the build guard.

**Contract**: cases —
- migrations: "fresh open reaches user_version 6" replaces the 5 case; earlier proofs' final `user_version`
  assertions move to 6; new "applies 0006 to a populated v5 database, keeps every row and adds a NULL
  send_started_at": a v5 database (migrate with a directory holding 0001–0005; `foreign_keys = ON` set right after
  opening, before populating, the order `openDatabase` uses) with an accepted video, transcript, summary, a
  `summary_failures` row, two digest rows (one with `sent_at`) and claims → real `migrate` applies 1,
  `user_version` 6, every row of `items`, `transcripts`, `summaries`, `summary_failures`, `digests`, `digest_items`
  intact (values compared), `send_started_at` NULL on both digest rows, `sent_at` preserved; `PRAGMA
  foreign_key_check` empty; "throws on a database newer than the code" uses a version above 6;
- store: `digest(week)` returns `{ week, path, sentAt, sendStartedAt }` or `undefined`; `beginSend(week, at, mode)`
  in `auto` mode sets the marker only when both columns are NULL and returns the prior state (`'fresh' | 'sent' |
  'uncertain' | 'missing'`), in `explicit` mode always sets it and returns the previous `sendStartedAt`;
  `markSent(week, at)` sets `sent_at`; `restoreSendStarted(week, prev)` writes back the previous value;
  `unsentOlder(week)` lists labels `< week` with `sent_at` NULL, ascending;
- build-digest: week W46 built and `sent_at` set, a new eligible item → rebuild in W46 claims nothing, file bytes and
  `built_at` unchanged, prints `build-digest: week=2026-W46 already sent; nothing added`, exit 0; the same item is
  listed in W47's build (not lost); same with only `send_started_at` set; an unsent W46 still rebuilds as today.

#### 2. Migration, store, build guard

**Files**: `src/core/db/migrations/0006_send_started.sql` (new), `src/core/db/digests.ts`,
`src/core/run-build-digest.ts`

**Intent**: Additive column; prepared statements in `createDigestStore`; the guard runs inside the existing build
transaction, before `saveDigest`.

**Contract**: `0006_send_started.sql` = `ALTER TABLE digests ADD COLUMN send_started_at TEXT;` (forward-only, no
`BEGIN`/`COMMIT`). `DigestStore` gains `digest`, `beginSend`, `markSent`, `restoreSendStarted`, `unsentOlder` as
above. `runBuildDigest` exit codes unchanged (0 / 1 / 2); the guard returns 0 before any claim or file write.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests changed, `node_modules/.bin/vitest run src/core/db src/core/run-build-digest.test.ts` fails on the new cases; every other test file passes
- Green: the same command passes (sandbox disabled: the build-digest entry-point cases spawn `tsx`)
- Deliberate break + meta-check: (a) append `UPDATE digests SET sent_at = NULL;` to 0006 → the populated-v5 proof red while fresh open stays green (meta-check: the proof compares data, not only schema); (b) `beginSend` in `auto` mode ignoring `send_started_at` → the uncertain-state case red; (c) guard only on `sent_at` → the marker-only build case red; (d) guard placed after `claim` → the file-unchanged case red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + 1 file, + Phase 1–2 tests); `pnpm build`

#### Manual Verification:

- [reviewer] `0006_send_started.sql`: forward-only, no `BEGIN`/`COMMIT`, numbered without a gap, adds one nullable column; the proof runs on a populated v5 database with `foreign_keys = ON`; no test opens `data/ai-digest.db`

---

## Phase 3: The `send [<week>]` command over SMTP, test-first

Driver: tdd
Driver why: no `send` command, config reader, transport factory, error classifier or redactor exists; runner tests against an in-process `smtp-server` on 127.0.0.1 can fail first.
Full e2e in phase gate: no

### Overview

Wire composition and send state into a fail-closed command with at-most-once automatic sending, explicit re-send,
error classification and value-level secret redaction (FR-010, FR-011, test-plan #6, #7).

### Changes Required:

#### 1. Tests (red first)

**Files**: `src/core/mail/smtp.test.ts` (new), `src/core/run-send.test.ts` (new)

**Intent**: Prove the SMTP conversation and the state machine against a real server object bound to
`127.0.0.1` port 0 (`smtp-server`, `logger: false`), never a network host.

**Contract**: cases —
- config (`smtp.test.ts`): all six present → config; each missing or blank → listed by name; `SMTP_PORT` `abc`,
  `0`, `70000` → named; `MAIL_TO` with `,`, `;`, whitespace or not exactly one `@` → named; the error text never
  contains any value; port 465 → `secure: true`, 587 → `requireTLS: true` and `secure: false`;
- classifier (`smtp.test.ts`, table): each rule of `isCertainlyUndelivered` (a)/(b) → true; `{ code: "ECONNECTION" |
  "ESOCKET" | "ETIMEDOUT", command: "CONN" }` with no `responseCode` → **false** (the shape nodemailer gives a lost
  reply after `DATA`); `ECONNECTION` with `responseCode: 421` → true; `command: "DATA"` with no `responseCode` →
  false; `EMESSAGE`, `ESTREAM`, `EPROTOCOL`, `{}`, a string, `undefined` → false;
- redactor: a message holding user, password, host, both addresses → none of the values survive; a value that is a
  substring of another is still fully removed (longest first); the login echoed upper-cased is removed too; a value
  holding regex metacharacters (`a+b.c`) is removed literally; empty values are ignored;
- runner (`run-send.test.ts`, temporary root + database, fake server with STARTTLS and the injected
  `tls.rejectUnauthorized: false`):
  - automatic happy path: server receives one message; envelope from/to match; decoded `Subject` = the composed
    subject; the body has a `text/plain` part equal to the file and a `text/html` part; `sent_at` set,
    `send_started_at` set; exit 0;
  - second automatic run → `already sent`, exit 0, server message count still 1, no connection opened;
  - explicit `send <week>` after that → count 2, `sent_at` moved; exit 0;
  - interruption (test-plan #6): `markSent` made to throw after the server's 250 → exit 1, marker kept, `sent_at`
    NULL; the next automatic run → `uncertain … run send <label>`, exit 1, count still 1; `send <label>` → count 2;
  - failure stages against the fake server: AUTH rejected (535) at `verify()` → exit 1, no marker ever written,
    `sent_at` NULL, a later automatic run sends; port with no listener → the same (exit 1, nothing written); AUTH
    accepted at `verify()` but rejected (535) in `sendMail` (the fake server's `onAuth` accepts the first login only)
    → marker cleared; RCPT rejected (550) → cleared; DATA end rejected (554) → cleared; **real lost-reply shape**: the
    fake server's `onData` drains the message and never calls back, with a short `socketTimeout` injected through
    the test deps → nodemailer's own `ETIMEDOUT`/`CONN` error → marker kept, exit 1, the next automatic run says
    `uncertain`, server message count unchanged (no synthetic error object); explicit mode on a certain failure of a
    sent week → `send_started_at` back to its previous value, `sent_at` unchanged;
  - concurrent build (plan-review F2): a `build-digest` claim injected between the first compose and the send
    transaction (through a deps hook or by running `runBuildDigest` from the `verify` stub) → the mail sent contains
    the newly claimed item (the in-transaction composition), and a build after the marker claims nothing;
  - leak test (risk #7): the fake server's `onAuth` rejects with a message echoing the received username and
    password; config values are distinctive strings; captured stdout+stderr contain none of the five redacted values
    (asserted on each value), the line contains `***`;
  - fail closed: no env → exit 2, the stderr line names all six, the database file is not created/opened; `--force`,
    two arguments, a malformed week (`2026-46`, `2026-W4`) → usage, exit 2; explicit week with no row → exit 2;
    automatic with no row → `not built`, exit 1; row whose file is missing or lacks the summary line → exit 2,
    nothing sent, no marker;
  - empty week is sent; an older unsent week prints `send: unsent older week=<label>` and is not sent;
  - real entry point under `tsx` with an `AI_DIGEST_ROOT` temp dir and the six names deleted from the spawned
    environment (the developer's shell may hold them) → exit 2 naming `SMTP_HOST`.

#### 2. SMTP module and runner

**Files**: `src/core/mail/smtp.ts` (new), `src/core/run-send.ts` (new), `src/core/cli.ts`, `package.json`

**Intent**: Mirror `run-build-digest.ts`: `runSend(deps, args): Promise<number>` with `defaultRunSendDeps(root)`;
the CLI loads it lazily (like `summarise`) so other commands never load nodemailer or markdown-it.

**Contract**: `readMailConfig(env): { ok: true; config: MailConfig } | { ok: false; problems: string[] }`
(`problems` = variable names); `createTransport(config, extra?: { tls?: object })` → nodemailer transport with
`secure`/`requireTLS` as above, timeouts (`connectionTimeout`, `greetingTimeout` 30 s, `socketTimeout` 60 s), no
`logger`/`debug`; `isCertainlyUndelivered(err: unknown): boolean`; `redactor(config): (s: string) => string`.
`RunSendDeps { root, env, openDatabase, now, readFile /* synchronous: called inside the immediate transaction */,
transport: (c: MailConfig) => { verify(): Promise<unknown>; sendMail(m): Promise<unknown> }, out, err }`. Exit codes: 0 sent or already sent; 1 send failed, uncertain week, or current week not built; 2 usage,
configuration, database cannot open, explicit week without a row, file missing or unparsable. CLI usage string gains
`send [<YYYY-Www>]`; `package.json` script `"send": "tsx src/core/cli.ts send"`.

### Success Criteria:

#### Automated Verification:

- Red first: with only the tests added, `node_modules/.bin/vitest run src/core/mail/smtp.test.ts src/core/run-send.test.ts` fails (modules missing); every other test file passes
- Green: the same command passes (sandbox disabled: the entry-point case spawns `tsx`; the fake server listens on 127.0.0.1 only)
- `rg -n "listen\(" src/core/mail src/core/run-send.test.ts` shows only `127.0.0.1` binds; `rg -n "logger:\s*true|debug:\s*true" src/core/mail src/core/run-send.ts` prints nothing
- Deliberate break + meta-check: (a) write `sent_at` before `sendMail` and drop the marker → the interruption case red (meta-check: the test reads the table and the server's message count, not a log line — the "mock that does not check state" forbidden by test-plan #6); (b) print `err.message` without `redact` → the leak test red on the username value (meta-check: it asserts values, not variable names); (c) `isCertainlyUndelivered` returns true for `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` with `command: "CONN"` (the plan's original rule (c)) → the real lost-reply case red (meta-check: the error comes from nodemailer itself, not a hand-made object); (e) compose only outside the transaction → the concurrent-build case red; (d) `secure: false, requireTLS: false` for 587 → the STARTTLS assertion (`session.secure` at AUTH) red. Each restored
- Local gate green in contract order (sandbox disabled for Vitest; baseline + 3 files, + Phase 1–3 tests); `pnpm build`

#### Manual Verification:

- [reviewer] Automatic path is at-most-once: the marker is committed before any SMTP traffic and only `send <week>` sends a sent or uncertain week; no line prints an address or a secret; no test contacts a non-loopback host

---

## Phase 4: Ops, docs, image, live check and seam sweep

Driver: impl
Driver why: documentation, `.env.example`, the image smoke script and bookkeeping have no failing unit test to lead them; behaviour is already covered by Phases 1–3.
Full e2e in phase gate: no

### Overview

Make the command discoverable and operable: env names, server runbook with the owner's activation steps, image smoke
check (with observability #14's fix since the script is edited), follow-ups bookkeeping, a live check against a
local fake SMTP server on a copied database, and the seam sweep.

### Changes Required:

#### 1. Environment and agent docs

**Files**: `.env.example`, `AGENTS.md`

**Intent**: `.env.example` gains the six names with empty values and one comment each (port 465 = implicit TLS,
otherwise STARTTLS required; `MAIL_TO` is one address; local `.env` only, never committed). `AGENTS.md`: a `pnpm run
send [<YYYY-Www>]` command entry (automatic vs explicit, the marker, exit codes 0/1/2, fail-closed config, the six
names, never prints values, lazy import), `build-digest` note on a sent week, Project Structure (`src/core/mail/`,
`run-send.ts`, migration 0006 in `db/`), `.env.example` line listing the new names.

#### 2. Server runbook

**File**: `deploy/README.md` § 7

**Intent**: Replace "tylko dwa sekrety" with the full list (two engine secrets + six mail variables, mail optional:
without them `send` exits 2 and sends nothing), add the `--env-file` format rule (Docker CLI reference for `docker
run --env-file`: `<variable>=value` lines, `#` comments only at line start, a `#` elsewhere is part of the value;
quotes are not documented as stripped, so write values without quotes, no spaces around `=`, no `export`), and the
one-off build + send example (`build-digest`, then `send <week>`) with placeholders only, no real host.

#### 3. Image smoke

**File**: `scripts/image-smoke.sh`

**Intent**: Prove `send` loads in the image (nodemailer and markdown-it present, `smtp-server` absent) and fails
closed without network: `docker run --rm --network none "$img" send` → exit 2, output names `SMTP_HOST`. Because the
script is edited, fix observability-fixes #14 / markdown-weekly-digest #7: every bare `$(docker run …)` capture gets
`|| fail "<what>"` so a missing binary prints a `FAIL:` line; and observability-fixes #25 (same trigger, "with item
14"; plan-review F3): the youtube-transcript CONNECT-403 check counts the text `Proxy response (403)` instead of a
bare `403` anywhere on the row (`ms=1403` would match) — the row detail carries `Proxy response (<status>) !== 200
when HTTP Tunneling` (`deploy/README.md` § 12, `primary.ts` `PROXY_FAILURE`); confirm the four rows match in the
smoke run before relying on it.

**Contract**: new line `PASS: send fails closed without SMTP configuration`; `docker run --rm --entrypoint sh "$img"
-c 'test ! -d /app/node_modules/smtp-server'` → `PASS: smtp-server not in the image`.

#### 4. Follow-ups bookkeeping

**Files**: `context/changes/digest-email-delivery/follow-ups/review-fixes.md` (new); archived
`context/archive/2026-11-11-markdown-weekly-digest/follow-ups/review-fixes.md`,
`context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md`

**Intent**: Under each closed item add `Closed by digest-email-delivery (S-06), phase <n>: <what>`:
markdown-weekly-digest #1 (sent week does not grow; older unsent week kept and reported, sent by `send <week>`),
#2, #7, #8; observability-fixes #14, #25. New file, each with `Trigger:`: failed-item-retries #7 carried (render.ts not
edited; trigger unchanged); first real send — inbox vs spam (`[human]` 4.12); S-07 must chain `build-digest` →
`send` and map exit 1 (`not built`, `uncertain`, failed) to its failure e-mail and decide catch-up of an older
unsent week; weeks built on the server before this slice (if any) appear as `unsent older week` lines on the first
`send` (S-07 first server run).

#### 5. Image and live check

**Intent**: `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local`
(sandbox disabled), all `PASS`. Live check: `ROOT=/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/<session>/scratchpad/s06-live`
(absolute literal; guard `[ -n "$ROOT" ]` and not the repo); `cp` `data/ai-digest.db{,-wal,-shm}` and
`data/channels.json` into `$ROOT/data/`; record `stat` mtime of `data/ai-digest.db` before. In the scratchpad:
generate a self-signed cert for `IP:127.0.0.1` with `openssl`, start a fake server script (`smtp-server` resolved
from the repo with `createRequire`, key/cert from that file, bound to 127.0.0.1 port 0, saving each message to
`$ROOT/inbox/`). Run with `AI_DIGEST_ROOT="$ROOT" NODE_EXTRA_CA_CERTS=<cert> SMTP_HOST=127.0.0.1
SMTP_PORT=<port> SMTP_USER=live-user SMTP_PASS=live-pass-<random> MAIL_FROM=from@example.test
MAIL_TO=to@example.test` (fake values only, in the command environment, never in a file): `pnpm run build-digest`;
`pnpm run send` (exit 0, one file in inbox; quote the decoded subject and confirm the HTML part has no `<script`);
`pnpm run send` again (`already sent`, exit 0, still one file); `pnpm run build-digest` (`already sent; nothing
added`); `pnpm run send <label>` (two files); `pnpm run send` with `SMTP_PASS` unset (exit 2, names it); grep all
output for `live-pass` → nothing. Confirm `data/ai-digest.db` mtime unchanged and no repo `digest/` change; stop the
server; remove `$ROOT`. Never `ANTHROPIC_API_KEY`, never a real SMTP host.

#### 6. Seam sweep

**Intent**: one summary-line pattern (in `compose.ts` only); one redactor; no duplicated week-label regex if
`week.ts` already offers one (reuse or add a single exported `WEEK_LABEL_RE`); no stale comment saying `sent_at` is
unused or that the build always rewrites the week; `AGENTS.md` (send command, exit codes, six env names, migration
0006); `.env.example`; `deploy/README.md` § 7; usage string in `cli.ts` lists `send`.

### Success Criteria:

#### Automated Verification:

- `docker build --platform linux/amd64 -t ai-digest:local .` succeeds and `scripts/image-smoke.sh ai-digest:local` exits 0 with `PASS: send fails closed without SMTP configuration` and `PASS: smtp-server not in the image` (sandbox disabled)
- Deliberate break + meta-check (smoke): run the new check against `ai-digest:local` with the expected exit code changed to 0 in a scratch copy of the script → `FAIL:` line, non-zero exit (meta-check: the check reads the exit code, not only the output); and with `yt-dlp` renamed in the capture (`--entrypoint yt-dlpx`) → a `FAIL:` line appears (observability #14 proven); and with the #25 pattern changed to `Proxy response (407)` → the CONNECT-403 check prints `FAIL:` (meta-check: it reads the status text, not a bare number)
- Shell lint: `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` exits 0
- Seam sweep: `rg -n "warto obejrzeć" src/core --glob '!*.test.ts'` shows only `render.ts` and `compose.ts`; `rg -n "SMTP_HOST|SMTP_PORT|SMTP_USER|SMTP_PASS|MAIL_FROM|MAIL_TO" .env.example AGENTS.md deploy/README.md` lists all six in each file; `rg -n "0006|send_started_at" AGENTS.md` ≥ 1 line; `rg -n "tylko dwa sekrety" deploy/README.md` prints nothing; `rg -c "Closed by digest-email-delivery" context/archive` ≥ 6 lines across the two files; the new `follow-ups/review-fixes.md` has ≥ 4 `Trigger:` lines
- Deliberate break + meta-check (docs): rename `SMTP_PASS` to `SMTP_PASSWORD` in `.env.example` → the six-names check misses it; restore (meta-check: the check reads each name per file)
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` prints PASS
- No secret on disk: `git diff main -- . ':!pnpm-lock.yaml' | rg -n "live-pass|SMTP_PASS=."` prints nothing; `git status --porcelain` shows no `.env`
- Scope: `git diff main --stat` lists only `src/core/**`, `package.json`, `pnpm-lock.yaml`, `.env.example`, `AGENTS.md`, `deploy/README.md`, `scripts/image-smoke.sh`, `context/foundation/roadmap.md`, the two archived follow-up files and the change dir
- Local gate green in contract order (sandbox disabled for Vitest; baseline + 3 files, + all new tests); `pnpm build`

#### Manual Verification:

- [reviewer] Live check on a temporary absolute root with a copied database against a local fake SMTP server (never `data/`, never a real SMTP host): one message after two automatic sends, decoded subject quoted, HTML without `<script`, `already sent; nothing added` on rebuild, explicit send makes a second message, missing `SMTP_PASS` exits 2, no `live-pass` in output; `data/ai-digest.db` mtime unchanged
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has a line matching `Test Files .*passed` and none matching `Test Files .*failed` — seen as `Test Files  38 passed (38)` in `scripts/ci-local.sh --log 9f1624dd7dab90ec379af155bc01448852b564ce gate`; and `scripts/ci-local.sh --log <sha> image` has the `PASS: build-digest in the image: Polish header` line seen in the same `image` log plus the new `PASS: send fails closed without SMTP configuration`
- [human] Activate sending on the server (production stays inactive until this is done): on the server, `${EDITOR:-nano} /opt/ai-digest/secrets.env` and append six lines `SMTP_HOST=<smtp host of the mailbox>`, `SMTP_PORT=587` (or `465`), `SMTP_USER=<login>`, `SMTP_PASS=<password or app password>`, `MAIL_FROM=<sender address>`, `MAIL_TO=<your address>` — values without quotes, no spaces around `=`, no `export`, `#` only at line start (Docker `--env-file` takes the rest of the line literally; locally in `.env` Node strips quotes, the server does not); a Gmail app password is written without its spaces; check `stat -c '%U:%G %a' /opt/ai-digest/secrets.env` prints `root:root 600`; take the deployed image tag with `SHA="$(sed -n 's/^APP_TAG=//p' /opt/ai-digest/deploy.env)"` (it must equal `app_tag` from `ssh ad-ops status`, and the image must contain this slice); then `docker run --rm --env-file /opt/ai-digest/secrets.env -v /opt/ai-digest/root:/srv/ai-digest "ghcr.io/vince307/ai-digest:$SHA" build-digest` and the same with `send <week label printed by build-digest>`; expect `send: week=<label> sent`, exit 0. If `send` exits 2 it names the missing variable (never its value); if it exits 1 with `code=ETIMEDOUT` or `ESOCKET` and nothing was written, the VPS provider may block outbound SMTP on that port — try the other of 587/465 or ask the provider (port 25 is not used)
- [human] After that first send: find the mail in the inbox of `MAIL_TO`, not in spam (roadmap Unknown); if it landed in spam, mark it "not spam" and check the sender domain's SPF/DKIM with the mailbox provider; record the result in this row. Re-sending a week only by `send <week>`
- [human] Confirm or reverse the product decisions: send an empty week (yes); automatic `send` with no row for the current week exits 1 (S-07 contract); one `MAIL_TO` address; subject `AI Digest W<ww> — <n> warto obejrzeć` with the two-digit week and the bare count; a sent week takes no new items (they go to the next week); an older unsent week is reported and sent only by `send <week>`; the marker-clear rule (a connection or login failure is caught by a pre-send `verify()` and writes nothing; after that an explicit 4xx/5xx reply — including one at the end of `DATA` — or a pre-payload envelope/TLS/auth error clears the marker; any lost connection or timeout without a refusal reply keeps it and needs `send <week>`; a non-conforming server that refuses yet delivers would cause one duplicate)
- [human] Confirm markdown-it instead of `marked` (plan § 5 / `ai-digest-2-PLAN.md` § 5 names `marked`; markdown-it with `html: false` escapes raw HTML and refuses `javascript:` links without a sanitiser)

**Implementation Note**: Docker, `pnpm` and the live check need the sandbox disabled; the live root is an absolute
literal path (profile § 8: `$TMPDIR` differs between sandboxed and unsandboxed calls).

---

## Testing Strategy

### Unit Tests:

- `compose.test.ts`: subject parse and round trip against `renderDigest`, parts, escaping end to end.
- `smtp.test.ts`: config validation, TLS options, marker-clear classifier, redactor.

### Integration Tests:

- `db.test.ts`: 0006 on a populated v5 database with foreign keys on.
- `digests.test.ts`, `run-build-digest.test.ts`: send-state transitions, sent-week guard, item lands in next week.
- `run-send.test.ts`: real SMTP conversation with `smtp-server` on 127.0.0.1:0 (STARTTLS), at-most-once automatic
  path, interruption between accept and `sent_at`, explicit re-send, failure stages, value-level leak test, fail
  closed, entry point under `tsx`.

### Manual Testing Steps:

1. Reviewer: Phase 4 live check; CI rows at ship.
2. Maintainer: the four `[human]` rows (activation, inbox vs spam, product decisions, markdown-it).

## Performance Considerations

One SMTP connection per send, one message; HTML render of a file of a few hundred lines. Lazy import keeps other
commands' start-up unchanged.

## Migration Notes

`0006_send_started.sql` applies when any command next opens the database (locally at the author's next command; on
the server at the next engine run). One nullable column; forward-only; rollback = restore the database file from
before the upgrade (the code refuses a database newer than itself). Weeks already built keep `sent_at` NULL and
`send_started_at` NULL, so the first automatic `send` treats the current week as fresh and older ones as `unsent
older week`.

## References

- Change: `context/changes/digest-email-delivery/change.md`; research: `context/changes/digest-email-delivery/research.md`
- Contract: `context/runs/2026-11-11-s05-s08-s06/agent-contract.md`; profile `context/foundation/autonomous-run.md` §§ 2, 4, 7, 8
- Format example: `context/archive/2026-11-11-failed-item-retries/plan.md`
- PRD: FR-010 (+ Socrates), FR-011 (+ Socrates), US-01, Guardrails; test-plan risks #6, #7
- Code: `src/core/run-build-digest.ts` `runBuildDigest`; `src/core/db/digests.ts` `createDigestStore`;
  `src/core/digest/render.ts` `renderDigest`; `src/core/digest/week.ts` `isoWeek`; `src/core/cli.ts` `main`;
  `src/core/fatal.ts` `describeError`; `src/core/db/open.ts` `migrate`; `scripts/image-smoke.sh`; `deploy/README.md` § 7
- Docker CLI reference, `docker run --env-file` (https://docs.docker.com/reference/cli/docker/container/run/)
- Follow-ups: markdown-weekly-digest #1, #2, #7, #8; observability-fixes #14; failed-item-retries #7 (carried)

## Known risks

- **Uncertain week needs a human**: a crash or a lost reply after `DATA` blocks the automatic path for that week
  until `send <week>` (by design: at-most-once). S-07's failure e-mail must say so.
- **A server refusal after `DATA`** clears the marker; a server that refuses yet delivers (non-conforming) would get a
  duplicate on the next run. Accepted.
- **Inbox vs spam** cannot be proven by the run (no real send); `[human]` row.
- **Older unsent weeks** (built on the maintainer's `data/` since S-05, possibly on the server) are never sent
  automatically; they show up as `unsent older week` lines.
- **More manual steps after a lost connection** (plan-review F1): a connection that drops after `verify()` succeeded
  keeps the marker even if the drop happened before `DATA`, because nodemailer tags every socket error `CONN`; the
  week then needs `send <week>`. Accepted: at-most-once over convenience; `verify()` removes the common case.
- **Two SMTP logins per send** (`verify()` then `sendMail`): a provider rate limit on logins is not a concern at one
  send a week.
- **nodemailer error shapes are pinned to 10.3.1**: the classifier relies on `code`/`responseCode` as read in
  `dist/cjs/smtp-connection/index.js`; an upgrade must re-run the real-shape failure tests (they use nodemailer's own
  errors, not stubs).
- **Week boundary**: a build on Sunday 23:59 and a send on Monday 00:01 Warsaw time target different weeks; the
  automatic send then says `not built` (exit 1). S-07 runs both in one invocation.

## Autonomous decisions

- **Marker `send_started_at` (migration 0006), automatic path at-most-once** (research option B). Rejected: send then
  `sent_at` only (at-least-once; test-plan #6's false assumption); document the window only. Would change it: the
  owner accepting rare duplicates over a manual step after a crash.
- **Marker-clear rule**: an explicit 4xx/5xx reply to any command, or `ECONFIG`/`EDNS`/`ETLS`/`EAUTH`/`ENOAUTH`/
  `EENVELOPE`; connection failures are caught by `verify()` before the marker. Revised by plan-review F1: the original
  third clause "connection error at `CONN`" is dropped because nodemailer 10.3.1 tags post-`DATA` socket errors,
  idle timeouts and unexpected closes `CONN` too (it would have re-sent after a lost final reply). Rejected: research's narrower list (keeping the marker after a 554 at
  `DATA` would force a manual step for a mail that certainly was not accepted); clearing on any error (a lost reply
  after `DATA` would re-send). Would change it: a provider observed to deliver despite a refusal reply.
- **Automatic `send` with no row for the current week → exit 1** (`not built`). Rejected: exit 2 (reserved for usage
  and configuration; S-07 should treat "build did not produce a week" as a run failure, not a misconfiguration).
  Would change it: S-07 wanting a distinct code. `[human]` row 4.14.
- **Send an empty week.** Rejected: skip silently. Why: the author sees the run is alive; the file exists anyway.
  Would change it: the owner finding empty mails noise. `[human]` row 4.14.
- **One `MAIL_TO` address, validated** (one `@`, no `,`/`;`/whitespace). Rejected: a comma list (personal digest,
  PRD: "skonfigurowany adres e-mail autora"). Would change it: a second reader.
- **Subject `AI Digest W<ww> — <n> warto obejrzeć`**, two-digit week from the label, bare count (no noun to inflect);
  count parsed from the stored file's summary line. Rejected: re-render at send time (mail could differ from the
  file), storing counts (another column). Would change it: the summary line format changing.
- **Sent-week rule**: a week with `sent_at` or `send_started_at` takes no new claims and its file is not rewritten;
  items wait for the next week. Older unsent week: left, reported, sent only by `send <week>`. Rejected: relabel into
  next week now, fold claims, automatic catch-up. Would change it: S-07 needing catch-up sends after a missed Friday.
- **`send <week>` on a never-built week → exit 2** (no implicit build). Would change it: S-07 wanting `send` to build.
- **Explicit re-send overwrites `sent_at`; a certain failure restores the previous marker.** Rejected: a send log
  table (no requirement). Would change it: a need to audit every send.
- **markdown-it (`html: false`) instead of `marked`** — against plan § 5's literal text (`ai-digest-2-PLAN.md` § 5).
  Why: escapes raw HTML and refuses `javascript:` without a sanitiser (observed). `[human]` row 4.15.
- **Pins nodemailer 10.3.1 / markdown-it 15.0.3 / smtp-server 3.21.3** (one nodemailer copy; ≥ 13 days old).
  Rejected: latest (1 day old → silent `minimumReleaseAgeExclude`). Would change it: a security advisory.
- **Fail closed by missing configuration; no `MAIL_ENABLED` flag** (change.md decision 4). Would change it: S-07
  needing "mail not configured" to be non-fatal in the chained run.
- **render.ts not edited**; the subject parser lives in `compose.ts` with a round-trip test; failed-item-retries #7
  carried. Would change it: a reviewer preferring the helper exported from `render.ts` (then #7 joins).
- **Image smoke edited** (send fail-closed check), so observability #14 / markdown #7 are fixed in the same phase.
- **Four phases (3 `tdd`, 1 `impl`)**: research's proposal kept. Rejected: a fifth phase splitting the live check from
  docs (thin). Would change it: Phase 4's agent nearing its context limit (cut: image + docs first, live check
  second).
- **No interview, no subagents**: research answered the codebase questions; the skill's complexity/budget/structure
  questions are replaced by these decisions (unattended run; complexity MEDIUM). Docker's `--env-file` page checked
  in this step: it documents `#` comments and `<variable>=value`, not quote handling.
- **Roadmap S-06 → `planning` committed with this plan** (step prompt overrides the skill's "leave it uncommitted").

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Dependencies and mail composition, test-first

#### Automated

- [x] 1.1 Pins added; pnpm-workspace.yaml unchanged; one nodemailer copy in the lockfile — 445b3b5
- [x] 1.2 Red first: compose test fails, other files pass — 445b3b5
- [x] 1.3 Green: compose test passes — 445b3b5
- [x] 1.4 Deliberate breaks (html true, wrong count, text through markdown-it) go red and are restored — 445b3b5
- [x] 1.5 Local gate green (baseline + delta) — 445b3b5

#### Manual

- [x] 1.6 [reviewer] HTML only from markdown-it html false; no third-party text concatenated into HTML; render.ts unchanged — impl-review 2c02198

### Phase 2: Send state (migration 0006) and the sent-week rule, test-first

#### Automated

- [x] 2.1 Red first: migration 0006, send-state store and sent-week build cases fail, other files pass — 3c7ded5
- [x] 2.2 Green: src/core/db and run-build-digest tests pass — 3c7ded5
- [x] 2.3 Deliberate breaks (data statement in 0006, auto ignores marker, guard on sent_at only, guard after claim) go red and are restored — 3c7ded5
- [x] 2.4 Local gate green (baseline + delta) — 3c7ded5

#### Manual

- [x] 2.5 [reviewer] 0006 forward-only, no BEGIN/COMMIT, no gap, one nullable column; proof on populated v5 with foreign_keys ON; no test opens data/ — impl-review 2c02198

### Phase 3: The `send [<week>]` command over SMTP, test-first

#### Automated

- [x] 3.1 Red first: smtp and run-send tests fail, other files pass — fe49365
- [x] 3.2 Green: smtp and run-send tests pass, including the tsx entry point — fe49365
- [x] 3.3 Loopback-only binds; no nodemailer logger or debug — fe49365
- [x] 3.4 Deliberate breaks (sent_at before send, unredacted error, CONN without reply cleared, no TLS on 587, compose outside the transaction) go red and are restored — fe49365
- [x] 3.5 Local gate green (baseline + delta) — fe49365

#### Manual

- [x] 3.6 [reviewer] Automatic path at-most-once; no address or secret printed; no non-loopback host in tests — impl-review 2c02198

### Phase 4: Ops, docs, image, live check and seam sweep

#### Automated

- [x] 4.1 Image builds and image-smoke passes with the send and smtp-server checks — 93f2143
- [x] 4.2 Deliberate breaks (smoke exit code, missing binary, proxy status text) print FAIL and are restored — 93f2143
- [x] 4.3 Shellcheck passes — 93f2143
- [x] 4.4 Seam sweep: summary-line pattern, six names in three files, AGENTS.md 0006, no "tylko dwa sekrety", Closed lines and Trigger lines — 93f2143
- [x] 4.5 Deliberate break (renamed variable in .env.example) is caught and restored — 93f2143
- [x] 4.6 validate-rule-files.sh PASS — 93f2143
- [x] 4.7 No secret on disk and no .env — 93f2143
- [x] 4.8 Scope: diff lists only the planned files — 93f2143
- [x] 4.9 Local gate green (baseline + all deltas) — 93f2143

#### Manual

- [x] 4.10 [reviewer] Live check on a temporary root with a copied database against a local fake SMTP: one message after two sends, subject quoted, no script in HTML, rebuild adds nothing, explicit re-send, missing SMTP_PASS exits 2, data/ untouched — impl-review 2c02198
- [x] 4.11 [reviewer] (CI at ship) gate log Test Files passed, none failed; image log has the send fail-closed PASS line — CI ci-local@444cb8b
- [x] 4.12 [human] Activate sending on the server: six variables in /opt/ai-digest/secrets.env (no quotes, root:root 600), build-digest then send <week> by hand — zrobione 2026-11-11: sześć zmiennych w secrets.env (root:root 600, bez cudzysłowów, bez ANTHROPIC_API_KEY), obraz c8792e9: `build-digest` week=2026-W46 exit 0, `send: week=2026-W46 sent` exit 0, zamknięte 2026-11-11
- [x] 4.13 [human] First real send reached the inbox, not spam — zrobione 2026-11-11: list W46 (pusty tydzień) w odebranych MAIL_TO, potwierdził właściciel, zamknięte 2026-11-11
- [x] 4.14 [human] Confirm or reverse the product decisions (empty week, exit 1 without a row, one MAIL_TO, subject, sent-week rule, older week, marker-clear rule) — decyzja właściciela 2026-11-11: potwierdzone (pusty tydzień wysyłany jako sygnał życia, exit 1 bez wiersza, jeden MAIL_TO, temat, reguła wysłanego tygodnia, reguła czyszczenia znacznika); obsługa starszego tygodnia zmieniona decyzją SE-1 (follow-up #5)
- [x] 4.15 [human] Confirm markdown-it instead of marked (plan § 5) — decyzja właściciela 2026-11-11: markdown-it potwierdzony

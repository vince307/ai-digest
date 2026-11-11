<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Digest e-mail delivery and explicit re-send (S-06)

- **Plan**: context/changes/digest-email-delivery/plan.md
- **Mode**: Deep (codebase verification done inline; see Autonomous decisions)
- **Date**: 2026-11-11
- **Verdict**: REVISE → SOUND after the fixes below (applied to plan.md)
- **Findings**: 1 critical, 3 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1, F2 |
| Plan Completeness | WARNING → PASS after F3, F4 |

## Grounding

Grounding: 8/8 paths ✓ (`src/core/run-build-digest.ts`, `src/core/db/digests.ts`, `src/core/db/open.ts`,
`src/core/db/db.test.ts`, `src/core/cli.ts`, `src/core/fatal.ts`, `scripts/image-smoke.sh`, `deploy/README.md` § 7;
`0006` is the next gapless number after `0005_summary_failures.sql`), 9/9 symbols ✓ (`runBuildDigest` one
`.immediate()` transaction with `saveDigest`/`claim`/`writeFile`; `createDigestStore` has no `sent_at` writer;
`renderDigest` summary line `… · ${counts.watch} warto obejrzeć · …` is emitted also for an empty week;
`describeError(err, redact)`; `migrate` one transaction per file; `openDatabase` sets `foreign_keys = ON` before
`migrate`; the v4→v5 proof pattern sets `foreign_keys = ON` before populating; CLI lazy `import("./run-summarise")`;
Dockerfile `pnpm install --prod` so a devDependency is absent from the image), brief↔plan ✓ (brief updated for F1/F2).

Dependencies checked on the npm registry (2026-11-11): `nodemailer@10.3.1` (published 2026-10-29, ships types,
latest is 10.5.0 from 2026-11-10 → a bare `pnpm add nodemailer` would trip the 1-day guard, so the exact pin is
right); `markdown-it@15.0.3` (2026-10-16, = latest, ships types); `smtp-server@3.21.3` (2026-10-29, depends on
`nodemailer` exactly `10.3.1` → one copy). CI evidence re-read with the sandbox disabled:
`scripts/ci-local.sh --log 9f1624dd7dab90ec379af155bc01448852b564ce gate` → `Test Files  38 passed (38)` /
`Tests  749 passed (749)` (with ANSI colour codes; the pattern `Test Files .*passed` still matches);
`… image` → `PASS: build-digest in the image: Polish header`, `ALL PASSED`.

Product decisions checked against PRD FR-010/FR-011 and US-01: subject format equals US-01's `AI Digest W45 — 3
warto obejrzeć`; one `MAIL_TO` matches "skonfigurowany adres e-mail autora"; FR-011's "automatyczny run nigdy nie
wysyła drugi raz" is what the marker buys (after F1); exit 1 for "current week not built" fits S-07 treating it as
a run failure; sending an empty week is defensible (run alive). markdown-it over `marked` is right on evidence
(`html: false` escapes raw HTML, `javascript:` refused). None overturned; all named in `[human]` rows 4.14 and 4.15.
On the clear rule's (a) clause: per RFC 5321 a non-2xx reply to the end of data means the server did not accept
responsibility, so a 4xx/5xx at the end of `DATA` means not delivered for any conforming server; the residual
duplicate from a non-conforming server is in Known risks and in row 4.14.

Security checked: the run writes no credential (env values only in the live-check command environment, fake
values); fail closed on the six names before the database opens; value-level leak test; `secure` on 465,
`requireTLS` otherwise, `rejectUnauthorized: false` only through test deps (research observed the smtp-server
built-in certificate is expired, so production verification is genuinely exercised); fake server on `127.0.0.1:0`
with an `rg` check; no real host/IP in the plan (only the already-tracked `ghcr.io/vince307/ai-digest`).
Migration 0006: forward-only, additive, proof on a populated v5 database with `foreign_keys = ON`, deliberate break
on data. Drivers: Phases 1–3 `tdd` (no `src/core/mail/`, no `run-send.ts`, no `send_started_at` exist — a failing
test can lead each), Phase 4 `impl` (docs, smoke script, bookkeeping) — all correct; every phase says `Full e2e in
phase gate: no`. Progress: 32 rows, one-to-one with the Success Criteria bullets; no checkbox outside `## Progress`.

## Findings

### F1 — Marker-clear rule (c) would re-send after a lost final reply

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Marker clear rule; Phase 3 tests and deliberate break (c)
- **Detail**: The plan clears the marker for `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` with `command = CONN`, assuming
  `CONN` means "failed while connecting". In nodemailer 10.3.1 (`package/dist/cjs/smtp-connection/index.js`, read
  from the registry tarball) `_onSocketError` → `ESOCKET … 'CONN'`, `_onTimeout` (socket idle timeout) →
  `ETIMEDOUT … 'CONN'`, and `_onClose` with a pending reply → `ECONNECTION 'Connection closed unexpectedly' … 'CONN'`
  — at any stage, including while waiting for the 250 after the message payload. So the most important uncertain
  case (payload sent, reply lost) would clear the marker and the next automatic run would send a duplicate,
  breaking FR-011 / test-plan #6. The plan's test used a synthetic stub `{ code: "ETIMEDOUT", command: "DATA" }`,
  a shape nodemailer never produces, so it would have stayed green.
- **Fix A ⭐ Recommended**: `transport.verify()` (connect, STARTTLS, login, quit) before the marker — any failure
  writes nothing; drop clause (c); keep the marker for every `CONN`-tagged socket error without a 4xx/5xx
  `responseCode`; replace the stub with a real lost-reply test (fake `onData` never answers, short injected
  `socketTimeout`), plus a classifier row asserting `CONN` without a reply → false.
  - Strength: decides on API-level facts, not on nodemailer's internal tagging; the common "server down / bad
    password" cases still need no manual step.
  - Tradeoff: two logins per send; a drop between `verify()` and `sendMail` needs `send <week>`.
  - Confidence: HIGH — tagging read in the pinned version's source.
  - Blind spot: `verify()` behaviour against a real provider is seen only at the `[human]` activation.
- **Fix B**: refine (c) using the inner cause (`syscall: "connect"`, `CONNECTION_TIMEOUT`/`GREETING_TIMEOUT`).
  - Strength: one login.
  - Tradeoff: depends on undocumented inner error shapes that can change in a minor release.
  - Confidence: MED.
  - Blind spot: every inner shape of every connect failure.
- **Decision**: FIXED (Fix A) — plan.md Desired End State, Critical Implementation Details (sequencing, clear
  rule), Phase 3 classifier/failure-stage cases, `RunSendDeps.transport.verify`, deliberate break (c), Progress 3.4
  title, Known risks (three new rows), Autonomous decisions (clear rule revised), `[human]` 4.14 text; plan-brief.md.

### F2 — Mail composed before the marker transaction can omit an item claimed into the week

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — State sequencing; Phase 3
- **Detail**: Compose (read file) happened outside the `.immediate()` transaction that sets the marker. A
  `build-digest` between the two (its own immediate transaction claims items and rewrites the file) would claim an
  item into the week; the stale composition is then sent and the marker freezes the week: the item is claimed but
  never mailed — the "lost item" S-05 named as the main risk. Rare (S-07 chains the two sequentially) but cheap to
  close.
- **Fix**: compose once outside to fail fast, then re-read the file and compose again inside the same immediate
  transaction that sets the marker (synchronous `readFile`); send that composition. Test: a claim injected between
  the first compose and the transaction appears in the sent mail; deliberate break (e).
- **Decision**: FIXED

### F3 — Observability follow-up #25 fires with the image-smoke edit but is not in the plan

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 3 Image smoke, § 4 bookkeeping
- **Detail**: `context/archive/2026-11-11-observability-fixes/follow-ups/review-fixes.md` #25 ("CONNECT-403 check
  counts `403` anywhere on the row; tighten to the `Proxy response (403)` text"), Trigger: "next edit of
  `scripts/image-smoke.sh` (with item 14)". The plan edits the script and closes #14 but neither includes nor defers
  #25.
- **Fix**: included in Phase 4 § 3 (match `Proxy response (403)`, confirmed against the smoke run), § 4 closes it,
  the seam-sweep count is ≥ 6, deliberate break with `Proxy response (407)`; Progress 4.2 title updated.
- **Decision**: FIXED

### F4 — `[human]` activation row leaves `$SHA` undefined and omits two likely traps

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 Manual — `[human]` row 4.12
- **Detail**: The row used `"ghcr.io/vince307/ai-digest:$SHA"` with no definition (`deploy/README.md` § 6 keeps
  the deployed tag in `/opt/ai-digest/deploy.env` `APP_TAG`). A Gmail app password is shown with spaces and
  `--env-file` keeps them literally. VPS providers often block outbound SMTP; the owner would see exit 1 with a
  timeout and no guidance.
- **Fix**: row now sets `SHA="$(sed -n 's/^APP_TAG=//p' /opt/ai-digest/deploy.env)"` (equal to `ssh ad-ops status`
  `app_tag`, image must contain this slice), says to write an app password without spaces, and explains an exit 1
  with `ETIMEDOUT`/`ESOCKET` and nothing written as a possible provider port block (try 587/465). File, mode
  (`root:root 600`), no quotes / no `export` / `#` only at line start and the two commands were checked correct
  against `deploy/README.md` § 7 and the Docker `--env-file` rule.
- **Decision**: FIXED

### F5 — Redactor was case-sensitive

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Secrets; Phase 3 redactor cases
- **Detail**: research saw a 535 echo the login; servers may echo it in another case, which a literal replace
  misses. Values can also hold regex metacharacters.
- **Fix**: case-insensitive, regex-escaped replace; two redactor cases added.
- **Decision**: FIXED

### F6 — Entry-point test could inherit SMTP variables from the developer's shell

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 tests — real entry point under `tsx`
- **Fix**: the spawned environment deletes the six names.
- **Decision**: FIXED

### F7 — Image smoke `send` check now runs with `--network none`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 § 3
- **Detail**: the fail-closed claim "without network" was not enforced by the command.
- **Fix**: `docker run --rm --network none "$img" send`.
- **Decision**: FIXED

### F8 — CI row cites a log line that carries ANSI codes

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 Manual — `[reviewer] (CI at ship)` row 4.11
- **Detail**: the gate log line is `\e[2m Test Files \e[22m \e[1m\e[32m38 passed…`; the row's regex `Test Files
  .*passed` matches it (verified), so nothing to change; a literal `Test Files  38 passed` grep would not.
- **Decision**: RECORDED (no change)

## Follow-ups whose Trigger names this slice

| Item | Plan | Verdict |
|---|---|---|
| markdown-weekly-digest #1 (sent week must not grow; older unsent week) | Phase 2 guard + Phase 3 `unsent older` | included |
| markdown-weekly-digest #2 (HTML from the same Markdown; only weeks with a row) | Phase 1 + Phase 3 | included |
| markdown-weekly-digest #8 (raw HTML escaped end to end) | Phase 1 escaping case through `renderDigest` | included |
| markdown-weekly-digest #7 / observability #14 (image-smoke edit) | Phase 4 § 3 | included |
| observability #25 (image-smoke edit, "with item 14") | was missing | included by F3 |
| failed-item-retries #7 (trigger: S-06 *touching `render.ts`*) | carried, `render.ts` not edited | deferral justified: the condition of the trigger does not fire; cosmetic mislabel |

## Autonomous decisions

1. **No AskUserQuestion; triage done in place** (agent contract rule 1): CRITICAL and WARNING fixed in plan.md,
   observations fixed where one line, else recorded.
2. **Codebase verification done inline instead of the skill's one sub-agent**: the riskiest claims (nodemailer
   error tagging, dependency pins, migration proof pattern, CLI/env loading, image layout, CI log lines) were each a
   handful of targeted reads; F1 came from reading the pinned nodemailer source directly. Would change: a plan
   whose claims span many modules.
3. **F1 Fix A over Fix B**: API-level `verify()` rather than inner-cause parsing. Would change: a provider limiting
   logins per hour.
4. **Verdict PROCEED** (not RETHINK): the approach (marker, at-most-once, fail closed) is right; F1 was a wrong
   assumption about a library's error tagging, fixable inside the plan.

VERDICT: PROCEED — plan sound after fixing the marker-clear rule (nodemailer tags post-DATA socket errors `CONN`; now verify() before the marker and only explicit refusals clear), composing inside the marker transaction, and adding observability #25 and an exact activation row.

# audit-m3-fixes Implementation Plan

## Overview

Non-roadmap change `fix:audit-m3-fixes` (run `2026-11-29-audit-fixes`). It fixes the closing observability audit of
run 2026-11-28-m3 (PR #141, not merged here): the critical OB-345 (a failed unsubscribe or confirm vanishes), the
high OB-346, OB-353, OB-354, OB-359, OB-360, OB-369, OB-376, OB-377, OB-382, OB-383, the medium OB-347 the owner kept
in scope, and the medium/low findings on the same lines (OB-388, OB-387, OB-361/OB-290, OB-352, OB-355, OB-357,
OB-375, F7 of portal-error-counting, follow-ups #6, #9, #10 of two-weekly-editions). Every fix is a journal word, an
alarm ERE, a readiness line, a wrapper reason, a check stamp or a branch in a pure function: **no migration**.

Inputs: `change.md` (scope table, owner constraints H-090, H-145, H-177, H-208/H-209, H-065), `research.md`
(directions, word/parser/rollback table § 7), the step prompt. Lesson (`lessons.md`, branch
`docs/human-decisions-2026-11-29`, PR #142): „accept a retry-only pass only for a known flaky with an open issue” —
binds every gate row that reads a test run (phases 1, 2, 4 full E2E and every `(CI at ship)` row).

## Current State Analysis

- `src/core/newsletter/operations.ts` `withWriter` swallows the error (`isBusy ? "busy" : "failed"`, no callback) and
  treats a null path and an absent file alike (`absent` value, `"unknown"` for the doors). `door.ts` `handleDoor`
  passes no `onFault`, folds busy into `failed`; `newsletter_(confirm|unsubscribe)=failed` is not in the `fault` ERE
  and the seam lists it under `STATE`. `signup` keeps only `smtpCode(e)` and calls every 550–554 `rejected`.
- `PORTAL_ERROR_EREs.fault` (`deploy/engine-line-fixtures.ts`) and its verbatim copy in
  `deploy/systemd/ai-digest-run.sh` `portal_errors_line` miss `plan|guests|editions_db=error`,
  `newsletter_db=unavailable`, `newsletter_admin=remove result=failed`, `guest_admin=… result=failed`,
  `source_(add|remove) result=failed`, `login_link send failed`. No test forces a new failure word into the ERE.
- `src/core/portal/readiness.ts` `optionalStoreLines` prints `chat|share|usage|settings_db=` but nothing for
  `plan.db`, `guests.db`, `newsletter.db`, `editions.db`; its injected-probe branch prints `ok` for a newer version (F7).
  `withReadPass` logs every non-classified fault as `engine_db=error` whatever the store (OB-352).
- `src/core/portal/login.ts`: a missing `guests.db` is silent; guest-store faults log the owner's words and `failed(e)`
  closes the portal handle while the guests handle stays cached.
- `src/core/usage/plan.ts` `planReadingsOf` returns `[]` silently for any unparsed shape; `usage-card.tsx`
  `PlanTiles` ignores `plan.state`; `readPlanStatus` drops the store code.
- `src/core/chat/agent.ts` `createChatAgent` maps every `subtype: "success"` result to `complete`, ignoring
  `stop_reason`, an earlier `assistantError` and empty text; `settings/preview-agent.ts` has its own copy.
- `run-build-digest.ts`/`run-send.ts`/`run-check-sent.ts` read a week with no edition rows as one legacy edition, so a
  lost `editions.db` after a Tuesday edition prints ordinary „sent” lines with exit 0. The wrapper's `friday_alerts`
  knows four reasons; build exit ≥ 2, `not built`, `has no edition row`, `cannot start the send`, `uncertain:` and
  `error:` raise `alert=yes` without a reason. `FRIDAY_SENTENCE` (`src/core/run-notify-failure.ts`) has four keys and
  no test ties it to the wrapper's Friday words.

## Desired End State

- A failed unsubscribe or confirm leaves `newsletter_db=error | Name CODE` and a counted
  `newsletter_<kind>=failed`; one failed unsubscribe a day raises the advisory `portal-errors` through a new last field
  `door_failed=` of the daily line. A busy store is `busy`, never `error`. A sender/relay/DATA/auth/connection
  refusal of the confirmation mail is a counted `failed stage=<w> | Name CODE`; only a recipient refusal stays
  `rejected` (S-07 F4 kept).
- Every `*=failed`, `result=failed`, `_db=error`, `_db=unavailable`, `send failed`, `=uncertain` emitter in `src/` is
  either matched by the `fault` ERE or named, with a reason, in the scan test's state list.
- Readiness prints `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` (informational); `ssh ad-ops status`
  shows `portal_<name>_db=`; the check alarms `<name>-db` on a bad word and `guests-lost`/`newsletter-lost` when a store
  vanishes after a stamped `ok`; guest-store faults carry their own word and never close the portal handle.
- The plan tiles show „Silnik pracuje”/„Niedostępne” for a busy/unavailable store; unparsed rate-limit events are
  counted (`plan_events=`/`plan_unparsed=` nightly, `plan_db=unparsed` in the portal).
- A truncated, refused or empty chat/share/preview answer ends as `error` with a fixed `cause=`, never `complete`.
- A week whose Tuesday edition file exists but whose edition rows are gone prints `by=week orphaned=<n>` and exits 1;
  every Friday/Tuesday exit that alarms names its reason, and each reason has a (proposed) Polish sentence.

Verify: the local gate per phase (contract § Verification), full E2E in phases 1, 2, 4, the installer container test
and shellcheck in phases 1, 2, 3, 5, and the `[reviewer] (CI at ship)` and post-ship `[reviewer]` rows.

### Key Discoveries:

- nodemailer 10.5.0 `smtp-connection` sets `err.command` (`'MAIL FROM'` from `_actionMAIL`, `'RCPT TO'` from
  `_envelopeError`, `'DATA'`, `'CONN'`) and `err.code` (`EENVELOPE`, `EAUTH`, `ESOCKET`, `ETIMEDOUT`, `ETLS`, `EDNS`);
  `login.ts` already reads `command` (`login_link send failed … command=`) — the classification has a precedent.
- One store fault yields two counted lines (`newsletter_db=error`, deduped 60 s, plus `newsletter_unsubscribe=failed`),
  below `PORTAL_FAULTS_MAX` 3 — hence a separate field with threshold 1 (research § 2).
- `deploy/systemd/ai-digest-run.test.ts` „the script spells the EREs of the fixtures verbatim” is a substring check;
  every ERE edit goes into both copies in the same phase.
- Readiness is read only in check mode (`mode_check` → `portal_ready`), so a lost-store alarm is a check reason; check
  reasons need no sentence (`CHECK_REASONS_LINE_RE` → „Powody: <list>.”).
- `openReadOnly` → `versionFailure` already yields `DB_TOO_NEW` for a real file; F7 is the probe branch only.
- SDK 0.3.322 `sdk.d.ts`: `SDKResultSuccess.stop_reason: string | null`; `SDKAssistantMessage.error` includes
  `max_output_tokens`; `BetaStopReason` includes `max_tokens`, `refusal`, `model_context_window_exceeded`.
- Every build of the current image writes `digest/<YYYY-Www-d>.md` and `digest/<YYYY-Www>.md`; the previous image
  (`3d0a8d8`) writes only the week file, so a `-2.md` file without edition rows is an orphan the previous image cannot
  produce (H-145 kept: no alarm path for the previous image).
- CI logs of `c7f764aa3a04784c74ca6339a3a61aa00c0ed164` (read in this step from `.ci-local/<sha>/`): gate
  `Test Files  242 passed (242)` / `Tests  4666 passed | 4 skipped (4670)`, ops-check `PASS: systemd units installed and
  verified`, `PASS: timers not enabled by the installer`, `ALL PASSED`, e2e `137 passed (2.9m)`, image
  `PASS: newsletter track in the image`.

## What We're NOT Doing

- No migration of any store (engine track stays `0008`); no new store file.
- No new visible copy on pages: the newsletter pages keep `done`/`invalid`/`error` (H-208/H-209), the plan tiles reuse
  `PLACEHOLDER` (H-065), the chat reuses the generic error copy (no „Odpowiedź ucięta”), login replies stay neutral
  (H-090). The only new Polish text is alarm-mail sentences, as DESIGN-GAP proposals.
- No alarm for the previous image after a rollback (H-145); no change to `QUIET_WINDOWS` or the Tuesday deploy refusal
  (H-177).
- `newsletter_signup=rejected`, `test_mail=uncertain`, `share_send=uncertain`, `login_link result=failed` and every
  `=busy` stay states (reasons in the scan list).
- No advisory reason for `plan_unparsed` (informational only).
- Out of scope medium/low findings on other lines (OB-380, OB-379, OB-337, OB-356, OB-362–OB-365, OB-384–OB-386, the
  rest of OB-388, the `after()` `.catch` of OB-290, OB-74's general `unknown`-cause rework, OB-67, OB-46, the
  chat-share deferred table); F9 of portal-error-counting (`log.ts` is not edited).
- Timers, secrets, Caddy, the home device: untouched.

## Implementation Approach

Five vertical phases, each green alone, each changing a word together with every parser and seam row that reads it
(agent contract). Order: the critical door first (end to end, including its alarm field); then the store identity
words (readiness, guests, `withReadPass`) because they change which head a fault line carries and must add those
heads to the ERE in the same phase; then the general fault-list completion and the emitter scan that locks every
earlier word; then the agent adapters (plan counters and tiles, chat end — both edit `chat/agent.ts` and
`preview-agent.ts`); last the editions engine and Friday reasons, with the seam sweep.

Deploy order at ship: `scripts/prod-deploy-local.sh deploy <sha>` (image), then `scripts/prod-reinstall-local.sh <sha>`
(`deploy/`), as `DEPLOY_CMD`. What each half prints with the other's old version:

| Combination | Effect | Parsers green? |
|---|---|---|
| new image + old wrapper / old `ad-ops-root` (between the two halves) | new readiness lines ignored (unknown lines); `newsletter_*=busy`, `plan_db=unparsed`, `guests_db=error` not counted (a short uncounted window for guest faults, accepted); `failed stage=…` counted by the old `newsletter_signup=failed( |$)`; `by=week orphaned=` exits 1 → old Friday `alert=yes` without a name; `cmd_runs` drops `guests_db=`/`editions_db=` until reinstall | yes: no old parser reads a changed prefix; `prod-verify.sh` of the deploy half finds no new keys → missing-key notice, exit 0 |
| new image + new wrapper (after reinstall) | every word counted/named as planned | yes |
| previous image + new wrapper (rollback) | readiness lacks the four lines → keys `unknown` → quiet, no stamp alarm; the previous image's `plan_db=error`, `guest_admin … failed`, `source_* failed`, `login_link send failed` are now counted (correct); its busy-folded `newsletter_unsubscribe=failed` counts into `door_failed=` (the visitor did see the error page: correct); Friday reasons match lines the previous image prints too (`not built`, `uncertain:`, `error:`); `orphaned=` never printed (H-145) | yes |
| old notify-failure + new reasons | unknown tokens dropped, generic intro | yes |

## Critical Implementation Details

- **Same-phase ERE rule.** A phase that renames a counted line (phase 2: guest faults leave `session_check db error`
  etc. for `guests_db=error`; `withReadPass` moves `engine_db=error` to the store's own head) adds the new head to both
  ERE copies and the seam `FAULTS` in that phase, or the change opens an uncounted window inside the branch.
- **Daily line shape.** `door_failed=<n>` is appended as the thirteenth and last field of `run: mode=daily
  portal_errors=…`; nothing parses past `dropped=` today, `ad-ops-root` `cmd_runs` prints `run:` lines whole, and the
  `unknown` branch prints the field as `unknown` like the others.
- **Privacy.** No line gains an address, an SMTP reply text or a token: tails are ` | Name CODE` only
  (`describeDbError`/`describeOne`), stages and causes are fixed words.

## Phase 1: Newsletter door end to end

Driver: tdd
Driver why: the fault callback, the busy/no-store/no-root words, the SMTP stage classifier and the `door_failed=` field are absent and door/operation/wrapper rows can fail first.
Full e2e in phase gate: yes

### Overview

OB-345 (critical), OB-388 (busy word), OB-382, OB-383. **Engine image affected: yes** (portal). **`deploy/` affected:
yes** (fault ERE, daily field). Lesson applied: the full-E2E row accepts no retry-only pass.

### Changes Required:

#### 1. Operations

**File**: `src/core/newsletter/operations.ts`, `operations.test.ts`

**Intent**: surface every store fault to the caller and tell a missing root from a missing file.

**Contract**:
- `withWriter` calls `deps.onFault?.(e)` before mapping to `busy|failed` (all callers: `confirmSubscription`,
  `unsubscribeSubscription`, `removeSubscriber`).
- A null `newsletterDbPath` (no root) answers `failed` with a reason `no_root`; an absent file answers the operation's
  absent value with a reason `no_store` (doors: `unknown`; `removeSubscriber`: `not_found`). The reason reaches the
  door through the result (e.g. `{result, reason?}`), never a log inside the operation.
- `signup` → `send` classifies the transport error: `command === "RCPT TO"` with `responseCode` 550–554 →
  `rejected`; everything else → `failed` with `stage` `mail|rcpt|data|auth|conn|other` (from `command`/`code`:
  `MAIL FROM` → mail, `RCPT TO` (non-5xx) → rcpt, `DATA` → data, `EAUTH` → auth, `CONN|ESOCKET|ETIMEDOUT|ETLS|EDNS` →
  conn) plus the error object for the tail; `smtp` kept when known.

#### 2. Door

**File**: `src/core/newsletter/door.ts`, `door.test.ts`

**Intent**: one fault callback for sign-up and both doors; busy is its own word.

**Contract**:
- `onFault(e)`: `isBusy(e)` → `portalLog("newsletter_db=busy")`, else `portalLog("newsletter_db=error", {error: e})`
  (` | Name CODE`); passed by `handleSubscribe` and `handleDoor`.
- `doorLog` words: `newsletter_<kind>=<ok|expired|unknown|full|busy|failed|refused>[ reason=<no_store|no_root|…>]`;
  busy is no longer folded into `failed`. Page states unchanged: `busy`/`failed` → `error`; absent store → `done`
  (unsubscribe) / `invalid` (confirm).
- `newsletter_signup=failed[ smtp=<n>] stage=<w> | Name CODE`; `rejected[ smtp=<n>]` unchanged.

#### 3. Alarm words and the unsubscribe field

**File**: `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`, `deploy/systemd/ai-digest-run.sh`
`portal_errors_line`, `deploy/systemd/ai-digest-run.test.ts`, `src/core/portal/journal-seam.test.ts`

**Intent**: count a failed door and alarm on a single failed unsubscribe.

**Contract**:
- `fault` gains `newsletter_(confirm|unsubscribe)=failed` (both copies); seam rows `newsletter_confirm=failed`,
  `newsletter_unsubscribe=failed reason=no_root`, `newsletter_signup=failed smtp=550 stage=mail | Error EENVELOPE` move
  to/enter `FAULTS`; `newsletter_db=busy`, `newsletter_<kind>=busy`, `newsletter_<kind>=unknown reason=no_store`,
  `newsletter_signup=rejected smtp=550` in `STATE`.
- New ERE `doorFailed` `^portal: newsletter_unsubscribe=failed( |$)` (fixture + wrapper copy), constant
  `PORTAL_DOOR_FAILED_MAX=1`, field ` door_failed=<n>` appended last to the daily line (and `unknown` on a failed read),
  threshold adds the existing advisory `portal-errors` (no new reason, no new sentence).

### Success Criteria:

#### Automated Verification:

- `operations.test.ts` and `door.test.ts`: a non-busy store fault on confirm and unsubscribe logs `newsletter_db=error |
  <Name CODE>` and `newsletter_<kind>=failed`, page state `error`; a busy fault logs `newsletter_db=busy` and
  `newsletter_<kind>=busy` (no `error`); a null root → `failed reason=no_root`; an absent file → `unknown
  reason=no_store`, page `done`/`invalid`; sign-up refusals at `MAIL FROM` (sink refusal, `startSink` gains an
  `onMailFrom` option in `src/core/guests/test-support.ts`), `DATA`, `EAUTH`, connection refused → `failed stage=… |
  Name CODE`, at `RCPT TO` 550 → `rejected`; the address-leak row still finds no address in any captured line.
- `journal-seam.test.ts` rows above green; `ai-digest-run.test.ts`: the daily line ends ` door_failed=<n>`, one
  `newsletter_unsubscribe=failed` → `portal-errors` advisory with every other count 0, `unknown` read prints
  `door_failed=unknown`, the verbatim-ERE check covers `doorFailed`.
- `tests/e2e/newsletter-door.anon.spec.ts` and `newsletter.anon.spec.ts` unchanged and green (`?state=done`/`invalid`
  on the seed's storeless root).
- Deliberate breaks, each red then restored, meta-check in handoff §3: drop the `onFault` call in `withWriter`; label a
  `MAIL FROM` 550 as `rejected`; remove `newsletter_unsubscribe=failed` from the wrapper's `fault` copy only (the
  verbatim check must go red, not just the seam).
- Gate: lint, typecheck, Vitest baseline (242 files / 4670 tests) + delta, build, smoke 3100, full E2E baseline (137)
  + 0, no retry-only pass (lesson).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green — regex `^ALL PASSED$`, line seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 ops-check`
- [human] Owner accepts the threshold 1 for a failed unsubscribe through the new `door_failed=` field of the daily line (decision `[human-review]` 1)
- [human] Owner confirms the SMTP classification: only a recipient (`RCPT TO`) 550–554 refusal stays `rejected`, every sender/DATA/auth/connection refusal is a counted `failed` (decision `[human-review]` 2, change.md decision 3)

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 2: Store words — readiness lines, guest store identity, lost-store stamps

Driver: tdd
Driver why: the four readiness lines, the store word of `withReadPass`, the guest-store words and the check stamps are absent and readiness/login/wrapper rows can fail first.
Full e2e in phase gate: yes

### Overview

OB-347 + F7, OB-352 (narrow), OB-359, OB-360, follow-up two-weekly-editions #6. **Engine image affected: yes**.
**`deploy/` affected: yes** (`ad-ops-root`, wrapper check, `prod-verify.sh`, fixtures, ERE heads). Touches
`/api/health/ready` and the login flow. Lesson applied: full-E2E row.

### Changes Required:

#### 1. Readiness

**File**: `src/core/portal/readiness.ts`, `readiness.test.ts`

**Intent**: report the four M-3 stores like the other optional ones.

**Contract**: `optionalStoreLines` gains `plan_db=`, `guests_db=`, `newsletter_db=`, `editions_db=` (`absent | ok
version=<v>/<t> | <word>`), after `settings_db=`, never part of `ready=`; `editions.db` path through
`engineRoot(env)` → `editionsDbPath(root)`. F7: the injected-probe branch compares the version with the track length
and answers `DB_TOO_NEW`/`DB_TOO_OLD` like `versionFailure`.

#### 2. Read pass store word

**File**: `src/core/db/read-only.ts` `withReadPass` (or its owner module), `src/core/db/{plan,guests,newsletter,editions}.ts`
`with*Read`, tests

**Intent**: an unclassified read fault names its store.

**Contract**: `withReadPass` takes the store's head (default `engine_db`, every existing caller unchanged); the four
`with*Read` pass `plan_db`, `guests_db`, `newsletter_db`, `editions_db`, so the line is `<store>_db=error | Name CODE`.

#### 3. Guest store identity

**File**: `src/core/portal/login.ts`, `login.test.ts`

**Intent**: a guest-store fault is a guest-store line and never closes the owner's handle.

**Contract**: in `sessionRole` (guest branch), `confirmLoginLink` (guest store), `requestLinkForAddress` (guest path)
and `endGuestSession`, a non-busy guest-store fault logs `guests_db=error op=<session|confirm|link|logout> | Name CODE`
instead of the owner words, and a new `guestsFailed(e)` releases the cached guests handle (never `closePortalHandle`);
busy keeps its current word. Owner-path words and every reply unchanged (H-090).

#### 4. Parsers

**File**: `deploy/ops/ad-ops-root` (`portal_ready`, `portal_state`, `cmd_runs`), `deploy/systemd/ai-digest-run.sh`
(`portal_ready`, `mode_check`), `deploy/readiness-fixtures.ts`, `scripts/prod-verify.sh`, `deploy/engine-line-fixtures.ts`
`PORTAL_ERROR_EREs.fault` + wrapper copy, `src/core/portal/journal-seam.test.ts`, tests beside each

**Intent**: every new word reaches status, the check and the fault count in this phase.

**Contract**:
- `ad-ops-root` `portal_ready` arm learns `plan_db=* | guests_db=* | newsletter_db=* | editions_db=*` (first word,
  `^[A-Za-z_]{1,32}$` else `other`); `portal_state` prints `portal_plan_db=`, `portal_guests_db=`,
  `portal_newsletter_db=`, `portal_editions_db=` after `portal_usage_db=` (`unknown` when readiness is unknown);
  `cmd_runs` keeps `guests_db=` and `editions_db=` lines.
- Wrapper `portal_ready` reads the same four into `PORTAL_*_DB`; `mode_check` alarms `plan-db`, `guests-db`,
  `newsletter-db`, `editions-db` for any word but `ok|absent|unknown|DB_TOO_OLD`; check stamps
  `/opt/ai-digest/guests-configured` and `newsletter-configured` written (`write_stamp`) on `ok`, reasons
  `guests-lost`/`newsletter-lost` when the word is `absent` and the stamp is a regular non-symlink file; `unknown`
  never alarms or touches a stamp; a failed stamp write follows the `stamp-failed` rule.
- `readiness-fixtures.ts` `StoreWords` gains the four, with fixtures for the previous image (lines absent).
- `prod-verify.sh`: a second key group `portal_plan_db portal_guests_db portal_newsletter_db portal_editions_db` with
  the `portal_settings_db` rule (`ok|absent|DB_TOO_OLD` quiet, `DB_TOO_NEW` notice, file-system words exit 3, others
  exit 1) and its own single missing-keys notice.
- `fault` alternation becomes `(chat|share|settings|usage|engine|plan|guests|editions)_db=error` in both copies;
  seam `FAULTS` rows `guests_db=error op=session | SqliteError SQLITE_CORRUPT`, `plan_db=error | …`,
  `editions_db=error | …`.

### Success Criteria:

#### Automated Verification:

- `readiness.test.ts`: four new lines for absent, ok, too new (real file and injected probe, F7), unreadable; `ready=`
  unchanged by any of them.
- `login.test.ts`: the two existing guest-fault rows rewritten to `guests_db=error op=…`; the portal handle survives a
  guest fault, the guests handle is released; owner faults keep `session_check db error` etc.
- Read-pass rows: an unclassified fault of each of the four stores logs its own head; the engine stores still log
  `engine_db=error`.
- `ad-ops.test.ts` (or the `ad-ops-root` test), `ai-digest-run.test.ts`, `prod-verify.test.ts`, `journal-seam.test.ts`:
  keys and `unknown` for a previous-image body, `<name>-db` alarms, `guests-lost`/`newsletter-lost` after a stamp,
  no alarm on `unknown`, missing-key notice exit 0, `DB_TOO_NEW` notice, verbatim ERE copy.
- `tests/e2e/portal-readiness.anon.spec.ts` and `guest-access.spec.ts` green (readiness body gains lines only).
- Deliberate breaks, red then restored, meta-check: let the probe branch print `ok` for a newer version; call
  `failed(e)` for a guest fault; write the stamp on `unknown`.
- Docker installer test `ALL PASSED` and shellcheck clean (AGENTS.md commands).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0, no retry-only pass.

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: regex `^PASS: systemd units installed and verified$` and `^ALL PASSED$`, lines seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 ops-check`
- [reviewer] Post-ship: `ssh ad-ops status` prints `portal_plan_db=`, `portal_guests_db=`, `portal_newsletter_db=`, `portal_editions_db=` with a word from `absent|ok` after the reinstall, and the next check line (`ssh ad-ops runs`, `run: mode=check alert=`) carries none of `plan-db`, `guests-db`, `newsletter-db`, `editions-db`, `guests-lost`, `newsletter-lost`

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 3: Fault list completion and the emitter scan

Driver: tdd
Driver why: the scan test is absent and fails first on today's uncounted emitters, leading the ERE additions.
Full e2e in phase gate: no

### Overview

OB-346, OB-387 (ERE word), OB-361/OB-290 (ERE words). **Engine image affected: no** (tests and `deploy/` only, unless
the scan finds an emitter whose word must change). **`deploy/` affected: yes**.

### Changes Required:

#### 1. The scan

**File**: `src/core/portal/journal-emitters-scan.test.ts` (new)

**Intent**: make a new failure word impossible to ship uncounted and unexplained.

**Contract**: walk `src/` (the `role-guard-scan.test.ts` `walk` pattern; tests excluded), collect literal heads of
`portalLog(`, `logEvent(`, `doorLog(`, `line(` calls matching `=failed|result=failed|_db=error|_db=unavailable|send
failed|=uncertain`, plus an explicit table for template-built words (`newsletter_${kind}`, `guest_admin=${op}`,
`source_${kind}`); each must match `PORTAL_ERROR_EREs.fault` or sit in `STATE_WORDS` with a reason per entry
(`newsletter_signup=rejected` F4, `test_mail=uncertain`/`share_send=uncertain` lost reply, `login_link result=failed`
always follows a counted line, `plan_db=unavailable` shown by the tile and the check, every `=busy`). A word in
`STATE_WORDS` that the ERE also matches fails too.

#### 2. ERE additions

**File**: `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` `portal_errors_line`,
`src/core/portal/journal-seam.test.ts`, `deploy/systemd/ai-digest-run.test.ts`

**Intent**: count the failure words the audit found.

**Contract**: `fault` gains `newsletter_db=unavailable`, `newsletter_admin=remove result=failed`,
`guest_admin=[a-z]+ result=failed`, `source_(add|remove) result=failed`, `login_link send failed` (both copies);
their seam rows move from `STATE` to `FAULTS`. Thresholds and `ADVISORY_REASONS` unchanged.

### Success Criteria:

#### Automated Verification:

- `journal-emitters-scan.test.ts` red on the base of this phase (lists the five uncounted words), green after the ERE
  additions.
- `journal-seam.test.ts` and `ai-digest-run.test.ts` green, including the verbatim-ERE check; a `login_link` failure
  still counts once (the `send failed` line, not `result=failed`).
- Deliberate breaks, red then restored, meta-check: add an unlisted `portalLog("foo_db=error")` emitter in a scratch
  `src/` file (scan red — proves the walk reads real files, not a fixed list); move `test_mail=uncertain` into the ERE
  (scan red on the state/ERE overlap).
- Docker installer test `ALL PASSED` and shellcheck clean.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  242 passed (242)` seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 gate`, expected baseline + the new files of this change
- [reviewer] Post-ship: the next daily line in `ssh ad-ops runs` has thirteen fields ending ` door_failed=<n>` and `faults=` is a number

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Agent adapters — plan readings, plan tiles and the chat end of turn

Driver: tdd
Driver why: the unparsed counter, the tile state attribute and the success-branch checks are absent and adapter/tile rows with a fake `query` can fail first.
Full e2e in phase gate: yes

### Overview

OB-353, OB-355, OB-354, OB-357, OB-369, OB-375. **Engine image affected: yes** (portal and the nightly `summarise:`
line). **`deploy/` affected: no** (no ERE reads past `plan=`; `plan_db=` heads already kept by `cmd_runs`). UI: the
dashboard „Zużycie” card only. Lesson applied: full-E2E row.

### Changes Required:

#### 1. Plan parsing

**File**: `src/core/usage/plan.ts`, `plan.test.ts`; callers `src/core/summarise/agent.ts`, `src/core/chat/agent.ts`,
`src/core/settings/preview-agent.ts`, `src/core/usage/record.ts` `bindPlan`, `src/core/run-summarise.ts`

**Intent**: an event that yields no reading is counted, not silent.

**Contract**: `planReadingsOf` returns `{readings, unparsed}` (or a sibling) where an event with no usable window counts
1; an invalid date (`Number.isFinite(new Date(x).getTime())` false) or `utilization > 1.5` makes that window
unparsed. Nightly closing `summarise:` line appends ` plan_events=<n> plan_unparsed=<n>` after `plan=`; the portal
binding logs one deduped `plan_db=unparsed source=<chat|share|preview>` per binding when an event yields nothing.
Informational: no ERE, no reason.

#### 2. Plan status and tiles

**File**: `src/core/status/plan.ts` `readPlanStatus`, `src/core/db/plan.ts` `PlanRead`, `src/app/dashboard/usage-card.tsx`
`PlanTiles`/`planDetail`, tests

**Intent**: the tiles say why there is no reading.

**Contract**: `PlanRead` keeps the store's code; `readPlanStatus` logs one deduped `plan_db=<busy|unavailable> |
<CODE>`; `PlanTiles` shows `PLACEHOLDER[plan.state]` („Silnik pracuje”, „Niedostępne”) for `busy|unavailable` and adds
`data-plan-store=<ok|none|busy|unavailable>` to each tile wrapper; `none` keeps „brak odczytu” (the E2E first case).

#### 3. Chat, share and preview end of turn

**File**: `src/core/chat/agent.ts` `createChatAgent`, `src/core/settings/preview-agent.ts`, tests with a fake `query`

**Intent**: a truncated, refused or empty answer is never stored complete.

**Contract**: on the success branch: a set `assistantError` → `error` with `assistantCause(assistantError)`;
`stop_reason` in `{max_tokens, model_context_window_exceeded, refusal}` → `error` cause `stop_<reason>`; empty text
after `text ||= m.result` → `error` cause `empty`; `record(usage, "error_result")`; the turn stores `error` and sends
the `error` frame with the shipped generic copy. The `is_error` branch keeps its mapping (covers a CLI that ends a
`max_output_tokens` turn that way). Read the field names from `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`,
never guessed.

#### 4. Scan list and E2E

**File**: `src/core/portal/journal-emitters-scan.test.ts`, `src/core/portal/journal-seam.test.ts`,
`tests/e2e/plan-reading.spec.ts`, `src/core/run-summarise.test.ts`

**Intent**: keep phase 3's scan and the whole-line tests true.

**Contract**: `plan_db=unparsed|busy|unavailable` in `STATE_WORDS`/seam `STATE`; `run-summarise.test.ts` whole-line
expectations gain the two fields; `plan-reading.spec.ts` first case also asserts `data-plan-store="none"`, a later case
`data-plan-store="ok"`.

### Success Criteria:

#### Automated Verification:

- `plan.test.ts`: unknown shape, invalid date, `utilization` 2.0 → unparsed counts; a valid event unchanged; no
  `RangeError` reaches `recordPlanReadings`.
- Adapter rows (fake `query`): success + `stop_reason: "max_tokens"` → `error cause=stop_max_tokens`; success after an
  assistant `error: "max_output_tokens"` → `error cause=max_output_tokens`; empty text → `error cause=empty`;
  `end_turn` with text → `complete`; same rows for `preview-agent.ts`; a share generation hitting `stop_max_tokens`
  ends `failed`.
- `usage-card` / `readPlanStatus` rows: busy and unavailable details, `data-plan-store` per state, one deduped line.
- `run-summarise.test.ts` green with ` plan_events= plan_unparsed=`; wrapper `SUMMARISE_*` EREs still match the new line
  (`deploy/engine-line-fixtures.ts` rows).
- `tests/e2e/plan-reading.spec.ts`, `item-chat.spec.ts`, `team-summary-share.spec.ts`, `settings.spec.ts`, `usage.spec.ts`
  green.
- Deliberate breaks, red then restored, meta-check: drop the `stop_reason` check (only the `stop_reason` row goes red,
  proving the row does not pass through `assistantError`); render `PLACEHOLDER` for `none` (E2E first case red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 (assertions added to
  existing cases), no retry-only pass.

#### Manual Verification:

- [visual] Dashboard „Zużycie” card, plan tiles in store states ok (fresh and stale), none („brak odczytu”), busy („Silnik pracuje”), unavailable („Niedostępne”); both themes, 1280 and 400 px; busy/unavailable reached on a scratch engine root under the scratchpad (an unreadable `plan.db` file, a held write lock), never the maintainer's `data/`; against the accepted `2026-11-22-signal-portal` gate shots
- [reviewer] Post-ship: the first nightly `summarise:` line after the deploy in `ssh ad-ops runs` ends ` plan=<n|record_failed> plan_events=<n> plan_unparsed=<n>`; record the counts

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 5: Editions — orphaned week, Friday reasons, and the seam sweep

Driver: tdd
Driver why: the orphan check, the Friday reasons and the sentence/word equality test are absent and engine/wrapper rows can fail first.
Full e2e in phase gate: no

### Overview

OB-376, OB-377, follow-ups two-weekly-editions #9 (`unsentBefore` re-lists a by-the-week sent edition) and #10
(`previousBuiltAt` the later of the two; trigger fires because `runBuildDigest` is edited). **Engine image affected:
yes** (CLI). **`deploy/` affected: yes** (wrapper, fixtures, runbook). Last impl/tdd phase: carries the seam sweep.

### Changes Required:

#### 1. Orphan check

**File**: `src/core/digest/edition.ts` (pure `orphanedEditions(week, rows, files)`), `src/core/run-build-digest.ts`,
`src/core/run-send.ts`, `src/core/run-check-sent.ts`, tests

**Intent**: a lost `editions.db` after a Tuesday edition is named on the current image.

**Contract**: the week has no edition rows and `digest/<YYYY-Www>-2.md` exists → `orphaned=1` (a `-5.md` alone is the
legacy reading, not counted). Lines: `build-digest: <tag> already sent; nothing added by=week orphaned=<n>` (exit 1),
`send: <tag> already sent at <ts>; nothing sent by=week orphaned=<n>` (exit 1), `check: week=<w> sent at <ts> by=week
orphaned=<n>` (exit 1, the existing `check-sent[-previous]-exit1` reason). Weeks with edition rows and weeks built by
the previous image print exactly as today.

#### 2. Follow-ups #9 and #10

**File**: `src/core/run-send.ts` (`older` loop), `src/core/run-build-digest.ts` (`since`)

**Intent**: no repeated listing of a by-the-week sent edition; the build span never reaches past the latest digest.

**Contract**: the `unsentBefore` caller drops labels whose `editionSendState` is `sent`; `since` = the later of
`EditionStore.previousBuiltAt` and `DigestStore.previousBuiltAt`. Close both in the archive's follow-ups (#6 closed by
phase 2) through this change's `follow-ups/review-fixes.md`.

#### 3. Friday reasons and sentences

**File**: `deploy/systemd/ai-digest-run.sh` (`friday_alerts`, `mode_friday`), `deploy/engine-line-fixtures.ts`,
`src/core/run-notify-failure.ts` `FRIDAY_SENTENCE`, `deploy/systemd/ai-digest-run.test.ts`,
`src/core/run-notify-failure.test.ts`, `src/core/portal/journal-seam.test.ts`

**Intent**: every alarming Friday/Tuesday exit names its reason, and every reason has a sentence.

**Contract**: reasons `build-failed` (build exit ≥ 2, where `mode_friday` prints `step=send skipped (build-digest exit
N)`), `send-not-built` (`not built` / `has no edition row`), `send-error` (`cannot start the send` / `send: <tag>
error:`), `edition-uncertain` (`uncertain:`), `edition-orphaned` (`orphaned=[1-9]`); greps accept the tag with and
without ` edition=<label>`. `FRIDAY_SENTENCE` gains five entries, each under `// DESIGN-GAP: new sentence proposed by
the plan (owner accepts it in a [human] row).`; proposals:
- `build-failed`: „build-digest nie zbudował wydania (exit ≥ 2), więc send nie ruszył; przyczyna w linii `build-digest:` lub w błędzie nad nią.”
- `send-not-built`: „send nie znalazł zbudowanego wydania (`not built` albo `has no edition row`); uruchom `build-digest`, potem `send <wydanie>`.”
- `send-error`: „send nie mógł zacząć wysyłki albo przerwał ją błędem (`cannot start the send` / `error:`); przyczyna na końcu linii `send:`.”
- `edition-uncertain`: „Wcześniejsze wydanie ma niepotwierdzoną wysyłkę (`uncertain:`); sprawdź skrzynkę, potem `send <wydanie>` ręcznie.”
- `edition-orphaned`: „Tydzień ma plik wtorkowego wydania, ale brak jego wierszy w root/data/editions.db (`by=week orphaned=`); magazyn wydań zniknął — sprawdź kopię i runbook § 15.”
A new test parses every `check_fail <word>` reachable from `friday_alerts`/`mode_friday` and asserts the set equals the
`FRIDAY_SENTENCE` keys.

#### 4. Seam sweep

**File**: `AGENTS.md`, `deploy/README.md` §§ 7, 15–17, stale comments in touched modules, `context/changes/audit-m3-fixes/follow-ups/review-fixes.md` (new)

**Intent**: the docs name every new word exactly.

**Contract**: AGENTS.md bullets and runbook lines for: `newsletter_db=busy`, `newsletter_<kind>=busy|unknown
reason=no_store|failed reason=no_root`, `newsletter_signup=failed … stage=<w> | Name CODE`, the daily field
`door_failed=` (thirteen fields, threshold 1), readiness `plan_db=|guests_db=|newsletter_db=|editions_db=`, status keys
`portal_plan_db=`… , check reasons `plan-db`, `guests-db`, `newsletter-db`, `editions-db`, `guests-lost`,
`newsletter-lost` and stamps `guests-configured`/`newsletter-configured`, `guests_db=error op=<w>`, `<store>_db=error`
from the read pass, `plan_db=unparsed|busy|unavailable`, ` plan_events= plan_unparsed=`, chat `cause=stop_<reason>|
empty|max_output_tokens`, `by=week orphaned=<n>`, the five Friday reasons, `journal-emitters-scan.test.ts`. Duplicated
helpers (e.g. two SMTP stage classifiers) merged; the `readBoundedBody` follow-up untouched.

### Success Criteria:

#### Automated Verification:

- `edition.test.ts` `orphanedEditions`: `-2.md` without rows → 1; rows present → 0; only `-5.md` → 0; no files → 0.
- `run-build-digest.test.ts`, `run-send.test.ts`, `run-check-sent.test.ts`: orphan lines and exit 1; unchanged lines for
  a legacy week and an editions week; #9 (a by-the-week sent edition not listed again) and #10 (`since` is the later
  date) rows.
- `ai-digest-run.test.ts`: each of the five reasons from a fixture journal of the current and the previous image (the
  four non-orphan ones match on both), `reasons=` line accepted by `FRIDAY_REASONS_LINE_RE`; the equality test of
  wrapper words and `FRIDAY_SENTENCE` keys; `run-notify-failure.test.ts` sentences per reason.
- Seam sweep greps recorded in handoff §3 (every word above found in AGENTS.md and `deploy/README.md`).
- Deliberate breaks, red then restored, meta-check: count a `-5.md` as orphaned; drop `edition-orphaned` from
  `FRIDAY_SENTENCE` (the equality test, not only the sentence row, goes red); drop the ` edition=<label>` tolerance in a
  grep (current-image fixture red).
- Docker installer test `ALL PASSED` and shellcheck clean.
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`).

#### Manual Verification:

- [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `137 passed (2.9m)` seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 e2e`, expected 137 + 0, no flaky (lesson)
- [reviewer] (CI at ship) ci-local ops-check: regex `^PASS: timers not enabled by the installer$` and `^ALL PASSED$`, lines seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 ops-check`
- [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md bullets and `deploy/README.md` runbook lines match the code for every new journal word, readiness line, status key, alarm reason and stamp of phases 1–5; follow-ups file written
- [reviewer] Post-ship: after `scripts/prod-reinstall-local.sh <sha>`, the next Friday or Tuesday run line in `ssh ad-ops runs` (`run: mode=friday alert=`) parses and, when it alarms, carries `reasons=`
- [human] Owner accepts the five DESIGN-GAP `FRIDAY_SENTENCE` proposals in `src/core/run-notify-failure.ts` (`build-failed`, `send-not-built`, `send-error`, `edition-uncertain`, `edition-orphaned`)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Temp-file stores and fake transports for the door; `startSink` refusals per SMTP stage.
- Wrapper and `ad-ops-root` functions through their existing bash test harness (`ai-digest-run.test.ts`,
  `ad-ops.test.ts`), fixtures for both images.
- Fake `query` for the three adapters; pure `planReadingsOf`, `orphanedEditions`.
- The emitter scan over the real `src/` tree.

### Integration Tests:

- Full Playwright suite in phases 1, 2, 4 (newsletter door, readiness, guest login, plan tiles, chat/share/preview).
- The installer container test in phases 1, 2, 3, 5.

### Manual Testing Steps:

1. Visual gate of the plan tiles (phase 4).
2. Post-ship `ssh ad-ops status` / `runs` reads (phases 2–5 `[reviewer]` rows).
3. Owner rows: threshold, SMTP classification, Friday sentences.

## Performance Considerations

Readiness opens four more read-only handles (one per path per process, cached); the emitter scan reads `src/` once per
Vitest run (as `role-guard-scan` does).

## Migration Notes

None. Two new root-owned stamp files under `/opt/ai-digest` (written by the check), removed by nothing; a rollback
leaves them inert (the previous image prints no `guests_db=`, so `unknown`).

## References

- Research: `context/changes/audit-m3-fixes/research.md`
- Audit: `git show origin/docs/observability-audit-2026-11-28-m3:context/audits/observability/2026-11-29_plan-usage-meter-guest-access-action-messages-item-chat-below-two-weekly-editions-newsletter-signup.md`
- Precedents: `settings_alerts`/`settings-lost` (wrapper), `src/core/share/operations.ts` `logSend`,
  `src/app/role-guard-scan.test.ts` `walk`, `context/archive/2026-11-29-newsletter-signup/reviews/plan-review.md` F4
- Follow-ups: `context/archive/2026-11-29-two-weekly-editions/follow-ups/review-fixes.md` #6, #9, #10;
  `context/archive/2026-11-25-portal-error-counting/follow-ups/review-fixes.md` F7

## Autonomous decisions

1. **Unsubscribe threshold 1 through a new last field `door_failed=`** `[human-review]`. Chosen: a separate count with
   `PORTAL_DOOR_FAILED_MAX=1`, same advisory `portal-errors`. Rejected: counting under `faults` 3 only (a single
   failure — two lines — stays silent, against PRD v4 Guardrails „wypis zawsze działa”). Why: the PRD guardrail; the
   threshold is a proposal like the five of portal-error-counting. Would change: the owner preferring the shared
   threshold. `[human]` row 1.7.
2. **SMTP classification by nodemailer `err.command`** `[human-review]` (resolves change.md decision 3 in favour of
   keeping F4). Chosen: `RCPT TO` 550–554 → `rejected` (state); everything else → `failed stage=<w> | Name CODE`.
   Rejected: a daily `rejected` count with a threshold (bots could raise it). Would change: a relay that refuses the
   sender only at RCPT stage (then a per-day „every sign-up rejected” rule). `[human]` row 1.8.
3. **Visitor page for an absent store stays `done`/`invalid`**; journal `reason=no_store`, null root a counted
   `failed reason=no_root`. Why: no subscriber exists at a root without a store; accepted copy H-208/H-209; the E2E spec
   runs storeless. Not against the PRD: the address really is not on any list. Would change: subscriber mailing (S-08)
   shipping while a store can be lost (then `error`).
4. **Lost-store alarm in check mode** (stamps `guests-configured`, `newsletter-configured`), not daily: the daily run
   reads no readiness. Check reasons need no sentence. Would change: a daily engine step printing the store word.
5. **`plan_unparsed` informational only** (research recommendation). Rejected: an advisory reason (needs a sentence and
   could alarm on an SDK shape change the owner cannot act on). Would change: the plan tiles going stale for days in
   production while events arrive.
6. **`login_link result=failed`, `test_mail=uncertain`, `share_send=uncertain`, every `=busy`, `plan_db=unavailable`
   stay states**, named with reasons in the scan list. Would change: the owner wanting lost replies alarmed.
7. **OB-352 narrowed** to a store-head parameter of `withReadPass` for the four M-3 stores; engine callers unchanged.
   Would change: impl finding `withReadPass` shared in a way that a parameter cannot carry.
8. **`editions-store` reason folded into `send-error`**: send prints no `editions store` line. Would change: a send line
   naming the store.
9. **Follow-ups #9 and #10 joined phase 5** (#10's trigger „next edit of `run-build-digest.ts`” fires; both are one
   line in the same functions). #6 (editions readiness line) closes in phase 2.
10. **Five phases, not research's six**: the fault-ERE words of the door ship with the door (phase 1, so the critical
    finding is fixed end to end), the store-head ERE words with the store words (phase 2), and the plan and chat
    fixes merge (phase 4: same adapters `chat/agent.ts`, `preview-agent.ts`). No `e2e` phase: no risk needs a new
    browser spec (the newsletter, readiness, plan and chat specs exist and are extended), so the seam sweep sits in the
    last phase.
11. **Five Polish `FRIDAY_SENTENCE` proposals** are DESIGN-GAP copy; owner accepts in `[human]` row 5.12.
12. **The skill's interview** (complexity, questions, phase approval) decided in place: HIGH complexity, zero
    questions (research and change.md settle every solution choice; product choices are the `[human-review]` rows
    above). No roadmap edit (non-roadmap change; `roadmap.md` has no item with this Change ID).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Newsletter door end to end

#### Automated

- [ ] 1.1 operations.test.ts and door.test.ts: error/busy words, no_root/no_store, SMTP stages, address-leak row
- [ ] 1.2 journal-seam and ai-digest-run rows: door words in FAULTS/STATE, door_failed= field, advisory on one failure, verbatim ERE
- [ ] 1.3 newsletter-door.anon.spec.ts and newsletter.anon.spec.ts unchanged and green
- [ ] 1.4 Deliberate breaks (onFault dropped, MAIL FROM as rejected, wrapper-only ERE drop) red then restored, meta-check recorded
- [ ] 1.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0, no retry-only pass

#### Manual

- [ ] 1.6 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green — regex `^ALL PASSED$`, line seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 ops-check`
- [ ] 1.7 [human] Owner accepts the threshold 1 for a failed unsubscribe through the new `door_failed=` field of the daily line (decision `[human-review]` 1)
- [ ] 1.8 [human] Owner confirms the SMTP classification: only a recipient (`RCPT TO`) 550–554 refusal stays `rejected`, every sender/DATA/auth/connection refusal is a counted `failed` (decision `[human-review]` 2, change.md decision 3)

### Phase 2: Store words — readiness lines, guest store identity, lost-store stamps

#### Automated

- [ ] 2.1 readiness.test.ts: four new lines (absent, ok, too new incl. probe F7, unreadable), ready= unchanged
- [ ] 2.2 login.test.ts: guests_db=error op= words, portal handle kept, guests handle released, owner words unchanged
- [ ] 2.3 Read-pass rows: each M-3 store logs its own head, engine stores keep engine_db=error
- [ ] 2.4 ad-ops, ai-digest-run, prod-verify, journal-seam rows: keys, <name>-db alarms, lost stamps, unknown quiet, notices, verbatim ERE
- [ ] 2.5 portal-readiness.anon.spec.ts and guest-access.spec.ts green
- [ ] 2.6 Deliberate breaks (probe ok for newer, failed(e) for a guest fault, stamp on unknown) red then restored, meta-check recorded
- [ ] 2.7 Docker installer test ALL PASSED and shellcheck clean
- [ ] 2.8 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0, no retry-only pass

#### Manual

- [ ] 2.9 [reviewer] (CI at ship) ci-local ops-check: regex `^PASS: systemd units installed and verified$` and `^ALL PASSED$`, lines seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 ops-check`
- [ ] 2.10 [reviewer] Post-ship: `ssh ad-ops status` prints `portal_plan_db=`, `portal_guests_db=`, `portal_newsletter_db=`, `portal_editions_db=` with a word from `absent|ok` after the reinstall, and the next check line (`ssh ad-ops runs`, `run: mode=check alert=`) carries none of `plan-db`, `guests-db`, `newsletter-db`, `editions-db`, `guests-lost`, `newsletter-lost`

### Phase 3: Fault list completion and the emitter scan

#### Automated

- [ ] 3.1 journal-emitters-scan.test.ts red on the phase base, green after the ERE additions
- [ ] 3.2 journal-seam.test.ts and ai-digest-run.test.ts green, login_link failure counted once
- [ ] 3.3 Deliberate breaks (unlisted scratch emitter, state word moved into the ERE) red then restored, meta-check recorded
- [ ] 3.4 Docker installer test ALL PASSED and shellcheck clean
- [ ] 3.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped

#### Manual

- [ ] 3.6 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  242 passed (242)` seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 gate`, expected baseline + the new files of this change
- [ ] 3.7 [reviewer] Post-ship: the next daily line in `ssh ad-ops runs` has thirteen fields ending ` door_failed=<n>` and `faults=` is a number

### Phase 4: Agent adapters — plan readings, plan tiles and the chat end of turn

#### Automated

- [ ] 4.1 plan.test.ts: unknown shape, invalid date, utilization 2.0 counted unparsed, no RangeError
- [ ] 4.2 Adapter rows (fake query): stop_max_tokens, max_output_tokens, empty, end_turn complete; preview-agent twins; share stop_max_tokens failed
- [ ] 4.3 usage-card and readPlanStatus rows: busy/unavailable details, data-plan-store, one deduped line
- [ ] 4.4 run-summarise.test.ts with plan_events/plan_unparsed, wrapper SUMMARISE EREs still match
- [ ] 4.5 plan-reading, item-chat, team-summary-share, settings, usage specs green
- [ ] 4.6 Deliberate breaks (stop_reason check dropped, PLACEHOLDER for none) red then restored, meta-check recorded
- [ ] 4.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0, no retry-only pass

#### Manual

- [ ] 4.8 [visual] Dashboard „Zużycie” card, plan tiles in store states ok (fresh and stale), none („brak odczytu”), busy („Silnik pracuje”), unavailable („Niedostępne”); both themes, 1280 and 400 px; busy/unavailable reached on a scratch engine root under the scratchpad (an unreadable `plan.db` file, a held write lock), never the maintainer's `data/`; against the accepted `2026-11-22-signal-portal` gate shots
- [ ] 4.9 [reviewer] Post-ship: the first nightly `summarise:` line after the deploy in `ssh ad-ops runs` ends ` plan=<n|record_failed> plan_events=<n> plan_unparsed=<n>`; record the counts

### Phase 5: Editions — orphaned week, Friday reasons, and the seam sweep

#### Automated

- [ ] 5.1 edition.test.ts orphanedEditions: -2.md without rows 1, rows 0, only -5.md 0, no files 0
- [ ] 5.2 run-build-digest, run-send, run-check-sent rows: orphan lines exit 1, legacy and editions weeks unchanged, #9 and #10
- [ ] 5.3 ai-digest-run and run-notify-failure rows: five reasons on both images, reasons= line, wrapper words equal FRIDAY_SENTENCE keys
- [ ] 5.4 Seam sweep greps recorded in handoff §3
- [ ] 5.5 Deliberate breaks (-5.md counted, sentence dropped, edition= tolerance dropped) red then restored, meta-check recorded
- [ ] 5.6 Docker installer test ALL PASSED and shellcheck clean
- [ ] 5.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped

#### Manual

- [ ] 5.8 [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `137 passed (2.9m)` seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 e2e`, expected 137 + 0, no flaky (lesson)
- [ ] 5.9 [reviewer] (CI at ship) ci-local ops-check: regex `^PASS: timers not enabled by the installer$` and `^ALL PASSED$`, lines seen in `scripts/ci-local.sh --log c7f764aa3a04784c74ca6339a3a61aa00c0ed164 ops-check`
- [ ] 5.10 [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md bullets and `deploy/README.md` runbook lines match the code for every new journal word, readiness line, status key, alarm reason and stamp of phases 1–5; follow-ups file written
- [ ] 5.11 [reviewer] Post-ship: after `scripts/prod-reinstall-local.sh <sha>`, the next Friday or Tuesday run line in `ssh ad-ops runs` (`run: mode=friday alert=`) parses and, when it alarms, carries `reasons=`
- [ ] 5.12 [human] Owner accepts the five DESIGN-GAP `FRIDAY_SENTENCE` proposals in `src/core/run-notify-failure.ts` (`build-failed`, `send-not-built`, `send-error`, `edition-uncertain`, `edition-orphaned`)

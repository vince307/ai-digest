# chat-share-obs-fixes Implementation Plan

## Overview

Close the 15 in-scope findings of audit 2026-11-16_0609 (PR #81) before the owner puts `CLAUDE_CODE_OAUTH_TOKEN` into
`portal.env`: the two CRITICAL ones (OB-111 a usage warning pauses chat for days; OB-135 a share mail some recipients
never got reads as fully sent), the HIGH chat, share and `/sources` findings (OB-112, OB-113 adapter half, OB-114,
OB-115, OB-116, OB-117, OB-125, OB-126 journal half, OB-128, OB-136, OB-137, OB-138) and the cross-cutting OB-143
(`chat.db`/`share.db` invisible to readiness and the Friday check), plus the follow-ups whose Triggers fire here (item-chat
F5, share „store errors outside the typed results” bullets 1–2, portal-sources #11 two bullets). Every new word is a
fixed word, a code, a count or a variable NAME — never an address, question, answer, SMTP/API message or `detail` text
(test-plan risk #7).

## Current State Analysis

Grounded in `research.md` §§ A–F (file + symbol anchors) and `change.md`'s re-verified finding table:

- **Limit rule** (`src/core/chat/agent.ts` run loop): every `rate_limit_event` whose `rate_limit_info.status !==
  "allowed"` ends the turn as `limit`, so `allowed_warning` pauses chat (and share, same adapter) until `resetsAt` or
  now+5 h; `agent.test.ts` `it.each([["allowed_warning", …], ["rejected", …]])` pins it. Pinned SDK 0.3.322 types
  `SDKRateLimitInfo.status: 'allowed' | 'allowed_warning' | 'rejected'`, `rateLimitType` (6 values), `resetsAt`.
- **Partial send** (`src/core/share/operations.ts` `sendShare`): `info` is cast to `{ messageId?: string }`; nodemailer
  10.5.0 resolves with `accepted`/`rejected`/`rejectedErrors` when ≥ 1 RCPT was accepted (worker probe against the
  repo's `smtp-server`), throws `EENVELOPE` when all were rejected. Today a partial reject is `share_send=sent`.
- **Causes** (`turn.ts` `logTurn`, `share.ts` `logShare`): lines carry only `reason=<ChatReason>`; `ChatOutcome.reason`
  is free text and correctly never logged, but no fixed cause replaces it. SDK child-exit errors carry
  `errorClass`/`exitCode`/`signal` (`sdk.mjs` `getProcessExitError`), message = stderr tail (never loggable).
- **Store errors in a turn** (`turn.ts`/`share.ts` `execute`): `catch {}` around `settleStale`, `chatAvailability`,
  `readThread` flattens to `refused reason=unavailable`. Both limit paths write the failure before `setPause`.
- **Share transitions** (`sendShare`): `createTransport` and `finishSend(draft)` sit after `beginSend` inside the outer
  `try`, so a throw leaves the row `sending` and answers `failed`; `transport.close()` in `finally` can turn a delivered
  mail into `failed`. `saveShareDraft` answers `closed` on a store error; `share/actions.ts` `context()` has no try.
- **Sources** (`src/app/sources/actions.ts`): bare `catch {}` → `result=failed kind=unknown`, no error tail; the blog
  `temporary` branch drops the transport cause (`src/core/blogs/http.ts` `transportTags` unused there);
  `src/core/status/sources.ts` `readSourceStates` logs nothing on a YAML or handle failure and can throw through
  `withReadPass` (`src/core/db/read-only.ts` rethrows unclassifiable errors) despite its „Never throws” doc.
- **Readiness** (`src/core/portal/readiness.ts` `checkReadiness`): `chat=<enabled|disabled|fake>` hides three disabled
  causes (`guards.ts` `chatMode`: `api_key`, `no_token`, `no_binary`, in that order) and no probe exists for
  `chat.db`/`share.db`. The wrapper `deploy/systemd/ai-digest-run.sh` `portal_ready` parses only `engine_db=`/`runs_db=`.
  `scripts/prod-verify.sh` treats any non-allowlisted `problems=` token as an image fault (rollback).
- **Client** (`use-chat-stream.ts`, `use-share-stream.ts`): `!res.ok` → generic error (a 401 is not told apart); chat
  `paused`/`error` frames ignore `reason`/`until`; `share-composer.tsx` `send` catch says „not sent” without a refresh;
  autosave has no `.catch` and any status but `saved` blanks the status line.

## Desired End State

On the day the owner sets the token: (1) an `allowed_warning` never pauses chat or share; a `rejected` limit pauses with
`limit_type=` and `until=` in the journal line and the UI names the end time; (2) a partial share send is stored `sent`
with `reason='partial'` and only the accepted addresses, the journal says `share_send=partial … accepted=<a>
rejected=<r>`, and the UI says „do {a} z {n} adresów”; (3) every chat, share and `/sources` failure leaves one `portal:`
line with a fixed cause word or ` | Name CODE`, and the UI names the state (token rejected, disabled with its reason,
limit until, session expired → login, send outcome unknown, draft not saved); (4) readiness prints `chat=… reason=
bin=` and `chat_db=`/`share_db=` lines (informational, never in `ready=`/`problems=`), and the Friday check alarms on a
broken `chat.db`/`share.db` or a portal configured with an API key or without the Claude binary.

Verification: Vitest (fake `query`, local `smtp-server` with a per-address RCPT reject, both parser tests over shared
fixtures), image build + `image-smoke.sh` and the installer container test in Phase 4's own gate, Playwright specs in
Phase 6, the `[visual]` row, the `[reviewer] (CI at ship)` rows and the `[human]` rows after the merge.

### Key Discoveries:

- `agent.ts` serves chat and share (`share.ts` `runShareGeneration` → `createChatAgent`), so OB-111 and the cause
  vocabulary land once; `turn.ts`/`share.ts` duplicate the execute/log shape and change together.
- `shares.reason` is free `TEXT` and `status` keeps `sent` (`share-migrations/0001_shares.sql`), so a partial send needs
  no migration; `recentRecipients` reads `status='sent'` rows, so rewriting `recipients` to the accepted list stops
  suggesting rejected addresses.
- Readiness is a two-tier contract (precedent `context/archive/2026-11-15-portal-audit-fixes/plan.md` „Rejected:
  flipping `ready=`”): new facts go in informational lines, an absent line is `unknown` (no alarm), alarms live in the
  Friday check. `prod-verify.sh` and `deploy/ops/ad-ops-root` need no change (`ad-ops-root` `portal_ready` anchors
  `db=` at line start; `cmd_runs` passes every `chat_*`/`share_*`/`source_*` prefix).
- Body-pinning tests: `src/core/portal/readiness.test.ts` (`.at(-2)` positions), `scripts/image-smoke.sh` (anchored regex
  ending `chat=disabled sources_channels=disabled$`, seen in the 89acce5 image log), `tests/e2e/portal-readiness.anon.spec.ts`
  (exact array with `chat=fake`). Placing `chat_db=`/`share_db=` right after `runs_db=` keeps `chat=` and
  `sources_channels=` the last two lines.
- `src/core/chat/e2e-query.ts` has `[e2e:limit]`/`[e2e:error]` for chat only; `tests/e2e/support/smtp-sink.ts` has no
  `onRcptTo`; `src/core/share/operations.test.ts` `fakeServer()` has `mode.rcptReject` (all recipients).
- No lessons file exists in `context/foundation/`. The step prompt's lesson from S-06 applies to Phase 4: a phase that
  changes readiness or ops output runs `scripts/image-smoke.sh` (after the profile's `docker build`) in its own gate,
  not only at ship.

## What We're NOT Doing

- MEDIUM/LOW findings (`change.md` § Deferred): OB-118–OB-124, OB-129–OB-134, OB-139, OB-140, OB-142, OB-144–OB-146.
  OB-141's `smtp=<code>` rides along only because Phase 3 rewrites `logSend` anyway (a number, no text).
- OB-127 (owner decision S-06 row 3.6: no `YOUTUBE_API_KEY` in the portal).
- OB-113 Friday cgroup `oom_kill` read (own `deploy/` design; Trigger: first `exited_137`/`signal_SIGKILL` cause word in
  `ssh ad-ops runs`). No `Options.stderr` capture: the exit-error fields carry the cause without stderr text.
- An escalation (mail or readiness word) for a revoked token (OB-116): journal cause + UI state only; follow-up with
  Trigger „first `reason=auth` in `ssh ad-ops runs`”.
- Persisting the rejected address list (no `share-migrations/0002`), any `chat.db`/`share.db`/engine migration.
- Changes to `scripts/prod-verify.sh`, `deploy/ops/ad-ops-root`, the `/sources` UI copy (owner row 4.7), the PRD text
  (owned by `/10x-prd`; `[human]` row 1.6).
- Live checks: no server contact, no real recipient rejection, no model call.

## Implementation Approach

Server truth first, then its surfaces. Phases 1–3 are core fixes led by failing Vitest cases (fake `query`, real
temporary SQLite files, in-process `smtp-server`). Phase 4 publishes the new facts on readiness and teaches the Friday
check, with the image smoke and installer test in its own gate; it also gives `chatAvailability` the disabled reason the
UI needs. Phase 5 makes the client name every state (G1–G7) and prepares the E2E fakes; it is the last impl phase and
carries the seam sweep. Phase 6 proves the browser-level risks with Playwright.

Research proposed 6 phases with sources as its own phase 4, client as phase 5 (impl then e2e in the same phase) and
readiness last. Reshaped: share transitions and sources journal merge into Phase 3 (both small, server-only, tdd), and
readiness moves before the client so the client phase can be the last impl phase (seam sweep) with the E2E phase after
it, as the step prompt requires.

## Critical Implementation Details

- **Never in `ready=`/`problems=`.** Any new token there reaches `prod-verify.sh`'s image-fault branch and rolls back the
  deploy that introduces it. The readiness fixtures for every new body assert `ready=yes problems=none`.
- **No free text in lines.** `ChatOutcome.reason`, the SDK exit `message` (stderr tail), nodemailer `message`/`response`
  (they quote addresses) and `operations.ts` `detail` never reach `portalLog`; causes come from closed sets in code
  (enum, or a regex-validated SDK enum value falling back to `other`).
- **Ordering in limit paths.** `setPause` before `finishGeneration`/`finish`, so a throw in the second still leaves the
  pause (share follow-up bullet 2).
- **Transport before `beginSend`.** A transport that cannot be created must not change the row.

## Phase 1: Pre-token CRITICAL pair — warning never pauses, partial send is partial

Driver: tdd
Driver why: the inverted limit rule and the partial-send result are absent; `agent.test.ts` and `operations.test.ts` (per-address RCPT reject) can fail first.
Full e2e in phase gate: yes
Full e2e why: plan review F1 — edits rendered `share-composer.tsx`/`types.ts` and the `sendShare` result the share E2E spec drives

### Overview

OB-111 and OB-135 in core only. The share composer gets a minimal type-compatible fallback (partial shows the existing
sent block) until Phase 5 gives it its own copy.

### Changes Required:

#### 1. Limit rule in the adapter

**File**: `src/core/chat/agent.ts`, `src/core/chat/agent.test.ts`

**Intent**: end the turn as `limit` only on `status === "rejected"`; an `allowed_warning` continues the turn and is
remembered on the outcome. Owner decision 2026-11-16 (S-04 row 5.7) over PRD v2's „bliski wyczerpania”.

**Contract**: `ChatOutcome` gains `limitType?: LimitType` and `limitWarning?: LimitType` where `LimitType` is the SDK's
six `rateLimitType` values plus `other` (unknown or missing value → `other`). The `it.each` case loses its
`allowed_warning` row; the „ignores an allowed rate_limit_event” case gains `allowed_warning` and asserts the outcome is
`complete` with `limitWarning`.

#### 2. Limit words in the chat and share lines

**File**: `src/core/chat/turn.ts`, `src/core/chat/share.ts` (+ tests)

**Intent**: a completed turn/generation that saw a warning logs `limit_status=allowed_warning limit_type=<w>`; a paused
one logs `reason=limit limit_type=<w> until=<ISO UTC>`.

**Contract**: `chat_turn=<status> reason=<word> [limit_status=allowed_warning] [limit_type=<w>] [until=<ISO>]`;
`share_generate=<…> reason=<word>` with the same optional fields. Words match `^[a-z0-9_]+$`; `until` is
`Date.toISOString()`.

#### 3. Partial send in the share store and operation

**File**: `src/core/db/share.ts` `finishSend`, `src/core/share/operations.ts` `sendShare`/`logSend`/`SendResult`,
`src/core/share/operations.test.ts`, `src/app/items/[id]/share/types.ts`, `share-composer.tsx` (fallback only)

**Intent**: read `accepted`/`rejected` from the resolved info (guarded: arrays of strings, else treated as full
success); with ≥ 1 rejected, finish the row `sent` with `reason='partial'` and `recipients` = accepted addresses, answer a
`partial` result, log `share_send=partial recipients=<n> accepted=<a> rejected=<r>`. Addresses never reach a log.

**Contract**: `SendResult` gains `{ status: "partial"; messageId: string; accepted: number; total: number; rejected:
string[] }`; `finishSend(id, "sent", { reason?: "partial"; recipients?: string[] })`. `fakeServer()` gains a per-address
reject (`onRcptTo` refusing addresses with a marker local part, 550). The all-rejected path stays `EENVELOPE` → draft +
`send_failed` (existing).

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: `allowed_warning` event then a result → `complete` with `limitWarning`; `rejected` → `limit`
  with `limitType` and parsed `resetsAt`; unknown `rateLimitType` → `other`; turn and share lines for warning-complete and
  rejected-paused carry exactly the fixed fields; partial send against the in-process `smtp-server` → row `sent`,
  `reason='partial'`, `recipients` = accepted only, `recentRecipients` excludes the rejected address, result `partial`
  with counts, line `share_send=partial recipients=2 accepted=1 rejected=1` and no address in any captured line;
  all-rejected keeps draft + `send_failed`
- Deliberate breaks, each red then restored: re-add `status !== "allowed"` → the warning case red (meta-check: the case
  drives the real run loop with a fake `query` yielding a real-shaped `rate_limit_event`, so it proves the rule, not a
  mocked outcome); ignore `info.rejected` → the partial case red (meta-check: the reject comes from the real
  `smtp-server` RCPT reply through nodemailer, so it proves nodemailer's resolve shape, not a stub)
- Gate counts: Vitest = baseline 110 files / 2320 + delta (handoff §3); local gate (contract § Verification) green
  incl. full E2E (47 baseline + delta) and smoke 3100; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] No address, question, answer or SDK/SMTP message in any new or changed `portal:` line; `limit_type` values come from a closed set
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> image` has `PASS: portal starts the bundled Claude CLI under the server flags` and `ALL PASSED` (both seen in `--log 89acce5910234665f79c324abf714a3b5d8d6149 image`, the run 8603f6f reuses)
- [human] Owner confirms that PRD v2 § Business Logic Changes („bliski wyczerpania”) is amended through `/10x-prd` to the 2026-11-16 decision: `allowed_warning` never pauses chat, only a `rejected` limit does

**Implementation Note**: phase commit only on the full local gate (contract § Verification).

---

## Phase 2: Fixed cause words, store errors in turns, one-shot event lines

Driver: tdd
Driver why: no cause field, exit-error mapping, logged store-error catch or no-dedup option exists; turn, share, log and route tests can fail first.
Full e2e in phase gate: yes

### Overview

OB-112 / item-chat F5, OB-113 adapter half, OB-115, OB-116 (line), share follow-up bullet 2, portal-sources #11 bullet 1,
and request lines for refused bodies. Touches both routes (log calls), hence the full E2E in the gate.

### Changes Required:

#### 1. Cause vocabulary on the outcome

**File**: `src/core/chat/agent.ts` (+ test)

**Intent**: every outcome carries one fixed `cause` word derived from the path, never from message text (research § A
table).

**Contract**: `ChatOutcome.cause: ChatCause` — `api_key_source`, the `SDKAssistantMessageError` enum word when valid
(else `other`), `status_<3 digits>`, `rate_limit`, `rejected`, `no_result`, `exited_<1–3 digits>`, `signal_<SIG…>`
(validated `/^SIG[A-Z0-9]{1,8}$/`, else `query_failed`), `query_failed`, `none` for complete/stopped. The child-exit word reads
`errorClass`/`exitCode`/`signal` of the thrown error; a fake error shaped like `getProcessExitError` pins it, and an
error without those fields falls back to `query_failed`.

#### 2. Lines with the cause and store errors with their code

**File**: `src/core/chat/turn.ts`, `src/core/chat/share.ts` (+ tests)

**Intent**: `logTurn`/`logShare` add `cause=<word>` (incl. `deadline`, `reason=auth cause=<word>`); the `catch {}` around
`settleStale`/`settleStaleShares`, `chatAvailability` and `readThread` keeps the error and logs it once as
`chat_db=error | Name CODE` (`share_db=` for share-store reads) before refusing `unavailable`; limit paths call
`setPause` before `finish`/`fail("limit")`.

**Contract**: refusal shape unchanged for the client; `describeDbError` renders the tail.

#### 3. `portalLog` one-shot option

**File**: `src/core/portal/log.ts` (+ test), callers `turn.ts`, `share.ts`, `share/operations.ts` `logSend`,
`src/app/sources/actions.ts` `logEvent`, `src/app/api/items/[id]/chat/route.ts`, `src/app/api/items/[id]/share/route.ts`

**Intent**: event lines bypass dedup instead of passing a unique `dedupKey`, so they stop filling the 256-key map.

**Contract**: `portalLog(event, { …, dedup?: false })`; with `false` no key is stored; no caller passes a random or
counter `dedupKey` afterwards (`git grep -n "randomUUID()\|#\${++" -- src` on log calls empty).

#### 4. Refused request lines

**File**: both route files (+ route tests)

**Intent**: 413/415/400 log `chat_turn=refused reason=bad_request cause=<too_large|bad_type|bad_body>`
(`share_generate=refused reason=bad_request cause=…` for share); 401 logs nothing. Plan review F3: the heads stay the
existing `chat_turn=`/`share_generate=` because `deploy/ops/ad-ops-root` `cmd_runs` passes only listed heads, and a new
`chat_request=` head would be invisible in `ssh ad-ops runs` (`ad-ops-root` stays unchanged, § What We're NOT Doing).

**Contract**: response bodies and statuses unchanged.

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: cause word per adapter path incl. a `process_exited_nonzero` fake (`exited_137`), a
  `process_killed_by_signal` fake (`signal_SIGKILL`), a signal failing the pattern (e.g. `unknown`) → `query_failed` and a
  plain `Error` (`query_failed`); `chat_turn` and `share_generate` lines carry `cause=`; a `chatAvailability` throw on a
  temporary `chat.db` set to `user_version` 2 logs one `chat_db=` line with ` | ` tail and refuses `unavailable`; a throw
  in `finishGeneration` on the limit path still leaves `chat_pause` set; `portalLog` with `dedup: false` logs twice and
  `seenSize()` stays 0; routes log `chat_turn=refused reason=bad_request cause=too_large` on 16 385 bytes and nothing on 401
- Deliberate breaks, each red then restored: log `ChatOutcome.reason` instead of `cause` → the „no free text” case red
  (meta-check: the fake result text contains an e-mail-like and a sentence string, so the assertion proves no text
  leaks, not just a field name); swap back to `finish` before `setPause` → the ordering case red; drop `dedup: false`
  handling → the map-size case red
- Gate counts: Vitest = baseline + delta; local gate green incl. full E2E (47 baseline + delta) and smoke 3100; ports
  3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] Cause words are a closed set in code; no `message`, `reason` text, stderr or `detail` reaches a line; `Options.stderr` not used
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> image` has `PASS: portal healthy under the server flags` and `ALL PASSED` (both seen in `--log 89acce5910234665f79c324abf714a3b5d8d6149 image`)

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 3: Share state after the send starts, share actions, sources journal

Driver: tdd
Driver why: the guarded transitions, the autosave `error` result, the `context()` try, the sources error tail, `cause=` and the shared loader are absent; operation, action and status tests can fail first.
Full e2e in phase gate: yes
Full e2e why: plan review F2 — edits the Server Actions of `/items/[id]/share` and `/sources` and the loaders behind `/`, `/items`, `/sources`

### Overview

OB-136, OB-138 (server), share follow-up bullet 1, OB-141 ride-along; OB-125, OB-126 (journal), OB-128, portal-sources
#11 bullet 2. Server Actions change their results and the page loaders change; no new copy (the client reads the new results in Phase 5).

### Changes Required:

#### 1. Explicit state after `beginSend`

**File**: `src/core/share/operations.ts` `sendShare`/`logSend` (+ test)

**Intent**: create the transport before `beginSend` (failure → `failed`, row untouched); guard each `finishSend` so the
result and line reflect the SMTP outcome and a store error is logged separately (`share_db=error | Name CODE`); make
`close` best-effort with no effect on the result; `logSend` adds `smtp=<3-digit responseCode>` when numeric.

**Contract**: no path after `beginSend` leaves the row `sending` while answering; a delivered mail never answers `failed`.

#### 2. Draft save and action context

**File**: `src/core/share/operations.ts` `saveShareDraft`, `src/app/items/[id]/share/actions.ts` (+ tests)

**Intent**: a store error answers `{ status: "error" }` (journal line exists); `context()` reads under a try, logs
`share_db=error | Name CODE` and answers a typed `unavailable` result from every action.

**Contract**: `saveDraftAction` result union gains `error`; `previewAction`/`sendAction` gain `unavailable`.

#### 3. Sources failures with a tail and a cause

**File**: `src/core/sources/operations.ts`, `src/app/sources/actions.ts` (+ tests)

**Intent**: `failed` results carry the caught error (not text) and the action logs it as the ` | Name CODE` tail;
the blog `temporary` branch maps `transportTags` to `cause=dns|timeout|tls|refused|reset|http_<n>|other` on the
`source_add result=temporary` line. `detail` stays for the CLI only. UI copy unchanged.

**Contract**: `{ status: "failed"; detail: string; error?: unknown }`, `{ status: "temporary"; detail: string; cause:
SourceCause }`; line `portal: source_add result=<r> kind=<k>[ cause=<w>][ | Name CODE]`.

#### 4. One sources loader that logs; `readSourceStates` never throws

**File**: new helper in `src/core/status/` (e.g. `sources-list.ts`), used by `dashboard.ts`, `items.ts`, `sources.ts`
(+ tests)

**Intent**: „load the effective sources list or log `sources=<word>` and answer the word” in one place; the handle
failure in `readSourceStates` logs `engine_db=<state>`; the pass is wrapped so an unclassifiable error answers
`unavailable` with one logged line instead of throwing.

**Contract**: dashboard and items keep their current outputs and line words (existing tests stay green).

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: `createTransport` throwing → `failed`, row still `draft`; `finishSend(draft)` throwing after an
  `EENVELOPE` → result `failed` with `smtp=550`, one `share_db=error` line, row not `sending` beyond the settle rule;
  `close` throwing after delivery → `sent`; `saveShareDraft` on a broken store → `error`; each share action on a broken
  `share.db` → `unavailable` and one line; sources add/remove with a thrown store error → `result=failed … | Name CODE`;
  blog feed with `ENOTFOUND` → `cause=dns`, `ETIMEDOUT` → `cause=timeout`; `readSourceStates` with a pass throwing a plain
  `TypeError` → `unavailable`, no throw, one line; YAML failure → `sources=<word>` line
- Deliberate breaks, each red then restored: move `createTransport` back after `beginSend` → the „row still draft” case
  red (meta-check: the case reads the row from a real temporary `share.db`, so it proves the transition, not the
  result); remove the try around the pass → the `TypeError` case red; drop `error` from the failed result → the tail case red
- Gate counts: Vitest = baseline + delta; local gate green incl. full E2E and smoke 3100; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] No address, subject, body, URL or `detail` text in any line; `cause=` words a closed set
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> image` has `PASS: backup in the image: share.db snapshotted when present` and `ALL PASSED` (both seen in `--log 89acce5910234665f79c324abf714a3b5d8d6149 image`; proves the unchanged share track still snapshots)

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 4: Readiness facts, Friday check and `deploy/`

Driver: impl
Driver why: readiness lines, shell parser arms, fixtures and the runbook are glue over Phases 1–3 with an image-level proof, not a test-led feature.
Full e2e in phase gate: yes

### Overview

OB-114, OB-143 (and the reason the UI needs for G3). Lesson from S-06 (step prompt): this phase builds the image and
runs `scripts/image-smoke.sh` in its own gate.

### Changes Required:

#### 1. Disabled reason and binary presence

**File**: `src/core/chat/guards.ts` `chatMode`/`chatAvailability`, `src/app/items/[id]/chat-props.ts`,
`src/app/items/[id]/share-props.ts` (also calls `chatAvailability`), `src/app/items/[id]/chat/actions.ts` (compares
`chatMode(process.env) === "disabled"`; read `.mode`) (+ tests)

**Intent**: `chatMode` returns the mode with its reason; the binary is resolved independently; the `disabled` refusal
carries the reason to the item page props.

**Contract**: `chatMode(env, deps) → { mode: "enabled" | "disabled" | "fake"; reason?: "api_key" | "no_token" |
"no_binary"; bin: "found" | "missing" }`; `Availability` `{ state: "disabled"; reason }`.

#### 2. Readiness lines

**File**: `src/core/portal/readiness.ts` (+ `readiness.test.ts`), `tests/e2e/portal-readiness.anon.spec.ts`,
`tests/e2e/item-chat.spec.ts` and `tests/e2e/team-summary-share.spec.ts` (both assert `/^chat=fake$/m` before any case;
relax to `/^chat=fake( |$)/m`, plan review F4)

**Intent**: `chat=enabled bin=<b>` | `chat=disabled reason=<r> bin=<b>` | `chat=fake bin=<b>`; new lines `chat_db=` and
`share_db=` (`absent` | `ok version=<v>/<t>` | `dbWord`) right after `runs_db=`, probed after an `existsSync` check
through the uncached `openReadOnly` of `src/core/db/read-only.ts` (with `chatMigrationsDir`/`shareMigrationsDir`), closed
in `finally` — not `probeReadOnly`, whose `readOnlyHandle` caches the handle for the process (plan review F5: the
chat/share stores already hold their own read-write handle; an optional store probed per call keeps no second one). None of them touches `ready` or the HTTP status.

**Contract**: line order `ready=`, `config=`, `db=`, `smtp=`, `engine_db=`, `runs_db=`, `chat_db=`, `share_db=`, `chat=`,
`sources_channels=`.

#### 3. Friday check and fixtures

**File**: `deploy/systemd/ai-digest-run.sh` (`portal_ready`, `portal_line`, `mode_check`), `deploy/readiness-fixtures.ts`,
`deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/ad-ops.test.ts` (fixtures only)

**Intent**: parse `chat_db=`, `share_db=` and `chat=… reason= bin=`; the check line gains `chat_db=<w> share_db=<w>
chat_reason=<w> chat_bin=<w>` (missing → `unknown`); `check_fail chat-db|share-db` unless `ok|absent|unknown|DB_TOO_OLD`;
`check_fail chat-config` on `reason=api_key` or `bin=missing`; `no_token` never alarms. Fixtures: old body (no new
lines), `chat=disabled reason=no_token bin=found`, `chat_db=SQLITE_CORRUPT`, `share_db=absent`, `chat=disabled
reason=api_key bin=found`, each with `ready=yes problems=none` for both parsers.

**Contract**: tokens fit `record-run`'s `^(?!sk-)[a-z0-9-]{1,40}$`; `ad-ops-root` and `prod-verify.sh` unchanged.

#### 4. Image smoke and runbook

**File**: `scripts/image-smoke.sh`, `deploy/README.md` §§ 15–16

**Intent**: the anchored readiness regex learns the new body (`… runs_db=ok version=1/1 chat_db=absent share_db=absent
chat=disabled reason=no_token bin=found sources_channels=disabled$`), so a missing binary fails the image job before
deploy; the runbook names the new readiness lines, the check words and the reinstall-before-token order.

**Contract**: one changed regex, no new PASS name.

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: `chatMode` reasons in order with `bin` reported independently; readiness bodies for absent,
  ok and corrupt `chat.db`/`share.db` (real temporary files) with `ready` unchanged; shared fixtures through both parsers
  (`ready=yes problems=none`); Friday reasons `chat-db`, `share-db`, `chat-config` and no alarm for `absent`, `unknown`,
  `DB_TOO_OLD`, `no_token`, the old body
- `docker build --platform linux/amd64 -t ai-digest:local .` and `scripts/image-smoke.sh ai-digest:local` → `ALL PASSED`;
  `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck
  (AGENTS.md command) clean
- Deliberate breaks, each red then restored: let the wrapper alarm on `absent` → the `share_db=absent` fixture case red;
  print `bin=missing` unconditionally → `image-smoke.sh` red (meta-check: the smoke runs the real image with the bundled
  binary, so it proves the binary resolves in the image, not a mocked resolver); put `chat_db=` into `problems=` → the
  `problems=none` fixture case red
- Gate counts: Vitest = baseline + delta; local gate green incl. full E2E (readiness anon spec updated) and smoke 3100;
  ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] No new token in `ready=`/`problems=`; `prod-verify.sh` and `ad-ops-root` untouched; old body ↔ new parser and new body ↔ old parser both quiet
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> image` has `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` and `ALL PASSED` (both seen in `--log 89acce5910234665f79c324abf714a3b5d8d6149 image`)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> ops-check` has `PASS: systemd units installed and verified` and `ALL PASSED` (both seen in `--log 89acce5910234665f79c324abf714a3b5d8d6149 ops-check`)
- [human] After `scripts/prod-verify.sh <merge sha>` exits 0 and BEFORE the chat token: the maintainer re-runs `install-ops.sh` from this merge (runbook § 15); the next Friday check line shows `chat_db=absent share_db=absent chat_reason=no_token chat_bin=found` and no alarm
- [human] Only after that reinstall: the owner adds `CLAUDE_CODE_OAUTH_TOKEN` to `portal.env` by the owner's own procedure (runbook § 16; never argv, never chat), restarts the portal unit; `ssh ad-ops status` shows `portal_ready=yes`

**Implementation Note**: phase commit only on the full local gate plus the image and installer checks above.

---

## Phase 5: Client states, E2E fakes and seam sweep

Driver: impl
Driver why: rendered states and copy over results built in Phases 1–4; browser behaviour is proven by Phase 6 and the visual gate.
Full e2e in phase gate: yes

### Overview

OB-117, OB-116 (UI), OB-114 (UI), OB-135 (UI), OB-137, OB-138 (UI); DESIGN-GAPs G1–G7 with research's Polish wording,
each with a `DESIGN-GAP` comment and a `change.md` note; E2E fakes; the seam sweep.

### Changes Required:

#### 1. Chat stream and pane

**File**: `src/app/items/[id]/chat/use-chat-stream.ts`, `chat-pane.tsx`, `status-copy.ts`, `availability-copy.ts`
(+ `status-copy.test.ts`, a copy test for `availability-copy.ts`)

**Intent**: read `reason`/`until` from `paused`/`error` frames; 401 → `/login?next=<current path>`; G1 reuses the
`stateBlock` sentences with `until` formatted as there, `busy` „Trwa inna odpowiedź modelu. Spróbuj za chwilę.”,
`invalid` „Nie udało się dokończyć odpowiedzi.”; G2 „Rozmowa niedostępna: subskrypcja odrzuciła token portalu.”; G3
`api_key` „Rozmowa niedostępna: portal ma ustawiony klucz API zamiast subskrypcji.”, `no_binary` „Rozmowa niedostępna:
w obrazie portalu brakuje programu Claude.”, `no_token` keeps the existing sentence.

**Contract**: copy lives in the `.ts` copy modules (tested); the hook exposes `{ end, reason, until }`.

#### 2. Share composer

**File**: `src/app/items/[id]/share/use-share-stream.ts`, `share-composer.tsx`, new `share/status-copy.ts` (+ test)

**Intent**: 401 → login redirect; G5 partial block „Przekazano do wysyłki do {a} z {n} adresów. Serwer odrzucił:
{lista}.” and after a refresh „Serwer odrzucił część adresów.” (row `reason='partial'`); G6 send action failure →
`router.refresh()` and the existing uncertain block, or the existing failed sentence when the row is still `draft`; G7
autosave `error` or rejection → „Nie zapisano szkicu. Zmiany są tylko w tej karcie.”; `previewAction` gets a `.catch`.

**Contract**: share page props expose the `partial` reason of a sent row (`share-props.ts`).

#### 3. Shared login redirect

**File**: `src/lib/login-redirect.ts` (+ test)

**Intent**: one client-safe helper building `/login?next=<encoded path>` used by both hooks.

#### 4. E2E fakes

**File**: `src/core/chat/e2e-query.ts`, `tests/e2e/support/smtp-sink.ts`, `tests/e2e/support/seed-constants.ts`

**Intent**: `[e2e:warning]` yields an `allowed_warning` event then an answer; `[e2e:auth]` yields an auth failure; the
sink refuses RCPT for one marker address (550) named in `seed-constants.ts`. Still accepted only under `fakeAccepted`.

#### 5. Seam sweep

**File**: `AGENTS.md`, `deploy/README.md`, `change.md`, `follow-ups/review-fixes.md`, touched sources

**Intent**: duplicated helpers (sources mapping, dedup keys, cause sets), stale comments (`readSourceStates` „Never
throws”, `ad-ops-root` notes not edited), AGENTS.md journal words (`share_send=partial`, `cause=`, `limit_type=`,
`reason=bad_request`) and readiness lines; `change.md` finding table marked closed per id; follow-ups with
`Trigger:` lines (auth escalation, cgroup OOM, rejected list persistence, deferred MEDIUM/LOW), plus one entry noting
that archived item-chat follow-up „Revisit the usage API for the chat budget” no longer describes the code (the stop is
now `rejected` only; archive files are not edited).

### Success Criteria:

#### Automated Verification:

- New Vitest cases green: copy maps for every G1–G7 state incl. `until` formatting; login redirect encoding; e2e-query
  markers (warning → complete, auth → auth) and refusal outside `fakeAccepted`; `scripts/ui-literals.test.ts` green
- Deliberate breaks, each red then restored: a literal colour in `share-composer.tsx` → `ui-literals` red; map `auth` to the
  generic error copy → the G2 copy case red (meta-check: the case asserts the hook's reason-to-copy mapping used by the
  pane, not the string constant alone)
- Gate counts: Vitest = baseline + delta; local gate green incl. full E2E and smoke 3100; ports 3100, 3102, 3103 free after

#### Manual Verification:

- [reviewer] DESIGN-GAP comments for G2, G3, G5, G7 match `change.md`; no `src/core` import in `"use client"` files; no address in a log
- [reviewer] Seam sweep: AGENTS.md and runbook §§ 15–16 match the code; follow-ups carry `Trigger:` lines; no unique `dedupKey` left; „Never throws” true
- [visual] States, light and dark, 1280 and 400 px: chat answer after a warning (no pause), paused with „(do HH:MM)” (G1), busy (G1), token rejected (G2), disabled `no_token` / `api_key` / `no_binary` (G3, on the chat pane and the share page, which reuses `stateBlock`), share partial with the list (G5), partial after refresh (G5), uncertain after a failed send action (G6), draft not saved (G7); states not reachable through the product (G3 `api_key`/`no_binary`, G6, G7, busy) are recorded as copy-proven by Vitest in `reviews/visual-review.md`, never faked
- [human] Owner accepts the new wording of G2, G3, G5 and G7
- [human] After the token rows of Phase 4: first live chat turn in production; `ssh ad-ops runs` shows `chat_turn=complete … cause=none`; the partial-send path is NOT checked live (no real recipient rejection) — Vitest and Phase 6 prove it

**Implementation Note**: phase commit only on the full local gate.

---

## Phase 6: E2E — warning continues, limit until, token rejected, session expired, partial send

Driver: e2e
Driver why: streamed frames, the 401 redirect and the SMTP RCPT reject cross the browser, the route and the sink; built in Phases 1–5, E2E=on (audit ids; test-plan § 2 has no portal risk ids, nearest #6 for the send outcome).
Full e2e in phase gate: yes

### Overview

One reviewed case per risk in the existing specs, modelled on `tests/e2e/seed.spec.ts` and
`.claude/skills/10x-e2e/references/e2e-quality-rules.md`.

### Changes Required:

#### 1. Chat risks

**File**: `tests/e2e/item-chat.spec.ts`

**Intent**: OB-111 `[e2e:warning]` → complete answer, composer enabled, next question answered; G1 `[e2e:limit]` → paused
sentence with the end time; G2 `[e2e:auth]` → token-rejected sentence; G4 cookies cleared then send → `/login?next=/items/<id>`.
The file is `serial` and the limit pause is chat-wide: the warning, auth and session cases run before the existing limit
case, which stays last (plan review F6); the G1 assertion extends that limit case rather than adding a second one.

#### 2. Share risk

**File**: `tests/e2e/team-summary-share.spec.ts`

**Intent**: OB-135 send to the owner address plus the sink's marker address → partial block „do 1 z 2”; the mailbox has
the mail for the accepted RCPT only; after reload „Serwer odrzucił część adresów.”

### Success Criteria:

#### Automated Verification:

- New specs green within the full suite (`pnpm exec playwright test`): 47 baseline + delta
- Deliberate breaks, each red then restored (quoted in handoff §3): re-add the warning pause → the OB-111 case red; drop the
  401 branch → the G4 case red; ignore `info.rejected` → the partial case red
- Ports 3102, 3103 free after

#### Manual Verification:

- [reviewer] Specs assert inside page regions; no spec reaches Claude, a real SMTP host or the network

**Implementation Note**: phase commit only on the full local gate.

---

## Testing Strategy

### Unit Tests:

- Adapter with a fake `query`: warning vs rejected, cause per path, child-exit fakes.
- Turn/share with real temporary `chat.db`/`share.db`: lines, store-error catches, pause ordering.
- Share operation against the in-process `smtp-server`: partial, all-rejected, transport/finish/close throws.
- Sources operations/actions/status: tail, `cause=`, loader, never-throw.
- Readiness bodies and both shell parsers over `deploy/readiness-fixtures.ts`.

### Integration Tests:

- Image build + `image-smoke.sh` (Phase 4), installer container test, Playwright (Phases 2, 4, 5, 6).

### Manual Testing Steps:

1. Visual gate (Phase 5 `[visual]`).
2. After the merge: verified deploy → reinstall → token → first live turn (Phase 4/5 `[human]`).

## Performance Considerations

Readiness opens and closes two more read-only SQLite handles per call (readiness is cached in `readiness.ts`); nothing
else changes cost.

## Migration Notes

No migration (engine track stays `0008`; `chat-migrations/` and `share-migrations/` stay `0001`). If a phase finds one is
needed, it stops and reports `BLOCKED` instead of adding it. Rollback: an old image reads a partial row as plain `sent`;
old parsers drop the new readiness lines; new parsers read missing lines as `unknown` (no alarm).

## References

- Research: `context/changes/chat-share-obs-fixes/research.md`; change: `change.md`
- Audit: `context/audits/observability/2026-11-16_0609-item-chat-portal-sources-team-share.md` (branch
  `docs/observability-audit-2026-11-15-obsfix4-s04-s06-s05`)
- Precedents: `context/archive/2026-11-15-portal-audit-fixes/plan.md`, `context/archive/2026-11-16-team-summary-share/plan.md`
- Runbook `deploy/README.md` §§ 15–16

## Open Risks & Assumptions

- The SDK exit-error fields come from minified code; the fake-shaped test pins our reading and `query_failed` covers a
  change of shape.
- `resetsAt` unit is untyped; the existing `parseResetsAt` heuristic stays.
- The owner may want the rejected list after a refresh; that needs `share-migrations/0002` and the backup follow-up.

## Known risks

- **Phase sizes** (plan review F7): Phases 2, 3 and 5 each span several modules. Fallback already decided: Phase 3 may
  split sources out (§ Autonomous decisions); a phase agent near its context limit hands off with `NEEDS_CONTINUATION`
  at a sub-change boundary (each `#### n.` is independently green).
- **Readiness word for an absent store** is `absent` while `runs_db=` uses `missing` (plan review F9); kept because the
  Friday arm and fixtures name `absent` explicitly; the runbook names both.
- **Follow-ups whose Trigger fired but stay out** (plan review F8): chat answers as Markdown (team-summary-share
  „S-04 row 5.7 or a chat UI slice”, item-chat „S-05”) — owner decision 2026-11-16 keeps plain text; share visual
  observations (Trigger owner row 5.7) — the owner accepted the copy and layout on 2026-11-16 („poprawki zgłoszę w
  użyciu”). G3's reason sentences reuse `stateBlock`, which the share page also shows: Phase 5's visual row checks the
  share page's disabled state too.

## Autonomous decisions

- **OB-111: pause only on `rejected`; `allowed_warning` continues and is logged as words.** Rejected: a utilization
  threshold, keeping PRD v2's „bliski wyczerpania” literal. Why: owner decision 2026-11-16 (S-04 row 5.7) is newer and
  specific; the 30/day budget, the quiet windows and the run-active marker still protect the nightly summarise. This
  decides against the PRD's literal text → `[human]` row 1.6 (amend through `/10x-prd`). Would change: the owner asking
  for a threshold.
- **OB-135: `status='sent'` + `reason='partial'`, recipients = accepted, rejected list only in the action result.**
  Rejected: a `rejected` column. Why: no migration, no backup follow-up, old image reads it as sent. Would change: the
  owner wanting the list after a refresh.
- **New readiness facts informational; alarms only in the Friday check; `chat-config` on `api_key` or `bin=missing`
  unconditionally** (research Open Question 2). Rejected: `no_binary` as a `problems=` token (rollback of the deploy
  itself). Would change: the maintainer wanting post-deploy rollback on a missing binary.
- **No auth escalation in this slice** (Open Question 1): line `reason=auth cause=` + UI state G2; follow-up with
  Trigger. Would change: the owner wanting a mail on revocation.
- **No `Options.stderr` capture**: exit-error fields suffice and stderr text is never loggable. Would change: the first
  `query_failed` in production without a better word.
- **OB-141 `smtp=<code>` and refused-request lines ride along**: both are a number or fixed word in code Phases 2–3
  rewrite anyway. Would change: either growing beyond a few lines.
- **Phases reshaped from research's 6** (research phase 3 + 4 merged into Phase 3; readiness before client) so the
  client phase is the last impl phase with the seam sweep and the E2E phase follows it. Would change: Phase 3 proving
  too large for one agent (then sources splits out and E2E merges into Phase 5's gate).
- **Every phase `Full e2e in phase gate: yes`** (plan review F1/F2 corrected Phases 1 and 3 from `no`): Phase 1 edits
  `share-composer.tsx`, Phase 2 both API routes, Phase 3 the share and `/sources` Server Actions and page loaders,
  Phases 4–6 readiness, client and specs.
- **Unreachable visual states are copy-proven, not faked** (profile § 9: states through the product only; never
  `ANTHROPIC_API_KEY` in any environment). Would change: a test-only toggle for these states.
- **DESIGN-GAP wording** = research § E proposals verbatim; owner acceptance is `[human]` row 5.7.
- **Token procedure**: no token script exists in the repo; the `[human]` row points at runbook § 16 and the owner's own
  procedure.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run;
  answers from research, `change.md`, handoff and the step prompt. Roadmap untouched (no row with this Change ID).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Pre-token CRITICAL pair — warning never pauses, partial send is partial

#### Automated

- [x] 1.1 Warning-continues, rejected-limit, limit-type, turn/share limit lines, partial send, all-rejected cases green — 4217ecf
- [x] 1.2 Deliberate breaks: warning pause re-added, info.rejected ignored — each red then restored — 4217ecf
- [x] 1.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — 4217ecf

#### Manual

- [x] 1.4 [reviewer] No address, question, answer or SDK/SMTP message in new lines; limit_type a closed set — 3cc0f3b (impl review)
- [x] 1.5 [reviewer] (CI at ship) image log has portal starts the bundled Claude CLI under the server flags and ALL PASSED — CI ci-local@4e1aa15
- [x] 1.6 [human] Owner confirms PRD v2 Business Logic Changes amended via /10x-prd: allowed_warning never pauses chat — decyzja właściciela 2026-11-18: PRD poprawiony 2026-11-18 (context/foundation/prd-v3.md)

### Phase 2: Fixed cause words, store errors in turns, one-shot event lines

#### Automated

- [x] 2.1 Cause per adapter path, child-exit fakes, cause in lines, store-error lines, pause ordering, dedup false, request lines green — d08fb9c
- [x] 2.2 Deliberate breaks: reason text logged, finish before setPause, dedup false ignored — each red then restored — d08fb9c
- [x] 2.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — d08fb9c

#### Manual

- [x] 2.4 [reviewer] Cause words a closed set; no message, reason text, stderr or detail in lines; Options.stderr unused — 3cc0f3b (impl review)
- [x] 2.5 [reviewer] (CI at ship) image log has portal healthy under the server flags and ALL PASSED — CI ci-local@4e1aa15

### Phase 3: Share state after the send starts, share actions, sources journal

#### Automated

- [x] 3.1 Transport before beginSend, guarded finishSend, best-effort close, draft error, action unavailable, sources tail, cause, loader, never-throw cases green — 17e88de
- [x] 3.2 Deliberate breaks: createTransport after beginSend, pass try removed, error dropped from failed result — each red then restored — 17e88de
- [x] 3.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — 17e88de

#### Manual

- [x] 3.4 [reviewer] No address, subject, body, URL or detail text in lines; cause words a closed set — 3cc0f3b (impl review)
- [x] 3.5 [reviewer] (CI at ship) image log has backup in the image share.db snapshotted when present and ALL PASSED — CI ci-local@4e1aa15

### Phase 4: Readiness facts, Friday check and `deploy/`

#### Automated

- [x] 4.1 chatMode reasons and bin, readiness bodies with chat_db/share_db, shared fixtures through both parsers, Friday reasons cases green — 633c976
- [x] 4.2 Image build + image-smoke ALL PASSED; install-ops container test ALL PASSED; shellcheck clean — 633c976
- [x] 4.3 Deliberate breaks: alarm on absent, bin=missing always, chat_db in problems — each red then restored — 633c976
- [x] 4.4 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — 633c976

#### Manual

- [x] 4.5 [reviewer] No new token in ready/problems; prod-verify and ad-ops-root untouched; old/new body and parser pairs quiet — 3cc0f3b (impl review)
- [x] 4.6 [reviewer] (CI at ship) image log has portal readiness answers 503 ready=no with names only and ALL PASSED — CI ci-local@4e1aa15
- [x] 4.7 [reviewer] (CI at ship) ops-check log has systemd units installed and verified and ALL PASSED — CI ci-local@4e1aa15
- [x] 4.8 [human] After prod-verify exit 0 and before the token: reinstall deploy/ from this merge; Friday line quiet with new words — decyzja właściciela 2026-11-18: reinstalacja przed tokenem zrobiona
- [x] 4.9 [human] Only after the reinstall: owner adds CLAUDE_CODE_OAUTH_TOKEN to portal.env, restarts portal; portal_ready=yes — decyzja właściciela 2026-11-18: token dodany po reinstalacji, czat włączony

### Phase 5: Client states, E2E fakes and seam sweep

#### Automated

- [x] 5.1 Copy maps for G1–G7, login redirect, e2e-query markers and fakeAccepted refusal, ui-literals cases green — 8d6f694
- [x] 5.2 Deliberate breaks: literal colour in share-composer, auth mapped to generic copy — each red then restored — 8d6f694
- [x] 5.3 Gate counts baseline + delta; local gate green incl. full E2E and smoke 3100; ports free — 8d6f694

#### Manual

- [x] 5.4 [reviewer] DESIGN-GAP comments for G2, G3, G5, G7 match change.md; no src/core in client files; no address in logs — 3cc0f3b (impl review)
- [x] 5.5 [reviewer] Seam sweep: AGENTS.md and runbook match the code; follow-ups with Trigger lines; no unique dedupKey; Never throws true — 3cc0f3b (impl review)
- [x] 5.6 [visual] Warning answer, paused until, busy, token rejected, disabled no_token/api_key/no_binary, partial live and after refresh, uncertain after failed send, draft not saved — light and dark, 1280 and 400 px — 21d8c9d (visual gate; api_key/no_binary copy-proven, reviews/visual-review.md)
- [x] 5.7 [human] Owner accepts the new wording of G2, G3, G5 and G7 — decyzja właściciela 2026-11-18: akceptuję, zmiana w razie potrzeby jako follow-up lub /settings
- [x] 5.8 [human] After the token: first live chat turn; chat_turn=complete cause=none in ad-ops runs; partial send not checked live — zweryfikowane 2026-11-26: trzy tury chat_turn=complete reason=none cause=none w ssh ad-ops runs; partial send nie sprawdzany na żywo, zgodnie z wierszem (H-016)

### Phase 6: E2E — warning continues, limit until, token rejected, session expired, partial send

#### Automated

- [x] 6.1 New chat and share specs green in the full suite: baseline + delta — 504b329
- [x] 6.2 Deliberate breaks: warning pause re-added, 401 branch dropped, info.rejected ignored — each red then restored — 504b329
- [x] 6.3 Ports 3102 and 3103 free after — 504b329

#### Manual

- [x] 6.4 [reviewer] Specs assert inside page regions; no spec reaches Claude, a real SMTP host or the network — 3cc0f3b (impl review)

# audit-fixes-ob158 Implementation Plan

## Overview

Fix three findings of the 2026-11-16 observability audit (PR #84), scope fixed by the owner on 2026-11-17:

- **OB-158 (high)** — a blog feed added through `add-source` / the portal's „Dodaj” that fails on DNS, refused, reset or
  TLS logs `source_add result=temporary kind=blog cause=other`, because `transportTags` never reads the top-level
  `code`/`syscall` of the raw `node:http` error `createGuardedFetch` rejects with.
- **OB-147 (medium)** — every end of a chat turn or a share generation that *we* decide (the `TURN_MAX_MS` timer, the
  run-active marker, the caller disconnect, the owner's Stop) logs `cause=none`.
- **OB-149 (medium)** — `ssh ad-ops status` and `scripts/prod-verify.sh` ignore the readiness route's `chat=`,
  `chat_db=`, `share_db=` lines, and runbook § 16 tells the owner to check `portal_ready=yes` after adding the token,
  which does not depend on chat.

## Current State Analysis

All three re-checked against the branch in the research step (`research.md`, offline probe for OB-158); confirmed again
in this step by reading the named symbols.

- `src/core/blogs/http.ts` `transportTags` = `[levels[0].name, ...levels.slice(1).flatMap(code, syscall)]`: level 0's
  `code`/`syscall` are never read. `createGuardedFetch` (`src/core/blogs/guarded-fetch.ts` `hop`) rejects with the raw
  request error (`code` and `syscall` on level 0). `checkFeed` (`feed-check.ts`) wraps it as
  `feed request failed (<tags>)` with no `{ cause }`; `sourceCause` (`src/core/sources/operations.ts`) reads the tags
  from that message and finds no code → `other`. The existing tests model only the undici shape
  (`TypeError("fetch failed")` with the code on `cause`), so they stay green.
- `transportTags` is also used by `getBounded` (blog collector `collect-blogs.ts`, article page `page.ts`) on global
  `fetch` (undici): level 0 is a `TypeError` with no string `code`, so reading level 0 leaves the `fetch` lines
  byte-identical. No test pins the text `request failed (` today.
- `src/core/chat/turn.ts` and `src/core/chat/share.ts` `execute`: the four ends call `end(turn, …)` → `endTurn` aborts →
  the adapter returns `stopped()` with `cause: "none"` (`agent.ts` `stopped`) → `words.cause = outcome.cause ?? "none"`
  runs before the `turn.end` branch, which sets status/reason from `turn.end` but keeps `words.cause`. The hung-generator
  fallback (`withDeadline`) already yields `cause: "deadline"`. No test asserts the log line of the four ends.
- `deploy/ops/ad-ops-root` `portal_state` prints six keys; `portal_ready` parses `ready=`, `config=invalid problems=`,
  `db=` only. The wrapper (`deploy/systemd/ai-digest-run.sh` `portal_ready`) already parses `chat_db=`, `share_db=`,
  `chat=` (reason/bin) for the Friday check. Both parser tests loop over `deploy/readiness-fixtures.ts`.
- `scripts/prod-verify.sh` reads `portal_ready`/`portal_problems` only; exits 0/1/2/3/4/5.

## Desired End State

- `pnpm run add-source https://unresolvable.example/feed` (DNS failure) prints
  `Error: feed request failed (Error ENOTFOUND getaddrinfo)` and the portal logs `source_add result=temporary kind=blog
  cause=dns`; refused/reset/TLS certificate failures give `refused`/`reset`/`tls` (`EPROTO` stays `other`, `## Known risks`). The `fetch` collector's `<url>: failed: request failed
  (<tags>)` and the page line `page request failed (<tags>)` are byte-identical to today.
- A chat turn or share generation ended by the timer, the run-active marker, a disconnect or Stop logs
  `cause=timeout|run_active|disconnected|stopped`; the hung-generator fallback keeps `cause=deadline`; `reason=` and every
  stored `status`/`reason` value are unchanged.
- `ssh ad-ops status` prints, after `portal_problems=`, five more keys: `portal_chat=`, `portal_chat_reason=`,
  `portal_chat_bin=`, `portal_chat_db=`, `portal_share_db=` (fixed words, `unknown` without an answer).
- `scripts/prod-verify.sh <sha>` classifies them by the exit table of Phase 4; a missing key (server not reinstalled) is a
  notice with the exit unchanged.
- Runbook § 16 post-token check names `portal_chat=enabled` and `portal_chat_bin=found`.

### Key Discoveries:

- `src/core/fatal.ts` `describeError` already reads level 0's `code` (`if (top.code) tags.unshift(top.code)`): the same
  rule for `transportTags` is the precedent, not a new convention.
- `causeChain`'s `level` keeps only string `code`/`syscall`: a `DOMException`'s numeric `code` (AbortError,
  TimeoutError) is dropped, so timeouts on global `fetch` (undici, `getBounded`) keep their tags. On the guarded
  `node:http` path a timeout is different (plan review, probed on Node 22): `http.request` with an aborted `signal`
  rejects with Node's `AbortError` whose `code` is the **string** `"ABORT_ERR"` (cause: the `TimeoutError` DOMException),
  so after the fix the `add-source` timeout detail reads `feed request failed (AbortError ABORT_ERR)` instead of
  `feed request failed (AbortError)`; `sourceCause` still answers `timeout` (name match). Accepted change of a CLI
  detail, pinned by a Phase 1 row.
- Probed shapes on the guarded path (plan review, local sockets): refused → `Error ECONNREFUSED connect`, reset →
  `Error ECONNRESET read`, `https://` to a plain-HTTP server → `Error EPROTO write` (EPROTO is **not** in the `sourceCause`
  `tls` regex, so that setup yields `other`, not `tls`; see Phase 1 tests and `## Known risks`).
- `turn.end.reason === "error"` is set only by the `TURN_MAX_MS` timer and the `withDeadline` callback (both files), so
  `error → timeout` is exact once `deadline` is kept.
- `prod-verify.sh` reads keys with `sed -n 's/^key=//p'` and `install-ops.test.sh` checks `^key=[a-z0-9-]+$`: both want
  one value per key (hence five keys, not the audit's composite line).
- The existing `prod-verify.test.ts` „portal_ready=yes: exit 0, no notice” and the `ad-ops.test.ts` `portalLines(…)`
  `toEqual([six lines])` assertions will change: their status bodies gain the five keys.

## What We're NOT Doing

- OB-148 (`thrownCause` contract test with the real SDK `query` and a fake binary) — different file and technique.
- OB-129/OB-130 (ENOTFOUND classified `temporary` vs `refused host_not_found`; copy) — user-facing classification.
- No change to `reason=` words, to `ChatReason`, to any stored `chat.db`/`share.db` column value, to an SSE frame or to UI
  copy.
- No edit of `cmd_status` in `ad-ops-root` (only `portal_state`/`portal_ready`), so the db-offsite-backup #4 backup keys
  stay deferred; no edit of `deploy/systemd/ai-digest-run.sh` (it already parses the lines) or `cmd_runs` (OB-119).
- No shared `execute` helper for `turn.ts`/`share.ts` (impl-review follow-up of chat-share-obs-fixes stays deferred).
- No readiness body change (`src/core/portal/readiness.ts` untouched), no migration (engine track stays `0008`).
- No E2E: no rendered UI or route changes.

## Implementation Approach

Four coarse phases, each green on its own and sized for one fresh agent: two engine fixes (pure function, then the two
`execute` branches) and the two halves of OB-149 (the server's status parser bound by the shared fixtures, then the local
verify rule plus the runbook). Deploy order after merge: deploy → `prod-verify.sh` (old `ad-ops-root`: notice) →
`[human]` reinstall of `deploy/` → `ssh ad-ops status` shows the keys.

## Critical Implementation Details

- **Tag order is a byte contract.** `transportTags` returns `[name0, code0?, syscall0?, ...deeper code/syscall]`. Level 0
  goes first so the raw Node error reads `Error ENOTFOUND getaddrinfo`; the undici shape (no level-0 code) must still
  read `TypeError ENOTFOUND getaddrinfo` (codes from level 1). Never add a message, URL or host.
- **`words.cause` is set inside the `turn.end` branch, after the existing line.** The `deadline` cause wins over the end
  word (the fallback ran because the generator hung, which is the more specific fact); every other outcome cause on an
  end we decided (`none`, a thrown `name_AbortError`) is replaced by the end word.
- **Precedence in `prod-verify.sh`:** image fault (exit 1) over external (exit 3) over notice/0, across the readiness
  tokens and the chat keys together — the chat rule must not exit before the readiness token loop has been weighed.

## Phase 1: OB-158 — transport cause on the guarded-fetch path

Driver: tdd (`transportTags` ignores level 0 today; a test through the real `createGuardedFetch` fails first with `cause=other`)
Full e2e in phase gate: no

### Overview

`transportTags` reads level 0's `code`/`syscall`; tests drive real Node errors through `createGuardedFetch` →
`checkFeed` → `addSource` and pin the collector's byte-identical lines.

### Changes Required:

#### 1. `transportTags`

**File**: `src/core/blogs/http.ts`

**Intent**: Keep the top-level error's `code`/`syscall` so a raw `node:http` error names its cause, as `describeError`
already does.

**Contract**: `transportTags(err): string` → space-joined `[levels[0].name, levels[0].code?, levels[0].syscall?,
...levels.slice(1).flatMap(code?, syscall?)]`; only the fixed words `causeChain` keeps; signature and callers unchanged.

#### 2. Tests

**File**: `src/core/blogs/http.test.ts` (or the existing test file of `http.ts`), `src/core/sources/operations.test.ts`,
`src/core/blogs/guarded-fetch.test.ts` (as fits the existing layout)

**Intent**: Prove the cause through the production transport, and pin what must not move.

**Contract**:
- Through the real `addSource` with `feedFetch: createGuardedFetch({ isBlocked: () => false, lookup })`: a stub `lookup`
  calling back `Object.assign(new Error("getaddrinfo ENOTFOUND h"), { code: "ENOTFOUND", syscall: "getaddrinfo" })` →
  result `temporary` with cause `dns`; same for `EAI_AGAIN`; a closed local port (`localLookup` to 127.0.0.1) →
  `refused`; a local `net` server destroying the socket → `reset`; TLS → `tls` through `addSource` with a `feedFetch`
  that rejects with the raw Node level-0 shape `Object.assign(new Error("certificate has expired"), { code:
  "CERT_HAS_EXPIRED" })` (no cert fixture in the repo; **not** `https://` to a plain-HTTP server, which yields `EPROTO
  write` → `other`, observed in plan review). Red before the fix (level-0 code dropped → `other`).
- Timeout on the guarded path: `transportTags` of Node's abort shape (`name: "AbortError"`, string `code: "ABORT_ERR"`,
  `cause`: a `TimeoutError` `DOMException`) = exactly `AbortError ABORT_ERR`, and `sourceCause` of
  `feed request failed (AbortError ABORT_ERR)` = `timeout` (modelled from the observed Node 22 shape; a real socket
  row only if `checkFeed`'s timeout can be shortened without a production change).
- `checkFeed` error message for the ENOTFOUND stub = `feed request failed (Error ENOTFOUND getaddrinfo)` (the CLI detail).
- Byte identity of `getBounded`: the undici shape `TypeError("fetch failed", { cause: { code: "ENOTFOUND", syscall:
  "getaddrinfo" } })` → message exactly `request failed (TypeError ENOTFOUND getaddrinfo)`; a level-0-only
  `TypeError("fetch failed")` → exactly `request failed (TypeError)`; an `AbortError`/`TimeoutError` `DOMException` →
  exactly today's text (numeric code dropped).
- `transportTags` unit rows: raw Node shape, undici shape, a level-0 error whose `message` contains a URL → the URL never
  appears.

### Success Criteria:

#### Automated Verification:

- New `addSource` rows (ENOTFOUND, EAI_AGAIN → `dns`; refused → `refused`; reset → `reset`; TLS → `tls`) written first and seen red (`other`) before the fix, green after
- Byte-identity rows green: `request failed (TypeError ENOTFOUND getaddrinfo)`, `request failed (TypeError)`, the timeout text, and the `checkFeed` message `feed request failed (Error ENOTFOUND getaddrinfo)`; the guarded-path timeout row reads `AbortError ABORT_ERR` and still classifies `timeout`
- Deliberate breaks, each red then restored: (a) restore `levels.slice(1)` only → the `dns`/`refused`/`reset`/`tls` rows red; (b) read only level 0 (drop the deeper levels) → the undici byte-identity row red; (c) put level 0's code before its name → the `checkFeed` message row red. Meta-check: (a) runs a real Node error through the real `createGuardedFetch`, so it proves the transport path, not a hand-built object; (b) uses a modelled undici shape (research observed level 0 has no code), so it proves the tag-order contract, not undici itself
- Gate: lint, typecheck, Vitest = baseline + delta (handoff §3), build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] `transportTags` emits only `name`/`code`/`syscall` words; no message, URL or host can reach `cause=` or the CLI line; `sourceCause` regexes unchanged

**Implementation Note**: phase commit only on the local gate (contract § Verification).

---

## Phase 2: OB-147 — the cause of an end we decide

Driver: tdd (no test asserts the log line of the four ends; a log-line test fails first with `cause=none`)
Full e2e in phase gate: no

### Overview

In both `execute` functions, an end decided by our abort names its cause in `words.cause`; stored values and `reason=`
stay.

### Changes Required:

#### 1. Chat turn and share generation

**File**: `src/core/chat/turn.ts`, `src/core/chat/share.ts`

**Intent**: The log line of a turn/generation we ended says why, so `ssh ad-ops runs` tells a timeout from a Stop.

**Contract**: inside the existing `if (turn.end && (outcome.kind === "stopped" || outcome.kind === "error"))` branch:
`words.cause = outcome.cause === "deadline" ? "deadline" : END_CAUSE[turn.end.reason]` with the fixed map
`error → timeout`, `run_active → run_active`, `disconnected → disconnected`, `stopped → stopped` (one constant per file or
one exported from a module both already import — implementer's choice; no new shared `execute` helper). `turn.end`,
`finish(status, reason)`, `finishGeneration(…)`, emitted SSE frames and `reason=` unchanged.

#### 2. Tests

**File**: `src/core/chat/turn.test.ts`, `src/core/chat/share.test.ts`

**Intent**: Pin the logged cause of every end we decide, and pin what must not move.

**Contract**: for each file: `TURN_MAX_MS` timer → `… reason=error cause=timeout`; run-active marker mid-generation →
`reason=run_active cause=run_active`; caller signal aborted → `reason=disconnected cause=disconnected`; `stopTurn` →
`reason=stopped cause=stopped`; hung generator past `TURN_MAX_MS + DEADLINE_GRACE_MS` → `cause=deadline`; a complete turn
keeps `cause=none` (existing rows untouched). Each row also asserts the stored row (`chat.db` message `status`/`reason`;
`share.db` generation `status`/`reason`) and the `reason=` word equal today's values (research table (b), column
„Stored (unchanged)”). Share adds the missing timer-only, disconnect and mid-generation run-active cases.

#### 3. Docs

**File**: `AGENTS.md` (Team summary paragraph, the `chat_turn=` journal words)

**Intent**: Name the four end causes next to `cause=deadline`.

**Contract**: one clause: an end we decide logs `cause=timeout|run_active|disconnected|stopped` (`deadline` for the hung
generator).

### Success Criteria:

#### Automated Verification:

- Log-line rows for timer, run-active, disconnect and Stop in both `turn.test.ts` and `share.test.ts` written first and seen red (`cause=none`), green after; the deadline rows keep `cause=deadline`
- Byte-identity rows green: `reason=` words and stored `status`/`reason` of `chat.db` and `share.db` for all five ends equal today's values; complete-turn rows keep `cause=none`
- Deliberate breaks, each red then restored: (a) remove the new `words.cause` assignment in one file → that file's four end rows red; (b) apply the map even when the outcome cause is `deadline` → the deadline row red; (c) store the end cause as the `reason` (`finish(status, words.cause)`) → the stored-value rows red. Meta-check: the rows drive the real `execute` with the existing fake agent that answers the abort signal with the adapter's `stopped` shape (no or `none` cause), so (a) proves the branch overrides the outcome's cause, not a stubbed log line
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] Only `words.cause` changes in both branches; no new `ChatReason`, no SSE frame, no `active-turn.ts` change; the four words fit `[a-z0-9_/]`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: OB-149 — chat keys in `ssh ad-ops status`

Driver: tdd (`ad-ops-root` has no chat parsing; new fixture expectations fail first in `ad-ops.test.ts`)
Full e2e in phase gate: no

### Overview

`portal_state` prints five single-word chat keys from the same readiness body, parsed by the wrapper's rules; one fixture
list binds both parsers.

### Changes Required:

#### 1. Shared fixtures

**File**: `deploy/readiness-fixtures.ts`

**Intent**: One expectation per body for the chat words, read by both parser tests.

**Contract**: `ReadinessFixture` gains `chat?: { mode: string; reason: string; bin: string; chatDb: string; shareDb:
string }`; absent means all five `unknown`. Every fixture whose lines carry `chat=`, `chat_db=` or `share_db=` states it
(e.g. „chat=disabled reason=no_token bin=found …” → `{disabled, no_token, found, ok, ok}`; old body `chat=enabled` →
`{enabled, none, unknown, unknown, unknown}`). Add a planted-value fixture for the chat lines (`chat=enabled
reason=$(id) bin=found`, `chat_db=ok;rm`) → those words become `none`/`other`, never the planted text.

#### 2. `ad-ops-root`

**File**: `deploy/ops/ad-ops-root` (`portal_state`, `portal_ready`; header comment of `portal_state`)

**Intent**: Print the chat state the readiness route already reports, in the wrapper's vocabulary.

**Contract**: after `portal_problems=`, in this order: `portal_chat=`, `portal_chat_reason=`, `portal_chat_bin=`,
`portal_chat_db=`, `portal_share_db=`. Rules: `chat_db=`/`share_db=` → first word if `^[A-Za-z_]{1,32}$` else `other`;
`chat=` → mode = first word after `chat=` if `^[A-Za-z_]{1,32}$` else `other`; ` reason=<word>` else `none`; ` bin=<word>`
else `unknown` (the wrapper's regexes). Defaults `unknown`; all five forced back to `unknown` when `ready` ends `unknown`
(mirrors the wrapper) and when no container tag. `cmd_status` not edited.

#### 3. Parser tests and the installer test

**File**: `deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `deploy/ops/install-ops.test.sh`

**Intent**: Both parsers checked against the same `chat` expectation; the six-line `toEqual` assertions grow to eleven.

**Contract**: the ad-ops fixture loop asserts the five keys; the wrapper fixture loop asserts its four words on the
`run: mode=check … chat_db= share_db= chat_reason= chat_bin=` line when `ready` is not `unknown` (mode is ad-ops only);
`install-ops.test.sh` status key loop gains the five keys (values `unknown` there: no container).

#### 4. Docs

**File**: `AGENTS.md` (Commands, the `ssh ad-ops status` sentence)

**Intent**: List the five new keys and their values.

**Contract**: `portal_chat=<enabled|disabled|fake|other|unknown>`, `portal_chat_reason=<word|none|unknown>`,
`portal_chat_bin=<found|missing|unknown|other>`, `portal_chat_db=`/`portal_share_db=<absent|ok|word|other|unknown>`.

### Success Criteria:

#### Automated Verification:

- Fixture-driven ad-ops rows for the five keys written first and seen red (keys absent), green after; the wrapper loop asserts the same `chat` expectations green without a wrapper edit
- Planted chat values never survive in either parser (`none`/`other`)
- Deliberate breaks, each red then restored: (a) drop the `chat=` case from `ad-ops-root` `portal_ready` → the chat fixture rows of `ad-ops.test.ts` red while `ai-digest-run.test.ts` stays green; (b) relax the word regex to `.+` → the planted-value row red; (c) skip the force-to-`unknown` when `ready=unknown` → the „no output” / „http=502 HTML” rows red. Meta-check: (a) red in one parser only proves the fixtures bind each parser separately, not a shared helper
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root deploy/ops/ad-backup | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` clean (sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] `cmd_status`, `cmd_runs` and `deploy/systemd/ai-digest-run.sh` untouched (diff); only fixed `[A-Za-z_]` words or `none|unknown|other` reach the five keys
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> ops-check` ends with `ALL PASSED` from `install-ops.test.sh` (the extended status key loop) and the `::: shellcheck` section reports no finding

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: OB-149 — `prod-verify.sh` chat rule and the runbook

Driver: tdd (`prod-verify.sh` reads no chat key; table rows in `prod-verify.test.ts` fail first)
Full e2e in phase gate: no

### Overview

`prod-verify.sh` classifies the five keys by who can fix them, tolerating an old `ad-ops-root` and an old image; runbook
and AGENTS.md describe the new exits; the deferred follow-ups get their new triggers.

### Changes Required:

#### 1. Verify rule

**File**: `scripts/prod-verify.sh` (body and header comment)

**Intent**: A release whose image broke chat rolls back; a server-side chat fault says `EXTERNAL`; nothing the deploy
cannot know about fails it.

**Contract**: the chat rule runs only when `portal=enabled`, active, on the tag, healthy and `portal_ready` is `yes` or
`no` (the route answered); with `portal_ready` missing, `unknown` or `unsupported` the existing paths decide alone. Each
key is classified independently; results merge with the readiness token loop: any image fault → exit 1; else any
external → `EXTERNAL: …` line on stdout listing the external tokens and keys, exit 3; else notices on stderr, exit 0.

Per-key word lists (the table below in key form; anything not listed is a notice):
`portal_chat`: `enabled`, `disabled` quiet; `fake` external. `portal_chat_reason`: `none`, `no_token` quiet; `api_key`
external; `no_binary` image; `error` notice. `portal_chat_bin`: `found` quiet; `missing` image. `portal_chat_db` /
`portal_share_db`: `ok`, `absent`, `DB_TOO_OLD` quiet; the external allowlist below external; `DB_TOO_NEW`, `unknown`
notice; every other word image. `unknown` in any key is a notice.

| State (per key) | Result | Why |
|---|---|---|
| any of the five keys missing | notice `prod-verify: portal_chat keys missing (ad-ops-root not reinstalled yet); chat not checked`, exit unchanged (no other key read) | deploy precedes the reinstall (runbook § 15) |
| a key `unknown` | notice, exit unchanged | an old image (no `reason/bin`, no store lines) must still verify |
| `portal_chat=enabled`, reason `none`, bin `found` | 0 | normal |
| `portal_chat=disabled`, `portal_chat_reason=no_token` | 0, no notice | the owner's choice (token optional, runbook § 16) |
| `portal_chat_bin=missing` or `portal_chat_reason=no_binary` | **1** | the binary ships in the image; a rollback fixes it |
| `portal_chat_reason=api_key` | **3** `EXTERNAL` | `ANTHROPIC_API_KEY` in `portal.env`; a rollback cannot fix it |
| `portal_chat=fake` | **3** `EXTERNAL` | the fake needs environment the image never sets |
| `portal_chat_reason=error` | notice, exit unchanged | `chatMode` threw; neither side known at fault; the Friday check is silent too |
| any other / `other` word in `portal_chat`, `portal_chat_reason`, `portal_chat_bin` | notice, exit unchanged | unknown provenance |
| `portal_chat_db`/`portal_share_db` = `ok`, `absent`, `DB_TOO_OLD` | 0 | the wrapper's quiet set |
| … = `not_configured`, `busy`, `SQLITE_{CANTOPEN*,READONLY*,IOERR*,CORRUPT*}`, `SQLITE_{FULL,NOTADB,PERM}`, `E{ACCES,PERM,ROFS,NOSPC,DQUOT,IO,NOENT,NOTDIR}` | **3** `EXTERNAL` | same external allowlist as `db=`: disk, permissions, a corrupt file |
| … = `DB_TOO_NEW` | notice, exit unchanged | arises after a rollback below the store's track; a second rollback cannot fix it, so exit 1 would ask for a useless rollback |
| … = any other word (`SQLITE_ERROR`, `MIGRATION_FAILED`, `ERR_*`, `other`) | **1** | the image's migration or native module |
| readiness image token + chat external (or the reverse) | **1** | image over external |
| readiness external only + chat quiet | 3 (as today) | unchanged |

#### 2. Tests

**File**: `scripts/prod-verify.test.ts`

**Intent**: Every row of the table above is a test row; existing status bodies gain the five quiet keys.

**Contract**: one `it.each` over (keys, expected exit, expected notice/`EXTERNAL` presence) for every row; the quiet
production state (`disabled no_token found ok ok` and `disabled no_token found absent absent`) exits 0 with no notice; the
existing „portal_ready=yes: exit 0, no notice” body gains the five keys; a body without the keys (old `ad-ops-root`)
exits 0 with exactly the missing-keys notice; `portal_ready=unknown|unsupported` rows ask no chat key (unchanged exits).
If the readiness `it.each` list is edited, its stale `db=version_mismatch` word rides along (follow-up of
`2026-11-13-portal-readiness-classify`).

#### 3. Runbook, AGENTS.md, follow-ups

**File**: `deploy/README.md` (§ 16 chat paragraph; § 13/§ 16 verify paragraph), `AGENTS.md` (the `scripts/prod-verify.sh`
sentence in Commands), `context/changes/audit-fixes-ob158/follow-ups/review-fixes.md` (new)

**Intent**: The owner's post-token check reads the chat keys; the verify exits are documented where they are looked up;
the two re-deferred items keep a live trigger.

**Contract**: § 16 chat paragraph ends „…sprawdź w `ssh ad-ops status` `portal_chat=enabled` i `portal_chat_bin=found`
(oraz `portal_ready=yes`)”; the verify paragraph lists the chat exits (1: brak binarki lub słowo magazynu obrazu; 3:
`api_key`, `fake`, zewnętrzne słowo magazynu; notice: brak kluczy, `unknown`, `error`, `DB_TOO_NEW`). AGENTS.md gets the
same summary in one sentence. Follow-ups: db-offsite-backup #4 (`Trigger: the periodic audit batch, or the next
cmd_status edit after audit-fixes-ob158`) and „`turn.ts`/`share.ts` duplicate the execute/log shape” (`Trigger: the next
feature slice that edits either execute`).

### Success Criteria:

#### Automated Verification:

- Exit-table rows in `prod-verify.test.ts` written first and seen red (chat keys ignored → exit 0 everywhere), green after; every row of the table pinned with its exit and notice/`EXTERNAL`
- Missing-keys row green: a body without the five keys exits as before with exactly the „portal_chat keys missing” notice; the quiet production body exits 0 with no notice
- Deliberate breaks, each red then restored: (a) treat a missing key as exit 1 → the missing-keys row red; (b) classify `DB_TOO_NEW` with the image → its notice row red; (c) exit 3 on the first external chat key before weighing the readiness tokens → the image-over-external row red; (d) exit 1 on `no_token` → the quiet production row red. Meta-check: the tests run the real script against a stubbed `ssh` (existing harness), so each break proves the shell rule, not a mock of it
- `git ls-files -z 'deploy/*.sh' 'scripts/*.sh' deploy/ops/ad-ops deploy/ops/ad-ops-root deploy/ops/ad-deploy deploy/ops/ad-deploy-root deploy/ops/ad-backup | xargs -0 docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0` clean (sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green; E2E skipped (`Full e2e in phase gate: no`); port 3100 free after

#### Manual Verification:

- [reviewer] Seam sweep: `prod-verify.sh` header comment, `deploy/README.md` § 13/§ 16, `AGENTS.md` Commands (`ssh ad-ops status`, `prod-verify.sh`) and the `ad-ops-root` `portal_state` comment match the code and the exit table
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha> gate` shows the Vitest run green including `scripts/prod-verify.test.ts` and `deploy/ops/ad-ops.test.ts`, and `--log <ship sha> ops-check` the `::: shellcheck` section with no finding
- [human] After the verified deploy, reinstall `deploy/` (runbook § 15 „Reinstalacja po zmianie w `deploy/`”): from a fresh `main` checkout `rsync -rlpt --delete deploy/ root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`, then on the server `bash /root/ai-digest-deploy/ops/install-ops.sh`
- [human] After the reinstall: `ssh ad-ops status` prints `portal_chat=`, `portal_chat_reason=`, `portal_chat_bin=`, `portal_chat_db=`, `portal_share_db=` (expected today `enabled`, `none`, `found`, `ok`, `ok`: the token is set — the
production journal shows `chat_turn=complete` and `share_generate=draft` on 2026-11-16 — so `disabled`/`no_token` would
mean it was removed), and `scripts/prod-verify.sh <deployed sha>` exits 0 with no `portal_chat keys missing` notice

**Implementation Note**: phase commit only on the local gate. The `[human]` rows run after ship; order merge → deploy →
verify (notice expected) → reinstall → status + verify again.

---

## Testing Strategy

### Unit Tests:

- `transportTags` shapes; `getBounded` byte identity; `addSource` causes through the real guarded transport (local
  sockets and stub `lookup`, no external network).
- `execute` (chat, share) with the existing fake agent answering the abort signal: log line, stored row, `reason=` per end.
- Both shell parsers over `deploy/readiness-fixtures.ts`; `prod-verify.sh` through its stubbed-`ssh` harness.

### Integration Tests:

- `addSource` → `checkFeed` → `createGuardedFetch` → real `node:http` on 127.0.0.1 (refused, reset, TLS).

### Manual Testing Steps:

1. After the deploy: `scripts/prod-verify.sh <sha>` → exit 0 with the „portal_chat keys missing” notice.
2. After the reinstall: `ssh ad-ops status` shows the five keys; verify again → exit 0, no chat notice.

## Performance Considerations

None: one more pass over the same ≤4000-byte readiness body in `ad-ops-root`; no new request.

## Migration Notes

None. `deploy/ops/` reaches the server only through the `[human]` reinstall; `prod-verify.sh` tolerates the old
`ad-ops-root` (missing keys) and an old image (`unknown` keys) by design.

## References

- Research: `context/changes/audit-fixes-ob158/research.md`
- Change identity and scope: `context/changes/audit-fixes-ob158/change.md`
- Audit: `git show docs/observability-audit-2026-11-16-chat-share-fixes:context/audits/observability/2026-11-16_2147-item-chat-team-share-portal-sources.md` (OB-147, OB-149, OB-158)
- Precedents: `src/core/fatal.ts` `describeError`; `deploy/systemd/ai-digest-run.sh` `portal_ready`; `scripts/prod-verify.sh` readiness token loop
- Format example: `context/archive/2026-11-17-portal-landing-page/plan.md`
- No `context/foundation/lessons.md` exists (checked); no lesson applied.

## Open Risks & Assumptions

- The undici shape of a real `fetch` failure is modelled in tests (research observed level 0 with no string `code`); a
  Node/undici upgrade adding a level-0 `code` would change the collector lines — the byte-identity row is where it shows.
- TLS error codes differ by Node version; the test asserts `cause=tls` only.
- Production stays on the „missing keys” notice until the `[human]` reinstall is done.

## Known risks

Recorded by the plan review (`reviews/plan-review.md`):

- **`EPROTO` is not a `tls` word** (F1): a TLS protocol failure such as `https://` on a plain-HTTP port surfaces as
  `Error EPROTO write` and still logs `cause=other`. Certificate failures (`CERT_*`, `ERR_TLS_*`, `DEPTH_ZERO_*`,
  `SELF_SIGNED_*`) carry their code on level 0 and become `tls` with this fix. Widening the regex is a classification
  change (like OB-129), left to the periodic batch.
- **`add-source` timeout detail changes** to `feed request failed (AbortError ABORT_ERR)` (Node's string `code` on the
  guarded `node:http` path); the `cause=timeout` word is unchanged and no reader parses the detail.
- **`portal_chat_db=busy` / `portal_share_db=busy` is `EXTERNAL` (exit 3)**, the same rule as `db=busy`; right after a
  deploy no chat turn writes, so a busy store at verify time is unlikely. If it shows, verify again.
- **Divergence by design:** the Friday check alarms `chat-db` on `DB_TOO_NEW`, `prod-verify.sh` gives a notice (a second
  rollback cannot fix it).

## Autonomous decisions

- **OB-158 fix point: `transportTags` reads level 0** (research decision 1). Rejected: `checkFeed` chaining `{ cause }`
  (fixes `sourceCause` only, CLI detail stays `(Error)`). Would change: a caller whose level-0 error has a string `code`
  that must stay hidden.
- **OB-147 words `timeout`, `run_active`, `disconnected`, `stopped`; `deadline` kept; set in the `turn.end` branch**
  (research decision 2). Rejected: a `cause` field on `Active.end`. Would change: a real agent failure racing our abort
  with a more useful cause (then keep any non-`none` outcome cause).
- **Five single-word keys** (research decision 3). Rejected: the audit's composite `portal_chat=<mode> reason= bin=`.
  Would change: the owner preferring the composite line.
- **`DB_TOO_NEW` of `chat_db`/`share_db` = notice, exit unchanged** (research open question 1). Rejected: exit 1 to mirror
  `db=DB_TOO_NEW`. Why: it arises when production was rolled back below the store's track; exit 1 asks
  `prod-deploy.sh rollback` for another rollback, which cannot raise the image's track. (`db=` stays exit 1: the engine
  `db=` line is part of `ready`, and that rule is not this change's.) Would change: a store migration that a newer image
  can apply in place being the only way out (then exit 1 is correct for a rollback-redeploy).
- **`portal_chat_reason=error` = notice** (research open question 2). Rejected: exit 1. Why: `chatLine` catches any throw
  of `chatMode` (environment reads included), so the image is not known to be at fault, and the Friday check does not
  alarm it either. Would change: evidence that the throw is a code defect (then exit 1).
- **The chat rule runs only when `portal_ready` is `yes` or `no`**, merged with the readiness token loop by precedence.
  Rejected: evaluating it after `unknown|unsupported` (keys are `unknown` there by construction) or exiting before the
  token loop. Would change: none expected.
- **`bin=missing` is exit 1 whatever the reason** (research table). Rejected: only with a token. Why: the binary ships in
  the image regardless of the token. Would change: a deployment that intentionally strips the binary.
- **Unknown/`other` mode, reason or bin words = notice.** Why: unknown provenance; never ask for a rollback on a word the
  rule does not know. Would change: a readiness vocabulary change (then the table grows).
- **Four phases, all `tdd`, no full E2E** (research (d), step prompt). Docs ride with the phase that changes the behaviour
  (AGENTS.md cause note in Phase 2, status keys in Phase 3, verify/runbook in Phase 4). Rejected: merging Phases 3 and 4
  (the verify rule deserves its own review). Would change: plan review finding Phase 3 too small.
- **Follow-ups written in Phase 4** (`follow-ups/review-fixes.md`) instead of only at archive. Why: the contract says
  later slices grep for `Trigger:` lines; writing them with the code keeps the triggers live. Would change: the archive
  step owning the file exclusively.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run;
  answers from research, `change.md`, the handoff and the step prompt. Roadmap untouched (no item with this Change ID).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: OB-158 — transport cause on the guarded-fetch path

#### Automated

- [x] 1.1 addSource rows ENOTFOUND/EAI_AGAIN dns, refused, reset, tls written first, seen red (other), green after — 031472d
- [x] 1.2 Byte identity: getBounded undici, level-0-only and timeout texts unchanged; checkFeed message names ENOTFOUND getaddrinfo — 031472d
- [x] 1.3 Deliberate breaks: slice(1) restored, deeper levels dropped, code before name — each red then restored — 031472d
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — 031472d

#### Manual

- [x] 1.5 [reviewer] transportTags emits only name/code/syscall words; no message, URL or host; sourceCause regexes unchanged — impl-review 923e9cf

### Phase 2: OB-147 — the cause of an end we decide

#### Automated

- [x] 2.1 Log-line rows timer, run-active, disconnect, Stop in turn and share written first, seen red (cause=none), green; deadline kept — ae05e4d
- [x] 2.2 Byte identity: reason= words and stored chat.db/share.db status/reason unchanged for all five ends; complete turns keep cause=none — ae05e4d
- [x] 2.3 Deliberate breaks: assignment removed, map applied over deadline, end cause stored as reason — each red then restored — ae05e4d
- [x] 2.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — ae05e4d

#### Manual

- [x] 2.5 [reviewer] Only words.cause changes; no new ChatReason, SSE frame or active-turn.ts change; words fit [a-z0-9_/] — impl-review 923e9cf

### Phase 3: OB-149 — chat keys in `ssh ad-ops status`

#### Automated

- [x] 3.1 Fixture-driven ad-ops rows for the five keys written first, seen red, green; wrapper loop green on the same chat expectations — bff8573
- [x] 3.2 Planted chat values never survive in either parser — bff8573
- [x] 3.3 Deliberate breaks: chat case dropped (ad-ops red, wrapper green), regex relaxed, unknown forcing skipped — each red then restored — bff8573
- [x] 3.4 Shellcheck v0.11.0 over the shell files clean — bff8573
- [x] 3.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — bff8573

#### Manual

- [x] 3.6 [reviewer] cmd_status, cmd_runs and ai-digest-run.sh untouched; only fixed words or none/unknown/other reach the five keys — impl-review 923e9cf
- [x] 3.7 [reviewer] (CI at ship) ci-local ops-check log ends ALL PASSED from install-ops.test.sh and the shellcheck section has no finding — CI ci-local@cc101c9

### Phase 4: OB-149 — `prod-verify.sh` chat rule and the runbook

#### Automated

- [x] 4.1 Exit-table rows in prod-verify.test.ts written first, seen red, green; every row pinned with exit and notice/EXTERNAL — 95cbe74
- [x] 4.2 Missing keys: exit unchanged with exactly the portal_chat keys missing notice; quiet production body exit 0 without notice — 95cbe74
- [x] 4.3 Deliberate breaks: missing as exit 1, DB_TOO_NEW as image, external before readiness tokens, no_token as exit 1 — each red then restored — 95cbe74
- [x] 4.4 Shellcheck v0.11.0 over the shell files clean — 95cbe74
- [x] 4.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green (E2E skipped); port free — 95cbe74

#### Manual

- [x] 4.6 [reviewer] Seam sweep: prod-verify.sh header, README § 13/§ 16, AGENTS.md Commands, ad-ops-root comment match the code and exit table — impl-review 923e9cf
- [x] 4.7 [reviewer] (CI at ship) ci-local gate log green incl. prod-verify.test.ts and ad-ops.test.ts; ops-check shellcheck section no finding — CI ci-local@cc101c9
- [x] 4.8 [human] After the verified deploy, reinstall deploy/ per runbook § 15: rsync -rlpt --delete deploy/ to /root/ai-digest-deploy/, then bash /root/ai-digest-deploy/ops/install-ops.sh — decyzja właściciela 2026-11-18: reinstalacja zrobiona
- [x] 4.9 [human] After the reinstall: ssh ad-ops status shows the five portal_chat* keys and prod-verify.sh on the deployed sha exits 0 without the portal_chat keys missing notice — decyzja właściciela 2026-11-18: pięć kluczy portal_chat* w status, prod-verify exit 0

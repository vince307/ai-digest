---
date: 2026-11-17T02:09:41+0100
researcher: Claude (autonomous run 2026-11-17-landing-obs-s07-s08, research step)
git_commit: 9d1e689
branch: feat/audit-fixes-ob158
repository: ai-digest
topic: "audit-fixes-ob158: OB-158 transport cause, OB-147 abort-decided cause, OB-149 chat keys in ad-ops status and prod-verify"
tags: [research, observability, sources, guarded-fetch, chat, share, ad-ops, prod-verify, readiness]
status: complete
last_updated: 2026-11-17
last_updated_by: Claude (research step)
---

# Research: audit-fixes-ob158

**Date**: 2026-11-17T02:09:41+0100 · **Commit**: `9d1e689` · **Branch**: `feat/audit-fixes-ob158` · **Repository**: ai-digest

## Research Question

From the step prompt and `change.md`: (a) OB-158 — where a `node:http` error code is lost on the guarded-fetch path,
every caller of `transportTags`/`sourceCause`, which output must stay byte-identical, the offline test seam; (b) OB-147
— every non-agent end of a chat turn and a share generation, what `cause=` each logs today, the readers of `cause=`, and
that `reason=` and the stored values stay; (c) OB-149 — what `ssh ad-ops status` prints, both readiness parsers and
their fixtures, what `prod-verify.sh` reads and how it must treat missing keys, `unknown` and each chat state; (d) a
phase cut with drivers and the deploy/reinstall order.

Source of the findings: `git show docs/observability-audit-2026-11-16-chat-share-fixes:context/audits/observability/2026-11-16_2147-item-chat-team-share-portal-sources.md`
(rows OB-147 l.112, OB-149 l.114, OB-158 l.133; fix order l.150–154). No `context/foundation/lessons.md` exists (checked).

## Summary

- **OB-158 (root cause confirmed by an offline probe in this step).** `transportTags` (`src/core/blogs/http.ts:23-26`)
  keeps `code`/`syscall` only from `levels.slice(1)`. `createGuardedFetch` rejects with the raw `node:http` request
  error (`src/core/blogs/guarded-fetch.ts:66-69`), whose `code`/`syscall` sit on **level 0**. Probe output (stub
  `lookup`, no network): `ENOTFOUND`, `EAI_AGAIN` → chain `[{Error, ENOTFOUND, getaddrinfo}]`, `tags= Error`; a local
  closed port → `[{Error, ECONNREFUSED, connect}]`, `tags= Error`. `checkFeed` then throws
  `feed request failed (Error)` (`feed-check.ts:27`) and `sourceCause` (`operations.ts:57-71`) finds no code → `other`.
  **Fix seam: `transportTags` also takes level 0's `code`/`syscall`** (the order `describeError` already uses,
  `fatal.ts:48-49`). Undici errors (global `fetch`, the collector) carry no string code on level 0 (observed: top-level
  `TypeError`, no `code`; a `DOMException` numeric code is dropped by `causeChain` `level`, `fatal.ts:19`), so the
  collector lines stay byte-identical; that must be pinned by a test.
- **OB-147.** In both `turn.ts` and `share.ts` the four ends we decide (`TURN_MAX_MS` timer, run-active poll, caller
  disconnect, Stop) call `endTurn`, which aborts; the adapter then returns `stopped()` with `cause: "none"`
  (`agent.ts:202`, used at `:234`, `:278`, `:282`), and `words.cause = outcome.cause ?? "none"` (`turn.ts:239`,
  `share.ts:195`) runs before the `turn.end` branch, so all four log `cause=none`. **Fix seam: in the `turn.end` branch,
  set `words.cause` from the end** (`timeout`, `run_active`, `disconnected`, `stopped`), keeping `deadline` when the
  hung-generator fallback produced it. No reader parses chat/share `cause=` words; `reason=` and stored columns stay.
- **OB-149.** `ad-ops-root` `portal_state` prints six keys; `portal_ready` parses only `ready=`, `config=…`, `db=`
  (`deploy/ops/ad-ops-root:199-281`). The wrapper's parser already reads `chat=`, `chat_db=`, `share_db=`
  (`deploy/systemd/ai-digest-run.sh:838-849`). **Fix seam: five single-word keys** after `portal_problems=`
  (`portal_chat`, `portal_chat_reason`, `portal_chat_bin`, `portal_chat_db`, `portal_share_db`) parsed with the
  wrapper's rules, both parser tests driven by new expected fields in `deploy/readiness-fixtures.ts`; `prod-verify.sh`
  reads them after the readiness block: missing or `unknown` → notice, exit unchanged; dark chat (`no_token`) → exit 0;
  `bin=missing` and image-attributable store words → exit 1; `api_key`, `fake` and external store words → exit 3.
  `cmd_status` itself is not edited.
- **Phasing:** three code phases (OB-158 `tdd`, OB-147 `tdd`, OB-149 `tdd`) plus one docs phase (`impl`); no `e2e`, no
  full E2E in any phase gate. Deploy first, verify (notice for missing keys), then the `[human]` reinstall.

## Detailed Findings

### (a) OB-158 — transport cause on the guarded-fetch path

**Where the code is lost.**
- `src/core/fatal.ts:27-37` `causeChain` returns the error itself plus up to 3 causes; `level` (`:13-24`) keeps only a
  string `code` and a string `syscall`.
- `src/core/blogs/http.ts:23-26` `transportTags` = `[levels[0].name, ...levels.slice(1).flatMap(code, syscall)]` —
  level 0's `code`/`syscall` are never read. This is the single loss point.
- `src/core/blogs/guarded-fetch.ts:60-70` `hop` rejects with the `req.on("error")` error unchanged; `:41-42` a lookup
  error is passed through to `http.request` unchanged. Errors this transport can reject with, by origin: the lookup
  error (`ENOTFOUND`/`EAI_AGAIN`, `syscall getaddrinfo`), connect (`ECONNREFUSED`, `syscall connect`), socket
  (`ECONNRESET`), TLS (`ERR_SSL_*`/`CERT_*`/`UNABLE_TO_*`), `AbortError` (name, already matched as timeout), and the
  project's own `BlockedAddressError` / `Error("request refused: …")` (no code; unchanged).
- `src/core/blogs/feed-check.ts:24-28` keeps `BlockedAddressError`, otherwise throws
  `` `feed request failed (${transportTags(err)})` `` with no `{ cause }`.
- `src/core/sources/operations.ts:57-71` `sourceCause` reads the tags from the wrapped message (`:63`) plus
  `transportTags(err)` of the wrapper (`:64`, level 0 = the wrapper, so nothing) and maps
  `dns|timeout|tls|refused|reset|other`. Its regexes already cover the Node codes; only their input is empty.

**Observed (probe, this step; tsx, scratchpad script, sandbox disabled for tsx IPC, no external network):**
`guarded ENOTFOUND [{"n":"Error","c":"ENOTFOUND","s":"getaddrinfo"}] tags= Error`; same for `EAI_AGAIN`;
`guarded refused [{"n":"Error","c":"ECONNREFUSED","s":"connect"}] tags= Error`;
undici `fetch("http://127.0.0.1:1/")`: `[{"n":"TypeError"},{"n":"Error"}] tags= TypeError` (in this sandboxed
environment the undici cause carried no code either; the existing tests model undici as `TypeError("fetch failed")` with
the code on `cause`, `feed-check.test.ts:74`, `operations.test.ts:165`).

**Fix point — chosen: `transportTags` reads level 0 too** (`[name0, code0, syscall0, ...deeper codes]`).
Rejected: `checkFeed` chaining `{ cause: err }` — it would fix `sourceCause` (level 1 = raw error) but leave the CLI
detail `Error: feed request failed (Error)` uninformative, and a second caller of `transportTags` on a raw Node error
would repeat the bug. Level-0 reading matches `describeError` (`fatal.ts:49` `if (top.code) tags.unshift(top.code)`).
What would change it: a caller whose level-0 error carries a string `code` that must not appear (none found: see
callers).

**Every caller and what it prints.**

| Caller | Transport in production | Output | After the fix |
|---|---|---|---|
| `feed-check.ts:27` `checkFeed` ← `operations.ts:127` `addSource` (blog) | `createGuardedFetch()` (`operations.ts:127` default; CLI `run-add-source.ts:20`) | CLI stderr `Error: <detail>` (`run-add-source.ts:55-57`, exit 2); `detail` = the message; portal log `portal: source_add result=temporary kind=blog cause=<w>` (`src/app/sources/actions.ts:86-87`) | CLI line becomes e.g. `Error: feed request failed (Error ENOTFOUND getaddrinfo)` (intended: no URL, no message); portal `cause=dns` |
| `http.ts:81` `getBounded` ← `collect-blogs.ts:130` (feed) | global `fetch` (`run-fetch.ts:29` `defaultRunFetchDeps`) | `<url>: failed: request failed (<tags>)` (`collect-blogs.ts:116-117`) | **must stay byte-identical** (undici level 0 has no string code) |
| `http.ts:81` `getBounded` ← `page.ts:27` (article page) | same `deps.fetch` | `post=<id> incomplete detail="page request failed (<tags>)"` (`page.ts:30`) | **must stay byte-identical** |
| `operations.ts:157` `sourceCause` (channel) | global `fetch` via YouTube client | `YouTubeError` (`youtube/client.ts:13-22`) has numeric `status`, no string `code` | unchanged |

Other `causeChain` users (`fatal.ts:44` `describeError`, `transcripts/primary.ts:196`) do not call `transportTags`.
Search scope: `grep -rn "transportTags|sourceCause|getBounded|causeChain" src deploy scripts` (non-test) — the list
above is the complete result. No test pins the text `request failed (` from `transportTags` (grep over `src deploy
scripts tests`): the plan adds one.

**Test seams (no network).**
- `createGuardedFetch({ isBlocked: () => false, lookup })` with a stub `lookup` that calls back
  `Object.assign(new Error("getaddrinfo ENOTFOUND h"), { code: "ENOTFOUND", syscall: "getaddrinfo" })` — the shape the
  probe reproduced; same for `EAI_AGAIN`. Pattern exists: `guarded-fetch.test.ts:37` (`localLookup` to 127.0.0.1).
- `ECONNREFUSED`: `localLookup` + a closed local port (probe proved it). `ECONNRESET`: a local `net` server that
  destroys the socket. TLS: `https://` to the local plain-HTTP test server (gives an `ERR_SSL_*` code; exact code
  version-dependent — assert `cause=tls`, not the code text). These go through the real `addSource` with `feedFetch`
  (deps, `operations.ts:46`).
- Byte-identity: a `getBounded` test with the undici shape (`TypeError("fetch failed", { cause: { code, syscall } })`)
  asserting the exact message `request failed (TypeError ENOTFOUND getaddrinfo)`, and one with a level-0-only
  `TypeError` asserting `request failed (TypeError)`; plus a `transportTags` unit test for the raw Node shape.

Out of scope, confirmed separate: OB-129 (`ENOTFOUND` classified as `temporary` vs `refused host_not_found`) and OB-130
change user-facing classification/copy (change.md table).

### (b) OB-147 — cause of the ends we decide

**The four ends (identical in both files).**

| End | `turn.ts` | `share.ts` | `turn.end` set to | Stored (unchanged) | Logged today |
|---|---|---|---|---|---|
| `TURN_MAX_MS` timer | `:197` `setTimeout(() => end(turn, "error", "error"))` | `:153` | `{error, error}` | chat: `status=error reason=error`; share: `generation_failed reason=error` | `chat_turn=error reason=error cause=none` / `share_generate=failed reason=error cause=none` |
| run-active marker poll | `:198-200` `end(turn, "paused", "run_active")` | `:154-155` | `{paused, run_active}` | `paused`/`run_active`; share `generation_failed`/`run_active` | `… reason=run_active cause=none` |
| caller disconnect (signal) | `:194-196` `end(turn, "interrupted", "disconnected")` | `:150-152` | `{interrupted, disconnected}` | `interrupted`/`disconnected`; share `generation_failed`/`disconnected` | `… reason=disconnected cause=none` |
| Stop (owner) | `active-turn.ts:42-47` `stopTurn` → `endTurn(active, "stopped", "stopped")`, via `src/app/items/[id]/chat/actions.ts:64-66` `stopTurnAction` | same slot | `{stopped, stopped}` | `stopped`/`stopped` | `chat_turn=stopped reason=stopped cause=none` / `share_generate=failed reason=stopped cause=none` |
| hung generator (fallback) | `:221-225` `withDeadline` → `end(error,error)` (already set by the timer) and outcome `cause: "deadline"` | `:177-181` | first end wins (`active-turn.ts:35-39`) | `error`/`error` | `cause=deadline` (correct today) |

Why `none`: `endTurn` aborts `turn.controller` (`active-turn.ts:38`); the adapter answers an abort with `stopped()` =
`{ kind: "stopped", reason: "aborted", cause: "none" }` (`agent.ts:202`; returned at `:234`, `:278`, `:282`);
`words.cause = outcome.cause ?? "none"` (`turn.ts:239`, `share.ts:195`); the branch `if (turn.end && (stopped|error))`
(`turn.ts:241-248`, `share.ts:196-203`) uses `turn.end` for status/reason but leaves `words.cause`. The log line is
`logTurn(result.status, "reason=… cause=…")` (`turn.ts:95`) / `logShare` (`share.ts:65`).

**Fix seam (recommended).** Inside the `turn.end` branch: `words.cause = outcome.cause === "deadline" ? "deadline" :
END_CAUSE[turn.end.reason]` with `END_CAUSE = { error: "timeout", run_active: "run_active", disconnected:
"disconnected", stopped: "stopped" }`. `turn.end.reason === "error"` is set only by the timer and the deadline callback
(both files, the four sites above; `endTurn` callers: `turn.ts:194,197,199,223`, `share.ts:150,153,155,179`,
`active-turn.ts:45`), so `error → timeout` is exact. Alternative (rejected): add a `cause` field to `Active.end` via
`endTurn` — touches the shared registry and `stopTurn` for the same result. A thrown outcome after our abort
(`thrownCause`, e.g. `name_AbortError`) is replaced by the end word: the end was ours. Would change: evidence that a
real agent failure can race our abort with a more useful cause (then keep any non-`none` outcome cause).

**Vocabulary and readers.** `ChatCause` is an open `string` (`agent.ts:34`); existing words are lower-case
`[a-z0-9_/]` (`thrownCause` `agent.ts:55-98`, `withTag` `:100`). The four new words fit. Readers checked:
- `deploy/ops/ad-ops-root:339-341` `cmd_runs` passes `portal: chat_turn=` / `share_generate=` lines whole (only a
  ` | tail` is cut); it does not parse `cause=`.
- `deploy/systemd/ai-digest-run.sh`: no `chat_turn`/`share_generate` reader (grep; its `cause=` at `:270-276` is the
  `record-run` line).
- Tests pinning `cause=none`: `turn.test.ts:382,396-397` and `share.test.ts:307,320` — complete turns, untouched by the
  fix. `route.test.ts` (`chat`, `share`) pin `reason=bad_request cause=bad_*` — a different path. `deploy/ops/ad-ops.test.ts:464-483`
  uses lines without `cause=`. No test asserts the log line of the four ends: `turn.test.ts` „stops by stopTurn…”
  (`:166`), „…interrupted/disconnected…” (`:180`), „…after TURN_MAX_MS as an error…” (`:250`), „…run-active reason…”
  (`:261`) check status/text only; `share.test.ts` has Stop (`:235`) and deadline (`:223`) but no timer-only,
  disconnect or mid-generation run-active test.
- `reason=` and storage: `finishAssistantMessage(…, status, reason, …)` (`turn.ts:235`) and `finishGeneration(…,
  { status, reason })` (`share.ts:191`) receive `turn.end` values; the fix changes only `words.cause`. `ChatReason`
  (`src/core/db/chat.ts:18`) unchanged; UI copy modules read `reason` from SSE frames, not `cause`.
- Docs: AGENTS.md (Team summary paragraph) documents `cause=` on finished turns without a word list; `deploy/README.md`
  has no chat cause list (grep `cause=` in README: only `:381`, record-run). A one-line vocabulary note is optional.

### (c) OB-149 — chat keys in `ssh ad-ops status` and `prod-verify.sh`

**What `ad-ops status` prints today** (`deploy/ops/ad-ops-root:283-297` `cmd_status`): `app_tag=`, `image=`,
`image_present=`, `proxy_file=`, then `portal_state` (`:203-242`): `portal=`, `portal_active=`, `portal_tag=`,
`portal_health=`, `portal_ready=`, `portal_problems=`. `portal_ready` (`:247-281`) runs only when a container image tag
exists (`:235-238`), fetches `/api/health/ready` without `smtp=1` inside the container, and parses `ready=`,
`config=invalid problems=`, `db=`; `ready` yes|no|unknown|unsupported, `problems` none|unknown|list.

**The second parser** (`deploy/systemd/ai-digest-run.sh:809-868`) already parses `chat_db=`/`share_db=` (first word,
`^[A-Za-z_]{1,32}$` else `other`, `:838-844`) and `chat=` (`reason=` word or `none`; `bin=` word or `unknown`; mode not
captured, `:845-849`); defaults `unknown` for all (`:781-784`), forced back to `unknown` when `ready=unknown`
(`:791-798`); alarms `chat-db`/`share-db` on any word but `ok|absent|unknown|DB_TOO_OLD`, `chat-config` on
`reason=api_key` or `bin=missing` (`:953-956`).

**Readiness body** (`src/core/portal/readiness.ts`): `chatLine` (`:139-147`) `chat=<enabled|disabled|fake>[ reason=<api_key|no_token|no_binary>] bin=<found|missing>`,
throw → `chat=disabled reason=error bin=unknown`; `optionalStoreLines` (`:104-130`) `chat_db=`/`share_db=` `absent`,
`ok version=v/t`, `not_configured` or a `dbWord`.

**Shared fixtures** (`deploy/readiness-fixtures.ts`): `ReadinessFixture { name, checkReasons?, lines, ready, problems }`;
looped by `deploy/ops/ad-ops.test.ts:271-273` (asserts `portal_ready`/`portal_problems`) and
`deploy/systemd/ai-digest-run.test.ts:629-640` (ready/problems + chat/share check reasons). Fixtures already cover the
old body (no `chat_db`, no `reason/bin`, `:57-62`), `no_token`, `absent`, `SQLITE_CORRUPT`, `DB_TOO_OLD`, `api_key`,
`bin=missing`.

**Proposed keys (recommended).** Five single-word keys after `portal_problems=`: `portal_chat=<mode|unknown>`,
`portal_chat_reason=<word|none|unknown>`, `portal_chat_bin=<word|unknown>`, `portal_chat_db=<word|unknown>`,
`portal_share_db=<word|unknown>`, each value `^[A-Za-z_]{1,32}$` or `other`, the wrapper's exact rules for the four it
shares, and all five `unknown` when `ready=unknown` or no container (mirrors `:791-798`). Rejected: one composite
`portal_chat=<mode> reason= bin=` (the audit's wording) — `prod-verify.sh` reads keys with `sed -n 's/^key=//p'`
(`scripts/prod-verify.sh:57-67`) and `install-ops.test.sh:97-99` checks `^key=[a-z0-9-]+$`, both one value per key.
Fixture seam: add an optional `chat?: { mode, reason, bin, chatDb, shareDb }` expectation per fixture; ad-ops test
asserts all five keys, wrapper test asserts its four words on the `run: mode=check … chat_db= share_db= chat_reason=
chat_bin=` line — one list binds both parsers (follow-up „Two readiness parsers kept in step by hand”). Only
`portal_state`/`portal_ready` change; `cmd_status` is not edited, so the db-offsite-backup #4 trigger („next change to
`cmd_status`”) does not fire. `install-ops.test.sh:97` may extend its key loop (values `unknown` there: no container).

**`prod-verify.sh` today** (`scripts/prod-verify.sh`): app tag + image (`:50-56`) → portal rule when `portal=enabled`
(`:57-65`) → readiness (`:66-100`: missing → notice; `unknown|unsupported` → git rule, exit 1/5/notice; `no` →
classify tokens, image exit 1 else `EXTERNAL:` exit 3) → `prod-verify: ok`. Exit codes 0/1/2/3/4/5 (`:20-22`); `prod-deploy.sh`
passes 3 and 5 through (`scripts/prod-deploy.sh:8-11`). Tests: `scripts/prod-verify.test.ts` (`describe` blocks at
`:69`, `:110`, `:145`, `:177`, `:213`).

**Recommended chat rule** (runs only with the portal enabled, healthy, on tag and `portal_ready=yes`; a `no` already
exited; with `unknown|unsupported` the keys are `unknown`):

| State | Exit | Why |
|---|---|---|
| any `portal_chat*` key missing (old `ad-ops-root`, before the reinstall) | notice „chat keys missing (ad-ops-root not reinstalled yet)”, exit unchanged | the deploy precedes the reinstall (§ 15); same rule as today's missing `portal_ready` (`:68-69`) |
| a key `unknown` (old image without `reason/bin`, or no `chat_db`/`share_db` lines; fixture `:57-62`) | notice, exit unchanged | a rollback to a pre-OB-114 image must still verify |
| `portal_chat=disabled reason=no_token` (dark chat) | **exit 0**, no notice needed (optionally an info line) | the owner's choice (runbook § 16: token optional); not a fault of the image or the server; the Friday check is silent on it too |
| `portal_chat_bin=missing` | **exit 1** (rollback) | the binary ships in the image (`@anthropic-ai/claude-agent-sdk`, Dockerfile); a rollback can fix it; the Friday check alarms `chat-config` |
| `portal_chat_reason=api_key` | **exit 3**, `EXTERNAL:` line | `ANTHROPIC_API_KEY` in `portal.env`: fix by hand, rollback cannot |
| `portal_chat=fake` | **exit 3**, `EXTERNAL:` | needs `AI_DIGEST_CHAT_FAKE` + `AI_DIGEST_E2E_DIR` in the environment, which the image never sets |
| `portal_chat_reason=error` (chatMode threw) | notice, exit unchanged | the Friday check does not alarm it either; neither side is known to be at fault |
| `portal_chat_db` / `portal_share_db` = `ok`, `absent`, `DB_TOO_OLD` | exit 0 | normal states (the wrapper's quiet set) |
| … = an external store word (same allowlist as `db=`: `not_configured`, `busy`, `SQLITE_{CANTOPEN*,READONLY*,FULL,IOERR*,CORRUPT*,NOTADB,PERM}`, `E{ACCES,PERM,ROFS,NOSPC,DQUOT,IO,NOENT,NOTDIR}`) | exit 3 | disk, permissions or a corrupt file: rollback cannot fix |
| … = `DB_TOO_NEW` | notice, exit unchanged | arises after a rollback below the store's track; another rollback cannot fix it and exit 1 would ask for one |
| … = any other word (`SQLITE_ERROR`, `MIGRATION_FAILED`, `ERR_*`, `other`) | exit 1 | the image's (migration or native module) |

Precedence: image fault (1) over external (3) over notice/0, as the existing token loop does (`:82-99`). This refines
change.md decision 4 (it named `DB_TOO_NEW` with the image; here it is a notice — see Open Questions for the reason).

### (d) Phasing, drivers, deploy vs reinstall order

| # | Phase | Driver | Full E2E in gate |
|---|---|---|---|
| 1 | OB-158: `transportTags` reads level 0; tests through `createGuardedFetch` + stub `lookup` (`ENOTFOUND`, `EAI_AGAIN`) and local refused/reset/TLS into `addSource` → `cause=`; byte-identity tests for `getBounded` (undici shape) | `tdd` (red: `cause=other` today, probe-proved) | no (no UI/route change; `source_add` log words unchanged in vocabulary) |
| 2 | OB-147: end word in the `turn.end` branch of `turn.ts` and `share.ts`; log-line tests for timer, run-active, disconnect, Stop (both files), deadline kept | `tdd` | no |
| 3 | OB-149 ad-ops: fixtures' `chat` expectations; `ad-ops-root` `portal_state`/`portal_ready` five keys; both parser tests; `install-ops.test.sh` key loop | `tdd` | no |
| 4 | OB-149 verify + docs: `prod-verify.sh` chat rule + `prod-verify.test.ts`; runbook § 16 post-token check → `portal_chat=enabled`, `portal_chat_bin=found`; § 13/§ 16 verify paragraph (new exits); AGENTS.md `ssh ad-ops status` / `prod-verify.sh` lines; OB-147 vocabulary note | `tdd` for the script, docs in the same phase | no |

Phases 3 and 4 may merge into one (both `deploy/`/`scripts` shell); keep 4 separate so the verify rule is reviewed on
its own. The gate still runs lint, typecheck, unit, build, smoke; the ops checks (shellcheck, installer container test)
run in `ci-local`.

**Reinstall row and order.** `[human]` row (change.md): after the verified deploy, re-run the installer — runbook § 15
„Reinstalacja po zmianie w `deploy/`”: from a fresh `main` checkout `rsync -rlpt --delete deploy/
root@<host>.<tailnet>.ts.net:/root/ai-digest-deploy/`, then on the server `bash /root/ai-digest-deploy/ops/install-ops.sh`
(`deploy/README.md` § 15, the block after „Reinstalacja po zmianie w `deploy/`”), then `ssh ad-ops status`.
Order: **merge → deploy (image with OB-158/OB-147) → `prod-verify.sh <sha>`** — the new local `prod-verify.sh` meets the
old `ad-ops-root`, sees no `portal_chat*` keys → notice, exit unchanged (not 1) → **reinstall** → `ssh ad-ops status`
shows the keys → optionally re-run verify (expected prod state `portal_chat=disabled`, `reason=no_token`, `bin=found`:
exit 0). Reinstall-first would also be safe under the recommended rule (the current prod image already prints
`chat=… bin=`), but § 15 prescribes reinstall after the deploy. `deploy/systemd/` is not changed, so the units are not
in `changed:`.

## Code References

- `src/core/blogs/http.ts:23-26` `transportTags` — the loss point; `:68-82` `getBounded`
- `src/core/blogs/guarded-fetch.ts:40-48` `guardedLookup`; `:60-70` `hop` rejects the raw Node error
- `src/core/blogs/feed-check.ts:24-28` wrap without `{ cause }`
- `src/core/sources/operations.ts:57-71` `sourceCause`; `:127`, `:140`, `:157` callers
- `src/core/fatal.ts:13-24` `level`, `:27-37` `causeChain`, `:43-52` `describeError` (level-0 code precedent)
- `src/core/run-add-source.ts:20`, `:55-57`; `src/app/sources/actions.ts:86-87`; `src/core/collect-blogs.ts:116-117,130`; `src/core/blogs/page.ts:27-30`; `src/core/run-fetch.ts:29`
- `src/core/chat/turn.ts:95`, `:194-200`, `:221-248`; `src/core/chat/share.ts:65`, `:150-155`, `:177-203`
- `src/core/chat/active-turn.ts:35-47` `endTurn`, `stopTurn`; `src/core/chat/agent.ts:34`, `:55-98`, `:202`
- `deploy/ops/ad-ops-root:199-281` `portal_state`, `portal_ready`; `:283-297` `cmd_status`; `:339-341` runs filter
- `deploy/systemd/ai-digest-run.sh:778-798`, `:809-868`, `:953-956`
- `deploy/readiness-fixtures.ts:5-13`, `:57-122`; `deploy/ops/ad-ops.test.ts:240-273`; `deploy/systemd/ai-digest-run.test.ts:629-640`, `:814-826`
- `scripts/prod-verify.sh:57-104`; `scripts/prod-verify.test.ts`; `deploy/ops/install-ops.test.sh:97-99`
- `src/core/portal/readiness.ts:104-147`
- `deploy/README.md` § 16 chat paragraph („…sprawdź `portal_ready=yes` w `ssh ad-ops status`”), § 16 verify paragraph („`scripts/prod-verify.sh` przy włączonym, zdrowym portalu…”), § 15 reinstall block

## Architecture Insights

- Fixed-word logging: every boundary keeps only `^[A-Za-z_]{1,32}$`-class words (both shell parsers, `portalLog`
  callers). The new keys and cause words stay inside that grammar.
- Two readiness parsers are bound by one fixture list; new keys must enter through that list, not ad hoc tests.
- `prod-verify.sh` classifies by who can fix it (image → 1/rollback, external → 3, unknown provenance → notice/5);
  the chat rule follows the same split.

## Historical Context (from prior changes)

- `context/changes/audit-fixes-ob158/change.md` — claim/correction table, decisions 1–5, follow-up takes (this change).
- `context/archive/2026-11-16-chat-share-obs-fixes/` — OB-112/OB-143 added `cause=` and the wrapper's chat words;
  follow-up „`turn.ts`/`share.ts` duplicate the execute/log shape” (re-deferred by change.md).
- `context/archive/2026-11-13-portal-login-readiness/` and `context/archive/2026-11-13-portal-readiness-classify/` — the fixtures seam, the
  verify allowlists and the „missing `portal_ready` → notice” precedent.

## Related Research

Not applicable (no other research.md on these files was needed).

## Open Questions

- `DB_TOO_NEW` for `chat_db`/`share_db` in verify: recommended notice (rollback cannot fix; exit 1 would request a
  second rollback). The plan may choose exit 1 to mirror `db=DB_TOO_NEW`; it must then say why a rollback helps.
- Whether `portal_chat_reason=error` should be exit 1 (code threw): left as notice; plan decides.
- The exact TLS code Node 22 gives for `https://` to a plain-HTTP local server — assert `cause=tls`, not the code.

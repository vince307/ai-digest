---
change_id: audit-fixes-ob158
title: Poprawki z audytu 2026-11-16 — przyczyny transportu źródeł, czat w ad-ops status, przyczyna TURN_MAX_MS
status: archived
created: 2026-11-17
updated: 2026-11-17
archived_at: 2026-11-17T01:54:52Z
---

## Notes

NON-ROADMAP change `fix:audit-fixes-ob158` (run `2026-11-17-landing-obs-s07-s08`, second of four slices), branch
`feat/audit-fixes-ob158`, cut from `main` at `6b052c5` (after PR #89). Not in `context/foundation/roadmap.md`: no
roadmap status edit.

Source (owner, 2026-11-17: "fix z audytu (OB-158, OB-149, OB-147)"): observability audit 2026-11-16, PR #84, file
`context/audits/observability/2026-11-16_2147-item-chat-team-share-portal-sources.md` on branch
`docs/observability-audit-2026-11-16-chat-share-fixes` (not on `main`; read with `git show <branch>:<path>`). Scope is
exactly OB-158 (high), OB-149 (medium), OB-147 (medium); OB-148 only if it is the same fix (it is not, see below). Every
other finding of that audit stays for the periodic batch.

### Finding claims checked against the repo now (`feat/audit-fixes-ob158` at `6b052c5`, 2026-11-17)

| Finding claim | Repo now | Correction |
|---|---|---|
| **OB-158** `src/core/blogs/http.ts` `transportTags` takes `code`/`syscall` only from `levels.slice(1)`, so a raw Node error from `createGuardedFetch` (`node:http`, `code` on the top level) loses its code; `sourceCause` in `src/core/sources/operations.ts` then never yields `dns`/`tls`/`refused`/`reset` → `source_add result=temporary cause=other` | Unchanged since the audit (no commit to `http.ts`, `feed-check.ts`, `operations.ts` after `633c976`). `transportTags` = `[levels[0].name, ...levels.slice(1).flatMap(code, syscall)]`. `checkFeed` wraps as `feed request failed (<tags>)` with no `{ cause }`, so `sourceCause` sees only the wrapped message. **Re-probed in this step** (scratchpad script, stub `lookup` into the real `createGuardedFetch` → `checkFeed` → `sourceCause`, no network): `ENOTFOUND` → `feed request failed (Error) cause= other`, `EAI_AGAIN` → same. The existing test (`operations.test.ts`) only models the undici shape (`TypeError("fetch failed")` with the code on `cause`), which is why it is green | **holds**. Two more facts for the plan: (a) `transportTags` is also used by `getBounded` (blog collector and article page, `collect-blogs.ts`, `page.ts`), which run on global `fetch` (undici: top-level `TypeError` has no `code`), so reading level 0's code leaves the `fetch` CLI lines byte-identical — the plan must pin that with a test; (b) the channel path (`client.lookupChannel`, global fetch) is already undici-shaped and unaffected. Timeout already works (top-level name `AbortError`/`TimeoutError`). Related but **separate**: OB-129 (ENOTFOUND as `refused reason=host_not_found` instead of `temporary`, empty DNS answer vs SSRF refusal) is a user-facing classification change → out of scope |
| **OB-149** `ssh ad-ops status` (`deploy/ops/ad-ops-root` `portal_state`/`portal_ready`/`cmd_status`) and `scripts/prod-verify.sh` do not read the readiness `chat=`, `chat_db=`, `share_db=` lines; runbook § 16 tells the owner to check `portal_ready=yes` after adding the token, which does not depend on chat | Unchanged. `ad-ops-root` `portal_ready` parses only `ready=`, `config=invalid problems=`, `db=`; `portal_state` prints six lines (`portal`, `portal_active`, `portal_tag`, `portal_health`, `portal_ready`, `portal_problems`). `prod-verify.sh` reads `portal_ready`/`portal_problems` only. `deploy/README.md` § 16 (chat paragraph) still ends „zrestartuj jednostkę (krok 6) i sprawdź `portal_ready=yes` w `ssh ad-ops status`”. The readiness route already prints `chat=<enabled|disabled|fake>[ reason=<api_key|no_token|no_binary|error>] bin=<found|missing|unknown>`, `chat_db=<absent|ok version=v/t|word>`, `share_db=…` (`src/core/portal/readiness.ts` `chatLine`, `optionalStoreLines`), and the **wrapper** already parses them for the Friday check (`deploy/systemd/ai-digest-run.sh` `portal_ready`, line `run: mode=check … chat_db= share_db= chat_reason= chat_bin=`, alarms `chat-db`/`share-db`/`chat-config`) | **holds** for `ad-ops status`, `prod-verify.sh` and the runbook; the Friday-check half the audit's own text mentions is already done (OB-143 by chat-share-obs-fixes). Fix = new keys in `ad-ops status` from the same body (names for the plan, audit proposes `portal_chat=<mode> reason= bin=`, `portal_chat_db=`, `portal_share_db=`), parser fed by `deploy/readiness-fixtures.ts` like both existing parsers, `prod-verify.sh` rule, runbook § 16 step |
| **OB-147** after `TURN_MAX_MS` the turn logs `chat_turn=error reason=error cause=none` (same in `share.ts`: `share_generate=failed reason=error cause=none`); no test pins the cause on that path | PRs #85/#86/#87 (`5d93086`, `f54e3f8`, `1e0190b`) changed only `src/core/chat/agent.ts` `thrownCause` (class_/code_/name_/msg_ words, stderr tag) and the binary hand-over; **the timer path is unchanged**: `turn.ts` `execute` `maxTimer = setTimeout(() => end(turn, "error", "error"), TURN_MAX_MS)`; `endTurn` aborts; the adapter returns `stopped()` = `{ kind: "stopped", reason: "aborted", cause: "none" }`; `words.cause = outcome.cause ?? "none"` before the `turn.end` branch, which keeps that cause. `share.ts` identical (`maxTimer`, `words.cause = outcome.cause`). The `withDeadline` fallback (hung generator) already returns `cause: "deadline"`. `turn.test.ts` „ends a turn after TURN_MAX_MS as an error, keeping the partial text” checks status/text, not the log line | **holds** for both files. The same flaw covers the other ends we decide: `run_active` (paused) and `disconnected` (interrupted) also log `cause=none` — the audit's proposal („cause from `turn.end`: `timeout`, `run_active`, `disconnected`”) covers them in the same two lines; `stopped` (owner's Stop) is a cause too. Plan decides the exact words (fixed set, no free text; `reason=` stays `error`, because `reason` is stored in `chat.db`/`share.db` and read by the UI copy modules — changing it is out of scope) |
| **OB-148** `thrownCause` relies on SDK fields (`errorClass`, `exitCode`, `signal`) absent from `sdk.d.ts` 0.3.322; no `stderr`; proposal: a contract test with the real `query` and a fake binary (`pathToClaudeCodeExecutable`, exit 137), stderr → closed word set | Partly addressed since: `stderrTag`/`withTag` keep the `[claude-code:<tag>]` word of stderr (#85), `class_<errorClass>`, `code_E…`, `name_…`, `msg_…` fallbacks (#85/#86). Still untyped fields; still no contract test against the real SDK `query` with a fake binary (the adapter tests inject a fake `query`) | **not the same fix as OB-147** (different file, different test technique, its trigger is an SDK upgrade) → **out of scope**, stays in the periodic batch / follow-up `2026-11-15-item-chat` „SDK upgrade” |

### Migration

**None expected** (profile § 4). OB-158 changes a pure function; OB-147 changes a log word only (`reason` and the
stored `status`/`reason` columns of `chat.db`/`share.db` stay); OB-149 is shell + docs. Engine track stays `0008`,
`chat-migrations/` and `share-migrations/` stay `0001`.

### `deploy/` change and reinstall

**Yes** — `deploy/ops/ad-ops-root` (`portal_state`/`portal_ready`, new `portal_chat*` keys), its test
`deploy/ops/ad-ops.test.ts` (and the shared fixtures `deploy/readiness-fixtures.ts`), `deploy/README.md` § 16 (the
post-token check) and probably § 13/§ 16 wording for `prod-verify.sh`. `scripts/prod-verify.sh` is a local script
(no reinstall). `deploy/systemd/ai-digest-run.sh` is **not** expected to change (it already reads the lines).

- A change in `deploy/ops/` reaches the server only when the **maintainer re-runs `install-ops.sh` after the verified
  deploy** (runbook § 15) → `[human]` row below.
- **`prod-verify.sh` must tolerate an old server** whose `ad-ops-root` does not print the new keys: a missing
  `portal_chat*` line is a notice and leaves the exit code unchanged (the same rule as today's missing
  `portal_ready=`, "ad-ops-root not reinstalled yet"). It must also tolerate an **old image** (no `bin=`/`reason=`,
  no `chat_db=`/`share_db=`: fixture „old body … before OB-114”) → the keys print `unknown`, never an exit 1.
- The new `ad-ops-root` must tolerate the previous image's readiness body and vice versa (fixtures).

### Security and privacy

Only fixed words cross the boundary: the parser keeps `^[A-Za-z_]{1,32}$` words (as the wrapper does), never the
token, a path or a message. OB-158 adds only Node error `code`/`syscall` words from the top level (never the
message, which may carry the URL; `transportTags` contract). No new route, no new public path.

### `[human]` rows

- [ ] [human] After the verified deploy, re-run `deploy/ops/install-ops.sh` on the server (runbook § 15) so
  `ssh ad-ops status` prints the new `portal_chat*` keys; then `ssh ad-ops status` shows them and
  `scripts/prod-verify.sh <sha>` stops printing the "not reinstalled" notice.
- [ ] [human] When the owner adds `CLAUDE_CODE_OAUTH_TOKEN` to `portal.env` (runbook § 16): check the new
  `portal_chat=enabled … bin=found` key, not only `portal_ready=yes`.

### Open follow-ups whose `Trigger:` names this change, an audit-fix batch, OB-147/149/158 or sources/chat observability

`grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md` (2026-11-17), with the take on scope:

| Follow-up (file, entry) | Trigger | Fires? | Take |
|---|---|---|---|
| `2026-11-13-portal-login-readiness` „db-offsite-backup #4 still open” (no backup keys `backup_timer=`, `backup_ok_age=`, `pull_ok_age=` in `ssh ad-ops status`) | the next change to `cmd_status` in `deploy/ops/ad-ops-root` | **yes** if the plan edits `cmd_status` (OB-149 may touch only `portal_state`) | **Out of scope** (owner: exactly three findings; backup keys are a separate design). Re-defer with the new trigger „the periodic audit batch, or the next `cmd_status` edit after audit-fixes-ob158” in this change's follow-ups |
| `2026-11-13-portal-readiness-classify` „db-offsite-backup #4 (`cmd_status` body)” | the next edit of `cmd_status` | same as above | same entry, same take |
| `2026-11-13-portal-login-readiness` „Two readiness parsers kept in step by hand” | any change to the readiness body format in `src/app/api/health/ready` | **no** (the body format does not change) | **Constraint, in scope**: the new `ad-ops-root` parsing of `chat=`/`chat_db=`/`share_db=` is driven by `deploy/readiness-fixtures.ts`, the same fixtures the wrapper's test loops over |
| `2026-11-13-portal-readiness-classify` „OB-67 `portal_restart` skips a failed portal”, „OB-74 beyond `unsupported`” | next portal-supervision fix slice | no (this is an observability fix of three named findings, not a supervision slice) | out of scope |
| `2026-11-13-portal-readiness-classify` „Old test word `db=version_mismatch` in `scripts/prod-verify.test.ts`” | next edit of that `it.each` list | **maybe** (only if the plan edits that list for the chat rule) | ride-along allowed if that exact list is edited (one word); otherwise untouched |
| `2026-11-13-portal-readiness-classify` „Friday alarm while production runs an older image” | the next fix slice (`fix:` batch, PR #73), before S-04 | stale | already done: the wrapper prints `deploy=current\|older\|unknown` and alarms on `older` (`deploy/systemd/ai-digest-run.sh`); nothing to do |
| `2026-11-16-chat-share-obs-fixes` „Escalation for a revoked token (OB-116)” | first `chat_turn=error reason=auth` in `ssh ad-ops runs`, or a slice that edits `readiness.ts` `chatLine` again | **no** (`chatLine` is read, not edited) | out of scope |
| `2026-11-16-chat-share-obs-fixes` „Friday read of cgroup `oom_kill` (OB-113 deploy half)” | first `cause=exited_137`/`signal_SIGKILL`, or an edit of `ai-digest-run.sh` `portal_ready` | **no** (wrapper not edited) | out of scope |
| `2026-11-16-chat-share-obs-fixes` „Deferred MEDIUM/LOW audit findings” (OB-118…124, 129…134, 139…146) | periodic review of all audits, or the first slice that edits the file named in the row | **partly**: OB-120 (deadline/orphan, `turn.ts`), OB-129/OB-130 (`feed-check.ts`, `http.ts`), OB-119 (`ad-ops-root` `cmd_runs`) name files this change may edit | OB-120: its `deadline` cause part is done; the orphan-process part stays out. OB-129/OB-130: out (user-facing classification and copy, not the transport cause). OB-119: conditional ride-along only if a phase edits `cmd_runs` anyway (it should not) |
| `2026-11-16-chat-share-obs-fixes` impl-review „`turn.ts`/`share.ts` duplicate the execute/log shape” | the next slice that edits either `execute` | **yes** (OB-147 edits the `maxTimer`/`words.cause` lines of both `execute`) | **Out of scope as a refactor**: the fix is the same two-line change in both files, pinned by tests in both; a shared helper would widen the diff of an observability fix. Re-defer: „the next feature slice that edits either `execute`” |
| `2026-11-15-item-chat` F7 „`TURN_MAX_MS` only aborts; a hard deadline would close it” | SDK upgrade / S-05 | stale | done (`withDeadline` + `DEADLINE_GRACE_MS`, `cause: "deadline"`) |
| `2026-11-11-automatic-friday-run` #46 (and „the batched audit-fix slice” rows 27, 52–64), `2026-11-12-blog-post-summaries` #39, `2026-11-11-env-failures-and-unsent-week` #36/#41 | „the batched audit-fix slice” / next change to `ad-ops-root` | wording matches, but they belong to the **periodic batch**, which this owner-scoped slice is not | out of scope; untouched. If a phase edits `ad-ops-root`, research reads `automatic-friday-run` #46 to confirm it does not name `portal_state` |

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. OB-158: `transportTags` reads level 0's `code`/`syscall` (or `checkFeed` chains `{ cause }` — research picks one);
   test through the real `createGuardedFetch` with a stub `lookup` (ENOTFOUND, EAI_AGAIN) and a refused/reset
   connection where feasible; a test pinning the undici shape and the collector line unchanged.
2. OB-147: the cause word from `turn.end` in `turn.ts` and `share.ts` when our abort decides the end; tests for
   `TURN_MAX_MS` (both), `run_active`, `disconnected`, `stopped`.
3. OB-149: `ad-ops-root` new keys + fixtures-driven test; `prod-verify.sh` rule (missing key tolerated) + tests;
   runbook § 16 step and § 13 note; `AGENTS.md` Commands line for `ssh ad-ops status`.

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan`** (the skill's default). Chosen: research — fixed by the step prompt;
   also OB-149's verify rule and OB-158's fix point (tags vs `{ cause }`) need grounding. Rejected: `/10x-frame` (the
   findings are confirmed with a probe; the framing is not in doubt). Would change: none — the prompt fixed it.
2. **OB-148 excluded.** Chosen: out of scope. Rejected: folding it in. Why: the owner allows OB-148 only if it is the
   same fix; it is a different file (`agent.ts` vs `turn.ts`/`share.ts`), a different technique (real SDK `query` +
   fake binary) and half-addressed by #85/#86 (stderr tag, `class_` words). Would change: an SDK bump planned in this
   run, or research finding that the `TURN_MAX_MS` path needs `thrownCause` changes.
3. **OB-147 covers every end we decide, not only `TURN_MAX_MS`.** Chosen: the cause comes from `turn.end` for
   timeout, run-active, disconnect and Stop. Rejected: a `TURN_MAX_MS`-only word. Why: the defect is one line
   (`words.cause = outcome.cause`) shared by all four ends, and the audit's own proposal lists them. `reason=` stays
   (stored, read by the UI). Would change: research finding that a cause word for `stopped`/`disconnected` breaks a
   reader (`ad-ops-root` filter, Friday check, a test fixture).
4. **OB-149: `prod-verify.sh` tolerates an old `ad-ops-root` and an old image.** Chosen: a missing `portal_chat*` key
   or `unknown` is a notice, exit unchanged. Rejected: exit 1 on missing. Why: the deploy happens before the
   maintainer reinstalls `deploy/` (runbook § 15), so every first verify runs against the old `ad-ops-root`; a rollback
   to an older image must still verify. The rule for present keys (which chat words roll back, which are `EXTERNAL`) is
   left to research/plan, with this default: mirror the Friday check (`chat-db`/`share-db` coded words other than
   `absent`/`DB_TOO_OLD`/`ok` → image or external by the same allowlist as `db=`; `bin=missing` with a token → image,
   exit 1; `reason=api_key` → `EXTERNAL`; `no_token` → silent). Would change: the owner wanting chat out of verify
   entirely (status keys only).
5. **Backup keys in `cmd_status` (db-offsite-backup #4) re-deferred** although its trigger may fire. Why: the owner
   fixed the scope to three findings; backup keys need their own read of the backup stamps. Would change: the plan
   editing `cmd_status` heavily anyway, at which point three read-only keys might be cheap — research may reopen it.

<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: chat-share-obs-fixes

- **Plan**: context/changes/chat-share-obs-fixes/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-16
- **Verdict**: NEEDS ATTENTION (before fixes) → APPROVED after `3cc0f3b`
- **Findings**: 0 critical, 4 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | WARNING (F1, F2 fixed) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F6, F7) |
| Success Criteria | WARNING (F4, E2E flake recorded) |

## Suites (re-run by the reviewer, sandbox disabled)

| Suite | Result |
|---|---|
| lint, format:check, typegen + tsc | OK (before and after `3cc0f3b`) |
| Vitest | 113 files / 2416 before the fixes = baseline 110 / 2320 + 3 / 96; after `3cc0f3b` 113 / 2418 (+2 new cases) |
| build, `scripts/portal-local.sh smoke 3100` | OK, OK (both runs) |
| Playwright full suite | run 1: 49 passed, 1 failed, 1 did not run (F4, flake); run 2: 51 passed; run 3 (after fixes): 51 passed = baseline 47 + 4 |
| `docker build` + `scripts/image-smoke.sh ai-digest:local` | ALL PASSED (39 PASS lines; the four `(CI at ship)` image names present) |
| installer container test | ALL PASSED (incl. `PASS: systemd units installed and verified`) |
| shellcheck | clean |
| migrations | none added under `src/core/db/*migrations*` |

Image and installer ran on `27e7fb6`; `3cc0f3b` changes no `deploy/` or `scripts/` file and only an unreachable fallback string in `readiness.ts`.

## Deliberate breaks re-executed

- Chat path (the gap named by the step): `finish("paused","limit")` moved before `setPause` in `src/core/chat/turn.ts` `execute` → `turn.test.ts` „the limit pause is stored even when finishing the message throws” red; restored.
- New guard: `try` around `setPause` removed in `turn.ts` → „a failed pause write is logged and the turn still ends paused” red; restored.
- E2E Break A: `agent.ts` limit rule also pausing on `allowed_warning` → `item-chat.spec.ts` „a subscription warning does not stop the turn …” red (1 failed, 3 did not run); restored, `git diff` clean.

## Rollback safety

- Old wrapper (`git show 8603f6f:deploy/systemd/ai-digest-run.sh`) `portal_ready`: `case` globs are anchored (`db=*` cannot match `chat_db=`), no arm for `chat=`; a new body still gives `ready=yes problems=none`.
- New wrapper on an old body: `chat_db`/`share_db` `unknown`, `chat_reason=none`, `chat_bin=unknown` → no alarm (fixtures `deploy/readiness-fixtures.ts`).
- `scripts/prod-verify.sh` and `deploy/ops/ad-ops-root` unchanged. No new token in `ready=`/`problems=`.
- Secrets: every new `portalLog` line is fixed words, counts, ISO time or `describeDbError` (name + code); no address, token, question, answer or SMTP/SDK text.
- 401 → `src/lib/login-redirect.ts` `loginRedirectUrl` keeps only a same-origin path; the server re-checks with `safeNextPath` in `login/page.tsx` and `login/actions.ts`. Auth guard first in both routes and every changed Server Action.

## Findings

### F1 — A failed `setPause` write skipped finishing the row and the turn line

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/chat/turn.ts `execute` `case "limit"`; src/core/chat/share.ts `execute` `case "limit"`
- **Detail**: Phase 2 put `setPause` before `finish`/`fail`. A throw in `setPause` escaped `execute`: the message stayed `streaming` (the share `generating`) until the settle rule, and the route logged a generic `chat_turn=error` instead of `paused … limit_type=`.
- **Fix**: `setPause` in a `try` that logs `chat_db=error`; the row is always finished. Tests „a failed pause write is logged …” in `turn.test.ts` and `share.test.ts`.
- **Decision**: FIXED — 3cc0f3b

### F2 — `chatLine` fallback reported a missing binary

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/readiness.ts `chatLine`
- **Detail**: On an unexpected throw the line was `chat=disabled reason=no_token bin=missing`; the new Friday check turns `bin=missing` into a false `chat-config` alarm.
- **Fix**: `chat=disabled reason=error bin=unknown`.
- **Decision**: FIXED — 3cc0f3b

### F3 — `readSourceStates` catch could answer without a line; stale doc

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/status/sources.ts `readSourceStates`
- **Detail**: The catch relied on `withReadPass` having logged; a throw elsewhere in the pass gave `engine_error` with no line. The doc still said „The list never depends on the database”.
- **Fix**: the catch logs `engine_db=error | Name CODE` (an identical line from `withReadPass` is deduped by `portalLog`); doc rewritten.
- **Decision**: FIXED — 3cc0f3b

### F4 — E2E flake in the share copy case

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: tests/e2e/team-summary-share.spec.ts „the copy buttons put the Markdown and the Slack text on the clipboard”
- **Detail**: Failed once in three full runs: the stored draft was the manual edit followed by a whole generated note (`Share it.## Context …`). The start/delta path is untouched by this change (diff of `share-composer.tsx` covers send, autosave, preview only; `db/share.ts` only `finishSend`). Runs 2 and 3 green.
- **Fix**: recorded in `follow-ups/review-fixes.md` with a Trigger; not caused by this slice as far as the diff shows.
  - Strength: keeps the slice to its scope; the follow-up names the files.
  - Tradeoff: the flake may redden `ci-local` at ship (re-run the job).
  - Confidence: MED — cause not reproduced.
  - Blind spot: a Phase 5 composer change interacting with auto-start was not ruled out by a reproduction.
- **Decision**: DEFERRED — follow-up

### F5 — AGENTS.md journal words drifted from the code

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: AGENTS.md Team summary bullet
- **Detail**: Said `partial` carries `smtp=<code>` (only `failed`/`uncertain` do) and that every `chat_turn=` line has `cause=`.
- **Fix**: wording corrected.
- **Decision**: FIXED — 3cc0f3b

### F6 — `turn.ts`/`share.ts` duplicate the execute/log shape

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Pattern Consistency
- **Location**: src/core/chat/turn.ts, src/core/chat/share.ts `execute`, `logTurn`/`logShare`, `refuse`
- **Detail**: The `words` out-param, three catch-and-log blocks and the limit case are copied (F1's fix had to land twice).
- **Fix**: follow-up with Trigger.
- **Decision**: DEFERRED — follow-up

### F7 — Share action labels and dedup

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/items/[id]/share/actions.ts `context`; src/core/share/operations.ts `saveShareDraft`
- **Detail**: an engine-DB `readItem` failure is logged as `share_db=error`; `saveShareDraft` dedups while the action does not.
- **Fix**: follow-up with Trigger.
- **Decision**: DEFERRED — follow-up

### F8 — Partial detection needs both lists; refused lines undeduped; disabled pause copy

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/share/operations.ts `sendShare`; both route `refused()`; src/app/items/[id]/chat/status-copy.ts `pausedText`
- **Detail**: three small edges, each recorded with its Trigger.
- **Decision**: DEFERRED — follow-up

### F9 — Follow-up Trigger named a word the code never prints

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: follow-ups/review-fixes.md „Friday read of the container's cgroup `oom_kill`”
- **Detail**: Trigger said „the first `killed` cause word”; the adapter prints `exited_137`/`signal_SIGKILL`.
- **Fix**: Trigger rewritten.
- **Decision**: FIXED — docs commit of this review

## Rows

Ticked by this review: 1.4, 2.4, 3.4, 4.5, 5.4, 5.5, 6.4. Open for ship, each naming its job and line (all four image names and the ops-check name seen in this review's local image smoke and installer test): 1.5, 2.5, 3.5, 4.6 (`scripts/ci-local.sh --log <ship sha> image`), 4.7 (`--log <ship sha> ops-check`). Open `[visual]` 5.6; `[human]` 1.6, 4.8, 4.9, 5.7, 5.8.

MERGE: CLEAR — no open CRITICAL, every automated criterion met and re-run green after `3cc0f3b` (Vitest 2418, E2E 51), F4 flake recorded as a follow-up; warnings do not block.

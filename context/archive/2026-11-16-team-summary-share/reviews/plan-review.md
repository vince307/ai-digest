<!-- PLAN-REVIEW-REPORT -->
# Plan Review: team-summary-share Implementation Plan

- **Plan**: context/changes/team-summary-share/plan.md
- **Mode**: Deep (code checks done inline by the review step; no sub-agent)
- **Date**: 2026-11-16
- **Verdict**: SOUND after fixes (was REVISE)
- **Findings**: 1 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F1–F4 fixed in plan) |
| Plan Completeness | PASS |

## Grounding

13/13 paths ✓ (`src/app/items/[id]/page.tsx`, `chat/chat-pane.tsx`, `chat/actions.ts`, `api/items/[id]/chat/route.ts`,
`src/core/status/item-route.ts`, `chat/e2e-query.ts`, `chat/context.ts`, `chat/guards.test.ts`, `run-backup.test.ts`,
`deploy/ops/ad-ops.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `deploy/home/ai-digest-pull.test.ts`,
`tests/e2e/item-page.spec.ts`); symbols ✓ (`settleStale` over `readHandle`, `chatQueryFor`/`fakeAccepted`,
`CHAT_DAILY_TURNS` 30, `SNAP_FILE_RE`/`SUMS_LINE_RE` in `ai-digest-run.sh` and `ai-digest-pull.sh`, `runBackup` `chat_db=absent`,
`renameThreadAction(threadId, …)`, `itemRouteDecision` `^/items/([^/]+)/?$`, `ITEM_MISSING_PATH` `/items/missing.nf/x` not
matched by the new pattern, `isSingleAddress`, `createTransport` timeouts 30/30/60 s, `ad-ops-root` portal alternation,
`vitest.config.ts` include without `src/lib`); brief↔plan ✓; Progress↔Phase 1:1 (4+2, 4+3, 4+2, 3+2, 3+5, 2+1), no
checkbox outside Progress.

### Hard safety checks (verified in code)

- **Nothing creates `share.db` while chat is disabled**: every writer is behind `chatAvailability`, which refuses
  `disabled` first; `chatQueryFor` returns null without `CLAUDE_CODE_OAUTH_TOKEN`; the fake needs `AI_DIGEST_CHAT_FAKE=1`
  AND an engine root inside `AI_DIGEST_E2E_DIR` (`fakeAccepted`). One gap: `settleStaleShares` runs BEFORE the guard and
  is a writer — F1, fixed (existence-gated, as `settleStale` is). With that, the installed old wrapper, home pull and
  `ad-backup` never see `data/share.db` before the reinstall; `meta` content is never parsed (`grep meta` in
  `ai-digest-run.sh`, `ai-digest-pull.sh`, `ad-backup`: only file-name regexes and the presence check of `meta`), so the
  new `share_db=absent` line is harmless.
- **Previous image**: `git grep -n 'share\.db' 6f421de -- src deploy scripts` is empty; no `chat-migrations/` change,
  so `chat.db` stays at `user_version` 1.
- **No real Claude / SMTP in tests**: unit tests use a fake agent and the in-process `smtp-server`; E2E the guarded fake
  and the sink on 3103, `beforeAll` requires `chat=fake` (item-chat impl-review F3 class); default `AI_DIGEST_E2E_DIR` is a
  fresh `mkdtemp` per run, the seed also clears `share.db` for a reused one.
- **Recipients / headers**: recipients only from the request body or the owner's own sent rows, server-parsed, capped
  (10), deduped; subject CR/LF/NUL refused; one `to` list through nodemailer; CR/LF in raw recipients clarified (F6).
- **Send lock**: `draft → sending` conditional `UPDATE` with `changes === 1`; `uncertain` only with an explicit confirm;
  stale `sending` → `uncertain` (F2 makes the settle reachable without a generation); cap made atomic (F3).
- **Generation guards**: same `beginTurn`, `chatAvailability`, `childEnv`, `createChatAgent`, `withDeadline`, limit →
  `setPause`, no retry; generations counted in the 30 (F7 clarifies the count unit). No `ANTHROPIC_API_KEY` set anywhere.
- **Session**: route, page and all three actions `requireSession` first; JSON content type on the route (CSRF).
- **Readiness**: unchanged (`chat=` stays informational, no new readiness word); deploy with chat disabled creates no file.
- **Drivers / e2e lines**: all six phases carry `Driver:`, `Driver why:`, `Full e2e in phase gate:`; values right
  (yes for 1, 3, 5, 6 which touch the item page, chat route/fake, proxy and UI; no for 2 and 4, core/store/ops only, E2E
  in Phase 3/5 gates cover them). Image smoke in 1–3 (ops filter, tracing, backup list), install-ops + shellcheck in 1–2
  (the only phases changing `deploy/` scripts; Phase 5 edits only `deploy/README.md`).
- **CI-at-ship rows**: `scripts/ci-local.sh --log d5c026044ca93df304dc88fd2733186b9699bb2f image` printed
  `PASS: backup in the image: snapshot verified`, `PASS: portal starts the bundled Claude CLI under the server flags`,
  `ALL PASSED`; `… ops-check` printed `PASS: ad-ops runs through the forced command: timers unknown without systemd,
  arguments rejected`, `ALL PASSED` (observed in this step, sandbox disabled; `d5c0260` is an ancestor of `6f421de`).
- **Follow-ups with `Trigger: S-05`**: item-chat Markdown (out, re-triggered with reason: needs a client renderer), F5–F8
  (in; F6's own trigger is a `chat-migrations/0002`, included anyway), F7 pin/time helper (out, justified); phase-1-roadmap
  S-05 triggers belong to the shipped `markdown-weekly-digest` (change.md table) — accepted.
- **PRD**: FR-008 one button (auto-start on open), review/edit, mail to chosen addresses, copy MD/Slack — covered;
  FR-009 out (nice-to-have); FR-006 guardrail through the shared budget. Product values sit in `[human]` rows 4.5 and 5.7.

## Findings

### F1 — `settleStaleShares` is a writer that runs before the guard

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 2 order (`beginTurn` → `settleStaleShares` → … → `chatAvailability`); Phase 2 § 2 store contract
- **Detail**: § Critical says the first `share.db` write is `createShare` after the guard, but the operation order calls
  `settleStaleShares` (an `UPDATE`) first, and the store contract gated only „readers” on existence. Implemented over a
  write handle it would create `share.db` on every refused generation with chat disabled — the item-chat impl-review F1
  class that breaks the installed backup scripts. `chat.ts` `settleStale` uses `readHandle` (existence-gated).
- **Fix**: § Critical and the store contract now require `settleStaleShares` to be existence-gated (absent → no-op, no
  file); Phase 2 test „on an absent file nothing is created”; the Phase 3 disabled „no file” case covers it.
- **Decision**: FIXED (in plan)

### F2 — Stale `sending` settled only by a generation

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: § Critical „Send transition”; Phase 4 § 3
- **Detail**: A portal restart during `sendMail` leaves the row `sending`; `beginSend` accepts only `draft`/`uncertain`,
  and `settleStaleShares` was called only from `runShareGeneration`, so the share stays stuck unless the owner
  regenerates.
- **Fix**: `sendShare`, `saveShareDraft` and the share page loader call `settleStaleShares` first; Phase 4 test added.
- **Decision**: FIXED (in plan)

### F3 — Daily send cap checked outside the send lock

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 § 3 send order; Phase 2 § 2 `beginSend`
- **Detail**: „daily cap → `beginSend`” is check-then-act: two sends of different drafts at 9 both pass.
- **Fix**: cap count and transition in one `BEGIN IMMEDIATE` transaction; `beginSend` returns `"ok" | "busy" | "cap"`;
  Phase 2 test added.
- **Decision**: FIXED (in plan)

### F4 — Turn degrade did not name `chatAvailability`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 2; Phase 2 § 3 („an open error of either file propagates to the caller (Phase 1 degrade)”)
- **Detail**: Phase 1 degraded only `settleStale`/`readThread` in `execute`; `chatAvailability` (`countTurnsSince`, and from
  Phase 2 `countGenerationsSince` over `share.db`) can throw too, and Phase 2 relies on the Phase 1 degrade catching it.
- **Fix**: Phase 1 § 2 names `chatAvailability` among the degraded calls; test case extended.
- **Decision**: FIXED (in plan)

### F5 — A newer `share.db` takes the chat down with it

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2 § 3 budget sum
- **Detail**: Because the budget reads `share.db`, a newer `share.db` (future track, rolled back) makes chat unavailable
  on every item page (page itself fine). Acceptable and loud; recorded in `## Open Risks & Assumptions`.
- **Decision**: ACCEPTED (Known risk)

### F6 — CR/LF rule on recipients vs whitespace split

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 § 1 `parseRecipients`
- **Detail**: „split on whitespace” and „any CR/LF/NUL invalid” were ambiguous in order. Clarified: CR/LF/NUL in the raw
  text → `invalid` before splitting; split on `,`, `;`, spaces/tabs.
- **Decision**: FIXED (in plan)

### F7 — Generation count unit and phase breadth

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 § 2 `countGenerationsSince`; Phases 1, 4, 5
- **Detail**: The count unit is now explicit (every row created since, any status = one model call). Phases 1 (seven
  small items), 4 (five modules) and 5 (UI + seam sweep) are broad but each is independently green; Phase 1 names its
  split point and the `NEEDS_CONTINUATION` rule. The token-before-reinstall risk is loud (publisher refuses, alarm mail),
  not silent, and is ordered by `[human]` row 2.7.
- **Decision**: FIXED (count unit) / ACCEPTED (breadth)

VERDICT: PROCEED — approach sound and rollback-safe (own `share.db` track the previous image never opens, created only past the chat gate); one creation-order gap and three send/degrade gaps fixed in plan.md

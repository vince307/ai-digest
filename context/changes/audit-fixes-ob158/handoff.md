# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-tdd phase 2` step: Phase 2 (OB-147, the logged cause of an end we decide) is committed `ae05e4d`, rows 2.1-2.4 ticked. Do not tick 2.5 (`[reviewer]`); Phases 3-4 are untouched.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | Phase 1 `031472d`, Phase 2 `ae05e4d`, plus docs commits and this handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/chat/turn.ts`, `src/core/chat/share.ts` | `END_CAUSE` map per file; in the `turn.end` branch `words.cause = outcome.cause === "deadline" ? "deadline" : (END_CAUSE[reason] ?? "none")` |
| `src/core/chat/turn.test.ts`, `src/core/chat/share.test.ts` | new `describe("the logged cause of an end we decide (OB-147)")`: five rows each (timeout, run_active, disconnected, stopped, deadline) asserting log line, stored status/reason |
| `AGENTS.md` | one clause naming the four end causes next to `cause=deadline` |
| `context/changes/audit-fixes-ob158/plan.md` | Progress 2.1-2.4 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| RED (before the fix) | 8 failing, all assertions: `- "portal: share_generate=failed reason=error cause=timeout"` / `+ "... cause=none"` (same for run_active, disconnected, stopped in share and turn); the deadline rows passed already |
| GREEN | `src/core/chat` 214 passed |
| Break a (assignment removed) | turn 4 red, share 4 red; restored |
| Break b (map applied over deadline) | deadline row red in each file (1 each); restored |
| Break c (end cause stored as the reason) | turn 4 red, share 3 red (stored-value rows and the existing timeout/deadline rows); restored |
| Meta-check | rows drive the real `execute` with fake agents that answer the abort with `stopped` (no cause), so (a) proves the branch overrides the outcome's cause, not a stubbed log line; the run-active row uses the real marker file and poll |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK (first draft with `as const` map failed TS7053 on `ChatReason`; map typed `Record<string,string>` with `?? "none"`) |
| Vitest | 117 files / 2479 tests (baseline 117 / 2469, +0 files, +10 tests), all pass |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | OK; port 3100 free after |
| E2E | skipped (`Full e2e in phase gate: no`) |

Lessons: `context/foundation/lessons.md` absent.

## 4. Next command

`/10x-tdd audit-fixes-ob158 phase 3`

## 5. Open

- `[reviewer]` rows 1.5, 2.5 (only `words.cause` changes; no new `ChatReason`, SSE frame or `active-turn.ts` change).
- `[human]` rows 4.8, 4.9; `[reviewer] (CI at ship)` rows 3.7, 4.7; other `[reviewer]` rows 3.6, 4.6.
- `plan.md` `## Known risks` unchanged.
- Follow-ups for `follow-ups/review-fixes.md` are written in Phase 4.

## 6. Autonomous decisions

1. **Phase kept `Driver: tdd`**: implementation was absent; RED observed first. Would change: none.
2. **Map unfallbacked**: `END_CAUSE` is `Record<string,string>` with `?? "none"` because `ChatReason` has more members (`window`, `limit`, ...) than the four `end()` callers use; unreachable fallback. Would change: `end()` getting a narrower reason type.
3. **Commit set**: the four chat files and `AGENTS.md` (plus `plan.md` and this handoff in the docs commit); no unrelated dirty paths.

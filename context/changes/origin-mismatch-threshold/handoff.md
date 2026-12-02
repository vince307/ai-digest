# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-tdd` step for Phase 1 (doors): committed `dbe107e`. Phase 2 must keep configuration first in both
sign-up doors and rewrite, never delete, the two existing clause-O rows of `run-notify-failure.test.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` |
| Commits | identity, research, plan, plan review, phase 1 `dbe107e`, this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress rows remaining | 16 (`grep -c '^- \[ \]' plan.md`); rows 1.1-1.5 ticked with `dbe107e` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/tester/door.ts`, `src/core/newsletter/door.ts` | honeypot check moved before the Origin check in `handleTesterRequest` / `handleSubscribe`; `handleDoor` logs `origin cause=<originCause>` |
| `src/core/tester/door.test.ts`, `src/core/newsletter/door.test.ts` | new rows: filled honeypot x {foreign, null, absent, own} Origin -> 202 + only `reason=bot`; config beats honeypot; confirm/unsubscribe `cause=mismatch` |
| `context/changes/origin-mismatch-threshold/plan.md` | Progress 1.1-1.5 ticked |
| `context/changes/origin-mismatch-threshold/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| first RED (before any source edit) | `AssertionError: expected 403 to be 202` (honeypot rows, both doors, 3+3 rows) and `expected [ Array(1) ] to deeply equal [ Array(1) ]` (confirm/unsubscribe cause rows) |
| tester `door.test.ts` + newsletter `door.test.ts` after the change | green (80 tests with `journal-emitters-scan`) |
| break 1: Origin before honeypot in `handleTesterRequest` | 3 failed, `expected 403 to be 202` (status, not only log word); restored |
| break 2: same in `handleSubscribe` (plan-review O1) | 3 failed, `expected 403 to be 202`; restored |
| break 3: literal `"origin"` in `handleDoor` | 2 failed (confirm, unsubscribe cause rows); restored |
| meta-check | breaks 1-2 prove the order via the 202 status; break 3 proves the word per kind; the own-Origin honeypot row stays green under break 1 by design (it guards the word, not the order) |
| `pnpm lint && pnpm format:check`, typecheck | OK |
| Vitest | 246 files / 4948 tests (baseline 246 / 4936, +12 tests, 0 new files) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK |
| `pnpm exec playwright test` | 140 passed (baseline 140, +0), no retry |

## 4. Next command

`/10x-tdd origin-mismatch-threshold phase 2`

## 5. Open

- `[human]` rows 2.7 (accept clause O text, no honeypot damping on confirm/unsubscribe) and 2.8 (post-ship daily line).
- `[reviewer]` row 1.6 (anon E2E specs unchanged: true, `git diff` touches no `tests/e2e/`).
- `[human-review]` decision 2 in `plan.md` `## Autonomous decisions`.
- Phase 2 edits `deploy/systemd/ai-digest-run.sh` -> reinstall after deploy; needs Docker (sandbox disabled).

## 6. Autonomous decisions

- Manual gate, commit message, stop-after-phase decided in place: commit the four door files only, stop after phase 1.
  Would change: nothing in this run.
- Tests added inside the existing `describe` blocks; the confirm/unsubscribe row sits in the confirm describe
  (first placement hit the wrong `describe` and was moved before RED was quoted).

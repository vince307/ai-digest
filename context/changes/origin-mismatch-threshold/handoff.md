# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-tdd` step for Phase 2 (counter, threshold 3, clause O, check-mail sentence): committed `27b828e`.
Phase 3 is docs only (runbook, AGENTS.md, seam sweep); it must describe four counted doors, threshold 3, clause O at 3.

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` |
| Commits | identity, research, plan, plan review, phase 1 `dbe107e`, phase 2 `27b828e`, this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| Progress rows remaining | 10 (`grep -c '^- \[ \]' plan.md`); rows 2.1-2.6 ticked with `27b828e` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.sh` | `originMismatch` ERE (both copies) over `newsletter_(signup|confirm|unsubscribe)|tester_request`; `PORTAL_ORIGIN_MISMATCH_MAX=3` |
| `src/core/run-notify-failure.ts` | `ORIGIN_MISMATCH_MAX` (3, exported), clause O gated at it with the new DESIGN-GAP text, check mail appends `FRIDAY_SENTENCE["edition-orphaned"]` after „Powody:” |
| `journal-seam.test.ts`, `ai-digest-run.test.ts`, `run-notify-failure.test.ts` | rewritten/added rows (old clause-O rows moved to 3, "2 -> no O" and wrapper-equality row added) |
| `plan.md` | Progress 2.1-2.6 ticked |

## 3. Verification

| Command | Result |
|---|---|
| first RED (stub `ORIGIN_MISMATCH_MAX=1`, no source change) | `AssertionError: expected 'Codzienny run się wykonał i stempel l…' to contain 'co najmniej 3'`; `AssertionError: portal: newsletter_confirm=refused reason=origin cause=mismatch: expected false to be true`; `AssertionError: 1: expected 'run: mode=daily alert=yes reasons=por…' to be 'run: mode=daily alert=no'`; `expected 1 to be 3` |
| break 1: wrapper `PORTAL_ORIGIN_MISMATCH_MAX=2` | red: wrapper `AssertionError: 2: expected 'run: mode=daily alert=yes …' to be 'alert=no'` AND equality row `expected 3 to be 2`; restored |
| break 2: drop `confirm|` from wrapper ERE copy only | red: behaviour row `expected … to contain 'origin_mismatch=3'` AND containment row „the script spells the EREs of the fixtures verbatim” (not only the seam); restored |
| break 3: orphan-sentence append disabled | red: check-mail row `expected 'Kontrola: …' to be 'Kontrola: …'`; restored |
| meta-check | break 1 proves both the wrapper gate and the mail constant move together; break 2 proves the ERE copy is guarded by the containment loop, not only by the seam |
| installer test | `ALL PASSED`; shellcheck clean (rc 0) |
| lint, format:check, typecheck | OK |
| Vitest | 246 files / 4951 tests (phase-1 base 4948, +3; main baseline 4936, +15) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK |
| E2E | skipped (`Full e2e in phase gate: no`) |
| note | `run-notify-failure.test.ts` "real entry point under tsx" fails inside the sandbox only (pre-existing, green with sandbox disabled) |

## 4. Next command

`/10x-implement origin-mismatch-threshold phase 3`

## 5. Open

- `[human]` rows 2.7 (accept clause O text, no honeypot damping on confirm/unsubscribe), 2.8 (post-ship daily line).
- `[reviewer]` rows 1.6, 2.9 (CI at ship).
- `[human-review]` decision 2 in `plan.md` `## Autonomous decisions`.
- Phase 2 edits `deploy/systemd/ai-digest-run.sh` -> reinstall after deploy (`scripts/prod-reinstall-local.sh <sha>`); image affected (CLI `notify-failure`).

## 6. Autonomous decisions

- Manual gate, commit message, stop-after-phase decided in place: commit the six planned files only.
  Would change: nothing in this run.
- Test file reads the wrapper through `join(REPO, …)` (existing pattern) instead of `import.meta`.
- Clause O regex now captures any digit run and the gate is numeric `>= ORIGIN_MISMATCH_MAX`.

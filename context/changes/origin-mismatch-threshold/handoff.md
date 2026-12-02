# Handoff — `origin-mismatch-threshold` (slice fix:origin-mismatch-threshold)

Written by the `/10x-implement` step for Phase 3 (docs and seam sweep), the last phase: committed `ec8b997`. All three phases are implemented.

## 1. State

| | |
|---|---|
| Branch | `feat/origin-mismatch-threshold`, cut from `main` at `2a01213` |
| Commits | identity, research, plan, plan review, phase 1 `dbe107e`, phase 2 `27b828e`, phase 3 `ec8b997`, this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| Progress rows remaining | 7, all `[human]`/`[reviewer]` (1.6, 2.7, 2.8, 2.9, 3.4, 3.5, 3.6); automated rows all ticked |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/README.md` | § 7 (a): up to 6 alarms Sat-Thu, mailed sentence then untrue; § 16: `origin_mismatch` four doors, after the honeypot, threshold 3, clause O from 3, clause D above 0; „Publiczne drzwi”: filled `website` gives 202 also with a foreign Origin |
| `AGENTS.md` | tester-request door order (honeypot before Origin), Client errors bullet (four doors, threshold 3, clause O/D), newsletter bullet order |
| `plan.md` | Progress 3.1-3.3 ticked |

## 3. Verification

| Command | Result |
|---|---|
| seam greps | stale-copy grep over `deploy/README.md`, `AGENTS.md` for „próg 1”/„threshold 1” beside `PORTAL_ORIGIN_MISMATCH_MAX`: 0 hits; four-door list present once in each file; „próg 3”/„threshold 3” beside the constant present; over `src/` and `deploy/` no „required door(s)”, „before the honeypot”, „threshold 1”; the threshold exists only as wrapper `PORTAL_ORIGIN_MISMATCH_MAX=3` and `ORIGIN_MISMATCH_MAX` (a test keeps them equal); fixture and wrapper comments already say „four doors” |
| break: `próg 3` -> `próg 1` beside the constant in README | grep 0 -> 1 hit (red); restored, 0 hits. Meta: a line-wide grep for „próg 1” also hits `door_failed` on the same README line, so the grep pins the phrase next to the constant name |
| lint, format:check, typecheck | OK |
| Vitest | 246 files / 4951 tests (main baseline 4936, +15; phase 3 adds none) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK |
| E2E | skipped (`Full e2e in phase gate: no`) |

## 4. Next command

`/10x-impl-review origin-mismatch-threshold`

## 5. Open

- `[human]` rows 2.7 (accept clause O text, no honeypot damping on confirm/unsubscribe), 2.8 (post-ship daily line).
- `[reviewer]` rows 1.6, 2.9 (CI at ship).
- `[human-review]` decision 2 in `plan.md` `## Autonomous decisions`.
- Phase 3 touched docs only; no seam left, no follow-up file needed.
- Phase 2 edits `deploy/systemd/ai-digest-run.sh` -> reinstall after deploy (`scripts/prod-reinstall-local.sh <sha>`); image affected (CLI `notify-failure`).

## 6. Autonomous decisions

- Manual gate, commit message, stop-after-phase decided in place: commit the six planned files only.
  Would change: nothing in this run.
- Test file reads the wrapper through `join(REPO, …)` (existing pattern) instead of `import.meta`.
- Clause O regex now captures any digit run and the gate is numeric `>= ORIGIN_MISMATCH_MAX`.
- Phase 3: manual gate, commit message, epilogue decided in place; the sed for AGENTS.md failed on macOS (BSD `-i`), redone with python. Would change: nothing.

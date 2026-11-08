# Handoff — `ci-local-pending-recovery` (slice fix, non-roadmap)

Written last by the ARCHIVE + SHIP step of run `2026-11-08-pending-f01` (final pre-merge state; before it, by the
`/10x-impl-review` step: full-plan review, `MERGE: CLEAR`; one warning fixed in code (`83689e9`, untrusted lock
record), one in docs). The change is archived; PR/CI/merge/deploy are recorded in the run log. The next agent must know the gate log of the PR head now shows `scripts/ci-local.test.ts (76 tests)`,
not 72, and that the PR head needs a FULL `ci-local` run (the PR changes `scripts/ci-local.sh`; no reuse).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-pending-recovery`, cut from `main` at `858f873` |
| Commits | `cbfc493`, `0f7cc7e`, `153ea10`, `0955e53`, `5e7cd97` (Phase 1), `735d7c0`, `fc44f3d` (Phase 2), `03e778d`, `83689e9` (impl-review fix), plus the impl-review docs commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-08-pending-f01/run-log.md` |
| `change.md` status | `archived` (archive commit `chore(archive): zamknij ci-local-pending-recovery`) |
| `## Progress` rows remaining | 2.9, 2.10 `[reviewer] (CI at ship)` ticked by the ship step from the PR head's `ci-local` evidence (commit `docs(ci-local-pending-recovery): dowody z CI`); 2.11 `[human]` open — post-run checklist item, not a blocker |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | `83689e9`: lock block probes `kill -0` only for a `^[1-9][0-9]*$` holder; `recover_dead` requires the same and replaces a non-UTC `dstart` with `unknown` |
| `scripts/ci-local.test.ts` | `83689e9`: `describe("dead-run recovery")` + 4 tests (hostile start field; `it.each` negative pid / pid 0 / garbage record) |
| `deploy/README.md` | § 11 **Logi**: comma between line kinds (finding F2) |
| `context/changes/ci-local-pending-recovery/reviews/impl-review.md` | the review report, ends `MERGE: CLEAR — …` |
| `context/changes/ci-local-pending-recovery/plan.md` | rows 1.7, 2.8 ticked `— 83689e9`; Phase 2 Manual bullet for the gate log now expects 76 tests (row title unchanged) |
| `context/changes/ci-local-pending-recovery/change.md` | `status: impl_reviewed` |
| `context/changes/ci-local-pending-recovery/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 16 files / 301 passed = baseline 282 + 19 (15 phases + 4 review), +0 files |
| `pnpm build` | OK |
| `bash -n`, shellcheck v0.11.0 (`scripts/ci-local.sh scripts/ci-local/gate.sh`) | clean |
| RED of the review tests (before the fix) | 3 failed: hostile start `expected …started unknown)` received `…started 2026-01-01T00:00:00Z;$(touch${IFS}pwned)…`; negative pid and pid 0 `expected 3 to be +0`; garbage record green before and after (guard) |
| Real `scripts/ci-local.sh --no-status 03e778d…` | exit 0; `gate success 28`, `ops-check success 19`, `image success 57`; gate log `✓ scripts/ci-local.test.ts (72 tests)` |
| Real `scripts/ci-local.sh --no-status 83689e9…` | exit 0; `ad-ci: all green: gate ops-check image`; `gate success 27`, `ops-check success 21`, `image success 5`; gate log `✓ scripts/ci-local.test.ts (76 tests)`, `Tests 301 passed (301)` |
| Real lock: live holder | `ad-ci: error: another ad-ci run (pid 60042) holds …/ad-ci-local.lock`, exit 3 |
| Real takeover after `kill -9` of the holder's tree | taker: `ad-ci: removing containers left by an earlier, interrupted run`, success, exit 0, lock released |
| Real takeover, dead record's mode edited to `status` | `ad-ci: an earlier run (83689e965616-61217, started 2026-11-08T22:21:01Z) died on 83689e9…; its ci-local status may still be pending — run scripts/ci-local.sh 83689e9… with status to replace it`; exit 0, no gh call, no status posted |
| Deliberate breaks | run-id match dropped → 2 red (re-executes Phase 1 break (a)); `dstart` check muted → 1 red; liveness regex `^-?[0-9]+$` → 2 red; each restored. Meta-check: the run-id break proves the identity match, not only the `pending` state |
| Leftovers | no `ad-ci` container / `ad-ci-app:*` image / lock / process |
| E2E | none (E2E=off) |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` 2.9: `gh api repos/vince307/ai-digest/commits/<PR head>/statuses` shows a `ci-local` `pending` matching `running: gate ops-check image (run <sha12>-<pid>, start <UTC>)` and a newest `success` `gate ops-check image passed (N min)`. 2.10: `scripts/ci-local.sh --log <PR head> gate` (ANSI stripped) shows `✓ scripts/ci-local.test.ts (76 tests)`.
- `[human]` 2.11: real SIGKILL of a status-mode run on a throwaway pushed commit, then a status-mode run posts `error: interrupted (run …)` on it.
- Follow-ups in `follow-ups/review-fixes.md` (`ci-status.sh` stale-pending threshold; part (c) / TERM 143), unchanged.
- Observations F3–F6 in `reviews/impl-review.md` (accepted): early TERM posts `error` without `pending`; empty `post_err`; `"$LOCK.$$.tmp"` left on a failed `mv`; plan Known risks.

## 6. Autonomous decisions

- Review done inline instead of two subagents: diff is two code files + one runbook bullet. Would change: a larger diff.
- F1 (record validation) fixed as a WARNING because it was cheap and the step prompt names this angle; pid probe restricted to positive integers (a corrupt pid now means plain takeover, not a permanent refusal). Would change: a need to keep refusing on a corrupt record.
- Real takeover with notice: the run cannot post statuses, so the dead record's mode field was edited to `status` after a real `kill -9`; the `--no-status` taker printed the notice without any gh call. Would change: permission to post statuses on a throwaway commit (row 2.11).
- Second real ci-local run on the fix commit `83689e9` (the docs commit after it changes only `context/` and `deploy/README.md`). Row 2.10's title left as written (titles never renamed); the expected count (76) is in the plan's Phase 2 Manual bullet and here. Would change: nothing.
- Archive with the `[human]` row 2.11 open: the archive warning listed 3 pending rows (0 automated, 3 manual); chose
  `Continue archiving (Recommended)` — 2.9/2.10 are proven by the ship step's CI, 2.11 needs a real status-posting
  SIGKILL that only the maintainer may run (post-run checklist). Rejected: `Resume implementation` (nothing to
  implement). No SHA repointing: no merged implementation PR exists at archive time and the PR merges with
  `--merge`, so the Progress SHAs stay in main's history. Would change: a squash merge.
- Ship evidence (PR #15 head `a866c47`, full `ci-local` run, no reuse): statuses `2026-11-08T22:24:19Z pending running:
  gate ops-check image (run a866c4793708-66144, start 2026-11-08T22:24:18Z)` then newest `22:25:11Z success gate
  ops-check image passed (1 min)` → 2.9 ticked; gate log `✓ scripts/ci-local.test.ts (76 tests)`, `Tests 301 passed`
  → 2.10 ticked, its title corrected from 72 to 76 (the 4 impl-review tests of `83689e9`; the row says so).

# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-plan` step of run `2026-11-15-obsfix4-s04-s06-s05`. `plan.md` has 6 phases: 5 are `tdd` and 1 is `e2e`. No code has been written yet. The next agent must not let `engine_db=`/`runs_db=` flip `ready=`, and must not fail the `deploy` job itself for OB-82. The portal gate is a separate `portal` job, plus the `prod-deploy.sh` change (plan Phases 2 and 5).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | 3 on the branch after this step: identity, research and `docs(portal-audit-fixes): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 42 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-audit-fixes/plan.md` | The full plan: 6 phases, each with `Driver:`, `Driver why:` and `Full e2e in phase gate:` lines. It also has `## Autonomous decisions` and `## Progress` (42 rows). |
| `context/changes/portal-audit-fixes/plan-brief.md` | A two-page brief |
| `context/changes/portal-audit-fixes/change.md` | Frontmatter only: `status: preparing → planned` |
| `context/changes/portal-audit-fixes/handoff.md` | This file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/portal-audit-fixes` (observed) |
| `grep -c '^Driver: ' plan.md` / `'^Full e2e in phase gate'` | 6 / 6 |
| Success Criteria ↔ Progress | Checked by hand: one-to-one in every phase (P1 4+3, P2 4+2, P3 6+4, P4 4+3, P5 5+3, P6 3+1) |
| Code facts re-checked for the plan | `deploy.yml` `Verify` is a step of job `deploy`, so a separate job is needed. `prod-deploy.sh` `wait`/rollback need `conclusion == success`. `record-run` prints `failed \| describeError` (free text). The E2E seed times are relative to now. |
| CI log lines cited by `(CI at ship)` rows | Seen in `.ci-local/682c8ce32680b7497a77b9901e5f2c2fc5fcf231/`: `image.log` "PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)" and "ALL PASSED"; `ops-check.log` "PASS: systemd units installed and verified", "PASS: second run: no changes" and "ALL PASSED"; `summary` "ops-check success 23" |
| lint / typecheck / unit / build / smoke / e2e | Not run: this is a docs-only step and no code changed. The contract baseline remains the reference. |

## 4. Next command

`/10x-plan-review portal-audit-fixes`

## 5. Open

**Manual rows**
- `[human]` (4):
  - 3.9: confirm "newest sha deployed here" in place of the head of `main`.
  - 3.10: reinstall, then check that `deploy-history` exists and that the check prints `deploy=current`.
  - 4.7: check the `record=ok` lines and any lock-busy record.
  - 5.8: confirm that the first Deploy's `portal` job is green and that the new `ad-ops runs` lines appear.
- `[reviewer]`: 10 rows, of which 3 are `(CI at ship)`: 2.6, 3.8 and 5.6.
- `[visual]` (2):
  - 1.7: error page states, using a temporary throw that is never committed.
  - 4.6: a stale Piątkowy run line.

**Expected `DESIGN-GAP`s**, each added by its phase to code and to `change.md`:
- the copy of `src/app/error.tsx`/`global-error.tsx` (Phase 1);
- the stale line in `src/app/dashboard/run-summary.tsx` `RunLine` (Phase 4).

**Follow-ups**
- Fired and handled in the plan:
  - readiness-classify "Old test word `db=version_mismatch`" (Phase 2, `scripts/prod-verify.test.ts` `it.each`);
  - item-browse #8 (Phase 1);
  - portal-backup-watch #1 and #4 (Phases 3 and 5);
  - run-and-source-status #8 and portal-walking-skeleton #3 (Phase 5).
- Not fired:
  - db-offsite-backup #4: no `cmd_status` key is added;
  - OB-74: the `ready=` word set is unchanged.

**Carried risks** (plan `## Open Risks & Assumptions`):
- the `NEXT_` digest guard on `onRequestError`;
- the image-smoke root may lack `runs.db`, so Phase 2 pins the word it actually answers.

## 6. Autonomous decisions

The complex flow was decided without the AskUserQuestion interview, the complexity check or the structure approval (contract rule 1). The inputs were research plus `change.md`, and every decision is in plan `## Autonomous decisions`. In brief:

- **Merge research phases 1 and 2, giving 6 phases (5 tdd, 1 e2e).**
  - Why: the rethrow is safe only once the error boundary exists, and the contract asks for 5–6 coarse phases.
  - Would change: Phase 1 being too large for one agent. The UI files would then split out.
- **Older image: an installer-seeded `deploy-history` holding each sha once, from its first deploy.**
  - Rejected: a GitHub read on the server; a commit-time label; seeding in `write_env`, where a first rollback would become "newest".
  - This deviates from the owner's literal wording, so `[human]` row 3.9 covers it.
  - Would change: the owner allowing a server-side GitHub read.
- **The research's open questions 1–5, each settled by its recommendation:**
  - (1) quiet path = remove `portal.env`;
  - (2) lock-busy rows are shown as the latest run;
  - (3) no E2E for the error page: unit test, deliberate break and `[visual]` from a temporary throw;
  - (4) neutral Polish DESIGN-GAP copy is chosen in the plan;
  - (5) a `NEXT_` guard.
  - Would change, per question:
    - (1) a retirement procedure that keeps `portal.env`;
    - (2) a report that the dashboard confuses people;
    - (3) a deterministic product path that throws during render;
    - (4) copy from the owner;
    - (5) a doc or test showing the throws never arrive.
- **P4 replaced by readiness lines that inform only, with the alarm on Friday only. P5 implemented as a separate `portal` job plus the `prod-deploy.sh` change.**
  - Why: research § C and § F.
  - Would change: every parser and checkout understanding the words; `wait` relying on `deploy_job_ok` alone.
- **E2E phase 6 cites test-plan risk #1** ("strażnik żyje, skoro nie alarmuje") and the slug `dashboard-matches-engine`.
  - Would change: the test-plan getting a dedicated portal risk id.
- **No `plan-brief` sign-off, no clipboard copy.**
  - Why: unattended run.
  - Would change: nothing; this is how the run works.

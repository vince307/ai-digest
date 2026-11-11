# Handoff — `audit-fixes-batch` (slice fix)

Written by the `/10x-new` step of run `2026-11-11-audit-fixes-s09`. The change identity exists with a findings table
(38 rows: every finding of the three 2026-11-11 audits PR #35/#40/#43 and every follow-up whose trigger names the
batched audit-fix slice), re-checked against the code at `0eca3c0`. The next agent must not re-open the owner
decisions #14–#16 (binding scope) and must keep the live schedule safe in both deploy/reinstall orders.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-batch`, cut from `main` at `0eca3c0` |
| Commits | 1 on top of `0eca3c0`: `docs(audit-fixes-batch): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were written) |
| Roadmap | not touched: non-roadmap change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-batch/change.md` | identity; source verbatim; findings table (state + in/deferred with Triggers); scope P1–P6; deploy surface; migration note; `## Autonomous decisions` D1–D7 |
| `context/changes/audit-fixes-batch/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-batch` |
| `grep -n -i -E 'Trigger:.*(audit-fix\|batched)' context/archive/*/follow-ups/review-fixes.md` | 8 hits (automatic-friday-run #8, #13–#17; env-failures-and-unsent-week #9, #10), all in the table |
| State checks by symbol | `runTranscripts` (`unrecorded` else-branch, `settle` outside `try`, `record=failed`), `runSummarise` (loop without `try`), `sendOneWeek` (`cannot compose` → 2, `markSent` catch, restore `catch {}`), `runBuildDigest` (`already sent` for a marker), `ai-digest-run.sh` `mode_daily`/`mode_check`/`timer_line`/`mode_alert`, `ad-ops-root` `cmd_runs`, `runNotifyFailure` (no `scrubUserinfo`) — all read in this step |
| lint / typecheck / vitest / build | not run: docs-only step, no code changed (baseline on main at `0eca3c0` per contract: inherited, unverified) |

## 4. Next command

`/10x-research audit-fixes-batch`

## 5. Open

- Research questions (from change.md D4, deploy surface): how a stopped batch reaches the wrapper for #16 (distinct
  exit code vs `stopped:` line) — `run-transcripts.ts` `runTranscripts`, `run-summarise.ts` `runSummarise`,
  `run-fetch.ts`, `deploy/systemd/ai-digest-run.sh` `step`; where "last successful daily run" is read for #15
  (wrapper stamp file vs journal vs SQLite — the last implies a migration); how the new SMTP-readiness command (#14)
  behaves when the old image lacks it.
- `deploy/systemd/ai-digest-run.sh`, likely `deploy/systemd/ai-digest-check.service`, and `deploy/ops/ad-ops-root`
  change → the plan needs a `[human]` reinstall row with the exact `install-ops.sh` commands (`deploy/README.md` § 15);
  the run never installs/enables/starts units.
- Migration: not expected (change.md § Migration).
- Deferred with Triggers (to be written into this change's `follow-ups/review-fixes.md` at impl-review/archive):
  DG-1, DG-2, SE-5, PL-3, EF-3, EF-4, friday-run #12, #13 d.
- No `lessons.md` in the foundation folder (contract rule 8: nothing to apply).

## 6. Autonomous decisions

- Next step `/10x-research` instead of the skill's default `/10x-plan`: fixed by the step prompt; the change crosses
  engine, wrapper and systemd and needs a source-backed map first. Would change: none in this run.
- Scope cut (change.md D2): every open high + owner decisions #14–#16 + cheap mediums/lows in the same functions;
  deferred DG-1, DG-2, EF-3, PL-3 (medium), SE-5, EF-4 (low), #12, #13 d. Why: 5–6 coarse phases; EF-3/DG-2 are rule
  redesigns needing evidence. Would change: P1/P2 smaller than estimated (DG-1 first), or a Friday mail caused by DG-2.
- #11 in scope although its trigger is symptom-based (D3): the owner answered 5.15 and P5 rewrites `mode_check`.
  Would change: the lock wait needing an unreviewed unit change.
- SE-2 print-only, no migration (D5). Would change: the owner wanting the id stored.
- Clipboard hand-off of the skill skipped (no human; `pbcopy` is blocked by the sandbox). Would change: none.

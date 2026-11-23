# Handoff — `engine-store-faults` (slice fix:engine-store-faults, non-roadmap)

Written by the archive + PR step of run `2026-11-23-audit-fixes`: change archived (`0c5ba40`), final pre-merge state.
The next agent must not get wrong: this archived handoff is not edited after the merge; PR, CI, merge, deploy and the
`deploy/` reinstall (wrapper `ai-digest-run.sh` and `ad-ops-root` changed, runbook § 15) are recorded in
`context/runs/2026-11-23-audit-fixes/run-log.md`.

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | phases `799be5e`, `9687e76`, `137a931`; review fixes `6eaeb17`; docs commits; `0c5ba40` `chore(archive): close engine-store-faults`; this handoff; then `docs(engine-store-faults): dowody z CI` (row 3.8) |
| Pushed / PR / CI / merged / deployed | PR/CI/merge/deploy recorded in `context/runs/2026-11-23-audit-fixes/run-log.md` |
| `change.md` status | `archived` (`archived_at: 2026-11-23T18:01:20Z`) |
| `## Progress` rows remaining | `[human]` 2.6, 3.10 (post-run checklist); 3.8 ticked `— CI ci-local@c5f543d` (first ci-local on the PR head `c5f543d` green: gate, ops-check, image; ops-check log `::: shellcheck (21 files)` lists `deploy/ops/ad-ops-root` and `deploy/systemd/ai-digest-run.sh`, no SC finding, ends `ALL PASSED`; image job image-smoke `ALL PASSED`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/archive/2026-11-23-engine-store-faults/` | the change folder, moved by `git mv` (`0c5ba40`) |
| `context/archive/2026-11-23-engine-store-faults/change.md` | `status: archived`, `archived_at` |
| `context/archive/2026-11-23-engine-store-faults/handoff.md` | this file |
| `context/archive/2026-11-23-engine-store-faults/plan.md` | row 3.8 ticked `— CI ci-local@<sha>` after CI |

## 3. Verification

| Command | Result |
|---|---|
| `/10x-archive` pre-flight | no uncommitted change in the folder, nothing staged; warnings: 3 manual rows pending (2.6, 3.8, 3.10), review coverage 1, 2, 3 complete, every ticked row carries a sha; no SHA repoint (branch not merged yet) |
| roadmap lookup | `context/foundation/roadmap.md` has no item with Change ID `engine-store-faults` — checked, left untouched |
| Gate | not re-run in this step (docs only); the ship CI `scripts/ci-local.sh <head>` (jobs `gate`, `ops-check`, `image`) is the proof, result in the run log |

## 4. Next command

none — shipped

## 5. Open

- [ ] 2.6 [human]: owner accepts the advisory subject, intro and four reason sentences (`src/core/run-notify-failure.ts` `ADVISORY_INTRO`, `ADVISORY_SENTENCE`, `FRIDAY_SENTENCE`).
- [ ] 3.10 [human]: post-ship reinstall of `deploy/` (runbook § 15, done by the orchestrator after the verified deploy); after Friday 2026-11-27 `ssh ad-ops runs` shows `run: mode=friday alert=`.
- Follow-ups in `follow-ups/review-fixes.md` (OB-221 escalation, `run-settings.ts` `show` tail, BUSY `guardStore`, Friday `alert=no reasons=`), each with `Trigger:`.
- No `DESIGN-GAP`, no lessons file.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Archive despite 3 pending manual rows („Continue archiving (Recommended)”) | resume implementation | 0 automated pending; 2.6 and 3.10 are owner/post-ship rows, 3.8 is proven by the ship CI | an automated row still open |
| 2 | Archive without SHA repoint | repoint | the branch is not merged; every sha is on the branch and will reach `main` by a merge commit | a squash merge (then the run log records the merge sha) |
| 3 | Row 3.8 ticked in the archived plan after CI | leave it open | the step prompt names the ci-local `ops-check` log and `image` job as its evidence | CI red on `ops-check` or `image` |

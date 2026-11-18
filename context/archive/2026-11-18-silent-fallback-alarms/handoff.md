# Handoff — `silent-fallback-alarms` (slice fix:silent-fallback-alarms)

The implementation review of Phases 1 to 5 is done: verdict APPROVED, two cheap doc warnings fixed in `2b6a5a2`, no critical. Next is the archive; the server-side changes reach production only with the `[human]` reinstall of `deploy/` after the ship.

## 1. State

| | |
|---|---|
| Branch | `feat/silent-fallback-alarms` (main merged in at `787cc43`) |
| Commits | new, research, plan, merge, plan-review, Phases 1–5, phase handoffs, `2b6a5a2` review fixes, this review commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-18-silent-fallbacks-s09/run-log.md |
| `change.md` status | `archived` (ship step: archive, push, PR) |
| `## Progress` rows remaining | 6: 4.9 `[reviewer] (CI at ship)`; 3.6 `[visual]`; 2.7, 4.10, 4.11, 4.12 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/silent-fallback-alarms/reviews/impl-review.md` | review report (`MERGE:` line at the end) |
| `AGENTS.md`, `deploy/README.md` | `manual_path_orphan=<yes|no>`; § 17 pull sentence 30 h daily / 72 h Friday (F1, F2) |
| `deploy/ops/ad-ops-root` | `manual_path_state` comment: `orphan=yes|no` (F1) |
| `context/changes/silent-fallback-alarms/plan.md` | reviewer rows 1.5, 2.6, 3.7, 4.8, 5.5 ticked |
| `context/changes/silent-fallback-alarms/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| lint + format, typecheck | green |
| Vitest (sandbox off) | 158 files (baseline 158, +0), 3084 tests |
| build / smoke 3100 | green / `portal-local: ok` (rebuilt and smoked again after the E2E break and the fixes) |
| full Playwright | 75 passed (baseline 74, +1); ports 3100/3102/3103 free after |
| shellcheck v0.11.0 | 21 files clean; `ad-ops-root` clean again after the comment fix |
| `install-ops.test.sh` (ubuntu:24.04) | `ALL PASSED` |
| `deploy/ops/ad-ops.test.ts` after the fix | 171 passed |
| Breaks re-executed | p1 cause walk dropped → `a StoreFault logs its cause's name and code` red; p2 settings grep after the rc-1 return → `settings=too_new with exit 0 …` red; p5 `not_picked_up` back in `actionsDisabled` → `toBeEnabled` red (Received: disabled). All restored, diff empty, `.next` rebuilt clean |
| Server (read-only) | `ssh ad-ops runs`: `run: mode=check pull_ok=0h`, backup timer `enabled=enabled` (formats the daily pull check reuses); `ssh ad-ops status`: old `ad-ops-root`, no new keys yet (expected before reinstall; `prod-verify.sh` reads keys by name) |
| Migrations | none on any track |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` 4.9: `scripts/ci-local.sh --log <ship sha> ops-check` shows `::: shellcheck (21 files)` with no finding and ends `ALL PASSED`.
- `[visual]` 3.6: dashboard „Ręczny przebieg” screenshots (orphan with buttons enabled; after a second click „Czeka na serwer”).
- `[human]` 2.7 (owner confirms the daily alarm rules `pull-stamp` 30 h and the advisory stamp), 4.10 (reinstall `deploy/` per runbook § 15 and copy `deploy/home/ai-digest-pull.sh` to the home device if it differs), 4.11 (`ssh ad-ops status` shows the seven new keys), 4.12 (first daily after reinstall shows `run: mode=daily pull_ok=<N>h`).
- S-08 follow-up 7 (`context/archive/2026-11-14-manual-run-with-log/follow-ups/review-fixes.md`) stays open: with `mode_manual` newest-first the older tab is the dropped one.
- No follow-ups file needed: both warnings fixed; observations F3–F5 accepted in the report.
- No lessons file exists.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Triage path | triage now, decided in place | ask the owner | unattended run | none |
| 2 | F1 orphan word | docs say `yes|no` | add `unknown` to `manual_path_state` | code and fixtures already agree on `yes|no`; no reader needs `unknown` | a reader that must tell an unreadable spool from an empty one |
| 3 | F2 stale § 17 sentence | fixed in the review commit | follow-up | one sentence | none |
| 4 | Visual gate | warranted but light: 3.6 stays for the visual step if the orchestrator runs one | skip it | the only UI change is the enabled state of two existing buttons, already proven by two E2E tests (enabled under the orphan, disabled after the second click); no layout or copy change | a layout or copy change in `manual-run.tsx` |
| 5 | Commit messages | Polish Conventional Commits with the session line | other | contract | none |
| 6 | Archive with open Progress rows | archive now | hold the archive | 3.6 `[visual]` waived by the orchestrator (only UI change is button enablement, proven by the phase-5 E2E break); `[human]` 2.7, 4.10–4.12 and `[reviewer] (CI at ship)` 4.9 are a post-merge checklist run by the orchestrator/owner after CI, deploy and reinstall | a layout or copy change in the dashboard, or a red CI at ship |

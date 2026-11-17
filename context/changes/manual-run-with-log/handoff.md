# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-new manual-run-with-log` as a REFRESH (run 2026-11-17-landing-obs-s07-s08) after `main` was merged
into the branch (`5f16481`). The plan (reviewed 2026-11-14) still stands in shape — drift verdict **minor** — but the
next agent must not implement the plan's own `state/scheduled` marker: the wrapper already writes
`root/data/run-active` (`write_marker`) and the portal already reads it (`runActiveMarker`); see change.md
`## Plan drift after main merge` D1–D12, which plan-review must fold into `plan.md` before any code.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | 5 docs commits (`a5fd92e`…`fbcc5e7`, incl. the owner decisions 4.11 and 5.8) + the merge `5f16481` + this step's docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (kept), `updated: 2026-11-17` |
| `## Progress` rows remaining | 42 (`grep -c '^- \[ \]' plan.md`; 4.11 and 5.8 closed by the owner 2026-11-14) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/manual-run-with-log/change.md` | Refreshed in place: roadmap-claim table re-verified at `5f16481` (13 rows, 6 corrected), Migration section records the plan's no-migration decision, Feasibility re-dated, kit binding re-bound to profile § 6 (board + `theme-values.md`, `ui-literals`), follow-up takes revised, risks updated, new `## Plan drift after main merge` (D1–D12, all `minor`, plus a "still true" list), decisions 9–12 |
| `context/changes/manual-run-with-log/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/manual-run-with-log` |
| `grep -n 'write_marker\|run-active' deploy/systemd/ai-digest-run.sh` | `lock` → `write_marker` writes `$APP_DIR/root/data/run-active`; `cleanup` removes it (`MARKER_WRITTEN`) → D1 |
| `src/core/chat/guards.ts` `runActiveMarker`, `STALE_AGE_MS`, `QUIET_WINDOWS` | exported reader, no `manual` entry in the stale map → D1, D2 |
| `deploy/ops/ad-ops-root` `cmd_runs` | per-mode tails `daily:20 check:14 friday:6 backup:8 alert:6`; portal allowlist lacks `run_active=` → D3 |
| `git grep -l '"use client"' -- src/app src/components \| wc -l` | 23 → D4 |
| `scripts/ui-literals.test.ts` | forbids bracketed arbitrary values (`text-[13px]` in plan P4) → D5 |
| `src/app/dashboard/run-summary.tsx` | `Card … role="status"`, "the page's one role=status region" → D6 |
| `playwright.config.ts` projects | `engine-seed → setup → chromium → share → settings → usage`, `anon`; `tests/e2e/item-chat.spec.ts` writes `data/run-active` → D7 |
| `mode_alert` case, `ls deploy/systemd`, `install-ops.test.sh` `UNITS`, `read-only.ts` header, `run-record-run.ts` `MODES`, `runs-migrations/` | unchanged since the plan (manual unit not allowlisted; 10 units; separate test list; stale header; 4 modes; one migration) |
| `grep -rl manual src deploy scripts tests` | no S-08 code exists (only unrelated words) |
| Local gate | not run: docs-only step (baseline after S-07 from the contract, inherited, unverified) |
| Deliberate break | none: no test written |

## 4. Next command

`/10x-plan-review manual-run-with-log`

## 5. Open

- **For plan-review:** apply change.md `## Plan drift after main merge` D1–D12 to `plan.md` in place (marker reuse via
  `runActiveMarker` + `STALE_AGE_MS` `manual`; non-waiting lock keeping the sweep and `write_marker`; `cmd_runs`
  `manual:<n>` tail + `manual_request`/`run_active=` allowlist; P4 criteria for client leaves, tokens instead of
  `text-[13px]`, the `role="status"` choice, `login-redirect.ts`; own Playwright project for `manual-run.spec.ts`;
  baselines + delta and scope from `5f16481`; § 17 no longer a parking reason).
- **`[human]` checklist (Progress, unchanged):** 2.8 install `deploy/` and enable `ai-digest-manual.path`; 2.9
  `systemctl show --timestamp=unix` prints `@<epoch>`; 5.6 one live fetch and build; 5.7 refusal against a running
  timer; 5.9 test-plan refresh.
- **PROVABLE IN RUN: no** stands (units must be installed by the maintainer); the portal and the backups are live.
- **Follow-ups:** run-and-source-status #3 (in, via `run-active`) and #8 (close as done by `portal-audit-fixes`, add
  the manual tail) in `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md`; OB-119
  (`context/archive/2026-11-16-chat-share-obs-fixes/change.md`) in if `cmd_runs` is edited.

## 6. Autonomous decisions

1. **Refresh in place, status kept** (`/10x-new` would overwrite). Would change: nothing.
2. **Drift verdict `minor`, next `/10x-plan-review`.** Chosen: phases, drivers, the root/portal contract and the
   no-migration decision hold; D1 removes work rather than adding a phase. Rejected: `/10x-plan` (replan). Would change:
   plan-review finding that moving `runActiveMarker` or the E2E project chain needs a new phase or a driver change.
3. **Backup precondition treated as met** (5.14 closed in repo; backups and portal live per the maintainer's
   2026-11-14 record, not re-observed here). Would change: `backup=not-enabled` seen at ship time.
4. **Six roadmap corrections counted** (rows 2, 3, 4, 7, 11, 12; row 5 a reuse note). Would change: none.
5. **No roadmap status edit** (`/10x-new` precedent; S-08 stays `planning`). Would change: none.

# Handoff — `manual-run-with-log` (slice S-08)

Written by `/10x-plan-review manual-run-with-log` (run 2026-11-17-landing-obs-s07-s08), a fresh review after `main`
was merged as `5f16481`. Verdict **PROCEED**: change.md drift D1–D12 are folded into `plan.md`, which is now the only
input a phase agent needs. Do not build a `state/scheduled` marker and do not let `mode_manual` write
`root/data/run-active`: the scheduled run is read from the wrapper's existing marker through `runActiveMarker`, moved in
P3 to `src/core/status/run-active.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/manual-run-with-log`, cut from `main` at `f78356f`; `main` `e30c22d` merged in as `5f16481` |
| Commits | 5 docs commits + the merge `5f16481` + `6850781` (refresh) + this step's docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed`, `updated: 2026-11-17` |
| `## Progress` rows remaining | 42 (`grep -c '^- \[ \]' plan.md`; 4.11 and 5.8 closed by the owner 2026-11-14) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/manual-run-with-log/reviews/plan-review-2026-11-17.md` | New review: 6 CRITICAL, 4 WARNING, 2 OBSERVATION, all fixed or accepted; D1–D12 disposition table; follow-up table; `VERDICT: PROCEED` |
| `context/changes/manual-run-with-log/plan.md` | Edited in place: Current State re-grounded (wrapper `lock`/`write_marker`, `runActiveMarker`, per-mode `cmd_runs`, 23 client files, Playwright project chain, tokens, § 17 live); `state/scheduled` removed, `lock_nowait`, `runActiveMarker` move with `started`; P2 `cmd_runs` contract rewritten (+ OB-119, F4 `docker:` heads, follow-up closures), `portal: start … manual=`; P3 parity test moved to `src/core/manual/pickup-parity.test.ts`; P4 `text-mono`, own `role="status"`, `stale` copy, `loginRedirectUrl`, `manual-imports.test.ts`, scope from merge base, AGENTS.md list; P5 own Playwright project `manual` after `usage`; decisions 7, 9, 10 rewritten, 17–19 added; Known risks updated; Progress titles 1.4, 2.6, 2.8, 3.2, 3.3, 3.7, 4.3, 4.4, 4.6, 4.8, 4.10, 5.4 aligned |
| `context/changes/manual-run-with-log/plan-brief.md` | Five rows aligned (enabling, scheduled-run visibility, scope, phases 1 and 3) |
| `context/changes/manual-run-with-log/change.md` | Autonomous decision 13 (drift folded) |
| `context/changes/manual-run-with-log/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/manual-run-with-log` |
| `deploy/systemd/ai-digest-run.sh` `lock`, `write_marker`, `cleanup` | `lock` = `flock -w` → `die "lock busy"` + sweep + `write_marker` (`root/data/run-active`); confirms D1/D2 |
| `src/core/chat/guards.ts` `runActiveMarker`, `STALE_AGE_MS` | returns `{ mode }` only; no `manual` entry; chat copy „biegnie przebieg z harmonogramu” (`status-copy.ts`, `availability-copy.ts`) → F1 |
| `deploy/ops/ad-ops-root` `cmd_runs` | per-mode `spec` loop, `sed -nE` head allowlist without `run_active=`/`manual_request` → F2 |
| `playwright.config.ts`, `tests/e2e/item-chat.spec.ts` | `chromium → share → settings → usage`; item-chat writes `run-active` → F5 |
| `vitest.config.ts` `include` | no `tests/**` → F7 |
| `src/app/globals.css` | `--text-mono: 0.8125rem` exists → F4 fix |
| `.ci-local/e30c22d7f0eab58a52eb2412637eda68faeada11/*.log` | `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `PASS: portal engine root read-only, data writable`, `ALL PASSED`, `✓ Compiled successfully`, `Test Files 150 passed (150)` — re-cited in plan |
| Progress↔criteria script (python over plan.md) | P1 6+1, P2 5+4, P3 6+1, P4 9+3, P5 3+6 match; one `## Progress`; 0 checkboxes outside it; drivers tdd/impl/tdd/impl/e2e, e2e gate no/no/no/yes/yes |
| Local gate | not run: docs-only step (contract baseline after S-07 inherited, unverified) |
| Deliberate break | none: no test written |

## 4. Next command

`/10x-tdd manual-run-with-log phase 1`

## 5. Open

- **`[human]` checklist (Progress):** 2.8 install `deploy/` and enable `ai-digest-manual.path` (§ 17 backups on);
  2.9 `systemctl show --timestamp=unix` prints `@<epoch>`; 4.10 `[visual]` (run step); 5.6 one live fetch and build;
  5.7 refusal against a running timer; 5.9 test-plan refresh.
- **PROVABLE IN RUN: no** stands (units installed by the maintainer).
- **Follow-ups handled by the plan:** run-and-source-status #3 (P4 § 4) and #8 (P2 § 4); portal-audit-fixes F4 and
  chat-share-obs-fixes OB-119 (P2 § 4 `cmd_runs`); portal-backup-watch #4 (P2 § 4, closed in substance). Deferred:
  filters-prompts-model #13 (fix lives in `src/app/settings/settings-props.ts`).
- **Risks:** chat stays available during a manual run (plan decision 9); the portal can write the `run-active` it
  reads (display only); backups not re-observed in this step (check `backup=` at ship).
- **New copy:** `stale` refusal „żądanie czekało zbyt długo na serwer” (P4 `manual-copy.ts`), riding on the owner's
  4.11 acceptance of DESIGN-GAP 1.

## 6. Autonomous decisions

1. **Manual run does not write `run-active`** (overrides change.md D1's suggestion). Why: chat copy names a scheduled
   run, `fetch`/`build-digest` make no Claude call, no new stale entry. Rejected: `lock()` for `manual`. Would change:
   the owner wanting chat paused during manual runs.
2. **No `QUIET_WINDOWS` pre-disable in the portal** (D2 optional). Why: a second copy of the window rule; root's
   `schedule-soon` refusal shows the reason. Would change: owner finding the refusal round-trip annoying.
3. **Five phases kept, drivers unchanged.** Why: every drift is a substitution inside a phase; the `runActiveMarker`
   move fits P3 (led by its new `started` case). Rejected: a sixth phase for the move. Would change: P3's agent
   running out of budget.
4. **Own Playwright project `manual` after `usage`** (D7). Why: the repo's pattern for state-mutating specs; avoids
   item-chat's marker. Would change: none.
5. **Parity test in `src/core/manual/`, not `tests/e2e/support/`.** Why: Vitest's `include` and Playwright's default
   `testMatch`. Would change: `vitest.config.ts` gaining `tests/**`.
6. **portal-audit-fixes F4 taken** (fixed `docker:` heads). Why: its trigger fires on this `cmd_runs` edit and the fix
   is one sed branch plus two cases. Would change: the maintainer needing the text after the head in `ssh ad-ops runs`.
7. **No readiness line; `manual=<mounted|absent>` on `portal: start`** (D11). Why: three readiness parsers untouched.
   Would change: the maintainer wanting the state in `ssh ad-ops status`.
8. **Triage in place, no AskUserQuestion** (contract rule 1): every CRITICAL fixed, every WARNING obvious and fixed,
   O2 accepted as a Known risk. Would change: none.

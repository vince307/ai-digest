# Handoff — `run-and-source-status` (slice S-02)

Written by the `/10x-plan-review` step of run `2026-11-13-obsfix3-s02`. Verdict PROCEED; `plan.md` was corrected in
place (P1 now runs the full E2E, the seed file is `tests/e2e/engine.seed.ts`, the record call is fully bounded and
prints `record_exit=`). The next agent must not let the portal open `ai-digest.db` or `runs.db` through
`openDatabase`, and P1's gate includes `pnpm exec playwright test` because `login.ts` backs the route gate.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status`, cut from `main` at `c1409ce` |
| Commits | `1f38a43`, `e5e5a6d`, `a0742d1`, `c5ab86e`, `db3b0c1` (earlier steps), `4721ad3` (plan review), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 48 (`grep -c '^- \[ \]' plan.md`), unchanged count; row 1.5 now reads "including e2e" |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/run-and-source-status/reviews/plan-review.md` | review report: 2 critical (fixed), 4 warnings (2 fixed, 2 accepted into Known risks), 3 observations; answers to (a)–(d); ends `VERDICT: PROCEED` |
| `context/changes/run-and-source-status/plan.md` | edits: P1 `Full e2e in phase gate: yes` + `Full e2e why:`, P1 criterion/row 1.5 "including e2e"; Critical Implementation Details: bounded record call (`timeout 2` rm, `timeout --kill-after=3 12` run, `timeout 3` rm on 124/137), no `die` inside, line `record_exit=`; E2E seed file `engine.seed.ts`; P1 § 2 reuse of `migrationCount`/`coded`; P3 test contract `record_exit=`; P5 § 3 seed root guard and project match; 5.11 (c) text states the uid-1000 blast radius; new `## Known risks` |
| `context/changes/run-and-source-status/change.md` | `status: plan_reviewed` |
| `context/changes/run-and-source-status/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/run-and-source-status` |
| `scripts/ci-local.sh --log 029dd7e762c24359024d337bf7472e0ed74887b8 image` (sandbox disabled) | `PASS: portal opens portal.db in the image (user_version 1)`, `PASS: portal healthy under the server flags`, `ALL PASSED` |
| same, `gate` | ` Test Files  66 passed (66)` (ANSI colour codes in the log; regex `Test Files .*passed` matches) |
| same, `ops-check` | `PASS: systemd units installed and verified`, `ALL PASSED` |
| Code checks (grep/read) | store symbols, `cli.ts` unknown command → exit 2, `Dockerfile` `USER node` and `COPY src/core`, `playwright.config.ts` `setup` `testMatch: /.*\.setup\.ts/`, `ai-digest-run.sh` `step` post-timeout rm, `mode_check` 560 s comment, `TimeoutStartSec=10min`, runbook § 17 restore stops the portal |
| `grep -c '^Driver: '` / `'^Full e2e in phase gate: '` in `plan.md` | 6 / 6 (P1 yes, P2–P4 no, P5–P6 yes) |
| Lint / typecheck / Vitest / build / smoke / E2E | not run: docs-only step, no product code changed |

## 4. Next command

`/10x-tdd run-and-source-status phase 1`

## 5. Open

- Phases: 1 engine read layer (tdd, **e2e yes**) · 2 runs track (tdd, no) · 3 `record-run` + wrapper (tdd, no) · 4
  portal mount, image smoke, runbook (impl, no) · 5 dashboard + E2E engine seed + seam sweep (impl, yes) · 6
  `dashboard-matches-engine` specs (e2e, yes).
- Known risks (plan `## Known risks`): rw `data/` blast radius (same uid 1000) → owner row 5.11 (c); check budget 580
  of 600 s, timeout = false alarm via `ai-digest-alert@`; exact engine version gate → unavailable after a future
  0009 deploy until the next run; bind mount pins `data/` (restore stops the portal first).
- Observations for implementers: P1 is the largest phase (`engineDbPath` across `run-*.ts` is the droppable part);
  P6 `responseEnd < 1000 ms` should measure a warm navigation.
- Manual rows (post-run human checklist): 4.9, 4.10, 4.11, 5.10, 5.11, 6.6; visual 5.9; reviewer 1.6, 2.7, 3.6,
  4.7/4.8 (CI at ship, lines seen in `029dd7e…` logs), 5.12, 6.5.
- DESIGN-GAPs 1–8 copy fixed in plan P5 § 2; follow-ups to be filed in P4 (`follow-ups/review-fixes.md`).

## 6. Autonomous decisions

1. **PROCEED, not RETHINK.** The approach (separate `runs.db` track, read-only opener, wrapper writer via engine
   command, rw `data/` mount) holds against the code; defects were local. Would change: native-Linux evidence that the
   nested `:ro`/rw mount fails (then RETHINK the mount).
2. **P1 `Full e2e: yes`.** `login.ts` `hasSession` runs in the proxy for every route; changing its handle lifetime is
   a route change. Rejected: `no` (unit tests cover the handle, but not a cached handle across real requests). Would
   change: P1 dropping follow-up #6.
3. **Seed file renamed `engine.seed.ts`** instead of narrowing `setup`'s `testMatch` (a recorded field the plan keeps
   untouched). Would change: `/10x-e2e-setup` re-recording the projects.
4. **Keep the rw `data/` mount, surface the blast radius to the owner** (no workable narrower mount: `-shm`-only does
   not exist, a different uid breaks the engine on a portal-created `-shm`, a snapshot is stale). Would change: owner
   refusing it on row 5.11 (c) (then an engine-written snapshot file).
5. **Record call bound tightened to 2 + 12(+3) + 3 s and line `record_exit=`.** Keeps the 20 s / 580 s numbers the
   plan already states. Would change: a measured cold `record-run` above ~10 s in the image smoke.
6. **Version-gate and restore issues accepted as Known risks, not fixed** (no engine migration in this slice; restore
   already stops the portal). Would change: a slice adding engine migration 0009.

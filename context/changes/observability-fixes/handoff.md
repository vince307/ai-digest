# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-tdd observability-fixes phase 5` step of run `2026-11-10-s03-s04`. Phase 5 is committed (`58af5e0`, driver `tdd`, no redirect). The next agent must not get wrong: `deploy/ops/ad-deploy.test.ts` spawns `ad-deploy-root` which calls `mktemp`, so it fails inside the Bash sandbox (`mkdtemp ... Operation not permitted`) and passes with the sandbox disabled.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | Phase 5 `58af5e0` on top of the Phase 4 handoff, plus this docs commit (Progress shas + handoff) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | not touched by this step (`plan_reviewed`) |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-deploy-root` | `die <msg> [reason]` sets `REASON` (token, lock, login, pull, missing, label, smoke-node, smoke-docker; `fail_usage` sets usage); EXIT trap audits `result exit=$rc reason=${REASON:-none} ...`; `first_line` (first line, token stripped, 200 chars); login/pull capture `2>&1` and append the cause; `smoke` splits docker-level failure (125/126/127 or `docker:` prefix) from node's; `prune` warns per failed `rm`/`ls` and audits `prune_failed tag=`; `cmd_status` untouched |
| `deploy/ops/ad-deploy.test.ts` | docker stub gains `STUB_LOGIN_ERR` (with `@TOKEN@` placeholder replaced by the stdin token), `STUB_PULL_ERR`, `STUB_SMOKE1_ERR`, `STUB_RM_EXIT`; new describe "ad-deploy-root diagnostics" (8 cases incl. 3 `it.each` reasons) |
| `context/changes/observability-fixes/plan.md` | rows 5.1-5.6 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| RED (tests only), sandbox disabled | 9 failed in `deploy/ops/ad-deploy.test.ts`; first: `AssertionError: expected 'AUDIT: deploy 0123456789abcdef0123456…' to contain 'registry login failed: unauthorized: …'` (received `ad-deploy: registry login failed`); also pull cause, `smoke: docker run failed (exit 125)`, prune warning |
| GREEN `vitest run deploy/ops/ad-deploy.test.ts` | 45 passed (36 before) |
| Break (a) no token strip in `first_line` | red: the login case; restored. Meta-check: the stub echoes the token into its error text via `@TOKEN@`, so the strip is what is tested |
| Break (b) docker-level condition replaced by `false` (125 reported as better-sqlite3) | red: the smoke-docker case; restored. (A first attempt with a mistyped pattern changed nothing and stayed green; redone with the exact text) |
| Break (c) `reason=` dropped from the trap | red: 8 cases; restored |
| install-ops container test (`docker run ... ubuntu:24.04 bash install-ops.test.sh`) | `ALL PASSED` |
| shellcheck (AGENTS.md command) | exit 0, no output |
| `pnpm lint` / `next typegen && tsc --noEmit` / `pnpm build` | clean / clean / OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 33 files (baseline 33, +0); 629 tests (Phase 4 handoff 620, +9; main 577) |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd observability-fixes phase 6`

## 5. Open

- **`[reviewer]` rows** 1.5, 2.6, 2.7, 3.5, 4.6, 5.7 unticked (5.7: ops-check log at ship has the ad-deploy token PASS line and `ALL PASSED`).
- **`[human]` rows**: 5.8 reinstall `deploy/ops/` with `install-ops.sh` as root after the merge, then read one `journalctl -t ad-deploy` line for `reason=`; 6.11 first live `scripts/prod-drift.sh`; 6.12 C3 threshold; 6.13 T-3 egress proof at S-07; 6.14 confirm the summarise rate-limit stop.
- Local image tag `ai-digest:of-p2` can be removed.
- Docs owed to Phase 6: `AGENTS.md` lines for `fetch`, `transcripts`, `summarise`; `scripts/ci-local.sh` header comment ("typegen + tsc", error-before-pending post, `$LOCK.orphan`); `deploy/README.md` § 11; and a mention of `reason=` in the `ad-deploy` audit line (§ 13) if it describes the line.
- Phase 6 is the largest; plan Known risks pre-decide the cut (commit 6.1-6.4, then `NEEDS_CONTINUATION` for 6.5-6.8).

## 6. Autonomous decisions

- **Reason for the second smoke (usage check) failure is `smoke-node`**: the plan lists no separate reason for it; it is an image-level failure, not a docker one. Would change: wanting a distinct `smoke-usage`.
- **Token kept until after pull** so `first_line` strips it from both login and pull text; cleared right after. Would change: nothing.
- **`prune` restructured**: `image ls` output is captured (stderr dropped into a warning on failure) and iterated from a here-string instead of a process substitution, so an `ls` failure is visible (`audit prune_failed tag=none`). Exit codes unchanged.
- **Tests need a real tmp dir**: the root script's `mktemp` fails in the Bash sandbox; all runs of this file used the sandbox disabled.
- **Manual gate, commit message, unrelated dirty paths, mixed-phase question**: decided in place (planned set only, `feat(...)` title as production script code dominates, stop after the phase).

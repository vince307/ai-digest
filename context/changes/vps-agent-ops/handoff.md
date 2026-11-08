# Handoff — `vps-agent-ops` (slice fix:vps-agent-ops)

The `/10x-tdd` step wrote this. Phase 1 (ops scripts) is implemented test-first and committed as `0287db7`. Two things the next agent must not get wrong:
- `ad-ops-root` in dry-run mode prints `DRY:` lines to fd 3 and still executes through `run`; only read-only commands may go through `run` (today only `docker image inspect`). `AD_OPS_TEST_PATH` prepends stubs to PATH in dry-run only.
- The gate now runs 225 tests in 15 files (baseline 192/13 + 33/2).

## 1. State

| | |
|---|---|
| Branch | `feat/vps-agent-ops` |
| Commits | plan-review commits, `0287db7` Phase 1, and this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is not set by this step (left as `plan_reviewed`) |
| `## Progress` rows remaining | Phase 1 rows 1.1–1.8 ticked with sha; 1.9 `[reviewer]` left; Phases 2–4 untouched |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-ops`, `deploy/ops/ad-ops-root` | shim and root allowlist script (755) |
| `scripts/prod-common.sh`, `scripts/prod-current-sha.sh` | Mac-side helpers (current-sha 755) |
| `deploy/ops/ad-ops.test.ts`, `scripts/prod-current-sha.test.ts` | 25 + 8 tests |
| `vitest.config.ts` | `include` widened, `testTimeout: 30_000` |
| `context/changes/vps-agent-ops/plan.md` | rows 1.1–1.8 ticked |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs `exit 99`) | `deploy/ops/ad-ops.test.ts > ad-ops-root > unknown command and extra args exit 2`: `AssertionError: expected 99 to be 2`; 33 of 33 failed on assertions |
| GREEN | `vitest run deploy scripts`: 33 passed |
| Break 1: allowed regex widened with `;` | red: `ad-ops shim > rejects semicolon with exit 2, no sudo, and logs it` (1 failed, 24 passed); restored |
| Break 2: `ops_or_exit` exits 4 on `rc != 0` | red: `prod-current-sha.sh > exits 1 on a remote failure (rc 1)` (1 failed, 7 passed); restored |
| Meta-check | tests spawn the real files under `deploy/ops/` and `scripts/`, not copies; break 2 proves the 255-only rule, not just non-zero |
| `bash -n` on 4 scripts | exit 0 |
| shellcheck (koalaman/shellcheck:stable, Docker) | clean after fixing SC2154 (`rc=0` before the trap) |
| `git diff --stat main -- src` | empty |
| Local gate | `pnpm lint` OK; typegen + tsc OK (env casts fixed); Vitest 225 passed in 15 files (baseline 192/13 + 33/2); `pnpm build` OK |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Docker | allowed; sandbox disabled for Vitest, git and Docker |

## 4. Next command

`/10x-implement vps-agent-ops phase 2`

## 5. Open

- Row 1.9 `[reviewer]`: escalation review of `ad-ops-root` is not mine.
- Phase 2 container test must prove `env_reset` removes `AD_OPS_DRY_RUN`, `AD_OPS_APP_DIR` and `AD_OPS_TEST_PATH` for `ad-ops`.
- Phases 2–3: Docker denial rule and pinned values (yt-dlp sha256, action shas) as in the plan.
- `change.md` status not touched by this step.

## 6. Autonomous decisions

- **Mixed phase.** Chosen: TDD the scripts; vitest config and file modes done inline. Driver stays `tdd`. Inline part: `vitest.config.ts`.
- **Commit set.** Chosen: planned files only; sha marks in a follow-up docs commit. Message taken as proposed (Polish).
- **Stop after this phase.** Chosen: no next-phase question; the orchestrator dispatches Phase 2.
- **Dry-run runs read-only commands.** Chosen: `run` prints `DRY:` and still executes, so the `image_present` yes/no branch is testable with a docker stub. Rejected: skipping execution (the `no` branch could not be tested). Would change it: any non-read-only command added to `run`.
- **`AD_OPS_TEST_PATH`.** Chosen: honoured only when `AD_OPS_DRY_RUN=1`, because the script fixes PATH. Would change it: Phase 2 showing sudo does not strip these variables.
- **Test of non-root exit 1** is skipped in effect when the suite itself runs as uid 0.

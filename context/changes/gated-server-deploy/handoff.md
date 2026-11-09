# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-tdd gated-server-deploy phase 4` step of run `2026-11-09-f02-f03`. All four phases are committed (phase 4: `ab68f8e`) and `change.md` is `implemented`; the `[reviewer]` and `[human]` rows are open on purpose. The next agent must not dispatch any workflow, write secrets/variables or touch the server; at archive F-02 becomes `in-progress`, never `done` (plan "Archive handling (roadmap)").

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | phase 1 `ec24695`, phase 2 `c2caa11`, phase 3 `1ccb45a` + fix `0cdc41f`, phase 4 `ab68f8e`, plus docs commits (handoff/SHA) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` = 18 after this step: `[reviewer]` 1.6, 2.7, 3.7, 3.8, 4.8 and `[human]` 4.9-4.17 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `scripts/prod-verify.sh` | `prod-verify.sh <40-hex sha>`: `ops_or_exit status`, requires `app_tag=<sha>` and `image_present=yes`; exit 0/1/2/4 |
| `scripts/prod-verify.test.ts` | stubbed `AD_OPS_SSH` tests (10 cases, `describe("prod-verify.sh")`) |
| `deploy/README.md` | new § 13 (how it works, gate, trust model, 8 maintainer steps); §§ 1, 6, 9, 10 and the intro updated, stale F-02 wording removed |
| `AGENTS.md` | `deploy.yml`, `image.yml` as fallback, `prod-verify.sh`, actionlint command, gate sentence, shellcheck list (already had the ad-deploy files) |
| `scripts/image-smoke.sh` | header comment only |
| `context/changes/gated-server-deploy/follow-ups/review-fixes.md` | 4 follow-ups, each with `Trigger:` |
| `plan.md`, `change.md`, `handoff.md` | rows 4.1-4.7 ticked with `ab68f8e`; status `implemented`; this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| RED (stub `prod-verify.sh` = `exit 0`) | 9 of 10 failed on assertions; first: `AssertionError: expected +0 to be 1 // Object.is equality` (mismatch case) |
| GREEN | `prod-verify.test.ts` 10 passed |
| Break: drop `|| "$present" != "yes"` from the compare | red: `prod-verify.sh > exits 1 when the image is absent`, `expected +0 to be 1`; restored (`cmp` identical), 10 passed. Meta-check: only that one test goes red; the tag-mismatch test stays green, so the break isolates the `image_present` check and nothing else (the stub controls both fields independently) |
| `validate-rule-files.sh` | PASS (11 rule files, 95 paths, 0 missing) |
| shellcheck over the tracked set | rc 0; the set is 12 files after the commit (11 before) |
| actionlint (`rhysd/actionlint:1.7.7`, whole repo) | rc 0 |
| `pnpm lint` / typegen + `tsc` / `pnpm build` | OK / OK / OK |
| `vitest run --passWithNoTests` | 22 files / 395 tests passed (baseline 19 / 336; cumulative +3 files / +59 tests; this phase +1 file / +10 tests) |
| Seam sweep greps | `rg "until F-02\|unreachable now\|kept until F-02\|only GHCR path until F-02" deploy scripts .github AGENTS.md` prints nothing; all six secret/variable names appear in README § 13; 4 `Trigger:` lines |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Server contact | none |

## 4. Next command

`/10x-impl-review gated-server-deploy`

## 5. Open

- **Profile change:** (not applied; `autonomous-run.md` untouched) `DEPLOY_CMD` none (the merge sha's `ci-local` success fires `Deploy`); `DEPLOY_WATCH_CMD` = `gh run list --workflow Deploy --limit 10 --json databaseId,headSha,event,status,conclusion` then `gh run watch <id> --exit-status` for the run with `headSha == {sha}`; `PROD_VERIFY_CMD` = `scripts/prod-verify.sh {sha}`; `PROD_ROLLBACK_CMD` = `gh workflow run Deploy --ref main -f sha={prev_sha}`; § 5 "Image workflow" row becomes fallback only. Apply through `/10x-autonomous-run --setup` after the first real deploy.
- **`[reviewer]` rows** 1.6, 2.7, 3.7, 3.8 (3.8: shellcheck now prints 12 files, log must show `::: actionlint` after `::: shellcheck (12 files)`), 4.8.
- **`[human]` rows 4.9-4.17** (mirror `deploy/README.md` § 13): package Actions access; Tailscale OAuth client + secrets; deploy key + `DEPLOY_SSH_KEY`/`DEPLOY_KNOWN_HOSTS`/`DEPLOY_HOST`; re-install ops as root; `DEPLOY_ENABLED=true`; first real deploy + `prod-verify.sh`; rollback drill; revoke PAT, apply Profile change, F-02 `done` via `/10x-roadmap`; confirm the deviations (two jobs, `ad-deploy` account, `Image` kept, dispatch needs `ci-local` success).
- **Archive handling:** at archive F-02 `in-progress` in both roadmap places, Backlog note per plan; close `2026-11-08-vps-agent-ops` #3/#4 and `2026-11-07-first-video-fetch` "better-sqlite3 prebuild" follow-ups with a pointer here.
- Seam-sweep findings: (1) the plan's literal hardening grep matches only `ad-ops-root` and `image-smoke.sh`; `ad-deploy-root` writes the same flags as a bash array with a quoted `--tmpfs` value plus `--rm --pull never --network none --memory 512m`, so the string differs in form not substance (left as is). (2) `audit`, `cmd_status`, `read_tag`, `run`, `usage`, `fail_usage` exist in both root scripts: deliberate, they are standalone files installed to `/usr/local/sbin` and cannot source each other. (3) `AD_DEPLOY_*` hook names (`DRY_RUN`, `APP_DIR`, `TEST_PATH`) and `deploy.env` keys (`APP_TAG`, `PREV_TAG`) agree across script, tests and README. (4) README § 13 step 3 omits `from=` on the deploy key (runner address is ephemeral) and relies on the Tailscale ACL for `tag:ci`; reviewer should confirm that is acceptable.
- Not proven statically: actionlint does not check `status` event payload property names (held by the exact-string YAML test); GHCR login with the job token off-runner and `sudo` stdin on the server's exact build (Known risks in plan.md).
- Follow-ups: `context/changes/gated-server-deploy/follow-ups/review-fixes.md`.

## 6. Autonomous decisions

- **No `AskUserQuestion`.** Manual gate, how-to-proceed, commit message and dirty-path prompts decided in place: planned set only, Polish message, stop after the phase. Would change: an interactive session.
- **Driver stays `tdd`** (mixed phase: prod-verify.sh TDD'd, docs inline); no redirect, the script did not exist. RED via a stub script so failures are assertions.
- **prod-verify contract extras**: extra argument and uppercase/short/non-hex argument all exit 2; success prints `prod-verify: ok <sha>` on stdout, mismatch prints the observed values on stderr. Would change: a caller that needs different output.
- **README § 13 step 3 without `from=`** (see §5). Would change: a fixed Tailscale egress address for the runner.
- **Plan's hardening-string check** treated as satisfied for `ad-deploy-root` by equivalence (see §5), not by grep. Would change: a requirement for a literally identical string, which needs a shared helper the installed files cannot have.
- **Ticking**: rows 4.1-4.7 verified this step and ticked in the docs commit with `ab68f8e`; reviewer/human rows left. Row 4.4 "12 files" verified on the tracked set after the commit.

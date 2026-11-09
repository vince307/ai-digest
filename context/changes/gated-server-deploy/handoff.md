# Handoff — `gated-server-deploy` (slice F-02)

Written by the `/10x-tdd gated-server-deploy phase 3` step of run `2026-11-09-f02-f03`. Phase 3 is committed (`1ccb45a`, fix `0cdc41f`): workflow `Deploy` with the `DEPLOY_ENABLED` gate, its static YAML proof and actionlint in the local CI. The next agent must still not dispatch any workflow, write secrets/variables or touch the server; every server step is a `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/gated-server-deploy`, cut from `main` at `8951b9a` |
| Commits | phase 1 `ec24695`, phase 2 `c2caa11`, phase 3 `1ccb45a` + fix `0cdc41f`, plus docs commits (handoff/SHA) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; 2.5 and 3.1-3.6 ticked this step; 1.6, 2.7, 3.7, 3.8 are `[reviewer]`; Phase 4 untouched |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `.github/workflows/deploy.yml` | workflow `Deploy`: `status` + dispatch, both jobs gated by `vars.DEPLOY_ENABLED == 'true'`, concurrency key, pinned actions, token over stdin |
| `scripts/deploy-workflow.test.ts` | static proof (`describe` blocks: triggers and top level, gate, supply chain and secrets, build) |
| `.github/workflows/image.yml` | job `image` removed, revision label on `publish`, actionlint step in `ops-check`, header comment |
| `scripts/ci-local.sh`, `scripts/ci-local.test.ts` | `ACTIONLINT_IMAGE`, step `::: actionlint` (workflow files named from the commit's tree), test `runs actionlint on the tree after shellcheck and before the installer test` |
| `context/changes/gated-server-deploy/plan.md` | Progress rows ticked |
| `context/changes/gated-server-deploy/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/gated-server-deploy` |
| `validate-rule-files.sh` | PASS (contract fix worked); row 2.5 ticked with `c2caa11` |
| RED (stub `deploy.yml` with only `name: Deploy`) | 15 of 15 new tests failed; first assertion: `AssertionError: expected undefined to deeply equal { contents: 'read' }` (top-level permissions). ci-local actionlint test red with the script unchanged: `AssertionError: expected '' to match /run --rm --name ad-ci-[0-9a-f]{…/tree:\/repo:ro ...` |
| GREEN | `deploy-workflow.test.ts` 15 passed; `ci-local.test.ts` 77 passed |
| actionlint (`docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint:1.7.7`, sandbox off) | rc 0, no output (ci.yml, deploy.yml, image.yml) |
| ci-local `ops-check` run locally on `0cdc41f` (`scripts/ci-local.sh --no-status --jobs ops-check <sha>`, Docker) | rc 0; log: `::: shellcheck (11 files)`, `::: actionlint` listing `.github/workflows/ci.yml`, `deploy.yml`, `image.yml`, `::: installer test`, the three ad-deploy PASS lines, `ALL PASSED` |
| REAL BUG found by that run | first try (`1ccb45a`) failed: the ci-local tree is a `git archive` without `.git`, so actionlint said `no project was found in any parent directories of "/repo"`. Stub-based tests could not see it. Fixed in `0cdc41f`: workflow files are passed by name, test updated to commit a workflow and expect the file argument |
| Break (a) drop `vars.DEPLOY_ENABLED == 'true' &&` from `deploy` `if` | YAML test red (`expected false to be true`); actionlint stays green (rc 0). Meta-check: the gate is a policy only the test holds, so (a) proves the test, not actionlint |
| Break (b) `echo ${{ secrets.GITHUB_TOKEN }} \| ssh` in the deploy run | red: `not to contain '${{'` and the printf-pipe regex |
| Break (c1) `github.event.sate` in the build `if` | actionlint rc 0, no output: actionlint does not type-check `status` event payload properties (recorded). Meta-check variant (c2) `needs.build.outputs.skp` in the deploy `if` | actionlint red: `property "skp" is not defined in object type {sha: string; skip: string}`; YAML test not involved |
| Break (d) fixed `group: deploy` | red: `expected 'deploy' to be '${{ (github.event_name == ...` |
| All breaks restored | `cmp` against the saved copy: identical |
| `rg "gh workflow run|gh secret|gh variable" scripts deploy .github` | only documentation/comment lines (image.yml, ci.yml, deploy/README.md) |
| `pnpm lint` / typegen + `tsc` / `pnpm build` | OK / OK / OK |
| `vitest run --passWithNoTests` | 21 files / 385 tests passed (baseline 19 / 336; phase 1 +1 / +33; phase 2 +0 / +0; this phase +1 / +16: 15 in deploy-workflow.test.ts, 1 in ci-local.test.ts) |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd gated-server-deploy phase 4`

## 5. Open

- **Rows 1.6, 2.7, 3.7, 3.8 `[reviewer]`** left. 3.8: shellcheck prints 11 files now (the plan said 12; `scripts/prod-verify.sh` from Phase 4 makes it 12, so the 12 check holds only after Phase 4). Log must show `::: actionlint` after `::: shellcheck (N files)`.
- Phase 4 notes: `Deploy` verifies with `ssh ad-deploy status` (needs `app_tag=$SHA`, `image_present=yes`); secrets used: `TS_OAUTH_CLIENT_ID`, `TS_OAUTH_SECRET`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`; variable `DEPLOY_ENABLED`; ssh user `ad-deploy`; Tailscale tag `tag:ci`. Runbook § 13 and the `[human]` checklist (rows 4.9-4.17) still to write; README line 17/91/218 still describe `Image` as the only GHCR path (docs seam sweep, row 4.2).
- Not proven statically: actionlint does not check `status` event payload property names, so the `github.event.context/state/sha` spelling is held only by the exact-string YAML test.
- Earlier open items still hold: Profile change proposal, archive rule (F-02 -> `in-progress`), Known risks, follow-ups (see plan.md).

## 6. Autonomous decisions

- **No `AskUserQuestion`.** Manual gate, commit message and "next phase" prompts decided in place: commit the planned set only, Polish messages, stop after the phase. Would change: an interactive session.
- **Driver stays `tdd`**; no redirect (the implementation did not exist). The mixed phase (workflow + `Image` edits + `ci-local.sh`) is TDD for the YAML and ci-local test, inline for the `image.yml` edits.
- **RED via a stub `deploy.yml`** (`name: Deploy` only) so failures are assertions, not a missing file.
- **actionlint gets the workflow files by name** in `ci-local.sh` (not the plan's no-argument form), because the tree is a git archive without `.git`; empty list prints `no workflow files in <sha>` and skips. `image.yml` keeps the plan's no-argument form (a real checkout has `.git`). Would change: ci-local copying a `.git` into the tree.
- **Test split of the fix**: the extra commit `0cdc41f` is a `fix` (no amend, per contract).
- **SHA ticking**: rows ticked in a separate docs commit with this handoff; 2.5 ticked with `c2caa11` as instructed.
- **Verify step** greps `app_tag=$SHA` and `image_present=yes` from `ad-deploy status`; the `uses:` of tailscale carries no version comment beyond "pinned by commit sha".

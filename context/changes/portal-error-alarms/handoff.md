# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-23-audit-fixes-2`. Phase 1 is committed (`d77d3ca`): the image copies all of `src/`, carries a release identity (`AI_DIGEST_BUILD_SHA`) and logs it. Phase 2 (server channel and lines) must not get wrong: `src/core/portal/release.ts` (`serverBuild`, `tagWord`, `buildWord`) is the one place that reads the build words; the raw client value never reaches a line; Phase 2 changes routes, so its gate runs the full E2E.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | 5 + this handoff docs commit: change identity, research, plan, plan review, `d77d3ca` Phase 1 |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | Phase 1: 1.7 `[reviewer]` only; Phases 2–6 untouched |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `Dockerfile` | `portal-build`: `COPY src ./src`; `ARG AI_DIGEST_BUILD_SHA=""` + `ENV NEXT_PUBLIC_AI_DIGEST_BUILD` right before `next build`; `runtime`: `ARG` + `ENV AI_DIGEST_BUILD_SHA` after the last `COPY` |
| `scripts/dockerfile-copies.test.ts` | guard: every `src/` entry copied, `.dockerignore` excludes none, build-arg contract |
| `src/core/portal/release.ts` + `release.test.ts` | `serverBuild`, `tagWord`, `buildWord` |
| `src/core/portal/startup.ts` + test | `portal: start config=<ok|invalid> build=<12 hex|none>` |
| `scripts/ci-local.sh`, `scripts/prod-deploy-local.sh`, `.github/workflows/deploy.yml`, `image.yml` | pass the sha as the build arg (rows in `ci-local.test.ts`, `prod-deploy-local.test.ts`, `deploy-workflow.test.ts`) |
| `scripts/image-smoke.sh` | `PASS: portal bundle carries the client error reporter`, `PASS: build id <12 hex|none> in env and start line` |
| `context/changes/portal-error-alarms/plan.md` | rows 1.1–1.6 ticked with `d77d3ca` |

## 3. Verification

| Command / check | Result |
|---|---|
| RED (observed, new rows against stubs / old Dockerfile) | `AssertionError: expected [ 'instrumentation-client.ts' ] to deeply equal []` (dockerfile-copies); `expected 'none' to be 'same'` (release stub); `expected "vi.fn()" to be called with arguments` (start line); builder rows: `expected 'undefined' to contain 'AI_DIGEST_BUILD_SHA=${{ steps.sha.outputs.sha }}'`, `ci-local` buildx line `toEqual` mismatch, `prod-deploy-local` log lacks `--build-arg` |
| GREEN / full Vitest (sandbox disabled) | 185 files / 3478 tests passed = baseline 183 / 3451 + 2 files / +27 tests |
| Deliberate breaks | (a) six `COPY src/…` lines restored: red `expected [ 'instrumentation-client.ts' ] to deeply equal []`; (b) `--build-arg` dropped from `prod-deploy-local.sh`: builder row red; (c) hex ERE made case-insensitive: red `expected '0B9E…' to be null` and `expected '0B9E7D6C5A43' to be 'other'`. Restored, green. Meta-check: (a) reads the real `Dockerfile`, `.dockerignore` and `readdirSync("src")`, so it guards the next new entry; (b) asserts the argv the docker stub logged; (c) the privacy row alone would not catch case, the uppercase rows do |
| Image without the arg (`docker build --platform linux/amd64 -t ai-digest:local .`) + `scripts/image-smoke.sh ai-digest:local` | `PASS: portal bundle carries the client error reporter`, `PASS: build id none in env and start line`, `ALL PASSED` |
| Image with `--build-arg AI_DIGEST_BUILD_SHA=0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e` + smoke | `PASS: portal bundle carries the client error reporter`, `PASS: build id 0b9e7d6c5a43 in env and start line`, `ALL PASSED`; the arg image removed |
| lint, format:check, typegen, tsc | clean |
| shellcheck (AGENTS.md file set), actionlint (3 workflows) | clean (`SHELLCHECK_OK`, `ACTIONLINT_OK`) |
| Import guard | `src/core/manual/status.ts` only |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | build ok; smoke `portal-local: ok` |
| E2E | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd portal-error-alarms phase 2`

## 5. Open

- Manual: 1.7 `[reviewer]` (impl-review builds without the arg, runs the smoke; the `aa58b2d` image must FAIL the reporter line). Rows 2.7, 3.6, 5.11, 5.12, 6.4 `[reviewer]`; 4.6–4.8 `[visual]`; 4.5, 5.9, 5.10, 5.13, 5.14, 5.15 `[human]`, as in plan-review handoff.
- Nothing in the client reads `NEXT_PUBLIC_AI_DIGEST_BUILD` yet (Phase 3); `buildWord` has no caller yet (Phase 2).
- Known risks F6, F7, F9 of `plan.md` stand; follow-ups to write in Phase 5 unchanged.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill gates (manual confirmation, how to proceed, commit message, dirty paths) | commit the planned set of Phase 1 by path, stop after the phase | AskUserQuestion | contract rule 1 | — |
| 2 | Driver | stays `tdd` (no redirect): none of the pieces existed | `tdd → impl` | the Dockerfile guard, release reader, start word and builder rows were all absent and went red first | — |
| 3 | RED for `release.ts` | stub with wrong values so rows fail on assertions | missing-module red | contract: the failing assertion, not a missing import | — |
| 4 | Smoke start-line check | grep `config=invalid build=<word>` (the smoke portal has no config) | `config=ok` | the smoke runs the portal without the six mail variables | the smoke gaining a full config |
| 5 | Previous-spec 1.4 shellcheck/actionlint | run via Docker, sandbox disabled | skip | plan row | — |

# Handoff — `first-video-fetch-review` (slice non-roadmap fix)

Written by the `/10x-tdd` step for Phase 3, the last phase. Phase 3 is committed (`5208aa2`) and green; `change.md` is `implemented`. The one thing the next agent must not get wrong: the manual rows 3.10 `[reviewer]`, 3.11 and 3.12 `[human]` are still open, and no spawned test may ever read the repo `.env` or `data/`.

## 1. State

| | |
|---|---|
| Branch | `feat/first-video-fetch-review`, cut from `main` at `e73e5a8` |
| Commits | plan-review state, `c5a2796` (p1), `dd5bd06` (p2), `5208aa2` (p3) and docs commits |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 3 (`grep -c '^- \[ \]' plan.md`): 3.10 `[reviewer]`, 3.11 `[human]`, 3.12 `[human]`; rows 3.1–3.9 ticked with `5208aa2` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/paths.ts` | `resolveRoot(env, moduleUrl)`: `AI_DIGEST_ROOT` (trimmed, resolved) or the repo root |
| `src/core/cli.ts` | unknown command checked first, then `resolveRoot(process.env)`, `loadEnvFile(join(root, ".env"))` ignoring only `ENOENT`, `defaultRunFetchDeps(root)` |
| `src/core/run-fetch.ts` | `RunFetchDeps.cwd` renamed `root`; `defaultRunFetchDeps(root)` |
| `src/core/paths.test.ts` | 4 `resolveRoot` tests |
| `src/core/run-fetch.test.ts` | `childEnv(root)` (key removed, `AI_DIGEST_ROOT` set); describe "from a foreign working directory" with 2 spawned tests; in-process deps use `root` |
| `.env.example`, `AGENTS.md` | name `AI_DIGEST_ROOT`; `paths.ts` in the `src/core/` list; fetch works from any directory |
| `context/changes/first-video-fetch-review/follow-ups/review-fixes.md` | 3 follow-ups, each with `Trigger:` |
| `plan.md`, `change.md`, `handoff.md` | rows 3.1–3.9 ticked; status implemented; this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/first-video-fetch-review` |
| First RED (sandbox disabled) | 6 failures, all assertions: `AssertionError: expected '' to be '/srv/digest-root'` (stub `resolveRoot` returning `""`); foreign-cwd tests `AssertionError: expected 'ENOENT: no such file or directory, op…' to contain '/var/folders/…'` (the cwd `sources.yaml` was read, not the root's) |
| GREEN / REFACTOR | `paths.ts`, `cli.ts`, `run-fetch.ts` edits; `cwd` to `root` rename; default root via `resolve(fileURLToPath(...))`; no further refactor |
| `pnpm lint` / `tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 113 tests in 9 files (baseline 85, after p2 107, +6 in this phase) |
| `validate-rule-files.sh` | PASS, missing: 0 |
| E2E | Skipped: E2E=off, `Full e2e in phase gate: no` |
| Deliberate break 1 | `cli.ts` `process.loadEnvFile()` with no path: 1 red (`expected 'YOUTUBE_API_KEY is missing or empty; …' to contain '<root>/data'`), restored |
| Deliberate break 2 | `runFetch` joins `sources.yaml` onto `process.cwd()`: 6 red (4 in-process tests read the repo `sources.yaml`: `expected '7/7 channels ok…' to be '2/2…'`, plus both foreign-cwd tests), restored. The override was never broken. |
| Meta-check | Under break 1 the child's cwd is a temporary directory with no `.env`, so the red proves the root `.env` supplied the key (the key check was passed only via the root file). Break 2 runs the in-process tests against the repo `sources.yaml` with the fake transport and a temporary `data/`, so nothing real was fetched or written; it also turns in-process tests red, not only the spawned one. |
| Isolation | every `spawnSync` uses `childEnv(`; `data/ai-digest.db` mtime 1794016131 before and after. `pnpm run fetch` never run. |
| Seam sweep | greps: no `process.cwd` outside `paths`/tests, no `lengthOf` in `collect.ts`, no cwd/"unknown id"/empty-uploads comments left; no duplicated helper or unused export found |
| Hooks | No hook complaints |

## 4. Next command

`/10x-impl-review first-video-fetch-review`

## 5. Open

- `plan.md` `## Known risks` 1–3 stay open, confirmed by row 3.12.
- Manual rows: 3.10 `[reviewer]` live fetch on a temporary root from `/` (recipe in the plan), 3.11 `[human]` drop `cd` from the cron line after merge, 3.12 `[human]` confirm deletion and malformed-date decisions.
- Follow-ups in `follow-ups/review-fixes.md`: zero-upload channel answering 404 (`listUploads`), S-05 `seen_at` re-entry and stuck premiere (FR-013), cron `cd` (F-02).
- Run Vitest and `git commit` with the Bash sandbox disabled.

## 6. Autonomous decisions

- **Mixed phase.** TDD for `resolveRoot` and the spawned tests; `.env.example`, `AGENTS.md` and follow-ups written inline after GREEN; phase keeps `Driver: tdd`.
- **RED staging.** A stub `resolveRoot` returning `""` and the `cwd` field kept until GREEN, so the quoted RED is an assertion, not a missing module or a TypeError; the `cwd` to `root` rename landed with GREEN.
- **Safety first.** `childEnv(root)` was changed before any new test ran, so every spawn had the key removed and a temporary root.
- **Commit.** `fix(first-video-fetch-review): zakotwicz ścieżki silnika w katalogu głównym repo (p3)`, staged by path; Progress shas in a follow-up docs commit.
- **Status.** `implemented` despite 3 open manual rows, as the step prompt instructs.
- **Lessons file.** Absent; nothing applied.

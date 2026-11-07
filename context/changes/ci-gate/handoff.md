# Handoff — `ci-gate` (slice non-roadmap, carved out of F-02)

Written by the `/10x-new ci-gate` step of run `2026-11-07-ci-gate`. The change folder exists with a verified claims table; nothing is researched or planned yet. Do not touch deployment, the server, roadmap F-02 status or the standing merge authorisation in profile § 5: they are out of scope.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-gate`, cut from `main` at `e73e5a8` |
| Commits | 1 on top of `main`: `docs(ci-gate): tożsamość zmiany (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a: no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-gate/change.md` | Identity, verbatim source, claim/repo/correction table, PRD and test-plan gates touched, follow-ups, autonomous decisions |
| `context/changes/ci-gate/handoff.md` | This file |

## 3. Verification

Observed in this step on `feat/ci-gate` at `e73e5a8`, `YOUTUBE_API_KEY` unset, Bash sandbox disabled:

| Command | Result |
|---|---|
| `pnpm lint` | OK (baseline OK, no delta) |
| `pnpm exec tsc --noEmit --pretty false` | OK (baseline OK, no delta) |
| `node_modules/.bin/vitest run --passWithNoTests` | 85 tests in 8 files passed (baseline 85 / 8, +0) |
| `pnpm build` | OK (baseline OK, no delta); fetches Google Fonts (`next/font/google` in `src/app/layout.tsx`) |
| `ls .github` | absent |

No code changed, so no deliberate break applies.

## 4. Next command

`/10x-research ci-gate`

## 5. Open

- Research questions: `pnpm/action-setup` (or corepack) support for `packageManager: pnpm@12.18.0`; pinning Node 22 (nothing in the repo pins it; `better-sqlite3@13.0.3` needs `>=22`) — `.nvmrc`/`engines` or workflow-only; `next build` network need for `next/font/google`; `better-sqlite3` prebuild load on `ubuntu-latest`; pnpm store caching; job naming for `CI_JOBS`.
- Docs that go stale when CI lands: `AGENTS.md` "No CI workflow exists yet"; profile § 5 "CI" row and `CI_WORKFLOW` note; test-plan § 4 "Provider/platform" row and § 5 "Where" column (owned by `/10x-test-plan --refresh`, not this change).
- Follow-up `context/archive/2026-11-07-first-video-fetch/follow-ups/review-fixes.md` "Confirm the server's `better-sqlite3` prebuild" (Trigger: F-02): stays open, deploy half.
- PR #5 (`feat/first-video-fetch-review`) is unmerged; this change must not depend on it.
- ARTIFACT GAP: only one archived change on `main`; the second is in PR #5.

## 6. Autonomous decisions

See `context/changes/ci-gate/change.md` `## Autonomous decisions`. In short: next step `/10x-research` (prompt-fixed; would change: nothing in this run); no roadmap edits (would change: maintainer runs `/10x-roadmap`); profile § 5 edits limited to `CI_JOBS` and the `CI_WORKFLOW` note (would change: maintainer widens the authorisation); plan against `main`, not PR #5 (would change: PR #5 altering a gate command or Node requirement); `better-sqlite3` follow-up left open (would change: F-01 reporting a linux x64 glibc VPS on Node 22); English artifact, no clipboard (would change: attended run).

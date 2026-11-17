# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-plan` step: `plan.md` (3 phases: tdd → impl → e2e) and `plan-brief.md` are on disk, `change.md`
is `planned`; no code yet. The next agent must not get wrong: Phase 2 must change, in ONE commit with the proxy wiring,
every assertion of the old `/` → `/login` redirect (`tests/e2e/auth.setup.ts`, `run-and-source-status.anon.spec.ts`,
`portal-boundary.anon.spec.ts`, `scripts/portal-local.sh`, `scripts/image-smoke.sh`) and run the image smoke locally.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | 3 on top of `2f44d88`: change identity, research, `docs(portal-landing-page): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (via `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`): Phase 1 4, Phase 2 13, Phase 3 4 |
| Working tree | clean after the commit (four files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-landing-page/plan.md` | full plan: 3 phases with Driver lines, success criteria, `## Autonomous decisions`, `## Progress` |
| `context/changes/portal-landing-page/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/portal-landing-page/change.md` | frontmatter `status: preparing → planned` (helper) |
| `context/changes/portal-landing-page/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-landing-page` |
| `test -f context/foundation/lessons.md` | absent; no lesson applies |
| `metadata-guard.mjs inspect … --roadmap …` | roadmap exists; no item with Change ID `portal-landing-page` (grep) → roadmap untouched |
| `metadata-guard.mjs mark-planned` | `{"changed":true}`; `status: planned` |
| `grep -n '^Driver\|^Full e2e' plan.md` | P1 `tdd` / `no`; P2 `impl` / `yes`; P3 `e2e` / `yes` |
| Success Criteria ↔ Progress | one-to-one: P1 3+1, P2 6+7, P3 3+1 (21 rows, all `[ ]`) |
| `grep "portal / redirects to /login" .ci-local/*/image.log` | seen in `.ci-local/d2dbe605485e668c382ae8c23d383c4ac4ccf30c/image.log` with `PASS: portal /login renders the login screen` and `ALL PASSED` (main `2f44d88` summary: `reused d2dbe60… same tree`) — cited by row 2.12 |
| Gate suites (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step. Baseline on main `2f44d88` (contract, inherited, unverified): unit 114 files / 2441 tests, e2e 51 passed |

No deliberate break: nothing testable was changed.

## 4. Next command

`/10x-plan-review portal-landing-page`

## 5. Open

- Cache-Control of a logged-out `/` is measured in Phase 2 (`plan.md` § Critical Implementation Details); the rule is
  fixed: `private, no-store` on the rewrite in `src/proxy.ts` `proxy` only if `public`/`s-maxage` appears; smoke pins it.
- Rewrite non-re-entry is inferred from `resolve-routes.js` `resolveRoutes`; Phase 2 E2E (`auth.setup.ts`) proves it.
- `scripts/image-smoke.sh` runs only in the `ci-local` `image` job → Phase 2 builds the image and runs it locally
  (sandbox disabled); row 2.12 `[reviewer] (CI at ship)`.
- Human checklist (manual Progress rows): `[human]` 2.8 amend `prd-v2.md` FR-001 / § Access Control Changes via
  `/10x-prd`; `[human]` 2.9 accept landing copy and layout (DESIGN-GAP); `[visual]` 2.13 landing logged out light +
  dark, signed-in `/` dashboard light + dark, 1280 and ~400 px; `[reviewer]` 1.4, 2.7, 2.10, 2.11, 2.12, 3.4.
- DESIGN-GAP: no landing view on the board or in `designs/docs/SCREENS.md` (comment lands in `src/app/landing/page.tsx`).
- Possible follow-up from Phase 2's seam sweep: stale lines in skill-owned foundation docs go to
  `follow-ups/review-fixes.md` with a `Trigger:` line.

## 6. Autonomous decisions

1. **Ship against `prd-v2.md` FR-001's literal text** (owner decision 2026-11-16 is newer). Rejected: waiting for or
   hand-editing the PRD. Would change: owner saying the landing waits for `/10x-prd`. → `[human]` row 2.8.
2. **Accept DESIGN-GAP copy/layout provisionally** (`/login` frame, `change.md`-sourced lines only). Rejected: invented
   copy, `AppShell`. Would change: owner copy or a board view. → `[human]` row 2.9.
3. **Internal path `/landing`; signed-in direct visit renders it** (research Open Question 2). Rejected: 404 branch;
   `_` private folder (not routable). Would change: owner wanting it hidden from the owner too.
4. **Cache-Control: measure, set `private, no-store` only when needed, smoke pins absence** (Open Question 1). Would
   change: a CDN in front of the portal.
5. **`auth.setup.ts` clicks through „Zaloguj”** (Open Question 3, research recommendation). Would change: setup flakiness.
6. **Three phases tdd → impl → e2e, Phase 1 unwired**; seam sweep in Phase 2 (last impl). Rejected: separate docs
   phase. Would change: plan review judging Phase 1 too small (merge into Phase 2).
7. **Skill's interactive steps skipped** (complexity confirmation, questions, phase approval, clipboard): unattended
   run, answers from research, `change.md` and the step prompt. Roadmap sync skipped (no matching Change ID).

# Handoff — `ci-gate` (slice non-roadmap, carved out of F-02)

Written by the `/10x-implement ci-gate phase 1` step of run `2026-11-07-ci-gate`. Phase 1 is committed (`d3c87c7`): workflow `CI`, `.nvmrc`, and the gate-command change. The one thing the next agent must not miss: **the typecheck gate command is now `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`** (profile § 2, `GATE_TYPECHECK`); Phase 2 runs it and must not widen the standing authorisation.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-gate`, cut from `main` at `e73e5a8` |
| Commits | 6 on top of `main`: identity, research, plan, plan review, `feat(ci-gate): … (p1)` (`d3c87c7`), this handoff/sha docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 10 (`grep -c '^- \[ \]' plan.md`): Phase 1: 1 manual (1.9 `[reviewer]`, ticked at ship); Phase 2: 8 automated + 1 manual |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `.github/workflows/ci.yml` | Workflow `CI`, job `gate` (no `name:`, no matrix); PR + push to main; sha-grouped concurrency per plan F1; steps lint, typecheck, test, build |
| `.nvmrc` | `22` |
| `context/foundation/autonomous-run.md` | § 2 typecheck row = new command, plus one sentence on typegen / `TS2304 LayoutProps` |
| `context/foundation/autonomous-run.env` | `GATE_TYPECHECK` = new command |
| `context/changes/ci-gate/plan.md` | rows 1.1–1.8 ticked with ` — d3c87c7` |
| `context/changes/ci-gate/change.md` | `status: implementing` |
| `context/changes/ci-gate/handoff.md` | This file |

## 3. Verification

Observed in this step. E2E skipped (profile E2E=off; phase says `Full e2e in phase gate: no`).

| Command | Result |
|---|---|
| `gh api repos/<action>/contents/action.yml?ref=<major>` (sandbox disabled) | checkout@v7 inputs include `fetch-depth`, `persist-credentials` etc.; setup-node@v7 inputs include `node-version-file` and `cache`; pnpm/action-setup@v6 inputs `version`, `dest`, `cache`, `standalone`. Used `with:` keys: `node-version-file`, `cache` only: both exist (1.2). Tags resolve: checkout v7 `3d3c42e`, setup-node v7 `949feb2`, pnpm/action-setup v6 `f53f522` |
| actionlint 1.7.12 (darwin_arm64, downloaded to `$TMPDIR/al`, `shasum -a 256 -c` OK, not in repo) on `ci.yml` | exit 0, no output (1.1) |
| `source autonomous-run.env`; `grep -cF "run: $GATE_*"` | 1 each for LINT, TYPECHECK, UNIT, BUILD; `^name: CI$` and `^  gate:$` match; no `matrix`, no job `name:` (1.3); `.md` § 2 row grep = 1 (1.4) |
| Fresh clone (`git clone` of this repo into `mktemp -d`, uncommitted files copied in, `pnpm install --frozen-lockfile`, `YOUTUBE_API_KEY` unset) | lint 0; typegen+tsc 0; Vitest `8 passed` files, `Tests 85 passed (85)` (baseline 85, +0); build 0; `git status --porcelain` showed only the copied uncommitted phase files, no generated residue (1.5) |
| Deliberate break A (fresh clone, no `.next/`, no `next-env.d.ts`): old `pnpm exec tsc --noEmit --pretty false` | red: `src/app/layout.tsx(20,50): error TS2304: Cannot find name 'LayoutProps'`; the new command exits 0 |
| Deliberate break B: scratch copy with `pull_requests:` | actionlint exit 1: `unknown Webhook event "pull_requests"`; the real file restored/untouched, exit 0 |
| Meta-check | A: install was identical in both runs, so typegen is what fixes a fresh checkout. B: proves actionlint reads the file and event names; `with:` input names stay covered only by the `action.yml` cross-check above (actionlint 1.7.12 predates v7 inputs) (1.6) |
| `git diff --stat main -- src` | empty (1.7) |
| Local gate in the main checkout: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled); `pnpm build` | all green; Vitest 8 files, 85 tests (baseline 85, +0) (1.8) |

## 4. Next command

`/10x-implement ci-gate phase 2`

## 5. Open

- Gate-command change: the run contract's typecheck line must read `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` from now on (orchestrator, gates.md implement row).
- Human checklist: 1.9 `[reviewer] (CI at ship)` — workflow `CI` job `gate` `success` on the PR head, ANSI-stripped log matches `Tests\s+[0-9]+ passed` at baseline + delta (85 + 0 unless PR #5 merged first); 2.9 `[human]` — widen the standing authorisation in profile § 5 or not, after the first green `CI` on `main`.
- Known risk (plan F4): a Linux-only dependency build script missing from `pnpm-workspace.yaml` `allowBuilds` would show only in CI's install step; the fresh-clone proof ran on macOS.
- Phase 2 writes `context/changes/ci-gate/follow-ups/review-fixes.md` (4 entries, per plan Phase 2 change 3).
- Carried: follow-up "Confirm the server's `better-sqlite3` prebuild" (Trigger: F-02) stays open; PR #5 unmerged.
- ARTIFACT GAP (carried): only one archived change on `main`; the second is in PR #5.

## 6. Autonomous decisions

- **Exec mode: implemented in this context** (skill's `(Recommended)` was delegation). Why: two small config files, no code worth a sub-agent. Would change: a larger phase.
- **Commit message approved as proposed**, subject `feat(ci-gate): workflow CI i typecheck działający na świeżym checkoucie (p1)`. Manual-verification gate skipped: the only manual row (1.9) is `[reviewer]`, owned by ship.
- **Sha in rows via a follow-up docs commit** (the phase commit cannot contain its own sha). Would change: nothing.
- **Fresh-clone proof copied uncommitted files into a clone** (clone of the local repo has only committed state). Why: plan says copy in the phase's uncommitted files. Would change: proving after the commit with a worktree.
- **Action identifiers verified live** (see § 3); no `with:` input beyond `node-version-file` and `cache` is used.

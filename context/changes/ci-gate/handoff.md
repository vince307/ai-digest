# Handoff — `ci-gate` (slice non-roadmap, carved out of F-02)

Written by the `/10x-research ci-gate` step of run `2026-11-07-ci-gate`. Research is complete; no workflow or product file exists yet. The one thing the plan must not miss: on a fresh checkout `tsc --noEmit` fails (`TS2304 LayoutProps`) until `pnpm exec next typegen` runs, so the CI needs a typegen step before typecheck.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-gate`, cut from `main` at `e73e5a8` |
| Commits | 2 on top of `main`: `docs(ci-gate): tożsamość zmiany (autonomous run)`, `docs(ci-gate): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a: no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-gate/research.md` | Workflow shape, action versions with sources, `CI_WORKFLOW`/`CI_JOBS` derivation, one-job weighing, runner needs, actionlint proof method, proposed phases |
| `context/changes/ci-gate/change.md` | Frontmatter only: `status: new → preparing` |
| `context/changes/ci-gate/handoff.md` | This file |

Scratch only (session scratchpad, not in the repo): a fresh clone `fresh-ci/`, `actionlint-dl/actionlint` 1.7.12 (checksum verified), draft workflows `wf/` (good) and `wf-broken/`.

## 3. Verification

Observed in this step (Bash sandbox disabled for pnpm, gh, docker):

| Command | Result |
|---|---|
| Fresh clone of `feat/ci-gate` at `2ea46ae`, `pnpm install --frozen-lockfile` | OK, pnpm v12.18.0 |
| fresh clone: `pnpm exec tsc --noEmit --pretty false` before any Next command | **exit 2**, `src/app/layout.tsx` `TS2304: Cannot find name 'LayoutProps'` |
| fresh clone: `pnpm exec next typegen`, then tsc | typegen OK; tsc exit 0 |
| fresh clone: `pnpm lint` | exit 0 |
| fresh clone: `vitest run --passWithNoTests`, `YOUTUBE_API_KEY` unset | 85 tests in 8 files passed (baseline 85 / 8, +0) |
| fresh clone: `pnpm build` | OK (~5 s); tree clean afterwards |
| `docker run --platform linux/amd64 node:22` loading `better-sqlite3` | `v22.23.4 linux x64 {"v":"3.53.4"}` |
| `actionlint` 1.7.12 on the recommended draft | exit 0 |
| `actionlint` on a broken draft (bad event, bad expression, `fetch-dept` typo) | exit 1 on event + expression; typo caught under `checkout@v4`/`@v6`, **not** under `@v7` (meta-check: no input data for v7) |
| Local gate in the main checkout | not run: no code changed in this step |

## 4. Next command

`/10x-plan ci-gate`

## 5. Open

- Plan inputs (research.md "Proposed phases"): Phase 1 `Driver: impl` — `.github/workflows/ci.yml` (`name: CI`, job id `gate`, no `name:` key, steps lint/typegen/typecheck/test/build), optional `.nvmrc`; Phase 2 `Driver: impl` — `autonomous-run.env` `CI_JOBS="gate"` + `CI_WORKFLOW` comment, `autonomous-run.md` § 5 rows, `AGENTS.md` "No CI workflow exists yet". `[reviewer] (CI at ship)` row for the first green `gate` run.
- `concurrency` must not cancel `main` runs: `preflight.sh` treats a cancelled last CI run on main as red.
- actionlint does not check `with:` keys of `actions/checkout@v7` / `actions/setup-node@v7`; cross-check them against each `action.yml`.
- Follow-up candidate: a `typecheck` script with `next typegen` for fresh local clones and the Stop hook (would change profile § 2; not this change).
- `next build` fetches Google Fonts (`src/app/layout.tsx` `Geist`); a transient network failure turns `build` red after 3 retries.
- Carried from `/10x-new`: `AGENTS.md` and test-plan § 4/§ 5 go stale (test plan via `/10x-test-plan --refresh` after merge); follow-up "Confirm the server's `better-sqlite3` prebuild" (Trigger: F-02) stays open; PR #5 unmerged, no dependency.
- ARTIFACT GAP (carried): only one archived change on `main`; the second is in PR #5.

## 6. Autonomous decisions

- **Research inline, no sub-agents.** Chosen: local research. Rejected: 2–4 parallel workers (skill default for multi-area scope). Why: the areas were small and sequential (gh API, fresh clone, actionlint); delegating would duplicate the same reads. Would change: a wider scope (e.g. deploy half).
- **One job `gate`.** Chosen over four parallel jobs. Why: private repo minutes, setup dominates a sub-minute gate, mirrors profile § 2 order. Would change: the gate growing past a few minutes (phase 2 E2E) or the repo going public.
- **`CI_JOBS="gate"` via job id, no `name:`.** Why: `gates.md` matches `gh run view --json jobs` names; observed that a job without `name:` reports its id. Would change: a matrix or a display name, which would rename the job.
- **Typegen step in CI, not a gate-command change.** Rejected: reordering build before typecheck; a new `typecheck` script. Why: keeps profile § 2 verbatim and the source's scope. Would change: the maintainer wanting fresh local clones fixed too.
- **`setup-node` `cache: pnpm`** over `pnpm/action-setup` `cache: true`, and `pnpm/action-setup@v6` over `pnpm/setup`. Why: the documented pair in setup-node's advanced usage; `pnpm/setup` replaces setup-node. Would change: a reason to drop setup-node.
- **`.nvmrc` recommended, inline `node-version: 22` acceptable.** Left to the plan. Would change: F-02 choosing another way to pin the server's Node.
- **Proof by scratchpad actionlint, nothing in the repo.** Why: step prompt forbids installing into the repo. Would change: the maintainer wanting actionlint as a CI step or hook.

# Plan Brief: CI Gate

Full plan: [`plan.md`](plan.md)

## What & Why

Add a GitHub Actions workflow `CI` that runs the project's local gate (lint, typecheck, Vitest, build) on every pull request and on push to `main`, and record it in the autonomous-run profile so preflight and the ship step can gate on it. It is the CI half of roadmap F-02, carved out because the deploy half waits for VPS access (F-01).

## Starting Point

No `.github/` exists; `AGENTS.md` and profile § 5 say there is no CI. `CI_WORKFLOW="CI"` is already reserved, `CI_JOBS` is empty. Research found that the local typecheck passes only because `.next/` is left over: on a fresh checkout `tsc` fails with `TS2304 LayoutProps` until `next typegen` runs.

## Desired End State

Every PR and every `main` push gets one job, `gate`, that runs the exact profile § 2 commands. The typecheck command itself now includes typegen, so CI, the local gate and the baseline agree and a fresh checkout is green. The profile names the workflow and job; the run still stops at an open PR until the maintainer widens the authorisation.

## Key Decisions Made

| Decision | Choice | Why | Source |
| --- | --- | --- | --- |
| Fresh-checkout typecheck | Gate command becomes `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` in profile § 2, `GATE_TYPECHECK` and CI | One command everywhere; 0.6 s, no network, gitignored output | Plan (research recommended a CI-only step) |
| Job layout | One job `gate`, no `name:`, no matrix | Private-repo minutes, mirrors § 2 order, stable `CI_JOBS` | Research |
| Triggers / concurrency | `pull_request` + push to `main`; cancel only PR runs; push runs grouped by sha | Preflight reads a cancelled `main` run as red; a shared group would cancel a pending `main` run | Research + plan-review F1 |
| Node pin | `.nvmrc` = `22`, read by `setup-node` | `better-sqlite3` needs 22; one source for F-02 too | Plan |
| Actions | `checkout@v7`, `pnpm/action-setup@v6`, `setup-node@v7` + `cache: pnpm` | Current majors, documented pair, pnpm 12 support | Research |
| Profile § 5 | `CI_JOBS="gate"`, `CI_WORKFLOW="CI"`; authorisation grant unchanged | Widening is the maintainer's separate decision | Step prompt |
| Proof | actionlint in scratchpad + `action.yml` key cross-check + fresh-clone run; real run is a `[reviewer] (CI at ship)` row | actionlint cannot check v7 inputs | Research |

## Scope

**In scope:** `.github/workflows/ci.yml`, `.nvmrc`, profile § 2 typecheck and § 5 CI rows (both `.md` and `.env`), `AGENTS.md` commands and CI line, follow-ups file, seam sweep.

**Out of scope:** deploy and server (F-02), widening the standing authorisation, roadmap edits, test-plan edits (follow-up), `.claude/` hooks (follow-up), `package.json` scripts, SHA pinning, removing Google Fonts.

## Architecture / Approach

The workflow is a verbatim copy of profile § 2 plus setup (checkout, pnpm, Node, install). The autonomous run couples to it by two strings only: workflow `name: CI` and job id `gate`. Phase 1 changes the gate command together with the workflow that must match it; Phase 2 writes the profile and rule files.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Workflow `CI` and the fresh-checkout typecheck (`impl`) | `ci.yml`, `.nvmrc`, new typecheck gate command | Action inputs unchecked by actionlint; gate-command change must reach the run contract |
| 2. Profile § 5, rule files and seam sweep (`impl`) | `CI_JOBS`/`CI_WORKFLOW` rows, `AGENTS.md`, 4 follow-ups | Accidentally widening the authorisation row |

**Prerequisites:** branch `feat/ci-gate`; `gh` with the sandbox disabled for the actionlint download and `action.yml` reads.
**Estimated effort:** two short implement sessions; the real CI proof happens at ship.

## Open Risks & Assumptions

- `next build` fetches Google Fonts; a transient network error reads as a red `build`.
- The Stop hook still runs plain `tsc` (follow-up for `/10x-configure-hook`).
- Test plan § 4/§ 5 go stale until `/10x-test-plan --refresh`.

## Success Criteria (Summary)

- A PR shows workflow `CI`, job `gate`, green, with Vitest at baseline + delta in its log.
- The local gate and a fresh clone pass with the same commands CI runs.
- The profile names `CI` / `gate` and still stops the run at an open PR.

# Handoff — `ci-gate` (slice non-roadmap, carved out of F-02)

Written by the `/10x-plan ci-gate` step of run `2026-11-07-ci-gate`. `plan.md` has 2 coarse `impl` phases and 18 Progress rows; no workflow or product file exists yet. The one thing the next agent must not miss: **Phase 1 changes a gate command** — typecheck becomes `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` in profile § 2, `GATE_TYPECHECK` and CI — so after the Phase 1 commit the orchestrator pastes that line into the run contract's local gate (gates.md implement row).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-gate`, cut from `main` at `e73e5a8` |
| Commits | 3 on top of `main`: `docs(ci-gate): tożsamość zmiany (autonomous run)`, `docs(ci-gate): research`, `docs(ci-gate): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`): 16 automated, 2 manual |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-gate/plan.md` | Full plan: Phase 1 workflow `CI` + `.nvmrc` + typecheck gate command; Phase 2 profile § 5, `AGENTS.md`, follow-ups, seam sweep; `## Autonomous decisions`; `## Progress` |
| `context/changes/ci-gate/plan-brief.md` | Two-page brief with the key-decisions table |
| `context/changes/ci-gate/change.md` | Frontmatter `status: preparing → planned` only |
| `context/changes/ci-gate/handoff.md` | This file |

## 3. Verification

Observed in this step (no code changed, so the local gate was not run):

| Command | Result |
|---|---|
| `pnpm exec next typegen` in the main checkout (sandbox disabled) | exit 0, 0.62 s wall clock; `git status --porcelain` empty afterwards |
| `grep -c 'agent-files\|AGENTS' node_modules/next/dist/cli/next-typegen.js` | 0: typegen does not rewrite the `AGENTS.md` managed block |
| gates.md plan check (awk) on `plan.md` | `phases=2 drivers=2 fulle2e=2`; `grep -c '^Driver: e2e'` = 0 |
| Manual rows without owner tag | none: the 2 unchecked non-automated rows carry `[reviewer]` / `[human]` |
| `validate-rule-files.sh` source read | confirms a missing path asserted in `AGENTS.md` fails it (basis for Phase 2's deliberate break) |
| Roadmap lookup for Change ID `ci-gate` | no match; roadmap untouched |
| Local gate | not run: no code or config changed in this step |

## 4. Next command

`/10x-plan-review ci-gate`

## 5. Open

- Gate-command change: after Phase 1's commit the run contract's typecheck line must read `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` (orchestrator, gates.md). Phase 2 and impl-review run that line.
- Manual rows (human checklist): 1.9 `[reviewer] (CI at ship)` — workflow `CI` job `gate` `success` on the PR head, log matches `Tests\s+[0-9]+ passed` at baseline + delta; 2.9 `[human]` — widen the standing authorisation in profile § 5 or not, after the first green `CI` on `main`.
- Phase 2 writes `context/changes/ci-gate/follow-ups/review-fixes.md` with 4 entries: test-plan refresh (`Trigger: /10x-test-plan --refresh`), Stop hook `end-of-turn.sh` runs `tsc` without typegen (`Trigger: /10x-configure-hook`), authorisation widening (`Trigger: first green CI run on main`), Google Fonts at `next build` (`Trigger: a red build step naming fonts.googleapis.com`).
- actionlint 1.7.12 cannot check `actions/checkout@v7` / `actions/setup-node@v7` inputs; Phase 1 cross-checks `with:` keys against each `action.yml` via `gh api` (sandbox disabled).
- Carried: follow-up "Confirm the server's `better-sqlite3` prebuild" (Trigger: F-02) stays open; PR #5 unmerged, no dependency (Vitest count at ship may be higher if it merges first).
- ARTIFACT GAP (carried): only one archived change on `main`; the second is in PR #5.

## 6. Autonomous decisions

- **No interview.** Chosen: every question the skill would ask (complexity, approach, phase structure) decided from research, change.md and the step prompt; recorded in `plan.md` `## Autonomous decisions`. Why: contract rule 1. Would change: an attended run.
- **Typegen folded into the gate command** (step prompt asked to decide). Chosen: profile § 2 + `GATE_TYPECHECK` = `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`, CI runs the same string. Rejected: research's CI-only typegen step (local gate keeps depending on a stale `.next/`; CI no longer verbatim), build-before-typecheck, a `package.json` script. Why: one command for local, baseline and CI; observed fast, offline, gitignored output. Would change: typegen touching tracked files or the network, or the maintainer preferring a script.
- **`.nvmrc` over inline `node-version`.** Why: one source for CI, local managers and F-02. Would change: F-02 choosing another pin.
- **Standing authorisation not widened.** Only the stale reason clause ("no CI exists") is reworded in Phase 2; the grant and limits stay; widening is row 2.9 `[human]`. Why: step prompt and source. Would change: the maintainer's decision.
- **Two `impl` phases, gate-command change in Phase 1.** Why: the workflow and the gate command must agree in the same commit; profile § 5 and docs are separate glue. Would change: plan-review asking for one phase.
- **No clipboard copy, no `plan-brief` skip.** Brief written as the skill requires; `pbcopy` skipped because the clipboard belongs to the maintainer in an unattended run. Would change: an attended run.

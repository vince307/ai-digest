<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Reuse allow list in `ci-local`

- **Plan**: context/changes/ci-local-reuse-allowlist/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1
- **Date**: 2026-11-08
- **Verdict**: APPROVED
- **Findings**: 0 critical, 0 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in this review, branch at `0b93453`)

Plan vs diff (`git diff main...HEAD`): code files changed are exactly the plan's three — `scripts/ci-local.sh`
(header "Reuse" paragraph + the condition in `reuse_from`), `scripts/ci-local.test.ts` (reuse block: 5 `it.each` rows
+ 1 `.env` reuse test; existing `.md` reuse test untouched), `deploy/README.md` § 11 bullet **Reuse**. Everything else
is this change's own docs. No `.claude/` path in the diff; `.claude/settings.json` unmodified since 2026-10-10 with all
three hooks still wired — no hook bypass.

| Check | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` | 282 tests / 16 files passed = baseline 276/16 **+6 tests, +0 files** (5 run rows + 1 `.env` reuse) |
| `pnpm build` | exit 0 |
| `bash -n scripts/ci-local.sh`; shellcheck v0.11.0 on `ci-local.sh`, `ci-local/gate.sh` | clean |
| Break A (TDD proof): old deny-list predicate restored in `reuse_from` | red: exactly the 5 new "runs the job when …" rows, `AssertionError: expected '' to contain 'run -d'` (5 failed / 52 passed) — matches the handoff's RED evidence; restored (`cmp` with HEAD identical) |
| Break B: `env` removed from the allow regex | red: only "reuses it when only a .env under context/ changed" (`expected 'info\nps -aq …' to be ''`); restored. Meta-check: the guard row is real — it pins that the list is not narrower than intended |
| Class check (F1): the exact condition from `reuse_from` evaluated read-only on `context/a.{ts,tsx,mts,cts,js,jsx,mjs,cjs,json,d.ts}`, `context/types/x.d.mts`, `context/README`, `context/a.md.mts`, `context/a.MD`, `context/a.md/b.ts`, `context/.eslintrc`, `src/a.md`, a git-quoted non-ASCII `.md` | all RUN; only `context/notes.md` and `context/foundation/x.env` REUSE |
| Fake-gh exercise | every reuse-block row spawns the real script through `/bin/bash` with `DOCKER`/`GH` replaced by stubs (`scripts/ci-local.test.ts` header + `run()` env), so the predicate is exercised end to end, not a copy of the regex |
| Real run `scripts/ci-local.sh --no-status 0b934533fb6f…` | exit 0, `all green: gate ops-check image` (gate 29 s, ops-check 25 s, image 10 s; in-container Vitest 282/16); no `ad-ci-local` containers or `ad-ci-app:*` images left. No status posted |

Audit F1 closed as a class: the predicate is now an allow list (`\.(md|env)$`, end-anchored, under `context/*`), so
every code extension tsc/ESLint read (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`, `.d.ts`), `.json`, extensionless files,
dotfiles and any future unknown extension run the jobs.

Manual rows: 1.8 [reviewer] performed — `reuse_from` reaches `reason="only context/ changed"` only when every path is
`context/*` and ends in `.md`/`.env`; the script header and runbook § 11 state exactly that (and that any other file,
with or without an extension, runs the jobs) → ticked. 1.9 [reviewer] (CI at ship) left open; its regex
`^gate ops-check image passed \([0-9]+ min\)$` matches `finish success "$passed passed (… min)"` in
`scripts/ci-local.sh` with `$passed` = `gate ops-check image` (minutes rounded up, ≥ 1). 1.10 [human] not this step's.

## Findings

### F1 — Case-sensitive allow list sends `.MD` / `.Env` to a full run

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh `reuse_from`
- **Detail**: `=~ \.(md|env)$` is case-sensitive; `context/x.MD` runs the jobs. Safe side (cost: one full run); nothing
  tracked under `context/` uses upper-case extensions.
- **Fix**: none needed.
- **Decision**: RECORDED

### F2 — Non-ASCII `.md` names under `context/` never reuse

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh `reuse_from`
- **Detail**: git C-quotes such paths (`"context/\303\251.md"`), so they fail `context/*` and run the jobs. Already
  listed in the plan's "What We're NOT Doing"; confirmed by the class check.
- **Fix**: none needed.
- **Decision**: RECORDED

### F3 — Ship-row 1.9 depends on the head's parent carrying no `ci-local` status

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md `## Known risks`
- **Detail**: Already recorded in the plan (plan-review F1). This review posted no status on any branch commit
  (`--no-status` only), so the PR head's parents still carry none and the ship run will be full.
- **Fix**: none needed; the ship step runs `CI_RUN_CMD` only on the PR head.
- **Decision**: RECORDED

MERGE: CLEAR — 0 critical / 0 warnings; F1 closed as a class (allow list proven by the 5 red-without-fix rows, a second break, and a read-only class check); local gate 276/16 + 6/+0 green; real `--no-status` full run exit 0.

<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Reuse allow list in `ci-local` Implementation Plan

- **Plan**: context/changes/ci-local-reuse-allowlist/plan.md
- **Mode**: Deep (claims verified inline, no sub-agent: one predicate, one test block, two wording lines)
- **Date**: 2026-11-08
- **Verdict**: SOUND
- **Findings**: 0 critical, 1 warning, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | PASS |

## Grounding

Grounding: 4/4 paths ✓ (`scripts/ci-local.sh`, `scripts/ci-local.test.ts`, `deploy/README.md`, `scripts/ci-local/gate.sh`),
6/6 symbols ✓ (`reuse_from` deny regex `\.(ts|tsx|js|jsx|mjs|cjs)$`, header "Reuse (status mode only …)", README § 11
bullet **Reuse**, `describe("reuse of a green parent")` + `it.each` "runs the job when %s", `ALL_JOBS=(gate ops-check image)`,
`finish success "$passed passed (… min)"`), brief↔plan ✓.

Checks requested by the run's step prompt:
- `Driver: tdd` — RIGHT: `reuse_from` still has the deny list (no implementation); the five new rows (`.mts`, `.cts`,
  `.json`, `README`, `notes.md.mts`) do not match `\.(ts|tsx|js|jsx|mjs|cjs)$` (the alternative must directly follow
  the dot), so they reuse today and go red — a failing test leads.
- `Full e2e in phase gate: no` — RIGHT: no UI, E2E off (profile § 11).
- Row 1.9 regex `^gate ops-check image passed \([0-9]+ min\)$` — produced by `finish success "$passed passed
  ($(((SECONDS - started + 59) / 60)) min)"`, `passed` built space-joined in `ALL_JOBS` order (`gate ops-check image`). ✓
  (see F1 for the "full run" justification).
- Open follow-ups: `git grep Trigger:` over `context/archive/*/follow-ups/review-fixes.md` — none names this change or
  the reuse filter (nearest: ci-local F6/F7 lock/signal and the reduced-env smoke; unrelated triggers).
- Phase independently green and one-agent sized: one script line, ~6 test rows, two wording lines.
- Deliberate breaks (a) `json` in the allow list → `context/data.json` row red; (b) no `$` → `context/notes.md.mts` row
  red; (c) no `context/*` → `src/a.md` row (and the rename test) red — each is observable on the real script. ✓
- Seam sweep regex currently hits exactly the two wording lines to change (`scripts/ci-local.sh` header, `deploy/README.md`
  § 11); blast-radius `git grep` finds no other reader of the rule outside archived plans.

## Findings

### F1 — Ship-row "full run" justified by the PR diff, but reuse is per head-commit parent

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 — Manual Verification row 1.9; Testing Strategy / Manual Testing Steps 1
- **Detail**: Plan said "a full run: the PR changes `scripts/`, so no reuse". `reuse_from` diffs the checked commit
  against its own parents (`git rev-list --parents -n 1 "$sha"`), not against `main`. The PR head will likely be the
  archive commit (only `context/**/*.md`); it runs fully only because its parent has no `ci-local` status (phase agents
  use `--no-status`). If any earlier branch commit got a green status, the head would reuse and the regex would fail.
- **Fix**: Correct the justification in row 1.9 and add a `## Known risks` entry.
- **Decision**: FIXED (plan.md row 1.9 wording + `## Known risks`)

### F2 — Allow-list wording must avoid the swept phrase

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Change 4 (Seam sweep)
- **Detail**: The sweep forbids `niebędących kodem` / `that are not code`; the natural Polish rewrite reuses that phrase.
  The implementer must phrase the rule positively ("tylko pliki `.md` i `.env` pod `context/`").
- **Fix**: none needed; recorded for the implementer.
- **Decision**: RECORDED

### F3 — `.env` reuse row is a guard, not a red-first row

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — Change 1
- **Detail**: The `.env` test is green before and after (deny list does not catch it either). The plan says so; the
  tdd driver must not count it as a red row. Breaking `env` out of the allow regex would turn it red — a cheap extra
  deliberate break if wanted.
- **Decision**: RECORDED

### F4 — Deletions and renames under `context/` of code files run the jobs (safe side)

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Desired End State
- **Detail**: `--name-only --no-renames` lists deleted paths too; deleting `context/x.mts` runs the jobs. Correct
  (conservative), and consistent with "unknown means run". No change.
- **Decision**: RECORDED

VERDICT: PROCEED — the allow-list inversion closes audit F1 as a class, every claim checks out against `reuse_from`, the tests and the docs; the one warning (ship-row reasoning) is fixed in plan.md.

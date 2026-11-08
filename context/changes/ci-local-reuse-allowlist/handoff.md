# Handoff — `ci-local-reuse-allowlist` (slice fix, non-roadmap)

Written by the `/10x-plan` step of run `2026-11-08-reuse-allowlist`. The plan has ONE `tdd` phase; no product code
touched yet. The next agent must keep scope to audit F1 (the `reuse_from` predicate, its tests, the two wordings) and
must keep the reason strings `same tree` / `only context/ changed` unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-reuse-allowlist`, cut from `main` at `676f1db` |
| Commits | 3 on the branch: change identity, research, `docs(ci-local-reuse-allowlist): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 10 (7 Automated, 3 Manual) |
| Working tree | clean after the commit (expected) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local-reuse-allowlist/plan.md` | Plan: Phase 1 "Allow-list reuse predicate, test-first" (`Driver: tdd`), `## Autonomous decisions`, `## Progress` |
| `context/changes/ci-local-reuse-allowlist/plan-brief.md` | One-page brief with the Key Decisions table |
| `context/changes/ci-local-reuse-allowlist/change.md` | Frontmatter `status: preparing` → `planned` only |
| `context/changes/ci-local-reuse-allowlist/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local-reuse-allowlist` |
| `metadata-guard.mjs inspect` / `mark-planned` | change.md found; `changed: true`, status `planned` |
| `grep -c ci-local-reuse-allowlist context/foundation/roadmap.md` | 0 → no roadmap edit |
| `grep -c '^- \[ \]' plan.md` | 10 |
| Read `scripts/ci-local.sh` `reuse_from` + header, `scripts/ci-local.test.ts` reuse block, `deploy/README.md` § 11 **Reuse** | match research; predicate is the deny regex `\.(ts|tsx|js|jsx|mjs|cjs)$` |
| Local gate | not run: docs-only step (baseline on `main` at `676f1db`: 276 tests in 16 files, inherited, unverified) |

## 4. Next command

`/10x-plan-review ci-local-reuse-allowlist`

## 5. Open

- Phase 1 delta expected: +6 tests (+5 "runs the job" rows: `.mts`, `.cts`, `.json`, `context/README`,
  `context/notes.md.mts`; +1 `.env` reuse), +0 files.
- Manual Progress rows (checklist): 1.8 `[reviewer]` `reuse_from` and both wordings agree; 1.9 `[reviewer] (CI at ship)`
  PR head `ci-local` description `^gate ops-check image passed \([0-9]+ min\)$` (full run, scripts/ changed);
  1.10 `[human]` acknowledge the narrower reuse rule.
- Pitfall for the implementer: the RHS of `=~` in `reuse_from` must stay unquoted (quoted = literal match).
- Out of scope: audit F2–F13 (incl. F11 in `reuse_from`); archived ci-local plan text is not edited.

## 6. Autonomous decisions

- No complexity interview / no questions: `change.md` and `research.md` settle every design choice — rejected the
  skill's AskUserQuestion rounds (contract rule 1); would change if plan review finds an unsettled product choice.
- Allow list `.md`, `.env` with an end-anchored regex — rejected a wider list and a patched deny list; why: over-narrow
  only costs a run; changes if a slice commits another non-code type under `context/`.
- Added the `context/notes.md.mts` row beyond research's list — why: makes the "drop the `$` anchor" deliberate break
  observable; changes if plan review deems it redundant.
- One phase with docs + seam sweep inside — rejected a separate docs phase; why: two wording lines tied to the
  predicate; changes if plan review finds a second seam.
- Wrote `plan-brief.md` (the skill requires it), kept to one page.
- No roadmap edit: no row with this Change ID (grep 0).

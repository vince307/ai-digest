# Reuse allow list in `ci-local` Implementation Plan

## Overview

Close observability-audit finding F1 (critical): `scripts/ci-local.sh` `reuse_from` lets a commit reuse its parent's
green `ci-local` status when every changed path is under `context/` and none matches a DENY list of code extensions
(`.ts .tsx .js .jsx .mjs .cjs`). `.mts` (read by `tsc`), `.cts` (read by ESLint) and any unknown extension slip through
and get `success "green on <parent12>, reused (only context/ changed)"` with no job run — a false green the autonomous
run merges on. The fix inverts the predicate into an ALLOW list (`.md`, `.env`) under `context/`: anything else runs the
jobs. Non-roadmap fix; ships to a merge after a green full `ci-local` on the PR head and impl-review `MERGE: CLEAR`; no
deploy.

## Current State Analysis

- `scripts/ci-local.sh` `reuse_from`: lists paths with `git diff --no-renames --name-only <parent> <sha>`; empty →
  `same tree`; else every line must satisfy NOT (`$f != context/*` OR `$f =~ \.(ts|tsx|js|jsx|mjs|cjs)$`) to get
  `only context/ changed`; then the parent's newest status in `$CONTEXT` must be `success` (research "How `reuse_from`
  lists and classifies paths").
- Code readers of `context/` in the jobs are `tsc` (`tsconfig.json` `include` `**/*.ts`, `**/*.tsx`, `**/*.mts`; no
  `context` exclude) and ESLint (`eslint-config-next` globs incl. `.mts .cts`; `globalIgnores` lacks `context`). Vitest,
  `ops-check` and `image` do not read `context/` (research "Readers of `context/`").
- Tracked under `context/`: only `*.md` and one `*.env` (`context/foundation/autonomous-run.env`); no extensionless file,
  no dotfile, no quoted path (research "Exact matching to adopt").
- Git C-quotes non-ASCII and newline paths (`"context/…"`), so they fail `context/*` and run the jobs under both the old
  and the new predicate — the safe side; no `-z` parsing needed.
- Rule wording naming the deny set: `scripts/ci-local.sh` header paragraph "Reuse (status mode only …)" and
  `deploy/README.md` § 11 bullet **Reuse**. The comment above `reuse_from` is generic.
- Reason strings `same tree` / `only context/ changed` are asserted in `scripts/ci-local.test.ts` and matched by the
  archived ci-local plan's ship-row regex; they stay unchanged.
- `scripts/ci-local.test.ts` `describe("reuse of a green parent")` has: `.md` reuses, same tree, merge with the PR head's
  tree, `it.each` "runs the job when %s" (`src/a.md`, `context/x.ts`), rename `src/`→`context/`, red parent,
  `CI_LOCAL_CONTEXT`, `--full`, `--no-status`.
- No `context/foundation/lessons.md`, so no lesson applies.

## Desired End State

- `reuse_from` reuses on `only context/ changed` only when every changed path is under `context/` AND ends in `.md` or
  `.env`; any other path (incl. `.mts`, `.cts`, `.json`, no extension, `x.md.mts`) runs the jobs.
- Tests prove each of those cases on the real script, plus a `.env` reuse; the existing `.md` reuse test is unchanged.
- The script header and runbook § 11 describe the allow list and say that any other file under `context/` runs the jobs.

### Key Discoveries:

- `scripts/ci-local.sh` `reuse_from` — the single predicate to invert; the caller loop over parents is unchanged.
- `scripts/ci-local.test.ts` `commitFile(path, body)` creates parent dirs and commits; the fixture repo has no
  `.gitignore`, so `context/foundation/x.env` and `context/README` commit directly (research "Test fixture facts").
- `.cts` is a false green through ESLint, not `tsc` (`change.md` correction); its test still just expects the job to run.

## What We're NOT Doing

- Audit findings F2–F13 (stay in PR #13), including F11 (reuse after the commit's own `failure`), which also lives in
  `reuse_from`.
- Any other script behaviour: arguments, exit codes, status descriptions, lock, jobs, cleanup.
- Changing the reason strings `same tree` / `only context/ changed`.
- Making non-ASCII `.md` names under `context/` reuse (git quotes them → they run the jobs; accepted cost, true today).
- Editing archived plans (the ci-local plan's "Reuse predicate" text stays as history), `context/foundation/`
  documents, `.claude/`, the roadmap (no row has Change ID `ci-local-reuse-allowlist`).
- Pushing or posting a status from the phase agent (ship step only).

## Implementation Approach

Test-first: add the failing rows (they reuse today, so they go red against the deny list), then invert the predicate,
then fix the two wordings and sweep the seams — all in one phase and one commit, because the wording describes exactly
the predicate it lands with.

## Phase 1: Allow-list reuse predicate, test-first

Driver: tdd
Driver why: the predicate is pure behaviour that a failing spawn test with the existing `docker`/`gh` stubs leads directly; five of the new rows are red against today's deny list.
Full e2e in phase gate: no

### Overview

Invert `reuse_from`'s per-path test into an allow list, prove it with new rows in the reuse suite, and update the two
places that describe the rule.

### Changes Required:

#### 1. Tests (red first)

**File**: `scripts/ci-local.test.ts`

**Intent**: Pin the allow-list behaviour on the real script before changing it.

**Contract**: in `describe("reuse of a green parent")`:
- extend the `it.each` "runs the job when %s" table (keeping `src/a.md` and `context/x.ts`) with:
  `a .mts under context/ changed` (`context/x/check.mts`), `a .cts under context/ changed` (`context/a.cts`),
  `an unknown extension under context/ changed` (`context/data.json`), `a file without an extension under context/
  changed` (`context/README`), `a .md-looking .mts under context/ changed` (`context/notes.md.mts` — proves the end
  anchor);
- add `it("reuses it when only a .env under context/ changed, without any Docker call")` mirroring the `.md` test
  (`context/foundation/x.env`; exit 0, no Docker call, status
  `success|ci-local|green on <parent12>, reused (only context/ changed)`);
- the existing `.md` reuse test stays byte-for-byte.
Expected red before the fix: the five new run rows (all reuse today); the `.env` test is green before and after (it
pins that the allow list is not narrower than intended).

#### 2. The predicate

**File**: `scripts/ci-local.sh` (`reuse_from`)

**Intent**: Reuse only when every changed path is a known non-code file under `context/`; unknown means run.

**Contract**: the per-path condition in the `while IFS= read -r f` loop becomes "not (under `context/` and ends in
`.md` or `.env`)" → `only=0; break`. Bash 3.2-compatible, regex unquoted (a quoted RHS of `=~` is a literal string):

```bash
if [[ "$f" != context/* || ! "$f" =~ \.(md|env)$ ]]; then
```

An equivalent `case "$f" in context/*.md | context/*.env) ;; *) only=0; break ;; esac` is acceptable. Everything else
in `reuse_from` (listing, `same tree`, status read, reason strings, summary line) is unchanged.

#### 3. Wording

**File**: `scripts/ci-local.sh` (header paragraph "Reuse (status mode only …)"), `deploy/README.md` (§ 11 "Lokalne CI",
bullet **Reuse**, Polish)

**Intent**: Docs state the rule the code enforces.

**Contract**: both name the allow list (`.md`, `.env` under `context/`) and state that any other file under `context/`
(incl. other extensions and files without one) runs the jobs; the deny-list enumeration
`.ts .tsx .js .jsx .mjs .cjs` disappears from both. Reason strings unchanged.

#### 4. Seam sweep

**Intent**: No stale deny-list wording or dead test claim left behind.

**Contract**: `rg -n "mjs \.cjs|\.cjs\)|niebędących kodem|that are not code" scripts deploy` returns nothing;
`rg -n "only context/ changed|same tree" scripts/ci-local.sh` still shows the unchanged reason strings; test titles in
the reuse block describe what each asserts (the `context/x.ts` row stays, now covered by the allow list rather than
the deny list); the comment above `reuse_from` still holds. Archived plans are not edited.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changes applied, `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) fails exactly the five new "runs the job when …" rows; the `.env` reuse test passes
- Green: after the predicate change, `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) passes, including every reuse-block test
- Shell lint: `/bin/bash -n scripts/ci-local.sh` exits 0 and `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 scripts/ci-local.sh scripts/ci-local/gate.sh` (sandbox disabled) prints nothing
- Deliberate break + meta-check: (a) add `json` to the allow regex → the `context/data.json` row goes red; (b) drop the `$` end anchor → the `context/notes.md.mts` row goes red; (c) drop the `context/*` test → the `src/a.md` row goes red. Each restored; handoff records the meta-check: every row spawns the real script (not a copy of the regex), and (b) proves the anchor, not just the extension set
- Seam sweep: `rg -n "mjs \.cjs|\.cjs\)|niebędących kodem|that are not code" scripts deploy` prints nothing; the reason strings `same tree` and `only context/ changed` are still present in `scripts/ci-local.sh`
- Scope: `git diff --stat main -- src Dockerfile deploy/ops scripts/image-smoke.sh scripts/ci-local/` is empty; `git diff main -- scripts/ci-local.sh` touches only the header "Reuse" paragraph and the condition in `reuse_from`
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 276 tests in 16 files measured on the branch + delta +6 tests, +0 files); `pnpm build`

#### Manual Verification:

- [reviewer] Read `reuse_from` and the two wordings together: the code reuses only `.md`/`.env` under `context/`, both docs say exactly that, and no path outside the allow list can reach `reason="only context/ changed"`
- [reviewer] (CI at ship) PR head: `gh api repos/vince307/ai-digest/commits/<PR head sha>/status` has a `ci-local` status with `state` `success` and `description` matching `^gate ops-check image passed \([0-9]+ min\)$` (a full run: `reuse_from` compares the head commit with its own parents, not with `main`, and no commit on this branch before the head carries a `ci-local` status, because phase agents run `--no-status` and never push a status; plan review F1), posted by `scripts/ci-local.sh <sha>` with status on
- [human] Acknowledge the narrower reuse: a docs commit under `context/` now reuses only when every changed file is `.md` or `.env`; any other file type there (e.g. future `.png` screenshots) costs a full run until the allow list is extended with a test

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`. No real Docker job run is
needed (reuse makes no Docker call); the stub suite proves the predicate.

---

## Testing Strategy

### Unit Tests:

- `scripts/ci-local.test.ts` reuse block: five new "runs the job" rows (`.mts`, `.cts`, `.json`, extensionless,
  `.md.mts`), one new `.env` reuse, existing `.md` reuse, same tree, merge, rename, red parent, context, `--full`,
  `--no-status`.

### Integration Tests:

- The `gate` job of the ship's full `ci-local` run executes the same suite inside `node:22-bookworm` (bash 5).

### Manual Testing Steps:

1. Ship step: `scripts/ci-local.sh <PR head sha>` (status on) → full run, description `gate ops-check image passed (N min)`.
2. After the merge: `scripts/ci-local.sh <merge sha>` (reuse allowed) → green.

## Performance Considerations

None beyond a full run where a non-`.md`/`.env` file under `context/` used to reuse (≈ 2–3 min).

## Migration Notes

None. Rollback = revert the merge.

## References

- Change: `context/changes/ci-local-reuse-allowlist/change.md`
- Research: `context/changes/ci-local-reuse-allowlist/research.md`
- Format and prior decision ("Reuse predicate (Q5)"): `context/archive/2026-11-08-ci-local/plan.md`
- Source: audit F1, `context/audits/observability/2026-11-08_2112-ci-local.md` on branch
  `origin/docs/observability-audit-2026-11-08-ci-local` (PR #13)
- Code: `scripts/ci-local.sh` `reuse_from` and header; `scripts/ci-local.test.ts` `describe("reuse of a green parent")`;
  `deploy/README.md` § 11

## Known risks

- **Ship-row regex assumes the head's parent has no green `ci-local` status** (plan review F1). Reuse is decided per
  parent of the commit being checked, so "the PR changes `scripts/`" does not by itself force a full run. If the ship
  step ever posts a status on an earlier branch commit and the head commit (e.g. the archive commit) touches only
  `context/**/*.md`, the head gets `green on <parent12>, reused (only context/ changed)` and row 1.9's regex fails.
  Mitigation: run `CI_RUN_CMD` only on the PR head (as the contract says); a reused description there is a reason to
  re-check, not a red.

## Autonomous decisions

- **Allow list `.md`, `.env`** (from `change.md` decision 1 and research). Rejected: a wider list (`.png .txt .yaml
  .json`) and patching the deny list with `.mts .cts`. Why: over-narrow costs a full run, over-wide is a false green;
  only `.md`/`.env` are tracked under `context/`. Would change it: a slice committing another non-code type under
  `context/` — extend with a reuse test then.
- **Regex form `[[ … =~ \.(md|env)$ ]]`** over `case` or `-z` parsing. Why: minimal diff from the existing line,
  end-anchored on the whole path; git quoting already routes odd names to "run". Would change it: a need for non-ASCII
  `.md` names to reuse.
- **Extra anchor row `context/notes.md.mts`** beyond research's list. Why: gives deliberate break (b) a test that goes
  red; costs one row. Would change it: nothing.
- **One `tdd` phase** with docs and sweep inside it. Rejected: a separate docs phase. Why: two wording lines describe
  the predicate they ship with. Would change it: plan review finding a second seam.
- **No complexity interview / no questions** (autonomous run): every design choice was settled by `change.md` and
  `research.md`; the remaining ones are recorded above.
- **No roadmap edit**: non-roadmap fix (step prompt; no row has this Change ID).
- **Brief written** (`plan-brief.md`) per the skill, kept to one page because the plan has one phase.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Allow-list reuse predicate, test-first

#### Automated

- [x] 1.1 Red first: the five new "runs the job" rows fail against the deny list; the .env reuse test passes — 4dafad3
- [x] 1.2 Green: scripts/ci-local.test.ts passes after the predicate change — 4dafad3
- [x] 1.3 Shell lint: bash -n and shellcheck v0.11.0 clean — 4dafad3
- [x] 1.4 Deliberate break + meta-check: json in the allow list, no end anchor, no context/ prefix each go red and are restored — 4dafad3
- [x] 1.5 Seam sweep: no deny-list wording left; reason strings unchanged — 4dafad3
- [x] 1.6 Scope: diff limited to the Reuse paragraph and the reuse_from condition, plus tests and runbook — 4dafad3
- [x] 1.7 Local gate green in contract order (baseline 276/16 + delta) — 4dafad3

#### Manual

- [x] 1.8 [reviewer] reuse_from and both wordings agree on the allow list — 0b93453
- [x] 1.9 [reviewer] (CI at ship) PR head ci-local success with a full-run description — CI ci-local@ff230ba ("gate ops-check image passed (2 min)", full run)
- [x] 1.10 [human] Acknowledge the narrower reuse rule — accepted: run-log `context/runs/2026-11-08-reuse-allowlist/run-log.md` line "21:57 impl-review GATE PASS" (maintainer chat 2026-11-08 "napraw krytyczny błąd z audytu osobnym runem" = acceptance of the narrower reuse rule)

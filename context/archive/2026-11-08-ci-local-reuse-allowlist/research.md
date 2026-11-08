---
date: 2026-11-08T21:37:29+0100
researcher: Claude (autonomous run 2026-11-08-reuse-allowlist, research step)
git_commit: 0811ff3103b414225ba9dc46d6d64858160e2975
branch: feat/ci-local-reuse-allowlist
repository: ai-digest
topic: "Replace the deny list in ci-local reuse_from with an allow list of non-code files under context/"
tags: [research, ci-local, reuse_from, scripts, tsconfig, eslint]
status: complete
last_updated: 2026-11-08
last_updated_by: Claude (autonomous run 2026-11-08-reuse-allowlist, research step)
---

# Research: allow list for the reuse filter in `scripts/ci-local.sh`

**Date**: 2026-11-08T21:37:29+0100
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: `0811ff3` (branch head; product code identical to `main` at `676f1db`)
**Branch**: `feat/ci-local-reuse-allowlist`
**Repository**: ai-digest

## Research Question

From `change.md` (audit F1): how does `reuse_from` list changed paths (renames, deletions, merges, files without an
extension, dotfiles, paths with spaces); what exact matching replaces the deny list with an allow list (`.md`, `.env`);
does any check read other non-code files under `context/`; which tests and regexes depend on the reason text; and what
phase shape the plan needs.

## Summary

- `scripts/ci-local.sh` `reuse_from` lists paths with `git diff --no-renames --name-only <parent> <sha>` (newline-separated,
  no `-z`) and marks a diff "only context/ changed" when every line matches `context/*` and none matches the deny regex
  `\.(ts|tsx|js|jsx|mjs|cjs)$`. The fix is to invert the second test: every line must match `context/*` **and** the allow
  regex `\.(md|env)$`; anything else (unknown extension, `.mts`, `.cts`, `.json`, no extension, dotfile) runs the jobs.
- Probe (scratch repo, git default `core.quotePath`): deletions and both sides of a rename are listed; paths with spaces
  come out verbatim and are classified correctly by the allow regex; paths with non-ASCII bytes or a newline come out
  C-quoted (`"context/…"`), so they fail `context/*` and run the jobs — conservative under both the old and the new
  predicate. No tracked `context/` path is quoted today (`git ls-files context | grep -c '"'` = 0).
- Readers of `context/` in the jobs (this inspected set: `gate` = ESLint, `tsc`, Vitest, `next build`; `ops-check`;
  `image`): only `tsc` (`tsconfig.json` `include` `**/*.ts`, `**/*.tsx`, `**/*.mts`; `exclude` lacks `context`) and
  ESLint (`eslint-config-next` files glob incl. `.mts .cts`; `eslint.config.mjs` `globalIgnores` lacks `context`). Vitest
  `include` and `job_ops_check`'s `case` do not match `context/`; `.dockerignore` excludes `context`. No job reads a
  `.json`/`.yaml` under `context/` today; `resolveJsonModule: true` means a `.ts` could import one, which the allow list
  already handles (`.json` runs the jobs).
- Reason strings `same tree` / `only context/ changed` are asserted in `scripts/ci-local.test.ts` (reuse tests) and by
  the regex in the archived ci-local plan's ship row; the fix keeps them unchanged.
- Proposed shape: ONE `tdd` phase.

## Detailed Findings

### How `reuse_from` lists and classifies paths

- `scripts/ci-local.sh` `reuse_from`: `paths="$(git -C "$repo_root" diff --no-renames --name-only "$parent" "$sha")"`;
  empty → `reason="same tree"`; else a `while IFS= read -r f` loop sets `only=0` and breaks on the first `f` with
  `[[ "$f" != context/* || "$f" =~ \.(ts|tsx|js|jsx|mjs|cjs)$ ]]`; `only == 1` → `reason="only context/ changed"`. Then
  the parent's newest status in `$CONTEXT` must be `success` (`gh_ api …/commits/$parent/status`).
- Caller (top-level, status mode, `full == 0`): `for parent in $(git rev-list --parents -n 1 "$sha" | cut -d' ' -f2-)`
  → `reuse_from "$parent" || true`. Merges: each parent is diffed tree-to-tree separately; the first parent that
  passes reuses (existing test "reuses the green PR head for a merge commit with its tree").
- Probe results (scratch repo, `git diff --no-renames --name-only`, then the proposed predicate):

  | Change | Printed path(s) | Proposed predicate |
  |---|---|---|
  | rename `src/a.md` → `context/a.md` | `src/a.md`, `context/a.md` | run (`src/`) |
  | delete `context/old.md` | `context/old.md` | allow |
  | `context/with space.md` | verbatim | allow |
  | `context/README` (no extension) | verbatim | run |
  | `context/.hidden` (dotfile) | verbatim | run |
  | `context/x.mts`, `context/x.d.ts` | verbatim | run |
  | `context/żółć.md` | `"context/\305\274…\207.md"` (quoted) | run |
  | file with a newline in its name | `"context/nl\nx.md"` (quoted) | run |

  Inference: a deletion of a code file under `context/` (e.g. `.mts`) also runs the jobs under the allow list, which is
  correct (removing a file can change `tsc` results). A dotfile literally named `context/**/.env` matches `\.env$` and
  would reuse; it is gitignored (`.gitignore` `.env`) and read by no job, so harmless.

### Exact matching to adopt

- Replace the condition in `reuse_from` with `[[ "$f" != context/* || ! "$f" =~ \.(md|env)$ ]]` (or the equivalent
  `case "$f" in context/*.md | context/*.env) ;; *) only=0; break ;; esac`; in `case`, `*` matches `/`). Both forms are
  case-sensitive: `.MD` runs the jobs (safe). The regex is anchored at the end of the whole path, so `context/x.md/y.ts`
  runs (ends in `.ts`).
- Allow set derivation: tracked under `context/` at `0811ff3`: 62 `*.md` and 1 `*.env`
  (`context/foundation/autonomous-run.env`), no extensionless file, no dotfile, no path with a space.
  `context/runs/` and `context/.env` are gitignored (`.gitignore` `context/runs/`, `.env`).

### Readers of `context/` in the jobs (inspected set)

- `gate` (`scripts/ci-local/gate.sh`): `pnpm lint`, `next typegen` + `tsc --noEmit`, Vitest, `pnpm build`.
  - `tsconfig.json`: `include` `next-env.d.ts`, `**/*.ts`, `**/*.tsx`, `.next/types/**/*.ts`, `.next/dev/types/**/*.ts`,
    `**/*.mts`; `exclude` `node_modules`, `designs`; `allowJs: true`, `resolveJsonModule: true`. `.cts` and `.js` are not in
    `include` (they reach tsc only through an import).
  - `eslint.config.mjs`: `nextVitals` + `nextTs` (file globs from `eslint-config-next`, per change.md:
    `**/*.{js,jsx,mjs,ts,tsx,mts,cts}`), `globalIgnores` `.next/** out/** build/** next-env.d.ts designs/**`.
  - `vitest.config.ts` `test.include`: `src/core/**/*.test.ts`, `deploy/**/*.test.ts`, `scripts/**/*.test.ts` — no `context/`.
  - `next build`: builds `src/app`, type-checks with the same `tsconfig.json` (inherited from change.md, not re-probed).
- `ops-check` (`scripts/ci-local.sh` `job_ops_check`): `case` keeps `deploy/*.sh | scripts/*.sh | deploy/ops/ad-ops |
  deploy/ops/ad-ops-root` from `git ls-tree` — no `context/`.
- `image`: `.dockerignore` lists `context`; `Dockerfile` copies `package.json`, `tsconfig.json`, `src/core`; and
  `scripts/image-smoke.sh` asserts `test ! -e /app/context`.
- Grep of `src scripts deploy .github Dockerfile .dockerignore package.json next.config.ts` for `context/` (excluding
  `ci-local.sh` and its test): only comments/docs (`.github/workflows/ci.yml` header comment, `deploy/README.md`,
  the image-smoke message). No code reads a `.json`/`.yaml` under `context/`.

### Consumers of the reason text and of the rule wording

- `scripts/ci-local.test.ts` `describe("reuse of a green parent")`: the `.md` test asserts
  `success|ci-local|green on <parent12>, reused (only context/ changed)` and `reused <parent> only context/ changed` in
  `--log`; the empty-commit and merge tests assert `reused (same tree)`.
- `context/archive/2026-11-08-ci-local/plan.md` ship row: regex `^green on [0-9a-f]{12}, reused \((same tree|only context/ changed)\)$`.
- No match for `reused` in `context/foundation/` or the autonomous-run skill (grep).
- Rule wording naming the deny set: `scripts/ci-local.sh` header ("Reuse (status mode only …) … touches only context/
  paths that are not code (.ts .tsx .js .jsx .mjs .cjs)"); `deploy/README.md` § 11 bullet **Reuse**
  ("dotyka tylko plików pod `context/` niebędących kodem (`.ts .tsx .js .jsx .mjs .cjs`)"); the comment above
  `reuse_from` is generic and needs no change.

### Test fixture facts (for the plan)

- `commitFile(path, body)` creates parent dirs, `git add -A`, commits, returns the sha; the fixture repo has no
  `.gitignore`, so `context/foundation/x.env` and `context/README` can be committed directly.
- The `it.each([...])("runs the job when %s")` table (currently `src/a.md`, `context/x.ts`) asserts `run -d` in Docker
  calls and the `pending` status: new rows `.mts`, `.cts`, `.json`, no extension slot straight in.
- A reuse case for `.env` mirrors the `.md` test (no Docker call, reuse status).

## Code References

- `scripts/ci-local.sh` `reuse_from` — path listing and the predicate to change.
- `scripts/ci-local.sh` header comment, paragraph "Reuse (status mode only …)" — wording to change.
- `scripts/ci-local.sh` top-level parent loop (`git rev-list --parents -n 1`) — merge handling, unchanged.
- `scripts/ci-local.sh` `job_ops_check` — shell-file `case`, no `context/`.
- `scripts/ci-local.test.ts` `describe("reuse of a green parent")`, helper `commitFile` — tests to extend.
- `deploy/README.md` § 11 "Lokalne CI", bullet **Reuse** — wording to change.
- `tsconfig.json` `include`/`exclude`; `eslint.config.mjs` `globalIgnores`; `vitest.config.ts` `test.include`;
  `.dockerignore`; `scripts/image-smoke.sh` — reader set.

## Architecture Insights

Reuse is a permission, not a check: an over-narrow allow list only costs a full run, an over-wide one is a false green.
An allow list closes the class (any future tool or extension) rather than the instance (`.mts`, `.cts`). Git's path
quoting already pushes unusual names to the safe side, so the plan needs no `-z` parsing.

## Historical Context (from prior changes)

- `context/archive/2026-11-08-ci-local/plan.md` "Reuse predicate (Q5)": chose a deny list of code extensions under
  `context/`, reasoning "`tsconfig.json` `**/*.ts` and ESLint read code anywhere" — supported for `.ts`, but the list
  missed `.mts` (tsc) and `.cts` (ESLint); contradicted by the audit F1 probe.
- `context/archive/2026-11-08-ci-local/research.md` described reuse as "every path under `context/`" (pre-plan; the plan
  narrowed it) — partial.
- Audit report (`origin/docs/observability-audit-2026-11-08-ci-local`, `context/audits/observability/2026-11-08_2112-ci-local.md`)
  F1: "filtr przepuszcza `context/x/check.mts`, `context/a.cts`, `context/data.json`" — supported by the predicate's text;
  its claim that `.cts` fails via `tsc` is corrected in `change.md` (fails via ESLint). F11 (own `failure` overwritten)
  and F13 stay out of scope.

## Related Research

- `context/archive/2026-11-08-ci-local/research.md`

## Open Questions

None blocking. Product choice already fixed in `change.md` Autonomous decisions 1: allow `.md`, `.env`; extend when a
slice commits another non-code type under `context/` (e.g. phase-2 `.png` screenshots).

## Proposed phase shape

One phase, `Driver: tdd`, `Full e2e in phase gate: no` (no UI):
1. Red: extend `it.each` "runs the job when %s" with `context/x.mts`, `context/x.cts`, `context/data.json`,
   `context/README`; add "reuses it when only a .env under context/ changed"; keep the `.md` reuse test. Expect the four
   new run rows red against the deny list (`.mts`, `.cts`, `.json`, extensionless all reuse today).
2. Green: invert the predicate in `reuse_from` to the allow regex `\.(md|env)$`.
3. Docs: header "Reuse" paragraph and `deploy/README.md` § 11 **Reuse** bullet name the allow list and "any other file
   under `context/` runs the jobs".
4. Seam sweep: `grep -rn "mjs .cjs\|\.cjs)" scripts deploy` finds no leftover deny-list wording; reason strings unchanged.

# Handoff — `ci-local-reuse-allowlist` (slice fix, non-roadmap)

Written by the `/10x-research` step of run `2026-11-08-reuse-allowlist`. Research is complete; no product code touched.
The next agent must not widen scope beyond audit F1 (only `reuse_from`'s predicate, its tests and the two wordings) and
must keep the reason strings `same tree` / `only context/ changed` unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-reuse-allowlist`, cut from `main` at `676f1db` |
| Commits | 2 on the branch: `docs(ci-local-reuse-allowlist): change identity (autonomous run)`, `docs(ci-local-reuse-allowlist): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (expected) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local-reuse-allowlist/research.md` | Research: path listing in `reuse_from`, probe of edge-case paths, exact allow-list match, reader set of `context/`, reason-text consumers, proposed single `tdd` phase |
| `context/changes/ci-local-reuse-allowlist/change.md` | Frontmatter `status: new` → `preparing` only |
| `context/changes/ci-local-reuse-allowlist/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local-reuse-allowlist` |
| Scratch-repo probe of `git diff --no-renames --name-only` + proposed predicate `context/* && \.(md|env)$` | rename lists both sides; deletion listed; space verbatim (allow); no-extension, dotfile, `.mts`, `.d.ts` run; non-ASCII and newline names C-quoted → run |
| `git ls-files context` extensions | 62 `.md`, 1 `.env`; 0 quoted paths, no dotfile, no extensionless file |
| `tsconfig.json`, `eslint.config.mjs`, `vitest.config.ts`, `.dockerignore`, `job_ops_check`, `scripts/image-smoke.sh` | read; code readers of `context/` = tsc and ESLint only |
| grep `reused` / `only context/ changed` / `same tree` | `scripts/ci-local.test.ts` reuse tests; archived ci-local `plan.md` ship-row regex; none in `context/foundation/` or the skill |
| Local gate | not run: docs-only step (baseline on `main` at `676f1db`: 276 tests in 16 files, inherited, unverified) |

## 4. Next command

`/10x-plan ci-local-reuse-allowlist`

## 5. Open

- Plan as ONE phase `Driver: tdd`, `Full e2e in phase gate: no` (research.md "Proposed phase shape").
- Edit points (symbols): `scripts/ci-local.sh` `reuse_from` predicate and header "Reuse" paragraph; `deploy/README.md`
  § 11 bullet **Reuse**; `scripts/ci-local.test.ts` `describe("reuse of a green parent")` — extend `it.each` "runs the job
  when %s" with `.mts`, `.cts`, `.json`, extensionless; add a `.env` reuse test; keep the `.md` reuse test.
- `.cts` reaches the gate via ESLint, not tsc (change.md correction); its test still expects the job to run.
- Non-ASCII `.md` names under `context/` never reuse (git quotes them); accepted cost, already true today.
- Out of scope: audit F2–F13 (incl. F11 in `reuse_from`); follow-ups in `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` not triggered.
- Ship note (contract): PR head gets a FULL `ci-local` run (scripts/ changed); the merge sha may reuse.

## 6. Autonomous decisions

- Research done locally, no sub-agents — rejected the skill's default parallel fan-out; why: one script function, three
  config files and one test block, all read directly; changes if the reader set had spanned unknown modules.
- Match form: regex `\.(md|env)$` on the whole path inside the existing loop (or equivalent `case`) — rejected `-z`
  parsing and basename splitting; why: git's quoting already pushes odd names to "run the jobs", and the end-anchored regex
  handles `x.md/y.ts`; changes if a slice needs non-ASCII `.md` names under `context/` to reuse.
- Allow list stays `.md`, `.env` (change.md decision 1) — no new evidence of other non-code files under `context/`; changes if
  a slice commits e.g. `.png` there.
- One `tdd` phase — rejected a separate docs phase; why: two wording lines, same commit as the predicate; changes if the plan
  review finds a second seam.

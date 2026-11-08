# Handoff — `ci-local-reuse-allowlist` (slice fix, non-roadmap)

Written by the `/10x-new` step of run `2026-11-08-reuse-allowlist`. The change identity exists; nothing in code is
touched yet. The next agent must not widen scope beyond audit F1: only `reuse_from`'s filter, its tests and the two
places that word the rule (F2–F13, including F11, stay out).

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-reuse-allowlist`, cut from `main` at `676f1db` |
| Commits | 1 on the branch: `docs(ci-local-reuse-allowlist): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (expected) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local-reuse-allowlist/change.md` | Change identity: problem, scope, source-claims-vs-repo table, related follow-ups, autonomous decisions |
| `context/changes/ci-local-reuse-allowlist/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local-reuse-allowlist` |
| `git show origin/docs/observability-audit-2026-11-08-ci-local:context/audits/observability/2026-11-08_2112-ci-local.md` | read; F1 confirmed against `scripts/ci-local.sh` `reuse_from` |
| `git ls-files context` extensions | 60 `.md`, 1 `.env`; no extensionless file |
| `tsconfig.json`, `eslint-config-next` `files`, `vitest.config.ts`, `.dockerignore`, `job_ops_check` | read; code readers of `context/` = tsc (`.ts .tsx .mts`) and ESLint (`.js .jsx .mjs .ts .tsx .mts .cts`) |
| Local gate | not run: docs-only step, no code changed (baseline on `main` at `676f1db`: 276 tests in 16 files, inherited, unverified) |

## 4. Next command

`/10x-research ci-local-reuse-allowlist`

## 5. Open

- Correction to the source: `.cts` is not in `tsconfig.json` `include`; its false green goes through ESLint (`pnpm lint`
  in `gate`), not tsc. The test for `.cts` must still expect the job to run.
- Places to edit later: `scripts/ci-local.sh` `reuse_from` and header comment ("Reuse" paragraph);
  `deploy/README.md` § 11 bullet **Reuse**; `scripts/ci-local.test.ts` `describe("reuse of a green parent")`.
- Keep reason strings `same tree` / `only context/ changed` (matched by regex in the archived ci-local plan's ship row).
- Follow-ups: none triggered; nearest ones in `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md`
  ("Harden the signal and lock windows", "Run the image smoke with a reduced environment") stay out of scope.
- Ship note (contract): the PR head gets a FULL `ci-local` run (scripts/ changed); the merge sha may reuse.

## 6. Autonomous decisions

- Allow list `.md`, `.env` only — rejected wider list / patched deny list; why: narrow costs a full run, wide is a
  false green; changes if a slice commits other non-code files under `context/` (e.g. `.png` screenshots in phase 2).
- Next step `/10x-research` instead of the skill's default `/10x-plan` — fixed by the step prompt; nothing changes it in this run.
- No `/10x-frame`: scope and fix direction fixed by the contract and confirmed in the repo; changes if research finds a
  `context/` reader an extension allow list cannot capture.
- Clipboard copy of the next command skipped (unattended run); the command is in § 4.

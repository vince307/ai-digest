---
change_id: ci-local-reuse-allowlist
title: Reuse in ci-local only for allow-listed non-code files under context/
status: archived
created: 2026-11-08
updated: 2026-11-08
archived_at: 2026-11-08T20:59:10Z
---

## Notes

Non-roadmap fix (no roadmap block, no roadmap edits). Source: observability audit 2026-11-08 finding **F1 (critical)**,
report `context/audits/observability/2026-11-08_2112-ci-local.md` on branch `origin/docs/observability-audit-2026-11-08-ci-local`
(PR #13, not merged). Run `2026-11-08-reuse-allowlist`, branch `feat/ci-local-reuse-allowlist`, base `main` at `676f1db`.

**Problem.** `scripts/ci-local.sh` `reuse_from` treats a diff as "only context/ changed" when every path is under
`context/` and does not match a DENY list of code extensions (`.ts .tsx .js .jsx .mjs .cjs`). Files the jobs do read
but the list misses (`.mts`, `.cts`) get `success "green on <parent12>, reused (only context/ changed)"` with no job run:
a false green that the orchestrator merges on (profile § 5 standing authorisation).

**In scope.**
- Replace the deny list with an ALLOW list of non-code extensions under `context/`; any other extension, and a file
  without an extension, disables reuse (the job runs).
- Tests in `scripts/ci-local.test.ts` (`describe("reuse of a green parent")`): `.mts` and `.cts` under `context/` run
  the job; an unknown extension runs the job; `.md` still reuses.
- Wording of the rule in the `scripts/ci-local.sh` header comment and `deploy/README.md` § 11 (bullet **Reuse**).

**Out of scope.** Audit findings F2–F13 (stay in PR #13), including F11 (reuse after the commit's own `failure`), which
also lives in `reuse_from`; any other script behaviour; the reuse reason strings `same tree` / `only context/ changed`
(the ci-local plan's ship row matches them by regex) — keep them unchanged.

**How far.** Merge after a green `ci-local` on the PR head (full run: the PR changes `scripts/`, so no reuse) and
impl-review `MERGE: CLEAR`; then the merge sha green (reuse allowed). No deploy.

### Source claims vs repo now (checked 2026-11-08 at `676f1db`)

| Source claim | Repo now | Correction |
|---|---|---|
| `reuse_from` decides "only context/ changed" with a deny list `.ts .tsx .js .jsx .mjs .cjs` | Confirmed: `[[ "$f" != context/* \|\| "$f" =~ \.(ts\|tsx\|js\|jsx\|mjs\|cjs)$ ]]` in `reuse_from` | none |
| `tsconfig.json` includes `**/*.mts` and does not exclude `context/` | Confirmed: `include` has `**/*.ts`, `**/*.tsx`, `**/*.mts`; `exclude` is `["node_modules", "designs"]` | none |
| A broken `context/**/*.mts` gets a reused success | Holds: `tsc` (job `gate`) reads it, the filter passes it | none |
| A broken `context/**/*.cts` gets a reused success (via `tsc`) | `tsconfig.json` does **not** include `**/*.cts`, so `tsc` does not read it. ESLint does: `eslint-config-next` config `next` has `files: ['**/*.{js,jsx,mjs,ts,tsx,mts,cts}']`, and `pnpm lint` (`eslint`) runs in `gate` with only `.next/ out/ build/ next-env.d.ts designs/` ignored | The `.cts` false green is real, but through **lint**, not typecheck. The code set is the union of tsc (`.ts .tsx .mts`) and ESLint (`.js .jsx .mjs .ts .tsx .mts .cts`) |
| Unknown extensions must disable reuse | Today nothing does: any extension outside the deny list reuses (audit [E]: `context/data.json` passes) | none (this is the fix) |
| "Decide the list from what context/ holds" | Tracked under `context/`: 60 `*.md` (incl. `context/START.md`) and 1 `*.env` (`context/foundation/autonomous-run.env`); no file without an extension. `context/.env` and `context/runs/` are gitignored, so never in a diff | Allow list = `.md`, `.env` (see Autonomous decisions) |
| Other jobs could read `context/` | `ops-check` lints only `deploy/*.sh`, `scripts/*.sh`, `deploy/ops/ad-ops*`; `.dockerignore` excludes `context`; Vitest `include` is `src/core/**`, `deploy/**`, `scripts/**` `*.test.ts`; `next build` builds `src/app` (its type check uses the same `tsconfig.json`) | No other reader beyond tsc/ESLint; the allow list covers them all anyway |
| Runbook § 11 / script header name the rule | Confirmed: `deploy/README.md` § 11 bullet **Reuse** and the `scripts/ci-local.sh` header ("touches only context/ paths that are not code (.ts .tsx .js .jsx .mjs .cjs)") both list the deny set | Both get the allow-list wording |
| (implied) Tests cover the reuse predicate | `scripts/ci-local.test.ts` `describe("reuse of a green parent")` has `.md` reuses, same tree, merge with PR head tree, `src/` file runs, `.ts` under `context/` runs, rename `src/`→`context/` runs, red parent, `CI_LOCAL_CONTEXT`, `--full`, `--no-status` | Add `.mts`, `.cts`, unknown extension (e.g. `.json`), no-extension file; keep `.md` reuses; optionally `.env` reuses |

No `context/foundation/lessons.md` exists, so no lesson applies.

### Open follow-ups whose `Trigger:` relates to this change

Grep of `context/archive/*/follow-ups/review-fixes.md`: no entry's `Trigger:` names this change, reuse, or the
reuse filter. The nearest ones, both in `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md`, stay out of scope:
- "Harden the signal and lock windows (impl-review F6, F7)" — `Trigger: a ci-local status seen stuck at pending, or two
  ad-ci runs observed at once`: not triggered (no such observation), touches `post_status`/lock, not `reuse_from`.
- "Run the image smoke with a reduced environment" — `Trigger: F-02 … or a commit not written by the maintainer or
  the run`: not triggered; `job_image`, not reuse.

## Autonomous decisions

1. **Allow list = `.md` and `.env` only** (suffix match on the path's last component, under `context/`).
   Rejected: a wider list (`.png .jpg .txt .yaml .json …`) — nothing like it is tracked under `context/` today, and
   `.json` can be imported by TS (`resolveJsonModule: true`); keeping the deny list and adding `.mts .cts` — that is the
   same failure mode for the next tool or extension. Why: an over-narrow list only costs a full run (safe); an
   over-wide one is a false green. What would change the answer: a slice that starts committing other non-code files
   under `context/` (e.g. phase-2 visual-gate screenshots `.png`) — add that extension with a reuse test then.
2. **Next step is `/10x-research`, not `/10x-plan`** (the skill's default): fixed by the step prompt; research will
   confirm the exact match form (bash `case`/regex, dotfiles, `.d.ts`) and the test fixtures. What would change it:
   nothing for this run.
3. **Framing not challenged with `/10x-frame`** although the input is "bug + fix": the contract fixes scope and the
   fix direction (allow list), and the repo check above confirms the cause. What would change it: research finding a
   reader of `context/` that an extension allow list cannot capture.
4. **Keep the reason string `only context/ changed`**: the archived ci-local plan's ship row matches
   `reused \((same tree|only context/ changed)\)`. What would change it: a reviewer requiring a new wording, with that
   regex updated in the same change.

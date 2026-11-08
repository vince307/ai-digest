# Reuse allow list in `ci-local` — Plan Brief

> Full plan: `context/changes/ci-local-reuse-allowlist/plan.md`
> Research: `context/changes/ci-local-reuse-allowlist/research.md`

## What & Why

`scripts/ci-local.sh` reuses a parent's green `ci-local` status when a commit touches only `context/` files outside a
deny list of code extensions. `.mts` (tsc), `.cts` (ESLint) and unknown extensions slip through and get a green status
with no job run — a false green the autonomous run merges on (observability audit F1, critical).

## Starting Point

`reuse_from` tests each changed path with `context/*` and the deny regex `\.(ts|tsx|js|jsx|mjs|cjs)$`; the header and
runbook § 11 enumerate the same deny set; the reuse test block covers `.md` reuse and `.ts` under `context/`.

## Desired End State

Reuse on "only context/ changed" happens only when every changed path is under `context/` and ends in `.md` or `.env`.
Anything else runs the jobs. Tests pin `.mts`, `.cts`, `.json`, extensionless and `x.md.mts`; docs say the same.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Filter type | Allow list, not a longer deny list | Closes the class (any future reader/extension), not the instance | Change |
| Allowed set | `.md`, `.env` under `context/` | Only types tracked there; over-narrow costs a run, over-wide is a false green | Change / Research |
| Match form | End-anchored regex `\.(md\|env)$` on the whole path | Minimal diff; git quoting already routes odd names to "run" | Research |
| Reason strings | Unchanged (`same tree`, `only context/ changed`) | Ship-row regex and tests match them | Change |
| Shape | One `tdd` phase incl. wording + seam sweep | Two wording lines describe the predicate they ship with | Research / Plan |
| Anchor row | Add `context/notes.md.mts` | Makes the "no end anchor" deliberate break go red | Plan |

## Scope

**In scope:** `reuse_from` predicate; reuse tests (+5 run rows, +1 `.env` reuse); script header "Reuse" paragraph;
`deploy/README.md` § 11 bullet **Reuse**.

**Out of scope:** audit F2–F13 (incl. F11 in `reuse_from`); any other script behaviour; reason strings; archived plans;
roadmap.

## Architecture / Approach

Red: new rows fail against the deny list. Green: invert the per-path condition to "under `context/` and allowed
extension". Then wording and a grep sweep. Proof is the stub suite (no Docker job needed for reuse) plus three
deliberate breaks on the regex.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Allow-list reuse predicate, test-first | No false green from code-like files under `context/` | Quoted `=~` RHS turning the regex into a literal |

**Prerequisites:** branch `feat/ci-local-reuse-allowlist`; Vitest and Docker (shellcheck) with the sandbox disabled.
**Estimated effort:** one short session.

## Open Risks & Assumptions

- Non-ASCII `.md` names under `context/` never reuse (git quotes them) — accepted, true today.
- A future non-code type under `context/` (e.g. `.png`) costs full runs until added with a test.

## Success Criteria (Summary)

- A commit adding `context/**/*.mts|*.cts|*.json` or an extensionless file runs the jobs; `.md`/`.env` still reuse.
- PR head gets a full green `ci-local` (`gate ops-check image passed (N min)`).

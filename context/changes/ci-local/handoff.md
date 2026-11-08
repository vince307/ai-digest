# Handoff — `ci-local` (slice fix:ci-local)

The `/10x-plan` step wrote this: `plan.md` (3 coarse phases, 30 Progress rows) and `plan-brief.md` are committed; `change.md` is `planned`. The next agent must not let any created/removed Docker object match CoiledSpring's names (`ci-local-*`, label `ci-local`, `ci-local-app:*`, `~/.cache/ci-local.lock`), and must never put `--platform` on a shared base image — the plan's Critical Implementation Details fix every name and filter.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local` (cut from `main` at `53c7bb4`) |
| Commits | 3 on this branch: change identity, research, `docs(ci-local): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 30 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/ci-local/plan.md` | full plan: 3 phases (P1 tdd frame+status+reuse+`gate`; P2 tdd `ops-check`+`image`+full real run; P3 impl workflows dispatch-only, profile, docs, follow-ups, seam sweep), Critical Implementation Details (names, filters, descriptions, reuse predicate, scratch-commit proof), Autonomous decisions, `## Progress` |
| `context/changes/ci-local/plan-brief.md` | two-page brief with the key-decision table |
| `context/changes/ci-local/change.md` | frontmatter `status: preparing → planned` only |
| `context/changes/ci-local/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/ci-local` |
| Criteria ↔ Progress mapping (awk count of each phase's Automated/Manual bullets vs Progress rows) | P1 8+1, P2 6+1, P3 9+5 — one-to-one |
| `grep -c '^Full e2e in phase gate: no' plan.md` | 3 (one per phase body; each also has `Driver:` and `Driver why:`) |
| `metadata-guard.mjs inspect` / `mark-planned` | change.md advanced to `planned` |
| `grep -c ci-local context/foundation/roadmap.md` | 0 → no roadmap edit |
| `docker image ls` (read-only) | present: `ubuntu:24.04`, `node:22.22.3-bookworm(-slim)`, `rhysd/actionlint:1.7.7`; absent: `node:22-bookworm`, `koalaman/shellcheck:v0.11.0` (first real run pulls them natively) |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed (baseline in contract: 225 tests in 15 files) |

## 4. Next command

`/10x-plan-review ci-local`

## 5. Open

- Known risks (plan "Known risks"): Docker Desktop sharing of `$TMPDIR` under `/var/folders` is inferred (fallback `/private/tmp`); `buildx --platform` vs an arm64 base tag (tag invariant check on every real run); bootstrap — PR head and merge sha get `ci-local` only from the ship step.
- Manual rows (human checklist): 3.13 [human] optional `scripts/ci-local.sh *` in `sandbox.excludedCommands`; 3.14 [human] acknowledge the narrowed reuse rule (code files under `context/` disable reuse). Reviewer rows 1.9, 2.7, 3.10; ship rows 3.11/3.12 `[reviewer] (CI at ship)` read `gh api repos/vince307/ai-digest/commits/<sha>/status` for `ci-local` `success` with description `gate ops-check image passed (N min)` or `green on <12-hex>, reused (same tree|only context/ changed)`.
- Follow-ups: Phase 3 writes `context/changes/ci-local/follow-ups/review-fixes.md` (F-02 image delivery; test-plan refresh; close ci-gate's "Widen the standing authorisation" at archive). ci-gate's "Google Fonts fetched at build" stays open, checkable via `scripts/ci-local.sh --log <sha> gate`.
- CoiledSpring status descriptions were read from its local CI script (`finish`, `reuse` block) read-only; nothing run there.

## 6. Autonomous decisions

- Nine research decisions taken as recommended except Q5: Node `node:<.nvmrc>-bookworm` pulled only when absent; `koalaman/shellcheck:v0.11.0`; derived file list + `git ls-files` pathspecs; no pnpm volume; no host time limit for `image`; leave unreachable `image` job; `CI_JOBS="gate ops-check image"`; sandbox exclusion as `[human]` row. Would change: maintainer preference or the first real run disproving an inference.
- Q5 reuse predicate narrowed (code extensions under `context/` disable reuse) — against the source's literal "when only context/ changed", so `[human]` row 3.14. Why: tsc/ESLint read code anywhere; narrowing cannot produce a false green. Would change: maintainer preferring the literal rule.
- 3 phases instead of research's 5: rejected a frame-with-stub-jobs phase (not a runnable vertical) and splitting workflows from profile (CI would stop while the profile still waits for it). Would change: Phase 1 too large for one agent → split frame from `gate`.
- Tests hermetic (fixture repos with a copy of the script), and phase real runs on scratch commit objects via `git commit-tree` (no ref moved; breaks never on the branch). Would change: nothing in this run.
- No subagents dispatched and no `AskUserQuestion` (contract): research already mapped the code; every open choice decided from research + contract. No `pbcopy` (unattended).

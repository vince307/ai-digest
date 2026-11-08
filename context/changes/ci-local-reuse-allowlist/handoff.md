# Handoff — `ci-local-reuse-allowlist` (slice fix, non-roadmap)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-08-reuse-allowlist`: the allow-list predicate is implemented and committed (`4dafad3`), change status `implemented`. The next agent reviews; do not push or post a real status before the ship step.

## 1. State

| | |
|---|---|
| Branch | `feat/ci-local-reuse-allowlist`, cut from `main` at `676f1db` |
| Commits | 4 docs commits + `4dafad3` (code) + a docs commit for the sha write-back and this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 3 (all Manual: 1.8 [reviewer], 1.9 [reviewer] at ship, 1.10 [human]) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local.sh` | `reuse_from` condition now `! "$f" =~ \.(md\|env)$` under `context/*`; header "Reuse" paragraph rewritten |
| `scripts/ci-local.test.ts` | `describe("reuse of a green parent")`: 5 new `it.each` rows (`.mts`, `.cts`, `.json`, extensionless, `.md.mts`) + `it("reuses it when only a .env under context/ changed …")` |
| `deploy/README.md` | § 11 bullet **Reuse** states the allow list |
| `context/changes/ci-local-reuse-allowlist/plan.md` | rows 1.1–1.7 ticked with `4dafad3` |
| `context/changes/ci-local-reuse-allowlist/change.md` | `status: implemented` |
| `context/changes/ci-local-reuse-allowlist/handoff.md` | this handoff |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests only, vitest `scripts/ci-local.test.ts`) | 5 failed / 52 passed: the five new "runs the job when …" rows, `AssertionError: expected '' to contain 'run -d'`; `.env` reuse test green |
| GREEN `vitest run scripts/ci-local.test.ts` | 57 passed |
| `bash -n scripts/ci-local.sh`; shellcheck v0.11.0 on `ci-local.sh`, `ci-local/gate.sh` | clean |
| Deliberate break (a) `json` added to the regex | red: `.json` row only; restored |
| Deliberate break (b) `$` anchor dropped | red: `context/notes.md.mts` row only; restored |
| Deliberate break (c) `context/*` test dropped | red: `src/a.md` row and the rename src/→context/ row; restored (`cmp` with saved copy identical) |
| Meta-check | every row spawns the real script with the stub docker/gh, so none copies the regex; (b) proves the end anchor, not only the extension set; (c) is caught by the `src/` rows because `.md` alone would otherwise pass |
| Seam sweep `rg "mjs \.cjs\|\.cjs\)\|niebędących kodem\|that are not code" scripts deploy` | no hits; reason strings `same tree` / `only context/ changed` unchanged |
| Scope `git diff main -- src Dockerfile deploy/ops scripts/image-smoke.sh scripts/ci-local/` | empty |
| Local gate: `pnpm lint`; typegen + `tsc --noEmit`; full `vitest run`; `pnpm build` | all OK; unit 282 tests in 16 files (baseline 276/16, +6 tests, +0 files) |
| E2E | skipped: `Full e2e in phase gate: no` (impl-review and CI run the full suite) |

## 4. Next command

`/10x-impl-review ci-local-reuse-allowlist`

## 5. Open

- Manual rows for humans: 1.8 [reviewer] read `reuse_from` + both wordings; 1.9 [reviewer] (CI at ship) PR head `ci-local` description `^gate ops-check image passed \([0-9]+ min\)$`; 1.10 [human] acknowledge the narrower reuse rule.
- Known risk (plan.md `## Known risks`): run `CI_RUN_CMD` only on the PR head, whose parents carry no `ci-local` status.
- Out of scope: audit F2–F13 (incl. F11 in `reuse_from`).

## 6. Autonomous decisions

- TDD gate: implementation did not exist (deny list present), so the driver stays `tdd`; no redirect to `/10x-implement`.
- Skill prompts (manual gate, commit message, next phase, dirty paths, epilogue review): decided in place; committed the planned set only (plan said commit message proposed; used `fix(ci-local-reuse-allowlist): … (p1)` per step prompt). Epilogue (status `implemented`) written in the docs commit, not a separate `chore` commit, to keep one write-back commit. Would change if the orchestrator wants the skill's separate epilogue commit.
- Wrapped the header comment to two lines (line length) — wording only.

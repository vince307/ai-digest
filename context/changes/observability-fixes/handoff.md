# Handoff — `observability-fixes` (slice none — non-roadmap fix slice)

Written by the `/10x-tdd observability-fixes phase 4` step of run `2026-11-10-s03-s04`. Phase 4 is committed (`b605fef`, driver `tdd`, no redirect). The next agent must not get wrong: the `ci-local.test.ts` lock tests now need a real `ps` (they fail inside the Bash sandbox, pass with it disabled), and a live lock holder is recognised by `ps -o command=` containing `ci-local.sh`.

## 1. State

| | |
|---|---|
| Branch | `feat/observability-fixes`, cut from `main` at `8eea528449a981ed08d4e936dc34a380a557764b` |
| Commits | Phase 4 `b605fef` on top of the Phase 3 handoff, plus this handoff/sha docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | not touched by this step (`plan_reviewed`) |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `scripts/ci-local/gate.sh`, `.github/workflows/ci.yml` | `typegen` and `tsc` are separate steps (headers `::: typegen`, `::: tsc`; ci.yml steps `typegen`, `typecheck`) |
| `scripts/ci-local.sh` | gh sha check: only 422 / `No commit found for SHA` is exit 2 "push it first", else `die "cannot ask GitHub about <sha>: <first line>"` (3); `sha_confirmed`, `error_guard`; `die` posts `error: <reason>` once in status mode after the sha is confirmed and before pending (silent for a live same-sha holder and for a refused pending); `post_final_to`; `recover_dead <pid> <sha> <start> <mode>` with a `$LOCK.orphan` record for a `--no-status` taker, read, validated and removed by the next status run; holder alive = `kill -0` and `ps -p -o command=` contains `ci-local.sh` |
| `scripts/ci-local.test.ts` | new: describe "job gate body"; cases in "lock", "dead-run recovery", "status hardening"; `liveHolder()` helper; GH stub prints the 422 text, new `broken-commits` file gives the x509 failure |
| `context/changes/observability-fixes/plan.md` | rows 4.1-4.5 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/observability-fixes` |
| RED (tests only, no stub needed: no new symbol) | 8 failed in `scripts/ci-local.test.ts`; first: `AssertionError: expected 3 to be +0` (foreign pid takeover); also `expected +0 not to be +0` (typegen failure exit), `expected 2 to be 3` (x509), `expected [] to deeply equal [ Array(1) ]` (Docker error post), `expected '' to be '<pid> <sha> ... status'` (orphan), `expected 'ad-ci: warning: could not mark dddddd…' to contain 'HTTP 502'` |
| GREEN `vitest run scripts/ci-local.test.ts` (sandbox disabled) | 86 passed |
| shellcheck (AGENTS.md command) / actionlint (ci, deploy, image) | exit 0, no output / exit 0, no output |
| `pnpm lint` / `next typegen && tsc --noEmit` / `pnpm build` | clean / clean / OK |
| `vitest run --passWithNoTests` (sandbox disabled) | 33 files (baseline 33, +0); 620 tests (Phase 3 handoff 611, +9; main 577) |
| Break (a) gate line rejoined with `&&` | red: the typegen case; restored. Meta-check: the test runs a copy of the real `gate.sh` with fake pnpm, so it proves the script, not a string |
| Break (b) every gh error reported as unknown | red: the x509 case; restored |
| Break (c) no orphan write | red: the orphan recovery case; restored |
| Break (d) `kill -0` only | red: the reused-pid takeover case; restored. Meta-check: that test also fails in the sandbox because `ps` is denied there, so it needs the sandbox off to be a real proof |
| E2E | skipped: phase says `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd observability-fixes phase 5`

## 5. Open

- **`[reviewer]` rows 1.5, 2.6, 2.7, 3.5, 4.6** unticked (4.6: gate log at ship shows `::: typegen` and `::: tsc` headers).
- **`[human]` rows** (plan Progress): 5.8 reinstall `deploy/ops/`; 6.11 first live `scripts/prod-drift.sh`; 6.12 C3 threshold; 6.13 T-3 egress proof at S-07; 6.14 confirm the summarise rate-limit stop.
- Local image tag `ai-digest:of-p2` can be removed.
- Docs owed to Phase 6: `AGENTS.md` lines for `fetch`, `transcripts`, `summarise` (see Phase 3 notes); `scripts/ci-local.sh` header comment still says "typegen + tsc" and does not mention the error-before-pending post or `$LOCK.orphan` (fix in Phase 6 docs, comment only); `deploy/README.md` § 11 likewise.
- Lock-takeover race (empty pid between `mkdir` and the record write) untouched, per plan Known risks.

## 6. Autonomous decisions

- **Foreign-pid test uses `sleep`, not the vitest pid**: the vitest worker's command line may contain the test path, so a spawned `sleep` (`exec -a` for the ci-local.sh holder) is deterministic. Would change: nothing.
- **Pre-existing lock tests updated**: the two that used `process.pid` as holder now use `liveHolder()` (a ci-local.sh-named process); the one-refusal recovery test became "retried once" and the two-refusal case asserts `HTTP 502`.
- **Orphan record validated and removed even when hostile** (status run), so it cannot linger. Would change: wanting to keep a hostile file for inspection.
- **`error_guard` also silences** the refused-pending die (existing test requires no post of any kind there). Would change: nothing.
- **Tests need `ps`**: three lock tests fail in the Bash sandbox only; full suite rerun with sandbox disabled is green.
- **Manual gate, commit message, unrelated dirty paths, mixed-phase question**: decided in place (planned set only, `feat(...)` title as production script code dominates, stop after the phase).

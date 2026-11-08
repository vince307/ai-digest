<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: ci-local pending recovery

- **Plan**: context/changes/ci-local-pending-recovery/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-11-08
- **Verdict**: APPROVED (after the in-review fix of F1)
- **Findings**: 0 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (F1 fixed in `83689e9`) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

Plan vs diff: every planned item is present (lock record by `printf … >"$LOCK.$$.tmp" && mv`, one-minute rule for a
record-less dir, `run`/`run_start` computed once before the record, `pending_posted=1` before the pending POST and
reset on refusal, `post_status_to` with `post_status` delegating, `recover_dead` after the traps and before the stale
sweep, `post_final` keeping `post_err`, `cleanup` fallback through `post_final` with LEFT PENDING on fd 4 and a
`left-pending` summary line, header + `deploy/README.md` § 11). Files changed: exactly `scripts/ci-local.sh`,
`scripts/ci-local.test.ts`, `deploy/README.md` and the change dir; `git diff --stat main -- src Dockerfile deploy/ops
scripts/image-smoke.sh scripts/ci-local/` is empty. No EXTRA, no MISSING. Seams: one retry helper (`post_final`, used
by `reuse_from`, `finish`, `cleanup`), one POST body (`post_status_to`); Phase 2 did not change a Phase 1 contract
(`post_final`'s visible output for `finish` is unchanged: the second try's stderr is re-emitted). No hook bypass: no
`settings.json` change, no `--no-verify` in the branch's commits.

## Findings

### F1 — Lock record fields used before validation (pid probe, start string)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh — lock block (`kill -0 "$holder"`), `recover_dead` (`dstart`)
- **Detail**: The plan's "Untrusted record" rule validated `holder` and `dsha` only inside `recover_dead`. The takeover
  probed `kill -0 "$holder"` with any string: a record holding `0` or `-1` made `kill -0` answer for the process group /
  every process, so the lock was refused forever ("another ad-ci run (pid -1) holds …", exit 3). `dstart` was never
  validated and went verbatim into the public status description (`error: interrupted (run …, started <dstart>)`) and
  onto the terminal in the `--no-status` notice (ANSI escapes included). No command injection: every use is quoted,
  `gh -f` sends a raw string, the URL uses only the 40-hex `dsha`, and `$CONTEXT` in the jq filter is pre-guarded —
  confirmed by a hostile record `…;$(touch${IFS}pwned)\e[2J` creating no file.
- **Fix**: probe only `^[1-9][0-9]*$` pids (anything else is a corrupt record → plain takeover), require the same in
  `recover_dead`, and replace a non-`YYYY-MM-DDTHH:MM:SSZ` `dstart` with `unknown`. Four tests in
  `describe("dead-run recovery")`: hostile start → `started unknown` in the POST and the notice, no ESC byte, no
  `pwned`; `it.each` negative pid / pid 0 / garbage → exit 0, no recovery POST, lock released.
- **Decision**: FIXED — `83689e9` (`fix(ci-local-pending-recovery): poprawki z impl-review`)

### F2 — Runbook **Logi** list misses a comma

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence (docs)
- **Location**: deploy/README.md § 11 bullet **Logi**
- **Detail**: "`<zadanie> success|failure|error <sekundy>` `reused <rodzic> <powód>` albo `left-pending …`" — the two
  first line kinds run together without a separator, so they read as one line.
- **Fix**: add the comma after the first line kind.
- **Decision**: FIXED — in the impl-review docs commit

### F3 — A TERM before the pending POST starts posts `error` on a commit that never had `pending`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh — pending block (`pending_posted=1` before `post_status pending`)
- **Detail**: Intended by the plan (Critical Implementation Details, state sequencing): the window is a few
  instructions wide and the outcome (`error: the run ended before the final status`) is truthful. Nothing to fix.
- **Decision**: ACCEPTED

### F4 — LEFT PENDING line ends with an empty reason when gh prints nothing

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh — `cleanup` (`… LEFT PENDING on GitHub (status $CONTEXT): $post_err`)
- **Detail**: Real `gh` always prints an HTTP or transport error on failure; an empty `post_err` would only leave a
  trailing `: `. The LEFT PENDING marker itself is still said. Recorded only.
- **Decision**: ACCEPTED

### F5 — Temp record `"$LOCK.$$.tmp"` stays behind when `mv` fails

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/ci-local.sh — lock block (`mv "$LOCK.$$.tmp" "$LOCK/pid" || die …`)
- **Detail**: Lives next to the lock (by design, so it never blocks `rmdir`), named per pid, harmless; only a failing
  filesystem reaches it. Recorded only.
- **Decision**: ACCEPTED

### F6 — Known risks carried from the plan

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: plan.md § Known risks
- **Detail**: Concurrent takeover (pre-existing), a `--no-status` taker consuming a dead status-mode record (phase
  agents always run `--no-status`; the notice names the sha and the repair — observed for real, see Success
  Criteria), GitHub newest-first ordering (run-id match bounds the worst case to "no recovery"), and the TERM test's
  timing (green in the real `gate` container: `scripts/ci-local.test.ts (72 tests)`). Still accurate; nothing new.
- **Decision**: ACCEPTED

## Success Criteria (observed in this review)

Baseline on main at `858f873`: 16 files / 282 tests. Branch after `83689e9`: 16 files / 301 tests = 282 + 15 (phases)
+ 4 (review), +0 files; `scripts/ci-local.test.ts` 57 → 76 (+12 Phase 1, +3 Phase 2, +4 review).

| Command (sandbox disabled where the profile says so) | Result |
|---|---|
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 16 files / 301 passed |
| `pnpm build` | OK |
| `/bin/bash -n scripts/ci-local.sh`; shellcheck v0.11.0 on `scripts/ci-local.sh scripts/ci-local/gate.sh` | clean |
| Real `scripts/ci-local.sh --no-status 03e778d…` (pre-fix HEAD) | exit 0: `gate success 28`, `ops-check success 19`, `image success 57`; gate log `✓ scripts/ci-local.test.ts (72 tests)`, `Tests 297 passed (297)` |
| Real `scripts/ci-local.sh --no-status 83689e9…` (fix commit) | exit 0: `ad-ci: all green: gate ops-check image`; summary `gate success 27`, `ops-check success 21`, `image success 5`; gate log `✓ scripts/ci-local.test.ts (76 tests)`, `Tests 301 passed (301)` |
| Real lock, live holder | run A (`--no-status --jobs ops-check`) holding the lock → second run: `ad-ci: error: another ad-ci run (pid 60042) holds …/ad-ci-local.lock`, exit 3 |
| Real takeover, `kill -9` of A's process tree | dead record `60042 83689e9… 2026-11-08T22:20:14Z no-status` left; taker: `ad-ci: removing containers left by an earlier, interrupted run`, ops-check success, exit 0, lock released |
| Real takeover with the dead record's mode set to `status` (pid really dead; mode edited by hand to reach the notice without a real status) | `ad-ci: an earlier run (83689e965616-61217, started 2026-11-08T22:21:01Z) died on 83689e965616fbe19733bdef7ae93915c0e030c1; its ci-local status may still be pending — run scripts/ci-local.sh 83689e965616fbe19733bdef7ae93915c0e030c1 with status to replace it`; exit 0; no gh call |
| Leftovers | no `ad-ci` container or `ad-ci-app:*` image, no lock, no ci-local process |
| Break: drop the run-id match in `recover_dead` | 2 red (pending naming another run, old-format pending); restored. Re-executes Phase 1 break (a) — the TDD RED evidence holds |
| Break: `dstart` validation → `|| true` | 1 red (hostile start); restored |
| Break: liveness probe accepts `^-?[0-9]+$` | 2 red (negative pid, pid 0); restored |
| Hook bypass | none: no `.claude/settings.json` in the diff, no muted hook, no `--no-verify` |

## Reviewer rows

- 1.7 — PASS after F1: record written by rename; a record-less dir younger than a minute is refused (`find -mmin -1`);
  recovery posts only on `pending ` + `(run <dead id>,` from a status-mode taker; record fields are validated before
  any use (pid, sha, mode, start — the pid probe and the start were not before `83689e9`); header and § 11 say that.
- 2.8 — PASS: `cleanup` calls `post_final error …` once (one retry inside it, no second loop); on failure LEFT PENDING
  goes to fd 4 with `$post_err`, and `left-pending <context> <message>` to `summary`; the EXIT trap does not change the
  exit code (tests: exit 3 kept in the refused-twice and in-job cases); § 11 **Status**/**Logi** say exactly that
  (comma fixed, F2).
- 2.9, 2.10 — left open for the ship step. 2.9 is proven by `gh api repos/vince307/ai-digest/commits/<PR head>/statuses`
  (a `ci-local` `pending` matching `running: gate ops-check image (run <sha12>-<pid>, start <UTC>)` and a newest
  `success` `gate ops-check image passed (N min)`). 2.10 is proven by `scripts/ci-local.sh --log <PR head> gate` with
  ANSI stripped; after `83689e9` the expected line is `✓ scripts/ci-local.test.ts (76 tests)` (72 + 4 review tests),
  not 72 — the Phase 2 Manual bullet in plan.md now says 76; the Progress row title is left as written (titles are never renamed).
- 2.11 — `[human]`, unchanged.

MERGE: CLEAR — no open critical; F1 fixed with tests, F2 fixed; all suites green on the branch and in a real `ci-local` run.

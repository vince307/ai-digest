# ci-local pending recovery Implementation Plan

## Overview

Close observability-audit findings F2 and F3 (both HIGH): `scripts/ci-local.sh` can leave a commit's `ci-local`
status `pending` forever without saying so. F2: a run killed by SIGKILL / power loss / the harness never runs its EXIT
trap, the lock holds only a pid and the pending description names no run, so the next run takes the lock over without
knowing which sha hangs. F3: when the final status and the `cleanup` fallback `error` are both refused, the terminal
never says the commit was LEFT PENDING and gh's stderr is lost. The fix records the run in the lock and in the pending
description, recovers a dead run's pending on takeover, closes two lock/signal windows from the ci-local follow-up
(parts (a) and the pending half of (b)), and makes the failed fallback retry once and then report loudly. Non-roadmap
fix; ships to a merge after a green full `ci-local` on the PR head and impl-review `MERGE: CLEAR`; no deploy.

## Current State Analysis

- Lock (`scripts/ci-local.sh`, block "One run at a time"): `mkdir "$LOCK"`; on failure read `$LOCK/pid`; a live holder
  (`kill -0`) → `die` exit 3; otherwise `rm -f "$LOCK/pid"`, `rmdir`, `mkdir`; then `echo $$ >"$LOCK/pid"` (non-atomic,
  after the `mkdir`). A dir without a pid file is taken over at once — research [E6] observed a second run steal a lock
  whose holder was between `mkdir` and the pid write.
- Pending: `post_status pending "running: ${jobs[*]}" || die …; pending_posted=1`. A TERM during the POST is handled
  after the child exits and before `pending_posted=1` (research [E1]/[E1c]), so `cleanup` skips its `error` post.
- `post_status` hard-codes `$sha` in `repos/{owner}/{repo}/statuses/$sha`; descriptions are cut to 140 chars.
- `cleanup` fallback: `post_status error "error: ${err_reason:-…}" 2>/dev/null || true` — one silent try, nothing on
  failure. `post_final` (silent try, `sleep CI_LOCAL_RETRY_SLEEP`, visible second try) is used by `finish` and
  `reuse_from` only.
- Inside a job (`"job_$job" >>"$logs/$job.log" 2>&1`) the EXIT trap's stderr goes to the job log, not the terminal
  (research [E7], bash 3.2.57 and 5.2.21); only fd 4 (`exec 4>&2`) reaches the terminal. This corrects `change.md`'s
  "fd 4 is not required".
- `reuse_from` already reads a commit's newest `ci-local` status with
  `gh_ api …/commits/<p>/status --jq '[.statuses[] | select(.context == "<CONTEXT>")][0]…'`; `$CONTEXT` is guarded by
  `^[A-Za-z0-9._/-]+$`.
- `run="${sha:0:12}-$$"` (container label value) is set right after the lock, before the pending POST.
- Tests (`scripts/ci-local.test.ts`): `DOCKER_STUB`/`GH_STUB` driven by files in `STUB_DIR` (`refuse-<state>` countdown,
  `refusals`, `statuses` lines `state|ctx|desc`, `green-`/`red-<sha>`); four tests assert the old exact pending
  description `pending|ci-local|running: gate ops-check image` (`describe("job gate")` "a failing job exits 1…",
  `describe("commit status")` "posts pending then success…", `describe("status hardening")` "posts error: <reason>…",
  `describe("reuse of a green parent")` "runs the job when %s").
- Docs claiming "never left pending": script header lines "One run at a time per machine (the lock holds the pid …)"
  and "… posts `error: <reason>`, so a commit is never left pending"; `deploy/README.md` § 11 bullets **Jeden przebieg
  naraz**, **Status**, **Logi**.
- Baseline measured on this branch at `0f7cc7e`: Vitest 16 files / 282 tests, `scripts/ci-local.test.ts` 57 tests.
- No `context/foundation/lessons.md`, so no lesson applies.

## Desired End State

- `$LOCK/pid` holds one line `<pid> <sha> <start> <mode>`, written atomically (temp file next to the lock dir + `mv`);
  a lock dir without a record is refused while younger than one minute and taken over when older.
- The pending description is `running: <jobs> (run <sha12>-<pid>, start <UTC ISO>)` (≤ 140 chars), and `pending_posted`
  is set before the POST (cleared again when the POST is refused).
- A status-mode run that takes over a dead `mode=status` lock posts `error: interrupted (run <dead id>, started
  <dstart>)` on the dead sha only when that sha's newest `ci-local` status is `pending` and names `run <dead id>`; a
  refused recovery POST only warns. A `--no-status` run prints the dead sha and never calls gh.
- The `cleanup` fallback retries once through `post_final`; on final failure it writes
  `ad-ci: error: <sha> LEFT PENDING on GitHub (status <context>): <gh stderr>` on fd 4 and
  `left-pending <context> <gh stderr, one line>` into `summary`.
- Header and runbook § 11 describe the record, the recovery, the LEFT PENDING report and the new summary line; the
  stale-pending threshold for `ci-status.sh` is a recorded follow-up.

### Key Discoveries:

- `scripts/ci-local.sh` lock block, `cleanup`, `post_status`, `post_final`, `reuse_from` — the only code touched.
- `read -r holder dsha dstart dmode <"$LOCK/pid" || true` parses the new record and the old pid-only line (research
  [E2]); `find "$LOCK" -maxdepth 0 -mmin +1 | grep -q .` is the portable age test (research [E3]).
- `err="$(post_status … 2>&1)"` captures gh's stderr (stdout is already discarded inside `post_status`; research [E4]).
- Run-id match in the description makes recovery exact without clocks (research § 3).

## What We're NOT Doing

- Audit F4–F13 (stay in PR #13), incl. F5 (`die` before pending posting `error`) and F10 (`summary` exit line for
  every death).
- The stale-pending age threshold in `.claude/skills/10x-autonomous-run/scripts/ci-status.sh` (skill-owned, gitignored):
  recorded as a follow-up in Phase 2.
- Part (c) of the ci-local follow-up "Harden the signal and lock windows" (signal between a posted success and
  `final_done=1`): setting `final_done` before the final POST would trade an overwritten success for a possibly silent
  pending — the opposite of this change; and `trap … TERM` → exit 143: exit-code contract, not "left pending".
- A host in the lock or description (one Mac; `change.md` decision 3).
- Recovery from a run that ends by reuse or by an early `die` (they never take the lock; the next full run recovers).
- Editing archived plans or follow-ups, `context/foundation/`, `.claude/`, the roadmap (no row has this Change ID).
- Posting a real status or pushing from a phase agent (`--no-status` and stubs only; ship step posts).

## Implementation Approach

Test-first in two vertical phases on the same three files. Phase 1 owns the lock record, the pending description and
ordering, and the cross-process recovery (F2 + follow-up (a)/(b)); Phase 2 owns the in-process fallback (F3), reusing
`post_final`, then sweeps the seams. Each phase extends the stubs only as far as its tests need, updates the doc
bullets it changes the truth of, and is green on its own.

## Critical Implementation Details

- **State sequencing**: `pending_posted=1` goes *before* the pending POST and back to `0` on refusal before `die`;
  otherwise a refused pending triggers an `error` POST and (Phase 2) a false LEFT PENDING. The run id and start string
  are computed once, before the lock record is written, and reused in the record and the description.
- **Lock record temp file** lives next to the lock dir (`"$LOCK.$$.tmp"`), never inside it: a run killed between write
  and `mv` must not leave an unknown file that makes `rmdir` fail forever. Ownership check in `cleanup` compares the
  record's first word with `$$`.
- **Untrusted record**: fields read from `$LOCK/pid` go into a gh URL and `kill -0`: use them only when `holder` is
  digits and `dsha` is 40-hex; anything else → plain takeover without recovery.
- **fd 4**: every message `cleanup` writes for the terminal goes to fd 4 (research [E7]).
- **`set -e` and `post_err`**: a bare `post_err="$(post_status …)"` that fails exits under `set -e`; write it as a
  condition (`if post_err="$(post_status … 2>&1)"; then return 0; fi`) and keep every `post_final` caller in `||` /
  `if` context (plan review F7).

## Phase 1: Lock record and dead-run recovery (F2), test-first

Driver: tdd
Driver why: none of the record, the age rule, the run id or the recovery exists yet, and each has a spawn test with the existing `docker`/`gh` stubs that fails today.
Full e2e in phase gate: no

### Overview

Write the run into the lock and the pending description, close the unwritten-record and pending-signal windows, and
recover a dead run's pending on takeover.

### Changes Required:

#### 1. Stubs and tests (red first)

**File**: `scripts/ci-local.test.ts`

**Intent**: Pin every new lock/recovery behaviour on the real script before changing it.

**Contract**:
- `GH_STUB`: every accepted POST also appends `<target sha>|state|ctx|desc` to `posts` (target = last path segment of
  `repos/{owner}/{repo}/statuses/<sha>`); a GET of `…/commits/<p>/status` whose `--jq` contains `.description` answers
  the content of `newest-<p>` when present (the existing `green-`/`red-` branch for `reuse_from` stays); a POST with
  `state=pending` while `hold-pending` exists touches `pending-in-flight`, sleeps 2 s, then touches `pending-done`
  before recording.
  `statuses` keeps its format.
- `DOCKER_STUB`: on `run`, copy `$CI_LOCAL_LOCK/pid` to `lock-seen` (once) so a test can read the record mid-run.
- Update the four exact pending assertions to a regex
  `^pending\|ci-local\|running: gate ops-check image \(run [0-9a-f]{12}-\d+, start \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\)$`.
- New tests (+12): in `describe("lock")`: (1) the record seen mid-run is `<pid> <sha> <ISO start> status` (and
  `no-status` with `--no-status`, same test); (2) a fresh lock dir without a record → exit 3, message contains
  `no record yet`, dir intact; (3) the same dir aged 10 min (`utimesSync`) → taken over, exit 0, lock released.
  New `describe("dead-run recovery")`: (4) dead holder (`spawnSync("true").pid`) with record `<pid> <deadsha> <start>
  status`, `newest-<deadsha>` = `pending running: gate ops-check image (run <deadsha12>-<pid>, start …)` → exit 0,
  `posts` has `<deadsha>|error|ci-local|error: interrupted (run <deadsha12>-<pid>, started <start>)`, then this run's
  pending and success on `sha`; (5–7) `it.each` no POST to `<deadsha>` when the newest status is `success …`, a
  pending naming another run id, or an old-format `pending running: gate ops-check image`; (8) the same dead record
  with `--no-status` → exit 0, stderr names `<deadsha>`, `gh-calls` absent; (9) the recovery POST refused
  (`refuse-error=1`) → exit 0, stderr warns, own statuses still pending then success. In `describe("status
  hardening")`: (10) pending description ≤ 140 chars and matches the regex above; (11) `refuse-pending=1` → exit 3,
  no status, one refusal, no `error` POST (regression guard, green before and after); (12) TERM during the pending POST:
  async `spawn`, `hold-pending`, poll (≤ 20 ms) for `pending-in-flight`, `kill(child.pid, "SIGTERM")`, then assert
  `pending-done` does not exist yet (else fail with a timing message: the TERM did not land during the POST) → exit 130, `statuses` =
  pending then `error|ci-local|error: the run ended before the final status` (test timeout 15 s).
- The existing lock tests stay unchanged and green (pid-only record = plain takeover; `keep` dir → exit 3 on both age
  branches).
Expected red before the fix: (1), (2), (4), (8), (9), (10), (12) and the four regex updates; (3), (5–7), (11) are
green before and after (they pin what must not happen).

#### 2. Lock record and age rule

**File**: `scripts/ci-local.sh` (lock block, `cleanup` lock release)

**Intent**: The lock says which run holds it, cannot be stolen before it says so, and is released only by its owner.

**Contract**: before taking the lock compute `run="${sha:0:12}-$$"` and `run_start="$(date -u +%Y-%m-%dT%H:%M:%SZ)"`.
Takeover reads `read -r holder dsha dstart dmode <"$LOCK/pid" 2>/dev/null || true`; live digit holder → `die` as
today; empty holder and the dir younger than one minute → `die "another ad-ci run is taking $LOCK (no record yet)"`
(exit 3); otherwise remove `pid`, `rmdir`, `mkdir` as today. Then
`printf '%s %s %s %s\n' "$$" "$sha" "$run_start" "<status|no-status>" >"$LOCK.$$.tmp" && mv "$LOCK.$$.tmp" "$LOCK/pid"`
(failure → `die`). `cleanup` releases the lock only when the record's first word equals `$$`.

#### 3. Pending description and ordering

**File**: `scripts/ci-local.sh` (pending block)

**Intent**: The pending status names the run; a signal during its POST still leads to `error`.

**Contract**: description `running: ${jobs[*]} (run $run, start $run_start)`; `pending_posted=1` before the POST;
on refusal `pending_posted=0` then the existing `die`.

#### 4. Recovery on takeover

**File**: `scripts/ci-local.sh` (`post_status_to`, new `recover_dead`, called after the traps are set and before the
stale sweep)

**Intent**: The next run closes the pending a killed run left, never overwriting a newer status.

**Contract**: `post_status_to <sha> <state> <description>` does the POST; `post_status <state> <desc>` delegates with
`$sha`. `recover_dead` runs only when the takeover found a dead record with digit `holder`, 40-hex `dsha` and
`dmode == status`. Status mode: read `"\(.state) \(.description)"` of the newest `$CONTEXT` status of `dsha` (same
call shape as `reuse_from`); when it starts `pending ` and contains `(run ${dsha:0:12}-$holder,` →
`post_status_to "$dsha" error "error: interrupted (run <dead id>, started $dstart)"`; a refused POST or a
failed GET → `log`-style warning on stderr naming `dsha` and the dead run id, the run continues. `--no-status`: print
`ad-ci: an earlier run (<dead id>, started <dstart>) died on <dsha>; its ci-local status may still be pending — run scripts/ci-local.sh <dsha> with status to replace it`
on stderr, no gh call (this takeover consumes the dead record: no later run will recover it).

#### 5. Wording

**File**: `scripts/ci-local.sh` header ("One run at a time …", the commit-status paragraph), `deploy/README.md` § 11
bullets **Jeden przebieg naraz** and **Status** (Polish, tool names in English)

**Intent**: Docs state the record, the age rule, the run id in the pending description and the recovery.

**Contract**: header and § 11 name the record `<pid> <sha> <start> <mode>`, the one-minute rule for a record-less dir,
the description `running: <jobs> (run <sha12>-<pid>, start <UTC>)`, and that the next run to take the lock, when it is a status-mode run, posts
`error: interrupted …` on a killed run's sha only while its newest status is still that run's pending (a `--no-status`
taker only prints the sha and how to repair it). The sentence
"so a commit is never left pending" is replaced by what is true after this phase (killed run → repaired by the next
status-mode run); the fallback wording is left for Phase 2.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changes applied, `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) fails the new tests (1), (2), (4), (8), (9), (10), (12) and the four regex-updated pending assertions; (3), (5–7), (11) and every untouched test pass
- Green: after the script changes, `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) passes, 57 + 12 = 69 tests
- Shell lint: `/bin/bash -n scripts/ci-local.sh` exits 0 and `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 scripts/ci-local.sh scripts/ci-local/gate.sh` (sandbox disabled) prints nothing
- Deliberate break + meta-check: (a) drop the run-id condition from `recover_dead` → the "pending naming another run id" and "old-format pending" rows go red; (b) move `pending_posted=1` back after the POST → test (12) goes red; (c) drop the age test (take a record-less dir at once) → test (2) goes red. Each restored; handoff records the meta-check: (a) proves the identity match, not only the `pending` state check; (12) proves the ordering only because the stub's `pending-in-flight` marker shows the TERM landed during the POST
- Scope: `git diff --stat main -- src Dockerfile deploy/ops scripts/image-smoke.sh scripts/ci-local/` is empty; `git diff main --stat` lists only `scripts/ci-local.sh`, `scripts/ci-local.test.ts`, `deploy/README.md` and `context/changes/ci-local-pending-recovery/`
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 282 tests in 16 files measured on the branch + delta +12 tests, +0 files); `pnpm build`

#### Manual Verification:

- [reviewer] Read the lock block, `recover_dead` and the two doc passages together: the record is written by rename, a record-less dir younger than a minute is never taken, recovery posts only on `pending` + matching run id from a status-mode run, record fields are validated before use, and header + § 11 say exactly that

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`. No real Docker job run
and no real status: the stub suite proves the behaviour.

---

## Phase 2: Loud failed fallback (F3) and seam sweep, test-first

Driver: tdd
Driver why: the `cleanup` retry and the LEFT PENDING report do not exist, and refusing the `error` POST with the existing `refuse-error` stub file makes a failing test lead them.
Full e2e in phase gate: no

### Overview

Retry the fallback `error` once through `post_final`; when it still fails, say LEFT PENDING with gh's stderr on the
terminal (fd 4) and in `summary`; then sweep the seams of both phases and record the `ci-status.sh` follow-up.

### Changes Required:

#### 1. Stub and tests (red first)

**File**: `scripts/ci-local.test.ts`

**Intent**: Pin the retry and the loud report, including the inside-a-job path.

**Contract**: `GH_STUB`: a refused POST also prints `gh: HTTP 502 refused <state>` on stderr. New tests (+3) in
`describe("status hardening")`, all with `CI_LOCAL_RETRY_SLEEP=0`: (1) `refuse-success=2`, `refuse-error=2` → exit 3,
stderr contains `LEFT PENDING` and `HTTP 502 refused error`, `run(["--log", sha]).out` contains a line starting
`left-pending ci-local `, `refusals` = 4, last status `pending`; (2) `refuse-success=2`, `refuse-error=1` → exit 3,
last status `error|ci-local|error: the final status…`, `refusals` = 3, no `LEFT PENDING` in stderr; (3) `run-rc=1`,
`refuse-error=2` → stderr (the terminal) contains `LEFT PENDING` although the `die` happened inside job `gate`.
Expected red before the fix: (1), (3); (2) is red too (today's single silent try leaves `pending`).

#### 2. Fallback retry and report

**File**: `scripts/ci-local.sh` (`post_final`, `cleanup`)

**Intent**: One retry like the final status; a commit left pending is said out loud, with the reason.

**Contract**: `post_final <state> <desc>` keeps its behaviour (silent first try, `sleep "${CI_LOCAL_RETRY_SLEEP:-2}"`,
second try) but captures the second try's stderr into a global `post_err` (`post_err="$(post_status … 2>&1)"`) and
re-emits it on stderr on failure, so `finish`'s visible output is unchanged. `cleanup` replaces the silent
`post_status error … || true` with `post_final error "error: …"`; on failure:
`echo "ad-ci: error: $sha LEFT PENDING on GitHub (status $CONTEXT): $post_err" >&4` and
`echo "left-pending $CONTEXT $(tr '\n' ' ' <<<"$post_err")" >>"$logs/summary"`. `cleanup` must not abort under
`set -e` and must not change the exit code.

#### 3. Wording

**File**: `scripts/ci-local.sh` header (commit-status paragraph, Logs line), `deploy/README.md` § 11 bullets **Status**
and **Logi**

**Intent**: Docs state the retry, the LEFT PENDING report and the new summary line kind.

**Contract**: header and § 11 say: a run that ends after `pending` posts `error: <reason>` (retried once); if GitHub
refuses that too the terminal says `LEFT PENDING` with gh's message and `summary` gets
`left-pending <context> <message>`; a killed run is repaired by the next status-mode run (Phase 1). **Logi** lists the
new line kind next to `<zadanie> success|failure|error <sekundy>` and `reused <rodzic> <powód>`.

#### 4. Follow-up record

**File**: `context/changes/ci-local-pending-recovery/follow-ups/review-fixes.md` (new)

**Intent**: Keep the out-of-scope items findable by later slices.

**Contract**: entries, each with a `Trigger:` line: (1) stale-pending age threshold in
`.claude/skills/10x-autonomous-run/scripts/ci-status.sh` (`limit`, skill owner; audit F2 § 6 point 3) — Trigger: a
`ci-status --watch` waiting out its hour on a pending left by a killed run, or the next 10x-autonomous-run skill update;
(2) note that parts (a) and the pending half of (b) of `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md`
"Harden the signal and lock windows" are done here, part (c) and TERM 143 stay open there — Trigger: a `ci-local`
success seen overwritten by `error`.

#### 5. Seam sweep

**Intent**: Nothing stale or duplicated left by either phase.

**Contract**: one retry helper (`post_final`) used by `finish`, `reuse_from` and `cleanup` — no second retry loop;
`post_status` delegates to `post_status_to` (no second POST body); no doc line still says the lock holds only the pid
or that a commit is never left pending; header usage/exit lines unchanged; test titles describe what they assert;
the comment above `cleanup` matches its new behaviour; archived plans and follow-ups untouched.

### Success Criteria:

#### Automated Verification:

- Red first: with only the test changes applied, `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) fails exactly the three new tests; every Phase 1 test passes
- Green: after the script changes, `node_modules/.bin/vitest run scripts/ci-local.test.ts` (sandbox disabled) passes, 69 + 3 = 72 tests
- Shell lint: `/bin/bash -n scripts/ci-local.sh` exits 0 and `docker run --rm -v "$PWD:/mnt:ro" -w /mnt koalaman/shellcheck:v0.11.0 scripts/ci-local.sh scripts/ci-local/gate.sh` (sandbox disabled) prints nothing
- Deliberate break + meta-check: (a) write the LEFT PENDING line to `>&2` instead of `>&4` → test (3) goes red while test (1) stays green; (b) call `post_status` once instead of `post_final` in `cleanup` → test (2) goes red; (c) drop the `summary` line → test (1) goes red. Each restored; handoff records the meta-check: (a) proves the fd-4 routing (research [E7]), not merely that the message exists
- Seam sweep: `rg -n "never left pending|lock holds the pid of the run|blokada trzyma pid;" scripts deploy` prints nothing; `rg -n "2>/dev/null \|\| true" scripts/ci-local.sh` shows no `post_status` call; `rg -c "post_final" scripts/ci-local.sh` ≥ 4 (definition + `finish`, `reuse_from`, `cleanup`); `follow-ups/review-fixes.md` exists with two `Trigger:` lines
- Scope: `git diff --stat main -- src Dockerfile deploy/ops scripts/image-smoke.sh scripts/ci-local/` is empty; `git diff main --stat` lists only `scripts/ci-local.sh`, `scripts/ci-local.test.ts`, `deploy/README.md` and `context/changes/ci-local-pending-recovery/`
- Local gate green in contract order: `pnpm lint`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false`; `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled; baseline 282 tests in 16 files measured on the branch + delta +15 tests, +0 files); `pnpm build`

#### Manual Verification:

- [reviewer] Read `cleanup`, `post_final` and § 11 **Status**/**Logi** together: one retry, LEFT PENDING on fd 4 with gh's message, a `left-pending` summary line, unchanged exit codes, and docs that say exactly that
- [reviewer] (CI at ship) PR head: `gh api repos/vince307/ai-digest/commits/<PR head sha>/statuses` lists a `ci-local` `pending` whose `description` matches `^running: gate ops-check image \(run [0-9a-f]{12}-[0-9]+, start [0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z\)$`, and the newest `ci-local` status is `success` matching `^gate ops-check image passed \([0-9]+ min\)$` (full run: the PR changes `scripts/ci-local.sh`, and no earlier branch commit carries a status)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <PR head sha> gate`, ANSI stripped (`sed 's/\x1b\[[0-9;]*m//g'`), has a line matching `✓ scripts/ci-local\.test\.ts \(76 tests\)` (72 after Phase 2, + 4 from impl-review `83689e9`) — the same line kind seen as `✓ scripts/ci-local.test.ts (57 tests) 3064ms` in `scripts/ci-local.sh --log ff230ba8464a3f63832cf8dc620c11213dae292c gate`
- [human] Real kill: start `scripts/ci-local.sh <sha of a throwaway pushed commit>` with status, `kill -9` its pid once `pending` is posted, then run `scripts/ci-local.sh` with status again; the first sha gets `error: interrupted (run …)` and the second run proceeds (needs real GitHub statuses on a sha that does not matter, so the run cannot do it)

**Implementation Note**: Phase blocks use plain bullets; the checkboxes live in `## Progress`. The real-kill row is a
maintainer checklist item; nothing in the run posts a status outside the ship step.

---

## Testing Strategy

### Unit Tests:

- `scripts/ci-local.test.ts`: lock record (status/no-status), record-less dir fresh/old, recovery post, three no-post
  cases, `--no-status` notice, refused recovery, pending description shape and length, refused pending, TERM during
  the pending POST, refused fallback (LEFT PENDING + summary), fallback retry success, LEFT PENDING from inside a job.
  Existing lock, status-hardening and reuse tests keep passing (four with the pending regex).

### Integration Tests:

- The `gate` job of the ship's full `ci-local` run executes the same suite in `node:<.nvmrc>-bookworm` (bash 5); the
  TERM test also proves the deferred-trap behaviour there.

### Manual Testing Steps:

1. Ship step: `scripts/ci-local.sh <PR head sha>` (status on) → full run; check the pending and success descriptions.
2. Maintainer: the real-kill check from Phase 2 on a throwaway commit.

## Performance Considerations

One extra GET (and at most one POST) only on a takeover of a dead status-mode lock; the TERM test adds ~2 s to the suite.

## Migration Notes

An old pid-only lock left by a pre-change run is taken over as today, without recovery. Rollback = revert the merge.

## References

- Change: `context/changes/ci-local-pending-recovery/change.md`
- Research: `context/changes/ci-local-pending-recovery/research.md` (experiments E1–E7)
- Format example: `context/archive/2026-11-08-ci-local-reuse-allowlist/plan.md`
- Follow-up source: `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` "Harden the signal and lock windows"
- Audit F2/F3, § 6 point 3: `context/audits/observability/2026-11-08_2112-ci-local.md` on branch
  `origin/docs/observability-audit-2026-11-08-ci-local` (PR #13)
- Code: `scripts/ci-local.sh` lock block, `post_status`, `post_final`, `reuse_from`, `cleanup`, header;
  `scripts/ci-local.test.ts` `GH_STUB`, `DOCKER_STUB`, `describe("lock")`, `describe("status hardening")`;
  `deploy/README.md` § 11

## Known risks

- **Concurrent takeover** (plan review F5): two runs reading the same dead record at once can both take the lock (the
  second's `rm -f "$LOCK/pid"` removes the first's fresh record) — pre-existing, needs two starts within milliseconds;
  recovery then posts the same `error` at most twice, and the run-id match keeps it off any live run's pending.
- **`--no-status` taker consumes the dead record** (plan review F2): phase agents always run `--no-status`, so a killed
  status run followed by a phase-agent run is not recovered automatically; the notice names the sha and the repair.

- **TERM test timing** in a loaded CI container: it waits on a marker file, not a fixed delay, and the stub holds the
  POST for 2 s; the `pending-done` check turns a late TERM into a visible timing failure instead of a false green (plan
  review F4); if it still flakes, raise the hold, never drop the marker wait or the `pending-done` check.
- **GitHub "newest status" ordering**: recovery relies on `statuses[]` newest-first per context, as `reuse_from` does;
  the run-id match keeps a wrong order from overwriting another run's status (worst case: no recovery).

## Autonomous decisions

- **Two coarse `tdd` phases** (F2 + windows, then F3 + sweep), as research proposed. Rejected: one phase (larger
  red→green loop) and a docs-only phase. Would change it: plan review finding Phase 2's `post_final` change couples
  the phases more than the files already do.
- **Record-less lock threshold one minute** (`find -mmin +1`). Rejected: taking it at once (race (a), [E6]) or a
  longer wait. Why: the write window is microseconds; a minute keeps a crash-at-`mkdir` lock recoverable soon. Would
  change it: a filesystem where `find -mmin` is unavailable.
- **`post_status_to <sha>` with `post_status` delegating**. Rejected: a subshell overriding `sha` (hides the target).
  Would change it: nothing.
- **`cleanup` reuses `post_final`, extended with `post_err`**. Rejected: an inline second retry loop (duplicate
  helper the seam sweep would flag). Would change it: `finish`'s visible output changing (the re-emit keeps it).
- **Async SIGTERM test for window (b)** instead of review-only. Why: it is red today and pins the ordering in both
  bash 3.2 and 5. Would change it: flakiness in the `gate` container — then hold longer, else downgrade to a
  `[reviewer]` check with [E1] as evidence.
- **Wording**: `error: interrupted (run <id>, started <start>)`, the `--no-status` notice above, summary line
  `left-pending <context> <message>`. Why: short, greppable, within 140 chars. Would change it: plan review.
- **Recovery always runs when the dead sha equals this run's sha** (no special case). Would change it: nothing.
- **Real-kill check is `[human]`**: it needs real statuses; the only sha the ship posts on is the PR head, which
  matters. Would change it: the ship step being allowed to push a throwaway commit.
- **Follow-up file written in Phase 2** (`follow-ups/review-fixes.md`) for the `ci-status.sh` threshold and the
  remaining part (c). Would change it: archive step owning follow-up writing exclusively.
- **No complexity interview / no questions** (autonomous run); **no roadmap edit** (no row has this Change ID).
- **Brief written** (`plan-brief.md`) per the skill.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Lock record and dead-run recovery (F2), test-first

#### Automated

- [x] 1.1 Red first: new lock/recovery tests and the four regex pending assertions fail; guard tests pass — 5e7cd97
- [x] 1.2 Green: scripts/ci-local.test.ts passes (57 + 12 = 69 tests) — 5e7cd97
- [x] 1.3 Shell lint: bash -n and shellcheck v0.11.0 clean — 5e7cd97
- [x] 1.4 Deliberate break + meta-check: run-id match, flag-before-POST, age rule each go red and are restored — 5e7cd97
- [x] 1.5 Scope: diff limited to the script, its tests, runbook § 11 and the change dir — 5e7cd97
- [x] 1.6 Local gate green in contract order (baseline 282/16 + delta) — 5e7cd97

#### Manual

- [x] 1.7 [reviewer] Lock block, recover_dead and both doc passages agree — 83689e9

### Phase 2: Loud failed fallback (F3) and seam sweep, test-first

#### Automated

- [x] 2.1 Red first: the three new fallback tests fail; Phase 1 tests pass — fc44f3d
- [x] 2.2 Green: scripts/ci-local.test.ts passes (69 + 3 = 72 tests) — fc44f3d
- [x] 2.3 Shell lint: bash -n and shellcheck v0.11.0 clean — fc44f3d
- [x] 2.4 Deliberate break + meta-check: fd 2 instead of fd 4, single try, no summary line each go red and are restored — fc44f3d
- [x] 2.5 Seam sweep: no stale wording, one retry helper, follow-up file with two Trigger lines — fc44f3d
- [x] 2.6 Scope: diff limited to the script, its tests, runbook § 11 and the change dir — fc44f3d
- [x] 2.7 Local gate green in contract order (baseline 282/16 + delta) — fc44f3d

#### Manual

- [x] 2.8 [reviewer] cleanup, post_final and § 11 Status/Logi agree — 83689e9
- [x] 2.9 [reviewer] (CI at ship) PR head pending carries the run id; newest ci-local status is a full-run success — CI ci-local@a866c47
- [x] 2.10 [reviewer] (CI at ship) gate log shows scripts/ci-local.test.ts with 76 tests (title corrected from 72 at ship: +4 impl-review tests in 83689e9) — CI ci-local@a866c47
- [x] 2.11 [human] Real SIGKILL of a status run, then a second run posts error: interrupted on the killed sha — decyzja właściciela 2026-11-12: zamknięte z dowodem 2026-11-12: kill -9 runu `db4b31fc07ff-15748` w stanie pending, drugi run opublikował `error: interrupted (run db4b31fc07ff-15748, started 2026-11-12T10:49:07Z)` i usunął pozostawione kontenery

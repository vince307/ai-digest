---
date: 2026-11-08T22:37:46+0100
researcher: Claude (autonomous run 2026-11-08-pending-f01, /10x-research step)
git_commit: cbfc49324b3ebdc74bc57a4a1ebcfaa5172e357f
branch: feat/ci-local-pending-recovery
repository: ai-digest
topic: "ci-local never leaves a commit pending silently: dead-run recovery (F2), loud failed fallback (F3), lock-window follow-up parts (a)/(b)"
tags: [research, ci-local, scripts, lock, commit-status, bash-traps]
status: complete
last_updated: 2026-11-08
last_updated_by: Claude (autonomous run 2026-11-08-pending-f01)
---

# Research: ci-local pending recovery (audit F2 + F3, follow-up (a)/(b))

**Date**: 2026-11-08T22:37:46+0100
**Researcher**: Claude (autonomous run 2026-11-08-pending-f01)
**Git Commit**: cbfc49324b3ebdc74bc57a4a1ebcfaa5172e357f
**Branch**: feat/ci-local-pending-recovery
**Repository**: ai-digest

## Research Question

Derived from `change.md` (no new question asked): how can `scripts/ci-local.sh`
1. record sha + pid + start in the lock and the pending description (140 chars), written atomically;
2. on takeover of a dead lock, post `error` ("interrupted") on the sha the dead run left `pending` — only when that
   sha's newest `ci-local` status is still that run's pending, and only from a status-mode run;
3. close the window between the `pending` POST and `pending_posted=1` (follow-up part (b));
4. not take over a lock whose record is not written yet (follow-up part (a));
5. retry the `cleanup` fallback `error` once and, on failure, say "LEFT PENDING" with gh's stderr on the terminal and
   in `summary` (F3);
and how the existing fakes in `scripts/ci-local.test.ts` drive each behaviour. Plus a coarse phase shape for the plan.

Method: the scope is one script, its test file and two doc passages, so the research ran locally in the main
context (no sub-agents: one area, sequential reasoning). Bash semantics were settled by scratch scripts in `$TMPDIR`
(bash 3.2.57 = `/bin/bash` on the Mac, the shell the tests spawn; one experiment repeated in `ubuntu:24.04`,
bash 5.2.21, the family of the `gate` container that runs Vitest in CI). No product code was changed.

## Summary

- **Every F2/F3 claim the `/10x-new` step confirmed still holds at `cbfc493`** (`scripts/ci-local.sh` is unchanged
  since `858f873`). One correction to `change.md`: its row "F3: fix writes the message on fd 4 — fd 4 is not
  required" is **contradicted** for the path where `die` runs inside a job. **[E7]** shows the EXIT trap inherits
  the job's redirection when `exit` is called inside `"job_$job" >>log 2>&1` (bash 3.2.57 and 5.2.21 alike), so a
  `cleanup` message on stderr lands in the job log, not the terminal. The LEFT PENDING line must go to fd 4.
- **Lock record**: keep the file name `$LOCK/pid`, extend its one line to `<pid> <sha> <start> <mode>`, write it to
  a temp file next to the lock dir and `mv` it into place (rename = atomic). `read -r holder dsha dstart dmode` parses
  both the new line and the old pid-only line (**[E2]**); the cleanup ownership check compares only the first word.
  Existing lock tests stay valid unchanged.
- **Unwritten record (follow-up (a))**: a lock dir without a `pid` file is taken over only when the dir is older than
  a threshold; `find "$LOCK" -maxdepth 0 -mmin +1` is portable BSD/GNU and was observed to say "fresh" for a new dir
  and "old" after `touch -t` (**[E3]**). Today the empty-dir case is taken over at once (**[E6]**: a second run "TOOK"
  a lock whose holder was between `mkdir` and the pid write).
- **Window (b) is real**: with `trap 'exit 130' INT TERM`, a TERM sent while a foreground child runs is handled
  after the child exits and **before** the next command (**[E1]**: trap fired at 2 s, after `sleep 2`; "next command
  ran" never printed), so `post_status pending … ; pending_posted=1` leaves a posted `pending` with
  `pending_posted=0`. Setting the flag **before** the POST closes it (**[E1b]**: cleanup saw `flag=1`).
- **Recovery decision is exact with a run id in the description**: the pending description becomes
  `running: <jobs> (run <sha12>-<pid>, start <UTC ISO>)` — 84 chars at a 7-digit pid (**[E5]**), under the 140-char
  cut in `post_status`. On takeover, read the dead sha's newest `ci-local` status (`GET …/commits/<sha>/status`, the
  same call `reuse_from` uses; GitHub documents it as the combined view built from "the latest status for all
  contexts") and post `error` only when its state is `pending` **and** its description contains `run <dead run id>`.
  That one predicate covers "a newer final status exists" (state ≠ pending), a pending of another run, an old-format
  pending (no run id → no post), and a dead run whose pending POST never landed.
- **F3**: gh's stderr can be captured from `post_status` with `err="$(post_status … 2>&1)"` (stdout is already
  `>/dev/null` inside `post_status`; **[E4]**). The fallback mirrors `post_final` (silent first try, `sleep
  CI_LOCAL_RETRY_SLEEP`, second try with stderr kept). `summary` exists whenever the fallback can run, because
  `: >"$logs/summary"` precedes the pending POST.
- **Fakes**: `GH_STUB` already supports `refuse-<state>` and counts refusals; it needs (1) the refused POST to print a
  message on stderr, (2) the POST to record the target sha, (3) a per-sha answer for the newest status
  (`state` + `description`). Four exact assertions on the old pending description must become prefix/regex checks.
- **Phase shape**: two coarse phases, both `tdd` (every behaviour has a failing test with the existing fakes).

## Detailed Findings

### 1. Today's lock (`scripts/ci-local.sh`, block under "One run at a time")

- Acquire: `mkdir "$LOCK"`; on failure `holder="$(cat "$LOCK/pid" …)"`; a live holder (`kill -0`) → `die "another
  ad-ci run (pid …) holds $LOCK"` (exit 3); otherwise `rm -f "$LOCK/pid"`, `rmdir "$LOCK"`, `mkdir "$LOCK"` (either
  failing → `die "cannot take $LOCK …"`). Then `echo $$ >"$LOCK/pid"` — a non-atomic write after the `mkdir`.
- The record holds only the pid; nothing about sha, start or status mode. The takeover reads nothing else.
- Release: in `cleanup`, `[[ "$(cat "$LOCK/pid" …)" != "$$" ]] || { rm -f "$LOCK/pid"; rmdir "$LOCK" …; }` — the
  equality compares the whole file content with `$$`; with a multi-word record this must compare the first word.
- Position: after the status-mode block (sha known to GitHub, `reuse_from`) and after `docker_ info`. Consequence: a
  run that ends by reuse (`reuse_from` → `exit 0`) or by an early `die` never takes the lock, so it never recovers a
  dead run (inferred from the order of the top-level blocks; acceptable — the next full run recovers).
- `run="${sha:0:12}-$$"` and `logs="$LOG_ROOT/$sha"` are set right after the lock; the run id format
  `<sha12>-<pid>` is already the container label value (header comment, `start_runner`).

**Race (a), observed [E6]**: with the current algorithm a second run that finds the lock dir without a pid file
reads an empty holder, removes nothing, `rmdir`s the empty dir and `mkdir`s it — it "TOOK" the lock while the first
run was between its `mkdir` and its pid write. The first run then writes its pid into the second run's dir.

**Proposed record (for the plan to adopt or reject)**:
- One line in `$LOCK/pid`: `<pid> <sha> <start> <mode>` (`mode` = `status` | `no-status`), written as
  `printf … >"$LOCK.$$.tmp" && mv "$LOCK.$$.tmp" "$LOCK/pid"`. The temp file lives **next to** the lock dir (same
  filesystem, so `mv` is a rename), never inside it: a run killed between the temp write and the `mv` must not leave
  an unknown file inside the lock dir, which would make `rmdir` fail forever ("not an ad-ci lock").
- Reader: `read -r holder dsha dstart dmode <"$LOCK/pid" || true`. **[E2]**: a full line parses into four fields; an
  old pid-only line gives `holder=17`, empty `dsha`/`dmode` (→ no recovery, plain takeover as today); an empty file
  makes `read` return 1 with `holder=''` (hence `|| true` under `set -e`).
- Missing/empty record: `find "$LOCK" -maxdepth 0 -mmin +1 | grep -q .` → older than one minute: take over as today
  (the holder died in the µs window between `mkdir` and `mv`); otherwise `die "… $LOCK is being taken (no record
  yet)"` (exit 3). **[E3]** observed both outcomes on the Mac's BSD `find`; `-mmin` is also a GNU `find` primary.
  The threshold value is a plan choice (one minute is far above the write window).
- The existing test "never wipes a non-lock directory named as the lock" (dir with `keep`, no `pid`) still exits 3
  on both branches: fresh → "being taken"; old → `rmdir` fails on `keep`.

### 2. Pending posting and window (b)

- Today: `post_status pending "running: ${jobs[*]}" || die "cannot post the pending status of $sha to GitHub"`,
  then `pending_posted=1` (block after `: >"$logs/summary"`).
- **[E1]/[E1c]**: bash defers a trapped TERM until the foreground child exits, then runs the trap before the next
  command. With `trap 'exit 130' INT TERM` the EXIT trap (`cleanup`) runs with `pending_posted=0` though the POST
  completed — `pending` stays. INT from a terminal reaches the whole process group (gh dies too; outcome depends on
  whether the request landed) — same class.
- Fix shape: `pending_posted=1` **before** the POST; when the POST returns non-zero, clear it (`pending_posted=0`)
  before `die`, so a refused pending is not followed by an `error` post and no false "LEFT PENDING" line. A signal
  during a POST that did land now leads `cleanup` to post `error` (correct). A signal during a POST that did not land
  posts an `error` on a commit with no status — harmless, and in the F5 direction (audit § 6 point 2).
- Description: `running: ${jobs[*]} (run $run, start $(date -u +%Y-%m-%dT%H:%M:%SZ))`; **[E5]** 84 chars at a
  7-digit pid. `date -u +…` is POSIX on BSD and GNU. `run` and the start must be computed before the POST (`run` is
  set after the lock today, before the pending POST — order already right). The same start string goes into the lock
  record. `started=$SECONDS` (used for the success description's minutes) is separate and unchanged.

### 3. Recovery on takeover (F2)

- Inputs available after a dead takeover: `dsha`, the dead pid (`holder`), `dstart`, `dmode` → dead run id
  `${dsha:0:12}-$holder`.
- Condition (decision 4 of `change.md` + the predicate above): this run is in status mode (`status == 1`), the dead
  record says `mode=status`, and `gh_ api "repos/{owner}/{repo}/commits/$dsha/status" --jq '[.statuses[] |
  select(.context == "<CONTEXT>")][0] | "\(.state) \(.description)"'` returns a line starting `pending ` that contains
  `run <dead run id>`. The jq shape follows `reuse_from`, which already injects `$CONTEXT` into a jq filter; the
  guard `[[ "$CONTEXT" =~ ^[A-Za-z0-9._/-]+$ ]]` at the top of the script keeps that safe.
- GitHub semantics: `GET /repos/{owner}/{repo}/commits/{ref}/status` returns `statuses[]` with `state`,
  `description`, `context`, `created_at`, `updated_at`; the docs define the combined state from "the latest status for
  all contexts" (docs.github.com/en/rest/commits/statuses, fetched 2026-11-08). `reuse_from` relies on the same
  "newest per context" reading. The run-id match makes the decision independent of ordering details: a later final
  status changes `state`, a later run's pending changes the run id.
- Post: `post_status` hard-codes `$sha` (`repos/{owner}/{repo}/statuses/$sha`). Recovery needs a target sha
  parameter — e.g. `post_status_to <sha> <state> <desc>` with `post_status` delegating — or a local `sha` override in
  a subshell. Description: `error: interrupted (run <dead id>, started <dstart>)` (≤ 140). Its failure must not fail
  this run (log a warning on the terminal, continue): the current commit's CI is the run's job.
- `--no-status` run finding a dead `mode=status` record: never calls gh (test "--no-status never invokes gh" must
  stay green); prints `ad-ci: an earlier run (<dead id>, started <dstart>) died on <dsha>; its ci-local status may
  still be pending — run scripts/ci-local.sh on a status-mode run to repair it` (wording for the plan).
- Same sha as the dead run: posting `error` then this run's `pending` is two extra POSTs but correct; skipping is
  also correct only if this run reaches its own pending. Recommendation: always recover (simpler, no special case).

### 4. `cleanup` fallback (F3)

- Today: `if [[ "$pending_posted" == 1 && "$final_done" == 0 ]]; then final_done=1; post_status error "error:
  ${err_reason:-the run ended before the final status}" 2>/dev/null || true; fi`.
- Paths into it with `pending_posted=1, final_done=0`: (i) `finish` → `post_final` refused twice → `die "the final
  status (…) could not be posted; the result is in $logs/summary"` (outside a job; stderr = terminal); (ii) `die`
  inside a job (`ensure_image`, `start_runner`, `run_in`) — stderr is the job log; (iii) `die` between pending and the
  jobs (`git archive`, `.nvmrc`); (iv) INT/TERM → `exit 130`.
- **[E7] (corrects `change.md`)**: `g >>log 2>&1` where `g` calls `exit` → the EXIT trap's stderr goes to the log
  (bash 3.2.57 on the Mac and 5.2.21 in `ubuntu:24.04`). Exit outside the redirected call → terminal. So in path (ii)
  only fd 4 (`exec 4>&2` at the top) reaches the terminal. The `/10x-new` experiment ("trap stderr reached the
  terminal, log empty") matches the outside-a-job case only. **Write the LEFT PENDING line to fd 4.**
- Shape: first try silent (`post_status error "…" 2>/dev/null`), `sleep "${CI_LOCAL_RETRY_SLEEP:-2}"`, second try
  with `err="$(post_status error "…" 2>&1)"` (**[E4]**: captures gh's stderr; stdout is discarded inside
  `post_status`). On failure: `echo "ad-ci: error: $sha LEFT PENDING on GitHub (status $CONTEXT): $err" >&4` and
  `echo "status LEFT PENDING ($CONTEXT): <one-line err>" >>"$logs/summary"`. On success after retry: no extra line.
- `summary` existence: `: >"$logs/summary"` runs before the pending POST, so whenever `pending_posted=1` the file
  exists. Its format is read by `--log` (prints the file) and by the runbook (`<job> success|failure|error
  <seconds>` or `reused …`); a new line kind must be documented in the header and § 11 **Logi**. gh's stderr may span
  lines: flatten (`tr '\n' ' '`) for the summary line.
- `post_final` is defined in the "Status mode" block after argument parsing, `cleanup` after the lock; the shared
  retry could become one helper used by both (`post_final` already returns the second try's status) — a refactor
  choice for the plan; extending `post_final` to capture stderr changes its visible output in `finish` (today the
  second try's stderr reaches the terminal via `die`'s context).
- Out of scope confirmed: F5 (`die` before pending posting `error`) is not needed for F3 — the fallback only runs
  after pending, and `die` keeps its shape. Decision 1 of `change.md` holds.

### 5. Driving each behaviour with the fakes (`scripts/ci-local.test.ts`)

Harness facts: `run(args, {env})` spawns `/bin/bash` on a copy of the script with `DOCKER`, `GH` = stubs,
`CI_LOCAL_LOCK=<stub>/lock`, `CI_LOCAL_DIR=<stub>/logs`, `STUB_DIR`; `statuses()` reads `<stub>/statuses` lines
`state|ctx|desc`; `read("refusals")` counts refused POSTs; `refuse-<state>` files hold a countdown.

Stub changes needed (`GH_STUB`):
1. Refused POST: also `echo "gh: HTTP 502 refused $state" >&2` — lets a test assert gh's stderr reaches the terminal.
2. POST target: append `<sha>|state|desc` to a new file (e.g. `posts`) — `statuses` omits the sha and four tests
   compare it exactly, so add a file rather than change the line format.
3. Newest status read: for `…/commits/<p>/status` with a `--jq` containing `.description`, answer the content of
   `<stub>/newest-<p>` (one line `pending running: … (run <id>, start …)`), else nothing. The existing green/red
   branch (answers `success`/`failure` when the jq names the context) stays for `reuse_from`.

Tests, one per behaviour:
- **Dead holder that posted pending → error on its sha**: `mkdirSync(lock)`; write `lock/pid` =
  `<deadpid> <deadsha> 2026-11-08T20:00:00Z status` (dead pid via `spawnSync("true").pid`, as the existing takeover
  test); `newest-<deadsha>` = `pending running: gate ops-check image (run <deadsha12>-<deadpid>, start …)`; `run([sha])`
  → exit 0, `posts` contains `<deadsha>|error|error: interrupted …`, own statuses follow.
- **No post when the newest status is final / another run's / old-format**: `newest-<deadsha>` = `success …` (and
  a pending with a different run id) → no POST to `<deadsha>`.
- **`--no-status` prints, never calls gh**: same lock, `run(["--no-status", sha])` → `err`/`out` names `<deadsha>`,
  `gh-calls` absent.
- **Lock record written**: hold the run with a stub hook? Simpler: assert after a run via a stub that copies
  `$CI_LOCAL_LOCK/pid` during a docker call (e.g. DOCKER_STUB on `info` → `cp lock/pid STUB_DIR/lock-seen` — note
  `info` runs **before** the lock; use the first `run -d` instead) → four fields, sha = the commit, mode = `status`.
- **Empty lock dir, fresh → refused; old → taken over**: `mkdirSync(lock)` with no file → exit 3 "being taken";
  `utimesSync(lock, old, old)` → exit 0 and lock released.
- **Pending description carries run id + start**: `statuses()[0]` matches `^pending\|ci-local\|running: gate
  ops-check image \(run [0-9a-f]{12}-\d+, start \d{4}-…Z\)$`, length ≤ 140.
- **Window (b)**: not reachable with a deterministic signal through `spawnSync`; the observable piece is "refused
  pending → no error POST, exit 3": `refuse-pending=1` → exit 3, `statuses()` empty, `refusals` = 1 (green today too: it is a regression guard for the flag reset, not a red-first
  test). The
  before-the-POST ordering itself is proven by [E1]/[E1b] and code review (record in the plan as a manual check, or
  an async `spawn` test with a GH stub that sleeps on the pending POST and a `kill('SIGTERM')` — feasible but slower;
  plan's choice).
- **Refused backup post → LEFT PENDING**: `refuse-success=2`, `refuse-error=2`, `CI_LOCAL_RETRY_SLEEP=0` → exit 3,
  `err` contains `LEFT PENDING` and the stub's `HTTP 502`, `--log` output contains the LEFT PENDING line, `refusals`
  = 4, last status `pending`.
- **Retry that succeeds**: `refuse-success=2`, `refuse-error=1` → exit 3, last status `error|…`, `refusals` = 3, no
  `LEFT PENDING` in `err`.
- **Inside a job (fd 4)**: `run-rc=1` + `refuse-error=2` → `err` (terminal) contains `LEFT PENDING` although the
  `die` happened inside job `gate` ([E7]).

Assertions to update (exact old pending description, 4 occurrences found by `grep 'pending|ci-local|running'`):
`describe("job gate")` "a failing job exits 1…", `describe("commit status")` "posts pending then success…",
`describe("status hardening")` "posts error: <reason>…", `describe("reuse of a green parent")` "runs the job when %s".

### 6. Docs that describe lock and status

- Script header: "One run at a time per machine (the lock holds the pid of the run; a dead holder's lock is taken
  over)" and "a run that ends after `pending` without a final state posts `error: <reason>`, so a commit is never
  left pending" — the second is false after SIGKILL (F2) and when the fallback is refused (F3); rewrite to the new
  record, the recovery and the LEFT PENDING report.
- `deploy/README.md` § 11 "Lokalne CI": bullets **Jeden przebieg naraz** ("blokada trzyma pid …"), **Status**
  ("przebieg przerwany po `pending` ustawia `error: <powód>`"), **Logi** (new summary line kind). Polish prose, tool
  names in English (CLAUDE.md).

## Code References

- `scripts/ci-local.sh` `post_status` — POST to `statuses/$sha` (hard-coded sha), description cut `${2:0:140}`.
- `scripts/ci-local.sh` `post_final` — silent try, `sleep CI_LOCAL_RETRY_SLEEP`, visible second try.
- `scripts/ci-local.sh` `reuse_from` — `gh_ api …/commits/<p>/status --jq '[.statuses[] | select(.context == …)][0].state'`.
- `scripts/ci-local.sh` lock block (`mkdir "$LOCK"`, `holder=`, `kill -0`, `rm -f "$LOCK/pid"`, `echo $$ >"$LOCK/pid"`).
- `scripts/ci-local.sh` `cleanup` — fallback `post_status error … 2>/dev/null || true`; lock release by pid equality.
- `scripts/ci-local.sh` `die`, `exec 4>&2`, `in_job`, `run_job` (`"job_${job//-/_}" >>"$logs/$job.log" 2>&1`).
- `scripts/ci-local.sh` `finish` — `post_final … || die "the final status ($1) could not be posted …"`.
- `scripts/ci-local.test.ts` `GH_STUB` (`refuse-<state>`, `refusals`, `statuses`, `green-`/`red-` files),
  `describe("lock")`, `describe("status hardening")`.
- `deploy/README.md` § 11 bullets **Jeden przebieg naraz**, **Status**, **Logi**.

## Experiments (scratch, `$TMPDIR`, removed afterwards)

| Id | What | Observed |
|---|---|---|
| E1 | TERM during `sleep 1` (stand-in for the pending POST), flag set after it | `cleanup flag=0`, rc 130 |
| E1b | same, flag set before the POST | `cleanup flag=1`, rc 130 |
| E1c | TERM at 0.3 s during `sleep 2` | trap ran at 2 s; the next command never ran |
| E2 | record `printf … > tmp && mv tmp lock/pid`; `read -r h s st m` | 4 fields; old pid-only line → `holder=17`, rest empty; empty file → `read` rc 1 |
| E3 | `find lock -maxdepth 0 -mmin +1` | fresh dir → no match; after `touch -t 202611080000` → match |
| E4 | `e="$(f 2>&1)"` for `f` with stdout to `/dev/null` and an error on stderr | `captured='gh: HTTP 502 Bad Gateway'` |
| E5 | pending description with 7-digit pid and UTC start | 84 chars |
| E6 | current takeover against a lock dir without `pid` | second run "TOOK" the lock |
| E7 | EXIT trap stderr after `exit` inside `g >>log 2>&1` | in the log, not the terminal — bash 3.2.57 (Mac) and 5.2.21 (`ubuntu:24.04`); exit outside `g` → terminal |

## Architecture Insights

- The status protocol is "pending once, one final" with a single in-process safety net (`cleanup`). The change adds
  a second, cross-process net (the next run's takeover) keyed by a run id that already exists as the container label
  value — one identifier for containers, lock record and status description.
- Exact recovery comes from matching identity (run id in the description), not from timestamps: the API's newest
  status per context plus the id settles every case without clocks.
- The script writes infrastructure errors to two places by design (stderr inside a job = job log, fd 4 = terminal);
  any new message reachable from `cleanup` must follow that rule.

## Historical Context (from prior changes)

- `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` "Harden the signal and lock windows (impl-review
  F6, F7)": (a) empty-pid takeover race — **supported** by [E6], in scope here; (b) signal between the POSTs and the
  flags — **supported** for `pending` by [E1], in scope; the success→error half and "`trap … TERM` should exit 143"
  stay out (not "left pending"; exit-code contract).
- Audit `2026-11-08_2112-ci-local.md` (branch `origin/docs/observability-audit-2026-11-08-ci-local`, PR #13) § 5 F2,
  F3 and § 6 point 3: every mechanism claim **supported** at `cbfc493`; its F3 fix "message on fd 4" is **supported**
  by [E7] (not merely optional, as `change.md` concluded); its § 6 note "run id must be short (`<sha12>-<pid>`)"
  **supported** by [E5].
- `change.md` table row "F3: fix writes the message on fd 4 → fd 4 is not required": **contradicted** for `die`
  inside a job ([E7]); correct for the `finish` path.
- PR #14 (`ci-local-reuse-allowlist`) touched only `reuse_from`, the header comment on reuse, § 11 **Reuse** and the
  reuse tests — no overlap (`change.md`, re-checked: `scripts/ci-local.sh` unchanged since `858f873`).

## Related Research

- Not applicable: `context/archive/2026-11-08-ci-local/` holds the original ci-local change; no research file
  covers lock recovery.

## Open Questions (plan choices, no missing evidence)

1. Threshold for a record-less lock dir (one minute proposed).
2. Recovery helper shape: `post_status_to <sha> …` vs a subshell overriding `sha`.
3. Whether `cleanup`'s retry reuses `post_final` (extended to capture stderr) or is written inline.
4. Whether window (b) gets an async signal test (`spawn` + `kill`) or stays proven by [E1] + review.
5. Exact wording of `error: interrupted …`, the `--no-status` notice and the summary line.

## Proposed phases for `/10x-plan`

1. **Phase 1 — Lock record and dead-run recovery (F2 + follow-up (a)/(b))**, `Driver: tdd`. Atomic `<pid> <sha>
   <start> <mode>` record, record-less-dir age rule, run id + start in the pending description, flag-before-POST,
   recovery POST on takeover (status mode) / notice (`--no-status`); `GH_STUB` gains `posts`, `newest-<sha>`;
   update the 4 exact pending assertions. Header + § 11 **Jeden przebieg naraz**, **Status** in the same phase.
2. **Phase 2 — Loud failed fallback (F3)**, `Driver: tdd`. `cleanup` retry, gh stderr capture, LEFT PENDING on fd 4
   + `summary` line; `GH_STUB` refusal stderr; tests: refused twice, retry succeeds, inside-a-job. Header + § 11
   **Status**, **Logi**.

Both phases change only `scripts/ci-local.sh`, `scripts/ci-local.test.ts`, `deploy/README.md`; no UI, no routes, no
DB. A single phase is also defensible (≈ one script); two keep each red→green loop small and independent.

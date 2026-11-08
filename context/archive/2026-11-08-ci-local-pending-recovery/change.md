---
change_id: ci-local-pending-recovery
title: ci-local never leaves a commit pending silently (dead-run recovery, loud failed fallback)
status: archived
created: 2026-11-08
updated: 2026-11-08
archived_at: 2026-11-08T22:23:34Z
---

## Notes

Non-roadmap fix (no roadmap block, no roadmap edits). Source: observability audit 2026-11-08 findings **F2 (high)**
and **F3 (high)** plus § 6 point 3, report `context/audits/observability/2026-11-08_2112-ci-local.md` on branch
`origin/docs/observability-audit-2026-11-08-ci-local` (PR #13, not merged). F1 was fixed by PR #14
(`ci-local-reuse-allowlist`). Run `2026-11-08-pending-f01`, branch `feat/ci-local-pending-recovery`, base `main` at
`858f873`. No UI (profile § 6: none in phase 1). No database migration expected (profile § 4): the change touches
only `scripts/ci-local.sh`, its tests and docs, never `src/core/db/`.

**Problem.**
- **F2** — after SIGKILL, power loss or the agent harness killing the tool call, the EXIT trap never runs and the
  commit stays `pending` ("running: gate ops-check image") on GitHub forever. The lock (`$LOCK/pid`) holds only the
  pid, the pending description has no run id, pid or start time, and the next run takes over the dead lock without
  knowing which sha it left hanging.
- **F3** — when `finish` cannot post the final status (`post_final` refused twice) and the fallback `error` post in
  `cleanup` fails too (`post_status error … 2>/dev/null || true`), the terminal only says "the final status (x) could
  not be posted; the result is in <logs>/summary"; nothing says the commit was LEFT PENDING, gh's stderr is lost, and
  `summary` gets no closing line.

**In scope.**
- `scripts/ci-local.sh` lock: record sha, pid, start time (and whether the run posted `pending`) in the lock; the
  pending description carries a short run id within 140 chars (audit § 6: `<sha12>-<pid>`) and the start.
- Lock takeover of a dead holder: post `error` ("interrupted") on the sha the dead run left pending — unless that
  sha's newest `ci-local` status is already a final one (newer than the dead run's pending).
- `cleanup` fallback: one retry like `post_final`; on final failure a loud terminal line "… LEFT PENDING on GitHub"
  with gh's stderr, plus a line in the run's `summary`.
- Tests with fakes (`DOCKER`, `GH`, `CI_LOCAL_LOCK`, `CI_LOCAL_DIR`) in `scripts/ci-local.test.ts`, one per new
  behaviour; the script header and `deploy/README.md` § 11 bullets **Jeden przebieg naraz** and **Status**.

**Out of scope.** Audit F4–F13 (stay in PR #13) — incl. F5 (`die` before `pending` posting `error`) and F10
(`summary` exit line for every death); the stale-pending age threshold in `ci-status.sh` (a 10x-autonomous-run skill
script under the gitignored `.claude/`, owned by the skill — recorded as a follow-up at archive); `trap … TERM`
exit 143. Phase agents never post a real status (`--no-status` and fakes only); the PR changes
`scripts/ci-local.sh`, so its head gets a FULL `ci-local` run (no reuse).

### Audit claims vs repo now (audit at `676f1db`; checked 2026-11-08 at `858f873`)

PR #14 changed `scripts/ci-local.sh` only in `reuse_from` (allow list) and its header comment; `deploy/README.md`
§ 11 only in bullet **Reuse**; tests only in `describe("reuse of a green parent")`. Nothing F2/F3 touch moved.

| Audit claim | Repo now | Correction |
|---|---|---|
| F2: closing `pending` rests on `trap cleanup EXIT` only; SIGKILL / power loss leaves `pending` forever | Confirmed: `cleanup` posts `error` only when it runs; `trap 'exit 130' INT TERM` covers INT/TERM, nothing can cover KILL | none |
| F2: pending description is "running: gate ops-check image", no pid, host or start | Confirmed: `post_status pending "running: ${jobs[*]}"` | none (host: one Mac, the lock is local — run id + start suffice; decision 3) |
| F2: the lock holds only the pid; the next run takes over but does not know which sha hangs | Confirmed: `echo $$ >"$LOCK/pid"`; takeover does `rm -f "$LOCK/pid"`, `rmdir`, `mkdir` with no read of a sha | none |
| F2: `ci-status --watch` waits a full hour and reports pending | Confirmed: `.claude/skills/10x-autonomous-run/scripts/ci-status.sh` `limit=3600`, exit 4 on pending | Out of scope (skill script, gitignored) → follow-up |
| F2 (implied): the takeover may post for the dead sha | A `--no-status` run also takes the lock, and a `--no-status` dead run never posted `pending` | Recover only a dead run that posted `pending`, and only from a status-mode run (decision 4) |
| F3: `cleanup` posts the fallback with `post_status error … 2>/dev/null \|\| true` | Confirmed verbatim in `cleanup` | none |
| F3: the terminal says only "the final status (x) could not be posted" | Message is "the final status ($1) could not be posted; the result is in $logs/summary" (`finish` → `die`); `die` outside a job writes no `summary` line | Wording longer than quoted; substance (no "left pending", no gh stderr, no `summary` line) holds |
| F3: fix writes the message on fd 4 | **[E]** in `$TMPDIR`: an EXIT trap after `exit` inside `f >>log 2>&1` writes its stderr to the terminal, not the log (bash restores the redirection); `finish` runs outside any job anyway | fd 4 is not required for terminal visibility; either fd works, plan picks (fd 4 is harmless and explicit) |
| F3: no test for a refused `error` post | Confirmed: the fake `GH_STUB` supports `refuse-<state>` files, but `describe("status hardening")` refuses only `success` ("retries a refused final status once", "exits 3 and posts error when the final status is refused twice") | none; the fake already supports `refuse-error`, so the new test needs no new stub |
| F3: one retry "like `post_final`" | `post_final` = `post_status … 2>/dev/null`, `sleep CI_LOCAL_RETRY_SLEEP`, second `post_status` with stderr visible | none |
| Docs describe lock and status | Header lines "One run at a time per machine (the lock holds the pid …)" and "a run that ends after `pending` … posts `error: <reason>`, so a commit is never left pending"; `deploy/README.md` § 11 bullets **Jeden przebieg naraz**, **Status** | Both claim "never left pending" — must be corrected to the new behaviour |

No `context/foundation/lessons.md` exists, so no lesson applies.

### Open follow-ups whose `Trigger:` relates to this change

Grep of `context/archive/*/follow-ups/review-fixes.md` for ci-local / pending / lock:
- `context/archive/2026-11-08-ci-local/follow-ups/review-fixes.md` "Harden the signal and lock windows (impl-review
  F6, F7)" — `Trigger: a ci-local status seen stuck at pending, or two ad-ci runs observed at once`. The trigger is an
  observation that has not been recorded, but this change rewrites exactly the lock write and the pending/cleanup
  path. Take: **partly in scope** — (a) the takeover race (empty pid file read as a dead holder between `mkdir` and
  the pid write): the new lock record must be written atomically (temp file + `mv`), and an empty/partial record
  must not be taken over — in scope; (b) a signal between the `pending` POST and `pending_posted=1` leaving
  `pending` — in scope (it is the F2 class); (c) a signal between a posted success and `final_done=1` turning it into
  `error`, and `TERM` → 143 — out of scope (not "left pending"; stays in that follow-up).
- Same file, "Run the image smoke with a reduced environment (impl-review F4)" — `job_image`, not triggered: out.
- Same file, "test-plan.md still says CI runs in Actions" (`/10x-test-plan --refresh`) and "Retire or rework the
  Image workflow" (F-02): unrelated, out.

## Autonomous decisions

1. **Scope = F2 + F3 in `scripts/ci-local.sh`, tests, header, runbook § 11; `ci-status.sh` age threshold out.**
   Chosen per the run contract (Change 1). Rejected: folding F5 (every `die` after the sha check posts `error`) into
   the same `cleanup` change — the contract keeps F4–F13 in PR #13. Why: F2/F3 are the two "pending forever, silent"
   paths; F5 leaves no pending. Would change: research showing the F3 fix cannot be written without reshaping `die`
   (then F5's piece goes in, recorded).
2. **Fold in parts (a) and (b) of the ci-local follow-up "Harden the signal and lock windows"; leave (c).** Why: the
   new lock record and the pending ordering are written in this change anyway, and (a)/(b) are "left pending" paths.
   Rejected: all of it (TERM 143 changes the documented exit code — not this change's class); none of it (the new
   lock record would inherit the empty-pid race). Would change: plan-review judging (b) too intrusive for the phase
   budget — then it stays in the follow-up.
3. **No host in the lock or description.** Why: the lock lives in `~/.cache` on one Mac and the status context is
   per-repo; run id `<sha12>-<pid>` + start time fit 140 chars. Would change: a second machine running `ci-local`.
4. **Recovery posts only from a status-mode run, only for a dead run that recorded it posted `pending`, and only
   when the dead sha's newest `ci-local` status is still `pending`.** A `--no-status` run that finds such a lock
   prints the hanging sha on the terminal instead of posting. Why: phase agents must never post a real status
   (contract), and a newer final status must never be overwritten. Would change: the maintainer asking `--no-status`
   runs to repair statuses too.
5. **Next step is `/10x-research`, not the skill's default `/10x-plan`**, and `/10x-frame` is skipped although the
   input is "bug + fix": the step prompt fixes the next command, the contract fixes the direction, and the repo
   check above confirms both causes. Would change: research finding that GitHub's status API cannot tell "newest
   status is the dead run's pending" reliably (then the recovery rule needs reframing).

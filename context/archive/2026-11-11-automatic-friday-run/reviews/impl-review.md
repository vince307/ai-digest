<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Automatic Friday run with daily collection, failure mail and an independent sent check

- **Plan**: context/changes/automatic-friday-run/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-11
- **Verdict**: APPROVED (after fixes in `6afaf79`; before them NEEDS ATTENTION)
- **Findings**: 1 critical (fixed), 4 warnings (2 fixed, 2 deferred with Trigger), 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (D1 doc comment, D2/D3 runbook wording fixed) |
| Scope Discipline | PASS (`package.json` two scripts: accepted, see handoff P5) |
| Safety & Quality | PASS after fix (F1 was CRITICAL) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F3 fixed; F8 flag-set duplication deferred) |
| Success Criteria | PASS |

## Evidence (re-run in this step)

| Check | Result |
|---|---|
| `pnpm lint`; typegen + `tsc --noEmit` | clean / clean (before and after fixes) |
| `vitest run --passWithNoTests` (sandbox off) | before fixes 45 files / 955 tests = baseline 41 / 881 + 4 files + 74 tests. Reconciled: 67 added `it(` lines, −1 replaced `it.each` line in `deploy/ops/ad-ops.test.ts` (2→3 entries, +1), +3 (`alert` refusal `it.each` 4 entries), +2 (`units.test.ts` `RUN_SERVICES` ×3), +2 (timer `it.each` ×3) = 74. After fixes 45 / 959 (+4 new cases) |
| `pnpm build` | OK (before and after) |
| Installer container test (`ubuntu:24.04`) | `ALL PASSED` incl. `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `PASS: ad-ops runs through the forced command …`; re-run after the wrapper fix: `ALL PASSED` |
| shellcheck (CI file set) | exit 0, set includes `deploy/systemd/ai-digest-run.sh`; re-run on the wrapper after the fix: exit 0 |
| actionlint (3 workflows) | exit 0 |
| `docker build` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` with `PASS: check-sent on an empty root: not built, exit 1`, `PASS: notify-failure fails closed … (exit 2, names SMTP_HOST)`, `PASS: summarise starts read-only with a tmpfs Claude home` |
| Deliberate breaks | (a) `run-send.ts` `runSend` not-tried line commented out → `a certain failure of an older week names the current week as not tried (#10)` red (tdd phase 1 RED evidence re-executed); (b) wrapper `weekday_gate` accepting weekday 1 → `started Monday to Thursday it only prints a missed line…` red; both restored, tree clean. Meta-check: (a) asserts the stderr line of the real runner against a local `smtp-server`, (b) reads the docker stub log (no container), so each proves the code path, not prose. New tests for F1–F4 were red against the pre-fix code (F1/F2 before the fix; F3/F4 with `git show HEAD:deploy/systemd/ai-digest-run.sh` swapped in) and green after |
| Live `check-sent` (copied DB, scratch `AI_DIGEST_ROOT`) | `check: week=2026-W46 not built` exit 1; `check-sent extra` → usage exit 2; with rows inserted into the copy: `uncertain (send started …)` exit 1, `built, not sent` exit 1, `sent at …` exit 0 |
| Live `notify-failure` (real CLI entry, local `smtp-server` on 127.0.0.1 with STARTTLS and a throwaway cert via `NODE_EXTRA_CA_CERTS`, fake secret values) | `notify-failure: sent unit=ai-digest-daily.service` exit 0; received message: 0 occurrences of any of the four fake secret values, `***` in their place; `--unit 'ai-digest-daily.service;id'` → usage exit 2 |
| Injection on `ad-ops runs` (dry-run harness) | `runs;id`, `runs $(id)`, `` runs `id` ``, `runs<NL>status`, `runs<TAB>x` → char filter exit 2; `runs x`, `runs --help` → `ad-ops-root` exit 2; `RUNS` unknown exit 2 |
| Repo hygiene | `.claude/` untouched on the branch; no `--no-verify` in any commit message; no migration file in the diff (`src/core/db/migrations` unchanged); IP/port/tailnet grep of the diff: only `127.0.0.1`, `100.64.0.0/10`, `100.64.0.1`, `8.8.8.8`, `proxy.example.com:3128` (test values) and `<host>.<tailnet>.ts.net` (placeholder) |

## Findings

### F1 — Two-pass redaction could leak the rest of a secret

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-notify-failure.ts `runNotifyFailure` (`redact`)
- **Detail**: `redactor(config)` masked the mail values first, then a split/join masked `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`. When a mail value (e.g. `SMTP_USER`) occurs inside a token, pass 1 cut the token and pass 2 no longer matched it: the failure mail carried `zzhead-***-zztail-91x` (proven red by the new test).
- **Fix**: one case-insensitive regex over all eight values, longest first; test `a mail value inside a longer secret never leaves a fragment of that secret`.
- **Decision**: FIXED (`6afaf79`)

### F2 — Failure mail size not bounded by bytes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-notify-failure.ts `runNotifyFailure`
- **Detail**: 500 lines × up to journald `LineMax` (~48 KB) could exceed an SMTP size limit, and the only alert would be refused (the alert unit has no `OnFailure=` by design).
- **Fix**: each line cut to `MAX_LINE_CHARS` 2000 with „… (obcięto N znaków)” (after redaction); test `a very long journal line is cut…`; AGENTS.md entry updated.
- **Decision**: FIXED (`6afaf79`)

### F3 — A timed-out step's container survives into the next step

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/systemd/ai-digest-run.sh `step`
- **Detail**: `timeout` kills only the docker client; the container (PID 1 `tsx`, no `--init`) could keep writing SQLite while the next step starts. `ad-ops-root` `cmd_probe_transcripts` already removes its container on 124/137.
- **Fix**: `docker rm -f "ai-digest-run-$name"` on rc 124/137; test `a timed-out step's container is removed before the next step starts`.
- **Decision**: FIXED (`6afaf79`)

### F4 — All alert instances share one container name

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `mode_alert`, `alert_container`
- **Detail**: two units failing seconds apart: the second alert's `docker rm -f ai-digest-run-notify-failure` killed the first alert mid-send (one mail lost, violating "one failure → one mail").
- **Fix**: name `ai-digest-run-notify-failure-${unit%.service}`; test `names the mail container after the failed unit…`.
- **Decision**: FIXED (`6afaf79`)

### F5 — Docs/plan drift: doc comment, runbook § 3, exit-code lists, section pointer

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/pending-failures.ts header; deploy/README.md § 3 and § 15 exit bullet; deploy/systemd/ai-digest-run.sh header and `need_secrets`
- **Detail**: Phase 1 asked the `pending-failures.ts` comment to mention the age bound (it did not); § 3 told the maintainer to re-run the installer only after `deploy/ops/` changes; § 15 and the wrapper header omitted exit-3/1 cases (invalid proxy, alert without image, `missed`, non-root); `need_secrets` pointed at § 15 instead of § 7. The plan itself lists `missed` under exit 3 in Critical Implementation Details but exit 1 elsewhere; code and docs use 1 (correct).
- **Fix**: all four corrected in place.
- **Decision**: FIXED (`6afaf79`)

### F6 — `check` can false-alarm after a boot catch-up, or report `missed` for a sent week

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `mode_check`, `weekday_gate`
- **Detail**: `Persistent=true` starts daily, friday and check together after a boot past Friday 09:15; check takes no lock and mails `not built` while friday waits for the lock. A check caught up on Monday mails `missed` even when the week was sent. Noise only (no missed send); needs a lock wait plus a longer check `TimeoutStartSec` and reordering the gate after `check-sent`.
- **Fix**: follow-up #11 in `follow-ups/review-fixes.md` (Trigger: a false alarm after downtime, or [human] 5.15).
- **Decision**: DEFERRED

### F7 — A late 06:00 Friday run can swallow the 07:30 retry

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: deploy/systemd/ai-digest-run.sh `mode_friday` (`lock 4800`), ai-digest-friday.timer
- **Detail**: plan-review F2 covered a 06:00 run that never gets the lock; one that gets it at ~07:19 and runs build + send is still active at 07:30, so that elapse merges. Only a retry is lost; the 09:15 check alarms.
- **Fix**: follow-up #12.
- **Decision**: DEFERRED

### F8 — Hardening hygiene (flag-set copies, unbounded journal read, second scrub layer, per-step secrets)

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/systemd/ai-digest-run.sh `step`/`alert_container`, scripts/image-smoke.sh `wrap=`, deploy/ops/ad-ops-root `cmd_runs`, src/core/run-notify-failure.ts
- **Detail**: three copies of the docker flag set; `journalctl -t ai-digest-run` reads all history before `tail`; `scrubUserinfo` (`fatal.ts`) not applied to the journal body; fetch/summarise/send receive all of `secrets.env`.
- **Fix**: follow-up #13.
- **Decision**: DEFERRED

### F9 — Pre-existing: an unrecorded transcript failure settles pending failures as a pass

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/run-transcripts.ts `runTranscripts` (per-video `catch`, `unrecorded` branch)
- **Detail**: outside S-07's change (main behaviour); recorded for the batched audit-fix slice.
- **Fix**: none in this slice.
- **Decision**: RECORDED

## Reviewer rows

- Ticked: 1.6 (no migration; `ATTEMPT_LIMIT` unchanged; `pending-failures.ts` code unchanged, doc only; tests use temp `data/` dirs), 2.6 (tests use `127.0.0.1` `smtp-server`; phase 2 commit `3d9a353` touches neither `run-send.ts` nor build-digest; fake secret values only), 3.6 (secrets only via `--env-file`, proxy only in a root-only temp env-file, nothing sourced, no `--force`/week label — test-pinned), 4.9 (`cmd_runs` fixed argv, `^run: mode=(daily|friday|check|alert) ` filter, printable + 300 chars; no ad-ops command installs/starts units).
- Open for ship (each names job + line): 4.7 `ops-check` log `::: shellcheck (N files)` listing the wrapper, `PASS: systemd units installed and verified`, `ALL PASSED`; 4.8 `image` log `PASS: summarise starts read-only with a tmpfs Claude home`, `ALL PASSED`; 5.9 `gate` log `Test Files .*45 passed`, no `failed`.
- `[human]` 5.10–5.15 open. Unproven until then: the real systemd install and `daemon-reload` as PID 1, `MONITOR_INVOCATION_ID` on the server's systemd, `summarise` read-only with the real token, a real OnFailure → alert mail, the 07:30 no-op and the 09:15 check on a real Friday.

MERGE: CLEAR — the one CRITICAL (two-pass redaction) and two cheap warnings are fixed and test-pinned in 6afaf79, all suites re-run green (45 files / 959 tests, installer, shellcheck, actionlint, image smoke), remaining warnings deferred with Trigger lines.

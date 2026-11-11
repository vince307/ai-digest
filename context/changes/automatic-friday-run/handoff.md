# Handoff — `automatic-friday-run` (slice S-07)

Written by the `/10x-research` step of autonomous run `2026-11-11-s07`: research is complete and recommends a root
wrapper + systemd timers + `OnFailure=` alert, two new engine commands and no migration. The next agent must not
plan any step that installs or starts units on the server: activation stays `[human]` (D3), and no timer may call
`send <week>` or `--force` (repeat-safety lives in the engine).

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | 2 on the branch (`docs(automatic-friday-run): change identity (autonomous run)`, `docs(automatic-friday-run): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/automatic-friday-run/research.md` | findings: server container shape, proxy, read-only summarise, exit-code table, failure mail via `notify-failure` + `OnFailure=`, `check-sent`, times, locking, logging, #9 without migration, other follow-ups, offline unit tests, proposed 5 phases |
| `context/changes/automatic-friday-run/change.md` | status `new` → `preparing`, `updated` (metadata guard only) |
| `context/changes/automatic-friday-run/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/automatic-friday-run` |
| `ssh ad-ops status` (read-only) | `app_tag=ab831c5…`, `image=ghcr.io/vince307/ai-digest`, `image_present=yes`, `proxy_file=set` |
| `ubuntu:24.04` + `apt-get install systemd`; `systemd-analyze calendar` | systemd 255.4; `Fri *-*-* 07:30 Europe/Warsaw` → `06:30 UTC`; `*-*-* 05:00 Europe/Warsaw` → `04:00 UTC` |
| `systemd-analyze verify` on a valid oneshot + timer | exit 0 |
| deliberate break: bad `OnCalendar` / non-existent `ExecStart` / unknown key | exit 1 / exit 1 / warning only (exit not affected) — so a test must install the wrapper at its `ExecStart` path and grep warnings |
| `grep` `unsentOlder\|stop\|worst` in `src/core/run-send.ts` | auto mode sends certain older weeks; `if (r.stop) return worst` names no current week (#10) |
| `src/core/config/sources.ts` `schema` | `youtube` `.min(1)` → observability #6 zero-channel half closes |

No gate commands run: docs-only step (no product code). Baseline on main inherited from the contract, unverified here.

## 4. Next command

`/10x-plan automatic-friday-run`

## 5. Open

- Proposed phases (research.md § Proposed phase shape): 1 engine retries + send lines (tdd); 2 `notify-failure` +
  `check-sent` (tdd); 3 root wrapper `deploy/…/ai-digest-run.sh` (tdd, stub binaries like `deploy/ops/ad-ops.test.ts`);
  4 systemd units + `install-ops.sh` + `install-ops.test.sh` verify (impl); 5 docs + `[human]` rows (impl).
- AGENTS.md `send` entry is stale (claims older weeks never auto-sent and a `send: unsent older week=` line that does
  not exist in `src/core/run-send.ts` `runSend`) — fix in the docs phase.
- Unknowns left for `[human]` rows: server `systemctl --version` (≥ 251 for `MONITOR_INVOCATION_ID`); real
  `summarise` under `--read-only` + tmpfs home with the OAuth token (`apiKeySource`, row 5.9); Pi egress (row 6.13);
  exhausted count (failed-item-retries #2); NULL `audio_language` rows on the server (not observable).
- Carried risks: no alarm when the VPS or its SMTP is down (owner-accepted, `[human]` accept row vs FR-012); the
  check's own liveness unmonitored; SE-7 (older week without file) will mail every Friday until the batched audit fix.
- `notify-failure` redaction must also cover `YOUTUBE_API_KEY` and `CLAUDE_CODE_OAUTH_TOKEN` values (`redactor` in
  `src/core/mail/smtp.ts` covers only SMTP fields).
- Deferred with triggers (plan should record): metadata refresh (before 2026-12-10, D4), video-transcripts #9
  (dub pick on NULL language), per-run cap (video-transcripts #10), Pi health check (observability #2).

## 6. Autonomous decisions

- **R1 — No migration for #9.** Chosen: age = time waiting (`items.seen_at`; `ok` transcript `last_attempt_at` for
  summarise), count an uncounted failure once ≥ 7 days. Rejected: migration 0007 with a first-uncounted-failure
  column. Why: #9 gives that column as an example; with daily cadence and limit 3 a video waiting 7 days has had
  uncounted failures; no schema risk. Would change it: the owner asking for exact uncounted-time measurement.
- **R2 — Failure mail via `OnFailure=` + engine `notify-failure`, not a wrapper-only mail or shell mailer.** Why: one
  path covers step failures, wrapper crashes and timeouts; reuses SMTP config and redaction. Would change it: the
  server's systemd lacking `MONITOR_INVOCATION_ID` (< 251) — then the wrapper mails itself and exits 0 after mailing.
- **R3 — No dedupe store for failure mails.** One mail per failed invocation, bounded volume. Would change it: the
  owner finding the daily mails noisy in the first week.
- **R4 — Times 05:00 daily, Fri 06:00 + 07:30, check Fri 09:15 (Europe/Warsaw), `Persistent=true`.** Why: US-01
  06:00, one retry inside the 09:00 NFR. Would change it: the owner fixing other times (D7).
- **R5 — Close video-transcripts #11 and observability #6 zero-channel half; defer video-transcripts #9/#10.** Why:
  `read_proxy_file` forces `http://`; `sources.ts` `.min(1)`; the dub path needs primary to fail on a NULL row; the
  queue is small and bounded by existing stops. Would change it: a scheme-less proxy on any path, or a dub picked in
  server logs.
- **R6 — Read-only `ad-ops runs` is a lean-in, plan's choice.** D3 forbids install/trigger commands, not reads. Would
  change it: the owner refusing any `ad-ops` widening.
- Earlier decisions D1–D7 in `change.md` stand.

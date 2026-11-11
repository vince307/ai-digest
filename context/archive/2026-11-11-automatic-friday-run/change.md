---
change_id: automatic-friday-run
title: Automatic Friday run with daily collection, failure mail and an independent sent check
status: archived
created: 2026-11-11
updated: 2026-11-11
archived_at: 2026-11-11T20:27:28Z
---

## Notes

Roadmap slice **S-07** (`context/foundation/roadmap.md` `### S-07`). Outcome: the author gets the digest on Friday by
09:00 Europe/Warsaw without running anything by hand; new items are collected daily; repeating a run never summarises
or sends twice; a run failure sends an e-mail; an independent check alarms when the week was not sent by Friday 09:00.
PRD refs: FR-003, FR-012, US-01, NFR „Digest dociera do skrzynki w piątek do 9:00 czasu Europe/Warsaw”.
Run: autonomous run `2026-11-11-s07`, branch `feat/automatic-friday-run` cut from `main` at `ab831c5`.

No UI (phase 1 CLI): no design kit binding, no visual gate, E2E off.

### Orchestrator-supplied facts (2026-11-11, not in any repo file)

- The server was activated on 2026-11-11: `/opt/ai-digest/secrets.env` (`root:root` 600) holds
  `CLAUDE_CODE_OAUTH_TOKEN`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_TO`,
  `YOUTUBE_API_KEY` (no `ANTHROPIC_API_KEY`); `/opt/ai-digest/root` (uid 1000) holds `sources.yaml` and
  `data/ai-digest.db`.
- By hand on the server: `build-digest` + `send` of 2026-W46 (empty week) exit 0, the mail landed in the inbox; one
  `fetch`: 7/7 channels ok, 350 new (15 accepted), exit 0. Those 15 accepted videos wait for `transcripts` and
  `summarise`. No `transcripts` or `summarise` has ever run on the server, and nothing runs on a schedule yet.
- The deployed image tag is in `/opt/ai-digest/deploy.env` (`APP_TAG`); `ssh ad-ops status` prints it.

### Owner decisions binding this slice (agent contract, run-specific rules)

- Daily: `fetch` → `transcripts` → `summarise`. Friday: `build-digest` → `send`, delivered by 09:00 Europe/Warsaw.
- A run failure sends an e-mail; repeating a run never summarises or sends twice.
- Independent check: a SEPARATE timer on the SAME VPS, after the Friday send window, checks that the current week was
  sent and e-mails an alarm when not. Weaker than FR-012 literally (no alarm when the whole VPS is down) — accepted by
  the owner at Step 0, still gets a `[human]` row (accept, or ask for an off-server check later).
- Installing systemd units needs root, which the run never has: units and scripts live in `deploy/`, installed by the
  maintainer with exact commands in `deploy/README.md` and a `[human]` row. The timer reads the deployed image tag at
  run time (`/opt/ai-digest/deploy.env` `APP_TAG`), so later deploys need no reinstall. The transcript proxy comes
  only from the root-owned `/opt/ai-digest/transcript-proxy` (`deploy/README.md` § 14), never hard-coded.
- The run never triggers a production engine run; the first real timer run is a `[human]` observation row.
- Out of scope: audit 2026-11-11_1908 findings EF-1, EF-5, SE-7 (batched later).

## Roadmap claims vs repo now

Checked against `main` at `ab831c5` on 2026-11-11.

| # | Roadmap claim (plan time) | Repo now | Correction |
|---|---|---|---|
| 1 | Prerequisites S-06, F-02 | Both `done` in `## At a glance`; `send` exists (`src/core/run-send.ts`), `Deploy` gated by `DEPLOY_ENABLED` (set since 2026-11-10) | none — met |
| 2 | Parallel with S-02, S-08 | Both `done` (archived 2026-11-07, 2026-11-11) | moot: nothing runs in parallel |
| 3 | Blockers: — | Units need root on the server; the run has only `ssh ad-ops` (no install command) | not a blocker, but delivery ends at "units in repo + README commands"; activation is a `[human]` row |
| 4 | „nowe pozycje są zbierane codziennie” (FR-003) | `pnpm run fetch` exists; no systemd unit, timer or crontab anywhere in `deploy/`, `scripts/`, `src/` (grep `systemd\|\.timer\|OnCalendar\|crontab` hits only comments in `install-ops.sh`) | to build: daily chain `fetch` → `transcripts` → `summarise` (owner decision adds transcripts and summarise to the daily run) |
| 5 | „powtórzenie runu nie streszcza ani nie wysyła drugi raz” | Already holds in the engine: `summarise` takes only videos with no summary; automatic `send` of an already sent week exits 0 and sends nothing; `build-digest` in a sent week adds nothing („already sent; nothing added”) | S-07 must not add a path that bypasses it (no `--force`, no explicit `send <week>` from a timer); a test over the scheduled entry point proves repeat-safety rather than new idempotency code |
| 6 | „błąd runu wysyła e-mail” | No failure-mail path exists; SMTP transport, config reader and redactor exist in `src/core/mail/smtp.ts` | to build, reusing `src/core/mail/`; must map `send` exit 1 lines (`not built`, `uncertain`, failed) per follow-ups below |
| 7 | „niezależne sprawdzenie alarmuje, gdy do piątku 9:00 digest nie wyszedł” | Nothing exists; `digests.sent_at` (migration 0004) is the stored fact a check can read | to build as owner decided: separate timer, same VPS; weaker than FR-012 literal → `[human]` row |
| 8 | Unknown: how the independent check survives a main-run failure at no extra cost | Answered by the owner at this run's Step 0 (separate timer, same VPS, same SMTP) | closed; residual: no alarm when the VPS or SMTP is down |
| 9 | Risk: a dead schedule sends no error, the check itself may stop | Unchanged | the check's own liveness stays a residual risk; record under Open |
| 10 | (implied) the engine runs on the server | Only `probe-transcripts` runs through `ad-ops-root` (`cmd_probe_transcripts`, `--read-only --tmpfs /tmp`, proxy env-file from `read_proxy_file`); `deploy/README.md` § 7 shows one-off `docker run --env-file secrets.env -v /opt/ai-digest/root:/srv/ai-digest` without proxy, without `--read-only` | the scheduled container needs the proxy env-file (only for transcripts) and a writable Claude config dir if run `--read-only` |

**Migration expected?** Possibly one (0007, forward-only, profile § 4). Follow-up env-failures-and-unsent-week #9 (bound
the stuck-video case at ~7 days of uncounted failures) needs an age from stored data; `transcripts` and
`summary_failures` keep only `last_attempt_at` and `attempts`, so a "first uncounted failure" time would be a new
column on an existing table (proof test on a populated table required). The plan may instead derive the age from
existing columns (e.g. `items.seen_at`) and need no migration. Scheduling, failure mail and the sent check need none
(`digests.sent_at` already exists).

## Follow-ups whose `Trigger:` names S-07

| Source (`context/archive/…/follow-ups/review-fixes.md`) | Item | Take |
|---|---|---|
| `2026-11-07-first-video-fetch-review` #6 | Schedule replaces the cron-line `cd` fix (owner 3.11) | **in scope**: working dir = mounted root `/srv/ai-digest`, never `cd` |
| `2026-11-09-gated-server-deploy` (separate uid / cron `cd`) | data owned by uid 1000; timer must set the root | **in scope** for the root; separate uid **deferred** (unchanged risk, `deploy` already in `docker` group; README § 7 says so) |
| `2026-11-07-first-video-fetch` „Odświeżanie metadanych API” | refresh `title`/`duration_sec` within < 30 days (YouTube Developer Policies III.E.4) | **deferred** to its own slice with a dated trigger: before 2026-12-10 (30 days after the first server fetch). See decision D4 |
| `2026-11-09-transcript-home-proxy` #3 | engine container gets the five-line proxy env-file only (reuse `read_proxy_file`) | **in scope** |
| `2026-11-10-video-transcripts` #2 | engine env-file and a server-side transcripts run | **in scope** (first real run is `[human]`) |
| `2026-11-10-video-transcripts` #3, `2026-11-11-observability-fixes` #16 | probe hardening P5, P7, P9, T-13 | **deferred**: probe is not on the schedule; trigger rewritten to the next probe change |
| `2026-11-10-video-transcripts` #9 | auto-dub pick with NULL `audio_language` before the first server transcripts run | **research**: `collect.ts` writes `audio_language` now; research counts NULL rows reachable on the server path and the plan decides |
| `2026-11-10-video-transcripts` #10 (cap half) | per-run cap | **plan decides**; 15 waiting videos today, summarise streak/usage stops exist |
| `2026-11-10-video-transcripts` #11 | `scrubUserinfo` misses scheme-less proxy | **research**: `read_proxy_file` validator may already force a scheme; close or fix |
| `2026-11-10-video-verdict-summary` #1 | server summarise: network, writable `CLAUDE_CONFIG_DIR` under `--read-only`, telemetry opt-out | **in scope** |
| `2026-11-10-video-verdict-summary` #2 | observe `apiKeySource` under `CLAUDE_CODE_OAUTH_TOKEN` | first-run `[human]` observation (with 5.9) |
| `2026-11-11-digest-email-delivery` #3 | chain `build-digest` → `send`, map `send` exit 1 to failure mail | **in scope** (catch-up half closed by env-failures #5) |
| `2026-11-11-digest-email-delivery` #4 | old weeks without marker on first auto send | closed already (env-failures phase 3) — nothing to do |
| `2026-11-11-env-failures-and-unsent-week` #3 | stuck-only queue retried daily | observation trigger (7 daily runs); superseded by #9 if #9 lands |
| `2026-11-11-env-failures-and-unsent-week` #4 | map `send: week=<label> uncertain:` to failure mail | **in scope** |
| `2026-11-11-env-failures-and-unsent-week` #6 | `runSend` outer catch drops `worst` / names no week | **in scope** as part of the exit mapping (failure mail carries the output lines) |
| `2026-11-11-env-failures-and-unsent-week` #8 | `uncounted=` may over-report by one | observation trigger on logs — not now |
| `2026-11-11-env-failures-and-unsent-week` #9 | stuck-video age bound (~7 days) | **in scope** (owner: before the daily timer runs) |
| `2026-11-11-env-failures-and-unsent-week` #10 | „current week not tried” line when an older week's send fails | **in scope** (not in `src/core/run-send.ts` today) |
| `2026-11-11-failed-item-retries` #2 | server exhausted count unobserved | first-run `[human]` observation |
| `2026-11-11-failed-item-retries` #4, #8 | cadence: daily transcripts/summarise, limit 3 ≈ 3 days | **in scope** (the cadence itself) |
| `2026-11-11-observability-fixes` #1 | unit, journald, `OnFailure=`, env-file for server transcripts/summarise | **in scope** |
| `2026-11-11-observability-fixes` #2 | Pi/tinyproxy health check | **partial**: a `blocked` transcripts run already exits 1 → failure mail; a dedicated Pi health check deferred |
| `2026-11-11-observability-fixes` #3 | `Verify` proves the file, not the process | **partial**: each scheduled run logs the image tag it ran; a running-process compare stays open |
| `2026-11-11-observability-fixes` #4 | egress proof through the Pi | first-run `[human]` (row 6.13) |
| `2026-11-11-observability-fixes` #6 | `0/0 channels ok` exits 0; truncation does not change exit | **plan decides**; lean in (cheap, otherwise a silently empty daily run) |
| `2026-11-11-observability-fixes` #17 | build identity in output/journald | **in scope** light: the run logs `APP_TAG`; SDK version in `summaries` deferred |

## Open `[human]` rows in archived plans that wait for S-07

- `2026-11-10-video-verdict-summary/plan.md` 5.9 — one `summarise` with only `CLAUDE_CODE_OAUTH_TOKEN` on the server,
  `apiKeySource` none: answered by the first real daily run (new `[human]` observation row in this plan).
- `2026-11-11-observability-fixes/plan.md` 6.13 — T-3 egress proof through the Pi at S-07's first server run.
- (Closed but pointing here: `2026-11-07-first-video-fetch-review` 3.11, `2026-11-11-env-failures-and-unsent-week`
  4.7 → follow-ups #6 and #9 above.)

## Autonomous decisions

- **D1 — Next step `/10x-research`, not `/10x-plan`.** Chosen: research first. Rejected: plan directly (the skill's
  default). Why: the slice spans engine code (`run-send`, retries), the server container shape (`ad-ops-root`
  hardening flags, proxy env-file, Claude config dir) and systemd units, with ~20 triggered follow-ups to place.
  Would change it: none — the run's step order fixes research next.
- **D2 — Independent check on the same VPS.** Chosen: owner decision (separate timer, same VPS, same SMTP).
  Rejected: an off-server check (healthchecks-style dead-man switch, GitHub Actions cron) — costs Actions minutes
  shared with CoiledSpring or a new service. Why: owner decision at Step 0. Gap vs FR-012 literal: no alarm when the
  VPS or its outbound SMTP is down → `[human]` row to accept or ask for an off-server check. Would change it: the
  owner asking for an off-server check, or a Friday where neither digest nor alarm arrived.
- **D3 — Activation is human.** Chosen: units and scripts in `deploy/`, exact install commands in `deploy/README.md`,
  a `[human]` install row and a `[human]` first-run observation row. Rejected: adding an install/trigger command to
  `ad-ops` (would widen the agent's server rights). Why: run-specific rules (no root, the run never triggers a
  production engine run). Would change it: the owner allowing an `ad-ops` command that installs or starts the units.
- **D4 — Metadata refresh deferred.** Chosen: defer the 30-day `videos.list` refresh (first-video-fetch follow-up) to
  its own slice with trigger "before 2026-12-10". Rejected: fold it into S-07. Why: it is a data-compliance feature
  with its own API-quota and storage questions; S-07 already carries scheduling, failure mail, the check, container
  hardening and two engine follow-ups. Its own trigger allows "S-07 or a separate slice before the first 30 days".
  Would change it: research showing it fits one small phase on the daily chain with no migration — then the plan
  may include it.
- **D5 — Separate engine uid deferred.** Chosen: keep uid 1000 as the data owner. Why: no new exposure (README § 7);
  changing ownership needs root on live data. Would change it: CoiledSpring's `deploy` user leaving the `docker` group.
- **D6 — Probe hardening deferred** (video-transcripts #3, observability-fixes #16). Why: `probe-transcripts` is not
  on the schedule. Would change it: the plan reusing the probe as a pre-run health check.
- **D7 — Times are the plan's choice**, bounded by the owner decisions: Friday send well before 09:00 Europe/Warsaw
  (systemd `OnCalendar` takes a time zone), the check at or after 09:00 Friday. Would change it: the owner fixing times.

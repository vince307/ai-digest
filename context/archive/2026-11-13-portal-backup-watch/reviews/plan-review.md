<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Portal and backup watch between deploys (audit OB-15, OB-16, OB-17, OB-28, OB-29)

- **Plan**: context/changes/portal-backup-watch/plan.md
- **Mode**: Deep (code checked inline, no sub-agent: the surface is six shell/unit files and their tests)
- **Date**: 2026-11-13
- **Verdict**: SOUND
- **Findings**: 0 critical, 3 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding

Grounding: 12/12 paths ✓ (`ai-digest-portal.service`, `ai-digest-run.sh`, `units.test.ts`, `ai-digest-run.test.ts`,
`image-smoke.sh`, `ad-backup`, `ad-backup.test.ts`, `ad-ops-root`, `ad-ops.test.ts`, `install-ops.test.sh`,
`deploy/README.md`, db-offsite-backup follow-ups); symbols ✓ (`PORTAL_FLAGS`, `mode_portal` `health_js`, `mode_check`
backup gate, `stamp_line`, `run`, `PULL_STAMP`, `cmd_runs` grep `^run: mode=(daily|friday|check|backup|alert) `,
`ad-backup` `exec tar` / single `logger` in `reject` / `need_store`, `ad-deploy-root` `portal_restart` =
`systemctl try-restart` only, test "PORTAL_FLAGS … equal the image smoke's exactly", "runs fixed argv only…",
`STUB_MKTEMP_FAIL`, `LOGGER` stubs, Next `start-server.js` `cleanup` 143/130 per research); brief↔plan ✓.
Progress↔Phase ✓ (8+3, 5+1, 6+2, 6+6 rows map 1:1; one `## Progress`; no checkboxes in phase bodies).

## Checks the step prompt asked for

- **Drivers**: Phase 1–3 `tdd` correct (no forced restart, `--init`, killing probe, portal check block, after-setup
  alarm, `pull:` lines or second `runs` read exists; each has a test file that can fail first); Phase 4 `impl` correct
  (docs, follow-ups, sweep). No `e2e` phase (no browser risk).
- **`Full e2e in phase gate: no`** on all four: correct — no phase touches `src/app/`, rendered UI or routes; the
  `--init` change lives in the server container flags, which Playwright (standalone build on 3102) never runs.
- **Planned stops silent**: `systemctl stop`/`restart`/deploy `try-restart` → SIGTERM via the client → tini → Next
  `process.exit(143)` → `SuccessExitStatus=130 143` (kept) → `Result=success`, no `OnFailure=` (research § 2 case 2,
  J2/J3 with `--init`). `ad-deploy-root` only `try-restart`s (no `docker stop`/`rm` of the portal), unchanged by the plan.
  `PartOf=docker.service` makes `systemctl restart docker` a planned restart (case 5). Row 1.9 carries the reviewer check.
- **Never-set-up server silent**: portal block only when `is-enabled ai-digest-portal.service` = `enabled` (installed,
  never enabled → `disabled`); backup after-setup alarm only when `last-backup-ok` or `last-pull` exists (absent before
  § 17 steps 6/7). The existing "timer not enabled … even with no stamps" case stays the guard. See F1/F2 for the gaps.
- **Slow start never killed**: counter armed only by the first success, file in the per-container `/tmp` tmpfs (fresh
  after every restart); a portal hung before its first answer is left to the check (`starting`/`unhealthy` → alarm).
- **Logging**: `pull:` lines from fixed words, `NAME_RE`-validated names and integers; `rejected` lines (client
  `%q` text) stay out of `runs`; `cmd_runs` keeps printable/300-char/`tail` filters. Health output stays in Docker's
  health log, no secret anywhere. F4 tightens the `get` stdout guarantee.
- **amd64 emulation**: no row requires a local amd64 container — row 1.5 explicitly falls back to recording the
  infrastructure failure, the image proof is `[reviewer] (CI at ship)` row 1.10, and row 1.4 is a native-arch
  `node:22-bookworm` proof. `install-ops.test.sh` (`ubuntu:24.04`) and shellcheck pull natively (ci-local pulls shared
  images without `--platform`). Only ci-local's `image` job is amd64 — a ship-time infrastructure risk already in
  Open Risks.
- **PRD**: PRD v1 Non-Goal "Brak alertów w czasie rzeczywistym" is about the product rhythm (weekly digest); FR-012
  already makes a failure mail part of the product and the portal unit has had `OnFailure=` mail since F-01. The new
  mails are failure notices of the same kind (a health kill = a failed run; check alarms on the weekly cadence), capped
  at 5 starts per hour. Decision sound; `[human]` row 4.8 names it with PRD v2 Open Question 1. Not overturned.
- **Follow-ups**: db-offsite-backup FU-1 (partly in, justified: never-enabled stays silent until § 17 step 8), FU-4
  (out, `cmd_status` untouched — its trigger does not fire), FU-2 (cadence, owner), portal FU § 4 / § 6 (triggers not
  fired). Triggers naming touched files: automatic-friday-run #13 (closed by audit-fixes-batch), observability-fixes
  #14/#25 and markdown-weekly-digest #7 (`image-smoke.sh`, closed by S-06); audit-fixes-batch #8 (`step`) and #10
  (`HARDEN`) do not fire (neither is edited). No open follow-up is dropped.

## Findings

### F1 — After-setup backup alarm fires on deliberate states

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 (`mode_check` else branch) / Phase 4 runbook
- **Detail**: Runbook § 17 writes `last-backup-ok` (step 6) and `last-pull` (step 7) before step 8 enables the timer:
  a setup spanning a Friday 09:15 mails an alarm. § 17 "Odwołanie" (`disable --now ai-digest-backup.timer`) leaves both
  stamps, so after a deliberate revocation the check alarms every Friday forever. The plan's runbook intent did not
  say either.
- **Fix**: Phase 4 runbook intent now requires: steps 6–8 in one sitting outside Fri 05:00–09:15; "Odwołanie" also
  removes both stamps. (Restore procedure disables the check timer too, so it is not affected.)
- **Decision**: FIXED (plan.md Phase 4 § 1 Intent)

### F2 — Existing check tests would see the portal as enabled

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 § 1 Tests
- **Detail**: `ai-digest-run.test.ts` stub `systemctl is-enabled` answers `${STUB_ENABLED:-enabled}` for every unit
  except the backup timer, and the `docker` stub returns empty for `inspect`: with the new block every existing check
  case would print `portal=enabled … health=none` and exit 1.
- **Fix**: the portal unit gets its own stub variable defaulting to `disabled`; existing cases stay byte-identical.
- **Decision**: FIXED (plan.md Phase 2 § 1 Intent)

### F3 — Hourly start limit counts every start, drills can hit it

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 § 2 (`StartLimitIntervalSec=3600`) / row 4.11
- **Detail**: systemd's start limit counts manual starts, `PartOf=` restarts and the deploy's `try-restart` too. Row
  4.11's drills (enable, `docker stop`, SIGSTOP kill, `restart docker`) make 4–5 starts inside an hour; the next start
  is refused and the unit sits `failed`. Also a bare `docker stop` now restarts the portal, which a maintainer may not
  expect.
- **Fix**: § 16 text: stop with `systemctl stop`/`disable --now`; `systemctl reset-failed ai-digest-portal.service`
  between drills or after the limit was hit.
- **Decision**: FIXED (plan.md Phase 4 § 1 Intent)

### F4 — `logger` stdout inside `get`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (`ad-backup get`)
- **Detail**: the plan guarded `logger` with `2>/dev/null || true` only; anything it printed to stdout would corrupt
  the tar stream the Pi reads.
- **Fix**: `>/dev/null 2>&1 || true` on every `logger` call.
- **Decision**: FIXED (plan.md Critical Implementation Details)

### F5 — Smoke pid lookup in the slim image

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 § 3 (`image-smoke.sh` kill step)
- **Detail**: `node:22.22.3-bookworm-slim` has no `pgrep`/procps; the smoke's SIGSTOP needs a `/proc` scan, and the
  smoke's convention (closed observability-fixes #14) is `|| fail` on every capture.
- **Fix**: stated in the Phase 1 § 3 intent.
- **Decision**: FIXED

### F6 — Probe self-timeout under emulation

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Open Risks
- **Detail**: in ci-local's amd64 `image` job a slow emulated probe counts as a failure after 4 s; three in a row
  after the first success would kill the smoke portal early.
- **Fix**: recorded in Open Risks & Assumptions (diagnosis hint for a flaky `image` job).
- **Decision**: FIXED (recorded)

### F7 — Ship gate depends on amd64 emulation

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Open Risks
- **Detail**: no phase row needs local amd64, but `scripts/ci-local.sh` job `image` (rows 1.10 at ship) does; until
  Docker Desktop's emulation works again the ship cannot reach a green `ci-local`. Already in the plan's Open Risks;
  orchestrator/infrastructure, not plan.
- **Decision**: ACCEPTED (recorded)

### F8 — Planned stops and dockerd behaviour rest on systemd 255 / Docker 29 experiments

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: D1, rows 4.10/4.11
- **Detail**: the server's Docker version and `live-restore` are unknown; the plan already carries `[human]` rows
  4.10 (record them) and 4.11 (drills) and the check as backstop for `stop docker` + `start docker`.
- **Decision**: ACCEPTED (covered by `[human]` rows)

VERDICT: PROCEED — approach proven by research's experiments and matches the code; three warnings fixed in plan.md (stub default, deliberate-disable stamps, start-limit drills), no phase needs a local amd64 container.

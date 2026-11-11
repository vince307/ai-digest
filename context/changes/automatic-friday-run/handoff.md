# Handoff — `automatic-friday-run` (slice S-07)

Written by the ARCHIVE + SHIP step of autonomous run `2026-11-11-s07` (final pre-merge state, before the push). Earlier:
`/10x-impl-review` found one CRITICAL (two-pass secret redaction in `notify-failure`) and three cheap warnings, fixed in
`6afaf79`, verdict `MERGE: CLEAR`. This step archives the change (`/10x-archive`), then pushes, opens the PR, runs
`ci-local`, ticks the `[reviewer] (CI at ship)` rows from the PR head's `ci-local` logs, merges, waits for the deploy and
verifies it. PR/CI/merge/deploy recorded in context/runs/2026-11-11-s07/run-log.md.

## 1. State

| | |
|---|---|
| Branch | `feat/automatic-friday-run`, cut from `main` at `ab831c5` |
| Commits | phases `5585761`, `3d9a353`, `f0da74d`, `72e29e1`, `b435118`; review fix `6afaf79`; plus docs commits and this one |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-11-s07/run-log.md |
| `change.md` status | `archived` (folder moved to `context/archive/2026-11-11-automatic-friday-run/` in this step) |
| `## Progress` rows remaining | 9 (`grep -c '^- \[ \]' plan.md`): `[reviewer] (CI at ship)` 4.7, 4.8, 5.9; `[human]` 5.10–5.15 |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/automatic-friday-run/reviews/impl-review.md` | review report, findings F1–F9, evidence table, ends `MERGE: CLEAR — …` |
| `src/core/run-notify-failure.ts` (+ test) | F1: one regex over all eight secret values, longest first; F2: `MAX_LINE_CHARS` 2000 per journal line |
| `deploy/systemd/ai-digest-run.sh` (+ test) | F3: `step` removes the container after rc 124/137; F4: alert container `ai-digest-run-notify-failure-<unit>`; header exit list; `need_secrets` points at § 7 |
| `src/core/pending-failures.ts` | header comment names the age bound (plan Phase 1 contract) |
| `deploy/README.md` § 3, § 15 | installer re-run also after `deploy/systemd/` changes; full exit-code rule (proxy skip, alert without image, `missed` = 1) |
| `AGENTS.md` | `notify-failure` entry: lines cut to 2000 characters |
| `context/changes/automatic-friday-run/follow-ups/review-fixes.md` | items 11–13 (F6, F7, F8) with `Trigger:` lines |
| `context/changes/automatic-friday-run/plan.md` | rows 1.6, 2.6, 3.6, 4.9 ticked `— impl-review` |
| `context/changes/automatic-friday-run/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint`; typegen + `tsc --noEmit` | clean / clean, before and after fixes |
| `vitest run --passWithNoTests` (sandbox off) | before fixes 45 files / 955 tests (baseline 41 / 881, +4 files, +74 tests, reconciled per file in the report); after fixes 45 / 959 (+4 review tests) |
| `pnpm build` | OK before and after |
| installer container test | `ALL PASSED` (units verified, timers not enabled, `ad-ops runs`), re-run after the wrapper fix: `ALL PASSED` |
| shellcheck CI set / actionlint | exit 0 (wrapper in the set) / exit 0; shellcheck re-run on the fixed wrapper: exit 0 |
| image build + `scripts/image-smoke.sh` | `ALL PASSED` with the three S-07 PASS lines (not rebuilt after `6afaf79`: the engine change is covered by Vitest; the CI `image` job rebuilds at ship) |
| deliberate breaks | `runSend` not-tried line removed → #10 case red; `weekday_gate` accepting 1 → missed case red; restored. New F1–F4 tests red before their fixes, green after |
| live `check-sent` | copied DB under the scratchpad `AI_DIGEST_ROOT`: not built 1, usage 2, uncertain 1, built-not-sent 1, sent 0 |
| live `notify-failure` | real CLI entry → local `smtp-server` (127.0.0.1, STARTTLS, throwaway cert): sent, exit 0, no fake secret value in the received message; bad unit → exit 2 |
| security greps | no `.claude/` change, no `--no-verify`, no migration, no real IP/port/tailnet name in the diff |
| E2E | none (E2E=off) |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)`: 4.7 `scripts/ci-local.sh --log <PR head sha> ops-check` (`::: shellcheck (N files)` listing `deploy/systemd/ai-digest-run.sh`, `PASS: systemd units installed and verified`, `ALL PASSED`); 4.8 `… image` (`PASS: summarise starts read-only with a tmpfs Claude home`, `ALL PASSED`); 5.9 `… gate` (`Test Files .*45 passed`, none failed).
- `[human]` checklist: 5.10 install per `deploy/README.md` § 15 (`systemctl --version` ≥ 251, enable three timers, `list-timers`); 5.11 test alert mail; 5.12 first daily run journal; 5.13 first Friday (mail by 09:00, 07:30 no-op, check `sent`); 5.14 accept same-VPS check vs FR-012; 5.15 confirm times, missed-Friday policy, 7-day bound.
- Unproven until the human rows: `install-ops.sh` `daemon-reload` with systemd as PID 1, `MONITOR_INVOCATION_ID`, `summarise` read-only with the real token, a real `OnFailure=` alert.
- Deferred findings: `follow-ups/review-fixes.md` #11 (`mode_check` false alarm / false `missed` after downtime), #12 (`mode_friday` late lock swallows the 07:30 retry), #13 (flag-set copies, `cmd_runs` unbounded journal read, `scrubUserinfo` layer, per-step secrets); F9 pre-existing `runTranscripts` unrecorded-failure branch for the batched audit slice.

## 6. Autonomous decisions

- **A1 — Archive despite 9 pending Progress rows** (0 automated, 9 manual): `/10x-archive` labels `Continue archiving`
  Recommended for manual-only rows. 4.7, 4.8, 5.9 are ticked from the `ci-local` logs of the PR head in this step;
  5.10–5.15 are a post-run checklist for the maintainer (server install needs root, which the run never has; first real
  runs are observations). Would change it: an automated row pending.
- **A2 — Archive without SHA repointing**: the PR is merged with `--merge` (a merge commit), so the phase SHAs stay in
  `main` history; four `— impl-review` rows without a sha are reviewer ticks, not commits. Would change it: a squash merge.
- **A3 — Roadmap**: S-07 `done`; S-09 (only dependent) `Ready for /10x-plan` → `yes`; the dated trigger
  „before 2026-12-10” (30-day metadata refresh, follow-up #1) restated in the S-07 backlog row.

- **R1 — F1 rated CRITICAL** although it needs a mail value to be a substring of a token: the step prompt says any secret hole is CRITICAL, and the test proved a real partial leak. Would change it: nothing; the fix is strictly safer.
- **R2 — F2–F4 fixed instead of deferred**: each was a few lines with a red-first test and broke no contract (container names and line cap are internal). Would change it: a reviewer wanting the alert container name stable for ops scripts (none reads it).
- **R3 — F6 deferred**: fixing it changes `check`'s lock and `TimeoutStartSec` and the gate order (design change, mail noise only, never a missed send); owner row 5.15 covers the schedule. Would change it: a false alarm in practice.
- **R4 — Image not rebuilt after `6afaf79`**: only the `notify-failure` body logic and the wrapper changed; the smoke's `notify-failure` case checks fail-closed config, unaffected. The ship CI `image` job rebuilds. Would change it: an image-smoke case touching redaction.
- **R5 — Live `notify-failure` used `NODE_EXTRA_CA_CERTS` with a throwaway cert** for a local STARTTLS `smtp-server`, so the real CLI path (default certificate validation) ran unmodified. Would change it: nothing.
- **R6 — Skill triage prompts decided in place** (no `AskUserQuestion`): CRITICAL fixed, cheap WARNINGs fixed, others to follow-ups; no lesson recorded (no recurring rule beyond the existing redaction pattern).

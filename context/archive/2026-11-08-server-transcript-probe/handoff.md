# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-impl-review` step of run `2026-11-08-pending-f01` and finalised by the ship step before the push: full-plan review (phases 1–3) APPROVED, `MERGE: CLEAR`; one WARNING fixed in `7c5936a`. The ship step archives the change (`change.md` `status: archived`), sets roadmap F-01 to `in-progress` and opens the PR. No server result exists — every probe run so far is a Mac result; the archive step must set F-01 to `in-progress`, never `done` (plan `## Archive handling (roadmap)`).

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | docs commits + `6ae268a` (P1) + `e0286a5` (P2) + `9bf5920` (P3) + `7c5936a` (impl-review fix) + `58bfbcf` (impl review) + this final handoff + the archive commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-08-pending-f01/run-log.md |
| `change.md` status | `archived` (archive commit `chore(archive): zamknij server-transcript-probe`) |
| `## Progress` rows remaining | 7 (`grep -c '^- \[ \]' plan.md`): 2.7, 3.10 `[reviewer] (CI at ship)`; 3.11–3.15 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/server-transcript-probe/reviews/impl-review.md` | review report (evidence table, security review, findings F1–F5, `MERGE: CLEAR` last line) |
| `deploy/README.md` | § 12: sentence on reading `suspect` / `empty transcript` + Mac reference run (commit `7c5936a`) |
| `context/changes/server-transcript-probe/follow-ups/review-fixes.md` | entry 4: `BLOCK_REASON` matches age gates (Trigger: S-03) |
| `context/changes/server-transcript-probe/plan.md` | Progress 1.9, 3.9 ticked; 3.5 gained ` — 9bf5920` |
| `context/changes/server-transcript-probe/change.md` | `status: impl_reviewed` |
| `context/changes/server-transcript-probe/handoff.md` | this file |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| `pnpm lint` / `next typegen && tsc --noEmit` / `pnpm build` | OK / OK / OK |
| `vitest run --passWithNoTests` | 19 files, 336 tests = baseline 16 / 301 + 3 files / +35 tests (28 probe + 7 ad-ops) |
| Installer container test | `PASS: probe-transcripts without APP_TAG exits 1 before docker`, `ALL PASSED` |
| shellcheck v0.11.0 | clean, rc 0 |
| `scripts/ci-local.sh --no-status 0752727…` (real) | exit 0: `gate success 28`, `ops-check success 23`, `image success 36`; image log has the three probe PASS lines before `ALL PASSED`; ops-check log has the probe PASS line; gate (bash 5 container) 336 passed |
| Break (a): `classify` without `LOGIN_REQUIRED`/reason precedence | red `expected 'no_captions' to be 'blocked'`; restored. Proves the trap fix |
| Break (b): `-e X=1` in `cmd_probe_transcripts` docker run | red on the exact-argv test; restored, 43/43 |
| Mac probe, hardened container from HEAD | 8× `ok`, exit 0 — **Mac result, not a server result** |
| Probe ids live (oEmbed) | all four 200 |
| Dependency | `youtube-transcript` `1.3.1` exact, no deps, no install scripts |
| E2E | none (E2E off, no UI) |
| Server contact | none |

## 4. Next command

none — shipped

## 5. Open

- Ship: rows 2.7 (`image` job log, three probe PASS lines) and 3.10 (`ops-check` log, `PASS: probe-transcripts without APP_TAG exits 1 before docker`) are ticked from the PR head's `scripts/ci-local.sh --log <sha> <job>`. The PR changes no `scripts/ci-local.sh`, but runs the full CI anyway at ship.
- Archive: apply plan `## Archive handling (roadmap)` exactly — F-01 `in-progress` (At a glance + `### F-01`), no `## Done` entry, Backlog Handoff Notes „kod sondy scalony; czeka na uruchomienie na serwerze i zapis wyniku ([human])”, S-03 `blocked`.
- Human checklist (maintainer): 3.11 dispatch `Image` on merged main; 3.12 server pull + `APP_TAG`; 3.13 re-install ops; 3.14 `ssh ad-ops probe-transcripts` and record in `deploy/README.md` § 12 "Wyniki"; 3.15 PRD Open Question 2 / roadmap F-01, S-03 via their skills.
- Follow-ups `follow-ups/review-fixes.md` 1–4 (4 = `BLOCK_REASON` in `primary.ts` `classify`, Trigger: S-03).

## 6. Autonomous decisions

- **Triage without questions**: F1 (WARNING, cheap) fixed in `7c5936a`; F3 deferred to a follow-up; F2, F5 accepted; F4 fixed in docs. Would change: a maintainer preferring the Mac reference outside the runbook.
- **No review subagents**: the skill's two subagents were replaced by a direct read of every production file in the diff (ad-ops-root, primary, fallback, runner, cli, smoke, README) — the diff is small and the security checks had to be first-hand. Would change: a larger diff.
- **`scripts/image-smoke.sh` scope deviation accepted**: comment-only shellcheck directive, behaviour unchanged, CI green. Would change: a behaviour change in that line.
- **Reviewer rows 1.9 / 3.9 suffixed with the fix sha `7c5936a`**: the review read code unchanged since `9bf5920`. Would change: a convention requiring the review commit's own sha.
- **Mac reference in § 12**: added as prose, explicitly labelled Mac, not as a row of the server "Wyniki" table. Would change: the maintainer wanting § 12 to hold server data only.
- **Archive with open rows (ship step)**: chosen `Continue archiving (Recommended)`; the 7 open rows are all `#### Manual`: 2.7 / 3.10 `[reviewer] (CI at ship)` are ticked in the archived plan from the PR head's ci-local logs; 3.11–3.15 `[human]` are the maintainer's post-run checklist (server image pull, ops re-install, `ssh ad-ops probe-transcripts`, § 12 record, PRD/roadmap) that the run is forbidden to do (profile § 5). Would change: a row failing its CI evidence.
- **SHA suffix warning (1.9, 3.9 end in `(impl-review)`)**: left as is; the sha is present. No repointing: the PR merges with `--merge`, so every Progress sha stays in `main` history. Would change: a squash merge.
- **Roadmap at archive**: the skill's default (`done` + `## Done` entry) overridden by plan `## Archive handling (roadmap)` and contract § Change 2: F-01 `in-progress`, Backlog Handoff note set, "Ready for /10x-plan" for F-01 → `no` (code merged, waiting for the server result), S-03 stays `blocked` and not ready. Would change: a recorded server result in `deploy/README.md` § 12.

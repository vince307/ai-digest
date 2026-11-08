# Handoff — `server-transcript-probe` (slice F-01)

Written by the `/10x-tdd` Phase 3 step of run `2026-11-08-pending-f01`: Phase 3 is committed (`9bf5920`), rows 3.1-3.8 ticked, `change.md` status `implemented`. No server result exists; the container proof from Phase 2 and every local run are Mac results, and nobody may claim a server one.

## 1. State

| | |
|---|---|
| Branch | `feat/server-transcript-probe`, cut from `main` at `9b34a36` |
| Commits | 4 docs + `6ae268a` (P1) + `e0286a5` (P2) + `9bf5920` (P3) + docs commits for handoffs, sha suffixes and this close-out |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 9 (`grep -c '^- \[ \]' plan.md`): 1.9, 2.7, 3.9, 3.10 `[reviewer]`; 3.11-3.15 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-ops-root` | `cmd_probe_transcripts` body (fixed hardened `docker run` under `timeout`), `usage` line, argument message |
| `deploy/ops/ad-ops.test.ts` | docker/timeout stubs; `describe("probe-transcripts")` with 7 tests (it.each = 2), extended help test |
| `deploy/ops/ad-ops` | `MAX_WORDS` comment no longer promises video ids |
| `deploy/ops/install-ops.test.sh` | PASS line `probe-transcripts without APP_TAG exits 1 before docker` |
| `deploy/README.md` | § 8 probe line, new § 12 (runbook, line contract, "Wyniki" table with placeholder row) |
| `scripts/image-smoke.sh` | only a `# shellcheck disable=SC2054` line above `hard=` (shellcheck v0.11.0 flagged the commas of the `--tmpfs` value, from Phase 2) |
| `context/changes/server-transcript-probe/follow-ups/review-fixes.md` | three entries with `Trigger:` lines |
| `plan.md`, `change.md`, `handoff.md` | Progress rows 3.1-3.8, status, this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/server-transcript-probe` |
| RED: `vitest run deploy/ops/ad-ops.test.ts` with tests only | 8 failed, 24 passed; first assertion failure: `expected 'AUDIT: probe-transcripts abc\nad-ops:…' to contain 'takes no arguments'`; shim and status tests green. The stub still answered "not available until F-01" |
| GREEN | 32 passed (25 → 32) |
| `bash -n deploy/ops/ad-ops-root` | OK |
| shellcheck v0.11.0 on the AGENTS.md file list | first run: SC2054 in `scripts/image-smoke.sh` (`hard=` array); fixed with a disable directive; second run prints nothing, rc 0 |
| Installer container test (ubuntu:24.04) | `PASS: probe-transcripts without APP_TAG exits 1 before docker`, `ALL PASSED` |
| Break (a): `-v /opt/ai-digest/root:/srv/ai-digest` added to the `docker run` | red: "runs the pinned hardened container" test fails (1 failed, 31 passed). Restored. Meta-check: the exact-argv assertion catches the mount, so an extra flag cannot slip in unseen; it proves the argv is pinned, not that the real docker honours the flags |
| Break (b): drop `docker rm -f` in the 124 branch | red: "on timeout 124 removes its own container" (1 failed). Restored. Meta-check: that test alone covers it, as intended |
| Break (c): tag check replaced by `if false` | red: both "exits 1 before docker" cases (2 failed) and the installer container test `FAIL: ad-ops: probe-transcripts output: … ai-digest:none not present`. Restored (32 passed again) |
| Seam sweep | stale wording `rg` hits only the two negative assertions in `deploy/ops/ad-ops.test.ts` (intended, they pin the removal); hardening string counted once in `ad-ops-root` and once in `scripts/image-smoke.sh` (identical; `--network none` smoke-only); `eifcDbiHfFw` only in `probe-videos.ts` outside tests/recordings; all five classes and both mechanism names appear in README § 12 and in `src/core/transcripts/`; 3 `Trigger:` lines. `AGENTS.md` needs no entry (no new command, files or env) |
| Scope | `git diff main --stat` adds only the ops scripts, their tests, README, the smoke directive line and the change dir |
| Full gate: `pnpm lint` / `next typegen && tsc --noEmit` / vitest / `pnpm build` | all OK; vitest 19 files, 336 tests (baseline 16 / 301: +3 files, +35 tests, as the plan says) |
| Full e2e | skipped: phase says `Full e2e in phase gate: no`, no UI |
| Server contact | none (no `ssh ad-ops` call needed; no install-ops against the server) |

## 4. Next command

`/10x-impl-review server-transcript-probe`

## 5. Open

- `[reviewer]` rows 1.9, 2.7, 3.9, 3.10 (3.10 and 2.7 read the `ops-check` / `image` log at ship; 3.9 reads `cmd_probe_transcripts`, `usage`, README § 8/§ 12 together).
- Human checklist (maintainer only): 3.11 dispatch `Image` on merged main; 3.12 server pull + `APP_TAG`; 3.13 re-install ops; 3.14 `ssh ad-ops probe-transcripts`, record in README § 12 "Wyniki"; 3.15 resolve PRD Open Question 2 and roadmap through their skills.
- Archive: F-01 stays `in-progress` (`plan.md` `## Archive handling (roadmap)`); S-03 stays `blocked`.
- The server (datacenter IP) may answer `blocked`; follow-up 1 in `follow-ups/review-fixes.md` covers it.
- Test note: the dry-run argv test compares with `\` removed (bash 3.2 vs 5 `printf %q`); not verified in the CI container's bash 5 until `ops-check` runs at ship.

## 6. Autonomous decisions

- **Manual confirmation gate, commit message, unrelated dirty paths, next-phase question**: no human; committed the planned set only (explicit paths), message in Polish with `(p3)`, stopped after this phase. Would change: a dirty path outside the set.
- **Mixed phase**: TDD'd the ad-ops-root body; runbook, shim comment, installer test and follow-ups done inline; `Driver: tdd` kept.
- **`scripts/image-smoke.sh` touched** (outside the plan's scope list) for a shellcheck directive instead of quoting the tmpfs value, because the seam sweep greps the exact unquoted flag string. Rejected: quoting (breaks the grep). Would change: a decision to drop the grep.
- **Epilogue**: `change.md` set to `implemented` although `[reviewer]`/`[human]` rows are open (step prompt).

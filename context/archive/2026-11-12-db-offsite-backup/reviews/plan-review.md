<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Off-server database backup with a proven restore (M-2 F-02)

- **Plan**: context/changes/db-offsite-backup/plan.md
- **Mode**: Deep (claims verified inline against the code; no sub-agent — the risky claims sat in five files already open)
- **Date**: 2026-11-12
- **Verdict**: REVISE → SOUND after the fixes below were applied to plan.md
- **Findings**: 0 critical, 5 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F3, F4) |
| Blind Spots | WARNING (F1, F2) |
| Plan Completeness | WARNING (F5) |

## Grounding

Grounding: 9/9 paths ✓ (`deploy/systemd/ai-digest-run.sh`, `ai-digest-run.test.ts`, `units.test.ts`,
`deploy/ops/install-ops.sh`, `ad-ops-root`, `ad-ops.test.ts`, `scripts/image-smoke.sh`, `src/core/db/open.ts`,
`src/core/run-check-sent.test.ts`; `deploy/home/` correctly absent), 10/10 symbols ✓ (`lock`, `step`, `HARDEN`,
`stamp_line` with `find -user`, `timer_line`, `mode_check`, `mode_alert` allowlist, `migrate(db, migrationsDir)`,
`UNITS`, `cmd_runs`; "eight units" pinned twice in `units.test.ts`), brief↔plan ✓. Progress↔Phase: 5/5 phases,
criteria/rows 6/6 2/2, 6/6 2/2, 5/5 2/2, 5/5 1/1, 6/6 9/9; no checkbox outside Progress; every phase has
`Full e2e in phase gate: no`. Drivers: Phases 1–4 `tdd` (no `backup.ts`, `run-backup.ts`, backup mode, units,
`ad-backup` or `deploy/home/` exist; each has a failing test to lead), Phase 5 `impl` (docs/bookkeeping) — all right.

Focus checks from the step prompt:
- (a) Consistency: `VACUUM INTO` on a `readonly` connection (works on read-only databases), under `.run.lock`, at
  03:30 outside every slot; never `openDatabase` (which runs `migrate` = writes), proven by a deliberate break on a
  lower-`user_version` source; tests on temp roots only. OK (F6, F8 sharpen it).
- (b) Restore proof: the database half failed-without-copy already (`check-sent` → `not built`), the digest and
  source-list halves did not → F1.
- (c) Pull account: no sudo, forced command in both `authorized_keys` and an sshd `Match User` drop-in, regex-validated
  names, `tar` without `-h`, ack only of an existing name, container test of sudo/sshd isolation for `ops`, `root`,
  `ad-ops`, `ad-deploy`, installer snapshot/restore guard like the other drop-ins. Backup runs `secrets=no`, contents
  are DB + `sources.yaml` + `digest/` + `meta` + `SHA256SUMS`; `secrets.env` is never in the fixed file set. Root
  publish of an untrusted uid-1000 tree had one gap → F2. CI lint gap → F3.
- (d) Production: image only gains a command; `cmd_status`, `prod-verify`, deploy, `HARDEN`, `step` untouched; check
  lines gated on `systemctl is-enabled ai-digest-backup.timer`. The shared `lock` change contradicted this → F4.
- (e) Retention 7 (server) / 30 (Pi), bounded by count → F7.
- Follow-ups: every `Trigger: F-02` line in `context/archive/*/follow-ups/` is an M-1 id (image delivery, deploy) and
  is classified in `change.md`; `audit-fixes-batch` #8 met (`secrets=no`), #10 untriggered (`HARDEN` unchanged),
  `vps-agent-ops` #6 recorded. None names this slice. OK.
- macOS: `/sbin/sha256sum -c --strict` accepted on this Mac (observed), so the Open-Risks shim may be unnecessary;
  `deploy/**/*.test.ts` is in `vitest.config.ts` `include`, so `deploy/home/*.test.ts` runs.

## Findings

### F1 — Restore proof does not fail without the copied digest files or source list

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 1 › Tests (restore)
- **Detail**: The restore ran `check-sent` and `build-digest` on the restored root. `check-sent` reads only the
  `digests` row; `build-digest` on a sent week returns `already sent; nothing added` (`run-build-digest.ts`) without
  reading `digest/*.md` or `sources.yaml`. A snapshot missing both would still pass — the very parts D3 put in scope.
- **Fix**: Restored `sources.yaml` and every `digest/*.md` byte-equal to the originals, `sources.yaml` loaded through
  `src/core/config/`, plus a deliberate break "leave `digest/` out" that turns the restore test red.
- **Decision**: FIXED (Phase 1 test intent, deliberate-break bullet, Progress 1.3)

### F2 — Root publish trusts `SHA256SUMS` names and special files from the uid-1000 tree

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details › Untrusted staging; Phase 2
- **Detail**: The wrapper (root) re-runs `sha256sum -c --strict SHA256SUMS`, but the file is written by the container
  in a tree uid 1000 (possibly CoiledSpring's `deploy`) controls. A line naming `/dev/zero` or `../../…` makes root
  hash a path the untrusted side chose (hang until `TimeoutStartSec`, or a probe of existence); a FIFO in place of a
  data file blocks `cp`. The symlink rules alone do not cover this.
- **Fix**: Validate each `SHA256SUMS` line against the fixed-name regex and require the listed set to equal the copied
  set; refuse any non-regular source entry before `cp`; tests and a deliberate break for an absolute path.
- **Decision**: FIXED (Critical Implementation Details, Phase 2 test intent, deliberate breaks, Progress 2.4)

### F3 — Shim not added to the CI shellcheck lists

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 3 › Shim and installer
- **Detail**: Plan added `deploy/ops/ad-backup` only to the AGENTS.md command. The lists that actually run are the
  `case` in `scripts/ci-local.sh` (ops-check shellcheck) and `.github/workflows/image.yml` job `ops-check`; without
  them the shim is never linted in CI. (`deploy/home/*.sh` is already matched by `deploy/*.sh` in both.)
- **Fix**: Phase 3 edits both lists; criterion greps for them; Progress 3.4.
- **Decision**: FIXED

### F4 — Partial-dir sweep placed in the shared `lock` function

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2 › Wrapper, units, installer
- **Detail**: `lock` runs for daily, friday and check; extending its sweep contradicts "no change to the daily/Friday
  modes" and widens what a reviewer must re-prove.
- **Fix**: Sweep inside `mode_backup` after the lock; `lock` added to the unchanged list (reviewer row 2.7).
- **Decision**: FIXED

### F5 — `cmd_runs` change parked in the impl docs phase without a test

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 › Seam sweep
- **Detail**: A behaviour change to `ad-ops-root` `cmd_runs` (fourth timer, `backup` in the grep) hid in the seam
  sweep of an `impl` phase; `ad-ops.test.ts` › `runs` pins its output and is not named.
- **Fix**: Moved to Phase 3 (deploy/ops, tdd) with an `ad-ops.test.ts` case; Phase 5 only notes it.
- **Decision**: FIXED

### F6 — Restore test under the real clock; lower-version source construction

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 › Tests
- **Detail**: The tsx child uses the real clock (`run-check-sent.test.ts` pattern), so the seeded week can cross a
  Sunday midnight. Setting `user_version` lower by pragma would leave a schema that re-migration breaks, making the
  `openDatabase` break red for the wrong reason.
- **Fix**: Compute the label with `src/core/digest/week.ts` and recheck after the spawn; build the source with
  `migrate(db, <dir with the first N-1 files>)`.
- **Decision**: FIXED (Phase 1 test intent)

### F7 — Server disk bounded by count, not size

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: D4, Performance Considerations
- **Detail**: 7 + staging ≈ 8× the DB on a disk shared with CoiledSpring; no free-space guard. Tiny today (~4 MB).
- **Fix**: Recorded under plan `## Known risks`; tied to follow-up (c).
- **Decision**: ACCEPTED

### F8 — Read-only open can leave `-wal`/`-shm`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details › Never write the live database
- **Detail**: Harmless (uid 1000, engine handles them), but the test must assert the main file only.
- **Fix**: Recorded under plan `## Known risks`.
- **Decision**: ACCEPTED

### F9 — `[human]` row named the deviations but not the target and retention choice

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 5 Manual, Progress 5.8
- **Detail**: The owner left the off-server target open; D1 (Pi pull) and D4 (03:30, 7/30) are product decisions the
  PRD does not fix. Neither is clearly wrong (no credential on the shared server, history out of the server's reach,
  RPO ≈ 1 day before any portal write), so not overturned, but a human row must name them.
- **Fix**: Row 5.8 now names D1 and D4.
- **Decision**: FIXED

## Triage summary

Fixed: F1, F2, F3, F4, F5, F6, F9 (7) · Accepted (Known risks): F7, F8 (2) · Verdict after fixes: SOUND.
Phase shape kept: 5 coarse phases, each green on its own; Phase 2 remains the largest (mode + publish + check + units)
but is one wrapper file plus two units, within one fresh agent.

VERDICT: PROCEED — the approach (read-only `VACUUM INTO` under the run lock, root publish, no-sudo pull account, gated check) is sound and production-safe; the five warnings were targeted gaps now fixed in plan.md.

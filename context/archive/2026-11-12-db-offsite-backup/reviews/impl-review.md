<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Off-server database backup with a proven restore (M-2 F-02)

- **Plan**: context/changes/db-offsite-backup/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-12
- **Verdict**: APPROVED (after triage: three warnings fixed in `e3ba5ee`, one deferred to follow-up 6; was NEEDS ATTENTION)
- **Findings**: 0 critical, 4 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (one runbook path drift, fixed) |
| Scope Discipline | PASS (`package.json` `backup` script: an addition the plan's own `pnpm run backup` needs) |
| Safety & Quality | WARNING (F2 deferred; nothing leaks, uid 1000 is root-equivalent today) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence observed in this review

- Gate: lint OK, format:check OK, `next typegen` + `tsc` OK, `pnpm build` OK, `scripts/portal-local.sh smoke 3100` ok.
- Vitest before fixes: 58 files / 1327 tests. Baseline on main `544f14e`: 54 / 1222. Files +4 (`backup.test.ts` 5,
  `run-backup.test.ts` 5, `ad-backup.test.ts` 48, `ai-digest-pull.test.ts` 13 = 71 tests); changed files counted on
  main's version vs the branch: `ai-digest-run.test.ts` 63→94 (+31), `units.test.ts` 15→18 (+3), `ad-ops.test.ts` 72→72.
  71 + 34 = 105 = 1327 − 1222. After fixes: 58 / 1328 (+1, the newline refusal; the pull ack test changed in place).
- No migration in the slice (`git diff --name-only main...HEAD -- src/core/db/migrations` empty; still 0001–0008).
- Deliberate breaks re-executed: (1) `snapshotDatabase` opening the source with `openDatabase` → 3 red in
  `backup.test.ts` incl. "keeps the source's lower user_version … (read-only open)" — proves read-only, not just
  "no error"; (2) the backup gate in `mode_check` forced open → 5 red incl. four pre-existing check tests — proves an
  un-enabled timer keeps today's check output and exit. Both restored, 100/100 green.
- New red→green: the newline-name refusal in `ai-digest-run.test.ts` was red (exit 0, published) before the fix; the
  pull ack test was red (older snapshot acked) before the fix.
- Live run (temp `AI_DIGEST_ROOT` under the scratchpad, fresh database from the engine's migrations, never `data/`):
  `build-digest` → `backup: name=ai-digest-20261112T221720Z user_version=8 integrity=ok db_bytes=86016 files=5`; week
  marked sent, second `backup` (staging cleared, one entry); restored copy: `shasum -c` 4×OK, `check-sent` →
  `check: week=2026-W46 sent at …` exit 0, `build-digest` → `already sent; nothing added` exit 0, digest byte-equal;
  `backup extra` → `usage: backup` exit 2.
- Gate container (`node:22-bookworm`, GNU bash 5.2, GNU `sha256sum`/tar): `ai-digest-pull.test.ts` +
  `ai-digest-run.test.ts` 108/108 (row 4.2's container claim now observed).
- `install-ops.test.sh` in `ubuntu:24.04`: ALL PASSED (incl. ad-backup lines, units verified, second run no changes,
  CoiledSpring fixture identical). shellcheck v0.11.0 on the AGENTS.md file list: exit 0.
- Address grep over the non-context diff: only `<host>.<tailnet>.ts.net` / `<IP Pi w tailnecie>` placeholders and the
  generic `100.64.0.0/10` range already used by the installer test.
- Production safety: `HARDEN`, `step`, `lock`, `mode_daily`, `mode_friday` byte-identical to main; `daily_ok` text
  unchanged (`stamp_line … daily_ok 48 0`); no diff to `cmd_status`, `ad-deploy-root`, `prod-verify.sh`,
  `prod-deploy.sh`, `deploy.yml`. Un-reinstalled server: old wrapper, no backup unit, the image only gains an unused
  command. Reinstalled, timer not enabled: one extra line `run: mode=check backup=not-enabled`, same exit.

## Findings

### F1 — Newline in a staged file name passes the fixed-name rule

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `publish_backup`
- **Detail**: Names were read line by line from `find`; a file `meta<LF>meta` read as two `meta` lines, and a `SHA256SUMS` listing `meta` twice matched the copied set, so root published an unverified extra file into the store (reproduced: exit 0, `published=`).
- **Fix**: after the copy, refuse any name outside `[A-Za-z0-9._-]` and any directory other than `data`/`digest` (checked on the root-owned partial); refusal case added to the test table.
- **Decision**: FIXED — e3ba5ee

### F2 — Root resolves the uid-1000 staging tree by path (TOCTOU)

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `publish_backup` (`cp -PR "$src/."`, `rm -rf "$src"`)
- **Detail**: uid 1000 can swap `backup-staging` or the snapshot dir for a symlink between the checks and the copy (root copies another tree into a root-only partial that the exact-set check discards; lock and disk held) or before the final `rm -rf` (deleting the snapshot just published while the stamp is written). Leaf swaps are caught (`cp -P`, post-copy type check). Nothing leaks; uid 1000 is in group `docker` today (root-equivalent), so no privilege is gained.
- **Fix**: read and remove staging with uid-1000 rights (`setpriv … tar | tar --no-same-owner`).
  - Strength: removes the whole class of path races, not one instance.
  - Tradeoff: `setpriv` is absent on the Mac dry-run path; the test harness needs a shim; a phase-sized change.
  - Confidence: MED — standard pattern, not yet tried against the container test.
  - Blind spot: GNU tar ownership flags under `--read-only` hosts.
- **Decision**: DEFERRED — follow-ups/review-fixes.md § 6 (`Trigger:` separate engine uid / uid 1000 leaving `docker`)

### F3 — Pull acks an older copy while the newest keeps failing

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/home/ai-digest-pull.sh (ack block, `latest`/`target`)
- **Detail**: The script acked the newest snapshot held on the Pi even when the server's newest was rejected; the stamp carries no name, so `pull_ok` stayed fresh while off-server copies had stopped and the Pi's exit 1 reaches no one. Contradicts D9 ("the off-server copy is current").
- **Fix**: ack only the server's newest listed snapshot, and only when it is held (verified); test changed to expect `acked=none`. Also an unchecked `mv` in `fetch_one` now rejects instead of printing `verified`.
- **Decision**: FIXED — e3ba5ee

### F4 — Runbook restore step names the wrong data directory

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 17 „Odtworzenie na serwerze” step 2–3
- **Detail**: `mv /opt/ai-digest/data …`; the engine data lives in `/opt/ai-digest/root/` (§ 7, wrapper mount `$APP_DIR/root`). A restore following it would leave the live files in place.
- **Fix**: steps 2–3 name `/opt/ai-digest/root/` (data, `sources.yaml`, `digest/`).
- **Decision**: FIXED — e3ba5ee

### F5 — ad-backup drop-in without `PermitUserRC no`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/ops/install-ops.sh (`sshd.backup.conf` heredoc)
- **Detail**: Mitigated by the runbook key option `restrict` and a forced command that cannot write files; added as defence in depth.
- **Fix**: `PermitUserRC no` in the drop-in, asserted through `sshd -T` in `install-ops.test.sh` (container ALL PASSED).
- **Decision**: FIXED — e3ba5ee

### F6 — No byte bound on a staged snapshot

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: deploy/systemd/ai-digest-run.sh `publish_backup`
- **Detail**: Disk retention is bounded by count (7 + staging), not size (plan Known risks F7); a huge file holds the lock to the unit timeout.
- **Fix**: follow-ups/review-fixes.md § 7.
- **Decision**: DEFERRED — follow-up § 7

### F7 — `run: mode=check backup=not-enabled` line

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: deploy/systemd/ai-digest-run.sh `mode_check`
- **Detail**: Judged acceptable: it changes neither `live` nor the exit code, `cmd_runs` greps `run: mode=check ` lines as before, `prod-verify.sh`/`cmd_status` read nothing from the check. It is the only output difference on a reinstalled server without the timer; follow-up § 1 turns it into an alarm after § 17.
- **Fix**: none.
- **Decision**: ACCEPTED

### F8 — Two exit codes outside their contracts

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/ops/ad-backup (`ack` with `/var/lib/ad-backup` missing → `mktemp` exit 1); deploy/home/ai-digest-pull.sh (refused ack → exit 3, documented as "unreachable")
- **Detail**: Both cases are installer or server-side faults; the server's `pull_ok` goes stale either way, so the alarm path is intact.
- **Fix**: none now.
- **Decision**: ACCEPTED

### F9 — Small seams

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/image-smoke.sh header; deploy/home/ai-digest-pull.service (`After=tailscaled.service` inert in a user unit, documented in § 17 step 4)
- **Fix**: header line added; the unit note stays as documented.
- **Decision**: FIXED (header) — e3ba5ee

## [reviewer] rows

- Ticked: 1.7, 2.7, 3.6, 4.6 (observed above).
- Left for the ship step (CI at ship), each with its job and line: 1.8 `scripts/ci-local.sh --log <head sha> image` →
  `PASS: backup in the image: snapshot verified` and `ALL PASSED`; 2.8 `… ops-check` → `PASS: systemd units installed
  and verified` and `ALL PASSED`; 3.7 `… ops-check` → `PASS: second run: no changes` and `ALL PASSED`; 5.7 `… gate` →
  `Test Files  58 passed (58)` (1328 tests).

MERGE: CLEAR — no open CRITICAL, every automated criterion re-run green (58 files / 1328 tests, gate container, installer container, live backup and restore), the one open WARNING (F2) adds no privilege and is a follow-up with a trigger.

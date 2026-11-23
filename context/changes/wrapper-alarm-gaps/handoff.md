# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-tdd` step, Phase 4 (commit 829337c), run `2026-11-23-audit-fixes-2`. Phases 1-4 are done; the next agent must remember that `systemctl-unknown` and `backup-stamp` are advisory daily tokens (stamp still written), that check reports `systemctl-unknown` once per run, and that the runbook (Phase 5) must name them plus `backup_ok=` on the daily line.

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | identity, research, plan, plan review, `83dbebe` Phase 1, `9b081eb` Phase 2, `eec15cc` Phase 3, `829337c` Phase 4 (+ handoff commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 12 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `ACTIVE_ORPHAN_SECONDS=1800`, `SYSTEMCTL_UNKNOWN`, `manual_path_line` (oldest orphan age, empty `is-enabled` returns 0 and flags unknown), `mode_check` / `mode_daily` empty backup-timer answer, daily `backup_ok` probe (30 h), `only_advisory_reasons` + `systemctl-unknown`, `backup-stamp` |
| `deploy/manual-fixtures.ts` | optional `systemctlUnknown` on the empty-answer fixture |
| `src/core/run-notify-failure.ts` | `ADVISORY_REASONS` + sentences `systemctl-unknown`, `backup-stamp` (DESIGN-GAP) |
| tests | `ai-digest-run.test.ts` (`ai-digest-run Phase 4: …`, stub `STUB_BACKUP_ENABLED` now `-` so empty = nothing printed), manual-path fixture row |
| `plan.md` | rows 4.1-4.5 ticked with sha; 4.6, 4.7 `[human]` left |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed) | `expected [] to include 'manual-path'` (1900 s active orphan), `expected [] to have a length of 1 but got +0` (systemctl-unknown), `expected 'run: mode=daily alert=no' to be 'run: mode=daily alert=yes reasons=sys…'`, `expected 'run: mode=daily app_tag=…' to contain 'run: mode=daily backup_ok=31h stale\n'`, `expected [ Array(3) ] to include 'systemctl-unknown'` |
| Vitest full | 183 files / 3451 tests (baseline 183 / 3391, +60 cumulative: P1-3 +50, P4 +10), 0 files added |
| lint, format:check, typegen+tsc | clean |
| build, smoke 3100 | green, port free |
| shellcheck (Docker) | exit 0 |
| install-ops.test.sh (Docker) | ALL PASSED |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Import guard | no new `src/core` import of `deploy/`; no Dockerfile/.dockerignore diff |
| Break (a) active-orphan return replaced by `true` | 1900 s row red; restored |
| Break (b) empty backup answer treated as disabled | `empty is-enabled answer for the backup timer in check` red; restored. Meta-check: stub `systemctl` prints nothing, like a failed bus |
| Break (c) `backup-stamp` out of `ADVISORY_REASONS` | both advisory-sync rows red; restored |
| Note | existing daily `on` rows got a fresh `last-backup-ok` in a `beforeEach` (they are about the pull stamp); `real entry point under tsx` rows need the sandbox off |

## 4. Next command

`/10x-implement wrapper-alarm-gaps phase 5`

## 5. Open

- `[human]` 4.6, 4.7 (new sentences), 3.6, 2.8; `[reviewer]` 1.6, 2.9, 3.7; other `[human]`: 5.5, 5.6; `[reviewer]` 5.4.
- Daily reason order is settings first (`settings-store,summarise-exit2`), like the existing `settings-store,summarise-stopped` row.
- Phase 5 runbook should also describe `backup_ok=` on the daily line, `systemctl-unknown`, the 1800 s active-orphan bound; it must name removing `settings-configured` after a deliberate settings reset, and sweep `alert=no reasons=recipients-store` claims.
- Deferred OB-230 (11-18) and the retry-count follow-up as in plan.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Driver stays `tdd` | redirect to impl | allow-list, stamps, fault line and retry field were absent; RED observed | none |
| 2 | Commit planned set only, stop after Phase 4 | continuing | step prompt | none |
| 3 | `retries` optional on `RunSummariseDeps.settings`, required on `EffectiveSummariseConfig` | required in both | existing test deps stay valid | none |
| 4 | Since-stamp written only when absent | rewriting each night | the age must measure the first bad night | none |
| 5 | A symlink at a stamp path is replaced by mv; the configured marker counts only as a regular non-symlink file | following it | same as Phase 2 | none |
| 6 | Fixture `systemctlUnknown` optional field instead of changing `alarm` | flipping `alarm` (shared with ad-ops status) | ad-ops status parity unchanged | none |
| 7 | `manual_path_line` returns 0 on an empty answer and sets a flag | a distinct exit code | caller stays `|| check_fail manual-path` | none |

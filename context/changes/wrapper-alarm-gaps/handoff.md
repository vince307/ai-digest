# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-tdd` step, Phase 3 (commit eec15cc), run `2026-11-23-audit-fixes-2`. Phases 1-3 are done; the next agent must remember that the wrapper's recipients-store and settings= matches are allow-lists of any `[a-z_]{1,20}` word, that a Friday reason raises the exit to 1, and that `settings-lost` is advisory (stamp still written).

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | identity, research, plan, plan review, `83dbebe` Phase 1, `9b081eb` Phase 2, `eec15cc` Phase 3 (+ handoff commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 17 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `settings_alerts` (called before the `rc >= 2` return in `daily_alerts`), `write_stamp`, stamps `settings-configured` / `settings-store-since`, `run: mode=daily settings_fault=`, `mode_check` `settings_store_since` 72 h -> `settings-store-repeat`, `settings-lost` in `only_advisory_reasons` |
| `deploy/engine-line-fixtures.ts` | `SUMMARISE_SETTINGS_WORD_ERE`, `SUMMARISE_SETTINGS_ERE_PREVIOUS` (renamed), `SETTINGS_HEADERS` |
| `src/core/settings/effective.ts`, `run-summarise.ts` | `retries` count; header ` settings_retry=<n>` (only > 0) right before ` settings=` |
| `src/core/run-notify-failure.ts` | `ADVISORY_REASONS` + `ADVISORY_SENTENCE["settings-lost"]` (DESIGN-GAP) |
| tests | `ai-digest-run.test.ts` (`Phase 3 settings-store alarms`), `run-summarise.test.ts`, `effective.test.ts`, `run-notify-failure.test.ts` |
| `plan.md` | rows 3.1-3.5 ticked with sha; 3.6 `[human]`, 3.7 `[reviewer]` left |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed) | wrapper: `expected '' to be 'settings-lost'`, `expected '' to be 'settings-store'` (settings=weird), `expected [] to deeply equal [ Array(1) ]` (settings_fault), check output lacking `settings_store_since`; engine: `expected 'summarise: 1 videos waiting no_transc…' to match / post_prompt=\S+ settings_retry=2 settings=…/`, `expected undefined to be 1` (retries) |
| Vitest full | 183 files / 3441 tests (baseline 183 / 3391, +50 cumulative: P1 +9, P2 +20, P3 +21), 0 files added |
| lint, format:check, typegen+tsc | clean |
| build, smoke 3100 | green, port free |
| shellcheck (Docker) | exit 0 on the AGENTS.md file set (includes `deploy/systemd/ai-digest-run.sh`) |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Import guard | no new `src/core` import of `deploy/`; no Dockerfile/.dockerignore diff |
| Break (a) settings call after the `rc>=2` return | exit-2 row red; restored |
| Break (b) `settings_retry=` after `settings=` | 14 red (header and ERE rows); restored |
| Break (c) `settings-lost` only in `ADVISORY_REASONS`, not in the bash `case` | sync row and settings-lost row red; restored. Meta-check: the sync row parses the real script text |
| Privacy | free-text header tail gives `settings_fault=none`; no `/srv/x` on a `run:` line or the record |
| Note | `real entry point under tsx` rows fail only inside the sandbox; suite run with it disabled |

## 4. Next command

`/10x-tdd wrapper-alarm-gaps phase 4`

## 5. Open

- `[human]` 3.6 (sentence `settings-lost`), 2.8; `[reviewer]` 1.6, 2.9, 3.7; other `[human]`: 4.6, 4.7, 5.5, 5.6; `[reviewer]` 5.4.
- Daily reason order is settings first (`settings-store,summarise-exit2`), like the existing `settings-store,summarise-stopped` row.
- Phase 4 can reuse `write_stamp` and the `stamp_line` pattern; Phase 5 runbook must name removing `settings-configured` after a deliberate settings reset, and sweep `alert=no reasons=recipients-store` claims.
- Deferred OB-230 (11-18) and the retry-count follow-up as in plan.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Driver stays `tdd` | redirect to impl | allow-list, stamps, fault line and retry field were absent; RED observed | none |
| 2 | Commit planned set only, stop after Phase 3 | continuing | step prompt | none |
| 3 | `retries` optional on `RunSummariseDeps.settings`, required on `EffectiveSummariseConfig` | required in both | existing test deps stay valid | none |
| 4 | Since-stamp written only when absent | rewriting each night | the age must measure the first bad night | none |
| 5 | A symlink at a stamp path is replaced by mv; the configured marker counts only as a regular non-symlink file | following it | same as Phase 2 | none |

# Handoff — `wrapper-alarm-gaps` (slice fix:wrapper-alarm-gaps, non-roadmap)

Written by the `/10x-tdd` step, Phase 2 (commit 9b081eb), run `2026-11-23-audit-fixes-2`. Phases 1 and 2 are done; the next agent must remember that the wrapper's recipients-store match is now an allow-list of any `[a-z_]{1,20}` word and that a Friday reason now raises the exit to 1 (existing `alert=no reasons=recipients-store` expectations were changed on purpose).

## 1. State

| | |
|---|---|
| Branch | `feat/wrapper-alarm-gaps`, cut from `main` at `a3d0cd7` |
| Commits | identity, research, plan, plan review, `83dbebe` Phase 1, `9b081eb` Phase 2 (+ handoff commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 24 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-send.ts` | `sent` line: ` list_missed=yes` (store fault), ` rejected_idx=<i,…>` (1-based, max 10, unknown skipped), then ` rejected=<n>` last |
| `deploy/systemd/ai-digest-run.sh` | `friday_alerts`: allow-list ERE, `store_fault=` line, `recipients-ignored`, `recipients-configured` marker (tmp+mv, mode 600); `mode_friday` raises WORST to 1 on any reason |
| `deploy/engine-line-fixtures.ts` | `RECIPIENTS_STORE_ERE` (+`_PREVIOUS`), `NEW_SENT_LINES`, `PRE_S09_SEND_LINES`, `NO_ROOT_SEND_LINE` |
| `src/core/run-notify-failure.ts` | `FRIDAY_SENTENCE["recipients-ignored"]` (DESIGN-GAP) |
| tests | `run-send.test.ts` (list_missed, rejected_idx rows; fake `rejectAddress`), `ai-digest-run.test.ts` (`friday: Phase 2 alarms`; old rows updated to exit 1 / alert=yes), `run-notify-failure.test.ts` |
| `plan.md` | rows 2.1–2.7 ticked with sha; 2.8 `[human]`, 2.9 `[reviewer]` left |

## 3. Verification

| Command | Result |
|---|---|
| RED (observed) | wrapper: `AssertionError: expected '' to be 'recipients-store'` (store=no_root), `expected +0 to be 1` (exit raise), `expected '' to be 'recipients-ignored'`, ENOENT marker; engine: `expected 'send: week=2026-W46 sent message_id=<…' to match / rejected_idx=2 rejected=1$/` and `/ list_missed=yes$/` |
| Vitest full | 183 files / 3420 tests (baseline 183 / 3391, +29: P1 +9, P2 +20), 0 files added |
| lint, format:check, typegen+tsc | clean |
| build, smoke 3100 | green, port stopped |
| shellcheck (Docker) | exit 0 on the AGENTS.md file set |
| E2E | skipped (`Full e2e in phase gate: no`) |
| Import guard | only `src/core/manual/status.ts`; no Dockerfile/.dockerignore diff |
| Break (a) drop WORST raise | 12 red incl. pre-S-09 row; restored |
| Break (b) `list_missed` after `rejected=` | combined store-fault + rejected row red; restored |
| Break (c) deny-list ERE in the script | `store=no_root` row and the verbatim-ERE row red; restored |
| Break (d) sentence removed | sentence row red; restored |
| Meta-check | (a), (c) run the real script on captured `send` output, so they prove the wrapper, not the fixture string |
| Privacy | address in `send` free text: no `leak.invalid` on any `run:` line or the record (container output itself is the journal tee, unchanged) |
| Note | `real entry point under tsx` rows in `run-send.test.ts`/`run-notify-failure.test.ts` fail only inside the sandbox; green with it disabled |

## 4. Next command

`/10x-tdd wrapper-alarm-gaps phase 3`

## 5. Open

- `[human]` 2.8: owner accepts `FRIDAY_SENTENCE["recipients-ignored"]`; `[reviewer]` 1.6, 2.9; other `[human]` rows unchanged: 3.6, 4.6, 4.7, 5.5, 5.6; `[reviewer]` 5.4.
- Phase 3 should reuse the marker helper pattern (tmp + mv, never follow a symlink) for `settings-configured` and `settings-store-since`; the old rows that asserted `alert=no reasons=recipients-store` are gone, Phase 5 sweeps runbook/AGENTS text that still claims it (`## Phase 2`/AGENTS Friday line).
- Deferred OB-230 (11-18) and retry-count follow-up as in plan.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Driver stays `tdd` | redirect to impl | wrapper alarms and `sent` fields absent; RED observed | none |
| 2 | Commit planned set only, stop after Phase 2 | continuing | step prompt | none |
| 3 | An old-image run with `recipients-configured` marker present counts as ignored; the existing "old image quiet" row removes the marker first | keeping the row as is | the new rule is exactly that | owner wanting the marker only after N runs |
| 4 | Dropped my own "rejected address not in list" engine row | forcing it | the SMTP fake cannot refuse an address outside the list; behaviour is a `.filter(i > 0)` | a unit seam for the formatter |
| 5 | Marker mv replaces a symlink instead of following it | refusing to write | rename never follows; target file untouched (test) | none |

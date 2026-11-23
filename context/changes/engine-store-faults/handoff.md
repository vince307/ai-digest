# Handoff — `engine-store-faults` (slice fix:engine-store-faults)

Written by the `/10x-tdd` Phase 3 step of run `2026-11-23-audit-fixes`. All three phases are committed (`799be5e`, `9687e76`, `137a931`); `change.md` is `implemented`. The Friday journal now prints `run: mode=friday alert=<yes|no>[ reasons=<list>]` before the record line, `SENT_REJECTED_ERE` catches `sent rejected=1`, and `cmd_runs` shows daily 30 / friday 12 and a split portal tail. Do not get wrong: the wrapper and `ad-ops-root` reach the server only by the reinstall of `deploy/` after the verified deploy (runbook § 15).

## 1. State

| | |
|---|---|
| Branch | `feat/engine-store-faults`, cut from `main` at `c37fc20` |
| Commits | `799be5e`, `9687e76`, `137a931`, plus handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | manual only: `1.7`, `2.6`, `2.7`, `3.8`, `3.9`, `3.10` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `mode_friday` alert/reasons line; `friday_alerts` uses `SENT_REJECTED_ERE`; header comments |
| `deploy/ops/ad-ops-root` | `cmd_runs` `daily:30 … friday:12`, portal tail split (20 non-`client_error`, then 10) |
| `deploy/engine-line-fixtures.ts` | `SENT_REJECTED_ERE`, `SENT_REJECTED_ERE_PREVIOUS` |
| tests | `deploy/systemd/ai-digest-run.test.ts` describe „friday: reasons line (OB-215) and the widened rejected pattern (OB-223)”; `deploy/ops/ad-ops.test.ts` rows „daily 30 and friday 12”, „a burst of client_error lines…”, three old count rows updated |
| docs | `AGENTS.md` (test-mail not counted, `missing=`/tail grammar, Friday line, `runs` counts), `deploy/README.md` (`runs` counts, test_mail grammar, Friday line, advisory mail, § 17 pull-stamp) |
| `context/changes/engine-store-faults/follow-ups/review-fixes.md` | new, each entry with `Trigger:` |

## 3. Verification

RED first run: 14 red, e.g. `expected [] to deeply equal [ 'run: mode=friday alert=yes' ]`, `expected [ 20, 6 ] to deeply equal [ 30, 12 ]`, `expected [] to have a length of 5 but got +0` (client_error burst). GREEN: deploy/ 699 tests. Full Vitest 183 files / 3390 tests (= 3375 + 15; baseline main 183 / 3331). Breaks, each red then restored: regex reverted (2 red), Friday line renamed (8 red), single `tail -n 20` (1 red, burst row). Meta-check: the wrapper rows run the real script and assert the ERE verbatim in it, so they prove the script, not a copy. lint, format:check, typecheck, build, smoke 3100 green; shellcheck (v0.11.0, AGENTS.md file set plus ai-digest-run.sh) exit 0; install-ops container test ALL PASSED; `validate-rule-files.sh` PASS. E2E skipped (`Full e2e in phase gate: no`). Seam sweep: no „counted against the daily cap” left as a claim; `friday 12`/`client_error` present in AGENTS.md and ad-ops-root; README § 7 needed no change (secrets only).

## 4. Next command

`/10x-impl-review engine-store-faults`

## 5. Open

- Manual rows: 1.7, 2.7, 3.8, 3.9 `[reviewer]`; 2.6, 3.10 `[human]` (post-ship reinstall of `deploy/` per runbook § 15; after Friday 2026-11-27 `ssh ad-ops runs` shows `run: mode=friday alert=`).
- Follow-ups in `follow-ups/review-fixes.md`.
- No `DESIGN-GAP`, no lessons file.

## 6. Autonomous decisions

| # | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|
| 1 | Manual gate, commit message and dirty-path prompts decided in place; planned set only; stopped after phase 3 | ask | contract rule 1 | none |
| 2 | Three existing `cmd_runs` count rows updated to the new 30/12 counts | keep old counts | behaviour changed by design (OB-229) | none |
| 3 | README § 7 unchanged | edit | it covers secrets, nothing here changed | none |

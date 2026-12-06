# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-tdd phase 1` step of run `2026-12-06-audit-165-fixes`: phase 1 committed as `b2c0d80b`. `runConfirm` now writes the confirm time and refuses while a run is active.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes` |
| Commits | phase 1 `b2c0d80b` plus this docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | phase 1: 1.7–1.9 (human/reviewer); phases 2–4 untouched |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-send.ts` | `runConfirm`: `at = deps.now()` once, `RunSendDeps.runActive` seam (default `runActiveMarker`), refusal line, list hint line |
| `src/core/run-send.test.ts` | rows in `send --confirm` describe (40 h late confirm, legacy week, seam refusal, stale marker, default reader on a real marker file) |
| `src/core/newsletter/check.test.ts`, `deliver.test.ts`, `src/core/run-check-sent.test.ts`, `run-notify-failure.test.ts` | OB-433 rows; sentence key |
| `src/core/run-notify-failure.ts`, `deploy/README.md` § 7 | `edition-uncertain` sentence + list hint; runbook text |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run) | 8 failed in `run-send.test.ts`, e.g. `AssertionError: expected '2026-11-13T07:00:00.000Z' to be '2026-11-13T09:00:00.000Z'` and `expected +0 to be 1` (run-active refusal) |
| GREEN | `run-send.test.ts` 87/87 |
| Break 1: write `send_started_at` again | 4 `run-send.test.ts` rows red; the `check.test.ts` missing row stays GREEN (it seeds `sent_at` directly, so it guards the reader, not `runConfirm`; row 1.5 ticked with that note) |
| Break 2: guard disabled | 2 rows red (seam refusal, default marker reader); meta-check: both rows assert refusal text and rows unchanged, with a normally opening database |
| lint / format / typecheck | OK |
| Vitest | baseline 267 files / 5372 tests; now 267 / 5379 (+7). First full run had 3 load flakes in untouched files (`ci-local.test.ts`, `prod-reinstall-local.test.ts`, `ai-digest-run.test.ts`), green in isolation and in the full re-run |
| build / smoke 3100 | OK / OK |
| E2E | skipped (`Full e2e in phase gate: no`) |

## 4. Next command

`/10x-tdd audit-165-newsletter-demo-fixes phase 2`

## 5. Open

- `[human]` rows 1.7, 1.8 and later phases as in the plan; `[reviewer]` 1.9.
- Flaky under full-suite load: the three files above (no issue opened).
- `ARTIFACT GAP`: none.

## 6. Autonomous decisions

1. Gate prompts decided in place; committed the planned set only, stopped after phase 1. Driver stays `tdd`.
2. Run-active refusal prints on stdout (`deps.out`), exit 1, before the database opens. Would change: owner wanting stderr.
3. Stale-marker log from `runActiveMarker` goes to `deps.err`.

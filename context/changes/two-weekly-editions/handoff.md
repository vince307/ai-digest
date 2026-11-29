# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-plan-review` step of run 2026-11-28-m3 wrote this. The review passed (PROCEED), its fixes are in `plan.md`, and nothing is built yet.

The next agent must not get the slot rule wrong. It is the **caller's flag, never the weekday** (plan decision 16,
review F1). `build-digest`/`send` with no argument use the current ISO week's Friday edition `W-5` on every day.
`--tuesday` (only from the wrapper's `tuesday` mode) uses `W-2`. A week with no Tuesday edition must mail exactly
today's subject, header and file. Tuesday runs are recorded as `friday`-mode rows of `runs.db` (decision 17, F2).

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` (merge of #138) |
| Commits | 4 on the branch: change identity, research, plan, and this step's `docs(two-weekly-editions): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 40 (`grep -c '^- \[ \]' plan.md`), all pending |
| Working tree | clean after the commit; only the four files below were staged |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/two-weekly-editions/reviews/plan-review.md` | Review report: F1–F8 with decisions, ending `VERDICT: PROCEED — …` |
| `context/changes/two-weekly-editions/plan.md` | Fixes for F1–F7 applied:<br>• Desired End State, Phase 1 § 3 `editionFor(now, slot)` / `hasTuesday`<br>• Phase 2 §§ 1, 3 `--tuesday`, Friday-only legacy look, mirror resend clause<br>• Phase 2 has 7 rollback rows<br>• Phase 3 §§ 2–3 `record_run` → `--mode friday` and the slot read in `runs.ts`<br>• Phase 4 run-summary / `BUILD_HELPER`, runbook enable-day note<br>• Out-list entry for `db-offsite-backup` #1<br>• Known risks F1/F4/F5/F7<br>• Decisions 16–18<br>• Progress rows 1.2, 1.4, 2.1, 2.3, 2.5, 3.6, 3.8 reworded (count unchanged) |
| `context/changes/two-weekly-editions/plan-brief.md` | Desired End State line updated for F1/F2 |
| `context/changes/two-weekly-editions/change.md` | `status: planned → plan_reviewed` |
| `context/changes/two-weekly-editions/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 image\|ops-check\|e2e` (sandbox disabled) | The cited lines were seen for rows 1.6, 3.10 and 4.10:<br>• `PASS: usage track in the image`<br>• `ALL PASSED`<br>• `PASS: systemd units installed and verified`<br>• `PASS: timers not enabled by the installer`<br>• `127 passed (3.3m)`<br>• `1 flaky` |
| Code reads (this step) | Read directly:<br>• `runs-migrations/0001_runs.sql` mode CHECK (this is F2)<br>• `run-build-digest.ts` `USAGE` and the transaction<br>• `run-send.ts` `WEEK` and the automatic older loop<br>• `run-check-sent.ts` arg check<br>• wrapper `weekday_gate`, `friday_alerts`, `record_run` case, `mode_check` day split<br>• `MANUAL_REQ_RE`<br>• `QUIET_WINDOWS`<br>• `install-ops.sh` `UNITS` (12)<br>• reinstall `SERVICES`/`TIMERS` (5)<br>• deploy window `50[5-9]`<br>• `deploy/manual-fixtures.ts` `KINDS`<br>• grep of `build-digest: week\|send: week\|check: week` parsers: only `engine-line-fixtures.ts` and the wrapper |
| Follow-up trigger grep (`Trigger:` over `context/archive`) | Every item that fires is in the plan, or deferred with its reason. `db-offsite-backup` #1 was the only one the plan did not name, and it is now in the out list |
| Gate (lint/typecheck/unit/build/smoke/e2e) | Not run: this is a docs-only step and no product code changed. The baseline is inherited, unverified: main at 3d0a8d8, unit 229 files / 4256 tests, e2e 128 |
| Deliberate breaks | None: this is a review step |
| Live DB experiments | None |

## 4. Next command

`/10x-tdd two-weekly-editions phase 1`

## 5. Open

- Manual-only Progress rows (human checklist), unchanged from the plan step:
  - `[reviewer]` 1.6, 3.10 and 4.10: CI lines at ship.
  - `[visual]` 4.8: the dashboard tiles.
  - `[reviewer]` 4.9: the seam sweep.
  - `[human]` 4.11: enable the Tuesday timer, on Friday–Monday per the runbook.
  - `[human]` 4.12: the rollback cost.
  - `[human]` 4.13: the copy, now including `BUILD_HELPER` „…piątkowe wydanie…”.
  - `[human]` 4.14: the Tuesday 06:00 slot.
  - `[human]` 4.15: the first real Tuesday edition.
- Risk (F1 residue): with the Tuesday timer on, a manual dashboard `build-digest` on Monday or early Tuesday puts items
  into Friday's edition. See `src/core/digest/edition.ts` `editionFor` and plan `## Known risks`.
- Risk (F4): `src/core/chat/guards.ts` `QUIET_WINDOWS` `days: [2, 5]` pauses chat on Tuesday mornings even with the
  timer off. Accepted.
- Risk (F2 design): the Tuesday/Friday split of `friday` rows relies on the two `weekday_gate`s. It lives in
  `src/core/db/runs.ts`, in the new slot read beside `latestByMode`.
- Risk carried: the cross-file write order in `src/core/run-build-digest.ts` `runBuildDigest` and
  `src/core/run-send.ts` `sendOneWeek`. It is proven by the fault row of `editions-rollback.test.ts`.
- DESIGN-GAP list unchanged (`change.md` note). `BUILD_HELPER` wording changed to „piątkowe”.
- QUESTION: Accept that after a rollback following a sent Tuesday edition the previous image skips that Friday's mail and the items wait a week, with no alarm? — `src/core/run-send.ts` `sendOneWeek` (week-row mirror) — blocks: none
- QUESTION: Accept the edition label `YYYY-Www-d`, the subject `AI Digest W49 · wtorek — <n> warto obejrzeć` and the Tuesday slot 06:00 + 07:30 instead of FR-020's literal „05:00”? — `src/core/digest/edition.ts` `editionFor`, `src/core/mail/compose.ts` `composeDigestMail`, `deploy/systemd/ai-digest-tuesday.timer` — blocks: none

## 6. Autonomous decisions

1. **Triage without `AskUserQuestion`** (contract rule 1). CRITICAL findings were fixed in the plan, obvious WARNINGs
   were fixed, the rest went to Known risks, and OBSERVATIONs were recorded.
2. **F1: a flag instead of a stamp of the timer state.**
   - Rejected: a wrapper stamp the engine reads, because it adds more ops state.
   - Would change: the owner wanting a manual build to target Tuesday.
3. **F2: `friday`-mode rows split by weekday instead of a `runs.db` 0002.**
   - Rejected: 0002, because it breaks the previous image's `record-run` and the portal runs card on a rollback.
   - Would change: a later `runs.db` migration made for another reason.
4. **F3 fixed in the mirror rule** rather than with decision 7's fallback (a per-week mirror record in `editions.db`).
   The rule fix is smaller and keeps the single invariant.
5. **Phase 3 not split** (F7). Each of its changes is a list or a known shape, and each names its test.
6. **VERDICT PROCEED, not RETHINK.** Both CRITICAL findings are local contract fixes; the store-C approach and the
   rollback walk hold against the code.

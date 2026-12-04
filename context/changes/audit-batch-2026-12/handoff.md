# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

The `/10x-plan` step wrote this handoff. `plan.md` (six phases, 55 Progress rows) and `plan-brief.md` are written and `change.md` is `planned`.

The next agent must not get wrong the deadline. Phase 1 carries OB-426 and the single `TimeoutStartSec` bump (11 → 13 min) for phases 1 and 4. The whole slice must be deployed and reinstalled before Monday 2026-12-07 evening (H-179).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 3 on this branch: change identity, research, and this step's `docs(audit-batch-2026-12): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 55 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-batch-2026-12/plan.md` | the implementation plan: 6 phases, each with a `Driver:` / `Driver why:` / `Full e2e in phase gate:` header, Success Criteria, a canonical `## Progress` and `## Autonomous decisions` |
| `context/changes/audit-batch-2026-12/plan-brief.md` | two-page brief: decisions table, phases at a glance |
| `context/changes/audit-batch-2026-12/change.md` | frontmatter only: `status: preparing → planned` |
| `context/changes/audit-batch-2026-12/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-batch-2026-12` |
| Success Criteria ↔ Progress mapping (python check over `plan.md`) | one-to-one in every phase. Counts: 1: 13/13, 2: 7/7, 3: 7/7, 4: 7/7, 5: 10/10, 6: 11/11 |
| `metadata-guard.mjs inspect` + `mark-planned` | `changed: true`, status `planned` |
| `roadmap.md` lookup | no item with Change ID `audit-batch-2026-12`, so the roadmap is untouched (non-roadmap fix) |
| CI log lines cited by the `(CI at ship)` rows | read from `.ci-local/60319ca4eda53d5d1eab4de4771cabc2b581244e/`: gate `Test Files  250 passed (250)`, ops-check `ALL PASSED`, e2e `142 passed (2.9m)` |
| Anchor checks | done by direct reads: `mode_check` budget comment (595/660 s), `units.test.ts` `["11min"]`, `ad-ops-root` `newsletter:12`, `step` capture `2>&1`, `NEWSLETTER_USAGE_PREDATES`, `run-notify-failure.ts` sentences and the check branch |
| Lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed. The baseline on main at `0c33ee0` comes from the contract and was not re-measured |

## 4. Next command

`/10x-plan-review audit-batch-2026-12`

## 5. Open

**Phases**

| # | Phase | Driver | Full e2e in phase gate |
|---|---|---|---|
| 1 | List after a manual send | tdd | no |
| 2 | Uncertain editions | tdd | no |
| 3 | List-run words | tdd | no |
| 4 | Served-URL check | tdd | no |
| 5 | Doors and counters | tdd | yes |
| 6 | Test, docs and seam sweep | impl | no |

Phases 1, 2 and 4 all edit `mode_check`, `src/core/run-notify-failure.ts` and `deploy/systemd/ai-digest-run.test.ts`. Run them strictly in order.

**`[human]` rows for the Step 6 session (all `blocks: none`)**

- `[human-review]` decisions: rows 1.10, 2.6, 3.7, 4.6, 5.8, 5.9.
- DESIGN-GAP sentences in `src/core/run-notify-failure.ts`: rows 1.11, 1.12, 2.7, 4.7, 5.10.
  - `FRIDAY_SENTENCE["send-error"|"send-not-built"|"edition-uncertain"]`;
  - `CHECK_SENTENCE["newsletter-missing"|"edition-orphaned"|"portal-url"]`;
  - `DOOR_FAILED_CLAUSE`, `ORIGIN_MISMATCH_CLAUSE`.
- Post-ship checks:
  - row 6.9: reinstall, then the owner enables `ai-digest-tuesday.timer`;
  - row 6.10: the first 09:15 check line;
  - row 6.11: the first Tuesday 2026-12-08 and Friday 2026-12-11 lines.

**Unverified details the implementing phases settle**

- Phase 5: whether `reason=no_one_click_field` needs a `src/core/portal/journal-emitters-scan.test.ts` row.
- Phase 2: the write order of `editions.markSent` and `createWeekMirror` must copy the `sendOne` sent branch (`src/core/run-send.ts`).
- Phase 4: the server Caddy file paths come from the runbook and were not observed. Any deviation reads `unknown`, never an alarm.

**Follow-ups**

- Phase 6 creates `follow-ups/review-fixes.md` with deferred OB-414, OB-401, OB-409, OB-410, each with a `Trigger:`.
- Phase 6 marks these closed:
  - `2026-12-03-newsletter-delivery-audit-fixes` #1;
  - `2026-11-27-digest-always-one-pick` #2;
  - `2026-11-29-two-weekly-editions` #9.

No `QUESTION:` lines.

## 6. Autonomous decisions

The plan's `## Autonomous decisions` has the full list (1–11). Summary:

1. **The skill's interview was decided in place** (contract rule 1). Complexity MEDIUM, zero questions. change.md, research and the ledger settle every choice, and the phase structure is research's proposal.
2. **Six phases in research's order, no `e2e` phase.** No new browser-level risk. Phase 5 is the only full-E2E phase.
   - Would change: phase 1 proving too large for one agent. Then split it into engine and wrapper halves, both before phase 2.
3. **`TimeoutStartSec=13min` once, in phase 1**, sized for phases 1 and 4 (670 of 780 s).
4. **One `run: mode=newsletter detail …` copy line.**
   - `ad-ops-root` tails go to `newsletter:18` and `check:60` in phase 3, because phases 1 and 4 add check lines.
5. **`[human-review]` decisions**:
   - OB-426 reason `newsletter-missing`;
   - OB-416 (a') `portal-url`;
   - OB-424 signal only;
   - `send --confirm` `sent_at = send_started_at`;
   - OB-430 copy only;
   - OB-418 narrowing, which reverses follow-up 6 of `2026-12-01-audit-s09-fixes`.

   Each has a `[human]` Progress row.
6. **No roadmap edit** (non-roadmap fix).

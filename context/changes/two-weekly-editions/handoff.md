# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-plan` step of run 2026-11-28-m3 wrote this. `plan.md` is written and has 4 phases, and nothing is built yet.

The next agent must not get wrong research rule 3 („sent by the week”). It is **narrowed** in plan Phase 1 § 3: the
week row's `sent_at` counts for an edition only when it differs from every own edition `sent_at` of that week.
Otherwise a Tuesday whose send failed certainly would count as sent once Friday mirrored the week row.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` (merge of #138) |
| Commits | 3 on the branch: change identity, research, and this step's `docs(two-weekly-editions): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 40 (`grep -c '^- \[ \]' plan.md`), all pending |
| Working tree | clean after the commit; only the five files below were staged |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/two-weekly-editions/plan.md` | The plan has 4 phases:<br>• P1 editions store, slot rule and membership rules (tdd)<br>• P2 engine commands per edition and the rollback proof (tdd)<br>• P3 ops: Tuesday units, wrapper mode, check, installer and scripts (impl)<br>• P4 dashboard editions, docs and the seam sweep (impl, `Full e2e in phase gate: yes`)<br><br>It also carries `## Autonomous decisions` (15) and `## Progress` |
| `context/changes/two-weekly-editions/plan-brief.md` | Two-page brief with the key decisions table |
| `context/changes/two-weekly-editions/change.md` | Frontmatter `preparing → planned`, plus a `## DESIGN-GAP (plan, 2026-11-29)` note listing the proposed copy |
| `context/foundation/roadmap.md` | S-06 `Status: ready → planning` in the At-a-glance row and in the `### S-06` block |
| `context/changes/two-weekly-editions/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| gate (lint/typecheck/unit/build/smoke/e2e) | Not run: this is a planning-only step and no product code changed. The baseline is inherited and unverified: main at 3d0a8d8, unit 229 files / 4256 tests, e2e 128 |
| `scripts/ci-local.sh --log d97747493adeb413bded54670510a47d69dd9542 ops-check` (sandbox disabled) | `ALL PASSED`, `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer` seen. Cited in row 3.10 |
| `… --log d977474… image` | `PASS: usage track in the image` (also plan, guests) seen. Cited in row 1.6 |
| `… --log d977474… e2e` | `127 passed (3.3m)`, `1 flaky` seen. Cited in row 4.10 |
| Source re-reads (this step) | Read directly:<br>• `src/core/db/digests.ts` `createDigestStore`<br>• `src/core/digest/render.ts` `verdictOf` / header<br>• `src/core/mail/compose.ts` `WEEK_LABEL`<br>• `src/core/status/schedule.ts`<br>• `src/app/dashboard/dashboard-view.tsx` `LastDigestTile` / `StatTileNext`<br>• `manual-copy.ts`, `run-summary.tsx`<br>• `src/core/chat/guards.ts` `QUIET_WINDOWS`<br>• `src/core/run-notify-failure.ts` symbols<br>• `scripts/prod-reinstall-local.sh` `TIMERS`<br>• the wrapper's `mode_check`<br><br>Grep: no parser of `check:` lines; no E2E asserts the dashboard digest tiles; `run-and-source-status.spec.ts` filters `Piątkowy` (kept) |
| Plan self-check | The Success Criteria map one-to-one to Progress rows: P1 5+1, P2 9, P3 9+1, P4 7+8. `[human]` row references in the decisions point at 4.12–4.14 |
| `metadata-guard.mjs mark-planned` | `changed: true` |
| Live DB experiments | none |

## 4. Next command

`/10x-plan-review two-weekly-editions`

## 5. Open

- Manual-only Progress rows (human checklist):
  - `[reviewer]` 1.6: the image line `PASS: editions track in the image` at ship.
  - `[reviewer]` 3.10: ops-check `ALL PASSED` at ship.
  - `[visual]` 4.8: dashboard tiles in four states, both themes, 1280/1000/400 px.
  - `[reviewer]` 4.9: the seam sweep.
  - `[reviewer]` 4.10: e2e at ship.
  - `[human]` 4.11: the owner enables the timer with `systemctl enable --now ai-digest-tuesday.timer` (runbook § 15).
  - `[human]` 4.12: the owner accepts the rollback cost and disables the Tuesday timer before a rollback.
  - `[human]` 4.13: the copy.
  - `[human]` 4.14: the Tuesday 06:00 + 07:30 slot against FR-020's „05:00”.
  - `[human]` 4.15: the first real Tuesday edition after enabling.
- DESIGN-GAP (`change.md` note):
  - `src/core/mail/compose.ts` `composeDigestMail` subject;
  - `src/core/digest/render.ts` `renderDigest` edition header;
  - `src/app/dashboard/dashboard-view.tsx` `LastDigestTile` / `StatTileNext`;
  - `run-summary.tsx` „Wtorkowy”;
  - `manual-copy.ts` `BUILD_HELPER`.
- Risk: the cross-file write order.
  - Every `editions.db` write must sit inside the `ai-digest.db` immediate transaction as its last statement, in
    `src/core/run-build-digest.ts` `runBuildDigest` and `src/core/run-send.ts` `sendOneWeek`.
  - This is proven by the fault row of `editions-rollback.test.ts`.
- Risk: a restore that loses `editions.db` after a mirrored Tuesday makes that week's Friday `check-sent` read the
  legacy row (`src/core/digest/edition.ts` `missingEditionState`). Accepted.
- Risk: `systemctl is-enabled` output for a missing unit is unobserved. `scripts/prod-reinstall-local.sh`
  `timer_words` queries per timer, and the stub models both forms.
- Follow-ups taken in-slice:
  - `weekEntries` `summaryFailed` suffix and `verdictOf` → „Pomiń” (Phase 2);
  - `tuesday:12` and the Mon–Thu check rewrite (Phase 3);
  - runbook § 13 Deploy-disabled wording (Phase 4).
- Follow-ups out, restated in Phase 4's `follow-ups/review-fixes.md`: the send-recipients busy-retry count, the stored
  claim cause, SE-5 and the late-06:00 retry merge.
- QUESTION: Accept that after a rollback following a sent Tuesday edition the previous image skips that Friday's mail and the items wait a week, with no alarm? — `src/core/run-send.ts` `sendOneWeek` (week-row mirror) — blocks: none
- QUESTION: Accept the edition label `YYYY-Www-d`, the subject `AI Digest W49 · wtorek — <n> warto obejrzeć` and the Tuesday slot 06:00 + 07:30 instead of FR-020's literal „05:00”? — `src/core/digest/edition.ts` `editionFor`, `src/core/mail/compose.ts` `composeDigestMail`, `deploy/systemd/ai-digest-tuesday.timer` — blocks: none

## 6. Autonomous decisions

All 15 are recorded in `plan.md` `## Autonomous decisions`. The ones a human should confirm, and the departures from
research:

1. **Store C: `editions.db` plus a week-row mirror**, with no `ai-digest.db` migration.
   - Rejected: A/B (a 0009 makes the previous image's CLI and portal refuse the file) and D.
   - Would change: the owner accepting the loud-refusal precedent.
2. **OQ3 label `YYYY-Www-d`** `[human-review]`.
   - Rejected: `W49a/b`, a date, or the plain week for Friday.
   - Would change: the owner naming another label before S-08.
3. **Tuesday slot 06:00 + 07:30 against FR-020's „05:00”** `[human-review]` (row 4.14).
   - Would change: the owner wanting 05:00 sharp.
4. **Subject and header copy** `[human-review]` (row 4.13).
5. **Rollback cost accepted** `[human-review]` (row 4.12).
6. **Research rule 3 narrowed** (departure from research).
   - Would change: plan-review finding a string-equality misfire, in which case a per-week mirror record goes into
     `editions.db`.
7. **`check-sent [--previous|--tuesday]` instead of `--slot tue|fri`** (departure).
   - Why: the existing flags keep their Friday meaning.
8. **Four phases** (research proposed five).
   - The docs phase is merged into the last impl phase (step prompt). There is no `e2e` phase.
   - Would change: plan-review naming a browser-only risk.
9. **No `AskUserQuestion`** (contract rule 1). The complexity budget and the phase approval were decided in place: HIGH
   and 0 questions, because research and change.md settle every solution decision.

# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-plan-review` step of run `2026-12-06-audit-165-fixes`: verdict SOUND / PROCEED, 0 critical, 3 warnings
fixed in `plan.md`, 3 observations recorded. Next agent: phase 1 is engine-only — `runConfirm` writes `deps.now()` read once
before the transaction (never `send_started_at`), and the run-active refusal is checked before the database opens.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes`, cut from `main` at `cd5de9d` (prod `f185e03` + AGENTS doc-path fix) |
| Commits | 4 on top of `cd5de9d` (`change identity`, `research`, `plan`, this step's `docs(audit-165-newsletter-demo-fixes): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 45 (`grep -c '^- \[ \]' plan.md`; criteria unchanged by the review) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-165-newsletter-demo-fixes/reviews/plan-review.md` | the review: verdicts, grounding, product-decision scrutiny, F1–F6 with decisions, `VERDICT: PROCEED` |
| `context/changes/audit-165-newsletter-demo-fixes/plan.md` | edited: Phase 3 § 1 (names test also asserts the check echo and the `check_fail` arm), § 3 (`ad-ops.test.ts` sequences), § 5 (props test paths), § 6 (runbook § 17 restore → `demo-lost`); Phase 4 § 4 (three more closures); Known risks (+3) |
| `context/changes/audit-165-newsletter-demo-fixes/change.md` | `status: plan_reviewed` |
| `context/changes/audit-165-newsletter-demo-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-165-newsletter-demo-fixes` |
| `ls -l` of 15 plan paths + 7 test files | all exist; props tests are `src/app/dashboard/dashboard.demo-props.test.ts`, `src/app/guests/guests-props.demo-props.test.ts` |
| Symbol reads | `runConfirm` (three `new Date(at)`), `RunSendDeps` (`root`, `now`, `err`), `runActiveMarker`, `runCheck`, `subscriberKey` in `deliver.ts`, `withReadPass` (head only on unclassifiable error), wrapper `check_alerts`/`mode_check`/`portal_lost_store`/three `PORTAL_EDITIONS_DB` resets, `ad-ops-root` `portal_state`, `prod-verify.sh` `mkeys`, nine `line("…_db"` in `readiness.ts` — all as the plan says |
| Progress↔Phase script over `plan.md` | 9/9, 10/10, 12/12, 14/14 identical; 4 `Full e2e` lines (only phase 3 `yes`); 4 `Driver: tdd`; no checkbox in bodies |
| `scripts/ci-local.sh --log 6ad6debf… gate / ops-check / e2e` | `Test Files 267 passed (267)` (ANSI codes between words; the row regex matches), `ALL PASSED`, `153 passed (3.4m)`, no `flaky` |
| Follow-up trigger sweep (`grep -rn "Trigger:" context/archive/`) | change.md table confirmed; F10 (`audit-m3-fixes`) and two `portal-login-readiness` entries added to phase 4 closures (already met) |
| Gate suites | not run: review only, no code changed |

## 4. Next command

`/10x-tdd audit-165-newsletter-demo-fixes phase 1`

## 5. Open

- `[human]` rows (owner, Step 6), all `— blocks: none`: 1.7 (decision 1 `[human-review]`, `sent_at` = confirm time,
  `src/core/run-send.ts` `runConfirm`), 2.9 (`newsletter-partial`, `ai-digest-run.sh` `mode_check`), 3.10 (`demo-db`,
  `demo-lost`, `mode_check`/`portal_lost_store`), DESIGN-GAP sentences 1.8, 2.10, 3.11, 4.7 (`src/core/run-notify-failure.ts`
  `FRIDAY_SENTENCE`, `CHECK_SENTENCE`, `INTRO`, `DOOR_FAILED_CLAUSE`), post-ship 4.12–4.14.
- Carried risks (plan `## Known risks`): `reason=started` after a delivered-but-uncertain mail; a list running at 09:15;
  `demo-lost` after a deliberate reset or a restore without `demo.db` (owner removes `/opt/ai-digest/demo-configured`);
  a late confirm of a non-newest edition never reaches the list; phase 3 size (split line in decision 7).
- Follow-ups: phase 4 writes `follow-ups/review-fixes.md` (closures now also `audit-m3-fixes` „landing-gates F10” and the
  two `portal-login-readiness` entries).
- `ARTIFACT GAP`: none.

## 6. Autonomous decisions

1. **Triage done in place** (contract rule 1): every finding fixed in `plan.md` or recorded; no RETHINK. Would change: none.
2. **Decision 1 reversal kept** — all `sent_at` readers re-checked, none harmed; overturning is not „clearly wrong”, so the
   `[human-review]` row 1.7 stands. Would change: the owner preferring a silent skip.
3. **New alarm reasons kept** (`newsletter-partial`, `demo-db`, `demo-lost`) — normal week, rollback and absent store
   traced quiet; restore case documented (F3). Would change: the owner rejecting an alarm for `reason=started`.
4. **No sub-agent for the deep step** — the risky claims were few and directly readable; reading them inline was cheaper
   than a delegated summary. Would change: none.

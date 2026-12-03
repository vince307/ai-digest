# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-plan-review` step: verdict PROCEED (SOUND), 0 critical, 2 warnings and 3 observations, all fixed in
`plan.md` or recorded under its `## Known risks`. The next agent must not change the field sequence of the
`newsletter: send edition=…` counts line (the old wrapper's anchored `NEWSLETTER_SEND_ERE` must keep matching); the
`held` split goes on its own line.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, cut from `main` at `efd5874` |
| Commits | 4 on top of `efd5874`: change identity, research, plan, `docs(newsletter-delivery-audit-fixes): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 29 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery-audit-fixes/reviews/plan-review.md` | Plan review: grounding, verified claims, F1–F5, `VERDICT: PROCEED` |
| `context/changes/newsletter-delivery-audit-fixes/plan.md` | Edited: rollout row for old `notify-failure` + new wrapper (F1); `begin` answers `"started"` for any state outside `sent|rejected` (F2); out-of-scope follow-up `2026-11-26-summarise-failure-visibility` #2 (F3); two Known risks (F1 intro, F4 empty-after-strip edition); criterion and row 1.4 name `deploy/systemd/ai-digest-run.test.ts` (F5) |
| `context/changes/newsletter-delivery-audit-fixes/change.md` | `status: planned → plan_reviewed` |
| `context/changes/newsletter-delivery-audit-fixes/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery-audit-fixes` |
| `ls -l` of 12 plan paths | all present |
| Code greps (wrapper `mode_friday`, `mode_newsletter`, `step` capture `2>&1 \| tee`, `check_fail`; `ai-digest-newsletter.service` no `SuccessExitStatus`; `deliverEdition`; `DeliveryStore.begin`; `withNewsletterRead`/`OpenFailure.code`; `handleDoor`/`doorLog`; `PORTAL_ERROR_EREs`; `ad-ops-root` `cmd_runs`; `renderDigest` `section`; `FRIDAY_SENTENCE` key test; `notify-failure` Friday intro) | every plan claim confirmed; details in the review's „Verified claims” |
| `grep -c '^- \[ \]' plan.md` | 29 (unchanged; Progress↔Success Criteria one-to-one) |
| Unit / lint / typecheck / build / e2e | not run: docs-only step, no code changed (contract baseline on main: unit 250 files / 5013 tests, e2e 142) |

## 4. Next command

`/10x-tdd newsletter-delivery-audit-fixes phase 1`

## 5. Open

- `[human]` rows (owner checklist): 1.8 accept the DESIGN-GAP sentence `src/core/run-notify-failure.ts`
  `FRIDAY_SENTENCE["newsletter-start"]` and decision 1 `[human-review]` (the owner may also reword it given the generic
  Friday intro, plan Known risks); 3.9 post-ship reinstall outside the Friday/Tuesday window; 3.10 first Friday/Tuesday
  journal lines after the reinstall — all `blocks: none`.
- `[human-review]`: plan decision 1 — a failed list start now raises the Friday/Tuesday exit and mails, reversing the
  S-08 rule „the list outcome never touches the alert” (H-335 read as consent).
- DESIGN-GAP: `FRIDAY_SENTENCE["newsletter-start"]` (text in plan Phase 1 § 3).
- Follow-ups: `follow-ups/review-fixes.md` #1 OB-424 (deferred, `Trigger:` set); #2 closed list filled by phase 3.
- Timing: Friday 2026-12-04 05:00–09:15 refuses deploy and reinstall; at 0 subscribers every wrapper × image mix is
  harmless (plan rollout matrix).
- `Refs: #155` goes in the phase 2 commit body.
- Known risks (plan): provider behaviour on one-click 503 unverified; an edition empty after the strip is still mailed
  (`deliverEdition`, rare).

## 6. Autonomous decisions

1. **Triage done in place** (skill asks; contract rule 1): every finding low-impact, fixed in `plan.md` (F1, F2, F3, F5)
   or accepted as a Known risk (F4). Would change: a finding needing a product choice (none found).
2. **No sub-agent for Step 3**: each risky claim was a single grep, checked inline. Would change: a claim spanning
   files the greps could not settle.
3. **F2 tie case = `"started"`**: the safe side (held, counted as uncertain, never re-mailed). Rejected: throwing (would
   stop the run on a future state value). Would change: a later track adding a state that must be re-mailed.
4. **F4 not fixed in code**: skipping an empty-after-strip edition is a product choice outside H-328. Would change: the
   owner asking that subscribers never get an edition without items.
5. **Row 1.4 text extended with the file name** before any implementation (no sha cites it yet). Would change: nothing.

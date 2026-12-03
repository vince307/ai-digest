# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-new` step. The change identity exists with every audit claim checked against the repo (all
confirmed, no correction) and the scope fixed per finding. The next agent must not forget that the wrapper half
(OB-419, OB-423) only reaches the server with a reinstall, which refuses the Friday window: Friday 2026-12-04 runs the
list automatically (0 confirmed subscribers today, so it is harmless).

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, cut from `main` at `efd5874` |
| Commits | 1 on top of `efd5874`: `docs(newsletter-delivery-audit-fixes): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery-audit-fixes/change.md` | Change identity: source (audit report, PR #157, H-328/H-334/H-335, follow-ups 3 and 5), timing fact, audit-claim table, scope per finding, follow-up triage, DESIGN-GAP copy list, migration answer, autonomous decisions |
| `context/changes/newsletter-delivery-audit-fixes/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery-audit-fixes` |
| Uniqueness of the change id under `context/changes/` and `context/archive/` | no collision |
| Audit claims read in code: `ai-digest-run.sh` `mode_friday`/`mode_newsletter`, `door.ts` `handleDoor`, `deliver.ts` `deliverEdition`, `newsletter-sends.ts` `begin`, `list-mail.ts` `composeListMail`, `render.ts` sections, `action-skew.spec.ts` | all confirmed (table in change.md) |
| Suites | not run: docs-only step, no code changed (baseline on main per contract: unit 250 files / 5013 tests, e2e 142) |

## 4. Next command

`/10x-research newsletter-delivery-audit-fixes`

## 5. Open

- Research questions: (a) can `systemctl start --no-block` return 0 for a unit that never runs (decides whether OB-419 also needs a check question); (b) the exact `mode_friday` reorder so `newsletter-start` joins `RUN_REASONS` before the `alert=` line, and the record-run/`FRIDAY_SENTENCE` key test; (c) where to cut the two sections for the list path only (Markdown strip before `composeDigestMail` in `src/core/mail/list-mail.ts` `composeListMail`, or a render option) while the owner mail stays byte-identical, and whether the summary line or subject counts mention them; (d) a deterministic hydration/readiness wait for `tests/e2e/action-skew.spec.ts` (#155); (e) the `held` split's line grammar in `deploy/engine-line-fixtures.ts` `NEWSLETTER_SEND_ERE` and the wrapper copy (old-image compatibility of the ERE).
- DESIGN-GAP copy to be proposed and put in `[human]` rows: `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["newsletter-start"]`; possibly a newsletter-unit intro for „no result line”; possibly the `door_failed=` clause naming the one-click path.
- Deferred: OB-424 (dead-address signal) → this change's `follow-ups/review-fixes.md` with `Trigger:` the first `rejected=` above 0 in a `run: mode=newsletter` line, or the owner's answer.
- Follow-up `2026-11-30-tester-request-form` #2 fires (edit of `src/core/newsletter/door.ts`) but is already met (`src/core/portal/public-form.ts` `NO_STORE`/`JSON_TYPE`/`answer`/`accepted`); the plan closes it with that evidence.
- Ship timing: deploy plus `scripts/prod-reinstall-local.sh <sha>` must both happen before the Friday 2026-12-04 window, or the wrapper half lands after this Friday (accepted at 0 subscribers).

## 6. Autonomous decisions

1. Next step `/10x-research` (orchestrator-fixed; the change spans wrapper, fixtures, copy, door, deliver, mail and an E2E flaky). Rejected `/10x-frame`: the owner framed scope in H-328/H-334/H-335. Would change: research finding a conflict between OB-419's alarm and the S-08 decision beyond H-335.
2. OB-419 as a mail-raising Friday/Tuesday reason `newsletter-start` (plus `mode_newsletter` raising its exit when no result line was printed), not a 09:15 check question. Would change: `start --no-block` able to return 0 for a unit that never runs. `[human-review]`: S-08 said the list outcome never changes the Friday alert; H-335 read as consent.
3. OB-422, OB-423, OB-425 in scope (cheap, same functions, no migration); OB-424 deferred (owner decision + schema change). Would change: owner asking for automatic removal now.
4. OB-420: `503` only for one-click `busy|failed`; other results stay `200`. Would change: evidence a major provider penalises `503`.
5. #155 conditional on a deterministic wait. Would change: the cause lying in `prompt-editor.tsx` (then a small product fix).
6. Migration: none expected (`deliveries.state` already exists). Would change: research needing a new column (then a new file in `src/core/db/newsletter-sends-migrations/`).

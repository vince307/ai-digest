# Handoff — `audit-batch-2026-12` (slice fix:audit-batch-2026-12)

Written by the `/10x-new` step: the change folder and its identity exist; nothing is researched or planned yet. The next
agent must not get wrong: OB-426's wrapper fix has to be deployed AND reinstalled by Monday 2026-12-07 (reinstall refuses
Friday/Tuesday 05:00–09:15), because the owner enables the Tuesday timer only after it (H-179).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-batch-2026-12`, cut from `main` at `0c33ee0` |
| Commits | 1 on this branch (this step: `docs(audit-batch-2026-12): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit (only `context/changes/audit-batch-2026-12/` written) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-batch-2026-12/change.md` | identity: source line, timing fact, finding-by-finding table (claim / repo now / still valid / scope), triggered follow-ups, DESIGN-GAP copy list, migration statement, autonomous decisions |
| `context/changes/audit-batch-2026-12/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-batch-2026-12` |
| `git diff --stat 3562af8..HEAD -- src deploy scripts tests` | empty: code tree = audited commit `3562af8`; every finding re-read at its symbol (greps in `ai-digest-run.sh` `mode_friday`/`mode_newsletter`/`portal_errors_line`, `deliver.ts`, `door.ts`, `run-notify-failure.ts`, `list-mail.ts`, `edition.ts`, `editions.ts`, `run-send.ts`, `newsletter-sends.ts`, runbook § 15/§ 7) |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research audit-batch-2026-12`

## 5. Open

- Scope (change.md table): in OB-426, OB-427, OB-428, OB-429, OB-430 (copy only), OB-431, OB-432, OB-416, OB-417, OB-418,
  OB-392, OB-403; conditional OB-424 (signal from existing `deliveries` rows, no migration); deferred OB-414, OB-401,
  OB-409, OB-410 (each with a reason and trigger in change.md).
- Research must settle: OB-426 check question mechanics (which env file the check container needs to read
  `newsletter-sends.db`/`newsletter.db`/`editions.db`, time budget of the check, the 36 h window and a list run still in
  progress); OB-416 option (a) — can the wrapper read the served domain (`AI_DIGEST_PORTAL_DOMAIN` drop-in) — vs (b) streak
  stamp; OB-429 what the page form posts (query vs body token) so `via=` is not misattributed; OB-424 whether K editions of
  `deliveries` rows per `subscriber_key` survive (`RETAIN_MS` 35 days, `forget` deletes only `started`).
- Follow-ups fired: `2026-11-27-digest-always-one-pick` #2 (runbook `Deploy` wording, in); `2026-11-30-tester-request-form`
  #2 and `2026-11-29-two-weekly-editions` #9 already met (close with evidence); conditional ones listed in change.md.
- DESIGN-GAP copy to be proposed by the plan with `[human]` owner rows: `FRIDAY_SENTENCE["send-error"|"send-not-built"|"edition-uncertain"]`,
  the `newsletter-missing` (and OB-416) check sentences, an own check sentence for `edition-orphaned`, `DOOR_FAILED_CLAUSE`,
  `ORIGIN_MISMATCH_CLAUSE` (all in `src/core/run-notify-failure.ts`).
- Risk: deadline — ship (deploy + `scripts/prod-reinstall-local.sh <sha>`) between Friday 2026-12-04 09:15 and Monday
  2026-12-07; otherwise H-179 slips a week. Plan should put the OB-426 wrapper phase first.
- No `QUESTION:` lines: every open choice is decided in change.md `## Autonomous decisions` with a reversal condition.

## 6. Autonomous decisions

1. Next step `/10x-research` (step prompt fixes it; batch spans many files and two findings need facts). Would change:
   none expected.
2. OB-426 = 09:15 check reason `newsletter-missing` + sentence hints, not sentences only. `[human-review]` (new check
   alarm reason). Would change: the check unable to read the stores within its budget → sentences only.
3. Twelve in, OB-424 conditional, four deferred (OB-414 owner-accepted known risk; OB-401 partly by design; OB-409/OB-410
   no new alarm asked, daily-line widening). Would change: the plan sizing it beyond one run → drop OB-424, OB-418, OB-417
   first, never OB-426.
4. OB-427 keeps `NEWSLETTER_SEND_ERE` and the exit unchanged (deploy precedes reinstall; an old wrapper must still match).
5. OB-430 copy only (owner's threshold-1 decision H-300…H-321 stands). `[human-review]`.
6. OB-418 reverses follow-up 6 of `2026-12-01-audit-s09-fixes` on the strength of H-339. `[human-review]`.
7. OB-392 via `send --confirm <label>`, not an automatic bound. Would change: the owner preferring a bound.
8. OB-424 signal only; automatic removal needs the owner. Would change: owner answer „remove automatically”.
9. Migration: none expected; OB-424 is deferred rather than adding one.

# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-plan-review` step of run 2026-11-30-s09: verdict PROCEED, `change.md` is `plan_reviewed`, no
product code yet. The next agent must not get wrong: the send is **synchronous** (plan decision 1), the `public-form.ts`
slot initialiser must fill a missing `tester` kind (review F4, dev hot reload), the note's control characters are
**refused** with `reason=note` (F3), and the fault ERE moves with the door in phase 1.

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form`, cut from `main` at `a2257af` |
| Commits | 4 on the branch (identity, research, plan, this step's `docs(tester-request-form): plan review`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/tester-request-form/reviews/plan-review.md` | the review: 0 critical, 4 warnings, 3 observations; `VERDICT: PROCEED` |
| `context/changes/tester-request-form/plan.md` | review fixes F1–F6 (phase 1 §1 slot initialiser, door note rule, phase 2 §1 `gate.ts` Prettier follow-up, phase 2 §2 label constraints, Migration Notes reinstall line, new `## Known risks`); Progress rows unchanged (27) |
| `context/changes/tester-request-form/change.md` | status `plan_reviewed`; triggered follow-up row `2026-11-17-portal-landing-page` #4 added |
| `context/changes/tester-request-form/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/tester-request-form` |
| `ls -l` of the 22 files the plan modifies | all present |
| Symbol reads (`public-form.ts` `windowAllows`/`slot`, `operations.ts` `stageOf`/`SmtpStage`, `smtp.ts` `MailTransport`/`isCertainlyUndelivered`/`smtpCode`, `log.ts` `portalLog`, `gate.ts`, `OPEN_ROUTES`, emitters scan `TEMPLATES`, `ad-ops.test.ts` `newsletter_signup`) | match the plan's claims (except F4) |
| `grep` mailto / `getByRole("checkbox")` / `getByLabel` across `src tests scripts deploy` | mailto only in `newsletter.tsx`, `signal-landing.anon.spec.ts`, AGENTS.md; unfiltered checkbox only in `signal-landing.anon.spec.ts`; substring locators → F2 |
| `playwright.config.ts` | `retries: 2` on CI, `workers: 1` on CI — tester budget of 5/h holds |
| `grep 'Trigger:' context/archive/*/follow-ups/review-fixes.md` | one missed fired follow-up (portal-landing-page #4) → F1 |
| Plan structure | 4 phases with `Driver:`/`Full e2e in phase gate:` lines, all right; 27 criteria ↔ 27 Progress rows |
| Gate suites | not run: docs-only step (baseline per contract inherited, unverified) |

## 4. Next command

`/10x-tdd tester-request-form phase 1`

## 5. Open

- `[human]` Progress rows (Phase 4 Manual): 4.4 copy DESIGN-GAP 1+2 (`src/lib/tester-request.ts` `TESTER_COPY`),
  4.5 DESIGN-GAP 3 (`src/core/mail/tester-mail.ts` `composeTesterMail`), 4.6 cap 5/60 min (`src/core/portal/public-form.ts`
  window table), 4.7 synchronous send (`src/core/tester/door.ts` `handleTesterRequest`), 4.8 mailto removed
  (`src/app/landing/newsletter.tsx` `Newsletter`), 4.9 first real request in production. None blocks a later slice.
- `[visual]` row 2.5: states via fulfilled `POST /api/tester-request` (plan `## Known risks`, review F6).
- `[reviewer] (CI at ship)` rows 1.8, 3.5, 4.3.
- Server side: `deploy/ops/ad-ops-root` `cmd_runs` and `deploy/systemd/ai-digest-run.sh` fault ERE → authorised reinstall at ship.
- Follow-ups: `2026-11-29-newsletter-signup` #1 re-armed in phase 3 into `follow-ups/review-fixes.md`;
  `2026-11-17-portal-landing-page` #4 done in phase 2 (`gate.ts` Prettier).

## 6. Autonomous decisions

1. **Review triage done in place** (no human): F1–F4 fixed in plan.md (obvious, narrow), F5–F6 recorded/fixed, F7
   accepted as for S-07. Would change: an owner disagreeing with a fix in the review file.
2. **Note control characters refused, not stripped** (F3): matches `share/rules.ts` refusal of CR/LF/NUL and keeps the
   visitor's text exactly what was mailed. Rejected: silent stripping. Would change: owner preferring tolerant input.
3. **Product decisions not overturned**: synchronous send, cap 5/h per process, mailto removed with no fallback,
   consent + note fields — each beyond FR-026's literal text but consistent with it, each already a `[human]` row
   (4.4–4.8) and `[human-review]` in plan Autonomous decisions. Would change: an owner answer on those rows.
4. **Phase shape kept at 4** (drivers tdd/impl/impl/e2e): phase 3 is thin but carries the server-side `ad-ops-root`
   change and the seam sweep before the `e2e` phase; merging it into phase 2 would grow the largest phase. Would
   change: phase 2 finishing with ample context to spare in a future run.

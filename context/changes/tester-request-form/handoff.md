# Handoff — `tester-request-form` (slice S-09)

Written by the `/10x-plan` step of run 2026-11-30-s09: `plan.md` (4 phases, 27 Progress rows) and `plan-brief.md`
exist, `change.md` is `planned`, roadmap S-09 is `planning`; no product code yet. The next agent must not get wrong:
the send is **synchronous** (plan decision 1, revising change.md decision 7), the fault ERE moves with the door in
phase 1 (the emitters scan fails otherwise), and phase 2 must fix the unfiltered `getByRole("checkbox")` and the
mailto case in `tests/e2e/signal-landing.anon.spec.ts` in the same commit.

## 1. State

| | |
|---|---|
| Branch | `feat/tester-request-form`, cut from `main` at `a2257af` |
| Commits | 3 on the branch (identity, research, this step's `docs(tester-request-form): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/tester-request-form/plan.md` | the plan: 4 phases (tdd, impl, impl, e2e), Autonomous decisions 1–10, `## Progress` |
| `context/changes/tester-request-form/plan-brief.md` | two-page brief |
| `context/changes/tester-request-form/change.md` | status `planned`; decision 7 annotated „Revised by the plan” |
| `context/foundation/roadmap.md` | S-09 `proposed → planning` (At a glance row and `### S-09` block), `updated: 2026-11-30` |
| `context/changes/tester-request-form/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/tester-request-form` |
| Source reads behind the plan (`public-form.ts`, `newsletter/door.ts` `handleSubscribe`, `newsletter/operations.ts` `stageOf`/`signup`, `mail/smtp.ts` `MailTransport`/`createTransport`/`isCertainlyUndelivered`, `api/newsletter/subscribe/route.ts`, `proxy.ts` `newsletterOpen` call) | observed this step |
| `scripts/ci-local.sh --log 38f29e7f1c4ba76cbefd760bc68ac3cfbf7a65b4 e2e` / `.ci-local/…/e2e.log` | `  137 passed (3.0m)` (cited in rows 4.3) |
| `.ci-local/a2257af53c4c98ff50053f86a398a7acc72dc3cd/ops-check.log` | `ALL PASSED`, `PASS: systemd units installed and verified` (cited in rows 1.8, 3.5); its gate log `Test Files 243 passed (243)`; its e2e log incomplete (run still going at read time) |
| Plan structure check | 4 `## Phase N:` bodies each with `Driver:`, `Driver why:`, `Full e2e in phase gate:`; 27 criteria ↔ 27 Progress rows; `metadata-guard inspect` then `mark-planned` `changed: true` |
| Gate suites (lint, typecheck, Vitest, build, smoke, E2E) | not run: docs-only step (baseline per contract inherited, unverified) |

## 4. Next command

`/10x-plan-review tester-request-form`

## 5. Open

- `[human]` Progress rows (all in Phase 4 Manual): 4.4 copy DESIGN-GAP 1+2 (`src/lib/tester-request.ts` `TESTER_COPY`),
  4.5 copy DESIGN-GAP 3 (`src/core/mail/tester-mail.ts` `composeTesterMail`), 4.6 cap 5/60 min
  (`src/core/portal/public-form.ts` window table), 4.7 synchronous send (`src/core/tester/door.ts`
  `handleTesterRequest`), 4.8 mailto removed (`src/app/landing/newsletter.tsx` `Newsletter`), 4.9 first real request in
  production. None blocks a later slice.
- `[visual]` row 2.5 (landing block states, 1280 and ~400 px); `[reviewer] (CI at ship)` rows 1.8, 3.5, 4.3.
- Server side: `deploy/ops/ad-ops-root` `cmd_runs` and the wrapper's fault ERE change → authorised reinstall at ship.
- Follow-up `2026-11-29-newsletter-signup` #1 (`readBoundedBody` copies) is re-armed in phase 3 into
  `follow-ups/review-fixes.md` (Trigger S-08 or an edit of one of the four owner routes).
- E2E budget: at most 4 valid tester submits per Playwright run (one process, 5/h window).

## 6. Autonomous decisions

1. **Synchronous send** `[human-review]` — chosen over `202` + `after()` (change.md decision 7): a failed `after()` send
   loses the request with no store; fixed recipient means no oracle to protect. Would change: the owner preferring an
   instant answer, or a store being added. `[human]` row 4.7.
2. **Cap 5 accepted per 60 min per process** `[human-review]` — rejected a persistent store cap. Would change: abuse in
   the journal or the owner's number. `[human]` row 4.6.
3. **Four phases, not research's five** — route/gate and landing form merged (the route has no caller before the form;
   one full E2E gate fewer); driver `impl` for the merged phase. Would change: an implementer running out of context
   in phase 2 (split at its sub-headings, `NEEDS_CONTINUATION`).
4. **Fault ERE and wrapper copy in phase 1**, not the ops phase (the emitters scan fails as soon as the door emits
   `=failed`). Would change: nothing.
5. **No `rejected` word; `smtpStage` moved to `smtp.ts`** — research summary 4. Would change: a visitor-chosen recipient.
6. **Interview skipped** (unattended): MEDIUM complexity, zero questions; research and change.md settle the solution
   choices, product choices carry `[human-review]`. Roadmap status edit committed with the plan (contract clean tree).

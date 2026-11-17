# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-plan-review` step: verdict PROCEED, three warnings fixed in `plan.md`, `change.md` is
`plan_reviewed`; no code yet. The next agent must not get wrong: Phase 1 is test-first and unwired (no proxy edit);
Phase 2's import scan is a transitive walk with an allowlist (F1), the rewrite always sets `Cache-Control: private,
no-store` (F2), and `scripts/portal-local.test.ts` changes with the smoke (F3).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | 4 on top of `2f44d88`: change identity, research, plan, `docs(portal-landing-page): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 21 (`grep -c '^- \[ \]' plan.md`): Phase 1 4, Phase 2 13, Phase 3 4 (unchanged) |
| Working tree | clean after the commit (files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-landing-page/reviews/plan-review.md` | review report: 0 critical, 3 warnings (fixed), 2 observations; `VERDICT: PROCEED` |
| `context/changes/portal-landing-page/plan.md` | edited: Critical Implementation Details (Cache-Control unconditional), Phase 2 § 2 import-scan contract, break (b), § 5 `portal-local.test.ts` contract, Autonomous decisions, Open Risks |
| `context/changes/portal-landing-page/plan-brief.md` | Cache-Control decision row aligned with F2 |
| `context/changes/portal-landing-page/change.md` | `status: plan_reviewed` |
| `context/changes/portal-landing-page/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-landing-page` |
| `ls context/foundation/lessons.md` | absent; no lesson applies |
| `ls -l` on 9 plan paths | all present; `src/app/landing/` absent as planned |
| `grep -rnE 'goto\("/"\)…\|redirects to /login\|root 307' tests scripts deploy` | old-redirect assertions in `auth.setup.ts`, `run-and-source-status.anon.spec.ts`, `portal-boundary.anon.spec.ts`, `portal-local.sh`, `image-smoke.sh` (all in plan) and `scripts/portal-local.test.ts` (now in plan, F3); no `deploy/` hit |
| `grep '^import' src/components/reading-desk/*.tsx` | `item-row.tsx`/`source-row.tsx` import `../../core/status/*`, `app-shell.tsx` imports `@/app/logout` → F1 |
| `cdn-caching.md` § Cache-Control headers; `send-payload.js` `!res.getHeader('Cache-Control')` | static page = `s-maxage=31536000`; a proxy-set header wins → F2 |
| `grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md` | none names this slice, a landing or a public page |
| `grep -n '^Driver\|^Full e2e' plan.md` | P1 `tdd`/`no`, P2 `impl`/`yes`, P3 `e2e`/`yes` — all judged right |
| Gate suites | not run: docs-only step. Baseline on main `2f44d88` (contract, unverified here): unit 114 files / 2441 tests, e2e 51 passed |

No deliberate break: nothing testable changed.

## 4. Next command

`/10x-tdd portal-landing-page phase 1`

## 5. Open

- `prd-v2.md` FR-001 and § Access Control Changes contradict the public `/` until the owner amends them (`[human]` 2.8).
- DESIGN-GAP: no landing view on the board or in `designs/docs/SCREENS.md` (the `DESIGN-GAP` comment lands at the top of
  `src/app/landing/page.tsx`); `[human]` 2.9 accepts copy and layout.
- Risk (plan Open Risks): proxy `Cache-Control` precedence rests on `send-payload.js` `sendRenderResult`'s
  existing-header check; Phase 2's `curl -sI` and the smoke fail loudly if it flips.
- Risk (F4, accepted): login from `/login?next=%2Flanding` lands the owner on the static landing.
- Rewrite non-re-entry inferred from `resolve-routes.js` `resolveRoutes`; Phase 2's `auth.setup.ts` proves it.
- Human checklist: `[human]` 2.8, 2.9; `[visual]` 2.13; `[reviewer]` 1.4, 2.7, 2.10, 2.11, 2.12 (CI at ship), 3.4.
- Possible follow-up from Phase 2's seam sweep: stale foundation-doc lines → `follow-ups/review-fixes.md` with `Trigger:`.

## 6. Autonomous decisions

1. **PRD conflict not overturned** — chosen: keep shipping the owner's 2026-11-16 decision with `[human]` row 2.8.
   Rejected: RETHINK/block on `prd-v2.md` FR-001. Why: the owner's decision is newer and specific; the PRD is a draft
   and skill-owned. Would change: the owner saying the landing waits for `/10x-prd`.
2. **F1 fixed as allowlist + transitive walk** — rejected: a longer denylist regex. Why: the leak path is a component
   that imports core (`item-row`), which no first-hop regex sees. Would change: a lint rule (`no-restricted-imports`
   per directory) that already covers transitive reach — none exists.
3. **F2 Cache-Control made unconditional** — rejected: keep "measure, then decide". Why: Next docs fix static pages at
   `s-maxage=31536000`, so the branch always fires. Would change: `/landing` becoming dynamic.
4. **Phase 1 kept separate (F5)** — rejected: merging into Phase 2 (the plan's own fallback). Why: it is the slice's
   only test-first lead, cheap (no E2E), and Phase 2 is already the heaviest phase; the step prompt fixes the next
   command as `/10x-tdd … phase 1`. Would change: Phase 2 judged light enough to absorb it.
5. **No sub-agent for the code verification** (skill Step 3) — the risky claims took a handful of direct reads.
   Would change: a plan touching many modules.
6. Skill's interactive triage replaced by in-place triage per the contract: CRITICAL none; WARNINGs fixed in plan;
   OBSERVATIONs recorded.

# Handoff — `demo-account` (slice S-10)

Written by the `/10x-plan-review demo-account` step of run `2026-12-04-audit-batch`: verdict PROCEED, plan.md fixed in
place (2 critical, 4 warnings, 4 observations; report `reviews/plan-review.md`). Do not get wrong: **phase 2 keeps
demo exactly where a guest is; the five owner pages open to demo only in phase 4 together with their redacted props;
`requireOwner`/`routeSession` are never edited; and `DemoStrip` is rendered by each page's guarded component, never by
the static `AppShell role="owner"` of the four viewer pages (plan-review F1).**

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` (merge of #163) |
| Commits | 5 on the branch after `ce38697`: change identity, research, plan, handoff count fix, `docs(demo-account): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| Progress rows remaining | 54 (`grep -c '^- \[ \]' plan.md`), none ticked |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/demo-account/reviews/plan-review.md` | the review: security (a)–(f), rollback, follow-ups, findings F1–F10, verdict |
| `context/changes/demo-account/plan.md` | fixed: Phase 1 `requestLink` (capped writes nothing; row 1.1), Phase 2 `sessionRole` fall-through and `PURE_COMPONENTS` `WeekLabel`, Phase 4 strip placement and component-test location, Phase 5 sample by session token (row 5.1) and re-armed follow-ups, Phase 6 cookie-swap refusal technique, two Known risks |
| `context/changes/demo-account/change.md` | status `plan_reviewed` |
| `context/changes/demo-account/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/demo-account` (observed) |
| Code reads (observed) | `session.ts` guards; `reader-chat.ts` `chatForRole` owner-only; `nav.ts` `navLinks` filters non-owner; no `routeSession("reader")` caller in `src/app`; four viewer pages render `AppShell role="owner"` outside Suspense; `settings/types.ts` private fields; `ad-ops-root` `portal_ready` case list; `vitest.config.ts` include; `login.ts` `sessionRole`/`confirmLoginLink` early returns |
| Plan structure check (python, after edits) | Success Criteria ↔ Progress 1:1 per phase (6+2, 7+1, 8+1, 7+2, 7+8, 3+2); Driver / Driver why / Full e2e lines present in every phase; no checkbox in a phase body |
| Gate (lint/typecheck/vitest/build/smoke/e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd demo-account phase 1`

## 5. Open

- QUESTION: Owner accepts the demo consent and processing notice (ARIOM, purpose, 12 months from the last entry, removal on request; PRD v4 OQ6) and then sets `PORTAL_DEMO=1` in `portal.env` — `src/lib/demo-request.ts` consent constant (plan phase 3), Progress row 5.14 — blocks: none
- QUESTION: Keep `data/demo.db` out of the people backup (D16 default „w tej samej kopii osób”), or take the follow-up with its own flag and a new pull-script copy — `src/core/run-backup.ts` optional stores, `deploy/home/ai-digest-pull.sh` `SNAP_FILE_RE`, Progress row 5.15 — blocks: none
- Owner/human rows: 5.9 (DESIGN-GAP 1–12 copy + `[human-review]` decisions 2, 3, 4, 6, 7), 5.13, 5.14, 5.15. Visual rows 3.9, 4.8, 5.8. Reviewer rows 1.7, 1.8, 2.8, 4.9, 5.10, 5.11, 5.12, 6.4, 6.5.
- DESIGN-GAPs 1–12 in `change.md` § Design gaps (unchanged by this step).
- Follow-ups: phase 5 writes `follow-ups/review-fixes.md` with the S-03 forward note, the backup follow-up, and now the re-armed `readBoundedBody` (`audit-m3-fixes`, fired by phase 3's `WindowKind` edit) and `portal-client-errors` #9 (F6).
- Carried risks (plan § Known risks): per-address „full” enumeration signal; rollback advisory `demo-prune`; E2E bounded by global link limit 10 and the per-process `windowAllows("demo")` 10/10 min; phase 4 size (safe split only per page group).

## 6. Autonomous decisions

1. **PROCEED, not RETHINK**: every security invariant (a)–(f) holds against the code; the defects were local plan
   contracts. Changes if: an implementer finds a page or action whose guard the scan does not see.
2. **F1 fixed by moving the strip, not the shell**: `DemoStrip` from the guarded component; `AppShell` stays static
   on the four viewer pages. Rejected: moving `AppShell` inside each guard (spreads `guest-access` #4's empty-nav
   fallback to the owner). Changes if: the visual gate shows the strip must sit outside `<main>`.
3. **F2 fixed by the cookie-swap technique** (owner page with bound action, demo cookie only, submit). Rejected:
   relying on the unit/scan proof alone (FR-031 asks for the server refusal in the running app). Changes if: Next
   rejects a Server Action after a cookie change for another reason (then post the action id with `page.request`).
4. **Phase 4 not split** (F9, at the limit, not clearly over). Changes if: the phase-4 agent returns
   NEEDS_CONTINUATION — then split per page group as Known risks states.
5. **Product decisions kept** (plan decisions 2, 3, 4, 6, 7 stay `[human-review]`, row 5.9). Changes if: the owner
   answers row 5.9 otherwise.
6. **Handoff commit count corrected** (the plan step's handoff said 3; the branch had 4 before this commit, 5 after).

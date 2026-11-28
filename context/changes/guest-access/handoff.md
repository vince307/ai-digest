# Handoff — `guest-access` (slice S-02)

Written by the `/10x-plan-review` step of run `2026-11-28-m3` (2026-11-28): verdict PROCEED; the plan now has **seven** phases (former Phase 4 split into „Role gate on every entry point” and „Guest login door, role nav and the item page”), `## Progress` 49 rows all open, `change.md` is `plan_reviewed`. The next agent must not let the owner's empty-field login drift from today (FR-029, `tests/e2e/auth.setup.ts`), must keep every guest address out of journal lines (a guest send failure logs no `tail`), and must not add a `portal-migrations/0002`.

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` (merge of #135) |
| Commits | four: change identity, research, plan, `docs(guest-access): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 49 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/guest-access/reviews/plan-review.md` | plan review: 3 critical, 5 warnings, 2 observations, all triaged; ends `VERDICT: PROCEED` |
| `context/changes/guest-access/plan.md` | fixed: Phase 4 split (F1), scan-test contract widened (F2), Phase 3 `confirmLogin` edit + `Full e2e: yes`, seed edit moved to Phase 7 (F3), guest send failure without tail (F4), `AppShell` `role` prop (F5), `GUEST_SESSION_DAYS = 30` (F6), whitespace rule (F7), proxy `signedIn = role !== null` (F8), `## Known risks` (F9, F10), renumbered Progress and row references |
| `context/changes/guest-access/plan-brief.md` | phases table and risks updated for seven phases |
| `context/changes/guest-access/change.md` | `status: plan_reviewed` |
| `context/changes/guest-access/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/guest-access` |
| `find src/app -name page.tsx`, `find src/app -name route.ts`, `grep -rn "use server" src` | 9 pages, 7 routes, 7 file-level `"use server"` files with 22 exports (19 owner + `logout` + `requestLink` + `confirmLogin`), no inline directive — equals the plan's owner/reader/open lists |
| `grep -rn "requireSession\|hasSession\|readSessionCookie" src` | every caller is in the plan's inventory (6 pages, 4 routes, 19 actions + `logout`, `proxy.ts`) |
| read `src/core/portal/caller.ts` `NAMES`, `src/proxy.ts`, `src/core/run-backup.ts` | previous image ignores a guest cookie and never names `guests.db` (rollback safe) |
| read `src/app/login/actions.ts` `confirmLogin` | depends on `ConfirmResult.ok/sessionToken` → Phase 3 must edit it (F3) |
| read `src/core/portal/login.ts` `requestLoginLink` / `src/core/mail/smtp.ts` `redactor` | send-failure `tail` relies on exact-string redaction (F4) |
| plan structure check (python over `plan.md`) | 7 `## Phase` ↔ 7 `### Phase` in Progress; criteria = rows per phase (7, 5, 6, 6, 6, 11, 8 = 49); one `## Progress`; no checkbox outside Progress; every phase has `Driver:` and `Full e2e in phase gate:` (1–2 no, 3–7 yes) |
| local gate | not run: docs-only step, no code changed (baseline inherited from the contract, unverified here) |

## 4. Next command

/10x-tdd guest-access phase 1

## 5. Open

- Migration expected: yes — Phase 1 `src/core/db/guests-migrations/0001_guests.sql` (new file, no table altered); the migration-on-data proof is the orchestrator's gate after Phase 1.
- `deploy/` changes in Phase 6 (`deploy/ops/ad-ops-root` `cmd_runs` gains `guest_admin=`) → the ship's `DEPLOY_CMD` reinstall carries it.
- Manual rows (human checklist): 5.5 login copy + guest nav `[human]`; 5.6 `[visual]`; 6.8 `/guests` + invite mail copy `[human]`; 6.9 `[visual]`; 6.10 seam sweep `[reviewer]`; 7.4 first real guest in production `[human]` — blocks: S-03; 7.5 numbers incl. guest session 30 days `[human]` — blocks: S-03; 7.6 neutral reply `[human]`; 7.7 backup deferral `[human]` — blocks: S-07; CI-at-ship rows 1.7, 6.11, 7.8 `[reviewer]`.
- DESIGN-GAPs 1–5 (`change.md` § Portal, design and copy) carry proposed copy named in plan Phases 2, 5, 6.
- Follow-ups fired by the plan's edits: `2026-11-17-portal-landing-page` #4 (`src/core/portal/gate.ts` Prettier, Phase 4), `2026-11-22-signal-portal-settings` #6 (`ConfirmDelete` `triggerVariant`, Phase 6); `2026-11-24-landing-gates` F3 must stay unfired (`src/proxy.ts` `landingRewrite`). Phase 6 writes `follow-ups/review-fixes.md` with the `guests.db` backup, `Trigger: S-07`. No open follow-up has a `Trigger:` naming this slice.
- Known risks (plan.md § Known risks): global guest ceiling spendable by anyone (owner unaffected), `after()` loss on exit, backup deferral.

## 6. Autonomous decisions

1. **Phase 4 split into two phases (7 total)** — chosen because the former Phase 4 matched the step prompt's width line (19 actions + pages + routes + proxy + nav + login form). Rejected: keep one phase (risk of a context-exhausted agent mid-guard sweep). Would change: nothing short of the orchestrator preferring fewer, wider phases.
2. **`AppShell` `role` prop instead of a nav Suspense boundary** — the guards already know the role; avoids an owner-visible nav flash (FR-029). Rejected: the plan's cookie read inside the shell. Would change: a page that renders `AppShell` without a guard appearing (then it resolves the role like `not-found.tsx`).
3. **Phase 3 `confirmLogin` refuses `role=guest` until Phase 5** — keeps Phase 3 typechecking and never lets a guest token land in the owner cookie. Would change: Phase 3 and 5 merged.
4. **`GUEST_SESSION_DAYS = 30`** (today's owner value) `[human-review]`, folded into numbers row 7.5. Would change: the owner wanting shorter guest sessions.
5. **Backup deferral to S-07 not overturned** (`[human-review]` stays, row 7.7): not clearly wrong against the PRD given S-07 is in the same run and a loss costs ≤ 10 re-invites. Would change: the owner rejecting row 7.7 → a `usage.db`-style opt-in backup phase in this slice.
6. **Deep review without a sub-agent** — the risky claims (inventory, confirm shape, caller names, backup list, redactor) were narrow file reads, done inline. Would change: nothing.

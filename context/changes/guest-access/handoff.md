# Handoff — `guest-access` (slice S-02)

Written by the `/10x-impl-review guest-access` step of run `2026-11-28-m3` (2026-11-29): full-plan review done, `MERGE: CLEAR`, two WARNINGs fixed in `5652f37`, two queued as follow-ups. The next step is the visual gate; it must look at the owner's nav on `/items` and `/items/<id>` while loading (impl-review F3: the Suspense fallback renders the shell without links).

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | identity … p7 as before, then `5652f37` `fix(guest-access): poprawki z przeglądu implementacji`, then `docs(guest-access): przegląd implementacji` (this file) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `impl_reviewed` (updated 2026-11-29) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` = 11 (1.7, 5.5, 5.6, 6.8, 6.9, 6.11, 7.4–7.8); 6.10 ticked here |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/guest-access/reviews/impl-review.md` | the review: suites, security enumeration, migration proof, breaks, F1–F9, `MERGE: CLEAR` |
| `src/app/login/actions.ts` `confirmLogin` | a guest whose `next` is `/` is redirected to `/items` (F2) |
| `src/app/login/actions.test.ts` | row „a guest confirm without next goes to the item list; an owner one still goes to /” |
| `src/core/db/guests.test.ts` | row „refuses a still-valid login token of an invited guest once the invitation has expired” (F1) |
| `tests/e2e/guest-access.spec.ts` GA-E2 | `toHaveURL(/\/items$/)` restored |
| `context/changes/guest-access/follow-ups/review-fixes.md` | address-bar item marked fixed; items 4 (F3), 5 (F4), 6 (F5/F6) with `Trigger:` lines |
| `context/changes/guest-access/plan.md` | row 6.10 ticked |
| `context/changes/guest-access/change.md` | status `impl_reviewed` |

## 3. Verification

| command | result |
|---|---|
| lint + format:check, typegen + tsc | OK (head and final tree) |
| Vitest full | head `44f9abd`: 224 files / 4206 tests (baseline 211 / 4029: +13 / +177); final: 224 / 4208 (+13 / +179). Sandbox disabled |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` (head and final tree) |
| `pnpm exec playwright test` | 120 passed (baseline 115, +5), with the F2 fix; ports 3100–3103 empty before and after |
| Migration proof (temp root, tsx) | absent read `none` and no file; first write `user_version 1`; re-open idempotent; `user_version 2` → reader `unavailable`, writer `DB_TOO_NEW`. `git grep` of `49cbffa` finds no `guests`/`ai_digest_guest` in `src` (rollback by absence) |
| Break: `requireOwner()` dropped from `startManualRun` | scan red (symbol named; 23 < 24) and `manual-actions.test.ts` guest row red; restored |
| Break: `ON DELETE CASCADE` dropped from `guest_sessions` | `guests.test.ts` cascade row red; restored (phase 1 RED re-check) |
| Break: invitation-expiry check removed from `consumeGuestToken` | stayed green across `src/core` → F1 row added; red under the break, green restored |
| E2E break: F2 fix absent, URL assertion kept | GA-E2 red (`toHaveURL` received `/`), E3–E5 not run; fix re-applied, gate re-run green |
| Security | every page/route/action/inline `"use server"` enumerated by hand: 5 owner pages, 4 owner routes, 24 owner actions refuse a guest at the server; no address in any new `portal:` line or `ad-ops-root` output; see review § Security review |

## 4. Next command

visual gate (login door, /guests, guest nav and item page)

## 5. Open

- Human checklist: 5.5 `[human]` (login copy, guest nav, chatless page: DESIGN-GAPs 1, 4, 5); 5.6 `[visual]`; 6.8 `[human]` (`/guests` copy, invitation mail: DESIGN-GAPs 2, 3); 6.9 `[visual]`; 7.4 `[human]` — blocks: S-03; 7.5 `[human]` — blocks: S-03; 7.6 `[human]`; 7.7 `[human]` — blocks: S-07.
- `(CI at ship)` rows left for ship: 1.7 (`image`, `^PASS: guests track in the image$`), 6.11 (`ops-check`, `^ALL PASSED$`), 7.8 (`e2e`, `^\s+[0-9]+ passed`, expect 120).
- Follow-ups (`follow-ups/review-fixes.md`): #4 owner nav empty while loading — `src/app/items/page.tsx` `Items`, `src/app/items/[id]/page.tsx` `ItemPage` (Trigger: visual gate | S-03); #5 scan page rule file-wide — `src/app/role-guard-scan.test.ts` (Trigger: S-03); #6 seam leftovers — `src/app/session.ts` `readSessionCookie`, `src/core/db/guests.ts` `findGuestByAddress`, `LOGIN_TOKEN_TTL_MIN`, `src/core/guests/test-support.ts` (Trigger: S-03); earlier #1–#3 unchanged.
- Known risks as in plan.md `## Known risks` (global guest ceiling, `after()` loss, backup deferral).

## 6. Autonomous decisions

1. **F1 and F2 fixed here (WARNING, cheap); F3 and F4 deferred** — F3 is a real trade-off (empty nav vs a guessed nav set) that the visual gate can judge; F4 tightens a test, every page is guarded today. Rejected: blocking the merge on either. Would change: the visual gate showing a visible owner flicker (then fix before ship), or S-03 adding a page.
2. **F2 fix in product code (`confirmLogin`)** rather than in the spec, so GA-E2 asserts the URL again; owner path unchanged (`next` honoured, default `/`). Would change: the owner wanting guests to land elsewhere.
3. **No CRITICAL**: the guard enumeration, scan, unit rows and GA-E3/E5 agree; the rollback image never reads the guest cookie. Would change: a new entry point without a guard.
4. **Row 6.10 ticked by the reviewer** with F5/F6 recorded as follow-ups rather than fixed (no behaviour at stake). Would change: nothing.
5. **Commit subjects as the step prompt gave them**; staged by explicit path. Would change: nothing.

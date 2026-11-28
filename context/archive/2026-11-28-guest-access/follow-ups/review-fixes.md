# Follow-ups — `guest-access` (S-02 of M-3)

Each item has a `Trigger:` line; later slices grep for them.

## Opened by this slice

1. **Back up `guests.db`.** PRD § Kompatybilność danych puts guest addresses in the backup; this slice defers it so the file set changes once with the subscribers' store. Until then a lost `guests.db` means re-inviting at most 10 people (runbook § 17 says so, and that a restore leaves the old `data/` in `data.broken-*`).
   Where: `src/core/run-backup.ts` `runBackup`, the wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE` in `deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh`, and follow-up `2026-11-17-filters-prompts-model` #8 (opt-in snapshot of a store file).
   Trigger: S-07 (`newsletter-signup`), or the owner asking for guests in the backup earlier.
2. **`guest_admin=` has no alarm.** The word is in `ad-ops-root` `cmd_runs` (visible in `ssh ad-ops runs`) and parsed by nothing else: a run of `result=failed` lines raises no mail.
   Trigger: the owner asking for a guest threshold, or a failed invitation going unnoticed.
3. **`caller=guest` client errors count nowhere**, guest server errors count in `portal_errors` (plan decision; EREs unchanged).
   Trigger: the owner asking for a guest threshold.

## Status of older follow-ups this slice fires

- `2026-11-22-signal-portal-settings` #6 (`ConfirmDelete` trigger variant): fired by the second caller `src/app/guests/guest-actions.tsx`. The guest „Usuń” is the same quiet button as a source's, so no `triggerVariant` prop was added (nothing needs it); closed.
- `2026-11-17-portal-landing-page` #4 (`gate.ts` not Prettier-formatted): `gate.ts` was edited in phase 4 (`guestRedirect`); `src/core` is outside `format:check` (`src/app` only), no change made. Closed by a decision, not by a reformat.
- OB-54 (`2026-11-13-portal-login-readiness`, throttle counts failed sends): guest buckets count only a link that was issued (`recordGuestLinkRequest`, phase 1); the owner bucket is untouched. Guest side closed, owner side stays as it was.
- The `cmd_runs` list follow-ups: `guest_admin=` joined the alternation (this phase, with its `ad-ops.test.ts` row); the older entries are unchanged.

## Guest login leaves the address bar at "/" (found by GA-E2) — FIXED in impl-review

Trigger: S-03 | impl-review
Status: fixed by the impl-review fix commit (`confirmLogin` sends a guest with `next=/` to `/items`; GA-E2 asserts the URL again).

After a guest confirms the mailed link, `confirmLogin` redirects to `next` (default `/`); the proxy turns `/` into `/items` for a guest, the list renders, but the address bar still reads `/`. Content is right, URL is not. A guest-aware default (`/items`) in `confirmLogin` would fix it. `tests/e2e/guest-access.spec.ts` GA-E2 asserts the list heading, not the URL.

## Opened by the implementation review

4. **Owner nav empty while the item list or item page loads** (impl-review F3). `src/app/items/page.tsx` `Items` and `src/app/items/[id]/page.tsx` `ItemPage` render `AppShell role={null}` in the Suspense fallback, so the owner's nav shows no links until the guard resolves (plan Phase 5 said no nav Suspense, FR-029). Options: fallback with the guest set, or a role read that streams only the nav.
   Trigger: visual gate (if visible), or S-03 (`guest-chat-pool`, same pages).
   Visual gate 2026-11-29: visible. After a click on „Materiały” from `/` the nav held only the brand link at +16 ms and +49 ms and all links at +314 ms (local standalone build). Not fixed: both options are trade-offs for the owner (row 5.5 conversation). `reviews/visual-review.md` discrepancy 3.
5. **Role-guard scan page rule is file-wide** (impl-review F4). `src/app/role-guard-scan.test.ts` accepts `requireOwner()`/`requireReader()` anywhere in a `page.tsx`; a second, unguarded async data component would pass. Tighten to every async server component that reads `src/core`, and list `not-found`/`error`/`global-error` by path in `SPECIAL_OK`.
   Trigger: S-03 (adds guest surfaces).
6. **Seam leftovers** (impl-review F5, F6): `src/app/session.ts` `readSessionCookie` and `src/core/db/guests.ts` `findGuestByAddress` have no callers; `LOGIN_TOKEN_TTL_MIN` exists in `db/guests.ts` and `db/portal-auth.ts`; `NavRole` (`nav.ts`) equals `Role` (`session.ts`); the owner-address compare is written twice (`login.ts` `requestLinkForAddress`, `guests/operations.ts` `inviteGuest`); `request-error.ts` spells the caller union instead of `Caller`; `src/core/guests/test-support.ts` (dev-only `smtp-server`) sits under `src/core`.
   Trigger: the next slice touching `src/core/portal/login.ts` or `src/core/db/guests.ts` (S-03).

## Opened by the visual gate

7. **„Goście” off-screen in the 400 px top bar.** With five owner links the horizontally scrolling row of `src/components/reading-desk/app-shell.tsx` `AppShell` is 437 px wide in 368 px; on `/guests` the active „Goście” starts at x=379 and is cut until the row is scrolled. Options: scroll the active link into view (a small client leaf), shorter labels or tighter padding below `narrow`. The scrolling row itself is the accepted Signal pattern.
   Trigger: S-03 or any slice that adds an owner nav link, or the owner asking (row 5.5/6.8 conversation).

# Handoff — `guest-access` (slice S-02)

Written by the `/10x-tdd guest-access phase 4` step of run `2026-11-28-m3` (2026-11-28): Phase 1 `a9f1a93`, Phase 2 `b031ca9`, Phase 3 `b5e4b42`, Phase 4 (role gate on every entry point) `41fd313`; rows 1.1–1.6, 2.1–2.5, 3.1–3.6 and 4.1–4.6 ticked, 1.7 `[reviewer]` open. The next agent must keep the owner's empty-field login unchanged (FR-029), keep guest addresses out of journal lines, not add a `portal-migrations/0002`, and give `AppShell` a required `role` prop (plan-review F5).

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | identity, research, plan, plan review, `a9f1a93` (p1), `docs … postęp p1`, `b031ca9` `feat(guest-access): operacje na gościach, mail z zaproszeniem i CLI (p2)`, `docs … postęp p2`, `b5e4b42` `feat(guest-access): logowanie gościa w rdzeniu i klasa wywołującego (p3)`, `docs … postęp p3`, `41fd313` `feat(guest-access): bramka ról na każdym wejściu (p4)`, then `docs(guest-access): postęp p4` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 26 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/db/guests.ts`, `guests-migrations/`, `guests.test.ts`, `src/core/guests/`, `src/core/mail/invite-mail.ts`, `src/core/run-guests.ts` | phases 1-2 (store, operations, invitation mail, `guests` CLI), unchanged |
| `src/core/portal/login.ts` | new `requestLinkForAddress(env, {next, address}, deps)` → `{result: LinkResult\|"ignored", role: owner\|guest\|none}` (journal only), `sessionRole(env, {owner?, guest?})` → `owner\|guest\|null`, `endGuestSession`; `confirmLoginLink` ok result now carries `role`; `LoginDeps.openGuestsDb` seam; guest store opened only when `guests.db` exists |
| `src/core/portal/config.ts` | `guestCookieName(secure)` = `ai_digest_guest` / `__Host-ai_digest_guest` |
| `src/core/portal/caller.ts` | `Caller` type, `callerFromCookieHeader` → `owner\|guest\|anon` (owner wins) |
| `src/core/portal/client-error.ts`, `request-error.ts` | guest window (cap 30), flush over three classes, `caller=guest` |
| `src/app/login/actions.ts` + `actions.test.ts` | `confirmLogin` answers `invalid` for `role=guest`, no cookie, until Phase 5 |
| tests | `login.test.ts` (+ guest blocks), `caller.test.ts`, `instrumentation.test.ts`, `client-error.test.ts`, `request-error.test.ts`, `journal-seam.test.ts`, `src/app/api/client-error/route.test.ts` |
| `src/app/session.ts` | `requireOwner()` (guest → `/items`, visitor → `/login`), `requireReader()` → `{role, cookie}`, `routeSession("owner"\|"reader")` → session or 401/403 `Response`; `requireSession` is gone; `readSessionCookie` stays (owner cookie) |
| `src/app/role-guard-scan.test.ts` | `scanRoles(srcRoot)` over all of `src/`: inline/any-form `use server`, action first statement, pages (owner/reader/open lists), route methods (`routeSession("owner")` first, open routes), unreviewed layout/metadata files, `requireSession` leftovers; fixture tree proves each shape |
| `src/core/portal/gate.ts`, `src/proxy.ts` | `guestRedirect(pathname)`; proxy resolves `sessionRole` from both cookies, `signedIn = role !== null`, guest redirected from owner paths, `/login` → `/items` for a guest |
| `src/app/logout.ts` | ends and clears every session cookie the browser holds (owner and/or guest) |
| tests | `session.test.ts`, `logout.test.ts`, `proxy.test.ts` (new, in `src/app` because Vitest does not include `src/*.test.ts`), `gate.test.ts`, the five action tests and four route tests (real `routeSession` over mocked `next/headers` + `sessionRole`; guest 403 rows) |
| `AGENTS.md`, `plan.md`, `handoff.md` | `session.ts` sentence rewritten for the role gate, rows 4.1–4.6, this file |

## 3. Verification

| command | result |
|---|---|
| RED | scan test written first against the unguarded tree: `AssertionError: expected [ …(30) ] to deeply equal []` listing `app/api/items/[id]/chat/route.ts: POST`, `app/dashboard/manual-actions.ts: startManualRun`, `app/logout.ts: logout`, `app/page.tsx: page without requireOwner()`, `app/items/page.tsx: reader page without requireReader()` and 25 more, plus `expected 0 to be greater than or equal to 19`. Behavioural rows over stubs returning wrong values: `expected { name: '', value: '', secure: false } to deeply equal { name: 'ai_digest_session', … }` (session), `expected null to be '/items'` (`guestRedirect`), `expected 200 to be 307` (proxy) |
| GREEN | `src/app src/core/portal` all green after guards, session.ts, gate and proxy; full suite below |
| Break 1: `await requireOwner()` removed from `saveFiltersAction` | scan red naming `app/settings/actions.ts: saveFiltersAction`; `settings/actions.test.ts` also red. Meta-check: the scan run alone (no behavioural test) is red, so the scan proves it, not the mock; restored |
| Break 2: preview route `routeSession("reader")` | scan red `app/api/settings/preview/route.ts: POST` and the route's guest 403 row red; restored |
| Break 3: proxy drops the guest cookie (owner-only `signedIn`) | 9 proxy rows red (every guest redirect, no-landing, `/login` hop, cookie hand-over). First attempt with `mockReturnValue("guest")` went red on 1 row only (the lookup was mocked away), so the guest rows now use a lookup that answers `guest` only when the guest token reaches it; restored |
| lint + format:check, typegen + tsc | OK |
| Vitest full, last run after the final edit | 220 files / 4172 tests (phase 3 end 216 / 4114: +4 files, +58 tests; main baseline 211 / 4029: +9 files, +143 tests). Sandbox disabled |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, OK (`PASS: a valid session skips the landing`, `/items redirects to /login`) |
| E2E full suite | 115 passed (baseline 115, delta +0); ports 3100-3103 empty afterwards |

ADAPT: plan says the scan checks the page guard „in its default export” → reality: pages call the guard in an inner async component under `<Suspense>` (the existing pattern), so the scan requires `{ [await connection();] await requireOwner()` as a function body start anywhere in the page file (owner pages) or `requireReader()` (the two reader pages). ADAPT: route tests mock `next/headers` and `sessionRole` and run the real `routeSession` instead of mocking `@/app/session`. `logout` ends both stores when both cookies exist. Driver stayed `tdd`; manual-confirmation, commit-message and dirty-path prompts decided in place (planned set only, stop after the phase). `items/[id]/page.tsx` still renders the chat pane for a guest until Phase 5 (its actions and routes are owner-only already).

## 4. Next command

/10x-tdd guest-access phase 5

## 5. Open

- Phase 5 wires the guest cookie in `confirmLogin` (the `role !== "owner"` refusal in `src/app/login/actions.ts` is its marker); Phase 5 also adds the required `role` prop of `AppShell` (every caller passes it from `requireReader()`/`requireOwner()` — `requireOwner` returns only the cookie, so owner pages pass `"owner"`), the guest nav, and hides the chat pane for a guest on `items/[id]/page.tsx` (`requireReader()` already returns the role) and calls `requestLinkForAddress`. Phase 3 used the store as shipped: an invite token is returned by `insertGuest` / `replaceInvite` (plain, hashed in the store); `consumeGuestToken` accepts invite and login tokens and returns `{guestId, session}`; guest token check is `expires_at >= now` (inclusive), invitation expiry `now > invite_expires_at`; `issueGuestLoginToken(db, guestId, now)`, `guestLinkAllowed`, `recordGuestLinkRequest`, `findGuestSession`, `deleteGuestSession`, `pruneGuests`.
- Phase 2 operations to reuse in Phase 6: `inviteGuest` normalises (trim, lower-case, one address, ≤ 254) and refuses the owner via `env.PORTAL_LOGIN_EMAIL`; config problems come back as `refused reason=config missing=[names]`; `GuestDeps.openWriter`/`transport` are test seams. `findGuestByAddress` does no normalisation.
- Manual rows (human checklist): 1.7 `[reviewer]` (CI at ship); later: 5.5 `[human]`, 5.6 `[visual]`, 6.8 `[human]`, 6.9 `[visual]`, 6.10 `[reviewer]`, 7.4 `[human]` — blocks: S-03; 7.5 `[human]` — blocks: S-03; 7.6 `[human]`; 7.7 `[human]` — blocks: S-07; 6.11, 7.8 `[reviewer]`.
- Invitation copy is a DESIGN-GAP 3 proposal in `invite-mail.ts` (owner accepts or replaces; no row yet beyond 7.x).
- Migration on data: orchestrator's gate (profile: none).
- Known risks and follow-ups as in plan.md `## Known risks`.

## 6. Autonomous decisions

1. **Commit set = the planned files only; subject taken as proposed** — no unrelated dirty paths existed. Would change: nothing.
2. **Guest token expiry is inclusive (`>=`)** so an invite token is valid exactly up to the invitation bound, matching the derived status where the bound is still `invited`. Rejected: the portal's `>` (would make an invitation expire 1 ms earlier than its status says). Would change: a Phase 3 reason to align with `consumeLoginToken`.
3. **`consumeGuestToken` returns `{guestId, session}`; sessions live `GUEST_SESSION_DAYS = 30` in the store** — the plan's `[human-review]` number (row 7.5) stays open.
4. **Plan-prior items kept:** Phase 4 split, `AppShell` `role` prop, backup deferral to S-07 (see the plan's `## Autonomous decisions`).
5. **Phase 2 decisions:** commit set = the planned files plus `guests/test-support.ts` (shared SMTP sink helper, not a test file); subject taken as proposed. `guests list` prints `address=` on operator stdout `[human-review]` (plan decision kept). CLI exit 2 for a busy store, as the plan says. Would change: nothing.
6. **Phase 3 decisions:** commit set = the planned files plus `src/app/login/actions.test.ts` (new); subject taken as proposed. The address path logs `result=not_configured role=none` when the config is missing and `result=ignored role=none` for a malformed address. A guest store fault logs the existing `login_link db error` plus `result=failed|busy role=guest`. `sessionRole` and `endGuestSession` never create `guests.db`. Would change: nothing.

7. **Phase 4 decisions:** commit set = the planned files (incl. `session.test.ts`, `logout.test.ts`, `proxy.test.ts`); subject taken as proposed; stop after the phase. `routeSession` returns `Session | Response` and the three streaming routes keep their own `json()` helper for other refusals. The 401 body and `no-store` header are byte-equal to before. Would change: nothing.

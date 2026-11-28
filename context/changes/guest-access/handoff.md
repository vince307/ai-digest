# Handoff — `guest-access` (slice S-02)

Written by the `/10x-tdd guest-access phase 5` step (Phase 5, login door + role nav + chatless item page, `081b726`; rows 5.1–5.4 ticked, 5.5 `[human]` and 5.6 `[visual]` open); earlier by the `/10x-tdd guest-access phase 4` step of run `2026-11-28-m3` (2026-11-28): Phase 1 `a9f1a93`, Phase 2 `b031ca9`, Phase 3 `b5e4b42`, Phase 4 (role gate on every entry point) `41fd313`; rows 1.1–1.6, 2.1–2.5, 3.1–3.6 and 4.1–4.6 ticked, 1.7 `[reviewer]` open. The next agent must keep the owner's empty-field login unchanged (FR-029), keep guest addresses out of journal lines, not add a `portal-migrations/0002`, and give `AppShell` a required `role` prop (plan-review F5).

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | identity, research, plan, plan review, `a9f1a93` (p1), `docs … postęp p1`, `b031ca9` `feat(guest-access): operacje na gościach, mail z zaproszeniem i CLI (p2)`, `docs … postęp p2`, `b5e4b42` `feat(guest-access): logowanie gościa w rdzeniu i klasa wywołującego (p3)`, `docs … postęp p3`, `41fd313` `feat(guest-access): bramka ról na każdym wejściu (p4)`, `docs(guest-access): postęp p4`, `081b726` `feat(guest-access): drzwi logowania gościa, nawigacja wg roli i strona materiału bez czatu (p5)`, then `docs(guest-access): postęp p5` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 22 (`grep -c '^- \[ \]' plan.md`) |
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
| `src/app/login/actions.ts`, `login-form.tsx`, `actions.test.ts` | Phase 5: `requestLink` (trim-empty address → `requestLoginLink`; typed → `after(requestLinkForAddress)` and `sent`), `confirmLogin` sets the owner or guest cookie by `role`; optional address `Input` |
| `src/components/reading-desk/nav.ts`, `app-shell.tsx`, `src/app/shell/nav-role.test.ts` | `navLinks(role)`; `AppShell` required `role: NavRole \| null` (`null` only for a reader page's Suspense fallback: shell without links) |
| `src/app/session.ts` `shellRole()`, `items/[id]/reader-chat.ts`, `items/page.tsx`, `items/[id]/page.tsx`, `not-found.tsx`, `items/item-not-found.tsx`, `items/[id]/not-found.tsx` | reader pages render `AppShell` inside the guarded component with the guard's role; 404 screens use `shellRole()`; guest item page has no chat column |
| `AGENTS.md`, `plan.md`, `handoff.md` | `session.ts` sentence rewritten for the role gate, rows 4.1–4.6, this file |

## 3. Verification

| command | result |
|---|---|
| RED | tests first over stubs returning the old value: `AssertionError: promise resolved "{ reason: 'invalid' }" instead of rejecting` (guest `confirmLogin`), `expected "vi.fn()" to not be called at all, but actually been called 1 times` (typed address went down the owner path, `after` unscheduled), `expected 'PANE' to be null` (`chatForRole` guest), `expected [ …(4) ] to deeply equal [ { href: '/items', …(1) } ]` (`navLinks("guest")`); whitespace/empty/absent rows were green already (they pin today's behaviour) |
| GREEN | `src/app/login src/app/shell src/app/items src/app/session.test.ts` green, then full suite |
| Break 1: `chatForRole` returns `build()` for a guest | `reader-chat.test.ts` red (`expected 'PANE' to be null`); restored. Meta-check: the builder-not-called row is what proves chatProps is skipped |
| Break 2: typed path awaited inline instead of `after()` | the typed-address row red, but by a 30 s timeout (its pending promise never resolves inline), not by an assertion; restored. Meta-check: it still proves the reply does not wait for the work |
| Break 3: `address.trim() === ""` → `address === ""` | whitespace row red (`expected { result: 'sent' } to deeply equal { result: 'throttled' }`); restored |
| lint + format:check, typegen + tsc | OK |
| Vitest full, last run after the final edit | 222 files / 4182 tests (phase 4 end 220 / 4172: +2 files, +10 tests; main baseline 211 / 4029: +11 files, +153 tests). Sandbox disabled |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, OK |
| E2E full suite | 115 passed (baseline 115, delta +0); ports 3100-3103 empty afterwards |

ADAPT: plan says `AppShell` role comes from each page's guard → reality: the reader pages (`items`, `items/[id]`) had the shell outside their Suspense with the guard inside, so the shell moved into the guarded component. First try left the fallback without a shell and `signal-portal-shell-400` went red (first Tab no longer hit the skip link); the fallback is now `AppShell role={null}` (skip link, brand, theme switch, „Wyloguj”, no links). ADAPT: the nav test lives in `src/app/shell/nav-role.test.ts` because Vitest does not include `src/components/**`. Driver stayed `tdd`; manual-confirmation, commit-message and dirty-path prompts decided in place.

## 4. Next command

/10x-implement guest-access phase 6

## 5. Open

- Phase 6 adds `/guests` (owner page, `requireOwner`, `AppShell role="owner"`), the „Goście” link in `navLinks("owner")` plus `NavLink["href"]` and `LINK_ICON` entries, the `guest_admin=` journal word and the `ad-ops-root` word list; `role-guard-scan` must then count ≥ 24 owner actions and ≥ 5 owner pages. Phase 2 operations to reuse: `inviteGuest` (normalises, refuses the owner address, config problems `refused reason=config missing=[names]`), `GuestDeps.openWriter`/`transport` seams; `findGuestByAddress` does no normalisation.
- `AppShell`'s `role` is `NavRole | null`; `null` is for a reader page's Suspense fallback only.
- Manual rows (human checklist): 1.7 `[reviewer]` (CI at ship); 5.5 `[human]` (login copy, guest nav, chatless page: DESIGN-GAPs 1, 4, 5), 5.6 `[visual]`; later 6.8 `[human]`, 6.9 `[visual]`, 6.10 `[reviewer]`, 7.4 `[human]` — blocks: S-03; 7.5 `[human]` — blocks: S-03; 7.6 `[human]`; 7.7 `[human]` — blocks: S-07; 6.11, 7.8 `[reviewer]`.
- Invitation copy is a DESIGN-GAP 3 proposal in `invite-mail.ts` (owner accepts or replaces).
- Migration on data: orchestrator's gate (profile: none). Known risks and follow-ups as in plan.md `## Known risks`.

## 6. Autonomous decisions

1. **Commit set = the planned files only; subject taken as proposed** — no unrelated dirty paths existed. Would change: nothing.
2. **Guest token expiry is inclusive (`>=`)** so an invite token is valid exactly up to the invitation bound, matching the derived status where the bound is still `invited`. Rejected: the portal's `>` (would make an invitation expire 1 ms earlier than its status says). Would change: a Phase 3 reason to align with `consumeLoginToken`.
3. **`consumeGuestToken` returns `{guestId, session}`; sessions live `GUEST_SESSION_DAYS = 30` in the store** — the plan's `[human-review]` number (row 7.5) stays open.
4. **Plan-prior items kept:** Phase 4 split, `AppShell` `role` prop, backup deferral to S-07 (see the plan's `## Autonomous decisions`).
5. **Phase 2 decisions:** commit set = the planned files plus `guests/test-support.ts` (shared SMTP sink helper, not a test file); subject taken as proposed. `guests list` prints `address=` on operator stdout `[human-review]` (plan decision kept). CLI exit 2 for a busy store, as the plan says. Would change: nothing.
6. **Phase 3 decisions:** commit set = the planned files plus `src/app/login/actions.test.ts` (new); subject taken as proposed. The address path logs `result=not_configured role=none` when the config is missing and `result=ignored role=none` for a malformed address. A guest store fault logs the existing `login_link db error` plus `result=failed|busy role=guest`. `sessionRole` and `endGuestSession` never create `guests.db`. Would change: nothing.

7. **Phase 4 decisions:** commit set = the planned files (incl. `session.test.ts`, `logout.test.ts`, `proxy.test.ts`); subject taken as proposed; stop after the phase. `routeSession` returns `Session | Response` and the three streaming routes keep their own `json()` helper for other refusals. The 401 body and `no-store` header are byte-equal to before. Would change: nothing.

8. **Phase 5 decisions:** commit set = the planned files plus `src/app/shell/nav-role.test.ts`, `items/[id]/reader-chat.{ts,test.ts}`; subject taken as proposed; stop after the phase. A guest item page drops the chat column entirely instead of showing a note (DESIGN-GAP 4 proposal, row 5.5). `ItemNotFound` became async (`shellRole()`), so `items/[id]/not-found.tsx` wraps it in Suspense. Would change: the owner wanting a note in place of the chat.

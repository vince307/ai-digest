# Handoff — `guest-access` (slice S-02)

Written by the `/10x-tdd guest-access phase 3` step of run `2026-11-28-m3` (2026-11-28): Phase 1 at `a9f1a93`, Phase 2 at `b031ca9`, Phase 3 (guest login core, caller class) at `b5e4b42`; rows 1.1–1.6, 2.1–2.5 and 3.1–3.6 ticked, 1.7 `[reviewer]` open. The next agent must keep the owner's empty-field login unchanged (FR-029), keep guest addresses out of journal lines, and not add a `portal-migrations/0002`.

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | identity, research, plan, plan review, `a9f1a93` (p1), `docs … postęp p1`, `b031ca9` `feat(guest-access): operacje na gościach, mail z zaproszeniem i CLI (p2)`, `docs … postęp p2`, `b5e4b42` `feat(guest-access): logowanie gościa w rdzeniu i klasa wywołującego (p3)`, then `docs(guest-access): postęp p3` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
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
| `AGENTS.md`, `plan.md`, `handoff.md` | guest bullet extended, rows 3.1–3.6, this file |

## 3. Verification

| command | result |
|---|---|
| RED | stubs RETURNING wrong values (`{result:"failed",role:"none"}`, `null`, noop, `guestCookieName` → `""`, guest cap 1000). First: `AssertionError: expected { result: 'failed', role: 'none' } to deeply equal { result: 'sent', role: 'owner' }`; also `expected 'anon' to be 'guest'`, `expected 204 to be 429`, `expected [ 'anon', 'owner' ] to deeply equal [ 'guest', 'owner' ]`, `promise rejected "Error: REDIRECT /" instead of resolving` (confirmLogin). 25 failed before the stubs for client-error were added (a missing window slot threw a TypeError; the slot was stubbed with a wrong cap so the rows fail on assertions) |
| GREEN | 18 files, 323 tests in `src/core/portal src/app/login src/app/api/client-error src/core/guests` at the first implementation run |
| Break 1: guest store tried before the owner store in `confirmLoginLink` | red: `the owner store is tried first: an owner token never touches the guest store` (only that row: the order is observable only through the store access, so the spy row is the proof and the other rows rightly stay green); restored |
| Break 2: `callerFromCookieHeader` returns `owner` for the guest cookie | red: 4 rows (`caller.test` x2, `instrumentation.test` guest, `route.test` guest cookie); restored. Meta-check: both the pure function and the two real call sites are covered |
| Break 3: a guest request also recorded in `login_requests` | red: `an active guest gets one mail … guest bucket only` and `the 4th request … throttled` (the owner bucket reached 1 and then the owner throttle fired first); restored |
| lint + format:check, typegen + tsc | OK (prettier fixed `actions.test.ts`) |
| Vitest full, last run after the final edit | 216 files / 4114 tests (phase 2 end 215 / 4080: +1 file, +34 tests; main baseline 211 / 4029: +5 files, +85 tests). Run with the sandbox disabled; inside the sandbox 57 tests failed (SMTP sinks) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, OK |
| E2E full suite | 115 passed (baseline 115, delta +0); `auth.setup.ts` confirms through the changed `confirmLogin`; ports 3100-3103 empty afterwards |

ADAPT: plan says confirm returns `{result, role: ..., token?}` → reality: `ConfirmResult` keeps its `ok`/`reason` shape and the ok variant gains `role` (every existing failure assertion stays byte-equal). Driver stayed `tdd`; manual-confirmation, commit-message and dirty-path prompts decided in place (planned set only, plan subject, stop after the phase). `deploy/engine-line-fixtures.ts` unchanged: seam rows added only.

## 4. Next command

/10x-tdd guest-access phase 4

## 5. Open

- Phase 4 gets `sessionRole(env, {owner, guest})` and `callerFromCookieHeader`; Phase 5 wires the guest cookie in `confirmLogin` (the `role !== "owner"` refusal in `src/app/login/actions.ts` is its marker) and calls `requestLinkForAddress`. Phase 3 used the store as shipped: an invite token is returned by `insertGuest` / `replaceInvite` (plain, hashed in the store); `consumeGuestToken` accepts invite and login tokens and returns `{guestId, session}`; guest token check is `expires_at >= now` (inclusive), invitation expiry `now > invite_expires_at`; `issueGuestLoginToken(db, guestId, now)`, `guestLinkAllowed`, `recordGuestLinkRequest`, `findGuestSession`, `deleteGuestSession`, `pruneGuests`.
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

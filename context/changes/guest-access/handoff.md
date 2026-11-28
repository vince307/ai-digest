# Handoff — `guest-access` (slice S-02)

Written by the `/10x-tdd guest-access phase 2` step of run `2026-11-28-m3` (2026-11-28): Phase 1 is at `a9f1a93`, Phase 2 (guest operations, invitation mail, `guests` CLI) at `b031ca9`, rows 1.1–1.6 and 2.1–2.5 ticked, 1.7 `[reviewer]` open. The next agent must keep the owner's empty-field login unchanged (FR-029), keep guest addresses out of journal lines, and not add a `portal-migrations/0002`.

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | identity, research, plan, plan review, `a9f1a93` (p1), `docs … postęp p1`, `b031ca9` `feat(guest-access): operacje na gościach, mail z zaproszeniem i CLI (p2)`, then `docs(guest-access): postęp p2` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 38 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/db/guests.ts`, `guests-migrations/0001_guests.sql`, `guests.test.ts` | phase 1 store (see §5 for its contract) |
| `src/core/guests/operations.ts` | `inviteGuest`, `reinviteGuest` (→ `{result: sent|failed|refused|cap|busy, reason?, smtp?, guestId?, missing?}`), `disableGuest`, `enableGuest`, `removeGuest` (→ `{result: ok|refused|busy|failed, reason?}`), `listGuestsView` (→ `{state: absent|ok|busy|unavailable, guests}`); `GuestDeps {now, transport, openWriter}`; no logging |
| `src/core/guests/operations.test.ts`, `test-support.ts` | 15 tests; `startSink()` in-process SMTP server (refuses `zzreject*`), `tokenOf(source)` extracts the token from a QP message |
| `src/core/mail/invite-mail.ts` + test | `composeInviteMail({link, expiresAt})`; subject „AI Digest — zaproszenie”; Warsaw date `pl-PL` long; DESIGN-GAP 3 comment |
| `src/core/run-guests.ts` + test, `cli.ts`, `package.json` | `pnpm run guests list|invite|reinvite|disable|enable|remove`; 10 tests |
| `AGENTS.md`, `plan.md`, `handoff.md` | Commands entry + guest bullet, rows 2.1–2.5, this file |

## 3. Verification

| command | result |
|---|---|
| RED | with stubs that RETURN wrong values (`{result:"busy"}`, `[]`, `""`, exit 0), 33 of 33 files' tests ran to assertions; first: `AssertionError: expected { result: 'busy' } to match object { result: 'sent' }`; also `expected '' to contain '6 grudnia 2026'`, `expected [] to deeply equal [ 'guests: invite result=sent id=1' ]` |
| GREEN | 3 files, 33 tests passed at the first implementation run |
| Break 1: cap check `>= GUEST_CAP` → `>= 999` in `insertGuest` | red: `answers cap for the eleventh guest …` (got `sent, guestId 11`) and `invite: the cap line exits 1`; restored. Meta-check: the cap lives in the store, the operation relays it, so both layers are proven |
| Break 2: `invite` prints the address on stderr | red: `no line other than list contains an address` (`'invite zzguest-a@reader.invalid' not to contain '@'`); restored. First attempt (printing the root) only broke format rows, so the real leak was tried second |
| Break 3: mail sent before `insertGuest` | red: `stores the row before the mail leaves` plus 5 more (two mails, wrong recipient lists); restored. Meta-check: the first version of that test kept only the last observation and stayed green; fixed to collect every observation, then went red |
| lint + format:check, typegen + tsc | OK (after fixing a union narrowing in `inviteGuest`: `InviteResult` is now one flat interface) |
| Vitest full, last run after the final edit | 215 files / 4080 tests (phase 1 end 212 / 4047: +3 files, +33 tests; main baseline 211 / 4029: +4 files, +51 tests) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, OK |
| E2E | skipped: the phase says `Full e2e in phase gate: no` |

ADAPT: plan says CLI `invite` needs „the six SMTP variables” → reality: the guest mail has no recipient variable, so it needs `PORTAL_PUBLIC_URL` plus the five transport variables (`readTransportConfig`); `MAIL_TO` is not read. Driver stayed `tdd`; manual-confirmation, commit-message and dirty-path prompts decided in place (planned set only, plan subject, stop after the phase).

## 4. Next command

/10x-tdd guest-access phase 3

## 5. Open

- Phase 3 uses the store as shipped: an invite token is returned by `insertGuest` / `replaceInvite` (plain, hashed in the store); `consumeGuestToken` accepts invite and login tokens and returns `{guestId, session}`; guest token check is `expires_at >= now` (inclusive), invitation expiry `now > invite_expires_at`; `issueGuestLoginToken(db, guestId, now)`, `guestLinkAllowed`, `recordGuestLinkRequest`, `findGuestSession`, `deleteGuestSession`, `pruneGuests`.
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

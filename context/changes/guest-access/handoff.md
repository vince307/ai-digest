# Handoff — `guest-access` (slice S-02)

Written by the `/10x-tdd guest-access phase 1` step of run `2026-11-28-m3` (2026-11-28): Phase 1 (guest store and its track) is committed at `a9f1a93`, rows 1.1–1.6 ticked, 1.7 `[reviewer]` open. The next agent must keep the owner's empty-field login unchanged (FR-029), keep guest addresses out of journal lines, and not add a `portal-migrations/0002`.

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | five before this docs pair: identity, research, plan, plan review, `a9f1a93` `feat(guest-access): magazyn gości i jego ścieżka migracji (p1)`; then `docs(guest-access): postęp p1` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 43 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/core/db/guests-migrations/0001_guests.sql` | new track: `guests`, `guest_tokens`, `guest_sessions`, `guest_link_requests`, `guest_logins` |
| `src/core/db/guests.ts` | store: `openGuestsWriter`, `withGuestsRead`, `listGuests`, `insertGuest`, `replaceInvite`, `setDisabled`, `setEnabled`, `deleteGuest`, `findGuestByAddress`, `guestLinkAllowed`, `recordGuestLinkRequest`, `issueGuestLoginToken`, `consumeGuestToken` (returns `{guestId, session}`), `findGuestSession`, `deleteGuestSession`, `pruneGuests`; constants `GUEST_CAP`, `INVITE_TTL_DAYS`, `GUEST_SESSION_DAYS` 30, `GUEST_LINK_LIMITS` |
| `src/core/db/guests.test.ts` | 18 tests |
| `next.config.ts`, `scripts/image-smoke.sh`, `AGENTS.md` | track in the bundle, `PASS: guests track in the image`, a „Guest access” bullet |
| `plan.md`, `change.md`, `handoff.md` | Progress 1.1–1.6, status, this file |

## 3. Verification

| command | result |
|---|---|
| RED | with a throwing stub `guests.ts`, 18 of 18 tests failed with `Error: not implemented` (the stub made every call throw; no assertion failed because none was reached) |
| GREEN | `guests.test.ts` 18 passed after the migration and the store |
| Break 1: drop `ON DELETE CASCADE` from the migration | red: `removing a guest cascades …` and `refuses an expired invitation …` (the delete of a guest with tokens raised an FK error); restored. Meta-check: with `foreign_keys = ON` the missing cascade shows as a thrown FK error, which still proves the cascade is needed |
| Break 2: `>` → `>=` at the invitation expiry in `statusOf` | red: `derives invited, expired …`; restored |
| Break 3: `issueGuestLoginToken` voids every guest's tokens | red: `issuing a token voids only that guest's unused tokens`; restored |
| lint + format:check, typegen + tsc | OK |
| Vitest full, last run after the final edit | 212 files / 4047 tests (baseline 211 / 4029, +1 file, +18 tests) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, OK |
| E2E | skipped: the phase says `Full e2e in phase gate: no` |
| `scripts/image-smoke.sh` | not run here (Docker image build is the ci-local `image` job, row 1.7) |

ADAPT: none. Driver stayed `tdd`; the manual-confirmation, commit-message and dirty-path prompts were decided in place (planned set only, plan subject taken, stop after the phase).

## 4. Next command

/10x-tdd guest-access phase 2

## 5. Open

- Phase 2 needs the store as shipped: an invite token is returned by `insertGuest` / `replaceInvite` (plain, hashed in the store); `consumeGuestToken` accepts invite and login tokens; the guest token check is `expires_at >= now` (inclusive), the invitation expiry `now > invite_expires_at`.
- `findGuestByAddress` does no normalisation: Phase 2 operations must lower-case and trim before calling.
- Manual rows (human checklist): 1.7 `[reviewer]` (CI at ship); later: 5.5 `[human]`, 5.6 `[visual]`, 6.8 `[human]`, 6.9 `[visual]`, 6.10 `[reviewer]`, 7.4 `[human]` — blocks: S-03; 7.5 `[human]` — blocks: S-03; 7.6 `[human]`; 7.7 `[human]` — blocks: S-07; 1.7, 6.11, 7.8 `[reviewer]`.
- Migration on data: orchestrator's gate (profile: none).
- Known risks and follow-ups as in plan.md `## Known risks`.

## 6. Autonomous decisions

1. **Commit set = the planned files only; subject taken as proposed** — no unrelated dirty paths existed. Would change: nothing.
2. **Guest token expiry is inclusive (`>=`)** so an invite token is valid exactly up to the invitation bound, matching the derived status where the bound is still `invited`. Rejected: the portal's `>` (would make an invitation expire 1 ms earlier than its status says). Would change: a Phase 3 reason to align with `consumeLoginToken`.
3. **`consumeGuestToken` returns `{guestId, session}`; sessions live `GUEST_SESSION_DAYS = 30` in the store** — the plan's `[human-review]` number (row 7.5) stays open.
4. **Plan-prior items kept:** Phase 4 split, `AppShell` `role` prop, backup deferral to S-07 (see the plan's `## Autonomous decisions`).

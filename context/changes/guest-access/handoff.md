# Handoff — `guest-access` (slice S-02)

Written by the `/10x-new` step of run `2026-11-28-m3` (2026-11-28): the change folder exists with `change.md` (status `new`), claims checked against the repo at `49cbffa`. The next agent must not put guest rows in `portal.db` without answering the rollback (`DB_TOO_NEW`) and backup objections in `change.md`, and must keep the owner's login exactly as today (FR-029, `tests/e2e/auth.setup.ts`).

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` (merge of #135) |
| Commits | one: `docs(guest-access): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/guest-access/change.md` | identity, sources, claims table (roadmap claim / repo now / correction), owner-surface table, DESIGN-GAPs, triggered follow-ups, autonomous decisions |
| `context/changes/guest-access/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/guest-access` |
| repo reads (login, session, proxy, gate, caller, portal-auth, portal-migrations, nav, backup file-set regexes, API routes, Server Actions) | facts cited in `change.md` by symbol |
| `grep` of `context/archive/*/follow-ups/review-fixes.md` triggers | no trigger names M-3 S-02 / guests / roles; M-2 `S-02` triggers listed and excluded |
| `grep` of `designs/signal/` for guest/invite/role | no view; DESIGN-GAPs 1–5 recorded |
| local gate | not run: docs-only step, no code changed |

## 4. Next command

/10x-research guest-access

## 5. Open

- Migration expected: yes — new optional store with its own forward-only track (proposal `data/guests.db`, `src/core/db/guest-migrations/`); research confirms where guest tokens/sessions live (`src/core/db/portal-auth.ts` `consumeLoginToken`, `findSession`).
- Backup file set: `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`/`SUMS_LINE_RE` and `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` if guests are backed up — reinstall plus a `[human]` Pi copy row expected.
- Global throttle and global token invalidation: `src/core/db/portal-auth.ts` `recordLinkRequest`, `issueLoginToken` → per person.
- Caller class: `src/core/portal/caller.ts` `callerFromCookieHeader` classes a guest as `owner` (affects `client_owner=` threshold, `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`).
- DESIGN-GAPs 1–5 (login field, `/guests` view, invite mail, guest item page without chat, guest nav/landing) — `change.md` § Portal, design and copy.
- Follow-ups possibly fired: `2026-11-13-portal-login-readiness` OB-54 (ride-along candidate), `2026-11-17-portal-landing-page` #4 (if `src/core/portal/gate.ts` is edited), `2026-11-22-signal-portal-settings` #6 (if `ConfirmDelete` gets a second caller).
- QUESTION: How many days does a guest invitation live (PRD „kilka dni”; proposal 7)? — `change.md` Autonomous decision 6 — blocks: none
- QUESTION: Should guest addresses enter the nightly backup (PRD says yes; it changes the snapshot file set and the Pi script)? — `change.md` Autonomous decision 4 — blocks: none

## 6. Autonomous decisions

1. Next step `/10x-research guest-access` (fixed by the step prompt). Would change: store/session design already on disk.
2. Scope per roadmap; guest chat pane hidden and every chat/share entry refused at the server (S-03 owns guest chat). Would change: owner asks for a visible „wkrótce” pane.
3. Server-side role refusal on every owner surface (`change.md` table), guest `/` → `/items`. Would change: nothing in the PRD.
4. `[human-review]` Guest data in a new optional store, not `portal-migrations/0002` (rollback `DB_TOO_NEW`; `portal.db` not backed up). Would change: research proving `portal.db` is required for the proxy hot path, or owner accepting unbacked-up guests.
5. `[human-review]` Optional address field on `/login`; empty mails the owner as today; neutral reply for every address. Would change: owner prefers a mandatory field.
6. `[human-review]` Invitation 7 days; per-person link limits at today's numbers with a protected owner bucket. Would change: owner fixes other numbers.
7. No address in any journal line, commit or production-copied fixture. Would change: nothing.

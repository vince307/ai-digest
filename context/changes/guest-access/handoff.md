# Handoff — `guest-access` (slice S-02)

Written by the `/10x-research` step of run `2026-11-28-m3` (2026-11-28): `research.md` answers (a)–(f) with symbol anchors and proposes six phases; `change.md` is `preparing`. The next agent must not add a `portal-migrations/0002` (rollback `DB_TOO_NEW` locks the owner out): all guest state goes into the new optional `<engineRoot>/data/guests.db`, and the owner's empty-field login stays byte-for-byte as today (FR-029, `tests/e2e/auth.setup.ts`).

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` (merge of #135) |
| Commits | two: `docs(guest-access): change identity (autonomous run)`, `docs(guest-access): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/guest-access/research.md` | research: store and rollback/backup (a), owner-surface inventory and scan test (b), login flow (c), invitation (d), caller class and journal (e), E2E (f), design binding, proposed phases |
| `context/changes/guest-access/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/guest-access/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/guest-access` |
| repo reads (main context + three read-only workers: entry points/guards/scan tests; optional stores/backup/readiness; E2E/mail/journal parsers) | facts in `research.md` by symbol |
| `grep` of `designs/signal/` (`*.md`, `dist/app/app.js`) for guest/invite/role/zaproszenie | no guest view; DESIGN-GAPs 1–5 of `change.md` stand |
| `metadata-guard.mjs inspect` / `mark-researched` | `changed: true` |
| local gate | not run: docs-only step, no code changed (baseline on main inherited, unverified here) |

## 4. Next command

/10x-plan guest-access

## 5. Open

- Migration expected: yes — new track `src/core/db/guests-migrations/0001_guests.sql` (new file only, no table altered; proof tests modelled on `src/core/db/settings.test.ts` / `plan.test.ts`); add to `next.config.ts` `outputFileTracingIncludes`, `scripts/image-smoke.sh`, `tests/e2e/support/engine-seed.ts` `seedEngineRoot` cleanup.
- Guest cookie names separate from `sessionCookieName` (`ai_digest_guest` / `__Host-ai_digest_guest`); `src/core/portal/caller.ts` `callerFromCookieHeader` gains `guest`; `client-error.ts` `CAPS`/`flushClientErrorDrops` and seam rows in `src/core/portal/journal-seam.test.ts`; `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs` unchanged.
- New journal word `guest_admin=` needs `deploy/ops/ad-ops-root` `cmd_runs` alternation + reinstall (`scripts/prod-reinstall-local.sh`, authorised).
- Follow-ups that fire if touched: `2026-11-17-portal-landing-page` #4 (`src/core/portal/gate.ts` Prettier), `2026-11-22-signal-portal-settings` #6 (`ConfirmDelete` second caller); keep `2026-11-24-landing-gates` F3 unfired (`src/proxy.ts` `landingRewrite`, `private, no-store`). Plan should write a follow-up `Trigger: S-07` for the guests.db backup (`src/core/run-backup.ts` `runBackup`, wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE`, `deploy/home/ai-digest-pull.sh`).
- DESIGN-GAPs 1–5 (`change.md` § Portal, design and copy) — copy proposals need `[human]` acceptance rows.
- QUESTION: Should guest addresses enter the nightly backup in S-02, or together with subscribers in S-07 (research recommends S-07; PRD § Kompatybilność danych says they are backed up)? — `src/core/run-backup.ts` `runBackup` — blocks: none
- QUESTION: How many days does a guest invitation live (PRD „kilka dni”; proposal 7)? — `research.md` (d), future `src/core/guests/operations.ts` — blocks: none

## 6. Autonomous decisions

1. **Guest state in a new optional `guests.db`, not `portal.db`** `[human-review]`. Chosen: own store/track (rollback by absence; previous image never opens it). Rejected: `portal-migrations/0002` (`openDatabase` `migrate` → `DB_TOO_NEW` on rollback, readiness `db=` part of `ready`). Would change: a portal.db tolerance change shipped first, which nothing in the repo plans.
2. **Backup of `guests.db` deferred to S-07** `[human-review]` (departs from the PRD's literal backup sentence). Why: one file-set change for guests and subscribers = one wrapper/regex/Pi-script sitting; loss costs re-inviting ≤ 10 people; § 17 restore note added now. Would change: owner wants guests backed up before S-07 → a usage.db-style opt-in backup phase in this slice.
3. **Identity by cookie name** (separate guest cookie). Chosen: keeps `callerFromCookieHeader` store-free; `hasSession` routes by name. Rejected: shared cookie + store lookup (caller would need a store read; guests counted as owner). Would change: a need for one person to hold both roles.
4. **`caller=guest` with EREs unchanged**: guest `request_error` counts in `portal_errors` (server faults); guest client errors counted nowhere. Would change: owner asking for a guest error threshold.
5. **Typed address always answers neutral „sent”; guest mail in `after()`** `[human-review]`. Why: no enumeration by reply or timing (PRD Access Control). Would change: owner preferring visible errors for guests.
6. **Per-guest buckets in `guests.db` (3/15 min, 10/24 h) + global guest ceiling (30/24 h); owner bucket in `portal.db` unchanged, OB-54 only for guest buckets** `[human-review]` numbers. Would change: owner fixing other numbers.
7. **Invite link = one-time invite token valid until invitation expiry (7 days); expiry derived at read time**. Would change: owner wanting „enter your address on /login” instead of a link in the invite.
8. **Guest on owner pages → redirect `/items`; on owner API routes → 403; proxy redirect as defence in depth; scan test `role-guard-scan.test.ts` modelled on `src/app/guard-action-scan.test.ts`.** Would change: nothing in the PRD.
9. **Six coarse phases** (store tdd; login/session tdd; role gate tdd; `/guests` view impl; E2E e2e; docs/ops impl). Would change: plan finding phases 2 and 3 cannot be tested apart.

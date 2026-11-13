---
change_id: owner-login-link
title: Logowanie właściciela linkiem z jednorazowym kodem; bez sesji tylko ekran logowania
status: archived
created: 2026-11-13
updated: 2026-11-13
archived_at: 2026-11-13T14:37:48Z
---

## Notes

Roadmap M-2, slice **S-01** (`context/foundation/roadmap.md` § Slices › S-01, Backlog Handoff row S-01). Outcome:
the owner logs in with a link carrying a one-time, short-lived code sent to an address set on the server; an
unauthenticated visitor sees only the login screen on any page; guessing attempts never give access.
PRD refs (`context/foundation/prd-v2.md`): FR-001 (link with a one-time code, whole portal behind login),
FR-013 (the login address is set only on the server, never in the portal), Access Control Changes (one account,
no registration, no roles, no public pages), Constraints › Wymagania jakościowe na granicy portalu (no content or
state without login; one-time, short-lived link; guessing gives nothing), Constraints › Kompatybilność danych
(forward-only schema the previous image tolerates).

### Roadmap claim vs repo now (checked 2026-11-13 on `feat/owner-login-link` at `bd96735`)

Production runs `bd96735` (F-01, F-02, portal-backup-watch, portal-proc-lookup shipped). The portal unit is
installed, never enabled on the server (runbook `deploy/README.md` § 16 is the maintainer's).

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| Prerequisite F-01 done; "link musi prowadzić do działającego adresu" | Code done; production portal `portal=not-enabled`; the DNS record now exists (owner input 2026-11-13), Caddy/UFW/enable steps of § 16 not done | S-01 ships inert, like F-01. The live login proof (mail arrives, link opens over HTTPS) is a `[human]` row after § 16 plus this slice's new server steps |
| Backlog Handoff: before the run, profile refresh (`--setup` §§ 2, 3, 6, 9) and `/10x-e2e-setup` | Both done 2026-11-13: profile `status: confirmed`, § 6 points at the kit; Playwright 1.65.0, seed `tests/e2e/seed.spec.ts`, `test-stack.md` § E2E says "S-01 adds a `setup` project and storageState" | None. The auth `setup` project and storageState are S-01's to add; `test-stack.md` § E2E is owned by `/10x-e2e-setup` (the plan records what changes, the skill's section is not hand-rewritten) |
| Outcome: "adres ustawiony na serwerze" | Only mail config is the six variables in `src/core/mail/smtp.ts` `readMailConfig` (`MAIL_TO` = the digest recipient, exactly one); no login-address variable exists | FR-013 separates the two: S-09 will move digest recipients into the portal, the login address stays server-only. A new server-side variable (name is a plan decision) instead of reusing `MAIL_TO` |
| Implicit: the portal can write the DB and send mail | `deploy/systemd/ai-digest-run.sh` `mode_portal`: "no lock and no secrets (it never touches the database)"; `PORTAL_FLAGS` has `--read-only`, no `-v …:/srv/ai-digest`, no `--env-file`. `Dockerfile` stage `portal-build` copies only `src/app` (no `src/core`), standalone output in `/app/portal` | The portal container needs the data root mounted read-write (SQLite WAL/shm), the SMTP variables and a session secret / public base URL. Which env file (the engine's `secrets.env` with `CLAUDE_CODE_OAUTH_TOKEN` and `YOUTUBE_API_KEY`, or a narrower portal-only file) is a plan decision; any root step (file creation, reinstall of `deploy/`) is a maintainer runbook step (§ 15/§ 16). `scripts/image-smoke.sh` `portal_flags` must stay equal to `PORTAL_FLAGS` (test-pinned) |
| Implicit: the portal uses the engine's DB code | `src/app/` imports nothing from `src/core` (AGENTS.md); `openDatabase` in `src/core/db/open.ts` runs `migrate`, which reads `migrations/*.sql` through `import.meta.url` at runtime | Next standalone file tracing must carry `better-sqlite3` (in Next's default `serverExternalPackages`) and the `.sql` files (`outputFileTracingIncludes` or equivalent) into `/app/portal`; research must prove it on the built standalone tree, not in dev |
| Data compatibility: forward-only schema the previous image tolerates | Migrations `0001`…`0008`; `migrate` throws `database version N is newer than the code` on an older image — known for 0006–0008 (rollback after the first post-deploy run makes every DB step exit 2; `context/archive/2026-11-12-source-health-and-blog-fixes/research.md`) | **New for S-01:** the portal is long-running and is restarted by every deploy, so if it opens the DB through `openDatabase` it applies migration 0009 seconds after the deploy, not at the next timer run. A rollback then breaks the engine immediately. Plan must decide who migrates (engine only vs portal too) and how the previous image behaves on v9 (see Production risks) |
| F-02 Outcome: "kopia … sprawdzona, zanim portal zacznie cokolwiek zapisywać" | F-02 code done; backup timers not enabled, restore drill not done (F-02 `[human]` 5.8–5.15); roadmap gates only S-04/S-06 on the drill; PRD narrows the rule to „wątki i podsumowania” | S-01's writes are disposable auth state (codes, sessions): losing them only forces a new login. Not gated on the drill (decision 4) |
| Portal routes all behind login | `src/app/api/health/route.ts` answers `ok` with no check; container health (`health_js` in `mode_portal`) and `scripts/portal-local.sh smoke` call it on loopback; Caddy answers `/api/health*` 404 publicly | `/api/health` stays unauthenticated on loopback (public 404 already); every other route checks the session. Smoke (`portal-local.sh`, `image-smoke.sh`) expects `GET /` to render `>AI Digest<` — after S-01 `/` without a session is the login screen, so the smoke assertions must still pass or be adjusted (the login screen also shows the mark/name) |
| Next.js "middleware" for the gate | Next 16.4.6: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` exists beside `middleware.md` | Research reads both; the deprecated one is not used (AGENTS.md Phase 2 rules) |
| Format/lint scope | `pnpm format:check` = `prettier --check src/app` | S-01 adds code outside `src/app` (`src/components/ui`, a `src/core` auth/store module) → F-01 follow-up #2 fires (widen the scope) |
| Shared components | No `src/components/` yet; kit's `Button` needs `class-variance-authority`, `radix-ui` (`Slot`) and `cn` (`@/lib/utils`: `clsx` + `tailwind-merge`) | First UI slice copies kit components into `src/components/ui/` (profile § 6) with `components.json`; new prod deps pass `minimumReleaseAge` and `scripts/audit-prod.sh` |
| Test plan risks for the slice | `context/foundation/test-plan.md` (2026-11-06) is phase-1 only: risks #1–#7, none about login, sessions or the portal boundary; #7 (secrets in logs/mail) applies to the login mail | The E2E rule "one spec per test-plan risk, risk id in the title" has no login risk id to cite. Plan names the risk from PRD "Wymagania jakościowe na granicy portalu" and records the gap; a `/10x-test-plan --refresh` is the maintainer's (Open) |

### Design kit binding (profile § 6)

Source: `designs/docs/SCREENS.md` § „Login `/login`” and the sketch `LoginSketch` in
`designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` (section id `login`).

**Conflict resolved: PRD wins on behaviour.** The kit specifies a password form (one password field,
`autocomplete=current-password`, „Zaloguj”, generic incorrect-password message). PRD FR-001/Access Control specify
a one-time-code link and no password (Socrates note in FR-001). The kit's own text agrees on everything else (no
username, registration, account selector, social auth, reset). F-01 follow-up #5 (`Trigger: S-01`) is closed by
this decision.

Reused from the kit (layout, components, copy keys):
- layout: single column `max-w-sm` (384 px), quiet page, `border-y py-8`; small `ReadingDeskMark`
  (`designs/src/components/reading-desk/` / `designs/public/reading-desk-mark.svg`, already in `public/`);
- components: `Button` (`designs/src/components/ui/button.tsx`), `Input` only if a field is kept
  (`designs/src/components/ui/input.tsx`), `EmptyState` / `LoadingState` patterns from `primitives.tsx` where they fit;
- copy keys: heading „Wróć do czytelni”, subtitle „AI Digest · dostęp prywatny”; pending-button pattern
  („…” label, disabled until the request settles); error below the control with `role="alert"` and
  `aria-describedby`; visible focus; "restore only a validated local return path after success";
  "authentication belongs on the server; secret never in logs or client bundles";
- tokens: `src/app/globals.css` (already the kit's); no raw hex.

DESIGN-GAPs (kit has no view or copy; never invented — each gets a `DESIGN-GAP` comment in code and stays listed here):
1. the request control: button copy that asks for a login link (replaces „Zaloguj” / the password field);
2. the "link sent, check your mailbox" confirmation state (must not reveal the address);
3. the link-landing states: link expired, link already used, link invalid (one generic message is acceptable);
4. the too-many-requests / throttled state;
5. the login-link e-mail itself: `designs/email/` has digest, team-share and forward templates only — subject,
   body and the HTML shell of the login mail are a gap (the existing `src/core/mail/compose.ts` 640 px inline-style
   shell is the nearest pattern);
6. logout control and its placement (the `TopNav` has no account/logout element).
The plan picks the minimal neutral wording for 1–6 and marks each; the maintainer may supply copy later.

Kit deviation (visual gate 2026-11-13, `456b286`): the kit's own `Button` breaks `designs/DESIGN.md` („Focus: 2px
accent outline, 3px offset”; focus outlines must not animate): under Tailwind 4 `outline-none` leaves
`--tw-outline-style: none`, so no ring shows, and `transition-colors` fades `outline-color` in over 120 ms. The copy in
`src/components/ui/button.tsx` adds `focus-visible:outline-solid focus-visible:transition-none` and says so in its
header; `designs/` is untouched (the designer may fix the kit the same way).

### Migration expected?

**Yes**, `src/core/db/migrations/0009_<name>.sql` (profile § 4: forward-only, one transaction per file, numbered
without gaps). New tables only (login codes or tokens stored hashed, with expiry, used-at and attempt/throttle
data; sessions stored hashed with expiry) — no existing table altered, so no populated-table proof test is required
by the rule, but the plan proves 0001–0008 data survives 0009 (FR-016) and states the rollback behaviour. Access
only through a new `src/core/db/` store (AGENTS.md Database access); short transactions, never across an await;
`SQLITE_BUSY` is a visible state, not a crash.

### Production risks

1. **First portal write to the production DB.** Until now only the engine (timer runs, one at a time under the run
   lock) writes `data/ai-digest.db`; the portal would write while a run may hold a write transaction. Risks:
   `SQLITE_BUSY` on login during a run (must be a visible "try again" state, never a 500 that hides the cause),
   a long portal transaction stalling an engine step, WAL/shm files created with a different owner (the portal
   container must run as the engine's uid 1000 and mount the same root). Backup (`VACUUM INTO`, read-only) runs at
   03:30 — it must not see a half-written portal transaction (WAL guarantees it; research confirms).
2. **Migration timing and rollback.** If the portal migrates on start, 0009 lands right after the deploy restart.
   `scripts/prod-deploy.sh rollback` to `bd96735` would then make every engine step exit 2
   (`database version 9 is newer than the code (8 migrations)`) and the previous image's portal would refuse to
   start. Options for the plan: make the previous-image tolerance real (not possible retroactively for `bd96735`),
   have only the engine migrate and the portal refuse a lower version, or accept and document the rollback step
   (restore the backup / drop-only migration) in the runbook. Rollback safety is a PRD constraint.
3. **First mail sent by the portal.** The login link goes through the same SMTP account as the digest
   (`readMailConfig`/`createTransport`). Risks: the link or code leaking into logs, the journal or an error mail
   (`notify-failure` captures the portal journal on a failure: the code must never be printed — test-plan risk #7);
   a public endpoint that sends mail on demand (mail-bombing the owner, exhausting the SMTP account's quota or
   reputation shared with the Friday digest) → server-side throttle of link requests, stored in the DB; never
   revealing whether a request sent anything beyond a fixed message.
4. **Public attack surface.** First endpoint on the public address that does work. Guessing: code entropy, hashed
   storage, single use, short expiry, constant-time comparison, attempt limits. Session: `HttpOnly`, `Secure`,
   `SameSite`, server-side expiry and logout; the cookie must work behind Caddy (HTTPS terminated there, plain HTTP
   to `127.0.0.1:3100`). Link base URL from server config, never from the request `Host` header (host-header
   injection would mail a link to an attacker's domain). No content or state without a session, also for RSC/
   prefetch payloads and `/_next` data routes; `/api/health` stays loopback-only (Caddy 404 publicly).
5. **Secrets reach a long-running, internet-facing container for the first time.** Today `mode_portal` passes no
   secrets. Giving it the engine's whole `secrets.env` would expose `CLAUDE_CODE_OAUTH_TOKEN` and
   `YOUTUBE_API_KEY` to the public process; the plan decides a narrower file (maintainer step) or justifies reuse.
6. **Shipping is inert.** The portal unit is not enabled on the server (runbook § 16 is the maintainer's), so a
   merge + deploy of S-01 changes nothing live except migration 0009 being applied by the engine's next timer run
   (if the engine migrates). The live proof is `[human]` rows: § 16 steps, the new portal env file, first login
   mail received, link works once, second use refused.

### Follow-ups whose `Trigger:` this slice meets

`Trigger: S-01` lines exist only in `context/archive/2026-11-12-portal-walking-skeleton/follow-ups/review-fixes.md`.
Older `Trigger: S-0x` lines in archives dated 2026-11-07…11 are **M-1 slice IDs** (other slices), not this one.

| Follow-up | Trigger | Take |
|---|---|---|
| F-01 #1: no browser test; set up Playwright and add the first browser-level risk of the login flow | S-01 planning | Setup half done (`/10x-e2e-setup` 2026-11-13). **In scope:** the login-flow E2E (unauthenticated redirect to `/login`, link login, link reuse refused) with the auth `setup` project and storageState |
| F-01 #5: kit `/login` is a password form; PRD says one-time link | S-01 | **Resolved here** (Design kit binding: PRD wins on behaviour; kit layout/copy reused; gaps listed) |
| F-01 #8: `next.config.ts` image optimiser on with defaults; set `images: { unoptimized: true }` | S-01 (first view behind login) | **In scope:** one-line config, smaller public surface; smoke proves nothing else breaks |
| F-01 #2: `format:check` covers `src/app` only | the first portal code outside `src/app` | **In scope** (S-01 adds `src/components/ui`, a `src/core` auth module): widen `format:check` and the gate step (`scripts/ci-local/gate.sh`, `.github/workflows/ci.yml` change together) to the new portal paths, not the whole engine |
| F-01 #6: deploy restarts only an `active` portal | the portal enabled on the server | Not triggered (portal not enabled) — note only |
| F-01 #7: `portal-local.sh` smoke reuse accepts a stale server | next change to `scripts/portal-local.sh` or profile § 2/§ 3 | **In scope only if** the plan edits `portal-local.sh` (likely, if the smoke's `GET /` assertion changes for the login screen); then fix in the same edit |
| portal-backup-watch #1: check-alarm mail intro is digest-oriented | first portal/backup alarm mail, or next edit of `notify-failure` | Not triggered unless the plan edits `notify-failure` (it should not) |
| `2026-11-11-audit-fixes-batch` (re-deferred engine identity) | S-02 | Not this slice |
| F-02 #1: never-enabled backup timer is silent | S-04 or S-06 planning | Not this slice |

## Autonomous decisions

1. **Next step `/10x-research`, not the skill's default `/10x-plan`.** Chosen: the step prompt fixes it, and the
   slice crosses `src/app` (gate, views), `src/core/db` (migration, store), `src/core/mail`, `Dockerfile`
   (portal stage copying `src/core`), `deploy/systemd/ai-digest-run.sh` (`mode_portal`, `PORTAL_FLAGS`),
   `scripts/image-smoke.sh`, `scripts/portal-local.sh`, Playwright and the runbook. Rejected: `/10x-plan` (plans
   without a code map), `/10x-frame` (scope is clear). Would change: nothing within this run; the orchestrator
   fixes the sequence.
2. **Title from the roadmap outcome**, no intent string was passed. Rejected: the mechanical "Owner login link".
   Would change: an owner-supplied intent.
3. **Kit vs PRD: PRD wins on behaviour, kit wins on layout, components and copy it does have.** Chosen because the
   PRD's Socratic note explicitly replaced the password model (a guessable password on a public address exposes
   SMTP and the subscription), and the profile § 6 makes the kit authoritative only for look and copy. Rejected:
   (a) build the password form (contradicts FR-001); (b) invent a full new login design (violates § 6). Gaps are
   listed, not invented. Would change: the maintainer supplying login-link copy/screens in the kit (then the gaps
   close with their copy), or a PRD change back to a password.
4. **S-01 is not gated on F-02's restore drill.** Chosen: the roadmap gates only S-04/S-06 on row 5.14, the PRD
   narrows "before writing" to threads and summaries, and S-01's rows are disposable (a lost session means a new
   login). Rejected: blocking S-01 until the maintainer's § 17 drill. Would change: the plan storing anything not
   disposable (e.g. user preferences, an audit log the owner wants kept) in this slice.
5. **Migration expected (0009, new tables only).** Chosen: one-time codes and sessions must survive a portal
   restart and be single-use across processes; in-memory state would let a restart resurrect or lose codes and
   cannot throttle across restarts. Rejected: stateless signed tokens only (cannot enforce single use without a
   store), in-memory store. Would change: research showing a stateless design that still enforces single use and
   throttling (none known).
6. **The login address is a new server-side variable, not `MAIL_TO`.** Chosen: FR-013 makes digest recipients
   portal-editable later (S-09) while the login address must stay server-only; coupling them would let S-09 lock
   the owner out. Rejected: reuse `MAIL_TO`. Would change: the plan defaulting the new variable to `MAIL_TO` when
   unset (acceptable only if S-09 is designed to never write the server variable — a plan-level choice to record).
7. **Production risks recorded, decisions deferred to research/plan** (who migrates, which env file, throttle
   limits, session lifetime). Chosen: they need code reading (`mode_portal`, standalone tracing, `migrate`) this
   step does not do. Would change: nothing; `/10x-research` must answer each.
8. **No roadmap status edit in this step.** `/10x-new` does not change roadmap status; S-01 stays `proposed` until
   `/10x-archive`. Would change: an orchestrator rule to mark slices in progress.

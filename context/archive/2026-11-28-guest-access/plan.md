# guest-access Implementation Plan

## Overview

Slice S-02 of milestone M-3 (`context/foundation/roadmap.md` `### S-02`, PRD v4 FR-021, FR-022, FR-029, FR-015). The
owner invites a guest by e-mail address on a new owner page `/guests`, disables, enables and removes them; the guest
activates access with the first link (the invitation, or a login link typed for their address), logs in and browses
the item list and item pages. Sources, settings, the dashboard (runs, manual run, usage), digest addresses, chat and
the team summary stay owner-only and refuse a guest **at the server**. Guest chat in own threads is S-03
`guest-chat-pool`, out of scope.

Every owner function keeps working as today (FR-029): the empty login field mails the owner exactly as now, the owner
cookie, `portal.db` and its track are unchanged. Guest state lives in a new optional store `<engineRoot>/data/guests.db`
the previous image never opens (rollback by absence).

## Current State Analysis

From `research.md` (a)–(f) and `change.md` § Claims, verified on `feat/guest-access` at `f328da7`:

- One owner, no role anywhere. `src/core/db/portal-auth.ts` (`login_tokens`, `sessions`, `login_requests`) has no
  person column; `findSession` / `src/core/portal/login.ts` `hasSession` return a boolean; `src/app/session.ts`
  `requireSession` returns only the cookie. `requestLoginLink` always mails `readPortalConfig` `loginEmail`;
  `LINK_LIMITS` (3 / 15 min, 10 / 24 h) is one global throttle; `issueLoginToken` voids every unused token.
- `portal.db` cannot carry guests: a `portal-migrations/0002` makes the previous image throw `DB_TOO_NEW` in
  `openPortalDb` → owner locked out after a rollback, readiness `db=DB_TOO_NEW` (image-attributable in
  `scripts/prod-verify.sh`). It is also disposable and not backed up.
- Entry points that check only „a live session”: 6 pages (`src/app/page.tsx`, `items/page.tsx`, `items/[id]/page.tsx`,
  `items/[id]/share/page.tsx`, `settings/page.tsx`, `sources/page.tsx`), 4 routes (`api/items/[id]/chat`,
  `api/items/[id]/share`, `api/settings/preview`, `api/manual-run`, inline `readSessionCookie` + `hasSession`), 19
  owner Server Actions plus `logout` (`src/app/dashboard/manual-actions.ts`, `items/[id]/chat/actions.ts`,
  `items/[id]/share/actions.ts`, `settings/actions.ts`, `sources/actions.ts`, `src/app/logout.ts`).
- `src/proxy.ts` `proxy` calls `hasSession` once per request; `/login` for a signed-in caller → `/`.
- `src/core/portal/caller.ts` `callerFromCookieHeader` classes any session cookie as `owner` (store-free by design);
  `client-error.ts` `CAPS = {anon: 20, owner: 60}` and `flushClientErrorDrops` loop over two classes.
- `src/components/reading-desk/nav.ts` `NAV_LINKS` is static; `AppShell` renders it outside each page's Suspense.
- `src/app/login/login-form.tsx` `LoginForm` has no address field (hidden `next` only).
- `src/app/guard-action-scan.test.ts` is the scan-test pattern (readdir over `src/app`, regex, minimum hit count).
- The Signal kit has no guest, invitation, role or address-field view (DESIGN-GAPs 1–5 of `change.md`).
- `deploy/ops/ad-ops-root` `cmd_runs` filters `portal:` lines by a word alternation (`login_link`, `login_confirm`, …,
  `plan_db=`); a new word is dropped from `ssh ad-ops runs` until it is added and `deploy/` reinstalled.
- No lessons file exists in the foundation folder (nothing to apply).

## Desired End State

- `/guests` (owner only, in the owner nav as „Goście”): the list of guests with state „zaproszony / aktywny / wygasło /
  wyłączony”, activation and last login, a short login history, an invite form, „Wyłącz”/„Włącz”, „Wyślij ponownie” for
  invited/expired, „Usuń” through `ConfirmDelete`.
- The invitation mail carries a one-time link valid for 7 days; opening it and confirming „Zaloguj” activates the guest
  and opens a guest session. Later the guest types their address on `/login` and gets a 15-minute link.
- A guest sees the nav with „Materiały” only (plus the theme switch and „Wyloguj”), the item list and the item page
  without the chat pane. `/`, `/sources`, `/settings`, `/guests`, `/items/<id>/share` redirect a guest to `/items`;
  every owner Server Action refuses a guest; the four owner API routes answer a guest 403.
- `src/app/role-guard-scan.test.ts` fails on any page, route or `"use server"` export that is neither owner-guarded
  nor on its explicit reader/open allowlist.
- No guest address in any journal line, CLI journal-bound line, commit or fixture copied from production; the login
  form answers a typed address with the same neutral reply whatever it matches, and the guest mail work runs in
  `after()`.
- CLI twin: `pnpm run guests list | invite <address> | reinvite <id> | disable <id> | enable <id> | remove <id>` over
  the same `src/core/guests/operations.ts` (FR-015).
- The owner's login, nav, every view, the E2E suite and the journal words the wrapper, `ad-ops-root` and
  `deploy/engine-line-fixtures.ts` parse are unchanged; a rollback to `49cbffa` leaves the owner working and guests on
  the login page.

### Key Discoveries:

- `src/core/db/settings.ts` / `plan.ts` / `usage.ts`: the optional-store pattern (path from `engineRoot(env)`, one
  cached handle per path, `close*Dbs()`, created by the first writer, readers answer „absent”); proof tests
  `settings.test.ts`, `plan.test.ts`.
- `src/core/db/open.ts` `openDatabase` sets `foreign_keys = ON` → `ON DELETE CASCADE` works for remove.
- The `fault` ERE matches `(login_link|login_confirm|session_check|logout) db error`: guest store faults on these paths
  must use the same words (they are then counted in `faults=`), and new fields go **after** `result=` only.
- Next `after()` is usable in Server Functions (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`).
- `src/core/mail/recipients.ts` `parseRecipients` holds the project's address rules (reuse for normalisation).
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`: owner client-error EREs require `caller=owner( |$)`, `requestAnon`
  `caller=anon( |$)` — a `caller=guest` word needs no ERE change.

## What We're NOT Doing

- Guest chat, guest threads, the guest pool and self-only share (S-03 `guest-chat-pool`). The chat pane is hidden for a
  guest and every chat/share entry refuses a guest.
- Backing up `guests.db` (deferred to S-07 with the subscriber store; `[human-review]` decision, `[human]` row 7.7,
  follow-up `Trigger: S-07`).
- Any `portal-migrations/0002`, any change to the owner cookie, `portal.db`, `LINK_LIMITS` or the owner's throttle
  (OB-54 stays open for the owner).
- A readiness line for `guests.db` (a guest-store fault must never enter `ready`; faults show through the existing
  `login_link|login_confirm|session_check|logout db error` words).
- A guest error threshold in the daily alarm (guest `request_error` counts in `portal_errors` as a server fault;
  guest client errors are counted nowhere, like anon).
- Self-registration, „chcę testować” (S-07), a role holder with both roles.
- Changing `landingRewrite`, `private, no-store` or `itemRouteDecision` (follow-up `2026-11-24-landing-gates` F3 stays
  unfired).

## Implementation Approach

Seven coarse phases, each green on its own. Phase 1 is the migration with its store (`tdd`). Phase 2 the guest
operations, the invitation mail and the CLI (`tdd`). Phase 3 the core of guest login and the caller class (`tdd`, full
E2E for the confirm edit). Phase 4 the role gate on every page, route and action plus the proxy, with the role-guard
scan test leading (`tdd`, full E2E). Phase 5 the guest login door, the role-aware nav and the chat-less item page
(`tdd`, full E2E). Phase 6 is the owner `/guests` view, its actions and journal word, the `ad-ops-root` word and the
docs/ops seam sweep (`impl`, the last impl phase). Phase 7 is the browser-level guest path (`e2e`, last). AGENTS.md is
updated in each phase that adds a surface; Phase 6 sweeps. (Plan-review F1 split the former Phase 4.)

## Critical Implementation Details

- **Identity by cookie name.** Guest sessions use `ai_digest_guest` / `__Host-ai_digest_guest` (beside
  `sessionCookieName`'s `ai_digest_session` / `__Host-ai_digest_session`). `sessionRole` reads the owner cookie first
  (owner wins when both exist), then the guest cookie; every fault → `null` (fail closed), logged as
  `session_check db error`. `callerFromCookieHeader` stays store-free.
- **Owner path byte-for-byte.** An empty address field runs today's `requestLoginLink` unchanged (same result words,
  same `ERRORS` copy, same synchronous reply). Only a typed address takes the new path: the Server Action schedules the
  work with `after()` and returns `sent` at once; the work then resolves owner address → owner path (owner bucket),
  eligible guest → guest bucket + mail, anything else → nothing stored, nothing sent.
- **Confirm order.** `confirmLoginLink` tries `portal.db` `consumeLoginToken` first, then the guest store; the store
  that consumed the token decides which cookie `confirmLogin` sets. A guest consume is one `immediate` transaction:
  token valid and unused, guest `active` or `invited` and not expired (→ `active`, `activated_at`), session row,
  `last_login_at`, one login-log row.
- **Disable is immediate**: the same transaction deletes the guest's sessions and voids their tokens.
- **Journal words** (fixed words and counts only, never an address, never an id that is an address):
  `portal: login_link result=<word> role=<owner|guest|none>` and `portal: login_confirm result=<word>
  role=<owner|guest|none>` (` role=` after `result=`; empty-field owner lines keep today's exact text — `role=` is added
  only on the typed-address and guest paths, so every owner line seen today stays byte-equal);
  `portal: guest_admin=<invite|reinvite|disable|enable|remove> result=<ok|sent|failed|refused|cap|busy>[ reason=<w>][
  smtp=<code>]`; `caller=guest` on `request_error` and `client_error`.
- **Proxy redirect is defence in depth**; the per-entry guards are the real gate (Server Actions POST to page paths).

## Phase 1: Guest store and its track

Driver: tdd
Driver why: the store is absent and temp-file rows (absent, first write, too new, state derivation, cascade) can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (new track); **`deploy/` affected: no**. No rendered UI, no route. Migration plus its
store only (contract: a migration never rides with more than its readers).

### Changes Required:

#### 1. The track

**File**: `src/core/db/guests-migrations/0001_guests.sql` (new)

**Intent**: an own forward-only track so the previous image never opens the file; created by the first writer.

**Contract**: `CREATE TABLE IF NOT EXISTS` for `guests(id INTEGER PRIMARY KEY, address TEXT NOT NULL UNIQUE,
state TEXT NOT NULL CHECK (state IN ('invited','active','disabled')), invited_at, invite_expires_at, activated_at,
last_login_at, disabled_at)`, `guest_tokens(token_hash TEXT PRIMARY KEY, guest_id REFERENCES guests ON DELETE CASCADE,
kind CHECK (kind IN ('invite','login')), created_at, expires_at, used_at)`, `guest_sessions(token_hash PRIMARY KEY,
guest_id REFERENCES guests ON DELETE CASCADE, created_at, expires_at)`, `guest_link_requests(id, guest_id REFERENCES
guests ON DELETE CASCADE, at)`, `guest_logins(id, guest_id REFERENCES guests ON DELETE CASCADE, at)`; indexes on the
foreign keys. Times ISO UTC text; header comment as in `usage` / `plan` 0001 (fixed words only, IF NOT EXISTS because
two first writers can both apply it). „Expired” is not a stored state: `invited` and `now > invite_expires_at`.

#### 2. The store

**File**: `src/core/db/guests.ts` (new), test `src/core/db/guests.test.ts` (new)

**Intent**: every guest table operation behind one module with the `settings.ts` handle discipline.

**Contract**: `guestsMigrationsDir`, `guestsDbPath(env)` (`join(engineRoot(env), "data", "guests.db")`, null without a
root), `closeGuestsDbs()`; reads answer `absent` and create nothing; writers create the file. Functions (names may
adapt, shape may not): `listGuests(db, now)` → rows with derived `status: "invited" | "active" | "expired" |
"disabled"` and the last 20 logins; `insertGuest`, `replaceInvite` (new invite token + expiry, voids the guest's unused
tokens), `setDisabled` (deletes sessions, voids tokens), `setEnabled` (→ `active` when `activated_at` is set, else
`invited` with its expiry), `deleteGuest` (cascade); `findGuestByAddress`; `recordGuestLinkRequest` /
`guestLinkAllowed(db, guestId, now)` (per guest 3 / 15 min and 10 / 24 h, global guest ceiling 30 / 24 h, named
constants `GUEST_LINK_LIMITS`, counted only when a mail was issued — OB-54 for guest buckets); `issueGuestLoginToken`
(15 min, voids only that guest's unused tokens); `consumeGuestToken(db, hash, now)` (the confirm transaction of
§ Critical Implementation Details, login log pruned to the newest 20 per guest); `findGuestSession(db, hash, now)` →
guest id or null (joined to `state = 'active'`); `deleteGuestSession`; `pruneGuests` (expired tokens, sessions, link
requests older than 24 h). `GUEST_CAP = 10` (all rows, any state), `INVITE_TTL_DAYS = 7`.

#### 3. Image, seed, docs

**File**: `next.config.ts`, `scripts/image-smoke.sh`, `AGENTS.md`

**Intent**: ship the track in the portal bundle and image (the E2E seed change moved to Phase 7, plan-review F3).

**Contract**: `"src/core/db/guests-migrations/*.sql"` in `outputFileTracingIncludes["/*"]`; an image-smoke twin
printing `PASS: guests track in the image`;
AGENTS.md gains a „Guest access (`guest-access`)” bullet naming `data/guests.db` (own forward-only track, created by
the first write, readers answer absent, not backed up until S-07, a separate file so the previous image never opens
it) and the `next.config.ts` track sentence names `guests-migrations`.

### Success Criteria:

#### Automated Verification:

- `guests.test.ts`: absent file → reader creates nothing; first write creates it at `user_version 1` with the track
  equal to `["0001_guests.sql"]`; re-apply at `user_version 0` is a no-op; `user_version 2` → unavailable for the reader
- `guests.test.ts`: derived status invited / expired (at `invite_expires_at` ±1 ms) / active / disabled; enable returns
  to active or invited; remove cascades tokens, sessions, requests, logins; UNIQUE address and CHECKs refuse bad rows
- `guests.test.ts`: per-guest and global link limits at each bound; a request without an issued mail is not counted;
  issuing a token voids only that guest's tokens (another guest's token still consumes)
- `guests.test.ts`: consume activates an invited guest once, refuses used/expired/disabled/removed tokens and an
  expired invitation, writes one login row and keeps the newest 20; disable kills the session at once
- Deliberate breaks (drop `ON DELETE CASCADE`; `>=` at the invitation expiry bound; void every guest's tokens on issue)
  each turn a named row red, restored; meta-check recorded in handoff §3
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the guests track line, twin of `PASS: plan track in the image` seen in `scripts/ci-local.sh --log bc78fb76fa88f51702b5951e198ab21715f42dc0 image` — regex `^PASS: guests track in the image$` in the merge sha's image log

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Guest operations, invitation mail and the CLI

Driver: tdd
Driver why: the operations, the mail composer and the CLI are absent and temp-root rows with an in-process SMTP server can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes**; **`deploy/` affected: no**. No rendered UI, no route. The one set of operations the
portal (Phase 6) and the CLI call (FR-015).

### Changes Required:

#### 1. Operations

**File**: `src/core/guests/operations.ts` (new), test `src/core/guests/operations.test.ts` (new)

**Intent**: invite, re-invite, disable, enable, remove and list as the only entry for both surfaces.

**Contract**: `inviteGuest(env, address, deps)` → `{result: "sent" | "failed" | "refused" | "cap" | "busy", reason?,
smtp?, guestId?}` (normalise with the `parseRecipients` rules: one address, trimmed, lowercased, no CR/LF/NUL, length
cap; the owner's own address → `refused reason=owner`; an existing guest → `refused reason=exists`; over `GUEST_CAP` →
`cap`; the row is stored before the mail; a failed send keeps the row as invited and answers `failed` so the owner can
re-invite); `reinviteGuest(env, id, deps)` (invited or expired only); `disableGuest`, `enableGuest`, `removeGuest`
(`refused reason=not_found|state`); `listGuestsView(env, now)` never throws (`absent | ok | busy | unavailable`).
Store faults map to `busy` (SQLITE_BUSY) or `failed`; no operation logs an address. Mail goes through an injected
transport (the portal's `createTransport` pattern of `src/core/portal/login.ts`); the invite link is
`<PORTAL_PUBLIC_URL>/login/verify?token=<token>`.

#### 2. Invitation mail

**File**: `src/core/mail/invite-mail.ts` (new), test beside it

**Intent**: the Polish invitation (DESIGN-GAP 3), pattern `composeLoginMail`.

**Contract**: `composeInviteMail({link, expiresAt})` → `{subject, text, html}`; subject „AI Digest — zaproszenie”;
text says who invites (the owner's portal, no owner address), what the guest can do (read materials), that the link
works once and until `<Warsaw date>`, and that later logins go through the address on `/login`; HTML through
`htmlShell`. A `DESIGN-GAP` comment names the proposed copy.

#### 3. CLI

**File**: `src/core/run-guests.ts` (new), test `src/core/run-guests.test.ts`, `src/core/cli.ts` (lazy import),
`package.json` script `guests`

**Intent**: the emergency twin, mainly for disable/remove without the portal.

**Contract**: `pnpm run guests list | invite <address> | reinvite <id> | disable <id> | enable <id> | remove <id>`;
`list` prints one line per guest `guest id=<n> status=<w> activated=<date|-> last_login=<date|->` followed by the
address (operator stdout only; the CLI is never run by a unit, so this is not a journal line — `[human-review]`);
every other line prints the id and fixed words only (`guests: invite result=sent id=<n>`). `invite`/`reinvite` need
`PORTAL_PUBLIC_URL` and the six SMTP variables from the process environment (missing → exit 2 naming the variable,
never its value). Exit 0 ok, 1 refused/failed/cap, 2 usage, configuration, busy store or open failure. Same root rules
as `fetch` (`AI_DIGEST_ROOT`, set but empty refused). `disable`/`enable`/`remove`/`list` need no mail variable (the
emergency use); runbook § 16 (Phase 6) names the server invocation of `invite` with `portal.env`.

#### 4. Docs

**File**: `AGENTS.md`

**Contract**: Commands gains the `pnpm run guests …` entry with its exit codes; the guest bullet names
`src/core/guests/operations.ts` and `src/core/mail/invite-mail.ts`.

### Success Criteria:

#### Automated Verification:

- `operations.test.ts`: invite stores one row and sends one mail to that address with a working token; owner address,
  duplicate, malformed (CR/LF, two addresses, too long) refused; the 11th guest → `cap`; failed send keeps the row and
  answers `failed` with the SMTP code; re-invite replaces token and expiry and only for invited/expired; disable /
  enable / remove state rules; busy store → `busy`
- `invite-mail.test.ts`: subject, link, Warsaw expiry date, no owner address, HTML escaped
- `run-guests.test.ts`: each subcommand's line and exit code over a temporary root and an in-process `smtp-server`;
  missing `PORTAL_PUBLIC_URL` → exit 2 naming it; only `list` prints an address (grep of every other captured line for
  `@` is empty)
- Deliberate breaks (skip the cap check; let `invite` log the address; send before storing the row) each turn a named
  row red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Guest login core and the caller class

Driver: tdd
Driver why: address routing, guest confirm, `sessionRole` and the `guest` caller class are absent and pure or temp-root rows can fail first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (portal); **`deploy/` affected: no** (EREs unchanged, seam rows only). Core plus the one
portal edit the new confirm shape forces: `src/app/login/actions.ts` `confirmLogin` keeps today's owner cookie for
`role=owner` and answers `invalid` for `role=guest` until Phase 5 wires the guest cookie (so the phase typechecks and a
guest token can never land in the owner cookie). That touches the `/login/verify` Server Action, hence full E2E
(plan-review F3). The rest of the portal wiring is Phases 4–5.

### Changes Required:

#### 1. Link request by address

**File**: `src/core/portal/login.ts`, `src/core/portal/login.test.ts`

**Intent**: a typed address reaches the owner bucket, a guest bucket, or nothing — with one log line and no address.

**Contract**: `requestLoginLink(env, {next})` unchanged for the empty field (every existing test row byte-equal).
New `requestLinkForAddress(env, {next, address}, deps)` → internal `{result, role}` for the log only: owner address →
today's owner path (owner bucket in `portal.db`) and line `portal: login_link result=<w> role=owner`; eligible guest
(`active`, or `invited` not expired) under `guestLinkAllowed` → `issueGuestLoginToken` + `composeLoginMail` to that
address, line `result=sent|failed role=guest`; throttled guest → `result=throttled role=guest`; unknown, disabled,
expired, malformed → `result=ignored role=none`, nothing stored, nothing sent; guest store fault →
`login_link db error` (existing fault word). The caller never sees `result`. A failed guest send logs
`login_link send failed` with the `code=`/`response=`/`command=` detail only and **no `tail`** (an SMTP reply can echo
the recipient in a form the redactor misses; plan-review F4); the owner path keeps today's tail.

#### 2. Confirm and session role

**File**: `src/core/portal/login.ts`, `src/core/portal/config.ts`, tests

**Intent**: one confirm for both stores and one role resolver for every check path.

**Contract**: `guestCookieName(secure)` in `config.ts`; `confirmLoginLink` → `{result, role: "owner" | "guest" | null,
token?}` (owner store first, then guest store); owner lines stay `portal: login_confirm result=<w>` exactly as today,
guest lines add ` role=guest`; `sessionRole(env, {owner?: string, guest?: string}, deps)` → `"owner" | "guest" |
null`, fail closed with `session_check db error`; `endGuestSession`; `hasSession` stays (owner only) for any caller
not yet migrated. Guest sessions live `GUEST_SESSION_DAYS = 30` (today's `SESSION_DAYS`, a named constant in
`src/core/db/guests.ts`, `[human]` numbers row 7.5; plan-review F6). Lines for a token neither store knows keep today's
`portal: login_confirm result=invalid` text (no `role=`).

#### 3. Caller class

**File**: `src/core/portal/caller.ts`, `request-error.ts`, `client-error.ts`, `src/core/portal/journal-seam.test.ts`,
`caller.test.ts`, `src/core/portal/instrumentation.test.ts`

**Intent**: a guest's errors never count as the owner's.

**Contract**: `callerFromCookieHeader` → `"owner" | "guest" | "anon"` (owner cookie wins); `logRequestError` writes
`caller=guest`; `Caller` gains `guest`, `CAPS.guest = 30`, `flushClientErrorDrops` loops over three classes. Seam rows:
a guest `request_error` line matches `requestError` and not `requestAnon`; guest `client_error`, `capped`, `refused`,
`dropped`, `thumb` lines match none of the owner or anon EREs. `deploy/engine-line-fixtures.ts` unchanged.

#### 4. Docs

**File**: `AGENTS.md` — the guest bullet names the cookie names, `sessionRole`, the `role=` field and `caller=guest`.

### Success Criteria:

#### Automated Verification:

- `login.test.ts`: every existing row unchanged; owner address typed → owner bucket and owner mail; eligible guest →
  one mail to that address, guest bucket counted, owner bucket untouched; unknown / disabled / expired / malformed →
  no row in either store, no mail, `result=ignored role=none`; throttled guest → no mail; no captured line contains `@`
- `login.test.ts`: confirm consumes an owner token → `role=owner` with today's line text; a guest token → `role=guest`,
  invited guest activated; a guest token never opens an owner session; `sessionRole` owner wins over guest, disabled
  guest → null, store fault → null with `session_check db error`; a guest SMTP refusal whose reply echoes the address
  (any case) logs no `@`; `confirmLogin` answers `invalid` for `role=guest` and sets the owner cookie as today
- `caller.test.ts`, `instrumentation.test.ts`, client-error route test: guest class, cap 30, flush over three classes
- `journal-seam.test.ts`: new guest rows as above; every existing row unchanged
- Deliberate breaks (guest store tried before the owner store; `caller` returning `owner` for the guest cookie; a
  guest request counted in `login_requests`) each turn a named row red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 (`auth.setup.ts` confirms
  through the changed `confirmLogin`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Role gate on every entry point

Driver: tdd
Driver why: the role-guard scan test can fail first on every unguarded owner entry, then each guard turns it green.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes**; **`deploy/` affected: no**. Routes and pages: every owner page, the four API routes,
`logout`, the proxy. No rendered change for the owner; a guest cannot log in yet (Phase 3 `confirmLogin` refuses a
`guest` role until Phase 5), so guest behaviour is proven by unit rows over a temporary `guests.db` holding a live guest
session. Split from the former wide Phase 4 by plan-review F1 (guards + scan + proxy here; login door, nav and item page
in Phase 5).

### Changes Required:

#### 1. Guards

**File**: `src/app/session.ts`, every file of the inventory in § Current State Analysis, the five `actions.test.ts`
files and the route tests

**Intent**: one owner guard and one reader guard; a guest never reaches an owner operation.

**Contract**: `requireOwner()` (no session → `/login` as today; guest → `redirect("/items")`, which in a Server Action
is a refusal before the operation) and `requireReader()` → `{role, cookie}`, both over Phase 3 `sessionRole`;
`requireSession` is removed (a leftover is a compile error). `routeSession(required: "owner" | "reader")` → session or a
`Response` (401 without a session as today, 403 `{"error":"forbidden"}` for a guest on an owner route). Owner:
`page.tsx`, `items/[id]/share/page.tsx`, `settings/page.tsx`, `sources/page.tsx`, all 19 actions, the four routes.
Reader: `items/page.tsx`, `items/[id]/page.tsx`, `logout` (`requireReader()` first; ends and clears whichever of the two
cookies exist). Existing mocks of `@/app/session` move to `requireOwner`.

#### 2. Scan test

**File**: `src/app/role-guard-scan.test.ts` (new), modelled on `src/app/guard-action-scan.test.ts`

**Intent**: a missed owner entry fails the suite, today and for every later slice.

**Contract** (plan-review F2: the scan must fail on every shape a new entry point can take, not only today's):
(1) walks every `.ts`/`.tsx`/`.js`/`.jsx` under `src/` (not only `src/app`; tests excluded); a `"use server"` /
`'use server'` directive anywhere but the first statement of a file (an inline Server Action in a function body) is
reported; (2) in a file-level `"use server"` file every export must be `export async function <name>(` — any other
export form (`export const`, `export { … }`, `export default`, a re-export) is reported; each such function has
`await requireOwner()` as its first statement unless in `READER_OK` (`logout`: `await requireReader()` first) or
`OPEN_OK` (`requestLink`, `confirmLogin`); (3) every `page.(tsx|ts|jsx|js|mdx)` under `src/app` calls `requireOwner()`
in its default export before any other `await` except `connection()`, unless in `READER_PAGES` (`items/page.tsx`,
`items/[id]/page.tsx`, which must call `requireReader()` the same way — a reader page with no guard is reported) or
`OPEN_PAGES` (`login`, `login/verify`, `landing`); (4) every `route.(ts|js)` exports only HTTP-method functions, and each
exported method calls `routeSession("owner")` first unless the file is in `OPEN_ROUTES` (`health`, `health/ready`,
`client-error`); (5) any other App Router file that can answer a request (`layout`, `template`, `default`, and the
metadata routes `sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon` as code files) is reported unless
in `SPECIAL_OK` (today's root `layout.tsx`; `not-found`/`error`/`global-error` files are boundaries, not entries, and are
listed there by path); (6) minimum counts (≥ 19 owner actions, ≥ 4 owner pages, ≥ 4 owner route methods);
(7) a `mkdtempSync` fixture with one unguarded action, one inline `"use server"`, one `export const` action, one
unguarded page, one reader page without `requireReader`, one unguarded route method and one new `layout.tsx` proves each
is reported as `file: symbol`; no `requireSession` left in `src/`.

#### 3. Proxy

**File**: `src/proxy.ts`, `src/core/portal/gate.ts` (Prettier per follow-up `2026-11-17-portal-landing-page` #4),
tests

**Intent**: defence in depth; the per-entry guards stay the real gate (Server Actions POST to page paths).

**Contract**: the proxy resolves `sessionRole` once (both cookies) and `signedIn` becomes `role !== null`, so
`landingRewrite(pathname, method, signedIn)` keeps today's call and a signed-in guest never gets the landing; a guest on
`/`, `/sources`, `/settings`, `/guests`, `/items/<id>/share` → 307 `/items` (pure `guestRedirect(pathname)` in
`gate.ts`), a signed-in guest on `/login` → `/items` in one hop (owner → `/` as today); `landingRewrite`,
`private, no-store`, `clientErrorOpen`, `OPEN_PATHS` (`/api/health*`) and `itemRouteDecision` untouched (follow-up
`2026-11-24-landing-gates` F3 stays unfired).

#### 4. Docs

**File**: `AGENTS.md` — `requireOwner`/`requireReader`/`routeSession` replace the `requireSession` sentences; the
proxy sentence names the guest redirect; the scan test is named.

### Success Criteria:

#### Automated Verification:

- `role-guard-scan.test.ts` red before the guards (lists the missed entries), green after; its fixture rows report a
  missed action, an inline `"use server"`, an `export const` action, a page, a reader page without its guard, a route
  method and a new `layout.tsx`
- Action tests: each of the 19 owner actions refuses a guest before its operation mock is called; `logout` ends and
  clears the guest cookie, the owner cookie, or both
- Route tests: guest → 403 on all four owner routes, no session → 401 as today, owner unchanged
- Proxy / `gate.ts` tests: guest redirects (and `/login` → `/items` in one hop), owner and anon unchanged, a signed-in
  guest never gets the landing, landing rewrite headers unchanged
- Deliberate breaks (remove `requireOwner` from `saveFiltersAction`; route `routeSession("reader")` on the preview
  route; `signedIn` computed from the owner cookie only) each turn a named row red, restored; meta-check: the scan
  break must also go red with the behavioural action test removed (proves the scan, not the mock)
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 (`auth.setup.ts` and
  `portal-boundary.anon.spec.ts` unchanged)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: Guest login door, role nav and the item page

Driver: tdd
Driver why: the address field routing, the guest cookie, the role-aware nav and the chat-less item page are absent and action/component rows can fail first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes**; **`deploy/` affected: no**. Rendered UI: `/login`, `/login/verify`, the shell nav on
every page, the item page. No new UI component (edits only).

### Changes Required:

#### 1. Login and confirm

**File**: `src/app/login/login-form.tsx`, `src/app/login/actions.ts`, their tests

**Intent**: the guest door, with the owner's door unchanged.

**Contract**: an optional `<Input type="email" name="address">` labelled „Adres e-mail (dla gości)” with the hint
„Właściciel zostawia pole puste.” (DESIGN-GAP 1); button „Wyślij link logowania” and the status „…link jest już w
drodze…” unchanged. `requestLink`: an absent, empty or whitespace-only field (`trim() === ""`) → today's call and reply,
byte-for-byte; any other value → `after(() => requestLinkForAddress(…))` and the `sent` reply at once, whatever the
address. `confirmLogin` sets the owner or the guest cookie by the confirm `role` (same attributes as today; guest
`maxAge` from the confirm result) and drops the Phase 3 refusal of `role=guest`.

#### 2. Shell nav and item page

**File**: `src/components/reading-desk/nav.ts`, `app-shell.tsx`, every page rendering `AppShell`,
`src/app/not-found.tsx`, `src/app/items/[id]/page.tsx`, `src/app/settings/nav.test.ts`

**Intent**: a guest sees only what they may use; the owner's nav never flickers (FR-029).

**Contract** (plan-review F5): `navLinks(role)` (owner: today's four plus „Goście” `/guests` added in Phase 6; guest:
„Materiały” only). `AppShell` takes a required `role` prop: owner pages pass `"owner"` (their `requireOwner` already
decided it), reader pages pass the role `requireReader` returned, `not-found.tsx` resolves it inside its existing
Suspense boundary with `sessionRole` (any fault → the reader set). No cookie read inside the shell, no nav Suspense.
`NavLink["href"]` and `LINK_ICON` extended only in Phase 6. `Detail` passes `chat={null}` for a guest and never calls
`chatProps` (no owner thread is read). DESIGN-GAPs 4–5 comments. Owner labels in `nav.test.ts` unchanged.

#### 3. Docs

**File**: `AGENTS.md` — the login bullet names the optional address field, the trim rule and the `after()` path; the
shell sentence names the `role` prop.

### Success Criteria:

#### Automated Verification:

- Login action tests: an absent, empty or whitespace-only field calls today's `requestLoginLink` exactly once and
  returns its result; a typed address returns `sent` and schedules the work (mocked `after`) without awaiting it;
  `confirmLogin` sets the guest cookie for `role=guest` with today's attributes and the owner cookie exactly as today
- Item page / nav tests: guest props carry no chat and `chatProps` is not called; guest nav has one link; owner labels
  unchanged; `AppShell` without `role` is a type error
- Deliberate breaks (`chat` passed for a guest; the typed path awaited inline instead of `after`; a whitespace field
  sent down the typed path) each turn a named row red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 (`auth.setup.ts` and
  `portal-boundary.anon.spec.ts` unchanged)

#### Manual Verification:

- [human] Owner accepts the login field copy „Adres e-mail (dla gości)” / „Właściciel zostawia pole puste.” and the guest nav with „Materiały” only (DESIGN-GAPs 1, 4, 5)
- [visual] `/login` with the address field (empty, filled, after „Wyślij link logowania”), the guest item list and the guest item page without the chat pane, both themes, 1280 and 400 px (plus 1000 px for the sidebar), against `designs/signal/screenshots/` and the accepted `2026-11-22-signal-portal` gate shots

**Implementation Note**: phase commit only on the local gate.

---

## Phase 6: Owner guest view, journal word, docs and ops seam sweep

Driver: impl
Driver why: a server-rendered owner view and actions over finished operations, with copy and layout, not a test-led logic change.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes**; **`deploy/` affected: yes** (`ad-ops-root` word list → reinstall inside `DEPLOY_CMD`).
Rendered UI: new page `/guests`. New UI components: the page view, `invite-form.tsx`, `guest-actions.tsx` (three).

### Changes Required:

#### 1. The view

**File**: `src/app/guests/page.tsx`, `guests-view.tsx`, `invite-form.tsx` (client), `guest-actions.tsx` (client),
`guests-props.ts`, tests

**Intent**: the owner manages guests the way they manage sources (DESIGN-GAP 2).

**Contract**: `connection()` then `requireOwner()`; composition of `/sources` (`Card`, list rows like `SourceRow`
`layout="list"`, `EmptyState` „Nie zaprosiłeś jeszcze nikogo.”), tokens only. Row: address (dominant), status word
„zaproszony / aktywny / wygasło / wyłączony”, „aktywny od …”, „ostatnie logowanie …”, `<details>` „Historia logowań”
(newest 20, Warsaw time). Actions per state: „Wyślij ponownie” (invited/expired), „Wyłącz” / „Włącz”, „Usuń” through
`ConfirmDelete` (second caller → add its `triggerVariant` prop per follow-up `2026-11-22-signal-portal-settings` #6).
Invite form: one `Input type="email"` „Adres gościa”, button „Zaproś”, result copy per word (`sent` „Zaproszenie
wysłane.”, `failed` „Nie udało się wysłać zaproszenia. Spróbuj ponownie.”, `cap` „Limit 10 gości.”, `exists`, `owner`,
`busy`). Store absent → empty list; unavailable → „niedostępne”. Nav: „Goście” `/guests` in the owner set
(`NavLink["href"]`, `LINK_ICON`, `nav.test.ts` gains it).

#### 2. Actions and journal word

**File**: `src/app/guests/actions.ts`, `actions.test.ts`

**Intent**: the portal calls the same operations as the CLI (FR-015) and logs fixed words.

**Contract**: `inviteGuestAction`, `reinviteGuestAction`, `disableGuestAction`, `enableGuestAction`,
`removeGuestAction`; each `requireOwner()` first, `guardAction` on the client side, then the Phase 2 operation, then
one `portal: guest_admin=<op> result=<w>[ reason=<w>][ smtp=<code>]` line (no address, no id). The scan test's
minimum owner-action count rises to 24.

#### 3. Ops word

**File**: `deploy/ops/ad-ops-root` `cmd_runs`, `deploy/ops/ad-ops.test.ts`

**Contract**: the `portal:` alternation gains `guest_admin=`; a test row prints a `guest_admin=` line through `runs`.

#### 4. Docs and the seam sweep

**File**: `AGENTS.md`, `deploy/README.md` §§ 16–17, `context/changes/guest-access/change.md`,
`context/changes/guest-access/follow-ups/review-fixes.md` (new)

**Intent**: describe every surface; leave no duplicate or stale text.

**Contract**: AGENTS.md guest bullet complete (`/guests`, actions, journal words `login_link … role=`,
`login_confirm … role=`, `guest_admin=`, `caller=guest`, `pnpm run guests`, the scan test, `ssh ad-ops runs` word
list); runbook § 16 names the guest cookie, the role redirect, the words and the server invocation of `pnpm run guests`
(mail commands with `portal.env`, `PORTAL_PUBLIC_URL` included), § 17 says `guests.db` is not in the
snapshot until S-07 and that a restore keeps it in `data.broken-*` to copy back by hand. `change.md` § Portal, design
and copy lists every proposed string (DESIGN-GAPs 1–5). Follow-ups file: the `guests.db` backup with `Trigger: S-07`
(`src/core/run-backup.ts` `runBackup`, wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE`, `deploy/home/ai-digest-pull.sh`, follow-up
`2026-11-17-filters-prompts-model` #8), and one status line for each older follow-up this slice fires
(`2026-11-17-portal-landing-page` #4, `2026-11-22-signal-portal-settings` #6, OB-54 guest-bucket ride-along, the
`cmd_runs` list follow-ups). Sweep: one address normaliser, one cookie-name pair, `guests.db` path built once, no
`requireSession` left, no stale comment in `session.ts`, `proxy.ts`, `login.ts`, `caller.ts`.

### Success Criteria:

#### Automated Verification:

- `actions.test.ts`: each action refuses a guest before the operation, logs one `guest_admin=` line per result word,
  no captured line contains `@`
- `guests-view` / props tests: each status word and its actions, empty and unavailable states
- `role-guard-scan.test.ts` green with ≥ 24 owner actions and ≥ 5 owner pages; `scripts/ui-literals.test.ts` green;
  `nav.test.ts` owner labels plus „Goście”
- `deploy/ops/ad-ops.test.ts`: `guest_admin=` row
- Seam sweep greps: `requireSession` absent from `src/`; `guests.db` named only in `src/core/db/guests.ts`, the seed
  and docs; no `@` in any `portal:` format string under `src/core/guests/` and `src/app/guests/`
- Deliberate break (drop `requireOwner` from `removeGuestAction`) turns the scan and the action row red, restored; meta-check
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0

#### Manual Verification:

- [human] Owner accepts the `/guests` placement and copy (DESIGN-GAP 2) and the invitation mail text (DESIGN-GAP 3)
- [visual] `/guests` with no guest, one invited, one active with history, one expired, one disabled, the invite result messages and the „Usuń” confirmation, both themes, 1280 and 400 px (plus 1000 px for the sidebar), against the accepted `2026-11-22-signal-portal-settings` `/sources` gate shots
- [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md guest bullet, runbook §§ 16–17 and the ad-ops word list match the code; follow-ups file written
- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green with the `ad-ops-root` change — line `ALL PASSED` seen in `scripts/ci-local.sh --log bc78fb76fa88f51702b5951e198ab21715f42dc0 ops-check` (regex `^ALL PASSED$`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 7: Browser proof of the guest path

Driver: e2e
Driver why: the risk crosses the owner view, the invitation mail, two cookies, the proxy and every owner surface built in Phases 2–6, and E2E=on.
Full e2e in phase gate: yes

### Overview

No test-plan risk id covers it (`context/foundation/test-plan.md` § 2 lists engine risks #1–#7; #7 „sekret w logach”
is the nearest); the specs carry the slice ids `guest-access GA-E1…GA-E5`. Modelled on `tests/e2e/auth.setup.ts` and
`tests/e2e/settings.spec.ts`.

### Changes Required:

#### 1. Support

**File**: `tests/e2e/support/mailbox.ts`, `tests/e2e/support/seed-constants.ts`, `tests/e2e/settings.spec.ts`,
`tests/e2e/support/engine-seed.ts`

**Contract**: `seedEngineRoot` deletes `guests.db`, `-wal`, `-shm` beside `plan.db` (a leftover guest of an earlier suite
must not survive the seed; moved here from Phase 1, plan-review F3); the header parser moves from `settings.spec.ts` (`headers`, `subjectOf`) into `mailbox.ts`;
`waitForLinkTo(address, after)` matches `To:`; `SEED_GUEST_ADDRESS = "guest@e2e.invalid"` and
`SEED_UNKNOWN_ADDRESS = "nobody@e2e.invalid"` (sink-only, never a production address).

#### 2. Specs and project

**File**: `tests/e2e/guest-access.spec.ts` (new), `playwright.config.ts` (project `guests`, `dependencies: ["setup"]`,
owner `storageState`, its own `testMatch`; `chromium` `testIgnore` gains it; a comment says why)

**Contract**: `test.describe.serial`: GA-E1 owner invites `SEED_GUEST_ADDRESS` on `/guests`, row „zaproszony”; GA-E2 a
fresh guest context (routes `i.ytimg.com` itself, or the `support/test.ts` fixture) opens the invite link, „Zaloguj”,
lands on `/items`, nav has only „Materiały”, an item page has no chat region; owner row turns „aktywny” with a login;
GA-E3 the guest on `/`, `/sources`, `/settings`, `/guests`, `/items/<id>/share` ends on `/items`, and
`request.post('/api/items/<id>/chat')` with the guest cookie answers 403; GA-E4 logged out, the guest types the address
on `/login` and gets the neutral status and a mail `To:` that address; `SEED_UNKNOWN_ADDRESS` gets the same status and
no mail arrives within the wait; GA-E5 owner disables the guest, the guest's next navigation goes to `/login`; owner
re-enables then removes, row gone. Selectors by role, label and text; existing selectors untouched.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/guest-access.spec.ts` green (5 passed; the run includes `setup`)
- Deliberate break (drop `requireOwner` from `src/app/settings/page.tsx` and the proxy guest redirect for `/settings`)
  turns GA-E3 red, restored; quoted in handoff §3 before the spec is committed
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 5

#### Manual Verification:

- [human] After the deploy, the owner invites one real guest, the guest activates, logs in by the typed address and is refused on `/settings`; `ssh ad-ops runs` shows `guest_admin=invite result=sent`, `login_confirm result=ok role=guest` and no address — blocks: S-03
- [human] Owner confirms the numbers: invitation 7 days, guest link limits 3 / 15 min and 10 / 24 h per guest, global guest ceiling 30 / 24 h, cap 10 guests, guest session 30 days — blocks: S-03
- [human] Owner confirms the typed-address reply stays neutral even when a guest's mail failed (no enumeration; the failure is visible only in the journal)
- [human] Owner confirms deferring the `guests.db` backup to S-07 (PRD § Kompatybilność danych says guest addresses are backed up) — blocks: S-07
- [reviewer] (CI at ship) ci-local e2e: the whole suite green with the new spec — line `115 passed` seen in `scripts/ci-local.sh --log bc78fb76fa88f51702b5951e198ab21715f42dc0 e2e` (regex `^\s+[0-9]+ passed`), expected baseline + 5

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Phase 1: `src/core/db/guests.test.ts`.
- Phase 2: `src/core/guests/operations.test.ts`, `src/core/mail/invite-mail.test.ts`, `src/core/run-guests.test.ts`.
- Phase 3: `src/core/portal/login.test.ts`, `caller.test.ts`, `instrumentation.test.ts`, `journal-seam.test.ts`, the
  client-error route test.
- Phase 4: `src/app/role-guard-scan.test.ts`, the five action tests, the four route tests, proxy/`gate.ts`.
- Phase 5: login action tests, nav and item page tests.
- Phase 6: `src/app/guests/*.test.ts`, `deploy/ops/ad-ops.test.ts`, `scripts/ui-literals.test.ts`.

### Integration Tests:

- Operations, CLI and login over temporary roots with real `guests.db`/`portal.db` files and an in-process
  `smtp-server`.
- Phase 7 E2E through the SMTP sink; full suite, image smoke and ops checks at impl-review and CI.

### Manual Testing Steps:

1. Visual gates (rows 5.6, 6.9).
2. First production guest (row 7.4).
3. Owner reads the copy, the numbers and the backup deferral (rows 5.5, 6.8, 7.5–7.7).

## Performance Considerations

The proxy adds at most one indexed read in `guests.db` for a request carrying the guest cookie; owner requests are
unchanged (owner cookie resolved first). Guest tables hold ≤ 10 guests, ≤ 20 logins each, tokens and requests pruned.

## Migration Notes

New optional file `data/guests.db`, track `src/core/db/guests-migrations/` with one idempotent file, created by the
first write (an invite). The previous image (`49cbffa`) never opens it and does not know the guest cookie: after a
rollback guests land on `/login`, the owner works; forward again, unexpired guest sessions are valid. `portal.db`,
`chat.db`, `share.db`, `settings.db`, `usage.db`, `plan.db`, `runs.db` and the engine track keep their lengths. Out of
the backup until S-07 (explicit file list in `src/core/run-backup.ts`; wrapper and Pi regexes unchanged).
`deploy/ops/ad-ops-root` changes (Phase 6), so the ship's `DEPLOY_CMD` reinstall carries it. The migration-on-data
proof is the orchestrator's gate after Phase 1.

## References

- Research: `context/changes/guest-access/research.md`; identity, claims, owner surfaces, DESIGN-GAPs: `change.md`
- PRD v4 FR-021, FR-022, FR-029, FR-015, § Access Control Changes, § Constraints & Compatibility; roadmap `### S-02`, `### S-03`
- Format: `context/archive/2026-11-28-plan-usage-meter/plan.md`
- Patterns: `src/core/db/settings.ts`, `src/core/db/plan.ts`; `src/core/portal/login.ts`; `src/app/guard-action-scan.test.ts`;
  `src/app/sources/` (view, `remove-source.tsx`, `ConfirmDelete`); `src/core/mail/login-mail.ts` `composeLoginMail`
- Follow-ups: `2026-11-13-portal-login-readiness` OB-54; `2026-11-17-portal-landing-page` #4;
  `2026-11-22-signal-portal-settings` #6; `2026-11-24-landing-gates` F3 (stays unfired);
  `2026-11-17-filters-prompts-model` #8 (fires with the S-07 backup)

## Open Risks & Assumptions

- `not-found.tsx` resolves the role in its Suspense boundary; if that read is not allowed there under Cache
  Components, it shows the reader set (ADAPT, no data at stake).
- A guest whose mail failed sees „sent”; they ask the owner, who sees `failed` in the journal and can re-invite.
- `after()` work survives the response only while the process lives; a restart in that window drops one guest link
  (the guest retries).
- Guest `request_error` lines count in the owner's `portal_errors` threshold; a misbehaving guest could raise an
  advisory mail (no data risk).

## Known risks

Recorded by plan-review (`reviews/plan-review.md`), not fixed in the phases:

- **Global guest ceiling as a denial of service** (F9): anyone typing guest addresses can spend the 30 / 24 h guest
  ceiling (3 mails per guest per 15 min, at most 10 guests), after which no guest gets a link for up to 24 h. The owner's
  bucket is untouched (FR-029). Accepted for ≤ 10 testers; the `login_link result=throttled role=guest` lines show it.
- **`after()` work is lost on a process exit** (F9): a restart between the reply and the send drops one guest link; the
  guest retries.
- **Backup deferral** (F10): PRD § Kompatybilność danych says guest addresses are backed up; until S-07 a lost
  `guests.db` means re-inviting ≤ 10 people. Kept with `[human-review]` and row 7.7, not overturned.

## Autonomous decisions

- **Guest state in a new optional `guests.db`, not `portal-migrations/0002`** `[human-review]` (research). Rejected:
  `portal.db` (rollback `DB_TOO_NEW` locks the owner out; not backed up). Would change: a `portal.db` tolerance change
  shipped first.
- **Backup of `guests.db` deferred to S-07** `[human-review]`, departing from PRD § Kompatybilność danych („Adresy …
  gości trafiają do kopii zapasowej”). Why: one file-set change for guests and subscribers = one wrapper/regex/Pi-script
  sitting; a loss costs re-inviting ≤ 10 people; the § 17 restore note and follow-up `Trigger: S-07` are written now.
  `[human]` row 7.7 — blocks: S-07. Would change: the owner wanting guests backed up before S-07 → a usage.db-style
  opt-in backup phase here.
- **Identity by cookie name** (separate guest cookie). Rejected: shared cookie + store lookup (caller class would need a
  store read; guests counted as owner). Would change: one person needing both roles.
- **`caller=guest` with EREs unchanged**: guest server errors count in `portal_errors`, guest client errors nowhere.
  Would change: the owner asking for a guest threshold.
- **Typed address always answers the neutral „sent”; the work runs in `after()`** `[human-review]` (PRD Access
  Control: no enumeration). `[human]` row 7.6. Would change: the owner preferring visible errors for guests.
- **Empty field = today's owner path byte-for-byte; a typed owner address also works (owner bucket)** (FR-029,
  `tests/e2e/auth.setup.ts`). Rejected: a mandatory field. Would change: the owner wanting the field required.
- **Numbers** `[human-review]`: invitation 7 days (PRD „kilka dni”), per-guest 3 / 15 min and 10 / 24 h (today's
  owner numbers), global guest ceiling 30 / 24 h, cap 10 guests (PRD „8–10”), login history 20 per guest, guest
  client-error cap 30, guest session 30 days. `[human]` row 7.5 — blocks: S-03. Would change: the owner's numbers.
- **Guest buckets count only issued mails (OB-54 for guests); the owner's throttle unchanged** (FR-029). Would change:
  the owner asking for OB-54 on the owner bucket too.
- **Invite link = one-time invite token valid until the invitation expires; consuming it or a login link activates**.
  Rejected: „enter your address on /login” as the only way in (the PRD says the first link activates). Would change:
  the owner preferring the address-only route.
- **Guest on owner pages → redirect `/items`; on owner routes → 403; proxy redirect as defence in depth** (research).
  Would change: nothing in the PRD.
- **`requireSession` removed, replaced by `requireOwner` / `requireReader` / `routeSession`**. Rejected: keeping
  `requireSession` as the owner guard (its name reads „any session”, a trap for later slices; the compile error catches
  every leftover). Would change: plan-review finding the rename too wide for Phase 4 (it did not: the rename is mechanical).
- **Chat pane hidden for a guest, every chat/share entry refused** (change.md decision 2; S-03 opens them). Would
  change: S-03 merged into this slice.
- **No `guests_db=` readiness line and no new store word**; guest-store faults reuse `login_link|login_confirm|
  session_check|logout db error` (counted in `faults=`). Rejected: a readiness line (every readiness consumer would
  need a decision; a guest fault must never enter `ready`). Would change: S-03 needing a visible guest-store state.
- **CLI `guests list` prints addresses on operator stdout only** `[human-review]` (minor): the CLI is never run by a
  unit, so the output is not a journal line; every other CLI line carries ids only. Would change: the owner wanting
  masked addresses in the CLI.
- **`/guests` as an own page modelled on `/sources`, „Goście” in the owner nav** (DESIGN-GAP 2). Rejected: a 7th
  `/settings` section (settings is already six sections; guests are people, not configuration). `[human]` row 6.8.
- **Seven phases** (plan-review F1 split the former Phase 4 into the role gate and the login door/nav/item page; was
  six): research's six kept but reordered and re-cut — store alone (migration with its readers only),
  operations + CLI, login core, role gate, login door + nav + item page, owner view + docs/ops sweep (last impl phase),
  E2E last. Rejected: research's docs/ops phase after E2E (the skill rule: docs/ops in the last impl phase, E2E last).
  Would change: a later finding that Phase 4 or 5 is still too wide for one agent.
- **Roadmap**: S-02 `Status: ready → planning` (At a glance row and the `### S-02` block), committed with this plan.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Guest store and its track

#### Automated

- [x] 1.1 guests.test.ts: absent file, first write at user_version 1, idempotent 0001, too-new reader — a9f1a93
- [x] 1.2 guests.test.ts: derived status at the expiry bound, enable/disable/remove cascade, UNIQUE and CHECKs — a9f1a93
- [x] 1.3 guests.test.ts: per-guest and global link limits, issued-only counting, per-guest token voiding — a9f1a93
- [x] 1.4 guests.test.ts: consume activates once, refusals, login log pruned to 20, disable kills the session — a9f1a93
- [x] 1.5 Deliberate breaks (cascade, expiry bound, global voiding) red then restored, meta-check recorded — a9f1a93
- [x] 1.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — a9f1a93

#### Manual

- [x] 1.7 [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the guests track line, twin of `PASS: plan track in the image` seen in `scripts/ci-local.sh --log bc78fb76fa88f51702b5951e198ab21715f42dc0 image` — regex `^PASS: guests track in the image$` in the merge sha's image log — CI ci-local@7d30bfa

### Phase 2: Guest operations, invitation mail and the CLI

#### Automated

- [x] 2.1 operations.test.ts: invite, refusals, cap, failed send kept, re-invite, disable/enable/remove, busy — b031ca9
- [x] 2.2 invite-mail.test.ts: subject, link, Warsaw expiry, no owner address, HTML escaped — b031ca9
- [x] 2.3 run-guests.test.ts: subcommand lines and exits, missing PORTAL_PUBLIC_URL exit 2, address only in list — b031ca9
- [x] 2.4 Deliberate breaks (cap, logged address, send before store) red then restored, meta-check recorded — b031ca9
- [x] 2.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — b031ca9

### Phase 3: Guest login core and the caller class

#### Automated

- [x] 3.1 login.test.ts: owner rows unchanged; typed owner, eligible guest, unknown/disabled/expired/malformed, throttled; no address in lines — b5e4b42
- [x] 3.2 login.test.ts: confirm by store and role, activation, sessionRole owner-first and fail closed, no address in a guest send failure, confirmLogin refuses guest — b5e4b42
- [x] 3.3 caller, instrumentation and client-error route tests: guest class, cap 30, three-class flush — b5e4b42
- [x] 3.4 journal-seam.test.ts: guest rows match requestError only; existing rows unchanged — b5e4b42
- [x] 3.5 Deliberate breaks (store order, caller class, owner bucket counted) red then restored, meta-check recorded — b5e4b42
- [x] 3.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — b5e4b42

### Phase 4: Role gate on every entry point

#### Automated

- [x] 4.1 role-guard-scan.test.ts red before the guards, green after; fixture rows report a missed action, inline use server, export const, page, reader page, route method, layout — 41fd313
- [x] 4.2 Action tests: 19 owner actions refuse a guest before the operation; logout ends and clears either cookie — 41fd313
- [x] 4.3 Route tests: guest 403 on four owner routes, 401 without a session, owner unchanged — 41fd313
- [x] 4.4 Proxy and gate.ts tests: guest redirects, /login one hop, owner and anon unchanged, no landing for a guest, landing headers unchanged — 41fd313
- [x] 4.5 Deliberate breaks (saveFiltersAction guard, preview route reader, owner-only signedIn) red then restored, scan meta-check recorded — 41fd313
- [x] 4.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — 41fd313

### Phase 5: Guest login door, role nav and the item page

#### Automated

- [x] 5.1 Login action tests: empty/whitespace field today's call once, typed address sent and scheduled via after, confirmLogin cookie by role — 081b726
- [x] 5.2 Item page and nav tests: no chat for a guest, chatProps not called, one guest link, owner labels unchanged, role prop required — 081b726
- [x] 5.3 Deliberate breaks (chat for a guest, typed path awaited inline, whitespace on the typed path) red then restored, meta-check recorded — 081b726
- [x] 5.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — 081b726

#### Manual

- [x] 5.5 [human] Owner accepts the login field copy „Adres e-mail (dla gości)” / „Właściciel zostawia pole puste.” and the guest nav with „Materiały” only (DESIGN-GAPs 1, 4, 5) — decyzja właściciela 2026-11-29: tekst pola „Adres e-mail (dla gości)” i nawigacja gościa tylko z „Materiały” przyjęte (H-078)
- [x] 5.6 [visual] `/login` with the address field (empty, filled, after „Wyślij link logowania”), the guest item list and the guest item page without the chat pane, both themes, 1280 and 400 px (plus 1000 px for the sidebar), against `designs/signal/screenshots/` and the accepted `2026-11-22-signal-portal` gate shots — reviews/visual-review.md, screenshots/ (login at 1000 px only dark filled/sent: no sidebar there)

### Phase 6: Owner guest view, journal word, docs and ops seam sweep

#### Automated

- [x] 6.1 guests actions.test.ts: guest refused before the operation, one guest_admin= line per word, no address — 0e3f281
- [x] 6.2 guests view and props tests: status words, actions, empty and unavailable states — 0e3f281
- [x] 6.3 role-guard-scan ≥ 24 owner actions and ≥ 5 owner pages; ui-literals green; nav.test.ts with „Goście” — 0e3f281
- [x] 6.4 ad-ops.test.ts: guest_admin= row printed by runs — 0e3f281
- [x] 6.5 Seam sweep greps: no requireSession, guests.db path once, no address in portal: format strings — 0e3f281
- [x] 6.6 Deliberate break (removeGuestAction guard) red then restored, meta-check recorded — 0e3f281
- [x] 6.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — 0e3f281

#### Manual

- [x] 6.8 [human] Owner accepts the `/guests` placement and copy (DESIGN-GAP 2) and the invitation mail text (DESIGN-GAP 3) — decyzja właściciela 2026-11-29: miejsce i teksty `/guests` oraz treść maila z zaproszeniem przyjęte (H-080)
- [x] 6.9 [visual] `/guests` with no guest, one invited, one active with history, one expired, one disabled, the invite result messages and the „Usuń” confirmation, both themes, 1280 and 400 px (plus 1000 px for the sidebar), against the accepted `2026-11-22-signal-portal-settings` `/sources` gate shots — reviews/visual-review.md, screenshots/; fixes a6e835d; F3 and 400 px nav gaps → follow-ups #4, #7
- [x] 6.10 [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md guest bullet, runbook §§ 16–17 and the ad-ops word list match the code; follow-ups file written — impl-review (F5, F6 recorded)
- [x] 6.11 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green with the `ad-ops-root` change — line `ALL PASSED` seen in `scripts/ci-local.sh --log bc78fb76fa88f51702b5951e198ab21715f42dc0 ops-check` (regex `^ALL PASSED$`) — CI ci-local@7d30bfa

### Phase 7: Browser proof of the guest path

#### Automated

- [x] 7.1 guest-access.spec.ts green in its own project (GA-E1…GA-E5) — e87f007
- [x] 7.2 Deliberate break (settings page guard and proxy redirect) turns GA-E3 red, restored, quoted in handoff §3 — e87f007
- [x] 7.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 5 — e87f007

#### Manual

- [x] 7.4 [human] After the deploy, the owner invites one real guest, the guest activates, logs in by the typed address and is refused on `/settings`; `ssh ad-ops runs` shows `guest_admin=invite result=sent`, `login_confirm result=ok role=guest` and no address — blocks: S-03 — zweryfikowane 2026-12-02: `guest_admin=invite result=sent`, `login_confirm result=ok role=guest` bez adresu; gość widzi tylko „Materiały”, `/settings` → `/items` (H-108)
- [x] 7.5 [human] Owner confirms the numbers: invitation 7 days, guest link limits 3 / 15 min and 10 / 24 h per guest, global guest ceiling 30 / 24 h, cap 10 guests, guest session 30 days — blocks: S-03 — decyzja właściciela 2026-11-29: liczby przyjęte: zaproszenie 7 dni, 3 / 15 min i 10 / 24 h na gościa, globalnie 30 / 24 h, limit 10 gości, sesja 30 dni (H-083)
- [x] 7.6 [human] Owner confirms the typed-address reply stays neutral even when a guest's mail failed (no enumeration; the failure is visible only in the journal) — decyzja właściciela 2026-11-29: neutralna odpowiedź „wysłano” zostaje także przy nieudanym mailu gościa, błąd widać tylko w dzienniku (H-090)
- [x] 7.7 [human] Owner confirms deferring the `guests.db` backup to S-07 (PRD § Kompatybilność danych says guest addresses are backed up) — blocks: S-07 — decyzja właściciela 2026-11-29: zweryfikowane — S-07 dodał kopię `guests.db` za plikiem `/opt/ai-digest/backup-people`, włączenie to krok właściciela (H-094)
- [x] 7.8 [reviewer] (CI at ship) ci-local e2e: the whole suite green with the new spec — line `115 passed` seen in `scripts/ci-local.sh --log bc78fb76fa88f51702b5951e198ab21715f42dc0 e2e` (regex `^\s+[0-9]+ passed`), expected baseline + 5 — CI ci-local@7d30bfa

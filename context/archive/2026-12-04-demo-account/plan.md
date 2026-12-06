# demo-account Implementation Plan

## Overview

Roadmap slice S-10 `demo-account` of M-3 (PRD v4 US-04, FR-030–FR-033, Business Logic „Konto demo”, Access Control
„Dochodzi rola demo”, Open Question 6; `prd.md` is v1, the current PRD is `context/foundation/prd-v4.md`). A third
session role `demo`: a prospective client asks for a link on the landing with consent to contact, logs in through the
existing `/login/verify`, sees the real dashboard, items, sources, settings and guests page read-only with every
private value removed on the server (addresses, USD amounts, prompt text, the owner's chat, the manual-run log), sees
the unavailable controls disabled with „W demo tylko podgląd”, and can mail the latest sent edition to its own
confirmed address once a day. The owner gets a „Kontakty demo” list with removal on `/guests` and a tile „Demo: N
nowych w 7 dni” on „Przegląd”. Every write stays refused on the server for demo.

Inputs: `change.md` (claims checked, UI binding, triggered follow-ups, decisions 1–5), `research.md` (role model,
reachable-surface map, redaction seams, store/door/mail/ops patterns, 6-phase shape), the `/10x-research` handoff
(decisions 1–6, QUESTIONs on consent and backup), ledger H-341 (owner decisions D1–D16, CONFIRMED). Lesson
(`lessons.md`, the only entry): „accept a retry-only pass only for a known flaky with an open issue” — binds every full
E2E gate (phases 2–6) and every `(CI at ship)` row.

## Current State Analysis

- Two roles. `src/app/session.ts`: `Role = "owner" | "guest"`, private `currentSession()` reads two cookies and calls
  `sessionRole` (owner wins, every fault → `null`); `requireOwner()` (non-owner → `redirect("/items")`),
  `requireReader()`, `shellRole()`, `routeSession("owner"|"reader")` (403 for any non-owner on `"owner"`); dead
  `readSessionCookie`. `src/core/portal/login.ts` `confirmLoginLink` tries `portal.db`, then `guests.db` only when it
  exists; `sessionRole(env, {owner, guest})`. `src/app/login/actions.ts` `confirmLogin` picks the cookie by
  `result.role` and sends a guest's `/` to `/items`. `src/core/portal/caller.ts` `Caller = "owner"|"guest"|"anon"`;
  `src/components/reading-desk/nav.ts` `NavRole = "owner"|"guest"` (a copy of `Role`).
- Gate: `src/proxy.ts` `decide` (`signedIn = role !== null`, `/login` → guest `/items`, owner `/`; `guestRedirect`
  of `src/core/portal/gate.ts` sends a guest from `/`, `/sources`, `/settings`, `/guests`, `/items/<id>/share` to
  `/items`); exact open pairs `newsletterOpen`, `testerRequestOpen`, `clientErrorOpen`.
- Scan: `src/app/role-guard-scan.test.ts` `scanRoles` — actions start with `requireOwner()` except `OPEN_ACTIONS`
  {requestLink, confirmLogin} and `READER_ACTIONS` {logout}; pages `OPEN_PAGES`, `READER_PAGES` {items,
  items/[id]}, every other page `requireOwner` by a file-wide regex; routes `OPEN_ROUTES`, every other method starts
  with `routeSession("owner")`; floors ≥24 actions, ≥5 owner pages, ≥4 owner route methods.
- Private values reaching the browser today (research § 4): recipient addresses (`settings-props.ts` →
  `recipients-form.tsx`), guest addresses (`guests-props.ts` `toRowProps`), USD (`usage-card.tsx` from
  `readUsageStatus`, `PoolView.today.costUsd` → `pool-form.tsx`, chat `usage-meter.tsx`), prompt text (`PromptView.text`
  → `prompt-editor.tsx` → `preview-pane.tsx`), the owner's chat threads (`chat-props.ts` `chatProps`), the manual-run
  log (`manual-wire.ts` `toWire`). Only `PreviewPane`, `Composer`, `ThreadPicker`, `ManualRun` have a disabling input.
- People stores: `src/core/db/guests.ts` is the template (own track, `openGuestsWriter`, `withGuestsRead` →
  `none|busy|unavailable`, sha256 `hash`, `GUEST_LINK_LIMITS`, `guest_link_requests`, `.immediate()` consume).
  `src/core/db/read-only.ts` `versionFailure` needs the exact track length, so a `0002` on any existing track breaks
  the previous image after a rollback.
- Door helpers: `src/core/portal/public-form.ts` (`readBoundedBody`, `originCause`, `honeypotFilled`, `NO_STORE`,
  `JSON_TYPE`, `answer`, `accepted`, `windowAllows`, `WindowKind = "newsletter"|"newsletter_door"|"tester"`); door
  shapes `src/core/newsletter/door.ts` `handleSubscribe` (mail in `after()`) and `src/core/tester/door.ts`.
- Mail: `src/core/mail/compose.ts` `composeDigestMail({week, slot, markdown, footer?})`, `src/core/mail/list-mail.ts`
  `stripOwnerSections`, `src/core/mail/login-mail.ts` `composeLoginMail`; edition `src/core/db/editions.ts`
  `latestSent()` over `withEditionsRead`.
- Ops: wrapper `deploy/systemd/ai-digest-run.sh` `step newsletter-prune no no 120 newsletter prune`,
  `only_advisory_reasons`; `src/core/run-notify-failure.ts` `ADVISORY_REASONS`/`ADVISORY_SENTENCE`;
  `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`; `src/core/portal/journal-emitters-scan.test.ts`;
  `src/core/portal/readiness.ts` `optionalStoreLines`; `next.config.ts` `outputFileTracingIncludes`;
  `scripts/image-smoke.sh`.
- Landing: static, `src/app/landing/landing-imports.test.ts` keeps `src/core` out (allowed non-relative imports
  `next/link`, `next`, `react`); the newsletter and tester blocks are client leaves posting same-origin JSON.

## Desired End State

- `data/demo.db` (track `src/core/db/demo-migrations/0001_demo.sql`) holds demo contacts, link tokens, sessions,
  link-request and sample rows; created by the first door request only; readers create nothing. The previous image
  never names it.
- With `PORTAL_DEMO=1` in `portal.env` the landing shows the block „Wypróbuj demo” (address, consent, honeypot);
  `POST /api/demo/request` answers `202 {}` and mails a login link to that address in `after()`; past 3 links per
  address or 10 globally per 24 h it answers 429 `{"state":"full"}` and the form shows „Demo chwilowo pełne, spróbuj
  jutro”. Without the switch the block stays hidden and the door answers 404 (`demo_request=refused reason=disabled`).
- The link confirms on `/login/verify`; the demo cookie (`__Host-ai_digest_demo`) lives 7 days; the demo lands on
  `/` with the `.demo-strip` banner, sees `/`, `/items`, `/items/<id>`, `/sources`, `/settings`, `/guests` read-only
  with the private values absent from the HTML and the RSC payload; `/items/<id>/share` sends it to the item page.
  Every Server Action except `sendDemoSampleAction` and `logout` refuses demo (`requireOwner`); every owner route
  answers 403.
- „Wyślij mi próbkę” mails the latest sent edition (owner sections stripped, demo footer, no `List-Unsubscribe`) to
  the session's confirmed address; 1 per contact and 5 globally per 24 h.
- The owner sees „Kontakty demo” (address, first entry, entries, „Usuń”) on `/guests` and „Demo: N nowych w 7 dni”
  on „Przegląd”; `pnpm run demo counts|list|remove|prune`; the daily wrapper prunes (`demo-prune`, advisory).
- Verify: the per-phase local gate (contract § Verification), full E2E in phases 2–6, the installer container test in
  phase 1 and 5, the `[reviewer] (CI at ship)` rows, the post-ship `[human]` rows.

### Key Discoveries:

- `routeSession("owner")` already answers 403 to any non-owner, and every Server Action outside the two open ones and
  `logout` starts with `requireOwner()` (scan-enforced): demo is refused everywhere by keeping those guards; no owner
  route needs an edit, so the `readBoundedBody` follow-up (`2026-12-01-audit-s09-fixes` #1) does **not** fire.
- Next 16 serialises client-leaf props into the RSC payload: hiding a value by CSS or a client flag still ships it.
  Redaction lives in the server props builders (research § 4).
- `src/app/landing` reads no database and is prerendered: the door's open/closed state reaches the landing only
  through a client fetch (`GET /api/demo/request` → `{"open": bool}`), the newsletter form's hydration pattern.
- `GUEST_LINK_LIMITS` + `guest_link_requests` give durable per-person and global 24 h counting; `windowAllows` is
  per process and in memory, a burst guard only.
- CI logs read in this step (`scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 <job>`; the
  `ci-local` status of `ce38697` reused that run, `.ci-local/6ef0c757…/summary` „reused 2277b2a… only context/
  changed”): gate `Test Files  251 passed (251)`, ops-check `ALL PASSED`, image `PASS: guests track in the image`,
  e2e `142 passed (3.1m)`.

## What We're NOT Doing

- No change to `requireOwner`, `routeSession`, any owner Server Action body or any owner route (chat, share,
  preview, manual-run). The `readBoundedBody` swap (`2026-12-01-audit-s09-fixes` #1) stays carried: no route is edited.
- No backup of `demo.db` (`src/core/run-backup.ts`, `SNAP_FILE_RE`, `SUMS_LINE_RE`, `deploy/home/ai-digest-pull.sh`
  unchanged; decision 3, `[human-review]`, row 5.15).
- No migration on `ai-digest.db` or on any existing track (`guests-migrations` stays at one file).
- No chat, preview, share or write of any kind for demo; no real chat pane (a static example only).
- No demo in S-03's chat pool; the forward note for S-03 goes to `follow-ups/review-fixes.md` (phase 5).
- No new owner nav link (contacts live on `/guests`); follow-ups `guest-access` #4 and #7 stay carried.
- No `ssh ad-ops status` key, `prod-verify.sh` group or check-line alarm for `demo_db` (readiness line only,
  informational like `usage_db=`); no `demo-configured` stamp.
- No change to the login page's address field: a demo address typed there stays `result=ignored role=none`.
- No owner-address special case in the demo door (the owner cookie wins over a demo cookie anyway).

## Implementation Approach

Six coarse phases, each green alone and safe to ship alone:

1. The store, its operations, the CLI and the daily prune (data + ops; no portal reader yet).
2. The third role end to end at the gate, with demo still sent to `/items` like a guest (no owner page opens yet).
3. The public door, the login mail, the switch, the landing block and the readiness lines (demo can now enter).
4. Read-only views with server-side redaction; the gate opens the five pages to demo (the security core).
5. The sample, the owner side, the remaining journal/ops words, docs and the seam sweep (last `impl` phase).
6. E2E journeys and refusals in the browser (`e2e`).

Phase 2 deliberately keeps `demoRedirect` equal to `guestRedirect` and `confirmLogin` sending demo to `/items`; phase 4
narrows `demoRedirect` to the share page and switches the landing to `/` in the same commit that switches the pages
to `requireViewer` and their builders to the redacted props. A demo session therefore never reaches an unredacted
owner page in any intermediate commit.

Deploy order at ship: `scripts/prod-deploy-local.sh deploy <sha>`, then `scripts/prod-reinstall-local.sh <sha>`.

| Combination | Effect | Safe? |
|---|---|---|
| new image + old `deploy/` (between the halves) | no `demo-prune` step (retention runs a day late); the old fault/origin EREs do not count `demo_*` words; readiness gains `demo_db=`/`demo=` lines that the old parsers ignore (proof row 3.5) | yes |
| new image + new `deploy/` | prune daily, words counted | yes |
| previous image `ce38697` + new `deploy/` (rollback) | the wrapper's `demo prune` hits an image without the command → advisory `demo-prune` daily until roll-forward (the `newsletter-prune` precedent); a demo cookie reads as logged out (landing, `/login`, 401) | yes (advisory mail, accepted, known risk) |
| previous image + `demo.db` present | the previous image never opens it (proof row 1.7) | yes |
| new image, `PORTAL_DEMO` unset (as shipped) | door 404, landing block hidden, no demo can enter; owner side shows zero | yes |

## Phase 1: Demo store, operations, CLI and daily prune

Driver: tdd
Driver why: the store, its limits, the consume transaction and the prune are absent pure data logic that failing store tests can lead.
Full e2e in phase gate: no

### Overview

Research § 6 (store, prune), decision 1 of the handoff. **Engine image affected: yes** (new track under `src/core`,
CLI). **`deploy/` affected: yes** (wrapper step, advisory sets → reinstall). New file, no existing table altered → no
populated-table proof.

### Changes Required:

#### 1. Track and store

**File**: `src/core/db/demo-migrations/0001_demo.sql`, `src/core/db/demo.ts`, `src/core/db/demo.test.ts`,
`src/core/db/read-only.test.ts` (the per-store row)

**Intent**: a durable demo store the previous image never opens, carrying contacts with consent, link tokens and
sessions as hashes, and the rows that make FR-030/FR-032 limits survive a restart.

**Contract**: `CREATE TABLE IF NOT EXISTS` for `contacts (id INTEGER PRIMARY KEY AUTOINCREMENT, address TEXT NOT NULL
UNIQUE, consent_at TEXT NOT NULL, created_at TEXT NOT NULL, first_entry_at TEXT, last_entry_at TEXT, entries INTEGER
NOT NULL DEFAULT 0)`, `tokens (token_hash TEXT PRIMARY KEY, contact_id INTEGER NOT NULL REFERENCES contacts ON DELETE
CASCADE, created_at, expires_at, used_at)`, `sessions (token_hash TEXT PRIMARY KEY, contact_id … ON DELETE CASCADE,
created_at, expires_at)`, `link_requests (at TEXT NOT NULL, contact_id INTEGER REFERENCES contacts ON DELETE SET
NULL)`, `samples (at TEXT NOT NULL, contact_id … ON DELETE SET NULL, edition TEXT, result TEXT NOT NULL CHECK (result
IN ('sent','failed','uncertain')))` (header comment: ISO UTC, hashes only, the address only in `contacts`). Module in
the `guests.ts` shape: `demoMigrationsDir`, `demoDbPath(root)`, `openDemoWriter` (cached per path), `dropDemoHandle`,
`closeDemoDbs`, `withDemoRead` (`none` for an absent file, `head: "demo_db=error"`), constants
`DEMO_LINK_LIMITS = { perContact24h: 3, global24h: 10 }`, `DEMO_SAMPLE_LIMITS = { perContact24h: 1, global24h: 5 }`,
`DEMO_SESSION_DAYS = 7`, `DEMO_RETENTION_DAYS = 365`, `DEMO_UNCONFIRMED_DAYS = 7`, and one shared
`LOGIN_TOKEN_TTL_MIN` imported from `portal-auth.ts` (guests' copy removed: seam follow-up #6). Store functions:
`requestLink(address, now)` → `{ok, token}` | `{capped: "contact"|"global"}` (one `.immediate()` transaction: look the contact up
by address, count `link_requests` of the last 24 h for it and globally, and **only when neither cap is reached** upsert
the contact with `consent_at = now`, insert the request row and a token with hash only; a capped request writes no row,
plan-review F4); `consumeToken(token, now)` → `{contactId, sessionToken}` | `invalid` (one
`.immediate()` transaction: mark used, insert a 7-day session, `entries + 1`, `last_entry_at = now`,
`first_entry_at ??= now`); `sessionContact(sessionToken, now)` → `{contactId, address}` | null; `endSession`;
`sampleAllowed(contactId, now)` → `ok|contact|global`; `recordSample(contactId, edition, result, now)`;
`listContacts()` (only `entries > 0`, newest first); `countNew7d(now)` (`first_entry_at` within 7 days);
`counts()`; `removeContact(address)` → `ok|not_found` (cascade ends its sessions); `prune(now)` (contacts whose
`last_entry_at`, or `created_at` when never entered, is older than 365 days; never-entered contacts older than 7 days;
used or expired tokens and expired sessions; request and sample rows older than 2 days).

#### 2. Operations and CLI

**File**: `src/core/demo/operations.ts`, `src/core/demo/operations.test.ts`, `src/core/run-demo.ts`,
`src/core/run-demo.test.ts`, `src/core/cli.ts`, `package.json` (script `demo`)

**Intent**: one entry for the portal and the CLI (FR-015 pattern), printing counts and fixed words, an address only in
`list` (operator stdout, the `guests list` precedent).

**Contract**: `demoCounts`, `listDemoContacts`, `removeDemoContact` (address through `normaliseGuestAddress`, never a
copy), `pruneDemo`, each answering `absent|busy|unavailable` from the store fault, `onFault` like
`src/core/newsletter/operations.ts`. CLI `pnpm run demo counts | list | remove <address> | prune`: `demo: counts
contacts=<n> new7d=<n> sessions=<n>`, `demo: contact first_entry=<date> entries=<n> address=<a>`, `demo: remove
result=<ok|not_found|invalid>`, `demo: prune deleted=<n> contacts=<n>`, `store=absent` for a missing file (exit 0);
exit 0 ok, 1 `not_found|invalid`, 2 usage or a store fault (`demo: <word> store=<busy|unavailable>[ | Name CODE]` on
stderr). Lazy-imported by `cli.ts`; same root rules as `fetch`.

#### 3. Image, tracing and the daily prune

**File**: `next.config.ts` (`outputFileTracingIncludes` names `demo-migrations`), `scripts/image-smoke.sh` (block after
the guests one, `PASS: demo track in the image`), `deploy/systemd/ai-digest-run.sh` (`step demo-prune no no 120 demo
prune` after `newsletter-prune`; any non-zero exit is the advisory reason `demo-prune`, in `only_advisory_reasons`;
the step-budget comment above the daily mode updated), `src/core/run-notify-failure.ts` (`ADVISORY_REASONS`,
`ADVISORY_SENTENCE["demo-prune"]`, DESIGN-GAP proposal), `deploy/systemd/ai-digest-run.test.ts`,
`src/core/run-notify-failure.test.ts`

**Intent**: the track ships in both images and retention runs without the owner.

**Contract**: wrapper copy of the advisory set equal to `ADVISORY_REASONS` (existing equality test); an absent store
prints `store=absent` and exits 0, so the daily output is unchanged until the first entry. The daily service
`TimeoutStartSec` keeps room (checked against the comment's sum).

### Success Criteria:

#### Automated Verification:

- `demo.test.ts`: the file is created only by a writer and `withDemoRead` answers `none` without creating it; `requestLink` caps the 4th request for one contact within 24 h (`capped: "contact"`) and the 11th global one (`capped: "global"`), and allows again after 24 h; a capped request writes no contact, request or token row; a token is stored only as a 64-hex hash; `consumeToken` twice → second `invalid`, expired → `invalid`; consume sets `entries`, `first_entry_at` once and `last_entry_at` each time; a session expires after 7 days; `sampleAllowed` caps the 2nd sample of a contact and the 6th global one within 24 h; `removeContact` ends that contact's session and keeps the global request count; `prune` deletes a contact 366 days after its last entry and keeps one at 364, deletes a never-entered contact after 7 days, keeps request rows younger than 2 days; `read-only.test.ts` row for the demo track (exact length, `DB_TOO_NEW` on a newer file).
- `operations.test.ts` / `run-demo.test.ts`: every line is fixed words and counts except `list`; `store=absent` exit 0; `remove` of an unknown address exit 1; usage exit 2; a busy store exit 2 with ` | Name CODE`.
- `ai-digest-run.test.ts`: the daily run calls `demo prune` after `newsletter prune`; exit 2 of the step → reason `demo-prune`, the stamp still written (advisory); the old image's usage output (`unknown command`) → `demo-prune`, never `demo-prune-exit2`; the advisory sets of the wrapper and `ADVISORY_REASONS` equal; `run-notify-failure.test.ts` sentence present.
- `run-backup.test.ts`: with `data/demo.db` present the snapshot's file names and `SHA256SUMS` names equal the frozen set (no `demo`), with and without `AI_DIGEST_BACKUP_PEOPLE=1`.
- Deliberate breaks, each red then restored, meta-check in handoff §3: count requests per contact without the 24 h bound (the after-24 h row must go red, not only the cap row); drop `.immediate()` from `consumeToken` and run two consumes of one token concurrently through two handles (the second-consume row must go red, or the meta-check states why the test cannot prove it and names the stronger proof); remove `demo-prune` from `only_advisory_reasons` (the advisory row must go red on the stamp, not only on the reason word).
- Gate: lint, typecheck, Vitest baseline (251 files / 5122 tests) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`); `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean.

#### Manual Verification:

- [reviewer] Rollback proof: `git grep -n "demo" ce386970efa9ba539864cec02fedfd7d3ef740c1 -- src/core/db src/core/portal src/proxy.ts next.config.ts` names no `demo.db`, `demo-migrations` or demo cookie, so the previous image never opens `data/demo.db` and treats a demo cookie as absent
- [reviewer] (CI at ship) ci-local image: the new track is in the image — regex `^PASS: demo track in the image$`; the sibling line `PASS: guests track in the image` was seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 image`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Third role, demo cookie, login confirm and the guard net

Driver: tdd
Driver why: the demo branches of `sessionRole`, `confirmLoginLink`, the guards, the proxy and the scan are absent and unit rows can fail first.
Full e2e in phase gate: yes

### Overview

Research §§ 1–3, handoff decision 2, follow-ups `guest-access` #5 and #6. **Engine image affected: yes** (portal).
**`deploy/` affected: yes** (fault ERE copy gains `demo_db=` words). A demo session exists after this phase but sees
exactly what a guest sees (items list and item page without chat); the five owner pages stay owner-only.

### Changes Required:

#### 1. Role, cookie, session and confirm

**File**: `src/core/portal/config.ts` (`demoCookieName(secure)` = `__Host-ai_digest_demo` / `ai_digest_demo`),
`src/core/portal/login.ts` (`confirmLoginLink`, `sessionRole`, `endDemoSession`, `demoFailed`), `src/core/portal/login.test.ts`,
`src/app/session.ts`, `src/app/login/actions.ts` `confirmLogin`, `src/app/logout.ts`, tests beside each

**Intent**: a demo link confirms through the existing verify page into its own 7-day cookie, and the session layer
knows three roles with owner > guest > demo precedence, failing closed.

**Contract**: `Role = "owner" | "guest" | "demo"` exported once from `src/core/portal/roles.ts` (new, client-safe, no
imports) and reused by `session.ts`, `ConfirmResult.role`, `sessionRole`'s return, `Caller` (`Role | "anon"`) and
`NavRole` (deleted, `nav.ts` imports `Role`) — follow-up #6. `confirmLoginLink`: owner store → guest store (when
`guests.db` exists) → demo store (only when `demo.db` exists; `consumeToken`); `login_confirm result=ok role=demo`.
`sessionRole(env, {owner, guest, demo})`: a demo token is looked up only when neither stronger cookie proves a role
(today's early `return null` for an absent or invalid guest cookie, or an absent `guests.db`, becomes a fall-through to
the demo lookup; a guest-store **fault** still answers null — fail closed);
a demo-store fault logs `demo_db=error op=<session|confirm|logout> | Name CODE` and answers null. `confirmLogin` sets
the demo cookie with `maxAge` 7 days and, in this phase, redirects demo like a guest (`/` → `/items`). `logout`
ends and clears whichever of the three cookies the browser holds. `session.ts`: `currentSession` reads three cookies;
`requireOwner` unchanged (any non-owner → `/items`); new `requireViewer()` (owner or demo, a guest → `/items`, none →
`/login`) and `requireDemo()` (demo only; owner → `/`, guest → `/items`, none → `/login`), both returning the
`Session`; `shellRole()` unchanged; dead `readSessionCookie` deleted and dead `findGuestByAddress` in `db/guests.ts`
deleted (#6).

#### 2. Gate and caller

**File**: `src/core/portal/gate.ts` (`demoRedirect`), `src/proxy.ts` `decide`, `src/core/portal/caller.ts`,
`src/core/portal/client-error.ts` (`CAPS.demo`), `src/core/portal/request-error.ts` (caller parameter typed `Caller`),
tests beside each

**Intent**: the proxy treats a demo like a guest until phase 4 opens the read-only pages; client and request errors
name `caller=demo`.

**Contract**: `demoRedirect(pathname)` — in this phase the same set as `guestRedirect` (`/`, `/sources`, `/settings`,
`/guests`, `/items/<id>/share` → `/items`), with its own tests so phase 4 only narrows it; `/login` for demo →
`/items`. `callerFromCookieHeader` answers `demo` for a demo cookie when no owner or guest cookie is present.
`CAPS.demo` = the anon cap (20 per 10 min); `caller=demo` is counted in neither `client_owner` nor `anon_errors`
(EREs unchanged; a seam row in `journal-seam.test.ts` proves a `caller=demo` line is not counted).

#### 3. The guard net

**File**: `src/app/role-guard-scan.test.ts`

**Intent**: the scan stays the enforcing net for three guards and catches an unguarded data component anywhere in a
page file (follow-up `guest-access` #5).

**Contract**: new lists `VIEWER_PAGES` (empty in this phase; phase 4 fills it) checked for `requireViewer()`, and
`DEMO_ACTIONS` (empty; phase 5 adds `sendDemoSampleAction`) checked for `await requireDemo()` as the first statement;
`OPEN_ROUTES` unchanged. Page rule tightened: every async function component in a page file that reads `src/core` (or
calls a props builder) must call the page's guard before its first `await` of data; `not-found`, `error`,
`global-error` listed in `SPECIAL_OK` with a reason. The real tree has one such component that reads no data:
`WeekLabel` in `src/app/page.tsx` (`isoWeek` of the clock); it goes on an explicit `PURE_COMPONENTS` list
(`"page.tsx:WeekLabel"`, reason „clock only, no store”) rather than being guarded, so the owner's static week label is
unchanged (plan-review F5). Floors kept per class (owner actions ≥24, owner pages + viewer
pages ≥5, owner route methods ≥4). Self-test fixtures: a viewer page with `requireOwner`, a demo action without
`requireDemo`, an owner action calling `requireViewer`, an async data component after the guard in another function.

#### 4. Journal words

**File**: `deploy/engine-line-fixtures.ts` (`PORTAL_ERROR_EREs.fault` gains `demo_db=error` and `demo_db=unavailable`),
`deploy/systemd/ai-digest-run.sh` (its copy), `src/core/portal/journal-seam.test.ts`,
`src/core/portal/journal-emitters-scan.test.ts` (green with the new emitters)

**Intent**: a demo-store fault counts in the daily `faults=` like the other M-3 stores.

**Contract**: the wrapper copy equal to the fixture (existing test); `demo_db=busy` is a state word (`STATE_WORDS` with
a reason), never counted.

### Success Criteria:

#### Automated Verification:

- `login.test.ts`: a demo token confirms only when `demo.db` exists and logs `role=demo`; an owner or guest token never reaches the demo store; `sessionRole` with owner + demo cookies → owner, guest + demo → guest, demo alone → demo, a demo-store fault → null and one `demo_db=error op=session` line; `confirmLogin` sets `__Host-ai_digest_demo` (secure) with `maxAge` 604800 and redirects to `/items`; `logout` clears the demo cookie and ends the row.
- `session.test.ts` (mocked `cookies`/`redirect`): `requireOwner` with a demo session redirects to `/items` before any caller code; `requireViewer` passes owner and demo, sends guest to `/items` and none to `/login`; `requireDemo` passes demo only; `routeSession("owner")` → 403 for demo; `routeSession("reader")` → demo session.
- `gate.test.ts` / `proxy.test.ts`: a demo cookie on `/`, `/sources`, `/settings`, `/guests`, `/items/x/share` → `/items`; `/items` and `/items/x` pass; `/login` → `/items`; `callerFromCookieHeader` precedence rows; `client-error.test.ts` `caller=demo` capped at 20.
- `role-guard-scan.test.ts`: the real tree passes; every new self-test fixture is reported with its message; the floors hold.
- `journal-seam.test.ts`: `demo_db=error | SqliteError SQLITE_CORRUPT` counts in `faults=`, `demo_db=busy` does not, `caller=demo` counts in neither client field; `journal-emitters-scan.test.ts` green.
- Deliberate breaks, each red then restored, meta-check in handoff §3: make `requireOwner` accept `role !== "guest"` (the demo row of `session.test.ts` must go red; the meta-check names that the scan alone cannot catch it); put the demo lookup before the guest lookup in `sessionRole` (the guest + demo precedence row goes red); remove `await requireOwner()` from one real Server Action (the scan goes red on the real tree, not only a fixture); drop `/guests` from `demoRedirect` (the gate row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta (0 expected), no retry-only pass (lesson); `install-ops.test.sh` and shellcheck clean (wrapper copy changed).

#### Manual Verification:

- [reviewer] The precedence owner > guest > demo is the same in `sessionRole`, `callerFromCookieHeader`, `logout` and the proxy, and no owner Server Action or route file changed in this phase (`git diff --stat` of the phase commit lists none of `src/app/**/actions.ts` bodies or `src/app/api/**/route.ts` except tests)

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 3: Public demo door, login mail, switch and landing entry

Driver: tdd
Driver why: the door's check order, durable limits and switch are absent and door tests with an injected clock and transport can fail first; the landing leaf follows its tested copy module.
Full e2e in phase gate: yes

### Overview

Research § 6 (door, mail), FR-030, OQ6, handoff decision 4. **Engine image affected: yes** (portal). **`deploy/`
affected: yes** (fault and origin EREs). New UI: the landing block (one client leaf).

### Changes Required:

#### 1. Door core and route

**File**: `src/core/demo/door.ts` (`handleDemoRequest`, `demoDoorStatus`), `src/core/demo/door.test.ts`,
`src/app/api/demo/request/route.ts` (`GET`, `POST`; `connection()` then the core), `src/core/portal/gate.ts`
(`demoRequestOpen`), `src/proxy.ts` (one `pass` line after the tester line), `src/core/portal/public-form.ts`
(`WindowKind` gains `"demo"`: 10 per 10 min per process, a refused call not counted), `src/core/portal/config.ts`
(`demoEnabled(env)` = `PORTAL_DEMO === "1"`), `src/app/role-guard-scan.test.ts` (`OPEN_ROUTES` + the route file)

**Intent**: a logged-out visitor asks for a demo link with consent; the door never reveals more than open/closed and
accepted/full, writes the contact only past every check, and mails after the answer.

**Contract**: `GET /api/demo/request` → 200 `{"open": true|false}`, `no-store`, no store opened. `POST` order (the
tester/newsletter shape, shared helpers from `public-form.ts`, never copies): JSON type 415 → size 413 → body 400 →
switch off 404 `{}` (`reason=disabled`) → config 503 (`PORTAL_PUBLIC_URL` + transport names) → honeypot `website`
202 (`reason=bot`, nothing written) → `Origin` = `PORTAL_PUBLIC_URL` 403 (`reason=origin cause=<absent|null|mismatch>`)
→ consent `true` 400 → `normaliseGuestAddress` 400 → window 429 `{"state":"full"}` → store `requestLink`: capped →
429 `{"state":"full"}` (`capped reason=contact|global`), store fault 503 → 202 `{}`; the mail goes in `after()`
(`schedule` injected). Journal `portal: demo_request=<accepted|refused|capped|failed|rejected|unavailable>[ reason=<w>][
cause=<w>][ smtp=<code>][ stage=<w> | Name CODE]` (never an address; `rejected` = RCPT 550–554 through `smtpStage`;
`failed` = any other send fault). Gate: exactly `GET|HEAD|POST /api/demo/request` pass logged out; any other method
or neighbour keeps the gate.

#### 2. Demo login mail

**File**: `src/core/mail/demo-mail.ts` (`composeDemoLinkMail({ link, ttlMinutes })`), `src/core/mail/demo-mail.test.ts`

**Intent**: the link mail names what the demo is, the 15-minute link and that it came from a request on the site.

**Contract**: link `${PORTAL_PUBLIC_URL}/login/verify?token=<encoded>`; text + HTML; copy is DESIGN-GAP 10 (comment
`// DESIGN-GAP: demo link mail intro proposed by the plan (owner accepts it in a [human] row).`): subject „AI Digest —
link do demo”, intro „Ktoś (zapewne Ty) poprosił o wejście do demo AI Digest na ten adres. Link działa 15 minut i
otwiera podgląd na 7 dni. Jeśli to nie Ty, zignoruj tę wiadomość.”

#### 3. Landing block

**File**: `src/app/landing/demo-entry.tsx` (client leaf), `src/lib/demo-request.ts` (copy, statuses, bounds;
client-safe), `src/lib/demo-request.test.ts`, `src/app/landing/page.tsx`, `src/app/landing/landing.css`,
`src/app/landing/landing-imports.test.ts` (stays green)

**Intent**: the „Wypróbuj demo” block appears only when the door is open, with the consent notice and the limit copy.

**Contract**: the leaf fetches `GET /api/demo/request` after hydration and renders nothing until it answers `open:
true` (`useSyncExternalStore` hydration flag like `newsletter-form.tsx`; a `<noscript>` note); fields address, consent
checkbox, hidden honeypot `website`; JSON `fetch` same-origin `POST`; states idle / sending / sent („Sprawdź skrzynkę —
link działa 15 minut.”) / full („Demo chwilowo pełne, spróbuj jutro”, PRD FR-030) / error. Placement after the
newsletter section, heading „Wypróbuj demo” (PRD US-04), tokens only (`--landing-*`), no literal colour
(`ui-literals.test.ts`). Consent text (DESIGN-GAP 2, OQ6, comment in `demo-request.ts`): „Zgadzam się, by ARIOM
(administrator danych, hello@ariom.cloud) przechowywał mój adres przez 12 miesięcy od ostatniego wejścia, by wysłać
mi link do demo i skontaktować się ze mną w sprawie AI Digest. Mogę w każdej chwili poprosić o usunięcie adresu.”
Block copy otherwise DESIGN-GAP 1.

#### 4. Readiness and E2E switch

**File**: `src/core/portal/readiness.ts` (`demo_db=` after `editions_db=` in `optionalStoreLines`; `demo=enabled|disabled`
as the new last line after `sources_channels=`), `src/core/portal/readiness.test.ts`, `deploy/readiness-fixtures.ts`,
`tests/e2e/portal-readiness.anon.spec.ts`, `playwright.config.ts` (`PORTAL_DEMO=1` for the portal web server),
`scripts/image-smoke.sh` (ready-line regex tolerates the lines)

**Intent**: the owner can see the store and the switch in `/api/health/ready`; E2E runs with the door open.

**Contract**: both lines informational, never part of `ready=`; old parsers (`ad-ops-root`, the wrapper's check)
ignore unknown lines.

#### 5. Journal words

**File**: `deploy/engine-line-fixtures.ts` (`PORTAL_ERROR_EREs.fault` gains `demo_request=failed`; the origin-mismatch
ERE gains `demo_request=refused reason=origin cause=mismatch`), the wrapper copies, `journal-seam.test.ts`,
`journal-emitters-scan.test.ts`

**Intent**: a lost link mail counts as a fault; a misconfigured Origin counts with the other JSON doors.

**Contract**: `rejected`, `capped`, `refused` (other reasons) never counted; the clause sentence of
`ORIGIN_MISMATCH_CLAUSE` names „zapis, prośba testera lub demo” (reworded copy, wrapper and module equal).

### Success Criteria:

#### Automated Verification:

- `door.test.ts` (injected clock, transport, `schedule`): each refusal in the stated order with its status and one journal line; the honeypot is checked before the Origin and writes nothing; the 4th request for one address in 24 h → 429 `{"state":"full"}` `capped reason=contact`, the 11th global → `reason=global`; switch off → 404 and no store file created; accepted → 202 before the mail runs, one mail to the normalised address with a `/login/verify?token=` link whose token consumes in the store; RCPT 550 → `rejected`, a connection fault → `failed stage=conn`; no journal line contains `@` or the token; `GET` answers `open` from the switch and never opens the store.
- `gate.test.ts`: `GET`, `HEAD`, `POST /api/demo/request` open; `PUT`, `/api/demo/request/x`, `/api/demo` closed (401); `role-guard-scan.test.ts` green with the new open route.
- `demo-mail.test.ts` and `demo-request.test.ts`: link shape, copy constants, the PRD string „Demo chwilowo pełne, spróbuj jutro”.
- `readiness.test.ts`: `demo_db=absent`, `ok version=1/1`, a fault word; `demo=disabled` without the switch; `ready=` unchanged.
- `deploy/readiness-fixtures.ts` rows: the `ad-ops-root` and wrapper parsers answer `ready=yes problems=none` for a body carrying the two new lines (the rollback proof of old `deploy/` against the new image).
- `journal-seam.test.ts`: `demo_request=failed stage=conn | Error ECONNREFUSED` counts in `faults=`, `demo_request=rejected smtp=550` does not; `demo_request=refused reason=origin cause=mismatch` counts in `origin_mismatch=`.
- Deliberate breaks, each red then restored, meta-check in handoff §3: check the consent after the store write (the „no consent writes nothing” row must go red on the store, not only on the status); swap honeypot and Origin order (the bot row goes red); remove the `POST` pair from `demoRequestOpen` (the full E2E landing-entry row goes red with 401, proving the proxy and not only the unit row).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta (one `anon` row: with the switch the landing shows „Wypróbuj demo”, a consent-less submit is refused in the browser), no retry-only pass (lesson); shellcheck clean.

#### Manual Verification:

- [visual] Landing demo block, desktop 1280 and ~400 px, dark and light: idle, sent, full („Demo chwilowo pełne, spróbuj jutro”), error, and the page with the door closed (block absent, no gap in the layout)

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 4: Read-only portal views with server-side redaction

Driver: impl
Driver why: the pages, builders and leaves exist; the work is role-shaped props and a `readOnly` prop on existing leaves, with serialisation tests written alongside.
Full e2e in phase gate: yes

### Overview

Research §§ 3–5, 8; FR-031, D3/D6/D7/D11/D12. **Engine image affected: yes** (portal). **`deploy/` affected: no.** New
UI components: `DemoStrip`, `ReadOnlyNote`, `ExampleChat` (three); the rest are props on existing leaves. This phase
opens the five pages to demo **in the same commit** as their redaction.

### Changes Required:

#### 1. Shell, nav and gate

**File**: `src/components/reading-desk/demo-strip.tsx` (server), `src/components/reading-desk/app-shell.tsx`
(`role` prop typed `Role`; it does **not** render the strip, see Placement below), `src/components/reading-desk/nav.ts`
(`navLinks("demo")` = the owner's links), `src/app/globals.css` (tokens for the strip if any role is missing),
`src/core/portal/gate.ts` `demoRedirect` (narrowed to `/items/<id>/share` → `/items/<id>`), `src/proxy.ts` (`/login`
for demo → `/`), `src/app/login/actions.ts` `confirmLogin` (demo lands on `next`, default `/`)

**Intent**: a demo always sees which mode it is in, can navigate the owner's pages, and is turned away only from the
share page.

**Contract**: `DemoStrip` binds the kit's `.demo-strip` (status dot, mono uppercase label, description hidden below
800 px; tokens only); copy DESIGN-GAP 3: label „DEMO · TYLKO PODGLĄD”, description „Prawdziwe dane portalu bez
adresów, kwot i treści promptów. Zmiany są wyłączone.” Phase 5 adds the sample control to it.
**Placement (plan-review F1):** `src/app/page.tsx`, `sources/page.tsx`, `settings/page.tsx` and `guests/page.tsx`
render `<AppShell role="owner">` statically, outside their Suspense and before the guard runs, so the shell cannot know
the role there. `DemoStrip` is therefore rendered by each page's **guarded** component (`Dashboard`, `Sources`,
`Settings`, `Guests`, the items list and `Detail`) as the first element it returns when the guard's role is `demo` —
never by the static shell. Those four pages keep `AppShell role="owner"` (the owner's nav is exactly the demo's nav, all
five links being viewable), so no page is restructured and the owner's static shell and nav are byte-identical
(follow-up `guest-access` #4's empty-nav fallback is not spread to four more pages). `app-shell.tsx` changes only its
`role` type to `Role`; `navLinks("demo")` = the owner's links serves the two reader pages.

#### 2. Read-only control and caption

**File**: `src/components/reading-desk/read-only-note.tsx` (server), the leaves `src/app/sources/add-source-form.tsx`,
`remove-source.tsx`, `src/app/settings/filters-form.tsx`, `model-form.tsx`, `pool-form.tsx`, `prompt-editor.tsx`,
`version-list.tsx`, `recipients-form.tsx`, `remove-subscriber.tsx`, `preview-pane.tsx`, `src/app/guests/invite-form.tsx`,
`guest-actions.tsx`, `src/app/dashboard/manual-run.tsx`

**Intent**: FR-031's „widoczne, ale nieaktywne z dopiskiem «W demo tylko podgląd»”, decided by the server page, never
by a client context.

**Contract**: each leaf takes `readOnly?: boolean` (default false, owner output byte-identical); with it every submit
and destructive control is `disabled`, no Server Action is bound (`action` omitted, so no action id ships for it), and
the leaf renders `ReadOnlyNote` with the PRD copy „W demo tylko podgląd”. `ReadOnlyNote` binds the kit's `.callout`
(warning left border, raised surface, small muted text) through tokens; DESIGN-GAP 4 for the treatment. Tests of the
`src/components/reading-desk/` components go under `src/app/shell/` (`renderToStaticMarkup`, the `action-toast.test.ts`
precedent): `vitest.config.ts` `include` does not cover `src/components/**` (plan-review F7).

#### 3. Viewer pages and demo-shaped props

**File**: `src/app/page.tsx`, `src/app/dashboard/*` (`usage-card.tsx`, `manual-wire.ts`, `dashboard-view.tsx`),
`src/core/status/usage.ts` (`redactUsage`), `src/app/sources/page.tsx`, `src/app/settings/page.tsx`,
`src/app/settings/settings-props.ts`, `src/app/guests/page.tsx`, `src/app/guests/guests-props.ts`, a
`*.demo-props.test.ts` beside each builder, `src/app/role-guard-scan.test.ts` (`VIEWER_PAGES` = `page.tsx`,
`sources/page.tsx`, `settings/page.tsx`, `guests/page.tsx`)

**Intent**: each page calls `requireViewer()` first and passes the role into its builder, which returns a demo type on
which the private field cannot exist.

**Contract**:
- Dashboard: `UsageStatus` for demo without `costUsd`, `week.digestCostUsd`, `allAttempts` cost fields (tokens and
  plan % stay, D12); `UsageCard` omits the USD clauses and `USD_NOTE`; the manual-run wire for demo has `log: null`,
  `readOnly`, and the leaf starts no poll; the owner-only tile (phase 5) absent.
- Sources: the real list; add form and „Usuń” `readOnly`.
- Settings: filters, model and pool `readOnly` with the pool's `costUsd` absent; recipients → `DemoRecipientsView`
  with fixed example rows (`odbiorca@przyklad.pl`, `zespol@przyklad.pl`) each marked „przykład” (`TagChip`, DESIGN-GAP
  6) and no real count; prompts → `DemoPromptView` without `text` (model, version count and dates, character count, a
  per-kind description, „dostępne we własnej instancji” from FR-031; descriptions DESIGN-GAP 5), no preview pane
  stream (the pane renders `readOnly`); subscribers section counts kept, removal `readOnly`; test-mail button
  `readOnly`. `settings-props.ts` for demo never calls `effectiveRecipients` or reads a prompt body.
- Guests: `guestsProps(env, now, "demo")` never calls `listGuestsView`; fixed example rows (`gosc@przyklad.pl`, one
  active and one invited) marked „przykład” (D11); invite and actions `readOnly`.

#### 4. Item page example chat

**File**: `src/app/items/[id]/reader-chat.ts` (`chatForRole` gains the demo branch returning the example),
`src/app/items/[id]/example-chat.tsx` (server), `src/app/items/[id]/page.tsx`

**Intent**: D7 — the chat is visible but inactive for demo, with content that never comes from `chat.db`.

**Contract**: `ExampleChat` binds the kit's detail template (panel „Rozmowa o materiale”, tag „PRZYKŁAD”, one
question, one answer, the callout „To podgląd wizualny rozmowy. Nie wysyła wiadomości do modelu.”), a disabled
composer and a disabled „Podsumuj i wyślij”, plus `ReadOnlyNote`; the question and answer are generic (not about the
viewed item; DESIGN-GAP 7). `chatProps` is never called for demo.

### Success Criteria:

#### Automated Verification:

- One serialisation test per builder (`settingsProps`, `guestsProps`, the dashboard props incl. usage and manual wire, `chatForRole`), each over a fixture root seeded with a recipient `secret-recipient@firma.test`, a guest `secret-guest@firma.test`, a prompt body marker `PROMPT-BODY-MARKER`, a cost `0.4242` and a manual log line `LOG-MARKER`: `JSON.stringify(demoProps)` contains none of them, contains only `@przyklad.pl` addresses, and the owner variant still contains each (the test proves both sides).
- Leaf tests: each `readOnly` leaf renders its controls `disabled`, binds no action and shows „W demo tylko podgląd”; without the prop the rendered output equals today's (snapshot of one form per page).
- `gate.test.ts`: demo on `/`, `/sources`, `/settings`, `/guests` passes; `/items/x/share` → `/items/x`; guest rows unchanged; `/login` for demo → `/`.
- `role-guard-scan.test.ts`: the four viewer pages pass with `requireViewer`, `ownerPages` + `viewerPages` floor ≥5 holds, a viewer page fixture using `requireOwner` is reported.
- `ui-literals.test.ts` green (no literal colour or bracketed value in the three new components).
- Deliberate breaks, each red then restored, meta-check in handoff §3: pass `"owner"` instead of the role into `settingsProps` (the serialisation test goes red on `secret-recipient@firma.test` and the prompt marker); hide the recipients field with CSS only in the demo branch (the test stays red because the value is still in the props — the meta-check states this is the point); drop `requireViewer()` from `src/app/sources/page.tsx` (the scan goes red on the real tree).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta (owner specs unchanged and green), no retry-only pass (lesson).

#### Manual Verification:

- [visual] Demo views, desktop 1280 and ~400 px, dark and light: the strip on `/`, `/sources`, `/settings`, `/guests`, `/items`, `/items/<id>`; the dashboard usage card without USD and the manual-run card read-only; sources with the inactive add form and „Usuń”; every settings section read-only (filters, model, pool, prompt description with „dostępne we własnej instancji”, recipients example rows „przykład”, subscribers counts, test mail); guests example rows; the item page example chat; and the owner's same pages unchanged
- [reviewer] No private value is decided in a client component: every demo branch lives in a server file (`*-props.ts`, `page.tsx`, `reader-chat.ts`, `usage.ts`), and no client leaf imports `src/core` (`usage-imports.test.ts`, `manual-imports.test.ts` green)

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 5: Sample to the confirmed address, owner contacts and tile, ops words, docs and seam sweep

Driver: impl
Driver why: the sample composes existing mail, edition and store pieces, and the owner side follows the `/guests` and S-07 subscriber patterns; tests are written alongside.
Full e2e in phase gate: yes

### Overview

FR-032, FR-033, research §§ 6–7, handoff decision 5. **Engine image affected: yes** (portal). **`deploy/` affected:
yes** (fault ERE words, `ad-ops-root` `cmd_runs`). New UI: the sample control in the strip, the contacts section, the
tile (three). The last `impl` phase: the seam sweep row lives here.

### Changes Required:

#### 1. The sample

**File**: `src/core/demo/sample.ts` (`sendDemoSample`), `src/core/demo/sample.test.ts`, `src/core/mail/demo-mail.ts`
(`composeDemoSampleMail`), `src/components/reading-desk/demo-sample.tsx` (client leaf in the strip),
`src/components/reading-desk/demo-strip.tsx`, `src/app/demo-actions.ts` (`sendDemoSampleAction`, `requireDemo()`
first), `src/lib/demo-sample.ts` (copy, client-safe), `src/app/role-guard-scan.test.ts` (`DEMO_ACTIONS`)

**Intent**: FR-032 — one button mails the latest sent edition, subscriber version, only to the address the session
proved; nothing from the request picks the address.

**Contract**: the action takes no argument; it passes the session token of the cookie `requireDemo()` returned
(`Session.cookie.value`) and nothing else from the request: `sendDemoSample({ env, root, sessionToken, now,
transport })` resolves `{contactId, address}` through `sessionContact(sessionToken, now)` (null — session ended or
contact removed meanwhile — → `refused reason=session`, nothing sent; plan-review F3); `sampleAllowed` (capped → `capped reason=contact|global`, the action answers
„Demo chwilowo pełne, spróbuj jutro” for global and „Próbka już wysłana dziś — następna jutro.” for contact,
DESIGN-GAP 8); `withEditionsRead` → `latestSent()` (none or absent → `none`, copy „Jeszcze nie ma wysłanego wydania.”);
the file `join(engineRoot, edition.path)`; `stripOwnerSections` + `composeDigestMail({ week, slot, markdown, footer })`
with a demo footer and subject prefix „[Próbka] ” (DESIGN-GAP 9: footer „Ta próbka przyszła, bo poprosiłeś o nią w
demo AI Digest. Nie zapisuje Cię na żadną listę.”), no `List-Unsubscribe`; one synchronous send through the portal's
transport, closed in `finally`; `recordSample` with `sent`, `failed` (certain, the slot is not consumed: the row is
`failed` and `sampleAllowed` counts only `sent|uncertain`) or `uncertain` (counts). Journal `portal:
demo_sample=<sent|refused|capped|failed|uncertain|busy|none>[ reason=<w>][ smtp=<code>][ | Name CODE]`, never an
address. The leaf uses `guardAction`, `useActionMessage` (`src/lib/action-message.ts` rule: success = toast, refusal
inline).

#### 2. Owner contacts and tile

**File**: `src/app/guests/demo-contacts.tsx` (server section), `src/app/guests/remove-demo-contact.tsx` (client leaf
over `ConfirmDelete`), `src/app/guests/actions.ts` (`removeDemoContactAction`, `requireOwner()` first, through
`removeDemoContact`), `src/app/guests/guests-props.ts` (owner: contacts view; absent store = empty, fault =
„niedostępne”), `src/app/dashboard/demo-tile.tsx`, `src/app/page.tsx` / `dashboard-view.tsx`

**Intent**: FR-033 — the owner lists contacts (address, first entry, entries) with removal, and sees new ones on
„Przegląd”; demo never sees either.

**Contract**: section heading „Kontakty demo” (DESIGN-GAP 11) under the guests list, owner role only; the removal by
the row's address through `ConfirmDelete` (`afterDelete` focus to the section heading); journal `portal:
demo_admin=remove result=<ok|not_found|invalid|busy|failed>`. Tile: one `StatTile` „Demo: N nowych w 7 dni” (PRD copy)
in its own row directly under `MetricStrip`, owner only, `countNew7d` (absent store → 0, fault → „—”; DESIGN-GAP 12
for the placement).

#### 3. Ops words and docs

**File**: `deploy/engine-line-fixtures.ts` (`fault` gains `demo_sample=failed|uncertain` and `demo_admin=remove
result=failed`), the wrapper copy, `deploy/ops/ad-ops-root` `cmd_runs` (portal words `demo_request=`, `demo_sample=`,
`demo_admin=`, `demo_db=`), its test, `journal-seam.test.ts`, `journal-emitters-scan.test.ts`, `AGENTS.md` (one
„Demo account (S-10, `demo-account`)” bullet and the `pnpm run demo` command; Project Structure role/gate lines),
`deploy/README.md` § 16 (`PORTAL_DEMO`, consent acceptance first, `demo_db=`/`demo=` readiness lines) and § 17 (demo.db
not backed up, by design for now), `context/changes/demo-account/follow-ups/review-fixes.md` (S-03 forward note:
third role in `Role`/`Caller`, `chatForRole`, the chat pool gate must keep demo out; the backup follow-up with its
trigger; the **re-armed** `readBoundedBody` follow-up — `2026-11-29-audit-m3-fixes` „next change to
`public-form.ts`” fired by phase 3's `WindowKind` edit, deferred because no owner route is edited, new `Trigger:` an
edit of one of the four owner routes or the next change to `public-form.ts`; and `2026-11-23-portal-client-errors` #9
„a new portal route” — `/api/demo/request` is an API route, not a page pattern of `ROUTE_PATTERNS`, so the `FIXED`
duplicate stays, re-armed with the same trigger; plan-review F6)

**Intent**: every new failure word counts, `ssh ad-ops runs` keeps the lines, the docs match the code.

**Contract**: the emitters scan green; the `ad-ops-root` copy equality tests green.

#### 4. Seam sweep

**File**: the whole slice diff

**Intent**: leave no duplicate helper, stale comment, kit or fixture row from phases 1–4.

**Contract**: greps recorded in handoff §3: a second address normaliser or door helper copy (`readBoundedBody`,
`honeypotFilled`, `originCause` defined outside `public-form.ts`); a `Role`-like union outside `roles.ts`
(`"owner" | "guest"` literal types); two `LOGIN_TOKEN_TTL_MIN`; comments still saying „two roles”, „two cookies”,
„five pages” or „demo goes to /items”; `AGENTS.md`/`deploy/README.md` lines naming three open door pairs or the old
readiness last line; follow-up `guest-access` #6 items still present (dead functions, `request-error.ts` union).

### Success Criteria:

#### Automated Verification:

- `sample.test.ts` (in-process `smtp-server` as in `run-send.test.ts`, plus a fake transport): one mail to the session's address only (resolved from the session token; an ended session → `refused reason=session`, nothing sent), subject starting „[Próbka] ”, body without „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami”, the demo footer, no `List-Unsubscribe` header; a second sample the same day → `capped reason=contact`, the 6th global → `reason=global`; a certain failure does not consume the slot, an uncertain one does; no edition / absent `editions.db` → `none`; no line contains `@`.
- `role-guard-scan.test.ts`: `sendDemoSampleAction` passes as a demo action; a fixture demo action guarded by `requireOwner` is reported; `removeDemoContactAction` counts as an owner action.
- `guests-props` / dashboard tests: the owner view lists only contacts with an entry, newest first, and counts new ones over 7 days; the demo variant carries neither the contacts nor the tile (serialisation row extended: a seeded contact `lead@firma.test` absent from demo props).
- `journal-seam.test.ts`: `demo_sample=failed`, `demo_sample=uncertain`, `demo_admin=remove result=failed` count in `faults=`; `demo_sample=capped`, `=none` do not; `ad-ops-root` tests keep the four words.
- Seam-sweep greps recorded in handoff §3.
- Deliberate breaks, each red then restored, meta-check in handoff §3: take the sample address from a form field instead of the session row (the „only the session's address” row must go red with a forged field); count `failed` samples against the limit (the certain-failure row goes red); render the tile for demo (the demo serialisation row goes red).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta, no retry-only pass (lesson); `install-ops.test.sh` → `ALL PASSED`, shellcheck clean.

#### Manual Verification:

- [visual] Sample control in the strip, desktop 1280 and ~400 px, dark and light: idle, sending, sent (toast), already sent today, demo full, no edition yet, error; owner `/guests` „Kontakty demo”: empty, two rows, „niedostępne”, the removal dialog; „Przegląd” tile with 0 and N
- [human] Owner accepts the proposed copy (DESIGN-GAP 1–12 as listed in `change.md` § Design gaps: landing block, consent text, strip label, read-only caption, prompt descriptions, example rows, example chat, sample states, sample subject/footer, link mail intro, contacts heading, tile placement) and the `[human-review]` decisions 2, 3, 4, 6 and 7 of this plan (retention clock from the last entry, backup out, door switch, sessions survive the switch, per-address „full” answer)
- [reviewer] Seam sweep: duplicated helpers, stale comments, stale kit/fixture rows, `AGENTS.md` and `deploy/README.md` match the code for the store, the role, the door pairs, the readiness lines and the daily step
- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 ops-check`
- [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  251 passed (251)` seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 gate`, expected baseline + the new files of this change
- [human] Post-ship: the ship step's `scripts/prod-reinstall-local.sh` ran (deploy/ reinstalled); the next daily run's journal (`ssh ad-ops runs`) shows the `demo-prune` step with `demo: prune … store=absent` or a `demo: prune deleted=` line and no `demo-prune` reason — blocks: none
- [human] Consent and go-live: the owner accepts or edits the consent text (OQ6, DESIGN-GAP 2 in `src/lib/demo-request.ts`), then sets `PORTAL_DEMO=1` in `portal.env` and restarts the portal; `/api/health/ready` shows `demo=enabled`; the first real entry arrives and „Kontakty demo” lists it — blocks: none
- [human] Backup decision (D16): the owner keeps `demo.db` out of the people backup or asks for the follow-up (own flag, regex widening, a new pull-script copy on the home device in one sitting; `follow-ups/review-fixes.md`) — blocks: none

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Phase 6: E2E — demo entry, read-only views, refusals and the sample

Driver: e2e
Driver why: the risk crosses the public proxy gate, the door route, the login confirm, three cookies, the redaction in the RSC payload and the server refusals, and it exists only in the rendered app; the feature is built by phases 1–5 and the contract says E2E=on (no test-plan risk id: the frozen test plan predates the portal; nearest risk 7 „dane wrażliwe wyciekają”).
Full e2e in phase gate: yes

### Overview

The browser proof of US-04 and FR-030–FR-033. **Engine image affected: no. `deploy/` affected: no.**

### Changes Required:

#### 1. Specs and support

**File**: `tests/e2e/demo-entry.anon.spec.ts`, `tests/e2e/demo-readonly.spec.ts` (new project `demo`, after `guests`,
before `feedback`), `tests/e2e/demo-sample.spec.ts` (new project `demo-sample`, last), `tests/e2e/support/demo.ts`
(login through the door and the sink), `tests/e2e/support/seed-constants.ts` (sink-only addresses
`zzdemo-…@reader.invalid`, the private markers), `tests/e2e/support/engine-seed.ts` (deletes `demo.db*`; seeds a
recipient list, a guest and a prompt version carrying the markers of phase 4 so the HTML check has something to
miss), `playwright.config.ts` (projects)

**Intent**: drive the real chain and prove, in the HTML and RSC payload the browser receives, that demo sees the
pages and none of the private values, and that every write is refused by the server even when the UI is bypassed.

**Contract**:
- Entry (`anon`): the landing block → address + consent → sink mail → `/login/verify` → `/` with the strip; a 4th
  request for the same address → „Demo chwilowo pełne, spróbuj jutro”; without consent the browser and the door
  refuse. The suite's total demo links stay ≤ 10 (global limit): one login per spec file reused across its tests,
  `demo.db` deleted by the seed at the start.
- Read-only (`demo`): for `/`, `/sources`, `/settings`, `/guests`, `/items/<id>`: status 200, the strip visible, the
  response body (`page.request.get` of the page, the full HTML with the RSC payload) contains none of the seeded
  markers (addresses, `PROMPT-BODY-MARKER`, the seeded cost, `LOG-MARKER`) and contains „W demo tylko podgląd”;
  `/items/<id>/share` lands on `/items/<id>`.
- Refusals (`demo`): `POST` to `/api/items/<id>/chat`, `/api/items/<id>/share`, `/api/settings/preview` and `GET
  /api/manual-run` with the demo cookie → 403 `{"error":"forbidden"}`. Server Actions (plan-review F2): a demo page's
  `readOnly` form binds no action, so removing `disabled` there submits nothing and proves nothing. Instead each case
  loads the **owner's** page (`/sources`, `/settings`, `/`) in a fresh context with the owner storage state, so the
  form carries its real bound action, then replaces the context's cookies with the demo cookie only
  (`context.clearCookies()` + `addCookies`) and submits „Dodaj źródło”, „Zapisz” of the filters and „Uruchom” of the
  manual run; the action runs under the demo session and `requireOwner` must refuse it: the source list, the filters
  and the spool are unchanged afterwards (read back as the owner) and the response is the redirect to `/items`.
- Owner (`chromium`, reuses `owner.json`): „Kontakty demo” lists the demo address with entries ≥1; removal ends it
  (the demo context is sent to `/login` on its next navigation); the tile shows N ≥ 1.
- Sample (`demo-sample`, last project): `tests/e2e/support/edition-send.ts` runs `build-digest` and `send` through tsx
  on the E2E engine root (the `list-send.ts` pattern; refuses an empty, relative or repo root) so an edition is sent;
  „Wyślij mi próbkę” → one sink mail to the demo address only, subject „[Próbka] …”, no owner sections; a second click
  → the „already sent today” copy.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/demo-entry.anon.spec.ts tests/e2e/demo-readonly.spec.ts tests/e2e/demo-sample.spec.ts` green from a cold server.
- Deliberate breaks, each red then restored before the specs are committed, quoted in handoff §3: pass `"owner"` into `settingsProps` for demo (red on the recipient marker in the `/settings` HTML); remove `await requireOwner()` from `addSourceAction` (red on the unchanged source list — the meta-check names that the scan would also go red, so the E2E row proves the runtime, not only the structure); drop the demo branch from `demoRedirect` (red on the share redirect row); take the sample address from a field (red on the recipient row).
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + this change's E2E delta, no retry-only pass (lesson).

#### Manual Verification:

- [reviewer] The specs write nothing under `data/`, use only sink-only addresses, keep the suite's demo links ≤ 10 per run, and leave no other spec's state changed (the `demo-sample` project runs last; editions written only there)
- [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `142 passed (3.1m)` seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 e2e`, expected 142 + this change's E2E delta, no flaky (lesson)

**Implementation Note**: phase commit only on the local gate, including the full E2E.

---

## Testing Strategy

### Unit Tests:

- Store: limits per contact and global with the 24 h edge, hashes only, consume once, session 7 days, prune at 365 /
  7 days, removal cascade.
- Role: precedence in `sessionRole`, caller, logout and proxy; three guards; scan fixtures per guard class.
- Door: check order, honeypot first, switch, capped answers, mail after the answer, no address in lines.
- Redaction: one serialisation test per builder, both sides (owner keeps, demo lacks).
- Sample: the session's address only, limits, failed vs uncertain, owner sections stripped, no unsubscribe header.

### Integration Tests:

- In-process `smtp-server`: the sample mail on the wire.
- Wrapper: `demo-prune` advisory with fake docker; installer container test.
- Playwright: the full suite in phases 2–6; the demo specs in phase 6.

### Manual Testing Steps:

1. Visual rows 3.9, 4.8, 5.8 (both themes, 1280 and ~400 px).
2. Owner copy and decisions row 5.9; consent and go-live row 5.14; backup row 5.15.
3. Post-ship journal row 5.13.

## Performance Considerations

The demo session lookup adds one indexed read of `demo.db` only when neither the owner nor the guest cookie proves a
role and only when the file exists, so owner and guest requests are unchanged. The sample is one synchronous mail
(bounded by the transport timeout), at most 5 per day.

## Migration Notes

New file `data/demo.db`, own forward-only track `src/core/db/demo-migrations/` (`0001_demo.sql`, `IF NOT EXISTS`),
created by the first door request only; no existing table altered, so no populated-table proof. Profile § 2 has no
post-migration command. `deploy/` reaches the server only through `scripts/prod-reinstall-local.sh <sha>` (ship step).

## References

- Research: `context/changes/demo-account/research.md`; change identity: `context/changes/demo-account/change.md`
- PRD: `context/foundation/prd-v4.md` US-04, FR-030–FR-033, Business Logic „Konto demo”, Access Control, OQ6;
  roadmap `### S-10`; ledger H-341
- Precedents: `context/archive/2026-11-28-guest-access/plan.md` (role gate, scan), `context/archive/2026-12-02-newsletter-delivery/plan.md`
  (format, store, mail), `context/archive/2026-11-30-tester-request-form/` (door)
- Code: `src/app/session.ts`, `src/core/portal/login.ts`, `src/proxy.ts`, `src/core/portal/gate.ts`,
  `src/app/role-guard-scan.test.ts`, `src/core/db/guests.ts`, `src/core/portal/public-form.ts`,
  `src/core/newsletter/door.ts`, `src/core/mail/list-mail.ts`, `src/core/db/editions.ts`, `src/app/settings/settings-props.ts`,
  `src/app/guests/guests-props.ts`, `src/core/status/usage.ts`, `deploy/systemd/ai-digest-run.sh`
- Design: `designs/signal/dist/app/index.html` `.demo-strip`, `app.css` `.callout`/`.tag`, `app.js` detail template

## Known risks

- A per-address „full” answer tells a visitor that an address was used three times today (the PRD asks for the
  message past the per-person limit); accepted, decision 7.
- The landing block depends on a client fetch; with JavaScript off the visitor sees only the noscript note.
- After a rollback to `ce38697` the reinstalled wrapper mails a daily advisory `demo-prune` until roll-forward.
- The E2E global link limit (10) bounds the number of demo logins per run; a future spec must reuse a session. The
  per-process `windowAllows("demo")` (10 per 10 min) counts every passing request of the whole suite on one server
  (phase 3's anon row, phase 6's four entry requests, the logins): about 7 today — a new demo request in any spec must
  be counted against both (plan-review F8).
- Phase 4 is the largest phase (three new components, `readOnly` on thirteen leaves, four builders, the item example
  chat). If one agent cannot finish it, the only safe split is per page group (e.g. dashboard + sources + items, then
  settings + guests), each group leaving `demoRedirect` and switching to `requireViewer` only in the commit that
  redacts it, so decision 8 still holds (plan-review F9).
- Turning the switch off closes the door only; live demo sessions run to their 7 days (decision 6); the owner ends one
  by removing the contact.
- One SMTP account carries the digest, alarms, sign-up, tester, share, list and now demo links and samples (≤ 15 mails
  a day by the limits).

## Autonomous decisions

1. **Store `data/demo.db` on its own track; one `.immediate()` transaction per request and per consume** (research
   § 6, handoff decision 1). Rejected: `guests-migrations/0002` (previous image reads `guests.db` as `DB_TOO_NEW`,
   guest login breaks after rollback). Would change: the owner wanting one people list and accepting that break.
2. **Retention: 12 months from the last entry; never-entered addresses after 7 days** `[human-review]` (PRD FR-033
   „12 miesięcy na podstawie zgody” is silent on the start; each entry re-ticks consent, so consent is renewed at the
   last entry). Rejected: from the first consent (a returning prospect would be deleted while active). Would change:
   the owner reading „na podstawie zgody” as from the first consent. Row 5.9.
3. **`demo.db` out of the people backup in this slice** `[human-review]` (D16 „jeśli plan tak zdecyduje”). Why:
   widening `SNAP_FILE_RE`/`SUMS_LINE_RE` needs the owner's pull-script copy on the home device in the same sitting
   and fails the snapshot between deploy and reinstall while the people flag is on. Against the owner's default
   wording „w tej samej kopii osób” — hence the tag and row 5.15. Would change: the owner asking for it (follow-up with
   its own flag and a frozen-regex test).
4. **The door ships closed behind `PORTAL_DEMO=1` in `portal.env`** `[human-review]` (OQ6 „pierwsze wejście na
   produkcji czeka na akceptację”). The landing block is hidden by a client fetch (`GET /api/demo/request`), because
   the landing is static and reads no store or env at request time. Rejected: shipping the CTA live with a proposed
   text; a build-time flag (needs a rebuild to open). Would change: the owner accepting the text before the ship (then
   the owner sets the switch at once). Rows 5.9, 5.14.
5. **Read guard `requireViewer()` for `/`, `/sources`, `/settings`, `/guests`; `requireDemo()` for the sample;
   `requireOwner` and `routeSession` untouched** (research § 3). Rejected: widening `requireOwner`/`requireReader`.
   Would change: a page found that must stay closed to demo (it keeps `requireOwner`).
6. **The switch gates new entries only; live sessions survive it** `[human-review]`. Rejected: checking the switch in
   `sessionRole` (a second env read on every request, and a lockout the owner did not ask for). Would change: the
   owner wanting an emergency „close demo now” (then `sessionRole` checks the switch). Row 5.9.
7. **Past the per-address or the global limit the door answers 429 `{"state":"full"}` and the form shows the PRD copy**
   `[human-review]` (FR-030 literal). Rejected: the newsletter's quiet 202 (contradicts FR-030's visible message).
   Would change: the owner preferring no enumeration signal (then a quiet 202 for the per-address cap only). Row 5.9.
8. **Demo never reaches an unredacted owner page in any commit**: phase 2 treats demo like a guest; phase 4 opens the
   pages together with their redaction. Rejected: switching the guards in phase 2 (an intermediate commit would leak).
9. **Owner contacts on `/guests`, tile in its own row under `MetricStrip`** (research § 7; DESIGN-GAP 11, 12).
   Rejected: an 8th `/settings` section (index fixed at 7, section 07 counts only); a fifth strip cell (breaks the 2×2
   grid). Would change: the design source placing them elsewhere.
10. **Sample: synchronous in the Server Action; a certain failure does not consume the daily slot, an uncertain one
    does** (FR-032; same side as the newsletter's „never re-send an uncertain mail”). Rejected: `after()` (the demo
    would see „wysłano” for a mail that failed). Would change: transport latency making the action slow.
11. **`demo_db` gets a readiness line only, no `ssh ad-ops status` key or check alarm** (research § 6; `prod-verify.sh`
    `mkeys` would print „missing” for the M-3 group until reinstall). Would change: a demo-store fault seen in
    production without a daily `faults=` count.
12. **Follow-ups taken: `guest-access` #5 (scan page rule) and #6 (role unions, dead `readSessionCookie` and
    `findGuestByAddress`, the duplicate `LOGIN_TOKEN_TTL_MIN`); carried: `audit-s09-fixes` #1 (no route edited),
    `guest-access` #4 and #7 (no new nav link).** Would change: a route edit (then the `readBoundedBody` swap comes
    with it).
13. **Six phases** (research's shape; phase 4 holds three new UI components plus props on thirteen existing leaves —
    at the split threshold, not over it). The skill's interview (complexity, questions, phase approval) decided in
    place: HIGH complexity, zero questions (H-341, change.md and research settle every product choice; the rest are
    `[human-review]` decisions above). Roadmap row S-10 → `planning`, committed with the plan.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Demo store, operations, CLI and daily prune

#### Automated

- [x] 1.1 `demo.test.ts`: the file is created only by a writer and `withDemoRead` answers `none` without creating it; `requestLink` caps the 4th request for one contact within 24 h (`capped: "contact"`) and the 11th global one (`capped: "global"`), and allows again after 24 h; a capped request writes no contact, request or token row; a token is stored only as a 64-hex hash; `consumeToken` twice → second `invalid`, expired → `invalid`; consume sets `entries`, `first_entry_at` once and `last_entry_at` each time; a session expires after 7 days; `sampleAllowed` caps the 2nd sample of a contact and the 6th global one within 24 h; `removeContact` ends that contact's session and keeps the global request count; `prune` deletes a contact 366 days after its last entry and keeps one at 364, deletes a never-entered contact after 7 days, keeps request rows younger than 2 days; `read-only.test.ts` row for the demo track (exact length, `DB_TOO_NEW` on a newer file). — 01861bd2
- [x] 1.2 `operations.test.ts` / `run-demo.test.ts`: every line is fixed words and counts except `list`; `store=absent` exit 0; `remove` of an unknown address exit 1; usage exit 2; a busy store exit 2 with ` | Name CODE`. — 01861bd2
- [x] 1.3 `ai-digest-run.test.ts`: the daily run calls `demo prune` after `newsletter prune`; exit 2 of the step → reason `demo-prune`, the stamp still written (advisory); the old image's usage output (`unknown command`) → `demo-prune`, never `demo-prune-exit2`; the advisory sets of the wrapper and `ADVISORY_REASONS` equal; `run-notify-failure.test.ts` sentence present. — 01861bd2
- [x] 1.4 `run-backup.test.ts`: with `data/demo.db` present the snapshot's file names and `SHA256SUMS` names equal the frozen set (no `demo`), with and without `AI_DIGEST_BACKUP_PEOPLE=1`. — 01861bd2
- [x] 1.5 [partial: breaks 1 and 3 red then restored; break 2 (`.immediate()`) stays green, see handoff §3] Deliberate breaks, each red then restored, meta-check in handoff §3: count requests per contact without the 24 h bound (the after-24 h row must go red, not only the cap row); drop `.immediate()` from `consumeToken` and run two consumes of one token concurrently through two handles (the second-consume row must go red, or the meta-check states why the test cannot prove it and names the stronger proof); remove `demo-prune` from `only_advisory_reasons` (the advisory row must go red on the stamp, not only on the reason word). — accepted by impl-review as a recorded limitation (follow-up 6; the row's „or” clause: meta-check and stronger proof named)
- [x] 1.6 Gate: lint, typecheck, Vitest baseline (251 files / 5122 tests) + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`); `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` → `ALL PASSED`; shellcheck (AGENTS.md command) clean. — 01861bd2

#### Manual

- [x] 1.7 [reviewer] Rollback proof: `git grep -n "demo" ce386970efa9ba539864cec02fedfd7d3ef740c1 -- src/core/db src/core/portal src/proxy.ts next.config.ts` names no `demo.db`, `demo-migrations` or demo cookie, so the previous image never opens `data/demo.db` and treats a demo cookie as absent — impl-review: 0 hits; runtime proof on a root with demo.db and a live demo session (old `sessionRole` → null, `checkReadiness` ready=yes, backup without demo.db)
- [x] 1.8 [reviewer] (CI at ship) ci-local image: the new track is in the image — regex `^PASS: demo track in the image$`; the sibling line `PASS: guests track in the image` was seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 image`; at ship: `PASS: demo track in the image` seen in `scripts/ci-local.sh --log 6ad6debfc86e6fe305f5b50fabea1f472a2b89db image` — CI ci-local@6ad6deb

### Phase 2: Third role, demo cookie, login confirm and the guard net

#### Automated

- [x] 2.1 `login.test.ts`: a demo token confirms only when `demo.db` exists and logs `role=demo`; an owner or guest token never reaches the demo store; `sessionRole` with owner + demo cookies → owner, guest + demo → guest, demo alone → demo, a demo-store fault → null and one `demo_db=error op=session` line; `confirmLogin` sets `__Host-ai_digest_demo` (secure) with `maxAge` 604800 and redirects to `/items`; `logout` clears the demo cookie and ends the row. — da15c41c
- [x] 2.2 `session.test.ts` (mocked `cookies`/`redirect`): `requireOwner` with a demo session redirects to `/items` before any caller code; `requireViewer` passes owner and demo, sends guest to `/items` and none to `/login`; `requireDemo` passes demo only; `routeSession("owner")` → 403 for demo; `routeSession("reader")` → demo session. — da15c41c
- [x] 2.3 `gate.test.ts` / `proxy.test.ts`: a demo cookie on `/`, `/sources`, `/settings`, `/guests`, `/items/x/share` → `/items`; `/items` and `/items/x` pass; `/login` → `/items`; `callerFromCookieHeader` precedence rows; `client-error.test.ts` `caller=demo` capped at 20. — da15c41c
- [x] 2.4 `role-guard-scan.test.ts`: the real tree passes; every new self-test fixture is reported with its message; the floors hold. — da15c41c
- [x] 2.5 `journal-seam.test.ts`: `demo_db=error | SqliteError SQLITE_CORRUPT` counts in `faults=`, `demo_db=busy` does not, `caller=demo` counts in neither client field; `journal-emitters-scan.test.ts` green. — da15c41c
- [x] 2.6 Deliberate breaks, each red then restored, meta-check in handoff §3: make `requireOwner` accept `role !== "guest"` (the demo row of `session.test.ts` must go red; the meta-check names that the scan alone cannot catch it); put the demo lookup before the guest lookup in `sessionRole` (the guest + demo precedence row goes red); remove `await requireOwner()` from one real Server Action (the scan goes red on the real tree, not only a fixture); drop `/guests` from `demoRedirect` (the gate row goes red). — da15c41c
- [x] 2.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta (0 expected), no retry-only pass (lesson); `install-ops.test.sh` and shellcheck clean (wrapper copy changed). — da15c41c

#### Manual

- [x] 2.8 [reviewer] The precedence owner > guest > demo is the same in `sessionRole`, `callerFromCookieHeader`, `logout` and the proxy, and no owner Server Action or route file changed in this phase (`git diff --stat` of the phase commit lists none of `src/app/**/actions.ts` bodies or `src/app/api/**/route.ts` except tests) — impl-review: precedence equal in all four; phase-2 commit touches only `confirmLogin` among actions, no owner route

### Phase 3: Public demo door, login mail, switch and landing entry

#### Automated

- [x] 3.1 `door.test.ts` (injected clock, transport, `schedule`): each refusal in the stated order with its status and one journal line; the honeypot is checked before the Origin and writes nothing; the 4th request for one address in 24 h → 429 `{"state":"full"}` `capped reason=contact`, the 11th global → `reason=global`; switch off → 404 and no store file created; accepted → 202 before the mail runs, one mail to the normalised address with a `/login/verify?token=` link whose token consumes in the store; RCPT 550 → `rejected`, a connection fault → `failed stage=conn`; no journal line contains `@` or the token; `GET` answers `open` from the switch and never opens the store. — a4901c8d
- [x] 3.2 `gate.test.ts`: `GET`, `HEAD`, `POST /api/demo/request` open; `PUT`, `/api/demo/request/x`, `/api/demo` closed (401); `role-guard-scan.test.ts` green with the new open route. — a4901c8d
- [x] 3.3 `demo-mail.test.ts` and `demo-request.test.ts`: link shape, copy constants, the PRD string „Demo chwilowo pełne, spróbuj jutro”. — a4901c8d
- [x] 3.4 `readiness.test.ts`: `demo_db=absent`, `ok version=1/1`, a fault word; `demo=disabled` without the switch; `ready=` unchanged. — a4901c8d
- [x] 3.5 `deploy/readiness-fixtures.ts` rows: the `ad-ops-root` and wrapper parsers answer `ready=yes problems=none` for a body carrying the two new lines (the rollback proof of old `deploy/` against the new image). — a4901c8d
- [x] 3.6 `journal-seam.test.ts`: `demo_request=failed stage=conn | Error ECONNREFUSED` counts in `faults=`, `demo_request=rejected smtp=550` does not; `demo_request=refused reason=origin cause=mismatch` counts in `origin_mismatch=`. — a4901c8d
- [x] 3.7 Deliberate breaks, each red then restored, meta-check in handoff §3: check the consent after the store write (the „no consent writes nothing” row must go red on the store, not only on the status); swap honeypot and Origin order (the bot row goes red); remove the `POST` pair from `demoRequestOpen` (the full E2E landing-entry row goes red with 401, proving the proxy and not only the unit row). — a4901c8d
- [x] 3.8 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta (one `anon` row: with the switch the landing shows „Wypróbuj demo”, a consent-less submit is refused in the browser), no retry-only pass (lesson); shellcheck clean. — a4901c8d

#### Manual

- [x] 3.9 [visual] Landing demo block, desktop 1280 and ~400 px, dark and light: idle, sent, full („Demo chwilowo pełne, spróbuj jutro”), error, and the page with the door closed (block absent, no gap in the layout) — captured `reviews/visual-review.md` (landing is dark-only; one CSS fix)

### Phase 4: Read-only portal views with server-side redaction

#### Automated

- [x] 4.1 One serialisation test per builder (`settingsProps`, `guestsProps`, the dashboard props incl. usage and manual wire, `chatForRole`), each over a fixture root seeded with a recipient `secret-recipient@firma.test`, a guest `secret-guest@firma.test`, a prompt body marker `PROMPT-BODY-MARKER`, a cost `0.4242` and a manual log line `LOG-MARKER`: `JSON.stringify(demoProps)` contains none of them, contains only `@przyklad.pl` addresses, and the owner variant still contains each (the test proves both sides). — 5733b3de
- [x] 4.2 Leaf tests: each `readOnly` leaf renders its controls `disabled`, binds no action and shows „W demo tylko podgląd”; without the prop the rendered output equals today's (snapshot of one form per page). — 5733b3de
- [x] 4.3 `gate.test.ts`: demo on `/`, `/sources`, `/settings`, `/guests` passes; `/items/x/share` → `/items/x`; guest rows unchanged; `/login` for demo → `/`. — 5733b3de
- [x] 4.4 `role-guard-scan.test.ts`: the four viewer pages pass with `requireViewer`, `ownerPages` + `viewerPages` floor ≥5 holds, a viewer page fixture using `requireOwner` is reported. — 5733b3de
- [x] 4.5 `ui-literals.test.ts` green (no literal colour or bracketed value in the three new components). — 5733b3de
- [x] 4.6 Deliberate breaks, each red then restored, meta-check in handoff §3: pass `"owner"` instead of the role into `settingsProps` (the serialisation test goes red on `secret-recipient@firma.test` and the prompt marker); hide the recipients field with CSS only in the demo branch (the test stays red because the value is still in the props — the meta-check states this is the point); drop `requireViewer()` from `src/app/sources/page.tsx` (the scan goes red on the real tree). — 5733b3de
- [x] 4.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta (owner specs unchanged and green), no retry-only pass (lesson). — 5733b3de

#### Manual

- [x] 4.8 [visual] Demo views, desktop 1280 and ~400 px, dark and light: the strip on `/`, `/sources`, `/settings`, `/guests`, `/items`, `/items/<id>`; the dashboard usage card without USD and the manual-run card read-only; sources with the inactive add form and „Usuń”; every settings section read-only (filters, model, pool, prompt description with „dostępne we własnej instancji”, recipients example rows „przykład”, subscribers counts, test mail); guests example rows; the item page example chat; and the owner's same pages unchanged — captured `reviews/visual-review.md` (usage card shown without usage rows; strip fix)
- [x] 4.9 [reviewer] No private value is decided in a client component: every demo branch lives in a server file (`*-props.ts`, `page.tsx`, `reader-chat.ts`, `usage.ts`), and no client leaf imports `src/core` (`usage-imports.test.ts`, `manual-imports.test.ts` green) — impl-review: demo branches only in server files; no client leaf of the diff imports `src/core`

### Phase 5: Sample to the confirmed address, owner contacts and tile, ops words, docs and seam sweep

#### Automated

- [x] 5.1 `sample.test.ts` (in-process `smtp-server` as in `run-send.test.ts`, plus a fake transport): one mail to the session's address only (resolved from the session token; an ended session → `refused reason=session`, nothing sent), subject starting „[Próbka] ”, body without „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami”, the demo footer, no `List-Unsubscribe` header; a second sample the same day → `capped reason=contact`, the 6th global → `reason=global`; a certain failure does not consume the slot, an uncertain one does; no edition / absent `editions.db` → `none`; no line contains `@`. — a252e439
- [x] 5.2 `role-guard-scan.test.ts`: `sendDemoSampleAction` passes as a demo action; a fixture demo action guarded by `requireOwner` is reported; `removeDemoContactAction` counts as an owner action. — a252e439
- [x] 5.3 `guests-props` / dashboard tests: the owner view lists only contacts with an entry, newest first, and counts new ones over 7 days; the demo variant carries neither the contacts nor the tile (serialisation row extended: a seeded contact `lead@firma.test` absent from demo props). — a252e439
- [x] 5.4 `journal-seam.test.ts`: `demo_sample=failed`, `demo_sample=uncertain`, `demo_admin=remove result=failed` count in `faults=`; `demo_sample=capped`, `=none` do not; `ad-ops-root` tests keep the four words. — a252e439
- [x] 5.5 Seam-sweep greps recorded in handoff §3. — a252e439
- [x] 5.6 Deliberate breaks, each red then restored, meta-check in handoff §3: take the sample address from a form field instead of the session row (the „only the session's address” row must go red with a forged field); count `failed` samples against the limit (the certain-failure row goes red); render the tile for demo (the demo serialisation row goes red). — a252e439
- [x] 5.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + delta, no retry-only pass (lesson); `install-ops.test.sh` → `ALL PASSED`, shellcheck clean. — a252e439

#### Manual

- [x] 5.8 [visual] Sample control in the strip, desktop 1280 and ~400 px, dark and light: idle, sending, sent (toast), already sent today, demo full, no edition yet, error; owner `/guests` „Kontakty demo”: empty, two rows, „niedostępne”, the removal dialog; „Przegląd” tile with 0 and N — captured `reviews/visual-review.md` (sending and certain failed code-reviewed only; uncertain captured)
- [x] 5.9 [human] Owner accepts the proposed copy (DESIGN-GAP 1–12 as listed in `change.md` § Design gaps: landing block, consent text, strip label, read-only caption, prompt descriptions, example rows, example chat, sample states, sample subject/footer, link mail intro, contacts heading, tile placement) and the `[human-review]` decisions 2, 3, 4, 6 and 7 of this plan (retention clock from the last entry, backup out, door switch, sessions survive the switch, per-address „full” answer) — decyzja właściciela 2026-12-06: teksty DESIGN-GAP 1–12 przyjęte bez zmian; decyzje 2 (retencja od ostatniego wejścia, 7 dni dla niepotwierdzonych), 3 (demo.db poza kopią), 4 i 6 (przełącznik zamyka tylko nowe wejścia), 7 (429 „Demo chwilowo pełne”) przyjęte
- [x] 5.10 [reviewer] Seam sweep: duplicated helpers, stale comments, stale kit/fixture rows, `AGENTS.md` and `deploy/README.md` match the code for the store, the role, the door pairs, the readiness lines and the daily step — impl-review: AGENTS.md/runbook/comment drift fixed in the review commit (F2, F5)
- [x] 5.11 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test green — regex `^ALL PASSED$`, line `ALL PASSED` seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 ops-check`; at ship: `ALL PASSED` seen in the `ops-check` log — CI ci-local@6ad6deb
- [x] 5.12 [reviewer] (CI at ship) ci-local gate: the whole Vitest suite green — regex `Test Files .*[0-9]+ passed`, line `Test Files  251 passed (251)` seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 gate`, expected baseline + the new files of this change; at ship: `Test Files  267 passed (267)` = baseline 251 + 16 in the `gate` log — CI ci-local@6ad6deb
- [x] 5.13 [human] Post-ship: the ship step's `scripts/prod-reinstall-local.sh` ran (deploy/ reinstalled); the next daily run's journal (`ssh ad-ops runs`) shows the `demo-prune` step with `demo: prune … store=absent` or a `demo: prune deleted=` line and no `demo-prune` reason — blocks: none — decyzja właściciela 2026-12-06: zweryfikowane: `ssh ad-ops runs` 2026-12-05 i 2026-12-06 `step=demo-prune exit=0`, `alert=no`
- [x] 5.14 [human] Consent and go-live: the owner accepts or edits the consent text (OQ6, DESIGN-GAP 2 in `src/lib/demo-request.ts`), then sets `PORTAL_DEMO=1` in `portal.env` and restarts the portal; `/api/health/ready` shows `demo=enabled`; the first real entry arrives and „Kontakty demo” lists it — blocks: none — decyzja właściciela 2026-12-06: tekst zgody przyjęty bez zmian; `PORTAL_DEMO=1` ustawione po wdrożeniu i reinstalacji 1ab0cab (#166), portal zrestartowany, `portal_ready=yes`
- [x] 5.15 [human] Backup decision (D16): the owner keeps `demo.db` out of the people backup or asks for the follow-up (own flag, regex widening, a new pull-script copy on the home device in one sitting; `follow-ups/review-fixes.md`) — blocks: none — decyzja właściciela 2026-12-06: demo.db zostaje poza kopią zapasową (follow-up #2 nie jest zamawiany)

### Phase 6: E2E — demo entry, read-only views, refusals and the sample

#### Automated

- [x] 6.1 `pnpm exec playwright test tests/e2e/demo-entry.anon.spec.ts tests/e2e/demo-readonly.spec.ts tests/e2e/demo-sample.spec.ts` green from a cold server. — 4b8194b7
- [x] 6.2 Deliberate breaks, each red then restored before the specs are committed, quoted in handoff §3: pass `"owner"` into `settingsProps` for demo (red on the recipient marker in the `/settings` HTML); remove `await requireOwner()` from `addSourceAction` (red on the unchanged source list — the meta-check names that the scan would also go red, so the E2E row proves the runtime, not only the structure); drop the demo branch from `demoRedirect` (red on the share redirect row); take the sample address from a field (red on the recipient row). — 4b8194b7
- [x] 6.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline (142) + this change's E2E delta, no retry-only pass (lesson). — 4b8194b7

#### Manual

- [x] 6.4 [reviewer] The specs write nothing under `data/`, use only sink-only addresses, keep the suite's demo links ≤ 10 per run, and leave no other spec's state changed (the `demo-sample` project runs last; editions written only there) — impl-review: root under `$AI_DIGEST_E2E_DIR` only, `example.org` sink addresses, 3 demo links per run, `demo-sample` last
- [x] 6.5 [reviewer] (CI at ship) ci-local e2e: the whole suite green — regex `^\s+[0-9]+ passed`, line `142 passed (3.1m)` seen in `scripts/ci-local.sh --log 2277b2ac72f20bcd950388f67e18f746a9b5a397 e2e`, expected 142 + this change's E2E delta, no flaky (lesson); at ship: `153 passed (3.4m)` = 142 + 11, no flaky, no retry, in the `e2e` log — CI ci-local@6ad6deb

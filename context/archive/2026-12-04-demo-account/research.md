---
date: 2026-12-04T20:19:02+01:00
researcher: Claude (autonomous run 2026-12-04-audit-batch, step /10x-research)
git_commit: abda29852003842d8b1815e59d11cc51feaca42a
branch: feat/demo-account
repository: ai-digest
topic: "S-10 demo-account: third session role, public demo door, read-only owner views with server-side redaction, sample mail, demo store and ops"
tags: [research, demo-account, session, proxy, role-guard-scan, public-form, demo-db, redaction, settings, dashboard, list-mail, wrapper]
status: complete
last_updated: 2026-12-04
last_updated_by: Claude (autonomous run 2026-12-04-audit-batch)
---

# Research: S-10 `demo-account`

**Date**: 2026-12-04T20:19:02+01:00
**Researcher**: Claude (autonomous run, research step)
**Git Commit**: `abda298` (branch head; code identical to `main` `ce38697`, the branch only adds `change.md`/`handoff.md`)
**Branch**: `feat/demo-account`
**Repository**: ai-digest

## Research Question

Derived from `change.md` (roadmap corrections, open unknowns, triggered follow-ups) and the step prompt: how does the
repo take a third session role `demo` (PRD v4 US-04, FR-030–FR-033, Business Logic „Konto demo”, Access Control
„Dochodzi rola demo”, OQ6) — where its contacts, tokens, sessions and limits live (store and migration), how its link
is requested and confirmed, which pages, routes and Server Actions it can reach and which must refuse it on the
server, where private data (addresses, USD, prompt text) is read and how it is redacted on the server, which design
source binds the new UI, and how the plan should be cut into 5–6 coarse phases.

Method: three parallel read-only workers (role gate; reachable surface and private data; store, door, mail, ops),
plus local reads of the design kit, `metric-strip.tsx`, `list-mail.ts`, `editions.ts` `latestSent`, `session.ts`,
`public-form.ts`, `run-backup.ts`, `nav.ts` and `engine-line-fixtures.ts` to spot-check the workers' load-bearing
claims. No build or test was run (none answers a research question here). `context/foundation/lessons.md` read: its
single lesson (retry-only pass) binds implement/impl-review, not this step.

## Summary

1. **Store — new `data/demo.db` on its own forward-only track `src/core/db/demo-migrations/` (0001).** The guests
   store is the template (`src/core/db/guests.ts`: `openGuestsWriter` → `openDatabase(path, guestsMigrationsDir)`,
   `withGuestsRead` → `none|busy|unavailable`, sha256 `hash()` for tokens and sessions, `GUEST_LINK_LIMITS` +
   `guest_link_requests` for durable per-person and global 24 h counting). A `0002` on `guests-migrations` is
   rejected: `src/core/db/read-only.ts` `versionFailure` requires the exact track length, so the previous image
   (`ce38697`) would read a migrated `guests.db` as `DB_TOO_NEW` → `unavailable` and guest login would break after a
   rollback. A separate file is never named by the previous image (it holds by construction; no test asserts it for
   any store). Unknown „Gdzie żyją kontakty demo” → **resolved: `demo.db`**.
2. **Login — reuse `/login/verify`; a third lookup in `confirmLoginLink`; own cookie.** The verify page only passes
   `token`/`next` to the confirm form (`src/app/login/verify/page.tsx`), so `src/core/portal/login.ts`
   `confirmLoginLink` can try owner → guest → demo; `ConfirmResult.role` gains `"demo"`; `src/app/login/actions.ts`
   `confirmLogin` sets a `demoCookieName` (`src/core/portal/config.ts`, `__Host-ai_digest_demo`/`ai_digest_demo`)
   with `maxAge` 7 days (FR-030, D9). The request does **not** go through `requestLinkForAddress` (login page) but
   through a new public door with consent (FR-030, D2/D5).
3. **Guards — `requireOwner` stays owner-only; new `requireViewer()` (owner|demo) for the read-only pages; new
   `requireDemo()` for the one sample action.** Every route already refuses demo with no edit:
   `routeSession("owner")` answers 403 for any role `!== "owner"` (`src/app/session.ts` `routeSession`), which covers
   the four non-open route methods (chat, share, preview, manual-run). Every Server Action outside `OPEN_ACTIONS`
   {requestLink, confirmLogin} and `READER_ACTIONS` {logout} starts with `requireOwner()` (enforced by `src/app/role-guard-scan.test.ts` `scanRoles`), which refuses a
   non-owner by `redirect` — no mutation runs. FR-031 „odrzucana także po stronie serwera” is met by keeping those
   guards and proving them per entry point.
4. **Redaction — in the server props builders, never in the client.** Five private values reach the browser today
   as props of client leaves or as server-rendered text: recipient addresses (`settings-props.ts` → `RecipientsView.text`
   → `recipients-form.tsx`), guest addresses (`guests-props.ts` `toRowProps` → `guests-view.tsx`/`guest-actions.tsx`),
   USD (`usage-card.tsx` from `readUsageStatus`; `PoolView.today.costUsd` → `pool-form.tsx`; chat `usage-meter.tsx`),
   prompt text (`PromptView.text` → `prompt-editor.tsx` → `preview-pane.tsx`), and the owner's chat threads
   (`chat-props.ts` `chatProps`, all threads are the owner's). Plus the manual-run log (`readManualStatus` → `toWire`
   → `manual-run.tsx`, up to 64 KiB of wrapper output) — not named by FR-031 but unvetted free text → redact.
   Recommendation: each builder takes the role and returns a **demo-shaped type without the private field**, plus a
   serialisation test.
5. **Door — newsletter shape** (`src/core/newsletter/door.ts` `handleSubscribe`: store write, answer, then mail in
   `after()`), helpers from `src/core/portal/public-form.ts` (no copies), exact pair `demoRequestOpen` in
   `src/core/portal/gate.ts`, a new `WindowKind` `"demo"`; the FR-030 limits (3/address/24 h, 10/24 h global) and the
   FR-032 limits (1/person/24 h, 5/24 h global) are durable rows in `demo.db`, not `windowAllows` alone.
6. **Sample — not `composeListMail` as is.** `src/core/mail/list-mail.ts` `composeListMail` hard-wires the newsletter
   footer and `List-Unsubscribe` headers; the sample uses `stripOwnerSections` + `composeDigestMail` with its own
   footer. Edition: `src/core/db/editions.ts` `latestSent()` (no freshness bound; the 36 h bound lives only in
   `src/core/newsletter/deliver.ts` `deliverEdition`) and the file `join(engineRoot, edition.path)` on the read-only
   engine mount.
7. **Owner side — contacts on `/guests` (no new nav link), tile on „Przegląd” is a layout gap** (`MetricStrip` is a
   fixed 2×2/4-column strip of four tiles).
8. **Ops — `pnpm run demo counts|remove|prune`, daily advisory step `demo-prune`, `demo_db=` readiness line, fault
   ERE words; backup of `demo.db` recommended out of this slice** (see Open Questions, `[human-review]` candidate).

## Detailed Findings

### 1. Session and role model today (two roles)

- `src/app/session.ts`: `Role = "owner" | "guest"`; private `currentSession()` reads both cookies and calls
  `sessionRole` (owner cookie wins); `requireOwner()` → no session `redirect("/login")`, non-owner
  `redirect("/items")`; `requireReader()` → any session; `shellRole()` falls back to `"guest"`;
  `routeSession("owner"|"reader")` → 401 without a session, 403 `{"error":"forbidden"}` for a non-owner on `"owner"`.
- `src/core/portal/login.ts`: `confirmLoginLink` tries `consumeLoginToken` (portal.db), then — only when `guests.db`
  exists — `consumeGuestToken`; `sessionRole(env, {owner, guest})` returns `"owner"|"guest"|null`, every fault →
  null (fail closed); `requestLinkForAddress` (owner / eligible guest / `ignored role=none`); `endGuestSession`;
  `guestsFailed` (`guests_db=error op=…`, `dropGuestsHandle`).
- Token and session rows (`src/core/db/guests.ts`): `guest_tokens.token_hash` (sha256 via `hash`, `kind`
  invite|login, `expires_at`, `used_at`), `guest_sessions.token_hash`; `consumeGuestToken` is one `.immediate()`
  transaction (mark used, activate, insert session, log login). TTLs: `LOGIN_TOKEN_TTL_MIN` 15,
  `GUEST_SESSION_DAYS` 30.
- Role unions a third role must extend (grep of `"guest"` in `src/`, worker A): `Role` (`session.ts`),
  `ConfirmResult.role` and the `sessionRole` return type (`login.ts`), `AddressLinkOutcome.role`, `Caller`
  (`src/core/portal/caller.ts`, with `OWNER_NAMES`/`GUEST_NAMES`), `client-error.ts` `CAPS: Record<Caller,…>` and its
  caller loop (exhaustive records: the typecheck forces the new entry), `request-error.ts` `logRequestError` caller
  parameter (spelled out, not `Caller`), `NavRole` and `navLinks` (`src/components/reading-desk/nav.ts`),
  `AppShell` `role: NavRole | null`, and the proxy's `role === "guest"` checks.
- **What demo needs:** `demoCookieName`; a third token in `sessionRole` with precedence owner > guest > demo
  (recommended: a browser holding two cookies keeps the stronger role, as today); `ConfirmResult.role` `"demo"`;
  `confirmLogin` cookie branch and default landing `/` (a guest's `/` goes to `/items`; demo's stays `/`);
  `logout.ts` third branch + `endDemoSession`; `currentSession` reads three cookies; `requireViewer()`,
  `requireDemo()`; `requireOwner` redirect target per role (demo → `/`, guest → `/items` unchanged).
- Chat and item page: `src/app/items/[id]/reader-chat.ts` `chatForRole` builds the pane only for `"owner"` — a demo
  gets no real chat with no change; `src/core/chat/guards.ts` has no role check (gating lives in the app layer only).

### 2. Gate (`src/proxy.ts`, `src/core/portal/gate.ts`)

- `decide`: `signedIn = role !== null` (any role is signed in, no landing); `/login` → guest `/items`, owner `/`;
  a signed-in guest goes through `guestRedirect` (`/`, `/sources`, `/settings`, `/guests`, `/items/<id>/share` →
  `/items`); then `itemRouteDecision`; logged-out: `landingRewrite`, `LANDING_HEADER`, `OPEN_PATHS`,
  `clientErrorOpen`, `newsletterOpen`, `testerRequestOpen`, `/api/*` 401, else `/login?next=`.
- **Demo:** a `demoRedirect(pathname)` beside `guestRedirect` sending only `/items/<id>/share` away (to the item
  page); `/`, `/sources`, `/settings`, `/guests`, `/items*` pass and the pages decide through `requireViewer`;
  `/login` → `/`. **Door:** `demoRequestOpen(pathname, method)` exact pair (`POST /api/demo/request`) and one
  `pass(request)` line after the tester line.
- Rollback (`ce38697` serving a browser with a demo cookie): the old proxy reads only the owner and guest cookies,
  so the request is logged out (`GET /` landing, pages → `/login`, `/api/*` 401); old `callerFromCookieHeader` says
  `anon`; the cookie lingers to its `maxAge` and works again after a roll-forward while its session row is live.
  A demo token pasted into the old `/login/verify` misses both old stores → `login_confirm result=invalid` (by code,
  not run). No schema risk: the old image never names `demo.db`.

### 3. Reachable-surface map (worker B, guards grepped per entry point)

| Entry point | Guard today | Demo |
|---|---|---|
| `src/app/page.tsx` (dashboard) | `requireOwner` | **view** via `requireViewer`; redacted usage, no manual-run log, no poll |
| `src/app/sources/page.tsx` | `requireOwner` | **view**; add form and „Usuń” inactive |
| `src/app/settings/page.tsx` | `requireOwner` | **view**; recipients → example rows, prompts → description, pool USD null, every form inactive |
| `src/app/guests/page.tsx` | `requireOwner` | **view** with example rows „przykład” (FR-031, D11); demo-contacts section owner-only |
| `src/app/items/page.tsx`, `items/[id]/page.tsx` | `requireReader` | view; item page gets a static example chat (D7), never `chatProps` |
| `src/app/items/[id]/share/page.tsx` | `requireOwner` | refuse (proxy `demoRedirect` + guard) |
| `api/items/[id]/chat`, `api/items/[id]/share`, `api/settings/preview` POST; `api/manual-run` GET | `routeSession("owner")` | refused 403 with no edit |
| `settings/actions.ts` (10 actions: `saveFiltersAction`, `setModelAction`, `savePoolAction`, `savePromptAction`, `restorePromptAction`, `resetPromptAction`, `saveRecipientsAction`, `resetRecipientsAction`, `sendTestMailAction`, `removeSubscriberAction`), `sources/actions.ts` (2), `dashboard/manual-actions.ts` `startManualRun`, `items/[id]/chat/actions.ts` (4), `items/[id]/share/actions.ts` (3), `guests/actions.ts` (5) | `requireOwner` | refused (redirect, nothing runs) |
| `logout.ts` `logout` | `requireReader` | must accept demo |
| `login/actions.ts` `requestLink`, `confirmLogin` | open | `confirmLogin` sets the demo cookie |
| new `POST /api/demo/request` | — | open door (exact pair) |
| new sample Server Action | — | `requireDemo()` first; address from the session's contact row, never from input |
| new owner demo-contacts removal action | — | `requireOwner` |
| open routes (`client-error`, `health*`, `newsletter/*`, `tester-request`) | open | n/a |

`role-guard-scan.test.ts` `scanRoles` today: Server Actions must start with `await requireOwner()` except
`OPEN_ACTIONS` {requestLink, confirmLogin} and `READER_ACTIONS` {logout}; pages: `OPEN_PAGES`, `READER_PAGES`
{items, items/[id]}, every other page `requireOwner` by a **file-wide** regex; routes: `OPEN_ROUTES` (7), every
other method must start with `routeSession("owner")` (a `"reader"` route is not recognised); count floors ≥24 actions,
≥5 pages, ≥4 route methods. It must learn `VIEWER_PAGES` (`page.tsx`, `sources/page.tsx`, `settings/page.tsx`,
`guests/page.tsx` → `requireViewer`; the `ownerPages ≥ 5` floor becomes a per-class floor), `DEMO_ACTIONS` (the sample
action → `requireDemo`), and the open route `api/demo/request/route.ts`, with self-test fixtures.

### 4. Private-data read points and the redaction seam

| Value | Read in | Reaches the browser as | Seam (server) |
|---|---|---|---|
| Digest recipient addresses | `settings/settings-props.ts` recipients view (`effectiveRecipients`) | `RecipientsView.text` prop of client `recipients-form.tsx` `RecipientsForm` | `settingsProps(env, role)`: demo gets example rows marked „przykład”, keeps the count |
| Subscriber addresses | never loaded: `subscribersView` → `subscriberCounts` | counts only | none; `remove-subscriber.tsx` inactive |
| Guest addresses | `guests/guests-props.ts` `toRowProps` (`listGuestsView`) | text in `guests-view.tsx`, `label` of client `GuestActions` | `guestsProps(env, now, role)`: demo never calls `listGuestsView`; fixed example rows (D11 `gość@przyklad.pl`) |
| USD (dashboard) | `src/core/status/usage.ts` `readUsageStatus` (`costUsd`, `week.digestCostUsd`, `allAttempts`) | server-rendered text in `usage-card.tsx` (`usdOrDash`, `formatUsd`, `USD_NOTE`) | a demo-redacted `UsageStatus` (costs absent) and a `UsageCard` that omits the USD clauses; tokens and plan % stay (FR-031, D12) |
| USD (settings pool) | `PoolView.today.costUsd` | prop of client `pool-form.tsx` `PoolForm` | null/absent in `settingsProps` for demo |
| USD + owner threads (chat) | `items/[id]/chat-props.ts` `chatProps` (`usageView.costUsd`, `listThreads` — `chat.db` has no owner column, every thread is the owner's) | `ChatPane` → `usage-meter.tsx` | `chatForRole("demo", …)` returns a static example pane; `chatProps` is never called for demo |
| Prompt text | `settings-props.ts` prompt view (`text` = active version or `imagePrompt(kind).text`) | `PromptView.text` → client `PromptEditor` → `PreviewPane` → `use-preview-stream` body | demo variant of `PromptView` without `text` (model, versions count/dates, character count, a description, „dostępne we własnej instancji”) |
| Manual-run log | `src/core/manual/status.ts` `readLog` via `page.tsx` `toWire(readManualStatus(…))` | prop of client `manual-run.tsx` `ManualRun` | demo wire `log: null`, no poll (the poll would 403 and raise a `kind=poll` client error) |

Not private (checked): `PromptView.candidates` (real item titles), version dates/origins, `problem-sources.tsx`
and `metric-strip.tsx` (no address read), `PORTAL_LOGIN_EMAIL` (no read under `src/app` or `src/components`).
Unverified: `readEngineStatus`/`readRunStatus` bodies were grepped for addresses, not read in full; `share-props.ts`
is not reached by demo.

**Recommended rule for the plan:** a narrowed demo props type per surface (the private field cannot exist on it),
built on the server from the role, and one Vitest per builder asserting that `JSON.stringify(demoProps)` contains no
`@`-address but the example ones, no USD figure and no prompt body. Hiding by CSS or a client flag alone is rejected
(the value would still be in the RSC payload).

### 5. Read-only client leaves

Worker B, per leaf: only `PreviewPane` (`disabled`), `Composer` (`disabled`), `ThreadPicker` (`canCreate`) and
`ManualRun` (`actionsDisabled(status)` in `manual-copy.ts`) have a disabling input today; `AddSourceForm`,
`RemoveSource`, `FiltersForm`, `ModelForm`, `PoolForm`, `PromptEditor`, `VersionList`, `RecipientsForm`,
`RemoveSubscriber`, `InviteForm`, `GuestActions` have none. Recommendation: one explicit `readOnly` prop passed by
each server page (testable, no client context needed), which disables the submit control and shows the caption
„W demo tylko podgląd” (PRD copy). The server refusals in § 3 stay the barrier.

### 6. Store, door, mail, ops (worker C, spot-checked)

- **Store template:** `guestsMigrationsDir` from `import.meta.url`; `guestsDbPath(env)`; `openGuestsWriter` cached
  per path; `dropGuestsHandle`; `withGuestsRead` (`none` for an absent file, creates nothing); `withReadPass` with
  `head: "guests_db=error"`; migration SQL `CREATE TABLE IF NOT EXISTS` (two first writers). Proof tests to copy:
  `src/core/db/guests.test.ts` / `newsletter.test.ts` „track and absent file” and the per-store row of
  `src/core/db/read-only.test.ts`.
- **Proposed tables** (plan decides names): `demo_contacts` (address unique, consent_at, first_entry_at, entries,
  last_entry_at), `demo_tokens` (token_hash, contact, expires_at, used_at), `demo_sessions` (token_hash, contact,
  expires_at 7 d), `demo_link_requests` (contact, at), `demo_samples` (contact, at, edition label, result).
  Prune: contacts older than 12 months after the last entry (FR-033 „12 miesięcy na podstawie zgody”; whether from
  consent or last entry is a plan choice — the PRD is silent), expired tokens/sessions, counter rows older than 24 h.
- **Registration:** `next.config.ts` `outputFileTracingIncludes` (required, the portal opens it), `scripts/image-smoke.sh`
  `PASS: demo track in the image` (required); readiness `demo_db=` line in `src/core/portal/readiness.ts`
  `optionalStoreLines` appended after `editions_db` (recommended; order pinned by `readiness.test.ts`,
  `tests/e2e/portal-readiness.anon.spec.ts`, `deploy/readiness-fixtures.ts`, and the ready-line regex of
  `image-smoke.sh`); `ad-ops-root` status key, `prod-verify.sh` group, wrapper check line/alarm and a
  `demo-configured` stamp are optional — `prod-verify.sh` `mkeys` would print „missing” for the whole M-3 group until
  reinstall, so a separate key or none.
- **Door:** `public-form.ts` `readBoundedBody`, `originCause`/`originAllowed`, `honeypotFilled`, `NO_STORE`,
  `JSON_TYPE`, `answer`, `accepted`; `WindowKind` gains `"demo"` in `TABLE`, the slot initialiser and the reset.
  Check order (tester/newsletter): type 415 → body 413 → JSON 400 → config 503 → honeypot 202 (`reason=bot`) →
  origin 403 → consent 400 → `normaliseGuestAddress` 400 → window 429 → store (durable limits) → answer → mail in
  `after()`. FR-030 asks the visitor to see „Demo chwilowo pełne, spróbuj jutro” past a limit, so (unlike the
  newsletter's quiet 202) the door answers a distinct capped status for both the per-address and the global limit.
- **Journal words** (proposal): `demo_request=<accepted|refused|capped|failed|rejected|unavailable>[ reason=…]`,
  `demo_sample=<sent|refused|capped|failed|uncertain|busy|none>`, `demo_db=<error|busy|unavailable>`,
  `demo_admin=remove result=…`, `login_confirm … role=demo`; `failed`/`uncertain`/`_db=error` must enter
  `PORTAL_ERROR_EREs.fault` in `deploy/engine-line-fixtures.ts` and the wrapper copy, or
  `src/core/portal/journal-emitters-scan.test.ts` fails; `demo_request=refused reason=origin cause=mismatch` into
  `originMismatch` and `demo_request=failed` into `doorFailed` are optional (same rule as tester). `caller=demo` on
  `client_error`/`request_error`: the `client_owner` EREs match `caller=owner` only (`engine-line-fixtures.ts`), so
  demo reports are not counted, like guest ones.
- **Mail:** sample = `stripOwnerSections(markdown)` + `composeDigestMail({week, slot, markdown, footer})`
  (`src/core/mail/compose.ts`), demo footer, no `List-Unsubscribe`; login mail modelled on
  `src/core/mail/login-mail.ts` `composeLoginMail`; transport per call (`readTransportConfig` +
  `createTransport`, closed in `finally`); classifiers `smtpStage`, `smtpCode`, `isCertainlyUndelivered`. Edition:
  `withEditionsRead` + `latestSent()`; absent `editions.db` or a legacy week → no edition → the button shows a
  „no edition yet” state (fallback to the `digests` week row is possible but not needed in production, where
  `editions.db` holds sent editions since `two-weekly-editions`).
- **Prune:** `pruneNewsletter` / `run-newsletter.ts` `prune` / wrapper `step newsletter-prune no no 120 newsletter
  prune` + `only_advisory_reasons` + `ADVISORY_REASONS`/`ADVISORY_SENTENCE` in `src/core/run-notify-failure.ts`,
  tests keeping the sets equal in `deploy/systemd/ai-digest-run.test.ts`. A `demo-prune` step mirrors it; after a
  rollback to `ce38697` the reinstalled wrapper would call a missing `demo` command → daily advisory `demo-prune`
  until roll-forward (same exposure the `newsletter-prune` step accepted).
- **Backup:** `src/core/run-backup.ts` optional stores list (`guests`, `newsletter` under
  `AI_DIGEST_BACKUP_PEOPLE`); `SNAP_FILE_RE`/`SUMS_LINE_RE` in `ai-digest-run.sh` and `deploy/home/ai-digest-pull.sh`;
  frozen regexes in `run-backup.test.ts`. Adding `demo.db` under the people flag while the owner's enable file is
  present makes the snapshot fail `publish_fail "unexpected staged file"` between deploy and reinstall, and the Pi
  pull fail until the owner copies the new pull script.

### 7. Owner UI

- Contacts list: `/guests` pattern (`guests-view.tsx`, `guest-actions.tsx` with `ConfirmDelete`, `guests-props.ts`
  „absent = empty, fault = niedostępne”) fits a list with addresses; `/settings` 07 „Subskrybenci” shows counts only
  (FR-028) and the settings index is fixed at 7 entries (`settings-sections.tsx`). Recommendation: a section
  „Kontakty demo” on `/guests`, rendered for the owner only → no new nav link, so follow-up guest-access #7 stays
  carried.
- Tile: `src/app/dashboard/metric-strip.tsx` `MetricStrip` is one strip of four cells (2×2 below `nav:`, four in a
  row from it), already full in `dashboard-view.tsx`. A fifth cell breaks the grid → placement is a DESIGN-GAP
  (options: a framed `StatTile` under the strip, or a line in another card); copy „Demo: N nowych w 7 dni” is bound
  by FR-033.

### 8. Design source (profile § 6, `designs/signal/`)

- **Bound:** `dist/app/index.html` `.demo-strip` (status dot, mono uppercase label, `.demo-description` right,
  border-bottom; `app.css` `.demo-strip`, `.demo-description` hidden below 800 px) for the demo banner — its copy
  („INTERAKTYWNY PROJEKT”, „Dane przykładowe · zmiany tylko w pamięci podglądu”) is the kit's mock-mode text, so
  the label stays DESIGN-GAP 3. **New find (narrows DESIGN-GAP 7):** the kit's detail view (`dist/app/app.js`
  detail template) already has a static example conversation: panel „Rozmowa o materiale”, tag „PRZYKŁAD”, one user
  question, one Claude answer, and the callout „To podgląd wizualny rozmowy. Nie wysyła wiadomości do modelu.” —
  layout and copy can be bound from the kit (the answer is about the kit's sample item; the demo shows it beside
  any real item, so the plan may keep it generic). The kit's `.callout` (warning left border, raised surface, small
  muted text) and `.tag` are the nearest kit patterns for the „W demo tylko podgląd” caption and the „przykład”
  marker (DESIGN-GAP 4 and 6 get a bound visual; `TagChip` in `src/components/ui/tag-chip.tsx` exists; no callout
  component exists in `src/components`). The kit's prompts view (`settings-form` with editor bar, versions
  `<details>`) binds the layout around the redacted prompt.
- **Gaps unchanged:** 1 (landing CTA and form; the hero has two CTAs, `#newsletter` and `#podglad`, in
  `src/app/landing/hero.tsx`), 2 (consent text, OQ6), 5 (per-prompt description), 8 (sample button/results), 9
  (sample subject/intro), 10 (demo login mail intro), 11 (owner contacts heading); **new gap 12**: tile placement
  on „Przegląd”.

## Code References

- `src/app/session.ts` `Role`, `currentSession`, `requireOwner`, `requireReader`, `shellRole`, `routeSession`, dead `readSessionCookie`
- `src/core/portal/login.ts` `confirmLoginLink`, `sessionRole`, `requestLinkForAddress`, `endGuestSession`, `guestsFailed`
- `src/core/portal/config.ts` `sessionCookieName`, `guestCookieName`; `src/core/portal/caller.ts` `Caller`, `callerFromCookieHeader`
- `src/proxy.ts` `decide`; `src/core/portal/gate.ts` `guestRedirect`, `landingRewrite`, `newsletterOpen`, `testerRequestOpen`, `clientErrorOpen`
- `src/app/role-guard-scan.test.ts` `scanRoles`, `OPEN_ACTIONS`, `READER_ACTIONS`, `OPEN_PAGES`, `READER_PAGES`, `OPEN_ROUTES`
- `src/app/login/actions.ts` `confirmLogin`; `src/app/login/verify/page.tsx`; `src/app/logout.ts`
- `src/components/reading-desk/nav.ts` `NavRole`, `navLinks`; `src/components/reading-desk/app-shell.tsx` `AppShell`
- `src/app/items/[id]/reader-chat.ts` `chatForRole`; `src/app/items/[id]/chat-props.ts` `chatProps`
- `src/app/settings/settings-props.ts` (recipients, pool, prompt views); `src/app/guests/guests-props.ts` `toRowProps`; `src/core/status/usage.ts` `readUsageStatus`; `src/app/dashboard/usage-card.tsx` `usdOrDash`, `USD_NOTE`; `src/core/manual/status.ts` `readLog`; `src/app/dashboard/manual-wire.ts` `toWire`
- `src/core/db/guests.ts` `openGuestsWriter`, `withGuestsRead`, `hash`, `GUEST_LINK_LIMITS`, `consumeGuestToken`, dead `findGuestByAddress`; `src/core/db/read-only.ts` `versionFailure`, `withReadPass`
- `src/core/portal/public-form.ts` `WindowKind`, `TABLE`, `readBoundedBody`, `originCause`, `honeypotFilled`, `answer`, `accepted`
- `src/core/newsletter/door.ts` `handleSubscribe`; `src/core/tester/door.ts` `handleTesterRequest`
- `src/core/mail/list-mail.ts` `stripOwnerSections`, `composeListMail`; `src/core/mail/compose.ts` `composeDigestMail`; `src/core/db/editions.ts` `latestSent`; `src/core/newsletter/deliver.ts` `deliverEdition`, `LIST_STALE_MS`
- `src/core/run-backup.ts` optional stores list; `deploy/systemd/ai-digest-run.sh` `step newsletter-prune`, `only_advisory_reasons`, `SNAP_FILE_RE`; `src/core/run-notify-failure.ts` `ADVISORY_REASONS`
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`; `src/core/portal/journal-emitters-scan.test.ts` `STATE_WORDS`, `TEMPLATES`
- `src/app/dashboard/metric-strip.tsx` `MetricStrip`; `src/components/reading-desk/primitives.tsx` `StatTile`
- `designs/signal/dist/app/index.html` `.demo-strip`; `designs/signal/dist/app/app.css` `.demo-strip`, `.callout`, `.tag`; `designs/signal/dist/app/app.js` detail template (example chat)

## Architecture Insights

- The repo's people stores share one shape: separate file per feature, own track, created by the first write,
  readers answer `none` and create nothing, exact-version tolerance — the rollback rule (`AGENTS.md` „a separate
  file so the previous image never opens it”) forces `demo.db`.
- Authorisation is concentrated in four guards plus one scan test; a third role is safe when the read guard is new
  (`requireViewer`) and the write guard (`requireOwner`) is untouched, so no existing Server Action or route
  changes behaviour for demo — the routes need no edit, which is also why the `readBoundedBody` swap follow-up does
  **not** fire (no owner route is edited).
- Privacy is a data property, not a view property: in Next 16 server components serialise props of client leaves
  into the RSC payload, so redaction belongs in the props builders.

## Historical Context (from prior changes)

- `context/archive/2026-11-28-guest-access/follow-ups/review-fixes.md` #5 (page rule file-wide; tighten to every
  async server component that reads `src/core`, list `not-found`/`error`/`global-error` in `SPECIAL_OK`) — **fires
  in substance**: take it with the scan's third guard. #6 (seam leftovers) — all still present (worker A):
  `session.ts` `readSessionCookie` (no caller), `db/guests.ts` `findGuestByAddress` (no caller), two
  `LOGIN_TOKEN_TTL_MIN` (`portal-auth.ts`, `guests.ts`), `NavRole` duplicating `Role`, owner-address compare in
  `login.ts` `requestLinkForAddress` and `guests/operations.ts` `inviteGuest`, `request-error.ts` caller union,
  `src/core/guests/test-support.ts`. In scope: the unions and the two dead functions (touched by the third role).
  #4 (owner nav empty while `/items` loads) and #7 (nav overflow on a new owner link) — carried (no new link).
- `context/archive/2026-12-01-audit-s09-fixes` #1 (`readBoundedBody` private copies in four routes) — trigger „an
  edit of one of those routes” does **not** fire under the recommended design (routes untouched; `routeSession`
  already refuses demo). Carried. If the plan edits a route anyway, the swap comes with it.
- `context/archive/2026-11-30-tester-request-form` #2 (door helpers) — closed; the demo door imports them.
- `change.md` decision 3 (expected `demo.db`) — **supported** by `read-only.ts` `versionFailure`.
- `change.md` claim „`composeListMail` gotowy składnik próbki” — **partial**: the stripping helper is reusable, the
  list composer is not (newsletter footer and unsubscribe headers).
- `change.md` claim „`chatForRole` … wyłączanie czatu dla roli już istnieje” — **supported** for absence;
  the static example is new work (kit layout and copy exist).

## Related Research

Not applicable beyond the archives named above (guest-access, newsletter-signup, newsletter-delivery, tester-request).

## Recommendations to the plan (unknowns resolved)

| Unknown (change.md / handoff §5) | Recommendation | Source |
|---|---|---|
| Store shape | `data/demo.db`, track `demo-migrations/0001`, proof tests copied from guests | `read-only.ts` `versionFailure`; AGENTS.md Database access |
| How the demo link confirms | `/login/verify` reused; `confirmLoginLink` owner → guest → demo; demo cookie 7 d | `login/verify/page.tsx`; FR-030 |
| Read guard | `requireViewer()` for `/`, `/sources`, `/settings`, `/guests`; `requireOwner` unchanged (demo → `/`); `requireDemo()` for the sample | FR-031, Business Logic |
| Redaction | narrowed demo props per builder + serialisation tests; chat static; manual log null | FR-031, D3/D6/D12 |
| Durable limits | `demo_link_requests` / `demo_samples` rows, both per contact and global per 24 h; `WindowKind "demo"` only as a burst guard | FR-030, FR-032 |
| Retention | `pnpm run demo prune` + daily advisory step `demo-prune` → reinstall | FR-033 |
| Backup (D16) | **out of this slice** (meta `demo_db=` line only, or nothing); a follow-up with its own flag and the owner's Pi step | D16 „jeśli plan tak zdecyduje”; run-backup regex freeze |
| Consent (OQ6) | text proposed by the plan (DESIGN-GAP 2); the door ships **closed by a portal.env switch** (e.g. `PORTAL_DEMO=1`, owner sets it after accepting the text; landing CTA hidden and door 503/404 while off; E2E sets it in `playwright.config.ts`) | OQ6 „Block: no (pierwsze wejście na produkcji czeka)” |
| PRD silent | 12-month clock start (consent vs last entry); whether `/guests` example rows count as „strona administracyjna” (yes: FR-031 names guests) | FR-033, FR-031 |

## Proposed phase shape (6 coarse phases)

| # | Phase | Natural driver | Rendered UI / routes | Full e2e in phase gate |
|---|---|---|---|---|
| 1 | Demo store + operations + CLI + ops wiring: `demo.db` track and proof tests, contacts/tokens/sessions/limits/samples, `pnpm run demo counts\|remove\|prune`, `next.config.ts`, `image-smoke.sh`, readiness `demo_db=` line, fault ERE words, wrapper `demo-prune` advisory step | tdd | no (readiness route body changes: one line) | no |
| 2 | Third role and gate: demo cookie, `sessionRole`/`confirmLoginLink`/`confirmLogin`/`logout`, `requireViewer`/`requireDemo`, `demoRedirect`, role unions unified (#6), `role-guard-scan` third guard + #5 tightening, `Caller`/client-error caps | tdd | routes yes (proxy, login) | yes |
| 3 | Public door and entry: `POST /api/demo/request` (`demoRequestOpen`, `WindowKind "demo"`), demo login mail, landing CTA „Wypróbuj demo” + form with consent + honeypot, the `PORTAL_DEMO` switch | impl (door core tdd-able) | yes | yes |
| 4 | Read-only portal views with server-side redaction: banner (`.demo-strip`), nav for demo, `requireViewer` pages, demo props builders (settings, guests example rows, usage, manual run), static example chat, `readOnly` leaves with „W demo tylko podgląd” | impl | yes | yes |
| 5 | Sample and owner side: sample Server Action (`requireDemo`, limits, `latestSent`, stripped composition), owner „Kontakty demo” on `/guests` with removal, „Demo: N nowych w 7 dni” tile | impl | yes | yes |
| 6 | E2E journeys and refusals: door → sink link → demo session; private data absent from HTML; every action/route refused; sample to the confirmed address; owner list and removal | e2e | yes | yes |

## Open Questions

- Consent and processing notice text (OQ6, DESIGN-GAP 2) — owner accepts before the first real entry; the switch
  keeps the door closed until then. Owner row, blocks no slice.
- Backup of `demo.db` (D16): the recommendation (out of this slice) deviates from the owner's default wording
  „w tej samej kopii osób” only by deferring; the plan records it as `[human-review]`.
- 12-month retention clock (consent date vs last entry) — PRD silent; plan decides, recommended last entry (a
  returning contact renews consent by ticking it again at each entry).
- Tile placement on „Przegląd” (new DESIGN-GAP 12).

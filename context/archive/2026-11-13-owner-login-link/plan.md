# Owner login link (M-2 S-01) — Implementation Plan

## Overview

The owner logs in to the portal with a link carrying a one-time, short-lived token, mailed to an address set only on
the server (`PORTAL_LOGIN_EMAIL`). Without a session every page shows only the login screen and every API route
answers 401; `/api/health` stays open on loopback (Caddy already answers it 404 publicly). Auth state (link tokens,
sessions, link-request log) lives in a **separate portal database** (`<root>/data/portal/portal.db`) with its own
migration track, so the engine database stays at `user_version` 8 and a rollback to `bd96735` breaks nothing. The
portal container gets only a portal state directory and a portal-only env file, never the engine root or
`secrets.env`. The slice ships **inert**: the portal unit is not enabled on the server; the live proof is the
maintainer's runbook § 16 steps.

## Current State Analysis

- `src/app/` (F-01): an empty root page (`src/app/page.tsx` `Home`, mark + wordmark), `src/app/layout.tsx`,
  `src/app/api/health/route.ts` `GET` (`ok`), kit tokens in `src/app/globals.css`. It imports nothing from
  `src/core`. No `src/proxy.ts`, no `src/components/`, no `src/lib/`.
- `next.config.ts`: `output: "standalone"`, `cacheComponents: true`, `partialPrefetching: true`, Tailwind loader; no
  `images`, no `outputFileTracingIncludes`.
- `src/core/db/open.ts`: `defaultMigrationsDir = fileURLToPath(new URL("./migrations/", import.meta.url))` — breaks
  `next build` ("Module not found: Can't resolve './migrations/'", research spike); `readdirSync(migrationsDir)` traces
  the whole repo (including `data/`) into the standalone tree; `openDatabase(path)` always runs `migrate` on the
  engine track; `migrate` throws `database version N is newer than the code` when `user_version` exceeds the file count.
- `src/core/paths.ts` `resolveRoot` falls back to the repo root when `AI_DIGEST_ROOT` is unset — in a portal process
  that fallback would write the maintainer's `data/`.
- `src/core/mail/smtp.ts` `readMailConfig` reads six names (incl. `MAIL_TO`, the digest recipient); `createTransport`,
  `redactor`, `isCertainlyUndelivered` are reusable. Test pattern: `src/core/run-send.test.ts` `fakeServer`
  (in-process `smtp-server`, dev dependency 3.21.4).
- `deploy/systemd/ai-digest-run.sh` `mode_portal` / `PORTAL_FLAGS`: `--read-only`, no volume, no `--env-file`
  ("it never touches the database"); `scripts/image-smoke.sh` `portal_flags` must equal `PORTAL_FLAGS`
  (`deploy/systemd/ai-digest-run.test.ts` pins it). `Dockerfile` stage `portal-build` copies only `src/app`, `public`,
  `tsconfig.json`, `next.config.ts`.
- Smokes: `scripts/portal-local.sh smoke` asserts `GET /` 200 with `>AI Digest<`; `scripts/image-smoke.sh` prints
  `PASS: portal / renders AI Digest`. Both break once `/` redirects to `/login`.
- E2E (`playwright.config.ts`): one `chromium` project, one `webServer` (`pnpm build && scripts/portal-local.sh serve
  $PORT`), seed `tests/e2e/seed.spec.ts` (`portal-shell-renders`) visits `/` unauthenticated. `playwright/.auth/` is
  already gitignored.
- `pnpm format:check` = `prettier --check src/app`; `scripts/ci-local/gate.sh` and `.github/workflows/ci.yml` call the
  script, so widening it is a `package.json` change only.
- Design kit (`designs/`, read-only): `designs/docs/SCREENS.md` § Login is a **password** form; PRD FR-001 wins on
  behaviour (change.md decision 3), the kit on layout/copy/components. `designs/src/components/ui/button.tsx` needs
  `class-variance-authority`, `radix-ui` (`Slot`) and `cn` from `designs/src/lib/utils.ts` (`clsx` + `tailwind-merge`).
- `context/foundation/lessons.md` does not exist; no lesson applies.
- `context/foundation/test-plan.md` covers phase 1 only (risks #1–#7); no portal-boundary risk exists. The E2E specs
  name the risk descriptively from PRD `prd-v2.md` § Constraints › „Wymagania jakościowe na granicy portalu”; risk #7
  (secrets in logs/mail) applies to the login token and is cited by id.

## Desired End State

- `GET /` (or any page) without a session → `307 /login?next=<path>`; `/api/*` except `/api/health` → `401`;
  `/api/health` → `200 ok` unchanged. `/login` shows the kit's login column with one button that asks for a link.
- Requesting a link records the request in `portal.db`, refuses beyond 3 per 15 min / 10 per 24 h (throttled state),
  mails `PORTAL_PUBLIC_URL/login/verify?token=<43-char base64url>` to `PORTAL_LOGIN_EMAIL`, and shows "link sent".
- Opening the link shows a confirm button (GET never consumes); confirming consumes the token atomically (single use,
  15 min TTL), sets the session cookie (`__Host-ai_digest_session` over https, `ai_digest_session` over
  `http://127.0.0.1`; `HttpOnly`, `SameSite=Lax`, `Path=/`, 30-day absolute expiry) and redirects to a validated local
  `next` (else `/`). A used/expired/unknown token shows one generic message.
- The root page shows the F-01 shell plus a „Wyloguj” control; logging out deletes the session row and the cookie.
- No token, link or session value is ever printed (stdout, stderr, error pages).
- Engine DB untouched: opening `portal.db` leaves `ai-digest.db` byte-identical at `user_version` 8.
- `pnpm build` neither writes `data/` nor traces it; standalone carries both migration tracks and `better-sqlite3`.
- Image: `portal-build` copies the portal's `src/` dirs; `scripts/image-smoke.sh` proves `/` → 307, `/login` renders,
  and the proxy opens `portal.db` in the linux image (mounted state dir). `mode_portal` mounts
  `$APP_DIR/portal-state` and passes `--env-file $APP_DIR/portal.env` (missing file → exit 3).
- Playwright: an SMTP sink `webServer` entry on `E2E_PORT+1`, a `setup` project saving `playwright/.auth/owner.json`,
  the seed authenticated, and login-flow specs (redirect, link login, reuse refused, logout, open-redirect refused).
- Runbook § 16, `AGENTS.md`, `.env.example` and profile §§ 2, 3, 9 describe the portal env, state dir and E2E sink.

### Key Discoveries:

- Build breaker and whole-repo tracing in `src/core/db/open.ts` `defaultMigrationsDir` / `readdirSync` (research (e),
  spike): fix with `join(dirname(fileURLToPath(import.meta.url)), "migrations")` and `/*turbopackIgnore: true*/` on the
  fs arguments, plus `outputFileTracingIncludes` for both `.sql` dirs.
- A prerendered GET handler that opens the DB **executes during `next build`** (spike) → every DB-touching route must
  be dynamic and the portal store refuses to open when `process.env.NEXT_PHASE === "phase-production-build"`.
- Proxy (`src/proxy.ts`, Next 16; `middleware` is deprecated) runs on the Node runtime and can open SQLite (spike);
  with `cacheComponents` only the proxy covers static shells and prefetches (`node_modules/next/dist/docs/01-app/
  03-api-reference/03-file-conventions/proxy.md`, `02-guides/authentication.md`).
- Server Actions compare `Origin` with `Host`/`X-Forwarded-Host` (`02-guides/data-security.md`); Caddy forwards the
  host, so no `allowedOrigins` entry is expected — proven only live (`[human]` row).
- `resolveRoot` falls back to the repo root → the portal must not use it: the portal requires `AI_DIGEST_ROOT`.

## What We're NOT Doing

- No engine migration 0009 and no change to `ai-digest.db` (decision R1, research (a)); the portal never opens
  `ai-digest.db` in S-01. A `user_version` tolerance policy in `migrate` is a follow-up.
- No password, no address input, no registration, no roles, no "remember me", no session listing UI.
- No per-IP throttle (would trust `X-Forwarded-For`), no lockout on failed consumes (would let anyone lock the owner out).
- No backup of `portal.db` (`src/core/run-backup.ts` keeps copying only `ai-digest.db`; losing it only forces a login).
- No server-side step by the run: `portal.env`, reinstall of `deploy/`, Caddy/UFW, enabling the unit are `[human]`.
- No edit of `context/foundation/test-stack.md` § E2E (owned by `/10x-e2e-setup`) or `test-plan.md`
  (`/10x-test-plan --refresh`); both become `[human]`/follow-up rows.
- No Playwright job in `scripts/ci-local.sh` (existing follow-up of `/10x-e2e-setup`).
- No change to `notify-failure`, Caddy config, `ad-deploy-root`, `ad-ops-root`.

## Implementation Approach

Bottom-up, each phase green on its own: the portal store and its migration track (P1, test-first), the mail/config
and the login operations on top of it (P2, test-first), then the Next layer — proxy, routes, login UI, smokes and the
image's source copy (P3), the E2E harness with a test-only SMTP sink and the auth `setup` project (P4), the server
wiring, image DB proof, runbook, docs, profile and the seam sweep (P5), and finally the login-flow browser specs (P6,
`/10x-e2e`). The `open.ts` build fix lands in P1, before any phase whose `pnpm build` traces `src/core` (P3). The
`Dockerfile` copy of `src/core` lands in P3 together with the first `src/app` import of `src/core`, so the image
builds at every phase commit; the image smoke's assertions change in P3 too.

## Critical Implementation Details

- **Build phase**: any page/handler/action module that touches the store must be dynamic (`await connection()` or a
  `cookies()`/`searchParams` read inside a `<Suspense>` boundary under `cacheComponents`), and `openPortalDb` throws
  during `phase-production-build`. A `pnpm build` that creates `data/portal/` in the repo is a defect (checked in P3).
- **Root resolution**: the portal reads `AI_DIGEST_ROOT` only; unset or blank → the store is "not configured" (login
  shows the not-configured state, the proxy treats any cookie as no session). Never `resolveRoot`.
- **Ordering of a link request**: check throttle and record the request in **one** short transaction, commit, then
  send the mail (never hold a transaction across the SMTP await). A failed send still counts toward the throttle.
- **Single use**: consumption is one `UPDATE … SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND
  expires_at > ?`, success only on `changes === 1`; session insert follows in the same transaction.
- **E2E run dir**: `playwright.config.ts` sets `process.env.AI_DIGEST_E2E_DIR ??= mkdtempSync(...)` so the main
  process, the webServers and the workers (which inherit the env) share one fresh dir per run; a fresh dir resets the
  throttle, so repeated local runs within 15 min stay green.
- **The standalone server loads the repo `.env`** (plan review F5): `pnpm build` copies it to `.next/standalone/.env`
  (observed) and the server reads it at start, so a local portal (E2E, visual gate, live checks) sees the
  maintainer's real `SMTP_HOST`/`SMTP_USER`/`SMTP_PORT` unless the process env sets them first (process env wins).
  Every local portal start that can send mail sets all five transport names and both `PORTAL_*` names explicitly,
  pointing at the sink; the image is unaffected (`.dockerignore` excludes `.env` and `.next`).
- **Fail closed** (plan review F6): any error opening or migrating `portal.db` (read-only fs, permissions, `database
  version N is newer`) is caught in `src/core/portal/login.ts`: `hasSession` → false, `requestLoginLink` → `failed`,
  `confirmLoginLink` → `{ ok: false, reason: "busy" }`; one stderr line `portal: db=unavailable | <error name/code>` (no path
  values from env, no token); never a thrown error out of the proxy (no 500 on every page).
- **Link requests in the E2E suite are serialized** (plan review F1): `issueLoginToken` invalidates older unused
  tokens, so two tests requesting links at once break each other. Every project that requests a link runs after
  `setup` (`dependencies: ["setup"]`), link-requesting tests run in one serial describe, and the mailbox helper waits
  for a mail newer than the count taken before the request (never "newest file at any time").

## Phase 1: Portal auth store — own DB file and migration track, Turbopack-safe `open.ts`

Driver: tdd
Driver why: no portal store or second migration track exists; store and migration-proof tests on temporary files can fail first.
Full e2e in phase gate: no

### Overview

A `src/core/db/` store over a separate `portal.db` with its own migrations, opened through the same `openDatabase`
pragmas; `open.ts` made build-safe; proofs that the engine DB is untouched and that a rollback-era `migrate` still
accepts it.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/db/portal-auth.test.ts` (new), `src/core/db/db.test.ts` (extend)

**Intent**: Pin the store contract and the migration-track proofs before code exists.

**Contract**: Cases on temp dirs (never `data/`): portal track applies from empty to `user_version` 1 and is
idempotent; `openDatabase(path, portalMigrationsDir)` uses WAL + `busy_timeout` 5000; opening `portal.db` in a root
that holds an engine `ai-digest.db` at v8 leaves that file byte-identical (sha256 before/after) and at v8; the engine
`migrate` with an 8-file dir copy (simulated `bd96735`) still accepts the engine DB afterwards; `openDatabase` without
a dir still applies the engine track (engine callers unchanged); `migrationCount()` default still 8. Store: issue →
consume ok once, second consume refused, expired refused, unknown refused, two consumes of one token → exactly one
success; issuing a new token invalidates older unused ones; session create/lookup/expiry (30 days absolute)/delete;
throttle counts within 15 min and 24 h windows with an injected clock; cleanup removes expired tokens/sessions and
request rows older than 24 h; only hashes are stored (no raw token in any column); `openPortalDb` throws when
`NEXT_PHASE=phase-production-build` and when `AI_DIGEST_ROOT` is unset or blank.

#### 2. Build-safe `open.ts`

**File**: `src/core/db/open.ts`

**Intent**: Make the module bundle under Turbopack without tracing the repo, and let a caller pick the track.

**Contract**: `defaultMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "migrations")`; fs calls on the
migrations dir carry `/*turbopackIgnore: true*/`; `openDatabase(path: string, migrationsDir?: string): Db` (default
engine track). Behaviour for engine callers unchanged.

#### 3. Portal migration track and store

**File**: `src/core/db/portal-migrations/0001_portal_auth.sql` (new), `src/core/db/portal-auth.ts` (new)

**Intent**: Three tables (link tokens, sessions, link requests) and a small store; all access through it.

**Contract**: `login_tokens(token_hash TEXT PRIMARY KEY, created_at, expires_at, used_at NULL)`,
`sessions(token_hash TEXT PRIMARY KEY, created_at, expires_at)`, `login_requests(id INTEGER PRIMARY KEY, at)`; times
as ISO UTC text like the engine stores. Exports: `portalDbPath(env)` (`<AI_DIGEST_ROOT>/data/portal/portal.db`, null
when unset/blank), `openPortalDb(env)`, `recordLinkRequest(db, now, limits) → "ok" | "throttled"` (count + insert in
one transaction), `issueLoginToken(db, now) → token` (32 random bytes base64url, sha256 stored, TTL 15 min, older
unused tokens invalidated), `consumeLoginToken(db, token, now) → session token | null` (atomic, creates the session in
the same transaction), `findSession(db, token, now) → boolean`, `deleteSession(db, token)`, `pruneExpired(db, now)`.
Constants `LOGIN_TOKEN_TTL_MIN = 15`, `SESSION_DAYS = 30`, `LINK_LIMITS = { per15min: 3, per24h: 10 }`.

### Success Criteria:

#### Automated Verification:

- Red first: the new `portal-auth.test.ts` and `db.test.ts` cases fail before the code exists, other files pass
- Green: `node_modules/.bin/vitest run src/core/db` passes (sandbox disabled)
- Deliberate breaks, each red then restored: the consume `UPDATE` without `used_at IS NULL` (reuse case red); `openDatabase` ignoring `migrationsDir` (portal-track case red: `portal.db` gets the engine tables and `user_version` 8 — this break leaves `ai-digest.db` untouched, so it does NOT prove the byte-identical case); `portalDbPath` returning `<root>/data/ai-digest.db` (engine-untouched proof red: the engine file gains the portal tables); meta-check recorded in handoff §3 (the byte-identical proof must fail on a real write, not only on a version change)
- Local gate green without e2e (contract § Verification; baseline 58 files / 1364 tests + delta, `pnpm build` and smoke unchanged)

#### Manual Verification:

- [reviewer] No raw token column; times are UTC ISO text; every store write is one short synchronous transaction (no await inside)

---

## Phase 2: Login link mail, portal config and login operations

Driver: tdd
Driver why: no portal config reader, login mail or request/consume operation exists; smtp-server and temp-DB tests can lead them.
Full e2e in phase gate: no

### Overview

The engine-side operations the portal's Server Actions call (AGENTS.md FR-015): read the portal config, request a
link (throttle → token → mail), confirm a link (consume → session), check and end a session, validate a return path.
Nothing in `src/app` yet.

### Changes Required:

#### 1. Tests (red first)

**File**: `src/core/mail/smtp.test.ts` (extend or new cases), `src/core/portal/config.test.ts`,
`src/core/portal/login.test.ts`, `src/core/mail/login-mail.test.ts` (new)

**Intent**: Pin config validation, mail content and the operations end to end against the in-process SMTP server.

**Contract**: `readTransportConfig` problems name variables only; `readMailConfig` unchanged for its six names
(existing tests stay green); portal config: `PORTAL_LOGIN_EMAIL` one address (same rule as `MAIL_TO`),
`PORTAL_PUBLIC_URL` absolute `https://…` or `http://127.0.0.1[:port]` / `http://localhost[:port]`, no path beyond `/`,
no userinfo, else problem; `requestLoginLink` against `fakeServer`-style `smtp-server` (copied pattern, STARTTLS,
`tls: { rejectUnauthorized: false }` passed only by the test): mail to `PORTAL_LOGIN_EMAIL`, link base from
`PORTAL_PUBLIC_URL` only, `next=/x?y` carried into the link as a validated encoded `next` and `next=//evil` dropped, 4th request in 15 min → `throttled` and no mail, SMTP refusal → `failed` (still counted),
missing config → `not_configured` and no DB write; `confirmLoginLink` → session token once, then `invalid`;
`safeNextPath` accepts `/x?y`, refuses `//evil`, `/\evil`, `https://evil`, `javascript:`, empty → `/`; **risk #7**:
captured stdout/stderr of every operation (incl. the SMTP failure path with a server error message echoing the
recipient) contains neither the token, the link, the session token nor any config value.

#### 2. Transport split and portal config

**File**: `src/core/mail/smtp.ts`, `src/core/portal/config.ts` (new)

**Intent**: Reuse the transport validation without `MAIL_TO`; read the two new server-only names.

**Contract**: `readTransportConfig(env)` → five names (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`,
`MAIL_FROM`), same rules; `readMailConfig` = transport + `MAIL_TO` (same output as today). `readPortalConfig(env)` →
`{ ok: true, config: { transport, loginEmail, publicUrl, secureCookie } } | { ok: false, problems: string[] }`;
`secureCookie` true iff `publicUrl` is https; `sessionCookieName(secure)` → `__Host-ai_digest_session` or
`ai_digest_session`.

#### 3. Login mail (DESIGN-GAP 5)

**File**: `src/core/mail/login-mail.ts` (new)

**Intent**: Polish subject, text and HTML in the `src/core/mail/compose.ts` 640 px inline-style shell; a
`DESIGN-GAP 5` comment names the chosen copy.

**Contract**: `composeLoginMail({ link, ttlMinutes })` → `{ subject: "AI Digest — link logowania", text, html }`;
body: „Kliknij link, aby zalogować się do AI Digest: <link>. Link działa 15 minut i tylko raz. Jeśli to nie Ty prosiłeś
o link, zignoruj tę wiadomość.”; link HTML-escaped.

#### 4. Login operations

**File**: `src/core/portal/login.ts` (new)

**Intent**: The single implementation the Server Actions and the proxy call.

**Contract**: `requestLoginLink(env, { next }, deps?) → "sent" | "throttled" | "not_configured" | "failed" | "busy"`
(the link is `PORTAL_PUBLIC_URL/login/verify?token=<t>` plus `&next=<encoded safeNextPath(next)>` when that is not
`/`, so the owner lands where the proxy stopped them — plan review F4; `pruneExpired` runs inside its transaction);
`confirmLoginLink(env, token) → { ok: true, sessionToken, maxAgeSeconds } | { ok: false, reason: "invalid" |
"not_configured" | "busy" }`; `hasSession(env, token) → boolean` and `endSession(env, token)` need only the
**session config** `readSessionConfig(env)` (`AI_DIGEST_ROOT` + a valid `PORTAL_PUBLIC_URL`, which also gives the
cookie name), never the SMTP names — a broken mail variable must not log the owner out, and the P5 image smoke sets
only `PORTAL_PUBLIC_URL` (plan review F3); false when the session config is missing; `safeNextPath(raw) → string`.
Open/migrate errors fail closed (Critical Implementation Details); a test opens a root whose `data/portal` is a
file (open fails) and asserts `hasSession` false and `requestLoginLink` `failed`, nothing thrown. `SQLITE_BUSY`/locked → `busy`, never thrown. One log line per request on stdout
`portal: login_link result=<sent|throttled|failed|not_configured|busy>` and per confirm `portal: login_confirm
result=<ok|invalid|busy>`; a send failure adds the redacted cause on stderr (`redactor` over the transport config);
never a token, link or address. `deps` injects clock, transport factory and logger for tests.

### Success Criteria:

#### Automated Verification:

- Red first: new cases fail before the code exists, other files pass
- Green: `node_modules/.bin/vitest run src/core/mail src/core/portal` passes (sandbox disabled); `src/core/run-send.test.ts` and other `readMailConfig` callers' tests unchanged and green
- Deliberate breaks, each red then restored: the link built from a `host` argument instead of `PORTAL_PUBLIC_URL` (base-URL case red); the token appended to the `portal: login_link` log line (risk #7 case red); `safeNextPath` accepting `//` (open-redirect case red); meta-check in handoff §3 (the no-secret assertion must search for the actual token value, not only for variable names)
- Local gate green without e2e (baseline + delta)

#### Manual Verification:

- [reviewer] Login mail copy carries the `DESIGN-GAP 5` comment; no `MAIL_TO` read on the login path (FR-013); every operation is callable from both a Server Action and a test without Next imports

---

## Phase 3: Gate, routes and login UI (proxy, `/login`, `/login/verify`, logout), smokes and image source copy

Driver: impl
Driver why: Next.js proxy, pages, Server Actions and kit components are framework wiring proven by the build, the smokes and the browser suite, not by unit tests.
Full e2e in phase gate: yes

### Overview

The Next layer over P2's operations, the kit's Button copied in, the build config, both smokes adjusted to a login
screen at `/`, and the `Dockerfile` copying what the portal now imports. The seed spec follows `/` to the login screen.

### Changes Required:

#### 1. Proxy (the gate)

**File**: `src/proxy.ts` (new)

**Intent**: Every request except static assets passes the session check (full lookup, decision 4 of research).

**Contract**: matcher excludes `_next/static`, `_next/image`, `icon.svg`, `reading-desk-mark.svg`, `fonts/`;
allowlist `/login`, `/login/verify` (and their action POSTs), `/api/health`; no valid session → pages `307
/login?next=<path+search>`, `/api/*` → `401` (empty body); a logged-in request to `/login` → `307 /`. Calls
`hasSession` from `src/core/portal/login.ts`.

#### 2. Login pages and Server Actions

**File**: `src/app/login/page.tsx`, `src/app/login/verify/page.tsx`, `src/app/login/actions.ts`,
`src/app/login/*-form.tsx` (client leaves), `src/app/logout-button.tsx` (or a co-located action), `src/app/page.tsx`

**Intent**: Kit layout (`form mx-auto max-w-sm border-y py-8`, mark, „Wróć do czytelni”, „AI Digest · dostęp
prywatny”), states from P2's results, every gap marked with a `DESIGN-GAP` comment.

**Contract**: `/login`: one submit button (DESIGN-GAP 1) „Wyślij link logowania”, pending „Wysyłanie…” disabled;
results below the control with `role="alert"`/`aria-describedby` for errors and `role="status"` for "sent": sent
(DESIGN-GAP 2) „Jeśli logowanie jest dozwolone, link jest już w drodze. Sprawdź skrzynkę — link działa 15 minut i tylko
raz.”; throttled (DESIGN-GAP 4) „Zbyt wiele próśb o link. Spróbuj ponownie za kilka minut.”; not configured
„Logowanie nie jest skonfigurowane na serwerze.”; busy/failed „Nie udało się wysłać linku. Spróbuj ponownie za
chwilę.”. `/login/verify?token=…&next=…`: GET renders a confirm button (DESIGN-GAP 3) „Zaloguj” with text „Potwierdź
logowanie do AI Digest.”, no state change; the action consumes, sets the cookie (`httpOnly`, `sameSite: "lax"`,
`path: "/"`, `secure` + `__Host-` name per config, `maxAge` 30 days) and redirects to `safeNextPath(next)`; invalid
(DESIGN-GAP 3) „Ten link jest nieważny, wygasł albo został już użyty.” with a link „Poproś o nowy link” to `/login`.
Root page: the F-01 shell plus a „Wyloguj” form button (DESIGN-GAP 6, top-right, ghost variant) whose action calls
`endSession`, deletes the cookie and redirects to `/login` (the deletion `Set-Cookie` repeats `secure` and `path: "/"`:
a browser ignores a `__Host-` cookie update without them — plan review F9). The `/login` form carries `next` from
its search params in a hidden field to the request action (P2 `requestLoginLink(env, { next })`). Actions other than the two login ones re-check the
session (DAL). Pages that read cookies/search params do it inside `<Suspense>`; DB-touching modules are dynamic.

#### 3. Kit components

**File**: `src/components/ui/button.tsx`, `src/lib/utils.ts`, `components.json` (new); `package.json`

**Intent**: Copy the kit's Button and `cn` unchanged (profile § 6), header noting the kit source; ≤ 3 new UI files.

**Contract**: prod deps exact-pinned within the kit's majors: `class-variance-authority` ^0.7, `radix-ui` ^1.4,
`clsx` ^2, `tailwind-merge` ^3 (each passes pnpm `minimumReleaseAge` and `scripts/audit-prod.sh`). The mark stays the
`public/reading-desk-mark.svg` `<img>` already used by `src/app/page.tsx`.

#### 4. Build config, format scope

**File**: `next.config.ts`, `package.json`

**Intent**: Trace both migration tracks; shrink the public surface (F-01 follow-up #8); format the new portal code
(F-01 follow-up #2).

**Contract**: `outputFileTracingIncludes: { "/*": ["src/core/db/migrations/*.sql",
"src/core/db/portal-migrations/*.sql"] }`; `images: { unoptimized: true }`; `"format:check": "prettier --check src/app
src/components src/lib src/proxy.ts"` (gate step names unchanged in `scripts/ci-local/gate.sh` and `ci.yml`).

#### 5. Smokes (+ F-01 follow-up #7)

**File**: `scripts/portal-local.sh`, `scripts/portal-local.test.ts`, `scripts/image-smoke.sh`

**Intent**: Assert the gate instead of a public root page; refuse a stale reused server.

**Contract**: `portal-local.sh smoke`: `GET /` → `307` with `Location` starting `/login` (`curl` without `-L`) → `PASS:
/ redirects to /login`; `GET /login` → 200 containing `>Wróć do czytelni<` → `PASS: /login renders Wróć do czytelni`;
stylesheet taken from `/login` → `PASS: static asset 200`; reuse branch accepted only when that stylesheet path exists
under this build's `.next/static` (else `portal-local: port <p> serves another build` exit 1); `portal-local.test.ts`
gains the stale-reuse case. `image-smoke.sh` portal client: `redirect: "manual"`; lines `PASS: portal / redirects to
/login`, `PASS: portal /login renders the login screen` replace `PASS: portal / renders AI Digest`; static asset and
health lines unchanged; `portal_flags` unchanged.

#### 6. Image source copy

**File**: `Dockerfile`

**Intent**: The `portal-build` stage builds what `src/app` now imports.

**Contract**: `portal-build` also copies `src/core`, `src/components`, `src/lib`, `src/proxy.ts` (and
`components.json` if the build reads it); `runtime` stage unchanged.

#### 7. Seed spec

**File**: `tests/e2e/seed.spec.ts`

**Intent**: Keep `portal-shell-renders` meaningful while unauthenticated: `/` lands on the login screen with kit styles
and the mark (P4 moves the shell check under storageState).

**Contract**: same risk id and assertions (title, styles, mark `naturalWidth > 0`) against the login screen after the
redirect.

### Success Criteria:

#### Automated Verification:

- `pnpm build` exits 0 with no "Dynamic filesystem access causes tracing of the whole project" warning; `.next/standalone` contains `src/core/db/migrations/0008_source_health.sql` and `src/core/db/portal-migrations/0001_portal_auth.sql` and no `data/` dir; `git status --porcelain data/` and `ls data/portal` show the build created nothing under `data/`
- `scripts/portal-local.sh smoke 3100` prints the redirect, login-render and asset PASS lines and exits 0; `lsof -ti :3100` empty after; `scripts/portal-local.test.ts` (incl. the stale-reuse case) passes
- Live check on `scripts/portal-local.sh serve 3100` with a scratchpad `AI_DIGEST_ROOT` (absolute literal path, never `data/`): `curl -si /api/anything` → 401; `curl -si /api/health` → 200 `ok`; `curl -si -b 'ai_digest_session=bogus' /` → 307 to `/login`; server killed, port free
- Deliberate breaks, each red then restored: `/` added to the proxy allowlist (smoke redirect line FAILs and the seed spec fails); `outputFileTracingIncludes` removed (live check: the action path fails to open the DB — `busy`/error state — meta-check: proves the includes, not the store); recorded in handoff §3
- `pnpm format:check` covers the new paths and exits 0; `scripts/audit-prod.sh` exits 0 with the new deps
- Local gate green including `pnpm exec playwright test` (seed passes against the login screen; e2e baseline 1, +0)

#### Manual Verification:

- [visual] Screenshots at 1280 px and ~400 px (`scripts/portal-local.sh serve 3101` with a scratchpad `AI_DIGEST_ROOT`; SMTP vars pointing at the P4 sink `tests/e2e/support/smtp-sink.ts` once it exists, otherwise not-configured): login idle, pending („Wysyłanie…”), link sent, throttled (4th request), not configured, `/login/verify` confirm, invalid/used link (one shared state for expired/used/invalid), logged-in shell with „Wyloguj” — copy as chosen for DESIGN-GAPs 1, 2, 3, 4, 6; kit layout, tokens, visible focus
- [human] Accept or replace the copy chosen for DESIGN-GAPs 1–6 (button „Wyślij link logowania”, pending „Wysyłanie…”, sent, throttled, confirm „Zaloguj”, invalid, login mail subject „AI Digest — link logowania” and body from P2, „Wyloguj” top-right) — kit has none
- [reviewer] No `src/core/**` import in a `"use client"` file; every Server Action except the two login ones re-checks the session; no raw hex; `/api/health` handler unchanged

---

## Phase 4: E2E harness — SMTP sink webServer, auth `setup` project, authenticated seed

Driver: impl
Driver why: Playwright config, a test-only sink script and a setup project are test infrastructure proven by running the suite, with no risk spec of their own.
Full e2e in phase gate: yes

### Overview

The suite can log in through the product: a test-only SMTP sink receives the login mail, a `setup` project follows the
link and saves storageState, and the seed runs authenticated. No sink or bypass exists in product code.

### Changes Required:

#### 1. SMTP sink

**File**: `tests/e2e/support/smtp-sink.ts` (new; run with `tsx`)

**Intent**: Receive mail on `E2E_PORT+1` and write each message to a mailbox dir.

**Contract**: `smtp-server` (dev dep), STARTTLS with its built-in cert, AUTH accepted, writes
`$AI_DIGEST_E2E_DIR/mail/<n>.eml`; listens on `127.0.0.1` only; helper `tests/e2e/support/mailbox.ts`:
`mailCount()` taken before a request and `waitForLinkAfter(count)` → the login link of the first mail beyond that count
(parsed from the text part), polling with a timeout, never a fixed sleep (plan review F1).

#### 2. Playwright config

**File**: `playwright.config.ts`

**Intent**: Add the sink entry and the portal env; add `setup` → `chromium` with storageState; keep the recorded
fields (command, port, base URL, reuse rule) as `/10x-e2e-setup` wrote them.

**Contract**: `process.env.AI_DIGEST_E2E_DIR ??= mkdtempSync(join(tmpdir(), "ai-digest-e2e-"))`; `webServer` array:
(1) sink `pnpm exec tsx tests/e2e/support/smtp-sink.ts`, `port: PORT + 1`; (2) the existing portal entry plus `env`:
`AI_DIGEST_ROOT=$AI_DIGEST_E2E_DIR/root`, `SMTP_HOST=127.0.0.1`, `SMTP_PORT=<PORT+1>`, `SMTP_USER`/`SMTP_PASS` fixed
test strings, `MAIL_FROM`, `PORTAL_LOGIN_EMAIL` test addresses (`*.invalid`), `PORTAL_PUBLIC_URL=http://127.0.0.1:<PORT>`,
`NODE_TLS_REJECT_UNAUTHORIZED=0` (E2E env only). All five transport names and both `PORTAL_*` names are always set
here, so the standalone server's copy of the repo `.env` never supplies a real host (plan review F5). Projects:
`setup` (`testMatch: /.*\.setup\.ts/`), `chromium` (`dependencies: ["setup"]`, `storageState:
"playwright/.auth/owner.json"`), `anon` (no storageState, `dependencies: ["setup"]` so its link requests never overlap
the setup's — plan review F1; for P6 specs named `*.anon.spec.ts`). The config refuses (throws) when `PORT` or
`PORT + 1` is 3000 or 4321 (profile § 3 protected ports, reachable through `E2E_PORT`). The comments "auth: none
until S-01" and "No env file is loaded" (false for the standalone server) are replaced.

#### 3. Setup and seed

**File**: `tests/e2e/auth.setup.ts` (new), `tests/e2e/seed.spec.ts`

**Intent**: Log in through the UI once per run; the seed checks the authenticated shell again.

**Contract**: setup: `/` → login → „Wyślij link logowania” → wait for „link jest już w drodze” → read newest link →
open → „Zaloguj” → expect the shell („Wyloguj” visible) → save storageState. Seed: back to the F-01 shell assertions
(wordmark, styles, mark) plus „Wyloguj” visible, under storageState.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test` passes from a cold start (nothing on 3102/3103 first): setup + seed (e2e baseline 1 → 2 passed, +1 setup); `lsof -ti :3102` and `lsof -ti :3103` empty after
- A second full run right after the first passes too (fresh run dir, throttle not hit)
- No product file reads `AI_DIGEST_E2E_DIR` or `NODE_TLS_REJECT_UNAUTHORIZED`: `git grep -n 'AI_DIGEST_E2E_DIR\|NODE_TLS_REJECT' -- src scripts deploy Dockerfile` finds nothing
- Deliberate break, red then restored: the sink drops messages (setup fails waiting for a link); meta-check: the seed fails only through its dependency on setup, recorded in handoff §3
- Local gate green including e2e

#### Manual Verification:

- [reviewer] The sink is a dev-only path (`smtp-server` stays a dev dependency, `PASS: smtp-server not in the image` still printed); `playwright/.auth/` stays gitignored and uncommitted

---

## Phase 5: Server wiring, image DB proof, runbook, docs, profile, follow-ups and seam sweep

Driver: impl
Driver why: wrapper flags, image smoke, runbook and docs dominate; the wrapper's dry-run test cases are written with the change in existing test files. E2E in the gate because the seam sweep may edit `src/app`, `src/proxy.ts`, `playwright.config.ts` and the seed (plan review F2).
Full e2e in phase gate: yes

### Overview

The portal container gets its state dir and env file; the image smoke proves `better-sqlite3` and the traced
migrations work in the linux image; runbook and docs describe the maintainer's steps; profile and `.env.example`
record the new names and the E2E sink port; follow-ups filed; seam sweep over P1–P5.

### Changes Required:

#### 1. Wrapper `mode_portal`

**File**: `deploy/systemd/ai-digest-run.sh`, `deploy/systemd/ai-digest-run.test.ts`

**Intent**: Least privilege: only the portal state dir and the portal env file.

**Contract**: before `docker run`, refuse a symlink at `$APP_DIR/portal-state`, `install -d -o 1000 -g 1000 -m 0700`
it; missing `$APP_DIR/portal.env` → `die` exit 3 (like `need_secrets`); args gain `--env-file "$APP_DIR/portal.env"`
and `-v "$APP_DIR/portal-state:/srv/ai-digest/data/portal"` outside `PORTAL_FLAGS` (which stays equal to
`portal_flags`); `secrets.env` and `$APP_DIR/root` never appear in portal args; header comment "it never touches the
database" replaced. Tests (dry-run pattern `AI_DIGEST_RUN_DRY_RUN=1`): argv contains the mount and env file; missing
`portal.env` exits 3; symlinked state dir refused; no `secrets.env`/`root` in argv; flag-set equality test unchanged.

#### 2. Image smoke DB proof

**File**: `scripts/image-smoke.sh`

**Intent**: Prove in the linux image that the proxy opens `portal.db` (native binding + traced portal migrations).

**Contract**: the portal container additionally gets a temp state dir (owner 1000) mounted at
`/srv/ai-digest/data/portal` and `-e PORTAL_PUBLIC_URL=http://127.0.0.1:3000`; the client requests `/` with cookie
`ai_digest_session=bogus` → 307; afterwards `portal.db` exists in the temp dir with `user_version` 1 → `PASS: portal
opens portal.db in the image (user_version 1)`; temp dir removed on exit.

#### 3. Runbook and docs

**File**: `deploy/README.md` § 16 (and § 7 secrets table), `AGENTS.md`, `.env.example`

**Intent**: Document the maintainer's new steps and the rollback note; keep agent docs true.

**Contract**: § 16: create `/opt/ai-digest/portal.env` (`root:root` 600) with `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASS`, `MAIL_FROM`, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL` (the public https address; placeholders only), the
state dir `/opt/ai-digest/portal-state` (created by the wrapper), reinstall `deploy/` (§ 15 window), the live login
proof, the Server Actions Origin check behind Caddy (fallback `serverActions.allowedOrigins` from config), and a
rollback note (`portal.db` is disposable, not backed up, ignored by `bd96735`). `AGENTS.md`: `src/proxy.ts`,
`src/app/login/`, `src/components/ui/`, `src/lib/`, `src/core/portal/`, `src/core/db/portal-auth.ts` +
`portal-migrations/`, the E2E sink and setup project; the "imports no `src/core` code yet" line removed.
`.env.example`: `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL` names with a comment (portal only, server `portal.env`).

#### 4. Profile (gate change made by P4)

**File**: `context/foundation/autonomous-run.md` §§ 2, 3, 9 and `context/foundation/autonomous-run.env` (same commands)

**Intent**: The E2E gate now also needs `E2E_PORT+1` (3103) free; screenshots of logged-in states log in through the
sink.

**Contract**: § 2 e2e row: "nothing may listen on 3102 or 3103 first"; § 3: row "E2E SMTP sink port: `3103`
(`E2E_PORT+1`, test-only)"; § 9 "Playwright fallback auth flow": the `setup` project / storageState
`playwright/.auth/owner.json` (login through the sink). Gate command `pnpm exec playwright test` unchanged.

#### 5. Follow-ups

**File**: `context/changes/owner-login-link/follow-ups/review-fixes.md` (new),
`context/archive/2026-11-12-portal-walking-skeleton/follow-ups/review-fixes.md`

**Intent**: Record deferred items with `Trigger:` lines; close the F-01 items this slice resolves.

**Contract**: new: (1) portal's first read of `ai-digest.db` read-only, mount decision — `Trigger: S-02`; (2)
`user_version` tolerance policy in `migrate` — `Trigger: first engine migration after the portal is live`; (3)
`test-stack.md` § E2E stale (setup project, storageState, sink entry) — `Trigger: next /10x-e2e-setup run`; (4)
`test-plan.md` lacks a portal-boundary risk — `Trigger: /10x-test-plan --refresh`; (5) Playwright not a
`ci-local` job (existing, re-stated with the sink port) — `Trigger: next change to scripts/ci-local.sh`. F-01 file: #1,
#2, #5, #7, #8 get `Closed by owner-login-link` lines.

#### 6. Seam sweep (P1–P5)

**Intent**: Read the diff of P1–P5 for duplicated helpers (a second cookie-name or root reader, a second token
hasher, flag sets outside `PORTAL_FLAGS`), stale comments (`open.ts`, `mode_portal`, `image-smoke.sh` header,
`playwright.config.ts`, `src/app/page.tsx` DESIGN-GAP text), and stale docs; fix in place; list findings in handoff §3.

### Success Criteria:

#### Automated Verification:

- `node_modules/.bin/vitest run deploy/systemd scripts` passes (sandbox disabled), incl. the new `mode_portal` cases and the unchanged flag-set equality
- `docker build --platform linux/amd64 -t ai-digest:local .` then `scripts/image-smoke.sh ai-digest:local` prints the new portal PASS lines (redirect, login screen, portal.db user_version 1) and `ALL PASSED` (sandbox disabled; amd64 under Rosetta proves the linux-x64 binding loads and the migrations are traced; native timing is proven only live)
- `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED`; shellcheck (AGENTS.md command) on `deploy/systemd/ai-digest-run.sh` and `scripts/*.sh` exits 0
- Deliberate breaks, each red then restored: `--env-file secrets.env` in `mode_portal` (wrapper test red); `portal-migrations` dropped from `outputFileTracingIncludes` (image smoke's portal.db line FAILs); meta-check in handoff §3
- `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS; profile and env agree on 3103 (`grep -n 3103 context/foundation/autonomous-run.md context/foundation/autonomous-run.env` matches both); `grep -n 'imports no .src/core' AGENTS.md` finds nothing
- Follow-ups: `grep -c '^ *Trigger:' context/changes/owner-login-link/follow-ups/review-fixes.md` ≥ 5; the F-01 file carries the five Closed lines
- Seam sweep done: findings and fixes listed in handoff §3
- Scope: `git diff --name-only bd96735..HEAD` lists only files named in this plan (plus `context/changes/owner-login-link/`, `context/foundation/roadmap.md`, `pnpm-lock.yaml`)
- Local gate green including e2e (baseline + delta)

#### Manual Verification:

- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> image` has lines `PASS: portal /api/health ok`, `PASS: portal static asset 200`, `PASS: portal healthy under the server flags`, `PASS: smtp-server not in the image` and `ALL PASSED` (all seen in `scripts/ci-local.sh --log 3c07ae5ce27b5a7191bc8f5fb1d67f99e9c868a6 image`), plus lines matching `^PASS: portal / redirects to /login$`, `^PASS: portal /login renders the login screen$` and `^PASS: portal opens portal\.db in the image \(user_version 1\)$` (new, not yet printed by any job); proven under Rosetta (amd64 emulation)
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <40-hex PR head sha> gate` has `::: pnpm format:check` and `::: audit` and a line matching `Test Files .*passed` with none matching `Test Files .*failed` (format seen as `Test Files  58 passed (58)` in `scripts/ci-local.sh --log 3c07ae5ce27b5a7191bc8f5fb1d67f99e9c868a6 gate`); `ops-check` log has `PASS: systemd units installed and verified` and `ALL PASSED` (seen in the same sha's `ops-check` log)
- [human] Confirm the deviations from the literal PRD/change.md text: (a) auth state in a separate `portal.db`, not engine migration 0009 (change.md "Migration expected? Yes, 0009"); (b) the login address is a new server variable `PORTAL_LOGIN_EMAIL`, not `MAIL_TO`; (c) the proxy does a full DB lookup despite the Next guide's "optimistic only" advice; (d) `portal.db` is not in the nightly backup; (e) the link-request throttle is global, so anyone can use the 10/24 h budget (10 mails to the owner, then no link for up to 24 h; an existing 30-day session is unaffected); (f) an anonymous visitor sees the throttled and not-configured states (login-mechanism state, against the literal PRD „bez zalogowania … ani stanu”)
- [human] Server (runbook § 16, after the merge sha is deployed and `scripts/prod-verify.sh <sha>` exit 0): create `/opt/ai-digest/portal.env` (`root:root` 600) with the seven names; reinstall `deploy/` in the § 15 window (`install-ops.sh` reports `changed:` for `ai-digest-run`); then the existing § 16 Caddy/UFW/enable steps
- [human] Live proof: `https://<domena portalu>/` shows the login screen; „Wyślij link logowania” delivers one mail to the login address; the link opens the confirm screen, „Zaloguj” lands on the shell (Server Actions Origin check passes behind Caddy; if it fails, set `serverActions.allowedOrigins` from config per § 16); the same link a second time shows the invalid state; „Wyloguj” returns to the login screen; `journalctl -u ai-digest-portal` shows `portal: login_link result=sent` and no token or link
- [human] Refresh `context/foundation/test-stack.md` § E2E with `/10x-e2e-setup` (setup project, storageState, sink entry) and add a portal-boundary risk with `/10x-test-plan --refresh`

---

## Phase 6: Login-flow E2E — portal boundary specs

Driver: e2e
Driver why: the risk (no content without a session; the link logs in once) crosses routing, cookies, Server Actions and the DB and exists only end to end; the feature is built by P3 and the harness by P4; contract E2E=on.
Full e2e in phase gate: yes

### Overview

Browser specs for the portal-boundary risk. `test-plan.md` covers phase 1 only, so the risk is named descriptively:
**portal-boundary** — PRD `prd-v2.md` § Constraints › „Wymagania jakościowe na granicy portalu” („bez zalogowania
portal nie ujawnia żadnej treści ani stanu; link jest jednorazowy i krótkotrwały; zgadywanie nic nie daje”).

### Changes Required:

#### 1. Specs

**File**: `tests/e2e/portal-boundary.anon.spec.ts` (new, project `anon`)

**Intent**: One reviewed spec file per risk, risk id in the title, modelled on the seed and
`.claude/skills/10x-e2e/references/e2e-quality-rules.md`.

**Contract**: tests titled `portal-boundary: …`: (a) a deep path (`/anything?x=1`) shows the login screen and the URL
carries `next=/anything?x=1`; `request.get("/api/anything")` → 401; (b) serial flow: request a link → open it → confirm
→ lands on `next` → reopen the same link and confirm → invalid state; → „Wyloguj” → login screen, and the old cookie
value (captured before logout, replayed in a fresh context) gets the login screen; (b) and (c) sit in one
`test.describe.configure({ mode: "serial" })` block and take links only through `mailCount()`/`waitForLinkAfter()`
(plan review F1); (c) `/login/verify?token=<valid>&next=//example.com` lands on `/` (open redirect refused) — may share the link of (b) only if ordered before its consumption, else its own request. At most 2 link requests per run (throttle 3/15 min).

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/portal-boundary.anon.spec.ts` passes, then the full suite passes (e2e baseline after P4 2, + the new tests)
- Deliberate breaks, each red then restored and quoted in handoff §3: consume without `used_at IS NULL` (reuse test red); `/anything` added to the proxy allowlist (deep-path test red); `safeNextPath` returning `next` raw (open-redirect test red); meta-check: each break turns only its own test red
- Ports 3102/3103 free after the suite
- Local gate green including e2e

#### Manual Verification:

- [reviewer] Specs use role-based locators and wait for state, no fixed sleeps; no product code path added for tests

---

## Testing Strategy

### Unit Tests:

- `src/core/db/portal-auth.test.ts`, `db.test.ts`: track, store, engine-untouched and rollback proofs.
- `src/core/portal/config.test.ts`, `login.test.ts`, `src/core/mail/login-mail.test.ts`, `smtp.test.ts`: config,
  operations against an in-process `smtp-server`, throttle, return path, risk #7 (no token/link/value in output).
- `scripts/portal-local.test.ts`: stale reuse; `deploy/systemd/ai-digest-run.test.ts`: `mode_portal` argv.

### Integration Tests:

- `scripts/portal-local.sh smoke 3100` (gate), `scripts/image-smoke.sh` (CI job `image`), `install-ops.test.sh`.
- Playwright: setup + seed (P4), portal-boundary specs (P6).

### Manual Testing Steps:

1. P3 `[visual]` screenshots of every login state, desktop and ~400 px.
2. The maintainer's § 16 steps and the live login proof (P5 `[human]` rows).

## Performance Considerations

The proxy opens `portal.db` once per process (module-level handle) and does one indexed primary-key lookup per
request with a cookie; requests without a cookie never touch the DB. WAL + `busy_timeout` 5000 inside one process.

## Migration Notes

New file, new track: `src/core/db/portal-migrations/0001_portal_auth.sql` (profile § 4 rules per track: forward-only,
one transaction per file, numbered from 0001). No existing table altered, so no populated-table proof; the engine DB
is proven byte-identical and still accepted by an 8-migration `migrate`. Rollback to `bd96735`: its engine never opens
`portal.db`, its portal opens no DB; a re-deploy reuses `portal.db` as is. Deleting `portal.db` only logs the owner
out.

## References

- Research: `context/changes/owner-login-link/research.md`; identity, DESIGN-GAPs and risks: `change.md`
- Format example: `context/archive/2026-11-12-portal-walking-skeleton/plan.md`
- `src/core/db/open.ts` `openDatabase`, `migrate`; `src/core/mail/smtp.ts` `readMailConfig`, `createTransport`, `redactor`;
  `src/core/run-send.test.ts` `fakeServer`; `deploy/systemd/ai-digest-run.sh` `mode_portal`, `PORTAL_FLAGS`;
  `scripts/image-smoke.sh` `portal_flags`; `scripts/portal-local.sh`; `playwright.config.ts`; `tests/e2e/seed.spec.ts`
- Next docs: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`,
  `02-guides/authentication.md`, `02-guides/authentication-with-cache-components.md`, `02-guides/data-security.md`
- Kit: `designs/docs/SCREENS.md` § Login, `designs/src/components/ui/button.tsx`, `designs/src/lib/utils.ts`

## Open Risks & Assumptions

- Server Actions Origin check behind Caddy is proven only live (P5 `[human]`); fallback documented.
- `better-sqlite3` in the linux portal image is proven under Rosetta in CI; native behaviour only after § 16.
- A mail scanner that follows links and POSTs forms could consume a token; GET-only scanners cannot.
- Throttle numbers (3/15 min, 10/24 h) are a guess for one owner; changing them is a constant.

## Known risks

Recorded by the plan review (`reviews/plan-review.md`); not fixed in the phases.

- **Global throttle is a denial-of-login lever** (F8): an anonymous visitor can spend the 10/24 h budget, mailing the
  owner 10 links and blocking new links for up to 24 h. Accepted: per-IP limits would trust `X-Forwarded-For`, and a
  30-day session keeps a logged-in owner unaffected. `[human]` 5.12 (e). Would change: a real incident, then a
  per-client limit keyed on Caddy's `client_ip` header.
- **Throttled / not-configured states are visible without login** (F8): login-mechanism state, not portal content.
  `[human]` 5.12 (f). Would change: the maintainer reading the PRD literally (then one fixed "sent if allowed" message).
- **E2E retries vs throttle**: `retries: process.env.CI ? 2 : 0`; a retried link-requesting test under `CI=1` can
  push one run past 3 links in 15 min (setup 1 + P6 2 = the whole budget). Playwright is not a `ci-local` job yet;
  when it becomes one, give link-requesting tests `retries: 0` or a per-run fresh dir per retry.

## Autonomous decisions

1. **Phase order P1 tdd → P2 tdd → P3 impl → P4 impl (E2E harness) → P5 impl (server, docs, seam sweep) → P6 e2e.**
   Chosen: the step prompt requires the seam sweep in the last impl/tdd phase and e2e phases after it, and the
   profile write to come in a phase later than the gate change (P4 changes the E2E preconditions, P5 writes the
   profile). Rejected: research's P4 e2e before P5 impl (breaks the order rule); harness inside P6 (an e2e phase would
   then also change the gate, with no later impl phase to record it). Would change: the contract allowing an e2e phase
   to write the profile.
2. **`open.ts` fix in P1, `Dockerfile` source copy and both smokes in P3.** Chosen: P3 is the first phase whose
   `pnpm build` traces `src/core`; the image must build and its smoke match at every phase commit. Would change: none.
3. **Separate `portal.db` + own migration track** (research R1) — **against change.md's literal "migration 0009"**;
   `[human]` row 5.12 (a). Would change: the maintainer preferring one DB file with a documented restore-based rollback.
4. **Throttle 3 per 15 min / 10 per 24 h, global; token TTL 15 min; session 30 days absolute** (research
   recommendation). Rejected: per-IP limits, sliding sessions. Would change: owner feedback that 3 links are too few.
5. **Distinct throttled / not-configured / failed states instead of one fixed "sent if allowed" message.** Chosen: with
   no address input there is nothing to enumerate, and the owner needs to know why no mail came. Rejected: research's
   single-state answer. Would change: an address field being added.
6. **Portal requires `AI_DIGEST_ROOT`** (no repo-root fallback). Chosen: `resolveRoot`'s fallback would write the
   maintainer's `data/` from a local portal; the image sets the variable. Would change: none.
7. **Cookie name from `PORTAL_PUBLIC_URL` scheme** (`__Host-` + `Secure` over https; plain over loopback http).
   Would change: the portal served over plain http publicly (never planned).
8. **E2E mail capture through a test-only sink `webServer` on `E2E_PORT+1` (3103)** with
   `NODE_TLS_REJECT_UNAUTHORIZED=0` in the E2E env only. The contract allows a mock-server entry; Playwright starts
   and stops it. Run dir shared via `process.env.AI_DIGEST_E2E_DIR ??= mkdtemp` so every run starts with a fresh
   throttle. Rejected: a file transport switch in product code (a production bypass). Would change: the contract
   forbidding the extra port.
9. **DESIGN-GAP copy** (gaps 1–6): „Wyślij link logowania” / „Wysyłanie…”; sent „Jeśli logowanie jest dozwolone, link
   jest już w drodze…”; confirm „Zaloguj” (the kit's own word); invalid „Ten link jest nieważny, wygasł albo został już
   użyty.”; throttled „Zbyt wiele próśb o link…”; mail subject „AI Digest — link logowania”; „Wyloguj” top-right of
   the shell. Each marked in code; `[human]` row 3.8 and `[visual]` row 3.7. Would change: kit copy from the designer.
10. **Kit Button copied with its deps (`radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`)** rather than a
    hand-made button. Profile § 6 makes the kit's components the source. Would change: `scripts/audit-prod.sh` finding
    a high advisory in one of them (then drop `asChild`/`Slot` and the `radix-ui` dep, recorded as a deviation).
11. **P4 says `Full e2e in phase gate: yes` although it touches no route or rendered UI.** Chosen: it changes the
    Playwright config, the webServers and the seed, and the suite is its only proof. Rejected: `no` with the suite only
    in a criterion row (the same run, less visible to the orchestrator). Would change: the orchestrator rejecting `yes`
    for a test-infrastructure phase (then rows 4.1/4.2 still run the suite).
12. **No roadmap edit beyond `S-01 → planning`** (skill's roadmap sync), committed with the plan as the step prompt
    asks.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Portal auth store — own DB file and migration track, Turbopack-safe `open.ts`

#### Automated

- [x] 1.1 Red first: new portal-auth and db cases fail, other files pass — 88a82ad
- [x] 1.2 Green: vitest src/core/db passes — 88a82ad
- [x] 1.3 Deliberate breaks (consume without used_at check, migrationsDir ignored) go red and are restored; meta-check recorded — 88a82ad
- [x] 1.4 Local gate green without e2e (baseline + delta) — 88a82ad

#### Manual

- [x] 1.5 [reviewer] No raw token column; UTC ISO times; short synchronous transactions only — impl-review 2026-11-13

### Phase 2: Login link mail, portal config and login operations

#### Automated

- [x] 2.1 Red first: new mail, config and login cases fail, other files pass — b82d1e3
- [x] 2.2 Green: vitest src/core/mail and src/core/portal pass; readMailConfig callers unchanged — b82d1e3
- [x] 2.3 Deliberate breaks (host-based link, token in log line, // accepted) go red and are restored; meta-check recorded — b82d1e3
- [x] 2.4 Local gate green without e2e (baseline + delta) — b82d1e3

#### Manual

- [x] 2.5 [reviewer] DESIGN-GAP 5 comment on the login mail; no MAIL_TO on the login path; operations free of Next imports — impl-review 2026-11-13

### Phase 3: Gate, routes and login UI (proxy, `/login`, `/login/verify`, logout), smokes and image source copy

#### Automated

- [x] 3.1 Build exits 0 without whole-project tracing; standalone has both migration tracks and no data dir; build writes nothing under data/ — f472ec7
- [x] 3.2 portal-local smoke 3100 prints redirect, login-render and asset PASS lines; port free; portal-local tests incl. stale reuse pass — f472ec7
- [x] 3.3 Live check with scratchpad root: /api/anything 401, /api/health ok, bogus cookie redirects to /login; port free — f472ec7
- [x] 3.4 Deliberate breaks (/ allowlisted, tracing includes removed) go red and are restored; meta-check recorded — impl-review 2026-11-13: `/` allowlisted turns the smoke red; the tracing-include break cannot go red (Turbopack traces both dirs itself), substituted by the image-smoke `portal.db user_version 1` line proven red by P5 on an image without the migrations
- [x] 3.5 format:check covers the new paths; audit-prod exits 0 with the new deps — f472ec7
- [x] 3.6 Local gate green including e2e (seed against the login screen) — f472ec7

#### Manual

- [x] 3.7 [visual] Login idle, pending, link sent, throttled, not configured, verify confirm, invalid/used link, logged-in shell with logout at 1280 px and ~400 px — visual gate 2026-11-13, `reviews/visual-review.md`; fix `456b286` (focus ring, dead-link state)
- [x] 3.8 [human] Accept or replace the copy chosen for DESIGN-GAPs 1–6 incl. the login mail — decyzja właściciela 2026-11-13: teksty DESIGN-GAP 1–6 i mail z linkiem zostają
- [x] 3.9 [reviewer] No src/core import in client files; actions re-check the session; no raw hex; health handler unchanged — impl-review 2026-11-13

### Phase 4: E2E harness — SMTP sink webServer, auth `setup` project, authenticated seed

#### Automated

- [x] 4.1 Full suite passes from cold start (setup + seed, e2e baseline + 1); ports 3102 and 3103 free after — 49caf5e
- [x] 4.2 A second full run right after passes too — 49caf5e
- [x] 4.3 No product file reads AI_DIGEST_E2E_DIR or NODE_TLS_REJECT_UNAUTHORIZED — 49caf5e
- [x] 4.4 Deliberate break (sink drops messages) goes red and is restored; meta-check recorded — 49caf5e
- [x] 4.5 Local gate green including e2e — 49caf5e

#### Manual

- [x] 4.6 [reviewer] Sink stays dev-only (smtp-server not in the image); playwright/.auth uncommitted — impl-review 2026-11-13

### Phase 5: Server wiring, image DB proof, runbook, docs, profile, follow-ups and seam sweep

#### Automated

- [x] 5.1 vitest deploy/systemd and scripts pass incl. new mode_portal cases and flag-set equality — 7d824e9
- [x] 5.2 Image build and image-smoke print the new portal PASS lines and ALL PASSED — 7d824e9
- [x] 5.3 install-ops.test.sh ALL PASSED; shellcheck exits 0 — 7d824e9
- [x] 5.4 Deliberate breaks (secrets.env in mode_portal, portal-migrations not traced) go red and are restored; meta-check recorded — 7d824e9
- [x] 5.5 validate-rule-files PASS; profile and env agree on 3103; AGENTS.md no longer says the portal imports no src/core — 7d824e9
- [x] 5.6 Follow-ups filed with ≥ 5 Trigger lines; F-01 items closed — 7d824e9
- [x] 5.7 Seam sweep done; findings listed in handoff §3 — 7d824e9
- [x] 5.8 Scope: diff lists only planned files — 7d824e9
- [x] 5.9 Local gate green including e2e (baseline + delta) — 7d824e9

#### Manual

- [x] 5.10 [reviewer] (CI at ship) image log has the seen portal, smtp-server and ALL PASSED lines plus the three new portal regex lines — CI ci-local@7209939
- [x] 5.11 [reviewer] (CI at ship) gate log has format and audit steps and Test Files passed with none failed; ops-check log ALL PASSED — CI ci-local@7209939
- [x] 5.12 [human] Confirm deviations: separate portal.db (not 0009), PORTAL_LOGIN_EMAIL (not MAIL_TO), full proxy lookup, portal.db not backed up, global throttle, throttled/not-configured states visible without login — decyzja właściciela 2026-11-13: wszystkie odstępstwa zaakceptowane (osobne portal.db bez kopii, PORTAL_LOGIN_EMAIL, pełny lookup w proxy, globalny limit, stany widoczne bez logowania)
- [x] 5.13 [human] Server: portal.env created, deploy/ reinstalled, § 16 Caddy/UFW/enable steps — zrobione 2026-11-14: portal.env (root 600), deploy/ zreinstalowane, strona Caddy dodana (wariant A § 16), portal włączony
- [x] 5.14 [human] Live proof: link mail arrives, link logs in once, reuse refused, logout works, journal has no token — zrobione 2026-11-14: mail z linkiem doszedł, link zalogował raz, ponowne użycie odrzucone, „Wyloguj” działa; dziennik `login_link result=sent`, `login_confirm result=ok|invalid`, bez tokenu i linku
- [ ] 5.15 [human] Refresh test-stack.md § E2E via /10x-e2e-setup and add a portal-boundary risk via /10x-test-plan --refresh — 2026-11-18: odłożone do odświeżenia po S-09 (koniec M-2)

### Phase 6: Login-flow E2E — portal boundary specs

#### Automated

- [x] 6.1 portal-boundary spec passes alone, then the full suite passes (e2e baseline + delta) — 0a755fc
- [x] 6.2 Deliberate breaks (reuse, allowlisted deep path, raw next) each turn only their own test red and are restored — 0a755fc
- [x] 6.3 Ports 3102 and 3103 free after the suite — 0a755fc
- [x] 6.4 Local gate green including e2e — 0a755fc

#### Manual

- [x] 6.5 [reviewer] Role-based locators, state waits, no fixed sleeps; no test-only product path — impl-review 2026-11-13

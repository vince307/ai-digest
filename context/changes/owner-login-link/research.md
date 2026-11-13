---
date: 2026-11-13T13:46:43+0100
researcher: Claude (autonomous run 2026-11-13-obsfix-s01, research step)
git_commit: b853c5dd2bb773ccc2e9b45ad65bcddec5c3bced
branch: feat/owner-login-link
repository: ai-digest
topic: "S-01 owner-login-link: migration ownership and rollback, portal DB and secrets, Next 16 auth mechanism, route gate, standalone tracing, tests and E2E, smoke"
tags: [research, portal, auth, sqlite, migrations, nextjs-proxy, standalone, playwright, smtp, deploy]
status: complete
last_updated: 2026-11-13
last_updated_by: Claude (autonomous run 2026-11-13-obsfix-s01)
---

# Research: S-01 `owner-login-link`

**Date**: 2026-11-13T13:46:43+0100
**Researcher**: Claude (autonomous run, research step; main agent only, plus one throw-away build spike in the scratchpad)
**Git Commit**: `b853c5d` (branch head; `main` at `bd96735`)
**Branch**: `feat/owner-login-link`
**Repository**: ai-digest

## Research Question

From `change.md` (claim table, Production risks 1–6, DESIGN-GAPs 1–6, follow-ups) and the step prompt, settle with a
recommendation each:
(a) who runs the auth schema migration and when, so a rollback to the previous image `bd96735` keeps the engine
working; (b) how the portal container gets its database and only the secrets it needs; (c) the auth mechanism in
Next 16 (token, hashing, expiry, single use, cookie flags, CSRF, throttling, no enumeration, open redirect, logout);
(d) how every route checks the session first, with `/api/health` open on loopback; (e) standalone tracing of
`better-sqlite3` and the `.sql` files into the portal image; (f) the test approach (smtp-server, temporary DBs,
E2E link capture, auth `setup` project/storageState); (g) smoke changes once `/` is the login screen. Plus the
design binding and a coarse phase shape for `/10x-plan`.

## Summary

| | Recommendation |
|---|---|
| (a) | **Do not bump the engine DB.** Keep auth state in a **separate SQLite file** owned by the portal (`<root>/data/portal/portal.db`) with its **own migration track** (`src/core/db/portal-migrations/0001_*.sql`) applied by the portal through the same `migrate`/`openDatabase` code. The engine DB stays at `user_version` 8, so the `bd96735` engine (whose `migrate` throws on a higher version) and the `bd96735` portal (which opens no DB) are unaffected by a rollback. This replaces change.md's "migration 0009" expectation (decision R1). |
| (b) | Portal container gets **one bind mount of a portal-only state dir** (`$APP_DIR/portal-state` → `/srv/ai-digest/data/portal`, created by the root wrapper with owner 1000, mode 0700, symlink refused), **not** the engine root; and **its own env file** `$APP_DIR/portal.env` (`root:root` 600, maintainer-created) with the five SMTP transport vars plus two new ones (`PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`). Never `secrets.env` (no `CLAUDE_CODE_OAUTH_TOKEN`, `YOUTUBE_API_KEY`). Code: `mode_portal`, `scripts/image-smoke.sh`, wrapper tests; maintainer: create `portal.env`, reinstall `deploy/` (runbook § 16). |
| (c) | Request form has **no address field** (one button → mail to `PORTAL_LOGIN_EMAIL`; nothing to enumerate). 32-byte random token in the link, **SHA-256 hash stored**, TTL 15 min, **atomic single-use** `UPDATE … WHERE used_at IS NULL AND expires_at > now`; the GET landing **does not consume** (mail scanners prefetch links) — it shows a confirm button that POSTs. Session = 32-byte random token in an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie, `Secure` + `__Host-` prefix when `PORTAL_PUBLIC_URL` is https, hash stored with absolute expiry (30 days), logout = POST deleting the row and the cookie. Link base URL only from `PORTAL_PUBLIC_URL`. Global link-request throttle in the DB (e.g. 3 per 15 min, 10 per 24 h). Server Actions for the POSTs (built-in Origin/Host CSRF check). Return path `next` accepted only as a local path. Token/link never logged. |
| (d) | **`src/proxy.ts`** (Next 16; `middleware` is deprecated) is the gate: Node runtime, **full DB-backed session lookup** (proven possible in the spike), matcher excluding `_next/static`, `_next/image` and public assets; allowlist `/login*` and `/api/health`; no session → pages redirect to `/login?next=…`, `/api/*` → 401. Plus a DAL `requireSession()` inside every Server Action and route handler (Next docs: proxy is not the only line of defence). |
| (e) | Proven on a built standalone tree: `better-sqlite3` (in Next's default `serverExternalPackages`) is traced with its native prebuild; the `.sql` files need `outputFileTracingIncludes`; **`src/core/db/open.ts` breaks the Next build as written** (`new URL("./migrations/", import.meta.url)` → "Module not found") and its `readdirSync` traces the whole repo (including `data/`) unless the paths are rewritten (`join(dirname(fileURLToPath(import.meta.url)), "migrations")`) and marked `/*turbopackIgnore: true*/`. `Dockerfile` stage `portal-build` must copy `src/core`. A route that reads the DB must be dynamic (`await connection()`), or `next build` executes it and writes the repo's `data/`. |
| (f) | Vitest: store + token logic on temporary DB files; mail through the in-process `smtp-server` (pattern `src/core/run-send.test.ts` `fakeServer`); proof tests that the engine DB is untouched and a `bd96735`-style `migrate` still accepts it. E2E: a second `webServer` entry runs a **test-only SMTP sink** (`smtp-server`, dev dep) on `E2E_PORT+1` writing messages to a temp mailbox dir; the portal `webServer` gets SMTP vars pointing at it, `AI_DIGEST_ROOT` = a temp dir, `NODE_TLS_REJECT_UNAUTHORIZED=0` (E2E env only); a `setup` project logs in through the sink and saves `playwright/.auth/owner.json` (already gitignored); the seed spec moves under storageState. No sink or bypass exists in product code. |
| (g) | `scripts/portal-local.sh smoke` and `scripts/image-smoke.sh`: `GET /` must answer a redirect to `/login` (not followed), `GET /login` must render the login heading (`>Wróć do czytelni<`) and its CSS asset; image smoke additionally mounts a temp state dir and sends a bogus session cookie so the proxy opens the DB in the linux image (proves the native binding). F-01 follow-up #7 is fixed in the same edit of `portal-local.sh`. |

Proposed phases (detail in § Phase shape): P1 tdd portal auth store (no UI) · P2 tdd login-link mail and config (no UI) ·
P3 impl gate, routes and login UI (**routes + rendered UI**) · P4 e2e login flow (**browser**) · P5 impl image and
server wiring + runbook (no UI; image smoke).

## Detailed Findings

### (a) Migration ownership and rollback

Observed:
- `src/core/db/open.ts` `migrate`: reads `*.sql` from the migrations dir, requires names `NNNN_*.sql` numbered
  without gaps, then `if (current > files.length) throw new Error("database version … is newer than the code …")`.
  So any image whose code ships N migration files refuses a DB at `user_version` > N. `bd96735` ships 8
  (`src/core/db/migrations/0001_items.sql` … `0008_source_health.sql`).
- `openDatabase(path)` sets WAL, `busy_timeout = 5000`, `foreign_keys = ON` and always runs `migrate`; it takes no
  migrations-dir argument today (`migrate` and `migrationCount` do).
- The `bd96735` portal opens no database (`deploy/systemd/ai-digest-run.sh` `mode_portal` comment "it never touches
  the database"; `src/app/` imports nothing from `src/core`).
- Spike (scratchpad copy, standalone build, temp `AI_DIGEST_ROOT`): a portal route calling `openDatabase` on
  `<root>/data/ai-digest.db` **migrated the engine DB to 8** at the first request — i.e. if the portal opened the
  engine DB, a 0009 there would land seconds after the deploy restart, and a `scripts/prod-deploy.sh rollback` to
  `bd96735` would make every engine step exit 2 (change.md Production risks 2 confirmed).
- PRD `prd-v2.md` § Constraints › Kompatybilność danych: "nie psują działającego silnika ani starszej wersji przy
  wycofaniu wdrożenia". `bd96735` cannot be made tolerant retroactively.

Options weighed:
1. Engine DB 0009, portal migrates on start → rollback breaks the engine at once. **Rejected** (violates PRD).
2. Engine DB 0009, only the engine migrates (portal refuses a lower version) → rollback breaks the engine after the
   next timer run; the portal is unusable until then. **Rejected** (same violation, delayed).
3. Change `migrate` to tolerate higher versions → helps only images built after this change, not `bd96735`.
   Not sufficient for S-01; worth a policy later (follow-up).
4. **Separate DB file for portal auth with its own migration track — recommended.** Auth rows (link tokens, sessions,
   request throttle) are disposable (change.md decision 4) and never joined with engine tables. The engine DB keeps
   `user_version` 8; `bd96735` engine and portal never open `portal.db`; a re-deploy after a rollback re-uses
   `portal.db` as is. Same code path (`openDatabase(path, migrationsDir)`, same pragmas — AGENTS.md "Database access"),
   access only through a new `src/core/db/` store, migrations `src/core/db/portal-migrations/0001_<name>.sql`
   (profile § 4 naming and one-transaction-per-file still hold per track). The portal applies its own track on first
   open; the engine never opens `portal.db`.

Consequences for the plan:
- `openDatabase` gains an optional `migrationsDir` argument (engine callers unchanged).
- `run-backup.ts` copies only `data/ai-digest.db` (`runBackup`, `dbPath = join(root, "data", "ai-digest.db")`), so
  `portal.db` is not backed up — acceptable: losing it only forces a new login (state in the runbook).
- `SQLITE_BUSY` between portal and engine cannot occur on this file (the engine never opens it); within the portal
  process WAL + `busy_timeout` 5000 apply; a busy/locked error still maps to a visible "try again" state, never a 500.
- Proof tests: (1) opening `portal.db` leaves an engine DB file in the same root byte-unchanged and at
  `user_version` 8; (2) the engine's `migrate` with the 8-file dir still accepts the engine DB after a portal session
  (simulated rollback); (3) portal track applies from empty and is idempotent.
- Follow-up (Trigger: S-02, the first portal read of the engine DB): the portal must open `ai-digest.db` without
  migrating (read-only, like `src/core/db/backup.ts` `snapshotDatabase`), and the first slice that adds an engine
  migration after the portal is live needs a version-tolerance policy (option 3).

### (b) Portal container: database and secrets

Observed:
- `PORTAL_FLAGS` (`deploy/systemd/ai-digest-run.sh`): `--read-only`, tmpfs `/tmp` and `/app/portal/.next/cache`,
  caps dropped, 512 MB, no volume, no `--env-file`. `scripts/image-smoke.sh` `portal_flags` must equal it (comment in
  both; a test compares them). `mode_portal` adds `-p 127.0.0.1:3100:3000`, the health command and `server.js`.
- Engine steps (`step`) mount `$APP_DIR/root:/srv/ai-digest` and add `--env-file $APP_DIR/secrets.env` only for
  steps that need it; `secrets.env` holds `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN` and the six mail variables
  (`deploy/README.md` § 7).
- Image: `USER node` (uid 1000), `AI_DIGEST_ROOT=/srv/ai-digest`, `/srv/ai-digest` owned by node (`Dockerfile`
  stage `runtime`). `install-ops.sh` never creates `root/` or `secrets.env` (header comment).
- `src/core/mail/smtp.ts` `readMailConfig` requires all six names including `MAIL_TO` (the digest recipient, one
  address); `redactor` masks host, user, pass, from, to.

Recommendation:
- **State dir, not the engine root.** Mount `$APP_DIR/portal-state:/srv/ai-digest/data/portal` (rw). The wrapper (root)
  creates it before `docker run` with `install -d -o 1000 -g 1000 -m 0700`, refusing a symlink — it lives under the
  root-owned `$APP_DIR`, not inside the uid-1000 `root/` tree (the wrapper already treats uid-1000 content as
  untrusted, see `publish_backup`). The portal never sees `ai-digest.db`, `sources.yaml` or digests in S-01. The code
  path is `<AI_DIGEST_ROOT>/data/portal/portal.db`, which locally falls under the gitignored `data/`.
  Whether S-02 later mounts `root/data` read-only is S-02's decision (follow-up).
- **Own env file.** `$APP_DIR/portal.env` (`root:root` 600, created by the maintainer like `secrets.env`):
  `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`.
  Code: split the transport part out of `readMailConfig` (five names, same validation, same redactor) and add a
  portal reader for the two new names (`PORTAL_LOGIN_EMAIL` one address, same rule as `MAIL_TO`;
  `PORTAL_PUBLIC_URL` an absolute `https://` URL, `http://127.0.0.1…` accepted for local/E2E). Not `MAIL_TO`
  (FR-013; change.md decision 6).
- Wrapper: `mode_portal` adds `--env-file "$APP_DIR/portal.env"` and the mount; a missing `portal.env` → `die`
  (exit 3, like `need_secrets`), fail-closed. Since the portal unit is not enabled, this changes nothing live.
- The portal must still **start and render `/login` with no env and no mount** (image smoke runs it so): config is read
  lazily on the request-link POST; a missing config is a visible neutral error state, not a crash.
- Code changes: `mode_portal`, `scripts/image-smoke.sh` (mount + no env), wrapper Vitest (`deploy/systemd/*.test.ts`),
  `install-ops.test.sh` if it asserts the mode. **Maintainer steps** (runbook § 16, `[human]`): create `portal.env`,
  reinstall `deploy/` (§ 15), then the existing § 16 Caddy/UFW/enable steps; first live login proof.

### (c) Auth mechanism

Sources: PRD FR-001, FR-013, Access Control Changes, § Wymagania jakościowe na granicy portalu; Next docs
`02-guides/authentication.md` (database sessions, cookie flags `httpOnly`/`secure`/`sameSite: 'lax'`, DAL),
`02-guides/data-security.md` § Allowed origins (Server Actions compare `Origin` with `Host`/`X-Forwarded-Host`, POST
only), `03-api-reference/05-config/01-next-config-js/serverActions.md` (behind a reverse proxy no `allowedOrigins`
entry is needed when the proxy forwards the public host; a request with no `Origin` is allowed with a warning);
`deploy/caddy/sites/ai-digest-portal.caddy` (`reverse_proxy 127.0.0.1:3100`, `Referrer-Policy no-referrer`, HSTS).

Recommended design (the plan fixes exact numbers):
- **Request link**: `/login` shows one button (DESIGN-GAP 1); a Server Action checks the global throttle in
  `portal.db`, issues a token, mails `PORTAL_PUBLIC_URL + "/login/verify?token=…"` to `PORTAL_LOGIN_EMAIL`, and always
  answers the same "link sent if allowed" state (DESIGN-GAP 2). No address input → no enumeration; FR-013 holds.
- **Token**: 32 random bytes (`crypto.randomBytes`), base64url in the link; store `sha256(token)` only (high entropy
  makes a slow hash unnecessary; lookup by hash is constant-work); `expires_at` = now + 15 min; `used_at` null.
  Issuing a new token may invalidate older unused ones (one live link at a time).
- **Consume**: GET `/login/verify` renders a confirm control (no state change — link scanners such as Safe Links
  issue GETs); the POST Server Action does one statement `UPDATE … SET used_at = now WHERE token_hash = ? AND
  used_at IS NULL AND expires_at > now` and succeeds only on `changes === 1` (atomic single use across requests).
  Expired, used and unknown share one generic message (DESIGN-GAP 3). Guessing: 256-bit space, nothing learned from
  responses; failed consumes are counted in the DB for a log line (count only), no lockout (a lockout would let
  anyone lock the owner out).
- **Session**: 32 random bytes in cookie `__Host-ai_digest_session` (`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`,
  no `Domain`) when `PORTAL_PUBLIC_URL` is https; plain name without `Secure` for `http://127.0.0.1` (E2E/local).
  Server stores `sha256(token)`, `created_at`, `expires_at` (absolute, ~30 days); cookie `Max-Age` matches.
  `Lax`, not `Strict`: the owner arrives from a mail client (cross-site top-level GET), where `Strict` drops the
  cookie and shows the login screen to a logged-in owner.
- **Logout**: a POST Server Action deletes the session row and the cookie (DESIGN-GAP 6 for the control).
- **Throttle** (PRD "mail-bombing", change.md risk 3): a `login_requests` log in `portal.db`; refuse beyond
  N per 15 min and M per 24 h, global (one owner; per-IP would trust `X-Forwarded-For`) → throttled state (DESIGN-GAP 4).
- **Return path**: `next` accepted only if it starts with `/`, not `//` or `/\`, and parses to the same origin;
  otherwise `/` (kit: "restore only a validated local return path").
- **CSRF**: all state changes are Server Actions (POST + Origin/Host check). Caddy's `reverse_proxy` forwards the
  original `Host` (and `X-Forwarded-Host`), so no `allowedOrigins` entry is needed — to verify in the live `[human]`
  login row; if it fails, `allowedOrigins` gets the public host from config, never hard-coded in the repo.
- **Secrets in logs** (test-plan risk #7): the token, the link and the session token are never printed; mail errors
  go through `redactor`; `notify-failure` reads the portal journal, so a test asserts no token in captured output.

### (d) Gate for every route

Observed: Next 16.4.6 docs `03-file-conventions/proxy.md`: "The `middleware` file convention is deprecated and has
been renamed to `proxy`"; Proxy "defaults to using the Node.js runtime"; without a matcher it runs on every request
incl. `_next/static` and `public/`; Server Functions are POSTs to their page route, so a matcher that excludes a path
also skips its actions — "Always verify authentication … inside each Server Function". `02-guides/authentication.md`
§ Optimistic checks with Proxy recommends only cookie reads there for performance, and notes that for static routes
"Use Proxy to protect static routes". `next.config.ts` has `cacheComponents: true`: static shells are prerendered,
so a page-level DAL check alone would not protect a static shell; `02-guides/authentication-with-cache-components.md`
puts session reads behind `<Suspense>`.

Spike: `src/proxy.ts` importing a `src/core` module that calls `openDatabase` built and ran under the standalone
server; the proxy returned both DBs' `user_version` (better-sqlite3 works in the Node-runtime proxy).

Recommendation: `src/proxy.ts` is the single gate and does the **full lookup** (hash cookie → `sessions` row,
not expired) — a local SQLite read is sub-millisecond, unlike the network DB the docs assume; this also covers RSC,
prefetch and static-shell requests. Matcher excludes `_next/static`, `_next/image`, `icon.svg`, `reading-desk-mark.svg`
and font files; inside, allowlist `/login`, `/login/verify` (and their action POSTs) and `/api/health`. No session:
navigations → `307 /login?next=<path>`; `/api/*` → 401. A `requireSession()` DAL in `src/core` (or a server-only
module in `src/app`) is called again inside every Server Action and route handler that is not part of login.
`/api/health` stays open and unchanged; Caddy already 404s it publicly. Logged-in user hitting `/login` → redirect `/`.

### (e) Standalone tracing into the portal image (spike evidence)

Spike: `git archive HEAD` + an APFS clone of `node_modules` in the scratchpad; added a portal-migrations dir, a probe
module, a route handler and `src/proxy.ts`; `next build`; ran `.next/standalone/server.js` on 3100 with a temp
`AI_DIGEST_ROOT`; killed it (port free). Findings:
1. `src/core/db/open.ts` `defaultMigrationsDir = fileURLToPath(new URL("./migrations/", import.meta.url))` →
   Turbopack build error "Module not found: Can't resolve './migrations/'". Rewritten as
   `join(dirname(fileURLToPath(import.meta.url)), "migrations")` it builds, and at runtime `import.meta.url` resolves
   to `.next/standalone/src/core/db/…` (the traced path), so the default dir works in the portal too.
2. `readdirSync(migrationsDir)` → warning "Dynamic filesystem access causes tracing of the whole project"; the
   standalone tree then contained the whole repo **including `data/`** (50 MB). With `/*turbopackIgnore: true*/` on
   the `readdirSync`/`readFileSync` arguments the warning is gone and the tree is `node_modules`, `package.json`,
   `server.js`, `src` (44 MB).
3. `outputFileTracingIncludes: { "/*": ["src/core/db/migrations/*.sql", "src/core/db/portal-migrations/*.sql"] }`
   copies both tracks into `.next/standalone/src/core/db/`.
4. `better-sqlite3` (listed in `node_modules/next/dist/lib/server-external-packages.jsonc`) is traced to
   `.next/standalone/node_modules/.pnpm/better-sqlite3@13.0.3/…/prebuilds/darwin-arm64.node` — only the build host's
   prebuild; in the image the `portal-build` stage (linux/amd64) produces the linux one. Not proven in the image yet →
   P5 image smoke must exercise a DB open.
5. A route handler `GET` with no request data was prerendered (`○ /api/probe`) and **executed during `next build`**,
   creating `data/ai-digest.db` and `data/portal.db` in the build's working copy. In the real repo that would write
   the maintainer's `data/`. Every DB-touching handler/page must be dynamic (`await connection()`, `cookies()`), and
   the portal store should refuse to open during the build phase (`process.env.NEXT_PHASE === "phase-production-build"`).
6. `Dockerfile` stage `portal-build` copies only `src/app`, `public`, `tsconfig.json`, `next.config.ts`; it must also
   copy `src/core` (and any `src/components`, `src/lib`). The engine's own `runtime` copy of `src/core` is separate.

### (f) Test approach

- Unit/integration (Vitest, profile § 4: temporary files, never `data/`): store functions on a temp `portal.db`
  (issue/consume/expire/reuse/throttle/session lifetime, `changes === 1` race via two consumes), migration track
  proofs from (a), config readers (names only in problems), the login-mail compose (Polish, no token in any log),
  request-link operation against the in-process `smtp-server` (pattern `src/core/run-send.test.ts` `fakeServer`,
  `createTransport(c, { tls: { rejectUnauthorized: false } })`), wrapper `mode_portal` dry-run args
  (`AI_DIGEST_RUN_DRY_RUN=1`, existing pattern), `PORTAL_FLAGS` = `portal_flags` test unchanged.
- E2E (`playwright.config.ts`; `test-stack.md` § E2E is owned by `/10x-e2e-setup` — the plan records the change,
  the skill section is refreshed by that skill or noted as stale):
  - `webServer` becomes an array (the contract allows a mock-server entry): (1) a test-only sink script under
    `tests/e2e/support/` using `smtp-server` (dev dep, not in the image) on `E2E_PORT+1` (3103), STARTTLS with its
    built-in cert, AUTH accepted, each message written to a mailbox dir in a temp folder; `port:` readiness;
    (2) the portal entry gains `env`: `AI_DIGEST_ROOT` (fresh temp dir per config load, deterministic name), SMTP vars
    → the sink, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL=http://127.0.0.1:<E2E_PORT>`,
    `NODE_TLS_REJECT_UNAUTHORIZED=0` (E2E only; standard Node env, no product switch).
    `scripts/portal-local.sh serve` passes the environment through (it `exec`s `node server.js`).
  - `setup` project: request a link through the UI, read the newest mail from the mailbox dir, open the link,
    confirm, save `playwright/.auth/owner.json` (already in `.gitignore`); `chromium` project depends on it with
    `storageState`. The seed spec (`portal-shell-renders`) then runs authenticated; a separate unauthenticated
    project/spec covers: any path → login screen; link login works; reused link refused; logout returns to login.
  - Throttle and `reuseExistingServer` outside CI: state persists in a reused server's temp root; specs must not
    depend on a fresh throttle window (or the plan sets generous limits through env in E2E only).
  - Risk ids: `test-plan.md` has no portal risk; specs cite the PRD line "Bez zalogowania portal nie ujawnia żadnej
    treści…" (carried from change.md).

### (g) Smoke after `/` becomes the login screen

- `scripts/portal-local.sh` `smoke`: `curl -fsS "$base/"` without `-L` would return the empty body of a 307 and
  fail `>AI Digest<`. Change: assert `GET /` is 307 with `Location` starting `/login`; `GET /login` is 200 and
  contains `>Wróć do czytelni<` (matching the rendered node, contract rule); the CSS asset is taken from the login page.
  F-01 follow-up #7 (stale server reuse) is fixed in the same edit; `scripts/portal-local.test.ts` changes with it.
- `scripts/image-smoke.sh` portal client (Node `fetch`, follows redirects by default): use `redirect: "manual"` for
  `/` → 307, then `/login` → heading; mount a temp state dir (owner 1000) and request `/` with a bogus
  `ai_digest_session` cookie → still 307 (the proxy opened `portal.db` in the linux image: native binding + traced
  migrations proven). `portal_flags` stays equal to `PORTAL_FLAGS`; the mount and env sit outside the shared array.

### Design binding

- Bound views: `designs/docs/SCREENS.md` § Login `/login`; `LoginSketch` in
  `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx`: `form mx-auto max-w-sm border-y py-8`,
  `ReadingDeskMark`, `h3 font-display text-h2` „Wróć do czytelni”, `p text-small text-text-muted`
  „AI Digest · dostęp prywatny”, `Button type=submit className="mt-4 w-full"`, error `p role=alert` +
  `aria-describedby`. Password field and „Zaloguj” are replaced (PRD wins on behaviour, change.md decision 3).
- Shared components: `src/components/` does not exist; `designs/src/components/ui/button.tsx` needs
  `class-variance-authority`, `radix-ui` (`Slot`), `cn` (`clsx` + `tailwind-merge`); the kit pins `^0.7.1`, `^1.4.0`,
  `^2.1.1`, `^3.0.0` (`designs/package.json`). `pnpm-workspace.yaml` has only `allowBuilds` (no
  `minimumReleaseAge` today); `scripts/audit-prod.sh` gates them in CI.
- DESIGN-GAPs 1–6 from change.md stand; research adds one sub-gap to gap 3: the confirm control on the link landing
  page (needed because GET must not consume). Gap 4 also covers "login not configured" and "database busy, try again".

## Code References

- `src/core/db/open.ts` `migrate`, `openDatabase`, `defaultMigrationsDir` — version check, pragmas, the build-breaking URL
- `src/core/run-backup.ts` `runBackup` — backs up only `data/ai-digest.db`
- `src/core/paths.ts` `resolveRoot` — `AI_DIGEST_ROOT` rules
- `src/core/mail/smtp.ts` `readMailConfig`, `createTransport`, `redactor` — six-variable reader, transport, masking
- `src/core/run-send.test.ts` `fakeServer` — in-process `smtp-server` pattern
- `deploy/systemd/ai-digest-run.sh` `PORTAL_FLAGS`, `mode_portal`, `HARDEN`, `step`, `need_secrets`, `publish_backup`
- `scripts/image-smoke.sh` `portal_flags` and the portal client block; `scripts/portal-local.sh` `prepare`, smoke block
- `Dockerfile` stages `deps`, `portal-build`, `runtime`
- `next.config.ts` (`output: "standalone"`, `cacheComponents`, `partialPrefetching`); `playwright.config.ts` `webServer`, `projects`
- `src/app/page.tsx` `Home`, `src/app/layout.tsx` `RootLayout`, `src/app/api/health/route.ts` `GET`; `tests/e2e/seed.spec.ts`
- `deploy/caddy/sites/ai-digest-portal.caddy` — health 404, headers, `reverse_proxy`
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`, `02-guides/authentication.md`,
  `02-guides/authentication-with-cache-components.md`, `02-guides/data-security.md`,
  `03-api-reference/05-config/01-next-config-js/{serverActions,serverExternalPackages,output}.md`

## Architecture Insights

- One schema track per database file keeps "forward-only, previous image tolerates" true without changing
  `bd96735`; the engine DB version moves only when an engine slice needs it.
- The portal is a second, internet-facing process: least privilege means its own state dir and env file, not the
  engine's root and `secrets.env`.
- Next 16 bundling interacts with engine code: `import.meta.url` directory URLs and unscoped `fs` calls must be
  written for Turbopack; DB-touching routes must be dynamic so `next build` never executes them.

## Historical Context (from prior changes)

- `context/archive/2026-11-12-source-health-and-blog-fixes/research.md` — rollback after 0006–0008 makes DB steps exit
  2 (supported by `migrate` today).
- `context/archive/2026-11-12-portal-walking-skeleton/follow-ups/review-fixes.md` — #1 (login E2E), #2 (format scope),
  #5 (kit vs PRD, resolved in change.md), #7 (smoke reuse), #8 (`images.unoptimized`) all triggered by S-01.

## Related Research

- `context/archive/2026-11-12-portal-walking-skeleton/research.md` (ingress, run model, smoke).

## Phase shape (proposal for `/10x-plan`)

| # | Phase | Driver | Touches routes / rendered UI | Full e2e in gate |
|---|---|---|---|---|
| P1 | Portal auth store: `open.ts` (optional `migrationsDir`, Turbopack-safe paths), `portal-migrations/0001`, `src/core/db/` store (tokens, sessions, request log), engine-DB-untouched and rollback proofs | tdd | no | no |
| P2 | Login-link mail and config: transport/recipient split of `readMailConfig`, `PORTAL_*` reader, login mail compose (DESIGN-GAP 5), request-link and consume operations with throttle, smtp-server tests, no-secret-in-output tests | tdd | no | no |
| P3 | Gate, routes and login UI: `src/proxy.ts`, `/login`, `/login/verify`, logout, Server Actions, `requireSession`, kit `Button` into `src/components/ui` (+ deps, `components.json`), `next.config.ts` (tracing includes, `images.unoptimized`), `format:check` widened, `portal-local.sh` smoke (+ follow-up #7), seed adjusted | impl | **yes** | yes |
| P4 | Login-flow E2E: SMTP sink `webServer`, `setup` project + storageState, specs (redirect, link login, reuse refused, logout) | e2e | **yes** (browser) | yes |
| P5 | Image and server wiring: `Dockerfile` `portal-build` copies `src/core`; `mode_portal` mount + `portal.env` + dir creation; `image-smoke.sh` DB-open proof; wrapper tests; runbook § 16 (portal.env, state dir, rollback note, `[human]` rows); AGENTS.md | impl | no | no (image smoke + ops checks via `ci-local`) |

## Open Questions

- Exact throttle numbers, token TTL and session lifetime (recommended 3/15 min, 10/24 h, 15 min, 30 days) — plan decision.
- Whether Caddy's forwarded host satisfies the Server Actions Origin check live — `[human]` login row; fallback
  `serverActions.allowedOrigins` from config.
- Chromium accepting a non-`Secure` cookie on `http://127.0.0.1` is standard; a `Secure` one there is not relied on
  (cookie flags derive from `PORTAL_PUBLIC_URL`).
- `test-stack.md` § E2E becomes stale (auth setup project, storageState) — refreshed by `/10x-e2e-setup` or noted.
- `test-plan.md` lacks a portal-boundary risk — `/10x-test-plan --refresh` is the maintainer's.

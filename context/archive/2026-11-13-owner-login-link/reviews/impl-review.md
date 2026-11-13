<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Owner login link (M-2 S-01)

- **Plan**: context/changes/owner-login-link/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-13
- **Verdict**: REJECTED at review time (F1, an open redirect after login); after the fixes in `f7b2acd`: NEEDS ATTENTION (warnings only)
- **Findings**: 1 critical (fixed), 2 warnings (1 fixed, 1 follow-up), 6 observations

Reviewed as a security reviewer as well as against the plan: the slice is the first to write to a production database from an internet-facing container and to send mail.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (F3, F8: per-request DB open, prune in its own transaction) |
| Scope Discipline | PASS |
| Safety & Quality | FAIL at review time (F1) → PASS after `f7b2acd` |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS (every suite re-run; see Evidence) |

## Evidence (observed by the reviewer, baseline main `bd96735`: 58 files / 1364 tests, e2e 1)

| Check | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (before and after the fixes) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | branch head before fixes 62 files / 1435 tests (+4 / +71); after `f7b2acd` 62 / 1442 (+4 / +78: +6 `safeNextPath` cases, +1 `portal-local.sh serve` case) |
| `pnpm build` | exit 0, no whole-project tracing warning; standalone carries `0008_source_health.sql` and `portal-migrations/0001_portal_auth.sql`; no `data/portal` in the repo after the build |
| `scripts/portal-local.sh smoke 3100` | 4 PASS lines, `portal-local: ok`; port free after |
| `pnpm exec playwright test` (cold, 3102/3103 free first) | 5 passed (baseline 1, +4: setup + 3 portal-boundary), before and after the fixes; ports free after |
| amd64 image `ad-ir-s01:local` + `scripts/image-smoke.sh` | ALL PASSED incl. `PASS: portal / redirects to /login`, `PASS: portal /login renders the login screen`, `PASS: portal opens portal.db in the image (user_version 1)`, `PASS: smtp-server not in the image`, `PASS: no .env*/data/context/.git under /app, uid 1000` |
| image: `find / -xdev -name '.env*'` | nothing; container env names only `AI_DIGEST_ROOT DISABLE_UPDATES HOME HOSTNAME NODE_ENV NODE_VERSION PATH PWD YARN_VERSION` |
| `install-ops.test.sh` (ubuntu:24.04) | ALL PASSED, `PASS: systemd units installed and verified` |
| shellcheck (AGENTS.md command) | exit 0 (re-run after the `portal-local.sh` fix) |
| actionlint 1.7.7 | exit 0 |
| Migration, temp root | portal track: empty → `user_version` 1, re-open idempotent (still 1, WAL, three tables); engine `ai-digest.db` sha256 identical before/after both portal opens, `user_version` 8, no portal table in it, no `-wal`/`-shm` created by the portal opens |
| Previous engine on the same root | `bd96735` sources (`git archive`) ran `check-sent` (exit 1 `not built`, expected) and `build-digest` (exit 0, wrote `digest/2026-W46.md`) with `data/portal/portal.db` present; afterwards engine v8, portal v1 |
| Deliberate breaks re-executed | (1) consume `UPDATE` without `used_at IS NULL`: 5 Vitest cases red (`consumes once, then refuses`, …); E2E: `a link logs in once …` red at `getByRole('alert').filter({ hasText: 'nieważny' })`, the serial sibling did not run; restored, `git diff` empty. (2) `/` in `OPEN_PATHS`: smoke `FAIL: GET / is not a 307 to /login: 200`. (3) `outputFileTracingIncludes` removed: the fresh build still traces both migration dirs (`middleware.js.nft.json` lists them) — the include is not load-bearing, as P3/P5 found. All restored; final `pnpm build` from the restored tree |
| RED evidence of the tdd phases | P1 `expected 8 to be 1` (`openDatabase with a directory applies that track`); P2 `expected '' to be 'AI Digest — link logowania'`: real assertions, and break (1) shows the tests fail without the production rule |
| Live probes (`portal-local.sh serve 3100`, scratch root, SMTP pointed at a closed loopback port) | matcher bypass attempts (`/fonts/..%2f`, `/iconXsvg`, `/_next/static/..%2f..%2f`) answer 404 with no content; `/fonts/../`, `/%2e/`, `/login/verify/../../` → 307 `/login`; `/api` and `/api/anything` → 401; foreign `Origin` on the confirm action → 500 `Invalid Server Actions request`, no cookie, token kept; server log carries `login_confirm result=…` lines only, no token |
| Hook bypass | none: `.claude/` not in the diff; no hook muted |
| Protected paths / hosts | `.claude/`, `.env`, `data/`, `designs/`, `playwright/.auth/` not in the diff; added lines carry only `127.0.0.1`, `example.com` (test placeholder) and the shadcn schema URL |

## Findings

### F1 — Open redirect after login through dot segments in `next`

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/login.ts `safeNextPath`
- **Detail**: `safeNextPath` checked the raw string only (`/` first, not `//`, no backslash). `/.//example.com` passed, and after „Zaloguj” the browser landed on `http://example.com/` (observed in Chromium against the built portal: the router normalises the dot segment into the protocol-relative `//example.com`). `/..//x`, `/a/..//x`, `/%2e//x` behave the same. A crafted login link (`/login/verify?token=…&next=/.//evil`) or a crafted `/login?next=` (carried into the mailed link) sends the owner off-site right after a real login — a phishing lever. The P6 spec and the P2 tests covered only the literal `//`.
- **Fix**: judge and return the normalised path: `new URL(raw, "http://portal.invalid")`, require the same origin and a pathname not starting with `//`, return `pathname + search + hash`. Six new table cases (red first: 6 failed with `expected '/.//evil.test' to be '/'`), live re-probe lands on the portal origin for all four variants.
- **Decision**: FIXED in `f7b2acd`

### F2 — A local portal loaded the repo `.env` (engine secrets) from the standalone tree

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/portal-local.sh `prepare`
- **Detail**: `pnpm build` copies the repo `.env` to `.next/standalone/.env` (it holds `CLAUDE_CODE_OAUTH_TOKEN`, `YOUTUBE_API_KEY`, the real `SMTP_HOST`/`SMTP_USER`/`SMTP_PORT` and other names), and the standalone server loads it, so every local portal (gate smoke, visual gate, live checks) ran with engine secrets and real SMTP names unless the caller overrode each name (plan review F5 recorded the risk and relied on callers). The image is unaffected (`.dockerignore`; confirmed above).
- **Fix**: `prepare` removes `.next/standalone/.env` before every `serve`/`smoke` start; new test `portal-local.sh serve > removes the repo .env …` (red first: `expected true to be false`).
- **Decision**: FIXED in `f7b2acd`

### F3 — The proxy opens and migrates `portal.db` on every request that carries a cookie

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/core/portal/login.ts `open`, `hasSession` (called from src/proxy.ts `proxy`)
- **Detail**: plan § Performance Considerations says the proxy opens `portal.db` once per process (module-level handle). The code opens the file, runs the WAL/busy pragmas and `migrate` (a `readdirSync` of the track) and closes it on every request with a session cookie, including every static-shell prefetch. Correct and fail-closed, cheap for one owner, but a misconfigured state dir also prints one `portal: db=unavailable` line per request.
- **Fix**: a module-level handle per path, opened and migrated once, reopened after an error · Strength: matches the plan, removes per-request fs work and log repetition · Tradeoff: handle lifetime across Next workers and the tests that expect a fresh failure per call need care · Confidence: MED — the store is synchronous, so one handle is safe in one process · Blind spot: behaviour across a `portal.db` deletion while the process runs.
- **Decision**: DEFERRED — `follow-ups/review-fixes.md` item 6 (`Trigger: S-02`)

### F4 — The `outputFileTracingIncludes` break cannot go red

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: next.config.ts `outputFileTracingIncludes`
- **Detail**: Turbopack traces both migration dirs from `join(dirname(fileURLToPath(import.meta.url)), …)` by itself (re-confirmed: build without the include still lists them in `middleware.js.nft.json`). The include is belt and braces. The proof that the image carries the migrations is the image-smoke line `portal opens portal.db in the image (user_version 1)`, which P5 showed goes red on an image without `portal-migrations`.
- **Fix**: none; row 3.4 closed on that evidence (see Autonomous decisions in the handoff).
- **Decision**: ACCEPTED

### F5 — Server Actions CSRF posture depends on Next's Origin check and on Caddy rewriting `X-Forwarded-Host`

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/login/actions.ts `confirmLogin`, `requestLink`; src/app/logout.ts `logout`
- **Detail**: probed locally: a foreign `Origin` is refused (500, no cookie); a POST with no `Origin` is accepted (Next's default; browsers always send `Origin` on a cross-site POST, and the cookie is `SameSite=Lax`); a POST whose `X-Forwarded-Host` matches the foreign `Origin` is accepted — only a non-browser client can set that header, and Caddy's `reverse_proxy` overwrites it with the real host. The two login actions are anonymous by design (nothing to forge beyond a 256-bit token); `logout` re-checks the session. The live check behind Caddy stays `[human]` row 5.14.
- **Fix**: none.
- **Decision**: ACCEPTED

### F6 — Login form `next` behind a Suspense fallback; no-JS verify page is blank

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/login/page.tsx `NextField`; src/app/login/verify/page.tsx `VerifyPage`
- **Detail**: until the streamed `NextField` swaps in, the form holds only the fallback `next=""` (the streamed input sits in React's hidden segment outside the form), so a click before the swap mails a link without `next` and the owner lands on `/` — never a wrong or external path, since both values are `""` or `safeNextPath` output. A pre-hydration double click posts twice: two links, the first invalidated by the second, two of the 3/15 min budget spent. The verify page's fallback is `null`, so without JavaScript nothing renders (the owner uses a normal browser; a GET-only mail scanner cannot consume either way). Not a product defect.
- **Fix**: none.
- **Decision**: ACCEPTED

### F7 — Proxy matcher exclusions are prefix patterns with an unescaped dot

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/proxy.ts `config.matcher`
- **Detail**: `icon.svg` (unescaped `.`) and `fonts/` exclude any path starting with them (`/iconXsvg`, `/fonts/..%2f` skip the proxy). Probed: those answer 404 with no content, because no route lives there. A future route under such a prefix would be ungated.
- **Fix**: anchor and escape the exclusions (`icon\\.svg$`) when the next slice touches `src/proxy.ts`.
- **Decision**: RECORDED

### F8 — `pruneExpired` runs in its own transaction

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/portal/login.ts `requestLoginLink`
- **Detail**: plan P2 says `pruneExpired` runs inside the request transaction; it is a separate short `IMMEDIATE` transaction before `recordLinkRequest` (which does count + insert in one, as the Critical Implementation Details require). No await in between; harmless.
- **Fix**: none.
- **Decision**: ACCEPTED

### F9 — The E2E open-redirect spec uses only the literal `//` form

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/portal-boundary.anon.spec.ts `portal-boundary: a verify link with an external next never leaves the portal`
- **Detail**: the dot-segment form from F1 is pinned at unit level (`safeNextPath` is the single implementation for the proxy, the login page and the confirm action) and was proven in the browser by the reviewer's probe; the spec was not widened (a spec change needs its own red break and a fresh suite run).
- **Fix**: add `/.//example.com` to the spec when it is next edited.
- **Decision**: RECORDED

## Reviewer rows

Ticked: 1.5, 2.5, 3.4, 3.9, 4.6, 6.5 (evidence in the handoff §3). Left open: 5.10, 5.11 (`[reviewer] (CI at ship)`: 5.10 names job `image` with lines seen in `--log 3c07ae5…` plus three anchored regexes; 5.11 names `gate` (`::: pnpm format:check`, `::: audit`, `Test Files .*passed`) and `ops-check` (`PASS: systemd units installed and verified`, `ALL PASSED`) — both well-formed). `[visual]` 3.7 and `[human]` 3.8, 5.12–5.15 are not the reviewer's.

MERGE: CLEAR — the only critical (F1 open redirect) is fixed and pinned by tests in f7b2acd, every suite is green against the baseline, F3 is a filed follow-up

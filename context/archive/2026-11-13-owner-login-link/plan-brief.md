# Owner login link (M-2 S-01) — Plan Brief

> Full plan: `context/changes/owner-login-link/plan.md`
> Research: `context/changes/owner-login-link/research.md`

## What & Why

The owner logs in to the portal with a one-time, short-lived link mailed to an address set only on the server; without
a session the portal shows only the login screen (PRD FR-001, FR-013, Access Control, "Wymagania jakościowe na granicy
portalu"). It is the first portal slice that writes state and sends mail, so it must not endanger the engine, its
database or its secrets.

## Starting Point

F-01 shipped an empty portal (mark + wordmark, `/api/health`) in the engine image, installed but not enabled on the
server; it imports no `src/core`. `src/core/db/open.ts` breaks `next build` and would trace the whole repo; the engine
DB is at `user_version` 8 and the production image `bd96735` refuses anything newer.

## Desired End State

Any page without a session redirects to `/login`; one button mails a link; the link opens a confirm screen; confirming
logs in once (15 min TTL, 30-day session) and a reused link is refused; „Wyloguj” ends the session. The portal
container mounts only its own state dir and reads only `portal.env`. Smokes, image smoke and Playwright prove it; the
live login is the maintainer's runbook § 16.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Where auth state lives | Separate `data/portal/portal.db`, own migration track | Engine DB stays at v8, so a rollback to `bd96735` breaks nothing (deviates from change.md "0009") | Research |
| Container privileges | Mount `$APP_DIR/portal-state` only; own `portal.env` (5 SMTP + 2 new names) | Internet-facing process never holds `CLAUDE_CODE_OAUTH_TOKEN`/`YOUTUBE_API_KEY` | Research |
| Login address | `PORTAL_LOGIN_EMAIL`, no address field | FR-013 server-only; nothing to enumerate | Research |
| Token / session | 32 B random, sha256 stored, TTL 15 min, atomic single use; session 30 days absolute, `__Host-`/Secure over https, Lax | Guessing gives nothing; mail-client arrival keeps the cookie | Research |
| Link landing | GET shows confirm, POST consumes | Mail scanners prefetch links | Research |
| Gate | `src/proxy.ts` full DB lookup + DAL in actions | Covers static shells and prefetches under `cacheComponents` | Research |
| Throttle | 3 / 15 min, 10 / 24 h, global; distinct throttled state | Stops mail-bombing; no enumeration risk without an address field | Plan |
| Root | Portal requires `AI_DIGEST_ROOT` | `resolveRoot` fallback would write the maintainer's `data/` | Plan |
| E2E mail | Test-only `smtp-server` sink `webServer` on 3103, fresh run dir per run | No bypass in product code; throttle resets per run | Research + Plan |
| DESIGN-GAP copy | „Wyślij link logowania”, „Wysyłanie…”, sent/throttled/invalid texts, „Zaloguj”, „Wyloguj”, mail „AI Digest — link logowania” | Kit has a password form only; minimal neutral wording, `[human]` to confirm | Plan |
| Phase order | tdd, tdd, impl, impl, impl (+seam sweep), e2e | E2E after the last impl phase; profile written after the gate change | Plan |

## Scope

**In scope:** portal store + track, `open.ts` build fix, mail/config/login operations, proxy, `/login`,
`/login/verify`, logout, kit Button, smokes (+ stale-reuse fix), `Dockerfile` source copy, `images.unoptimized`, wider
`format:check`, E2E sink + setup project + specs, `mode_portal` mount/env, image DB proof, runbook § 16, AGENTS.md,
`.env.example`, profile §§ 2/3/9, follow-ups.

**Out of scope:** engine migration, reading `ai-digest.db` from the portal (S-02), backup of `portal.db`, per-IP
throttle, Playwright in `ci-local`, `test-stack.md`/`test-plan.md` edits, any server-side step.

## Architecture / Approach

`src/proxy.ts` → `src/core/portal/login.ts` (`hasSession`) → `src/core/db/portal-auth.ts` → `portal.db`. Server Actions
in `src/app/login/actions.ts` call `requestLoginLink` (throttle → token → `composeLoginMail` → `createTransport`) and
`confirmLoginLink` (atomic consume → session cookie). Config from `readPortalConfig` (`readTransportConfig` +
`PORTAL_LOGIN_EMAIL` + `PORTAL_PUBLIC_URL`).

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Portal auth store (tdd) | `portal.db` track, store, build-safe `open.ts`, engine-untouched proofs | Engine DB touched by mistake |
| 2. Mail, config, operations (tdd) | Login mail, config readers, request/confirm/session ops | Token leaking into output (risk #7) |
| 3. Gate, routes, login UI (impl, e2e yes) | Proxy, pages, actions, Button, smokes, Dockerfile copy | `next build` writing/tracing `data/` |
| 4. E2E harness (impl, e2e yes) | SMTP sink, setup project, authenticated seed | Shared run dir across workers |
| 5. Server wiring + docs (impl, e2e yes) | `mode_portal`, image DB proof, runbook, profile, follow-ups, seam sweep | Native binding in linux image |
| 6. Login-flow E2E (e2e) | portal-boundary specs: redirect, link once, logout, open redirect | Throttle hit inside one run |

**Prerequisites:** branch `feat/owner-login-link` from `bd96735`; Docker for P5; nothing on ports 3100/3102/3103.
**Estimated effort:** six phase sessions plus review; P3 is the largest.

## Open Risks & Assumptions

- Server Actions Origin check behind Caddy is proven only live; fallback `serverActions.allowedOrigins` from config.
- Linux `better-sqlite3` in the portal image proven under Rosetta in CI, natively only after § 16.
- Copy for six DESIGN-GAPs is the plan's, pending the maintainer.

## Success Criteria (Summary)

- No page content or API data without a session; `/api/health` still `ok` on loopback.
- A link logs the owner in exactly once; logout works; nothing secret appears in any output.
- A rollback to `bd96735` leaves engine and portal working; the engine DB stays at v8.

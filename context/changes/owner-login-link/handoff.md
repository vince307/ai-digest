# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-research` step of run 2026-11-13-obsfix-s01: `research.md` answers (a)–(g) with a build spike, and `change.md` is `preparing`. The thing the next agent must not get wrong: auth state goes in a **separate portal DB file with its own migration track** (not engine migration 0009), because `migrate` in `src/core/db/open.ts` throws on a higher `user_version` and `bd96735` cannot tolerate one; and `open.ts` as written **breaks `next build`** (`new URL("./migrations/", import.meta.url)`) and traces the whole repo, including `data/`.

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | 2: `docs(owner-login-link): change identity (autonomous run)`, `docs(owner-login-link): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/owner-login-link/research.md` | research: summary table (a)–(g), detailed findings, spike evidence, design binding, phase shape P1–P5, open questions |
| `context/changes/owner-login-link/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/owner-login-link/handoff.md` | this file |

## 3. Verification

Research step: no product code changed; the local gate was not run (baseline on main at `bd96735` inherited, unverified here).

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/owner-login-link` |
| Spike: `git archive HEAD` + APFS clone of `node_modules` into the scratchpad, `next build` with a probe route + `src/proxy.ts` calling `openDatabase` | 1st build: `Module not found: Can't resolve './migrations/'` at `open.ts` `defaultMigrationsDir` |
| Spike rebuild with `join(dirname(fileURLToPath(import.meta.url)), "migrations")` | builds; warning "Dynamic filesystem access causes tracing of the whole project"; standalone contained the whole repo incl. `data/` (50 MB); static GET route executed at build and created `data/*.db` in the spike copy |
| Spike rebuild with `/*turbopackIgnore: true*/` + `outputFileTracingIncludes` for both `.sql` dirs + `await connection()` | no warning; standalone = `node_modules package.json server.js src` (44 MB); both migration dirs present; `better-sqlite3@13.0.3` prebuild traced |
| Spike server `PORT=3100 node server.js` with temp `AI_DIGEST_ROOT`; `curl /api/probe`, `curl /p` (proxy) | both returned `{"portal":1,"engine":8,…}`: route and Node-runtime proxy open SQLite; opening the engine DB migrated it (risk confirmed) |
| `lsof -ti :3100` after `kill` | empty (port free) |
| Repo `data/` and `git status` after the spike | untouched / clean (spike lived only in the scratchpad) |
| handoff heading check (schema verifier loop) | no `MISSING:` lines |

No deliberate breaks (no tests written). No server, watcher or background shell left running.

## 4. Next command

`/10x-plan owner-login-link`

## 5. Open

- Plan decisions (research recommends values): throttle 3 per 15 min / 10 per 24 h global; token TTL 15 min; session 30 days absolute; env names `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`; file `$APP_DIR/portal.env`; state dir `$APP_DIR/portal-state` → `/srv/ai-digest/data/portal`.
- Not proven yet: the linux image's `better-sqlite3` binding under the portal (P5 `scripts/image-smoke.sh` must open `portal.db`); Caddy's forwarded host vs Server Actions Origin check (live `[human]` row; fallback `serverActions.allowedOrigins` from config).
- Build hazard: any DB-touching route/page must be dynamic, and the portal store should refuse to open when `NEXT_PHASE === "phase-production-build"`, or `pnpm build` writes the maintainer's `data/`.
- `context/foundation/test-stack.md` § E2E (owned by `/10x-e2e-setup`) goes stale when P4 adds the `setup` project/storageState and the SMTP sink `webServer`; `context/foundation/test-plan.md` has no portal-boundary risk (maintainer's `/10x-test-plan --refresh`).
- DESIGN-GAPs: change.md 1–6 stand; research adds to gap 3 the confirm control on `/login/verify` (GET must not consume) and to gap 4 "login not configured" / "database busy".
- New follow-ups for the plan to record in `follow-ups/review-fixes.md`: (1) `Trigger: S-02` — the portal's first read of `ai-digest.db` must not migrate it (read-only open like `src/core/db/backup.ts` `snapshotDatabase`) and decides the mount of `root/data`; (2) `Trigger: first engine migration after the portal is live` — a `user_version` tolerance policy in `migrate`.
- Follow-ups in scope (archive `2026-11-12-portal-walking-skeleton/follow-ups/review-fixes.md`): #1 login E2E (P4), #2 widen `format:check` (P3, `package.json` script only — `scripts/ci-local/gate.sh` and `.github/workflows/ci.yml` call `pnpm format:check`), #7 `portal-local.sh` stale reuse (P3), #8 `images.unoptimized` (P3).
- Human checklist (later `[human]` rows): create `/opt/ai-digest/portal.env` (root 600); reinstall `deploy/` (runbook § 15); runbook § 16 Caddy/UFW/enable; first live login mail, link works once, second use refused, logout.

## 6. Autonomous decisions

1. **R1 — separate portal DB + own migration track instead of engine migration 0009.** Chosen: keeps the engine DB at v8 so a rollback to `bd96735` (whose `migrate` throws on a newer version) leaves engine and old portal working (PRD § Kompatybilność danych); auth rows are disposable and never joined with engine tables; least privilege (portal never mounts the engine DB in S-01). Rejected: 0009 in `ai-digest.db` migrated by the portal (breaks the engine immediately on rollback) or by the engine only (breaks it at the next timer run); a tolerance change in `migrate` (cannot reach `bd96735`). Would change: S-01 needing engine data in the same transaction as auth state, or the maintainer preferring one DB file and accepting a documented restore-based rollback.
2. **Own `portal.env` with transport vars + two new names; never `secrets.env`.** Chosen: the internet-facing container must not hold `CLAUDE_CODE_OAUTH_TOKEN`/`YOUTUBE_API_KEY` (change.md risk 5). Rejected: reuse `secrets.env`; reuse `MAIL_TO` as the login address (FR-013, change.md decision 6). Would change: the maintainer refusing a second secrets file.
3. **No address field; GET landing does not consume; Server Actions for every POST.** Chosen: removes enumeration, survives link-scanner prefetch, uses Next's built-in Origin check. Rejected: GET consumes the token (scanner burns it); an email input (enumeration surface, contradicts FR-013 spirit). Would change: kit copy that mandates a different flow.
4. **Proxy does the full DB lookup** despite the Next guide's "optimistic only" advice. Chosen: local SQLite is sub-ms, and with `cacheComponents` only the proxy covers static shells and prefetches (spike proved better-sqlite3 runs in the Node-runtime proxy). Rejected: cookie-presence check in proxy + DAL only (a forged cookie would get static shells); signed stateless cookies (needs a new secret, no revocation). Would change: measurable latency, or Next moving proxy off the Node runtime.
5. **E2E mail capture via a test-only SMTP sink `webServer` entry on `E2E_PORT+1` and `NODE_TLS_REJECT_UNAUTHORIZED=0` in the E2E env only.** Chosen: no test switch in product code; the contract allows a mock-server entry. Rejected: a file/JSON transport selectable by env in product code (a production bypass). Would change: the contract forbidding the extra port (then the sink runs in-process in `globalSetup`, requiring the portal webServer to start after it).
6. **Spike run in the scratchpad on port 3100** (the gate port) and killed; never the repo's `data/`. Would change: nothing.

<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Owner login link (M-2 S-01)

- **Plan**: context/changes/owner-login-link/plan.md
- **Mode**: Deep (codebase checks done inline by the reviewer, no sub-agent; see handoff §6)
- **Date**: 2026-11-13
- **Verdict**: REVISE → SOUND after the in-place fixes below
- **Findings**: 2 critical, 7 warnings, 1 observation (grouped)

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | WARNING (F4: `next` lost between request and link) |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL before fixes (F1, F3, F5, F6, F8, F9) |
| Plan Completeness | WARNING (F2, F7) |

## Grounding

10/10 paths ✓ (`scripts/portal-local.sh`, `scripts/portal-local.test.ts`, `scripts/image-smoke.sh`,
`deploy/systemd/ai-digest-run.test.ts`, `tests/e2e/seed.spec.ts`, `next.config.ts`, `src/app/page.tsx`,
`deploy/README.md`, `.env.example`, kit `designs/src/components/ui/button.tsx` + `designs/src/lib/utils.ts`);
symbols ✓ (`defaultMigrationsDir`/`migrate`/`openDatabase` in `src/core/db/open.ts`, `PORTAL_FLAGS`/`mode_portal`,
`portal_flags`, `fakeServer` in `src/core/run-send.test.ts`, `readMailConfig`/`createTransport`/`redactor`,
`smtp-server` 3.21.4 dev dep, `"format:check": "prettier --check src/app"`, `PASS: … renders AI Digest` in both smokes);
no `src/core/portal/` or `portal-auth.ts` yet (tdd drivers valid); brief↔plan ✓ (brief row P5 updated to e2e yes).
Next docs: Server Actions compare `Origin` with `Host`/`X-Forwarded-Host` (`02-guides/data-security.md`); proxy is
Node runtime by default (`proxy.md` § Runtime). Caddy site: no access log, `Referrer-Policy no-referrer`, Host
preserved by `reverse_proxy` — token-in-URL leakage is limited to browser history (useless after consumption).
Progress↔Phase: one `## Progress`, rows 1:1 with criteria (4/1, 4/1, 6/3, 5/1, 9/6, 4/1), no checkboxes in bodies.

Security checks that passed: 32-byte token, sha256 stored, 15-min TTL, single use by one conditional `UPDATE` with
`changes === 1` and the session insert in the same transaction, older tokens invalidated on issue, GET never
consumes (scanner-safe), session 30 days absolute with server-side row, `HttpOnly`/`SameSite=Lax`/`__Host-`+`Secure`
from the public URL scheme (works behind Caddy: the attribute is set by Next regardless of the hop's protocol),
base URL from config only (no Host-header injection), `safeNextPath` open-redirect cases, DAL re-check in non-login
actions (Server Actions are public endpoints), no per-IP trust of `X-Forwarded-For`, no token in log lines (risk #7
test searches the real token). Rollback: engine DB never opened by the portal; `bd96735` image under the new wrapper
ignores the extra `--env-file`/mount; new image under the old wrapper has no `PORTAL_*` names → not configured.
Portal never receives `secrets.env` or `$APP_DIR/root` (P5 wrapper test). `next build`: `NEXT_PHASE` guard plus no
`AI_DIGEST_ROOT` at build; P3 row 3.1 checks `data/` untouched. Port 3103: not 3000/4321/3100/3101/3102.
Follow-ups with `Trigger:` naming S-01 (F-01 #1, #2, #5, #7, #8): all in scope. Audit-fixes-batch PL-3 (Dockerfile
edit) was re-deferred to S-02 — not triggered. portal-backup-watch #1 (notify-failure) — not edited, not triggered.

## Findings

### F1 — E2E link requests invalidate each other

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 (projects, mailbox helper), Phase 6 (specs)
- **Detail**: `fullyParallel: true` and the `anon` project had no dependency on `setup`, so P6 specs could request a link while `setup` waits for its own; `issueLoginToken` invalidates older unused tokens and the helper read the "newest" mail — a race that makes the gate flaky.
- **Fix**: `anon` depends on `setup`; link-requesting P6 tests in one serial describe; helper `mailCount()` + `waitForLinkAfter(count)`; Critical Implementation Details bullet.
- **Decision**: FIXED

### F2 — Phase 5 e2e gate flag wrong

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 header, row 5.9
- **Detail**: P5's seam sweep is told to fix stale comments/duplicates in `src/app/page.tsx`, `playwright.config.ts` and P1–P5 code in place — routes and rendered UI — yet the phase said `Full e2e in phase gate: no`.
- **Fix**: `Full e2e in phase gate: yes` (reason in `Driver why:`), criterion and row 5.9 "including e2e".
- **Decision**: FIXED

### F3 — Session check depended on the SMTP config

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 4 (`hasSession`), Phase 5 § 2 (image smoke)
- **Detail**: `hasSession` was "false when not configured", and "configured" was the full `readPortalConfig` (five SMTP names + login address + URL). The P5 image smoke sets only `PORTAL_PUBLIC_URL`, so the proxy would never open `portal.db` and the `user_version 1` PASS line could not appear; in production a broken mail variable would log the owner out.
- **Fix**: `readSessionConfig(env)` (root + public URL) for `hasSession`/`endSession`.
- **Decision**: FIXED

### F4 — `next` lost between the request and the link

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: End-State Alignment
- **Location**: Phase 2 § 4, Phase 3 § 2, Phase 6 (b)
- **Detail**: The proxy sends to `/login?next=…` and P6 (b) expects to land on `next`, but `requestLoginLink(env, deps?)` had no `next` and the link was `…/login/verify?token=` only; the link opens from the mail client, so `next` could not survive.
- **Fix**: `requestLoginLink(env, { next }, deps?)` appends a validated encoded `next`; `/login` form passes it in a hidden field; P2 test case added.
- **Decision**: FIXED

### F5 — Standalone server loads the repo `.env` with real SMTP names

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details; Phase 4 § 2; P3 [visual] 3.7
- **Detail**: Observed `.next/standalone/.env` (copied by `next build`), loaded by the server at start; the repo `.env` holds `SMTP_HOST`, `SMTP_USER`, `SMTP_PORT` (and engine keys). `playwright.config.ts` says "No env file is loaded" — false for the server. A local portal missing one transport name would fall through to the real host. Image unaffected (`.dockerignore` excludes `.env`, `.next`).
- **Fix**: every local portal start that can send mail sets all five transport + both `PORTAL_*` names; comment corrected.
- **Decision**: FIXED

### F6 — Portal DB open failure not specified (fail closed)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 4, Critical Implementation Details
- **Detail**: Only `SQLITE_BUSY` was mapped. A read-only fs (new image under the old wrapper), permissions, or a future `database version N is newer` would throw out of the proxy → 500 on every page.
- **Fix**: any open/migrate error caught: `hasSession` false, request `failed`, confirm `busy`, one `portal: db=unavailable` stderr line; test with an unopenable root.
- **Decision**: FIXED

### F7 — P1 deliberate break would not prove the byte-identical case

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 Success Criteria (row 1.3)
- **Detail**: "`openDatabase` ignoring `migrationsDir` → engine-untouched proof red" — that break applies the engine track to `portal.db`; `ai-digest.db` stays byte-identical, so only the portal-track case goes red.
- **Fix**: break re-labelled; added `portalDbPath` → `ai-digest.db` break for the byte-identical proof.
- **Decision**: FIXED

### F8 — Global throttle as denial of login; anon-visible states

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Decisions 4–5, Phase 5 [human] 5.12
- **Detail**: Anyone can spend 10 links/24 h (10 mails to the owner, then no link for up to 24 h); throttled/not-configured states are visible to anonymous visitors (PRD „bez zalogowania … ani stanu”). Not clearly wrong (no per-IP trust, 30-day session, mechanism state not content).
- **Fix**: `## Known risks` in plan.md; `[human]` 5.12 gains (e) and (f).
- **Decision**: ACCEPTED (recorded)

### F9 — `__Host-` cookie deletion needs `Secure` and `Path=/`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 3 § 2 (logout)
- **Detail**: A deletion `Set-Cookie` without `Secure` is ignored for a `__Host-` cookie; the dead cookie stays (harmless — the row is gone — but the redirect loop via `/login` → `/` must not depend on it).
- **Fix**: deletion repeats `secure` and `path: "/"`.
- **Decision**: FIXED

### F10 — Observations (grouped)

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness / Architectural Fitness
- **Location**: Phases 2–4
- **Detail**: (a) P4 `Full e2e in phase gate: yes` is right: it edits the seed spec and the Playwright config, and the suite is its only proof — kept. (b) `E2E_PORT` could put the sink on 3000/4321 (E2E_PORT 2999/4320) — config now throws. (c) `pruneExpired` had no caller — now runs inside `requestLoginLink`. (d) P3 is the largest phase (proxy, two pages, actions, Button + 4 deps, config, two smokes, Dockerfile, seed); kept whole because the smokes, Dockerfile and seed must change in the same commit as the gate to stay green. (e) E2E retries under `CI=1` vs the 3/15 min budget → Known risks. (f) Drivers right: P1/P2 tdd (no store/ops exist), P3–P5 impl, P6 e2e after the seam sweep, feature built in P3, contract E2E=on.
- **Fix**: (b), (c) applied; (e) recorded.
- **Decision**: FIXED / RECORDED

VERDICT: PROCEED — approach sound (separate portal.db, proxy + DAL, test-only sink); two CRITICALs and five WARNINGs fixed in plan.md, two trade-offs recorded as Known risks and [human] 5.12 (e)/(f).

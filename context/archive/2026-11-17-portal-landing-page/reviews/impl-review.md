<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: portal-landing-page

- **Plan**: context/changes/portal-landing-page/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-11-17
- **Verdict**: APPROVED (after fixes)
- **Findings**: 0 critical, 2 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (F2, documented drift) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS (after F1) |

## Suites re-run in this review (branch at d7a19e8, then bb75a49)

| Suite | Result |
|---|---|
| lint + format:check | OK |
| typecheck (typegen + tsc) | OK |
| Vitest | 116 files / 2456 tests = baseline 114 / 2441 + 2 files / +15 tests (`gate.test.ts` 14, `landing-imports.test.ts` 1) |
| build | OK; `/landing` listed `◐` (same as `/login`) |
| smoke 3100 | OK, `PASS: / renders the landing`, `PASS: /items redirects to /login` |
| full E2E | 55 passed = baseline 51 + 4 (before and after the F1 fix) |

## Security probes (curl against the built standalone server on 3100, logged out unless noted)

| Request | Answer |
|---|---|
| GET `/`, GET `/?x=1`, GET `/` with a bogus session cookie | 200, landing, `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` |
| HEAD `/` | 200, same Cache-Control |
| POST `/`, POST `/` with `Next-Action` | 307 `/login` |
| GET `/landing` (no mark, or mark `0`) | 307 `/login?next=%2Flanding` |
| GET `/landing` with `x-ai-digest-landing: 1` | 200, the same static landing (no data) |
| POST `/landing` with the mark | 405; with `Next-Action` 400 |
| GET `/landing/` with the mark | 308 `/landing`; `/LANDING` with the mark 307 login |
| GET `/items`, `/sources` with the mark | 307 `/login?next=…` |
| GET/POST `/api/items/x/chat` (with or without mark) | 401 |
| GET `//evil.example` | 308 `/evil.example` (same origin); `/%2F%2Fevil.example` 307 `/login?next=%2F%252F…` — no open redirect |
| Client navigation `/login` → `router.push("/")` in Chromium | RSC `/?_rsc=…` 200, landing visible, no dashboard |

## Deliberate breaks re-executed

1. **Landing branch disabled** (`if (false && landingRewrite(…))` in `proxy`): smoke `FAIL: GET / is not 200: 307`; anon
   project run alone (`--no-deps`, seeded root): `run-and-source-status` (`dashboard-matches-engine … shows the landing`),
   `portal-boundary` (stale-cookie replay), `portal-landing` tests 1 and 4 red. `portal-readiness` also red, an artifact of
   `--no-deps` (`portal.db` is migrated by `setup`). `portal-landing: HEAD / is open…` stayed GREEN → F1. After the fix the
   same break turns it red (`Expected: 200, Received: 307`). Restored.
2. **Transitive import** — `import "../../core/status/items"` added to `brand-mark.tsx` (an allowlisted component):
   `landing-imports.test.ts` red with `core/status/items.ts: reached from the landing`. Restored. Proves the transitive
   walk, not only the direct allowlist.
3. **Landing branch above the signed-in block** (rewrite with `signedIn = false` before `if (signedIn)`): after a clean
   `setup` in a fresh run directory, `seed.spec.ts` run alone (`--project=chromium --no-deps`): `portal root renders the
   dashboard shell…` red. Restored.

Meta-check: breaks 1 and 3 run the built server through the real proxy, so they prove the wiring and the order; break 2
goes through a component the direct-specifier allowlist accepts, so only the transitive walk can catch it.

## Findings

### F1 — `HEAD /` assertion survived removal of the landing branch

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/portal-landing.anon.spec.ts, test `portal-landing: HEAD / is open, POST / is redirected to login`
- **Detail**: `request.head("/")` follows redirects, so a `HEAD /` gated to `/login` also ends in 200. The Phase 3 break
  (method check dropped) made the test red only through its POST half.
- **Fix**: `request.head("/", { maxRedirects: 0 })` plus a Cache-Control assertion (no `public`/`s-maxage`).
- **Decision**: FIXED (bb75a49) — re-run break 1 turns it red; full E2E 55 passed.

### F2 — Proxy re-entry: `LANDING_HEADER` pass added, plan said rewrites do not meet the proxy again

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/proxy.ts `proxy` (`pathname === LANDING_PATH && … LANDING_HEADER`), src/core/portal/gate.ts `LANDING_HEADER`
- **Detail**: Plan § Key Discoveries and the Phase 2 contract (`/login` → signed-in → landing → `OPEN_PATHS`…) assumed no
  re-entry. Phase 2 measured re-entry and added a pass for `/landing` with a request header the client can also send.
  Probed: it opens ONLY exact `/landing` (case-sensitive; trailing slash 308s back), any method other than GET/HEAD gets
  405/400, other paths and `/api/*` ignore the mark, and the page is static with an import graph proven data-free
  (break 2). A signed-in direct `/landing` renders the same page, as the plan already accepted. Not a data path.
- **Fix**: Accept; documented in `follow-ups/review-fixes.md` #2 (Trigger: any change that adds data to the landing page)
  and now named in `AGENTS.md` (bb75a49).
  - Strength: no data is reachable; the mark only selects a static page.
  - Tradeoff: the plan text stays stale on re-entry (the handoffs and follow-up #2 carry the correction).
  - Confidence: HIGH — probed on the built server.
  - Blind spot: a future Next where the RSC `_rsc` hash check redirects real clients to `/landing` (see F6).
- **Decision**: ACCEPTED

### F3 — `/landing` is `◐`, not `○`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan Phase 2 Automated (`pnpm build lists /landing as static (○)`)
- **Detail**: Under Cache Components every page shell is Partial Prerender (`/login` too); the Phase 2 handoff recorded it.
  The Cache-Control rule does not depend on it (proxy sets `private, no-store`, measured).
- **Fix**: none.
- **Decision**: RECORDED

### F4 — Foundation copy of the old access rule

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: context/foundation/stack-assessment.md ("Every route except the login flow checks the session first")
- **Detail**: Skill-owned copy of the old `AGENTS.md` sentence; `prd-v2.md` is already follow-up #1.
- **Fix**: follow-up #3 (Trigger: next /10x-stack-assess run).
- **Decision**: RECORDED

### F5 — `gate.ts` not Prettier-formatted

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/portal/gate.ts `landingRewrite`
- **Detail**: `src/core` is outside `format:check`; cosmetic.
- **Fix**: follow-up #4 (Trigger: next edit of the file).
- **Decision**: RECORDED

### F6 — A raw RSC request with a bad `_rsc` hash is redirected to `/landing?_rsc`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/proxy.ts `proxy` landing rewrite (`url.search = ""`)
- **Detail**: `curl -H 'RSC: 1' /` answers 307 `/landing?_rsc` (Next's `_rsc` hash check after the rewrite); `/login` does
  the same to itself. A real client navigation (Chromium, `router.push("/")` from `/login`) gets 200 and the landing.
  The Location names the internal path and following it ends at `/login?next=%2Flanding`; no data.
- **Fix**: none; revisit if an E2E ever sees a logged-out client navigation to `/` land on login.
- **Decision**: RECORDED

### F7 — Hedged comment in `pass`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/proxy.ts `pass`
- **Detail**: "in case the rewritten request meets the proxy again" — Phase 2 measured that it does.
- **Fix**: "because …" (bb75a49).
- **Decision**: FIXED

## Reviewer rows

- 1.4 ticked: `gate.ts` imports nothing; its only caller is `src/proxy.ts`; `LANDING_PATH` is the only `/landing` literal
  in `src/core` (grep).
- 2.7 ticked: page imports `next`, `next/link`, `Button`, `BrandMark` only; no `AppShell`/`ThemeToggle`; copy matches
  `change.md` § Design sources (what-it-is line verbatim, three steps within the sourced facts, CTA „Zaloguj”); DESIGN-GAP
  comment present.
- 2.10 ticked: order `/login` → signed-in → landing → marked `/landing` → `OPEN_PATHS` → `/api` 401 → redirect (the
  marked step is F2); exact `/`, GET/HEAD; `search` cleared.
- 2.11 ticked: `AGENTS.md` gate sentences, `src/proxy.ts` header/`OPEN_PATHS`/`pass` comments, `image-smoke.sh` header
  match the code; foundation stale lines are follow-ups #1 and #3.
- 3.4 ticked: one risk, role locators (`meta`/`html` locators have no role; precedent `theme.anon.spec.ts`), no sleeps,
  no login link requested, no DB write.
- 2.5 ticked: all three breaks observed red in this review (above).
- 2.12 left open `[reviewer] (CI at ship)`: proven by `scripts/ci-local.sh --log <ship sha> image` with lines
  `PASS: portal /login renders the login screen`, `PASS: portal / renders the landing`, `PASS: portal /items redirects
  to /login`, `ALL PASSED`.

MERGE: CLEAR — no open CRITICAL, all automated criteria observed green (Vitest +15, E2E 55, smoke, build), every break red; remaining rows are human/visual/CI-at-ship.

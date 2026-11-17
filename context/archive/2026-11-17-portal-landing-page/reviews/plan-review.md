<!-- PLAN-REVIEW-REPORT -->
# Plan Review: portal-landing-page Implementation Plan

- **Plan**: context/changes/portal-landing-page/plan.md
- **Mode**: Deep (code checks done inline; no sub-agent: the risky claims fit in a handful of reads)
- **Date**: 2026-11-17
- **Verdict**: SOUND (after the in-plan fixes below)
- **Findings**: 0 critical, 3 warnings, 2 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | WARNING (F1, F2 — fixed in plan) |
| Plan Completeness | WARNING (F3 — fixed in plan) |

## Grounding

9/9 paths ✓ (`src/proxy.ts`, `src/core/status/item-route.ts`, `src/app/login/page.tsx`, `login-form.tsx`,
`src/components/ui/button.tsx`, `scripts/image-smoke.sh`, `scripts/portal-local.sh`, `tests/e2e/support/seed-constants.ts`,
`context/foundation/prd-v2.md`; `src/app/landing/` absent as planned), symbols ✓ (`proxy`, `OPEN_PATHS`,
`itemRouteDecision`, `ITEM_MISSING_PATH`, `safeNextPath`, `Button` `asChild`, `SEED_SOURCES`/`SEED_ITEMS`/
`SEED_FAILURE_REASON`/`SEED_DAILY_REASON`, `prd-v2.md` FR-001 and the two Access Control lines), brief↔plan ✓ (one
brief row updated with F2). `context/foundation/lessons.md` absent — no lesson applies. Next is 16.4.6.

## Claims checked against the code

- **Every other path, method and Server Action stays gated.** `src/proxy.ts` `proxy` today: `/login` → `signedIn` →
  `OPEN_PATHS` → `/api` 401 → 307. The new branch sits after `if (signedIn)` and fires only on exact `/` with
  `GET|HEAD` and `!signedIn`; Server Actions are POSTs (Next proxy docs), so `POST /` falls through to the 307 as today.
  `/landing` gets no `OPEN_PATHS` entry, so a direct logged-out GET keeps `/login?next=%2Flanding` (`safeNextPath`
  returns `/landing`). Phase 3 tests (2) and (3) pin both through the built server. ✓
- **Old-redirect assertions** (`grep` over `tests scripts deploy`): `tests/e2e/auth.setup.ts`,
  `run-and-source-status.anon.spec.ts`, `portal-boundary.anon.spec.ts` (replay), `scripts/portal-local.sh`,
  `scripts/image-smoke.sh` — all named by the plan; **`scripts/portal-local.test.ts` was named only conditionally** (F3).
  Signed-in `goto("/")` specs (`seed`, `theme`, `portal-sources`, `run-and-source-status`) stay valid. `deploy/` has no hit.
- **`src/core/portal/gate.ts` as the home of the pure decision.** `src/proxy.ts` already imports `./core/portal/login`,
  `./core/portal/config`, `./core/portal/log`, `./core/status/item-route`, `./core/status/items`; the proxy runs on the
  Node runtime (it opens SQLite through `hasSession`), so an import-free module there adds no runtime constraint. Fits. ✓
- **Landing cannot reach engine code; would the scan catch it?** Not as planned — see F1 (fixed).
- **Cache-Control under the rewrite.** Docs fix a static page at `s-maxage=31536000`; the proxy-set header wins because
  `send-payload.js` only sets `Cache-Control` when absent and `router-server.js` applies the proxy's headers first — see F2 (fixed).
- **Phase shape.** Driver/Full-e2e lines: P1 `tdd`/`no` (unwired pure function, no route — correct); P2 `impl`/`yes`
  (route, proxy, specs — correct); P3 `e2e`/`yes` (feature built in P2, after P2's seam sweep, contract E2E=on — correct).
  Progress ↔ Success Criteria one-to-one (P1 3+1, P2 6+7, P3 3+1 = 21 rows); no checkboxes in phase bodies.
- **Follow-ups whose `Trigger:` names this slice:** `grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md`
  — none names `portal-landing-page`, a landing or a public page (agrees with `change.md`).
- **PRD:** the change contradicts `prd-v2.md` FR-001 („cały portal jest za logowaniem”) and § Access Control Changes
  („bez stron publicznych”, „Niezalogowany … widzi tylko ekran logowania”). Not clearly wrong: the owner's 2026-11-16
  decision is newer and specific, and the foundation doc is skill-owned. The `[human]` row 2.8 names it. Not overturned.

## Findings

### F1 — Import scan misses transitive leaks through components

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 2 § 2 Import scan; Success Criteria deliberate break (b)
- **Detail**: The planned test fails only on a direct specifier matching `/core\/|\/session|\/logout|\/db\//`. A later
  edit importing `@/components/reading-desk/item-row` (imports `../../core/status/items`, `../../core/status/format`),
  `source-row` (`../../core/status/dashboard`) or `AppShell` (`@/app/logout`) from the landing would pass it, and so
  would `@/app/dashboard/...`. The security promise "the landing cannot import src/core status or DB code" is about the
  module graph, not the first hop.
- **Fix**: Allowlist of direct specifiers (`next/link`, `next`, `react`, `@/components/ui/button`,
  `@/components/reading-desk/brand-mark`, `@/components/reading-desk/primitives`) plus a transitive walk of local
  imports failing on any reached file under `src/core/` or `src/app/` outside `src/app/landing/`; a second deliberate
  break imports `item-row` and must go red.
  - Strength: catches the real leak path; the allowlist matches what the plan already says the page imports.
  - Tradeoff: a little resolver code in a test (`@/` → `src/`, extensions, index files).
  - Confidence: HIGH — the leaking components exist today (`grep '^import' src/components/reading-desk/*.tsx`).
  - Blind spot: dynamic `import()` with a computed specifier is not followed (none in the repo's views).
- **Decision**: FIXED in plan.md (Phase 2 § 2 Contract, break (b)).

### F2 — Cache-Control "measure then decide" is already decided by Next

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details — Cache-Control; Autonomous decisions
- **Detail**: `node_modules/next/dist/docs/01-app/02-guides/cdn-caching.md` § Cache-Control headers: a static page is
  sent with `s-maxage=31536000`; the plan requires `/landing` to build as static (`○`), so the conditional always fires
  and leaving it conditional only invites a skipped step. The fallback is sound: `server/send-payload.js` sets the
  render's header only `if (cacheControl && !res.getHeader('Cache-Control'))`, after `lib/router-server.js` copied the
  proxy's response headers onto `res`.
- **Fix**: Set `Cache-Control: private, no-store` on the rewrite unconditionally; still measure with `curl -sI` and quote
  it; smoke pins no `public`/`s-maxage`. Recorded as an Open Risk that a Next upgrade could flip the precedence.
- **Decision**: FIXED in plan.md (Critical Implementation Details, Autonomous decisions, Open Risks) and plan-brief.md.

### F3 — `scripts/portal-local.test.ts` must change, not "if it asserts"

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 § 5 Smokes, Contract
- **Detail**: Its stub server in `describe("portal-local.sh smoke reuse")` answers `/` with 307 and the login HTML with
  200 for every other URL, and expects `PASS: / redirects to /login`. The new smoke's `/` 200 `>Zaloguj<` check and
  `/items` 307 check would both fail on that stub, so Vitest goes red in Phase 2 unless the stub changes.
- **Fix**: Stub `/` → 200 `>Zaloguj<`, `/items` → 307 `/login?next=%2Fitems`; new PASS expectations; still exits 1 on
  `serves another build`.
- **Decision**: FIXED in plan.md (Phase 2 § 5 Contract).

### F4 — Login from `/landing` lands the owner on the wizytówka

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: What We're NOT Doing (`/landing` internal)
- **Detail**: Logged-out `GET /landing` → `/login?next=%2Flanding`; after login the owner sees the static landing, not
  the dashboard. No data, nobody links there.
- **Fix**: none; recorded under Open Risks & Assumptions.
- **Decision**: ACCEPTED (recorded in plan.md).

### F5 — Phase 1 is thin

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 1
- **Detail**: One import-free function and its table test. Kept: it is the only test-first lead in the slice (`tdd`
  driver is right), its gate skips E2E so it is cheap, and folding it into Phase 2 would make the heaviest phase (image
  build, full E2E, five spec/smoke edits) heavier. Phase 2 stays within one fresh agent.
- **Fix**: none.
- **Decision**: DISMISSED (kept as planned).

VERDICT: PROCEED — the proxy rewrite keeps every other path, method and Server Action gated and the approach fits the proxy's existing pattern; the three warnings (transitive import scan, unconditional Cache-Control, portal-local.test.ts stub) are fixed in plan.md.

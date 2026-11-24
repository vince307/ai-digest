<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: landing-gates

- **Plan**: context/changes/landing-gates/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-24
- **Verdict**: APPROVED (after the review fixes below)
- **Findings**: 0 critical, 4 warnings, 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (re-run in this review, not inherited)

| Check | Result |
|---|---|
| Vitest (sandbox off), on the phase-6 tree | 200 files / 3657 tests = baseline 191 / 3558 + 9 files / +99 tests |
| Vitest after the review fixes | 201 files / 3660 tests = baseline + 10 files / +102 (review: +1 file, +3 tests: two `ships_landing` literal pins, one `ThumbImage` server-render row) |
| `pnpm exec playwright test` (host, full suite) | 113 passed (1.9 m) = baseline 112 + 1 (`landing-gates: every aborted thumbnail …`); ports 3102/3103 free after |
| lint, `format:check`, `next typegen` + `tsc --noEmit` | OK |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK: `PASS: font 200`, `PASS: a bogus session gets the landing`, `PASS: a valid session skips the landing`, `portal-local: ok`; port free |
| `docker build --platform linux/amd64 --build-arg AI_DIGEST_BUILD_SHA=6cbd1d7… -t ai-digest:local .` | exit 0 |
| `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED`; `PASS: portal / renders the landing` (`grep -qx 'root 200 landing'` on the needle `<a class="login" href="/login"><span>Zaloguj</span>`), `PASS: build id 6cbd1d76d4ca in env and start line` |
| `ad-ops-root` landing JS, verbatim, `docker exec` in a container of `ai-digest:local` | word `ok`, rc 0; served `Cache-Control` there is the proxy's `private, no-store` (GET and HEAD, also with a bogus cookie) |
| shellcheck (Docker) over every tracked `deploy/*.sh`, `scripts/*.sh`, `ad-*` + `scripts/ci-local/e2e.sh` | clean |
| `install-ops.test.sh` (ubuntu:24.04 container) | `ALL PASSED` |
| `scripts/ci-local.sh --no-status --jobs e2e <HEAD>` | see handoff §3 (run after the fix commit) |

Deliberate breaks re-executed here (each restored, `git diff` empty after):
- tdd, P2 pin: `href="/login/"` in `landing-header.tsx` → `landing-needle.test.ts` 2 failed (needle row and the new `ships_landing` literal row).
- tdd, review row: `"private,no-store"` in `src/proxy.ts` → the new literal row red.
- tdd, P4: tracker reports on every failure → `thumb-report.test.ts` 2 failed; wrapper `own=$((own - skew))` → `Received: "… client_owner=6 skew=0 capped=0 thumb=6"`.
- tdd, review row: `useState("error")` in `ThumbImage` → the server-render row red.
- impl, P2 break (b) settled: proxy `Cache-Control` line removed → smoke green; `next.config.ts` `headers()` `public, max-age=60` for `/` → smoke green. Both host builds serve Next's own header (F3).

## Open items settled

- **Row 2.3** (break (b) could not go red): the premise was wrong on the host — the standalone build serves Next's `private, no-cache, no-store, max-age=0, must-revalidate` whatever the proxy or `next.config` says (two product breaks re-run, both green). The image serves the proxy's `private, no-store`. The token rule (private + no-store, no public/s-maxage, max-age only 0) accepts both and rejects every cacheable form; the fixture rows prove the rejection. It is a sound guard of the served value, not of the proxy line. Row reworded (break (b) struck with a note) and ticked on (a)+(c).
- **Row 4.3** (break (c)): premise wrong (the fixture fulfils thumbnails, so `manual-run.spec.ts` sends no thumb report; the helper is a second guard). Break (c) struck with a note; (a) and (b) re-run red; ticked. F4 updated.
- **Sources degraded break went red as a TypeError**: checked `src/app/sources/sources-view.test.ts`. The unreadable row passes no `sources`, so a fall-through dies before the empty text. Not strengthened: the row still asserts the unavailable copy and „Brak źródeł” absent, and a fall-through cannot render the empty list without data. Recorded as O5.

## Safety checks asked by the run

- `prod-verify.sh` landing rule cannot give a false exit 1 on a healthy production: the real image answers `ok` (above). A rollback verify of an older sha: a sha before 0413cc7 has no `className="login"` in the header → notice; 0413cc7..0141de2 uses `<Link>` (F8, no current rollback target there); an unknown sha → exit 5. The landing word is read only after the portal is on `<want>` and healthy, and an external readiness fault exits 3 first.
- `ad-ops-root` `node -e` text is one fixed single-quoted literal, no interpolation; only a word matching `^(ok|no_marker|shared_cache|unknown|status_[0-9]{3})$` leaves.
- `kind=thumb` is subtracted from `client_owner` and is in no threshold (wrapper break re-run).
- Thumb report body: `kind`, `route` pattern, `name=Error`, `digest=none`, `build`, `reason=all_failed` — no URL, video id or count (`report-client-error.test.ts`).
- Hook bypass: none (no `eslint-disable` added, no `@ts-*`, `.skip`/`.only`/`fixme`, no config or `.claude/` edit, the one new `|| true` is the existing `grep -c` idiom). No migration. No address, host or tailnet name in the diff.

## Findings

### F1 — `ships_landing` source literals were not pinned

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/prod-verify.sh `ships_landing`
- **Detail**: the rollback decision greps `className="login" href="/login"` in `landing-header.tsx` and `private, no-store` in `src/proxy.ts`; a reformat of either would silently turn a real post-deploy landing failure into a notice.
- **Fix**: `scripts/landing-needle.test.ts` rows read both real files and `prod-verify.sh` for the literals.
- **Decision**: FIXED (break re-run red)

### F2 — Gate smoke asserted a vacuous `portal.db` presence

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/portal-local.sh session branch
- **Detail**: the session helper opens `portal.db` before the server starts, so the file always exists; the check claimed to prove the bogus cookie opened it. The valid-session row is the real proof of `hasSession`.
- **Fix**: assertion removed, comment states what is and is not proven.
- **Decision**: FIXED

### F3 — Thumb tracker is per document, docs said per page

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/reading-desk/thumb-image.tsx header; AGENTS.md client-errors entry
- **Detail**: the module-level tracker survives soft navigation: at most one report per document load, and none once any thumbnail has loaded. The comment said „first 3 thumbnails of a page”.
- **Fix**: comment and AGENTS.md reworded to the real behaviour (no behaviour change; a per-route reset would be a new design choice).
- **Decision**: FIXED (docs)

### F4 — Row 4.1 claimed „absent until settled” without a component row

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/lib/thumb-report.test.ts (tracker only)
- **Detail**: only `thumbStateOf` and the tracker were unit-tested; the settled words are proven in E2E, the unsettled state nowhere.
- **Fix**: `src/lib/thumb-image-ssr.test.ts` renders `ThumbImage` on the server: no `data-thumb`, not hidden (break re-run red). Complete-before-hydration stays E2E-only (`items.spec.ts` `data-thumb="ok"` on the fixture SVG).
- **Decision**: FIXED

### O1 — Served `Cache-Control` differs between host build and image

- **Severity**: OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architecture
- **Location**: src/proxy.ts landing rewrite
- **Detail**: host: Next's own value; image: the proxy's. F3 of the follow-ups said „dead header”; corrected there. Both pass the token rule.
- **Fix**: none now; follow-up F3 (rewritten).
- **Decision**: RECORDED

### O2 — README `unknown` note wording

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: deploy/README.md § 16 landing rule
- **Detail**: said `unknown` prints the „missing” note; the code prints `portal_landing=unknown (landing not checked)`.
- **Fix**: corrected.
- **Decision**: FIXED

### O3 — Image smoke checks the needle, not the h1

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: scripts/image-smoke.sh `client_js`
- **Detail**: plan P2 §3 read as needle and h1; only the needle is checked. The gate smoke checks the h1 (`<h1>Mniej szumu.<`). Acceptable.
- **Decision**: RECORDED

### O4 — Smoke token on the curl argv; landing call after unknown readiness; Link window

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/portal-local.sh; deploy/ops/ad-ops-root `portal_state`; scripts/prod-verify.sh `ships_landing`
- **Detail**: follow-ups F9, F10, F8.
- **Decision**: RECORDED

### O5 — Sources degraded break dies as a TypeError

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/app/sources/sources-view.test.ts
- **Detail**: the unreadable-store row passes no list, so a fall-through throws before rendering „Brak źródeł”. The row still guards the branch (red either way); passing an empty list to make the break an assertion failure would test a state the page never builds.
- **Decision**: RECORDED

## Triage

Unattended run: CRITICAL none; WARNING F1–F4 fixed in `fix(landing-gates): poprawki z przeglądu implementacji`; observations recorded (follow-ups F3, F8–F10).

MERGE: CLEAR — no critical finding, four warnings fixed and re-verified, every suite green against baseline + delta (Vitest 201/3660, E2E 113, image ALL PASSED); only [visual] 1.5, [human] 5.7/5.8 and the CI-at-ship row 6.9 stay open.

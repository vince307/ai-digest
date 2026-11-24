# landing-gates Implementation Plan

## Overview

Third and last change of run `2026-11-23-audit-fixes-2` (owner request 2026-11-23 „scal #111 i #112, potem kolejny run
z poprawkami”), non-roadmap, change `fix:landing-gates`, branch `feat/landing-gates` cut from `main` at `b78b981`. Every
finding id is from the night report **(11-23n)** =
`context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md`; ids repeat across reports, so
each is cited with „(11-23n)”.

Nine findings close here, grouped by where they bite:

- **Landing markup** — OB-217 (newsletter `<form>` with `name=` would send an address in a URL), OB-218 (a missing
  woff2 is a silent 404).
- **Smokes and the anon spec** — OB-213 (smoke asserts only `>Zaloguj<`), OB-214 (the gate smoke never reaches
  `hasSession`, no smoke proves the signed-in branch), OB-216 (`Cache-Control` only rejects shared directives).
- **Degraded states** — OB-226 (no test renders „Stan jest niedostępny”, „—” tiles, „Niedostępne” sections).
- **Thumbnails** — OB-224 (a mass thumbnail failure is invisible).
- **After a deploy** — OB-215 (nobody checks `/` after a deploy).
- **CI** — OB-219 (Playwright is not a `ci-local` job).

Binding privacy rule: every new line or report carries fixed words, counts and ` | Name CODE` only — never an address,
a URL, a header value, page text or user text. The public landing opens no database
(`src/app/landing/landing-imports.test.ts` stays as is).

## Current State Analysis

From `research.md` (tree `b78b981` + identity), spot-checked in this step:

- `src/app/landing/newsletter.tsx` `Newsletter`: `<form>` → `<fieldset disabled>` with `name="email"`,
  `name="consent"`, a `type="submit"` button and the „Wkrótce — …” note. `src/app/landing/landing.css` targets the
  element in exactly two rules: `.signal-landing form label` and `.signal-landing form .email-row`.
- `src/app/landing/landing-header.tsx` renders a plain `<a className="login" href="/login"><span>Zaloguj</span> …`
  (not `next/link`), so the server HTML holds the exact needle `<a class="login" href="/login"><span>Zaloguj</span>`.
- `src/app/fonts.css` names 8 `url("/fonts/<file>.woff2")`; `public/fonts/manifest.json` lists `file` entries; no test
  compares them; `src/proxy.ts` `config.matcher` skips `fonts/`.
- `scripts/portal-local.sh` smoke: starts the server with `env -u AI_DIGEST_ROOT … -u PORTAL_PUBLIC_URL` (comment „no
  portal.db is opened”), checks `*">Zaloguj<"*` on `GET /`, rejects only `public`/`s-maxage` in `Cache-Control`, fetches
  one stylesheet of `/login`, no font; on an already-serving portal it reuses it (`reused=1`).
- `scripts/image-smoke.sh` portal block: `PORTAL_PUBLIC_URL=http://127.0.0.1:3000` + image `AI_DIGEST_ROOT` make
  `readSessionConfig` ok, so the bogus cookie **does** reach `hasSession` → `openPortalDb` (research: the header comment
  is true; the audit read the *login* config's `config=invalid`). `client_js` checks `includes(">Zaloguj<")` and prints
  `root 200 landing`.
- `tests/e2e/portal-landing.anon.spec.ts`: HEAD test `not.toMatch(/public|s-maxage/)`.
- `src/app/page.tsx` `Dashboard`, `src/app/items/page.tsx` `ItemList`, `src/app/items/[id]/page.tsx`,
  `src/app/sources/page.tsx` `Sources`, `src/app/settings/page.tsx` `Settings`: degraded branches inline in async pages
  behind `connection()` + `requireSession()`; not renderable by `renderToStaticMarkup`. Render-test precedent:
  `src/app/dashboard/usage-card.test.ts`.
- `src/components/reading-desk/thumb-image.tsx` `ThumbImage` returns `null` when hidden; no attribute, no count. Its only
  parent is `item-thumb.tsx` `ItemThumb`, used by `item-row.tsx`. `tests/e2e/support/test.ts` aborts every `i.ytimg.com`
  request, so every E2E thumbnail fails.
- `src/lib/client-error.ts` `CLIENT_ERROR_KINDS` (8 words), `STREAM_REASON`, `POLL_REASON`;
  `src/core/portal/client-error.ts` validates `reason` with `POLL_REASON` for `poll`, else `STREAM_REASON`.
- `deploy/systemd/ai-digest-run.sh` daily counter: `own` = owner `client_error` ERE, minus `skew`; prints
  `run: mode=daily portal_errors=$req client_owner=$own skew=$skew capped=$capped`; EREs mirrored in
  `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`.
- Seven E2E specs read `POST /api/client-error` (`client-errors.spec.ts`, `client-errors.anon.spec.ts`,
  `stream-reports.spec.ts`, `action-skew.spec.ts`, `manual-run.spec.ts`, `team-summary-share.spec.ts`,
  `portal-boundary.anon.spec.ts`); several take the **first** report (`page.waitForRequest`) or count them
  (`manual-run.spec.ts` poll test: `toHaveLength(1)` on `/`).
- `deploy/ops/ad-ops-root` `portal_state` / `portal_ready`: fixed-argv `docker exec "$PORTAL_CONTAINER" node -e "$js"`
  under `run timeout 15`, values from fixed sets; `scripts/prod-verify.sh` treats a missing `portal_ready=` as a notice.
- `scripts/ci-local.sh`: `ALL_JOBS=(gate ops-check image)`, serial; `job_gate` = `node:$node_version-bookworm` +
  `start_runner` + `run_in "$runner" gate 1350`; one commit status `ci-local` for a run of every job; `--jobs` needs
  `--no-status`; `scripts/ci-local.test.ts` asserts the job list inside status descriptions.
- `.claude/skills/10x-autonomous-run/scripts/ci-status.sh` reads only `CI_STATUS_CONTEXT` (`ci-local`); `CI_JOBS` is read
  nowhere but the default in `profile.sh` (grep), so a fourth job needs no profile edit for the status path.

## Desired End State

- The landing newsletter has no `<form>` and no `name=` attribute (render test); it looks identical (visual gate).
- Every `fonts.css` URL is in `public/fonts/manifest.json` and on disk (Vitest); the gate smoke GETs one font (200).
- Both smokes assert the exact header anchor `<a class="login" href="/login"><span>Zaloguj</span>` and the landing h1;
  the gate smoke and the anon spec require `Cache-Control` to be exactly `private, no-store` on GET and HEAD `/`.
- The gate smoke runs the server with a temp `AI_DIGEST_ROOT` and a loopback `PORTAL_PUBLIC_URL`, proves a bogus cookie
  still gets the landing and a session made in that temp root gets the dashboard (`PASS: a valid session skips the
  landing`); nothing reaches SMTP, no secret is used.
- Each portal page's degraded branch is a props-only view with a render test that asserts the degraded copy and never
  „0”, „Brak materiałów” or „Brak źródeł” for an unknown state.
- Thumbnails carry `data-thumb="ok|error|placeholder"`; a page whose first 3 thumbnails all fail sends one
  `kind=thumb reason=all_failed` report; the daily counter line ends ` thumb=<n>` and never counts it into
  `client_owner`.
- `ssh ad-ops status` prints `portal_landing=ok|status_<n>|no_marker|shared_cache|unknown`; `prod-verify.sh` exits 1
  on `status_<n>|no_marker|shared_cache`, notices a missing line or `unknown`.
- `scripts/ci-local.sh` runs a fourth job `e2e` (Playwright `--project anon` in `node:<.nvmrc>-bookworm` with the
  lockfile's chromium), reported through the same single `ci-local` status; `--log <sha> e2e` prints its log.

### Key Discoveries:

- Route (a) of `change.md` (pinned Playwright image) is dead: Node 26, no corepack (research measurement 1). Route (b)
  measured: install 25 s + browsers 46 s + build 30 s + anon 30 s ≈ 131 s, **36 passed**.
- `playwright.config.ts` `webServer` runs `pnpm build` itself; the job body must not build first (double build).
- The `anon` project depends on `setup` (UI login through the SMTP sink), so the CI job also proves the signed-in
  branch end to end — the reason the image smoke keeps only the bogus-cookie request (decision below).
- The E2E context aborts every thumbnail today, so the new thumb report would fire on any E2E page with ≥ 3 item rows
  and spend the server's shared owner cap; Phase 4 makes the fixture fulfil the host instead (plan-review F3), and
  specs that take the first report or count reports still ignore `kind=thumb` (Phase 4, one helper) as a second guard.
- `ad-ops` passes `status` lines through unfiltered; a new key needs no allow-list change.

## What We're NOT Doing

- **Full Playwright suite in ci-local**: `tests/e2e/stream-reports.spec.ts` („a chat stream that ends without an end
  frame reports stream cut”) is red in the Linux container under `CI=1` (host green). The job runs `--project anon`
  only; the full suite is follow-up F1 with `Trigger: stream-reports.spec.ts green in the ci-local e2e container`.
- **No `ci.yml` twin** of the `e2e` job (dispatch-only workflow, no Actions minutes to spend); `e2e.sh` says so.
- **No cached derived runner image** (`FROM node:22-bookworm` + browsers): saves ~46 s, not needed for the budget.
- **No signed-in request in `image-smoke.sh`**: a session written by a second container into the bind-mounted state dir
  while the portal holds `portal.db` open is a cross-container SQLite write on Docker Desktop's file sharing — a flaky
  smoke risk; the signed-in branch is proven by the gate smoke (host process) and by the CI `e2e` job's `setup`.
- **Caddy-side half of OB-215**: the loopback GET inside the container cannot see a site-file or bind fault, and the
  repo never names the domain or bind.
- **Preview pane empty text** (`src/app/settings/preview-pane.tsx`, client leaf with stream state): left out of OB-226,
  as research excepted it.
- **No visible copy** for a mass thumbnail failure (no DESIGN-GAP); no new sentence anywhere; already-accepted copy
  (owner 2026-11-23, PR #112) unchanged.
- No migration on any track, no roadmap item, no `Dockerfile` edit (so `2026-11-23-portal-error-alarms` F9 does not
  fire), no systemd unit change, no Pi script change.
- **No edits to `context/foundation/autonomous-run.md`, `autonomous-run.env`, `test-stack.md` or `.env`**: the run's
  Step 5b applies the profile changes recorded in `change.md` „Profile change:”.

## Implementation Approach

Six coarse phases, cheapest and most local first. P1 changes landing markup and adds the font guard. P2 tightens both
smokes and the anon spec (the exact needle is born here and reused by P5). P3 extracts props-only degraded views and
renders them. P4 adds the thumbnail state, its report, the wrapper exclusion and the spec helper. P5 adds the
post-deploy `/` check to `ad-ops-root` and `prod-verify.sh`. P6 adds the ci-local `e2e` job last, because it changes
the gate itself, and carries the seam sweep. `deploy/` changes in P4 and P5 reach the server only through the post-ship
reinstall (runbook § 15, never Friday 05:00–09:15 Warsaw).

## Critical Implementation Details

- **One landing needle, four readers.** The exact string `<a class="login" href="/login"><span>Zaloguj</span>` is read
  by `scripts/portal-local.sh`, `scripts/image-smoke.sh` `client_js`, `deploy/ops/ad-ops-root` (P5) and pinned by a
  Vitest row that renders `LandingHeader` and greps the three scripts for the same literal — a markup change then fails
  one test, not a production verify.
- **Gate smoke session (P2).** Before the server starts, the smoke makes `root="$(mktemp -d)"` (removed in the `EXIT`
  trap), then runs `node_modules/.bin/tsx` on a fixed inline module that calls `openPortalDb({AI_DIGEST_ROOT: root})`,
  `issueLoginToken`, `consumeLoginToken` and prints only the session token, captured into a shell variable and never
  echoed. The server gets `AI_DIGEST_ROOT=$root PORTAL_PUBLIC_URL=http://127.0.0.1:$port/` and still no `SMTP_*`,
  `MAIL_*`, `PORTAL_LOGIN_EMAIL`, so readiness stays `503 ready=no`. Cookie name `ai_digest_session` (http,
  `sessionCookieName`). The session branch runs only when the smoke started the server (`reused=0`); on a reused portal it
  prints `SKIP: session branch (portal not started by this smoke)`.
- **Thumb report (P4).** Module-level counters in `thumb-image.tsx`: `failed`, `loaded`, `sent`. On the 3rd failure
  (error or placeholder) while `loaded === 0` and `!sent`, one `reportClientError({kind: "thumb", reason: "all_failed",
  name: "Error", digest: "none", …})`. `THUMB_REASON = /^all_failed$/`; the server picks the reason regex by kind
  (`poll` → `POLL_REASON`, `thumb` → `THUMB_REASON`, else `STREAM_REASON`). The image keeps its node with `hidden` (so
  `data-thumb` stays readable) instead of returning `null`; Tailwind's preflight hides `[hidden]`, so the visual is
  unchanged. *(plan-review F2)* Each image is counted **once**, on its first settle: the ref callback is a new function
  on every render, so React calls it again after `setState` (and the node now stays mounted) — the counter moves only
  on the transition from unsettled to settled (state, or a module `WeakSet` of counted nodes), never per callback
  call. `data-thumb` is **absent** until the image settles (a lazy image below the fold that never loads carries no
  attribute and counts for nothing); `naturalWidth === 0` is checked before `isPlaceholderThumbnail` (which is `<=
  120`, so it is true for 0 too).
- **E2E thumbnails (P4, plan-review F1/F3).** Keeping the `img` mounted breaks two existing assertions that a failed or
  placeholder image leaves the DOM: `tests/e2e/signal-portal.spec.ts` „signal-portal-thumbnail” (`expect(img).
  toHaveCount(0)` after the abort) and `tests/e2e/items.spec.ts` „items-thumbnail” (`exhausted.locator("img")).
  toHaveCount(0)`). Both are updated in Phase 4 to `toBeHidden()` plus `toHaveAttribute("data-thumb", "error" |
  "placeholder")`; titles and every other selector stay. And because the server's owner cap (60 per 10 min per
  process) is shared by the whole E2E run, the default fixture `tests/e2e/support/test.ts` stops aborting
  `https://i.ytimg.com/**` and **fulfils** it with one fixed inline 320×180 SVG (still offline: the host never leaves the
  browser), so ordinary `/items` loads (~23 `goto` in signed-in specs, plus retries) send no `thumb` report and cannot
  push the crash/stream/skew specs' reports into a 429. Specs that need a failure route the host themselves (page
  routes win over the context route): the new thumb test and „signal-portal-thumbnail” already do.
  `tests/e2e/offline-fixture.spec.ts` changes in the same phase to prove the request is answered by the fixture (no
  `requestfailed`, the fixture's body), and the header comment of `support/test.ts` and the `AGENTS.md` `tests/e2e/`
  sentence („aborts every request to `i.ytimg.com`”) are updated.
- **Wrapper exclusion (P4).** New ERE `thumb: "^portal: client_error kind=thumb .*caller=owner( |$)"` in
  `PORTAL_ERROR_EREs`; `own` subtracts `thumb` as it subtracts `skew`; the counter line gains ` thumb=$thumb` **at the
  end** (no parser reads the line with a `$` anchor after `capped=`: verify with grep over `deploy/`, `scripts/`).
  `thumb` never enters a threshold.
- **`portal_landing` word (P5)** is computed inside the container's JS from `fetch("http://127.0.0.1:3000/", {redirect:
  "manual"})` with no cookie: `ok` (200, `cache-control` exactly `private, no-store`, body contains the needle),
  `shared_cache` (200, header not exactly that), `no_marker` (200, header ok, needle missing), `status_<n>` (other
  3-digit status). The shell re-validates with `^(ok|no_marker|shared_cache|unknown|status_[0-9]{3})$`, else `unknown`;
  no container, a timeout or an exit ≠ 0 → `unknown`. Printed after `portal_share_db=` (append-only order).
- **`e2e.sh` (P6)**: `set -euo pipefail`, `cd /work`, `step` lines like `gate.sh`; `corepack enable`; `pnpm install --frozen-lockfile`; `pnpm exec playwright --version` (logs the
  lockfile pin); `pnpm exec playwright install --with-deps chromium` (the browser revision the lockfile's
  `@playwright/test` 1.65.0 pins: never `@latest`, never `npx playwright`); `pnpm exec playwright test --project anon`
  (`CI=true` comes from `start_runner`: workers 1, retries 2, `forbidOnly`, no server reuse). No `pnpm build` in the
  body. `job_e2e` runs `run_in "$runner" e2e 900`.

## Phase 1: Landing newsletter and font manifest (OB-217, OB-218 test half)

Driver: tdd
Driver why: the no-form/no-name render row and the fonts-vs-manifest row are absent and both have a Vitest home that goes red first on today's markup.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`newsletter.tsx` ships in the portal bundle; `landing.css`). The phase gate does not
build the image; impl-review does. Rendered landing changes → full E2E (`signal-landing.anon.spec.ts` keeps its label,
role and text selectors).

### Changes Required:

#### 1. Newsletter without a form

**File**: `src/app/landing/newsletter.tsx` `Newsletter`; `src/app/landing/landing.css`; new
`src/app/landing/newsletter.test.ts`

**Intent**: An address can never leave in a URL, even if `disabled` is dropped later.

**Contract**: `<form>` becomes `<div className="newsletter-form">` (class name is the implementer's, scoped under
`.signal-landing`); `name="email"` and `name="consent"` removed; the button becomes `type="button"`; `<fieldset
disabled>`, labels, texts and the „Wkrótce — …” note unchanged. The two CSS rules `.signal-landing form label` and
`.signal-landing form .email-row` retarget the new class. Test: `renderToStaticMarkup(createElement(Newsletter))` has no
`<form`, no ` name=`, no `type="submit"`, and still the fieldset `disabled`. `landing-imports.test.ts`,
`landing-css.test.ts`, `scripts/ui-literals.test.ts` stay green with no exception added.

*(plan-review F5: two open follow-ups of `context/archive/2026-11-22-signal-landing/follow-ups/review-fixes.md` fire
here, both cheap.)* „Newsletter text runs together at ≤540 px” (`Trigger: the next change that edits
src/app/landing/newsletter.tsx`): a `{" "}` before the second `<br />` in the paragraph so „developera. Konkretne” keeps
its space when the `<br>` is hidden at ≤540 px (no copy change; the render test pins `developera. ` or `developera.{space}<br`).
„CSS scoping guard gaps” (`Trigger: the next change that edits src/app/landing/landing.css`): `landing-css.test.ts`
`unscopedSelectors` also refuses `.signal-landing ~`/`+` sibling selectors and `@font-face`/`@property` blocks, each with
a row (red on a fixture, green on the real file).

#### 2. Fonts against the manifest

**File**: new `src/app/fonts.test.ts`

**Contract**: every `url("/fonts/<f>")` in `src/app/fonts.css` (8 today) has a `file` entry in
`public/fonts/manifest.json` and `public/fonts/<f>` exists; at least one URL is found (an empty parse is a failure).

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red on today's tree, green after: newsletter has no `<form`, no `name=`, no submit, keeps the space before the hidden `<br>`; fonts rows (each URL in the manifest and on disk, non-empty parse); `landing-css.test.ts` sibling-selector and `@font-face`/`@property` rows
- Deliberate breaks, each red then restored: (a) put `name="email"` back → newsletter row red; (b) rename one woff2 in `fonts.css` to a missing file → fonts row red naming it. Meta-check: (b) reads the real `fonts.css`, manifest and directory, so it proves the guard catches a real rename, not a fixture
- `landing-imports.test.ts`, `landing-css.test.ts`, `scripts/ui-literals.test.ts` green, no new exception
- Gate: lint, typecheck, Vitest = baseline 191 files / 3558 tests + delta, build, smoke 3100, `pnpm exec playwright test` = baseline 112 passed (`signal-landing.anon.spec.ts` unchanged and green)

#### Manual Verification:

- [visual] Landing newsletter section looks identical to `main` in light and dark at 1280 and ~400 px (layout of label, email row, checkbox, button and note)

**Implementation Note**: phase commit only on the full local gate incl. E2E.

---

## Phase 2: Exact smokes, session branch and the anon spec (OB-213, OB-214, OB-216, OB-218 smoke half)

Driver: impl
Driver why: the changes are shell smoke assertions and one spec tightening whose proof is the smokes themselves plus `scripts/portal-local.test.ts`, not a new unit.
Full e2e in phase gate: yes

### Overview

**Engine image affected: no** (image content unchanged); `scripts/image-smoke.sh` changes, so impl-review runs it on a
built image. The anon spec changes → full E2E.

### Changes Required:

#### 1. Gate smoke: needle, h1, exact cache header, one font

**File**: `scripts/portal-local.sh` (smoke mode); `scripts/portal-local.test.ts`

**Contract**: `GET /` must contain the needle and the landing h1 „Mniej szumu. Więcej konkretów.” (as `>…<`);
`Cache-Control` must equal `private, no-store` on GET and on `HEAD /` (case-insensitive header name, value exact after
trimming CR); one `curl -fsS` of the first `/fonts/…woff2` URL found in the served stylesheet or `fonts.css`, line
`PASS: font 200`. The fake server of `portal-local.test.ts` serves the exact needle and header; new rows: a fixture with
only `>Zaloguj<` fails, `private, no-store, max-age=0` fails, HEAD without the header fails.

#### 2. Gate smoke: session branch

**File**: `scripts/portal-local.sh`; `scripts/portal-local.test.ts`

**Intent**: The gate smoke reaches `hasSession` both ways with test values only.

**Contract**: per Critical Implementation Details (temp root, loopback `PORTAL_PUBLIC_URL`, tsx-made session, no mail
variable). Requests: `GET /` with `Cookie: ai_digest_session=bogus` → 200 with the needle (`PASS: a bogus session gets
the landing`) and `<root>/data/portal/portal.db` exists; `GET /` with the real cookie → 200, no needle, no landing h1,
and one dashboard marker from the rendered node (`>…<`; the implementer picks a stable heading of the signed-in shell)
(`PASS: a valid session skips the landing`). The readiness check still expects `503 ready=no`. The comment „no
portal.db is opened” is replaced by the true statement. Tests: the env passed to the server holds `AI_DIGEST_ROOT`
under a temp dir and the loopback URL and none of `SMTP_*`, `MAIL_*`, `PORTAL_LOGIN_EMAIL`; the session token never
appears in stdout; reused server → `SKIP:` line.

#### 3. Image smoke: needle and comment

**File**: `scripts/image-smoke.sh` (`client_js`, header comment)

**Contract**: `client_js` tests the needle instead of `>Zaloguj<` and the h1; output line `root 200 landing` unchanged
(its `grep -qx` stays). The header comment names the session config (`AI_DIGEST_ROOT` + `PORTAL_PUBLIC_URL`, read by
`readSessionConfig`) and `hasSession` → `openPortalDb` as the opener, and says readiness `config=invalid` is the login
config.

#### 4. Anon spec: exact header

**File**: `tests/e2e/portal-landing.anon.spec.ts`

**Contract**: GET and HEAD `/` assert `cache-control` `toBe("private, no-store")`; every existing selector and text
stays.

#### 5. Needle pin

**File**: new `scripts/landing-needle.test.ts` (or beside `landing-header` as `src/app/landing/landing-header.test.ts`)

**Contract**: `renderToStaticMarkup(createElement(LandingHeader))` contains the needle; `scripts/portal-local.sh` and
`scripts/image-smoke.sh` contain the same literal (P5 adds `deploy/ops/ad-ops-root` to the list).

### Success Criteria:

#### Automated Verification:

- `scripts/portal-local.test.ts` new rows (needle-only fixture, `max-age` header, HEAD header, session env, token never printed, reused → SKIP) green; needle pin row green
- `scripts/portal-local.sh smoke 3100` prints `PASS: font 200`, `PASS: a bogus session gets the landing`, `PASS: a valid session skips the landing` and `portal-local: ok`; port 3100 free after and the temp root removed
- Deliberate breaks, each red then restored: (a) change the header to `href="/login/"` in `landing-header.tsx` → needle pin and smoke red; (b) set the landing rewrite's header to `private, no-store, max-age=0` in `src/proxy.ts` → smoke and anon spec red; (c) make the proxy ignore the cookie (`token = ""`) → `valid session skips the landing` red. Meta-check: (c) changes product code, so the session row proves the smoke exercises `hasSession`, not a fixture
- `bash -n scripts/image-smoke.sh scripts/portal-local.sh`; shellcheck on both clean (Docker, sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + P1 delta + delta, build, smoke 3100, `pnpm exec playwright test` = 112 passed

#### Manual Verification:

- [reviewer] Smoke session uses test values only: temp root, loopback URL, a generated session; no SMTP host, no secret, no `data/`; the token is never printed
- [reviewer] impl-review builds the image (`docker build --platform linux/amd64 -t ai-digest:local .`) and runs `scripts/image-smoke.sh ai-digest:local`: `ALL PASSED`, `root 200 landing` on the needle

**Implementation Note**: phase commit only on the full local gate incl. E2E.

---

## Phase 3: Degraded-state render tests (OB-226)

Driver: tdd → impl (the degraded branches already rendered in the page-level async components; only the props-only views were new, tests went red on the missing module, then the verbatim extraction was done as impl)
Driver why: the props-only views do not exist yet, so each render test fails on its import first and the extraction makes it green with unchanged markup.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`src/app` pages refactored, behaviour unchanged). Pages change → full E2E proves the
markup is unchanged for every existing selector.

### Changes Required:

#### 1. One props-only view per page

**Files**: `src/app/page.tsx` `Dashboard` (metric strip + engine card), `src/app/items/page.tsx` `ItemList` (state
switch), `src/app/items/[id]/page.tsx` (state branch), `src/app/sources/page.tsx` `Sources` (list body),
`src/app/settings/page.tsx` `Settings` (section column); a new sibling module per page (e.g. `dashboard-view.tsx`,
`items-view.tsx`, `sources-view.tsx`, `settings-sections.tsx`; names are the implementer's)

**Intent**: The degraded branches become renderable without `connection()` and cookies, so a test can pin them.

**Contract**: each page keeps its reads, `connection()` and `requireSession()` and passes exactly the computed values
to a synchronous view; the view holds the existing JSX moved verbatim (same elements, classes, texts). A client leaf
whose import chain cannot load under Vitest `environment: "node"` is passed in as `children` instead of imported by the
view.

#### 2. Render tests

**Files**: one `*.test.ts` per view (pattern `src/app/dashboard/usage-card.test.ts`)

**Contract**: dashboard with engine `busy` and `unavailable`: three tiles show „—” with the `PLACEHOLDER` detail and
never `>0<`, the engine card shows the `EngineState` title („Silnik właśnie pracuje” / „Stan jest niedostępny”); items
list `busy`/`unavailable` → `EngineState`, never „Brak materiałów”; item page states → `EngineState`; sources with an
unreadable list → `EngineState kind="unavailable"`, never „Brak źródeł”, and `statesKnown=false` → „Stan źródeł jest
niedostępny”; settings with each section unavailable → „Niedostępne” + `UNAVAILABLE_TEXT`; plus one `ok` row per view
so the test is not vacuous.

### Success Criteria:

#### Automated Verification:

- New render rows written first, red on the missing view, green after the extraction; one `ok` row per view
- Deliberate breaks, each red then restored: (a) render `value={0}` instead of „—” for a busy engine → dashboard row red; (b) let `Sources` fall through to the empty list for an unreadable store → sources row red. Meta-check: both breaks edit the view the page really renders, so the test guards production markup, not a copy
- No behaviour change: `git diff` of each page shows only the moved JSX and the view call; `scripts/ui-literals.test.ts` green
- Gate: lint, typecheck, Vitest = baseline + P1–P2 delta + delta, build, smoke 3100, `pnpm exec playwright test` = 112 passed

#### Manual Verification:

- [reviewer] The extraction moves JSX verbatim (no copy, class or element change) and each degraded row asserts copy plus the absence of „0”/empty-list text

**Implementation Note**: phase commit only on the full local gate incl. E2E.

---

## Phase 4: Thumbnail state and mass-failure report (OB-224)

Driver: tdd
Driver why: the `data-thumb` states, the `thumb` word, the reason regex and the wrapper exclusion are absent and each has a Vitest or wrapper-test home that goes red first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`thumb-image.tsx` client bundle, `src/lib/client-error.ts`, `src/core/portal/client-error.ts`;
all already copied, no `Dockerfile` edit). **`deploy/` changes** (`ai-digest-run.sh`, `engine-line-fixtures.ts`) →
post-ship reinstall.

### Changes Required:

#### 1. Thumbnail state

**File**: `src/components/reading-desk/thumb-image.tsx` `ThumbImage` (+ test)

**Contract**: the `img` carries `data-thumb="ok"` after a real load, `"error"` on `onError` or `naturalWidth === 0`,
`"placeholder"` for YouTube's placeholder; a failed or placeholder image keeps its node with `hidden` (Critical
Implementation Details). Visual unchanged.

#### 2. One counted report

**Files**: `thumb-image.tsx`; `src/lib/client-error.ts` (`CLIENT_ERROR_KINDS` += `thumb`, `THUMB_REASON`,
`reportClientError` picks the regex by kind); `src/core/portal/client-error.ts` (same rule) (+ tests)

**Contract**: per Critical Implementation Details; journal line `portal: client_error kind=thumb route=<pattern>
name=Error digest=none caller=<c> reason=all_failed tag=… build=…`. Server refuses `kind=thumb` with any other reason
and `reason=all_failed` on any other kind.

#### 3. Wrapper exclusion and visibility

**Files**: `deploy/systemd/ai-digest-run.sh` daily counter; `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`;
`deploy/systemd/ai-digest-run.test.ts`

**Contract**: per Critical Implementation Details: `client_owner` excludes owner `thumb` lines, the line ends
` thumb=<n>`, no threshold on it; `portal_errors=unknown` path unchanged.

#### 4. Spec helper and one E2E assertion

**Files**: new helper in `tests/e2e/support/` (e.g. `isErrorReport(request)`: `POST /api/client-error` whose body
`kind` is not `thumb`); the seven specs that read reports switch to it; `tests/e2e/items.spec.ts` new test
`landing-gates: every aborted thumbnail is marked error and one thumb report is sent`

**Contract**: the seven specs keep every selector, text and expected report; the new test routes
`https://i.ytimg.com/**` to `abort()` on the page itself and asserts on `/items` that every `[data-thumb]` is `error`,
none `ok`, the icon shows, and exactly one report `{kind: "thumb", reason: "all_failed"}` (the implementer confirms the
seed puts ≥ 3 video rows on `/items`). Also in this phase (Critical Implementation Details „E2E thumbnails”): the
fixture `tests/e2e/support/test.ts` fulfils the host with a fixed 320×180 SVG; `offline-fixture.spec.ts` asserts that;
`signal-portal.spec.ts` „signal-portal-thumbnail” and `items.spec.ts` „items-thumbnail” replace their `img`
`toHaveCount(0)` with `toBeHidden()` + the `data-thumb` word.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: `data-thumb` states (load, error, placeholder, complete-before-hydration, absent until settled), report once after the 3rd failure with 0 loads, none after a load, none twice, one image re-rendered/re-ref'd several times counts once (two failing images never reach 3); `thumb` accepted only with `all_failed`; wrapper: 6 owner thumb lines → `client_owner=0 … thumb=6`, no `portal-errors` reason; fixture seam row (real `acceptClientError` thumb line matches `thumb`, not counted in `clientOwner - skew - thumb`)
- Privacy row: the report body and the line carry fixed words only (no URL, no video id, no count of rows)
- Deliberate breaks, each red then restored: (a) drop the `thumb` subtraction in the wrapper → wrapper row red (`client_owner=6`); (b) send the report on every failure → once row red; (c) remove the helper from `manual-run.spec.ts` → its poll test red (two reports). Meta-check: (a) runs the real wrapper over real formatter lines, so it proves the shipped exclusion, not the fixture
- shellcheck on `deploy/systemd/ai-digest-run.sh` clean; `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` green (Docker, sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + P1–P3 delta + delta, build, smoke 3100, `pnpm exec playwright test` = 112 + 1 passed, with `signal-portal-thumbnail`, `items-thumbnail` and `offline-fixture` updated in this phase and green

#### Manual Verification:

- [reviewer] No visible change on rows with thumbnails (dashboard watch feature, `/items`); no new sentence; the report cannot carry a URL or id

**Implementation Note**: phase commit only on the full local gate incl. E2E and the two Docker checks. Rollback: the
previous image never sends `thumb`; the previous wrapper would count new-image `thumb` lines as owner errors until the
reinstall (thumb fires once per page load only with ≥ 3 failures; risk noted).

---

## Phase 5: `/` after a deploy (OB-215)

Driver: tdd
Driver why: the `portal_landing=` word and its `prod-verify.sh` classification are absent and `deploy/ops/ad-ops.test.ts` and `scripts/prod-verify.test.ts` drive them red first with stubbed `docker` and `ssh`.
Full e2e in phase gate: no

### Overview

**Engine image affected: no** (`deploy/ops/ad-ops-root`, `scripts/prod-verify.sh`, docs). **`deploy/` changes** →
post-ship reinstall; until then production prints no `portal_landing=` and `prod-verify.sh` notices it.

### Changes Required:

#### 1. `portal_landing=` in `ad-ops-root`

**File**: `deploy/ops/ad-ops-root` `portal_state` (new `portal_landing` beside `portal_ready`); `deploy/ops/ad-ops.test.ts`

**Contract**: per Critical Implementation Details; second fixed-argv `run timeout 15 docker exec "$PORTAL_CONTAINER"
node -e "$landing_js"`; no body or header text printed; `portal_landing=unknown` when no container. The needle pin of
P2 gains `ad-ops-root`. The test's `docker` stub tells the two `node -e` calls apart by their JS string.

#### 2. `prod-verify.sh`

**File**: `scripts/prod-verify.sh`; `scripts/prod-verify.test.ts`

**Contract**: read only when `portal=enabled` and the portal is healthy on the tag (as `portal_ready`): missing line →
notice `prod-verify: portal_landing missing (ad-ops-root not reinstalled yet); landing not checked`, exit unchanged;
`unknown` → notice; `ok` → quiet; `status_<n>|no_marker|shared_cache` → exit 1 (image-attributable, rollback) with
`prod-verify: portal_landing=<w> (the image serves /)` **only when `<want>` ships the needle** *(plan-review F4)*:
the same git rule as the readiness route (`PROD_VERIFY_GIT`), i.e. `git show <want>:src/app/landing/landing-header.tsx`
contains `className="login" href="/login"` (and `<want>:src/proxy.ts` contains `private, no-store`); a `<want>` that
ships neither (any image before `0413cc7`, e.g. a rollback target from before the Signal landing, whose `/` is a 307
to `/login`) → notice `prod-verify: portal_landing=<w> (<want> predates the landing check)`, exit unchanged; `<want>`
unknown locally → the existing exit 5. So the rollback verify of an older sha can never read a false exit 1. Header
comment documents the rule. The landing JS also carries `signal: AbortSignal.timeout(10000)` like `portal_ready`'s,
inside the `timeout 15`.

#### 3. Docs

**Files**: `deploy/README.md` §§ 13 and 16; `AGENTS.md` (`ssh ad-ops status` key list, `prod-verify.sh` rule)

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: `ad-ops-root` words for 200 + exact header + needle (`ok`), `private, no-store, max-age=0` (`shared_cache`), missing needle (`no_marker`), 502 (`status_502`), exec failure/timeout and no container (`unknown`), a hostile JS stdout (`ok; rm`) → `unknown`; `prod-verify.sh`: missing → notice exit 0, `unknown` → notice exit 0, each failing word → exit 1 when `<want>` ships the needle, the same word → notice exit 0 when `<want>` predates it (stubbed `PROD_VERIFY_GIT`), `<want>` unknown → exit 5, `portal=not-enabled` → not read
- Privacy row: no stdout line of `status` carries page text or a header value
- Deliberate breaks, each red then restored: (a) drop the shell re-validation regex → hostile-stdout row red; (b) make `prod-verify.sh` fail on a missing line → missing row red. Meta-check: (b) proves the old-`ad-ops-root` window cannot trigger a rollback
- shellcheck on `ad-ops-root` and `prod-verify.sh` clean; `install-ops.test.sh` container test green (Docker, sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + P1–P4 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] The JS string is fixed argv, the word is computed inside the container, and only fixed words leave it
- [human] Post-ship (orchestrator): reinstall `deploy/` after the verified deploy (runbook § 15), outside Friday 05:00–09:15 Warsaw
- [human] Post-ship: the first `portal_landing=ok` in `ssh ad-ops status` after the reinstall, and the next `prod-verify.sh` run quiet on it

**Implementation Note**: phase commit only on the local gate plus the two Docker checks.

---

## Phase 6: ci-local `e2e` job and seam sweep (OB-219)

Driver: impl
Driver why: the job is shell orchestration whose real proof is running it in Docker; `scripts/ci-local.test.ts` rows cover the wiring.
Full e2e in phase gate: no

### Overview

**Engine image affected: no.** Changes `scripts/ci-local.sh`, new `scripts/ci-local/e2e.sh`, tests and docs; the job
itself runs the anon suite, proven by running it.

### Changes Required:

#### 1. The job

**Files**: new `scripts/ci-local/e2e.sh`; `scripts/ci-local.sh` (`ALL_JOBS=(gate ops-check image e2e)`, `job_e2e`,
usage line, header comment: jobs, limit `e2e 900 s`, no `ci.yml` twin); `scripts/ci-local.test.ts`

**Contract**: `e2e.sh` and `job_e2e` per Critical Implementation Details; `job_e2e` uses
`node:$node_version-bookworm` via `ensure_image` (never `--platform`), `start_runner e2e`, `run_in "$runner" e2e 900`.
The run still posts one `ci-local` status; descriptions read `running: gate ops-check image e2e …` and `gate ops-check
image e2e passed (<N> min)`. Expected job time ≈ 130–160 s (research: 131 s), full run +~2.5 min. Tests: job list in
usage and descriptions, `--jobs e2e` needs `--no-status`, `job_e2e` argv (image, `run_in … e2e 900`), reuse rule
unchanged.

#### 2. Status path proof

**Contract**: `ci-status.sh` reads only `CI_STATUS_CONTEXT`; `grep -rn CI_JOBS .claude/skills/10x-autonomous-run/scripts/`
shows only the `profile.sh` default. Recorded in handoff §3; the profile text (`CI_JOBS`, § 11, `test-stack.md` § E2E)
is Step 5b's (see `change.md` „Profile change:”).

#### 3. Docs, follow-ups, seam sweep

**Files**: `deploy/README.md` § 11 (fourth job, its limit, `--log <sha> e2e`, anon only and why); `AGENTS.md` (`ci-local.sh`
jobs; Playwright line „Not yet a `scripts/ci-local.sh` job” → anon project in job `e2e`); new
`context/changes/landing-gates/follow-ups/review-fixes.md` with F1 (full suite, `Trigger: stream-reports.spec.ts green in
the ci-local e2e container`) and F2 (Caddy-side `/` check, `Trigger: a change that lets the repo name the portal's public
bind or domain`); `change.md` notes updated.

*(plan-review F5)* The same follow-ups file also records the archived follow-ups this change fires: **closed by this
change** — `2026-11-13-owner-login-link` #5 and `2026-11-13-run-and-source-status` #5 („Playwright is not a ci-local
job”: job `e2e`, `--project anon`); **carried to F1** (full suite) — `2026-11-14-manual-run-with-log` #4 (manual-run
specs not in ci-local) and the `2026-11-16-team-summary-share` project-chain entry (`Trigger: E2E becoming a scripts/ci-local.sh job`) (only the full suite runs the chain);
**fired, deferred** — `2026-11-11-observability-fixes` #11 (job bodies from the working checkout: taking them from
the commit's tree needs a per-commit job list, or an older sha fails the new job) and #12 F8 (125/137 re-classified
for every job; wait for the first real one), each with its reason and a new `Trigger:`; `2026-11-22-signal-portal`
„items page needs JavaScript to show its list” (`Trigger: owner word, or the next change to src/app/items/page.tsx`):
fires on Phase 3's extraction but its fix is an owner design choice (`<noscript>` un-hide vs dropping the claim) and
Phase 3 must move JSX verbatim, so it is carried forward unchanged with its trigger. #12 F9 is satisfied by the job
itself: `e2e.sh` starts with `set -euo pipefail` (like `gate.sh`) and `job_e2e` ends in `run_in`, so its rc reaches
`run_job`. The implementer resolves the exact archive folder names with `grep -rn "Trigger:" context/archive/*/follow-ups/`.

### Success Criteria:

#### Automated Verification:

- `scripts/ci-local.test.ts` new rows (job list, descriptions, `job_e2e` argv, `--jobs e2e` without `--no-status` refused) red first on the three-job script, green after
- The job run for real: stage the phase's files by explicit path, then `scripts/ci-local.sh --no-status --jobs e2e "$(git stash create)"` (sandbox disabled) exits 0; `.ci-local/<sha>/summary` has `e2e success <s>` with `<s>` ≤ 300; `scripts/ci-local.sh --log <sha> e2e` shows the pinned Playwright version and `<36 + anon delta> passed`
- Deliberate break, red then restored: the same run on a stash commit where `portal-landing.anon.spec.ts` expects a wrong h1 → exit 1, summary `e2e failure`. Meta-check: proves a red anon spec fails the job and the run, not only the job's own exit
- No `ad-ci-*` container left (`docker ps -a --filter label=ad-ci-local` empty) and no `ad-ci-app:*` image
- Seam-sweep greps: `portal_landing=`, `thumb=`, `kind=thumb`, `e2e` job and `PASS: a valid session skips the landing` each hit `deploy/README.md` or `AGENTS.md` and the file that prints or reads it; the needle literal appears in exactly the files the pin test lists; `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS; `grep -c Trigger: context/changes/landing-gates/follow-ups/review-fixes.md` ≥ 2
- shellcheck on `scripts/ci-local.sh` and `scripts/ci-local/e2e.sh` clean (Docker, sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + P1–P5 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`; the job ran the anon project)

#### Manual Verification:

- [reviewer] Seam sweep: runbook, `AGENTS.md`, script comments, `change.md` and follow-ups match Phases 1–6; no address, host or tailnet name in the diff
- [reviewer] (CI at ship) ci-local on the PR head, one `ci-local` status `success` with description `gate ops-check image e2e passed (<N> min)`: `image` job green with `scripts/image-smoke.sh` `ALL PASSED` (incl. `root 200 landing` on the needle); `ops-check` shellcheck clean and installer test `ALL PASSED`; `e2e` job green with `<36 + anon delta> passed` (`scripts/ci-local.sh --log <40-hex sha> image|ops-check|e2e`)

**Implementation Note**: phase commit only on the local gate plus the real job run. If the e2e job is red for a reason
outside this change (a container-only spec failure in `anon`), stop with `BLOCKED` and the spec name, never widen
retries or skip the spec.

---

## Testing Strategy

### Unit Tests:

- Newsletter markup, fonts vs manifest, needle pin, degraded views, thumb states and report rule, `thumb` word on both
  sides, `ci-local.sh` wiring.

### Integration Tests:

- `scripts/portal-local.test.ts` drives the real smoke script; `deploy/systemd/ai-digest-run.test.ts` runs the real
  wrapper over real formatter lines; `deploy/ops/ad-ops.test.ts` runs the real `ad-ops-root` with a stubbed `docker`;
  `scripts/prod-verify.test.ts`; `install-ops.test.sh` in Docker; the real `e2e` job in Docker; image smoke at
  impl-review and in ci-local.

### Manual Testing Steps:

1. Visual gate of Phase 1 (newsletter, both themes, 1280 and ~400 px).
2. After the deploy and reinstall: `ssh ad-ops status` shows `portal_landing=ok`; the next daily run line ends
   ` thumb=<n>`.

## Performance Considerations

The `e2e` job adds ≈ 2.5 min to a full ci-local run (≈ 9 → ≈ 11.5 min) and downloads chromium (~150 MB) per run;
`ad-ops status` gains one bounded (`timeout 15`) loopback GET.

## Migration Notes

None on any track. New image + old wrapper: `thumb` lines counted as owner errors until the reinstall; old image + new
wrapper: no `thumb` lines, counts unchanged; new `prod-verify.sh` + old `ad-ops-root`: missing-line notice.

## References

- Research: `context/changes/landing-gates/research.md`; identity: `context/changes/landing-gates/change.md`
- Audit (11-23n) named in the Overview
- Format example: `context/archive/2026-11-23-portal-error-alarms/plan.md`
- Precedents: `scripts/ci-local/gate.sh`, `src/app/dashboard/usage-card.test.ts`, `deploy/engine-line-fixtures.ts`,
  `deploy/ops/ad-ops-root` `portal_ready`
- No `context/foundation/lessons.md` exists (checked); the run's binding lesson (Dockerfile copies follow the build;
  impl-review builds the image) applied: no phase adds an uncopied import (`src/lib`, `src/core`, `src/app`,
  `src/components` are copied), each phase names its image impact, and impl-review builds the image.

## Open Risks & Assumptions

- The thumb report counts against the server's owner cap (60 per 10 min); an owner offline through 60 page loads in
  10 minutes would get a `client_error=capped caller=owner` line, which the daily counter thresholds at 1. Accepted:
  one report per page load, and the `thumb=` count explains it.
- The `e2e` job downloads browsers and apt packages on every run; a registry or apt outage fails the job (exit 1 of a job,
  not infrastructure 3). Accepted; a cached runner image is the remedy if it happens.
- The runner is arm64 on the Mac (as the gate's); production is amd64. The image job keeps the amd64 coverage.
- Container-only flakiness in `anon` is unobserved (36 passed once); `retries: 2` under `CI` absorbs a flake.

## Known risks (plan-review)

- F3 fix changes the E2E environment: thumbnails now „load” (fixed SVG) in every spec that does not route the host
  itself. A future spec that needs the failure path must abort the host on its page (as the thumb test and
  „signal-portal-thumbnail” do); `support/test.ts` says so.
- `e2e` job failure artefacts (traces, HTML report) die with the runner; the `list` output in `.ci-local/<sha>/e2e.log`
  names the red spec, reproduction is local (plan-review F6).

## Autonomous decisions

- **OB-219 route (b)**: `node:<.nvmrc>-bookworm` + `playwright install --with-deps chromium` from the lockfile pin,
  `--project anon`, limit 900 s. Rejected: pinned Playwright image (Node 26, no corepack, measured); full suite (red on
  `stream-reports.spec.ts` in the container). Would change: a Playwright image with Node 22 + corepack, or F1's trigger.
- **Job order: `e2e` appended last** in `ALL_JOBS`. Rejected: right after `gate` (fail-fast saves little: jobs run each
  to the end). Would change: the owner wanting the cheaper e2e failure before the 5-minute image build.
- **No `ci.yml` twin.** Would change: Actions minutes returning and the owner wanting dispatch parity.
- **OB-214: session branch in the gate smoke only; image smoke gets the needle and a precise comment.** Rejected: a
  second container writing a session into the bind-mounted `portal.db` while the portal holds it (cross-container SQLite
  on Docker Desktop file sharing). The CI `e2e` job's `setup` login proves the signed-in branch in a container. Would
  change: a flaky-free way to make the session before the portal starts that keeps the bogus-cookie `portal.db` proof.
- **Session made by tsx before the server starts** (no concurrent writer). Would change: none expected.
- **OB-224: `img` kept with `hidden` and `data-thumb`** instead of lifting state to `ItemThumb` (no new client boundary
  in a server component). Threshold 3 failures with 0 loads, once per page load. Would change: owner wanting a visible
  notice (then a DESIGN-GAP sentence).
- **`thumb=` appended to the daily counter line, never thresholded.** Why: makes a mass failure visible in `ssh ad-ops
  runs` without alarming the owner's own outage. Would change: a parser of the line found with an end anchor.
- **One E2E helper for report specs** instead of a test-only flag that suppresses thumb reports (a flag would be a new
  E2E-only path in product code). Would change: none.
- **OB-226: render tests of extracted views; preview pane left out; no E2E** (one shared engine root). Would change:
  an extraction that cannot keep markup verbatim.
- **OB-215: failing words exit 1 (rollback)**, missing/unknown notice. Why: the loopback GET sees only the image's own
  answer. Would change: evidence of a host-side cause visible inside the container.
- **Phase drivers** tdd/impl/tdd/tdd/tdd/impl, Full e2e yes/yes/yes/yes/no/no; seam sweep in P6 (last impl/tdd).
  Research's 6-phase cut kept.
- **Profile/test-stack edits deferred to Step 5b** (orchestrator decision), recorded in `change.md`.
- Skill's interactive steps (complexity, questions, phase approval, clipboard, brief review) skipped: unattended run;
  answers from research, `change.md`, the handoff and the step prompt. Roadmap untouched (non-roadmap change).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Landing newsletter and font manifest (OB-217, OB-218 test half)

#### Automated

- [x] 1.1 New rows (newsletter no form/name/submit and the space before the br, fonts in manifest and on disk, non-empty parse, landing-css sibling and @font-face/@property guards) written first, seen red, green after — bdd1799
- [x] 1.2 Deliberate breaks: name="email" back, missing woff2 in fonts.css — each red then restored, meta-check recorded — bdd1799
- [x] 1.3 landing-imports, landing-css and ui-literals tests green, no new exception — bdd1799
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, Playwright 112 passed — bdd1799

#### Manual

- [x] 1.5 [visual] Landing newsletter section identical to main, light and dark, 1280 and ~400 px — 791d1e2 (reviews/visual-review.md)

### Phase 2: Exact smokes, session branch and the anon spec (OB-213, OB-214, OB-216, OB-218 smoke half)

#### Automated

- [x] 2.1 portal-local.test.ts new rows (needle-only fixture, max-age header, HEAD header, session env, token never printed, reused → SKIP) and needle pin row green — 3da16cb
- [x] 2.2 portal-local.sh smoke 3100 prints PASS font 200, bogus session gets the landing, valid session skips the landing, portal-local ok; port free, temp root removed — 3da16cb
- [x] 2.3 Deliberate breaks: href="/login/", ~~max-age=0 on the rewrite~~, proxy ignoring the cookie — each red then restored, meta-check recorded *(impl-review note: break (b) premise wrong on the host — the standalone build serves Next's own `private, no-cache, no-store, max-age=0, must-revalidate` whatever the proxy sets; re-run in review: proxy line removed and a `next.config.ts` `headers()` `public, max-age=60` for `/` both left the smoke green. The production image serves the proxy's `private, no-store` (review: `ad-ops-root` JS in a container of the built image → `ok`, HEAD the same). Both values pass the token rule, which is proven by the fixture rows of `portal-local.test.ts` (`public`, `s-maxage`, `max-age>0`, missing `private`/`no-store`, HEAD without header); (a) and (c) red against the product)* — 3da16cb, review
- [x] 2.4 bash -n on both smokes; shellcheck clean (Docker, sandbox disabled) — 3da16cb
- [x] 2.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, Playwright 112 passed — 3da16cb

#### Manual

- [x] 2.6 [reviewer] Smoke session uses test values only (temp root, loopback URL, generated session; no SMTP host, no secret, no data/; token never printed) — review (the vacuous `portal.db` presence check removed)
- [x] 2.7 [reviewer] impl-review image build + image-smoke ALL PASSED with root 200 landing on the needle — review (`PASS: portal / renders the landing`, `ALL PASSED`, build id 6cbd1d76d4ca)

### Phase 3: Degraded-state render tests (OB-226)

#### Automated

- [x] 3.1 New render rows red on the missing view, green after the extraction; one ok row per view — df3f12c
- [x] 3.2 Deliberate breaks: 0 instead of „—”, unreadable store falling to the empty list — each red then restored, meta-check recorded — df3f12c
- [x] 3.3 No behaviour change: page diffs only move JSX; ui-literals green — df3f12c
- [x] 3.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, Playwright 112 passed — df3f12c

#### Manual

- [x] 3.5 [reviewer] Extraction moves JSX verbatim; degraded rows assert copy and the absence of 0/empty-list text — review

### Phase 4: Thumbnail state and mass-failure report (OB-224)

#### Automated

- [x] 4.1 New rows (data-thumb states incl. absent until settled, report once after 3 failures with 0 loads, one image counted once, thumb only with all_failed, wrapper thumb excluded and thumb= on the line, fixture seam row) written first, seen red, green after — 9b46d89
- [x] 4.2 Privacy row: fixed words only in the report and the line — 9b46d89
- [x] 4.3 Deliberate breaks: thumb subtraction dropped, report on every failure, ~~helper removed from manual-run.spec.ts~~ — each red then restored, meta-check recorded *(impl-review note: break (c) premise wrong — since this phase's fixture fulfils `i.ytimg.com`, no thumb report is sent in `manual-run.spec.ts`, so the helper is a second guard only and its removal stays green (follow-up F4); (a) and (b) re-run red in review)* — 9b46d89, review
- [x] 4.4 shellcheck on the wrapper clean; install-ops.test.sh container test green (Docker, sandbox disabled) — 9b46d89
- [x] 4.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, Playwright 112 + 1 passed (signal-portal-thumbnail, items-thumbnail, offline-fixture updated and green) — 9b46d89

#### Manual

- [x] 4.6 [reviewer] No visible change on rows with thumbnails; no new sentence; the report cannot carry a URL or id — review

### Phase 5: `/` after a deploy (OB-215)

#### Automated

- [x] 5.1 New rows (ad-ops-root ok, shared_cache, no_marker, status_502, unknown for exec failure/timeout/no container/hostile stdout; prod-verify missing and unknown notice, failing words exit 1 only when the sha ships the needle else notice, unknown sha exit 5, not-enabled not read) written first, seen red, green after — 3b9545a
- [x] 5.2 Privacy row: no status line carries page text or a header value — 3b9545a
- [x] 5.3 Deliberate breaks: shell re-validation dropped, prod-verify failing on a missing line — each red then restored, meta-check recorded — 3b9545a
- [x] 5.4 shellcheck on ad-ops-root and prod-verify.sh clean; install-ops.test.sh container test green (Docker, sandbox disabled) — 3b9545a
- [x] 5.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 3b9545a

#### Manual

- [x] 5.6 [reviewer] Fixed-argv JS, word computed inside the container, only fixed words leave it — review (the JS run in a container of the built image printed `ok`)
- [x] 5.7 [human] Post-ship: reinstall deploy/ after the verified deploy (orchestrator, runbook § 15), outside Friday 05:00–09:15 Warsaw — 2026-11-24: zrobione (deploy/ przeinstalowany; ssh ad-ops runs 04:01Z: run: mode=daily backup_ok=1h, portal_errors=0, alert=no)
- [x] 5.8 [human] Post-ship: first portal_landing=ok in ssh ad-ops status after the reinstall, next prod-verify quiet on it — 2026-11-24: ssh ad-ops status portal_landing=ok na d80fa8f; prod-verify d80fa8f exit 0

### Phase 6: ci-local `e2e` job and seam sweep (OB-219)

#### Automated

- [x] 6.1 ci-local.test.ts new rows (job list, descriptions, job_e2e argv, --jobs e2e without --no-status refused) red first, green after — 92fde8c
- [x] 6.2 Real job run: ci-local.sh --no-status --jobs e2e on a stash commit exits 0, summary e2e success ≤ 300 s, --log e2e shows the Playwright pin and the anon passed count — 92fde8c
- [x] 6.3 Deliberate break: wrong h1 in portal-landing.anon.spec.ts → exit 1, summary e2e failure; restored, meta-check recorded — 92fde8c
- [x] 6.4 No ad-ci container or ad-ci-app image left — 92fde8c
- [x] 6.5 Seam-sweep greps: new words in README/AGENTS.md and their printing/reading file; needle literal only where the pin lists; validate-rule-files.sh PASS; ≥ 2 Trigger: lines in follow-ups — 92fde8c
- [x] 6.6 shellcheck on ci-local.sh and e2e.sh clean (Docker, sandbox disabled) — 92fde8c
- [x] 6.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 92fde8c

#### Manual

- [x] 6.8 [reviewer] Seam sweep: runbook, AGENTS.md, comments, change.md and follow-ups match Phases 1–6; no address, host or tailnet name — review (README `unknown` note and the AGENTS.md thumb wording corrected)
- [x] 6.9 [reviewer] (CI at ship) ci-local status success „gate ops-check image e2e passed”: image ALL PASSED with root 200 landing, ops-check shellcheck clean and installer ALL PASSED, e2e anon passed count (--log image|ops-check|e2e) — CI ci-local@9a8f73b (image ALL PASSED + PASS portal renders the landing; ops-check shellcheck 22 files + installer ALL PASSED; e2e 36 passed 48.5s)

---
date: 2026-11-24T02:11:13+01:00
researcher: Claude (autonomous run 2026-11-23-audit-fixes-2, research step)
git_commit: f872687c2c318b21a28274b0e19b3bf0be1fce00
branch: feat/landing-gates
repository: ai-digest
topic: "landing-gates: smoke and CI gates for the landing and the portal (OB-213…OB-219, OB-224, OB-226 of the 11-23n audit)"
tags: [research, ci-local, playwright, image-smoke, portal-local, ad-ops-root, prod-verify, landing, degraded-states]
status: complete
last_updated: 2026-11-24
last_updated_by: Claude (autonomous research step)
---

# Research: landing-gates

**Date**: 2026-11-24T02:11:13+01:00 · **Git Commit**: `f872687` (tree = `main` `b78b981` + the change identity) ·
**Branch**: `feat/landing-gates` · **Repository**: ai-digest

Every finding id is from the night report `context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md`
and is cited as „(11-23n)”. Anchors are file + symbol (run contract: never line numbers). No product code was written;
the only executed work was two throwaway Docker measurements (below), both containers removed.

## Research Question

From `change.md`: how to close the nine in-scope findings, with these unknowns to settle before planning —
OB-219 (measure the lightest Playwright route inside ci-local's Docker model, with times), OB-214 (what really opens
`portal.db` in the smokes and how a smoke reaches `hasSession` with a valid config and no real SMTP or secret), OB-215
(how `ad-ops-root` can GET `/` on the loopback and the word set; `prod-verify.sh` tolerance of an old `ad-ops-root`),
OB-224/OB-226 (what exists for degraded rendering, the cheapest test level, a visible mass-thumbnail failure without new
copy), and the phase shape.

## Summary

1. **OB-219 (11-23n) — measured.** The pinned `mcr.microsoft.com/playwright:v1.65.0-noble` image (2.54 GB, arm64 here)
   bundles **Node v26.13.1 and no `corepack`**: `corepack enable` and `pnpm` both exit 127, and Node 26 ≠ `.nvmrc` `22`.
   Route (a) of `change.md` is therefore rejected. Route (b) — the gate's own `node:22-bookworm` plus
   `pnpm exec playwright install --with-deps chromium` in the job — **measured green for `--project anon`: 36 passed; whole job ≈ 131 s** (install 25 s + browsers 46 s + build 30 s + anon 30 s), Node v22 as `.nvmrc`, `better-sqlite3` loads (the `engine-seed` project, which opens the engine database through it, passed). The full suite in the same container took 157 s but was **red**: 79 passed, 1 failed (`tests/e2e/stream-reports.spec.ts` „a chat stream that ends without an end frame reports stream cut”, `page.waitForRequest` timeout on all 3 tries), 32 did not run (the dependent `share`/`settings`/`usage`/`manual` projects). Recommendation: a fourth ci-local job
   `e2e` in `node:<.nvmrc>-bookworm` with a job body `scripts/ci-local/e2e.sh`, running `--project anon` only (the full suite joins when `stream-reports.spec.ts` is green in the container: a follow-up with that trigger).
2. **OB-214 (11-23n) — partly stale.** `src/proxy.ts` `proxy` gates the cookie on `readSessionConfig`
   (`src/core/portal/config.ts`), which needs only `AI_DIGEST_ROOT` and a loopback/https `PORTAL_PUBLIC_URL` — not the
   SMTP/login names. The image sets `AI_DIGEST_ROOT=/srv/ai-digest` and `scripts/image-smoke.sh` passes
   `PORTAL_PUBLIC_URL=http://127.0.0.1:3000`, so in the **image smoke** `cfg.ok` is true, the bogus cookie *is* read,
   `hasSession` → `open` → `openPortalDb` creates and migrates `portal.db`; that is why the readiness line seen before
   the request says `db=ok version=0/1` (`probeDatabase` of an absent file) and the later read asserts `user_version 1`.
   The image-smoke comment is accurate; the `config=invalid` in its readiness line is the *login* config
   (`readPortalConfig`). The gap that holds: **`scripts/portal-local.sh smoke` unsets `AI_DIGEST_ROOT` and
   `PORTAL_PUBLIC_URL`** (comment „no portal.db is opened”), so the gate smoke never reaches `hasSession`; and **no smoke
   proves the signed-in branch** (a valid session → not the landing). Both are closable with test values only.
3. **OB-215 (11-23n)** — a second fixed-argv `docker exec "$PORTAL_CONTAINER" node -e …` in `deploy/ops/ad-ops-root`
   `portal_state`, beside `portal_ready`, that computes the word *inside* the JS (no body leaves the container):
   `portal_landing=ok|status_<n>|no_marker|shared_cache|unknown`. `scripts/prod-verify.sh` reads it like
   `portal_ready`: missing line → notice (old `ad-ops-root`), `unknown` → notice, the other three → exit 1. Needs the
   `deploy/` reinstall after the deploy (runbook § 15), never Friday 05:00–09:15 Warsaw.
4. **OB-226 (11-23n)** — the page-level degraded branches named by the audit (the `RunSummary` component and the client `preview-pane.tsx` excepted) sit inline in an async page component that first
   awaits `connection()` and `requireSession()` (`src/app/page.tsx` `Dashboard`, `src/app/items/page.tsx` `ItemList`,
   `src/app/sources/page.tsx` `Sources`, `src/app/settings/page.tsx` `Settings`). The cheapest stable level is a
   **Vitest `renderToStaticMarkup` render test** (pattern: `src/app/dashboard/usage-card.test.ts`) of a small extracted
   props-only view per page; an E2E needs a second engine root (the suite has one shared root), so it is rejected.
5. **OB-224 (11-23n)** — `data-thumb="ok|error|placeholder"` on the thumbnail box is free; making a *mass* failure
   visible without copy means one counted client report per page (a new `kind` word in `src/lib/client-error.ts`
   `CLIENT_ERROR_KINDS`) that the wrapper's owner `client_error` alarm count must exclude
   (`deploy/systemd/ai-digest-run.sh` greps owner `client_error` lines) — otherwise the owner's own network outage
   alarms. Recommended: the attribute plus the report, with the wrapper exclusion in the same phase.
6. **Phases (proposal, below):** 6 coarse phases; the ci-local `e2e` job (phase 6) last, because it changes the gate (`CI_JOBS`).

## Detailed Findings

### OB-219 (11-23n) — Playwright inside ci-local

**ci-local's job model** (`scripts/ci-local.sh`): `ALL_JOBS=(gate ops-check image)`; `run_job` writes
`<job> success|failure <seconds>` into `.ci-local/<sha>/summary` and the job log into `.ci-local/<sha>/<job>.log`;
`start_runner <job> <image>` starts an idle labelled container (`--label ad-ci-local`, `-e CI=true`,
`-e COREPACK_ENABLE_DOWNLOAD_PROMPT=0`) and copies the commit tree into `/work`; `run_in <container> <script> <seconds>`
copies `scripts/ci-local/<script>.sh` in and runs it under an in-container `timeout`; `job_gate` uses
`node:$node_version-bookworm` (from `.nvmrc`) with `run_in "$runner" gate 1350`. `ensure_image` pulls only when absent
and never with `--platform`. A new job is therefore: `job_e2e` + `scripts/ci-local/e2e.sh` + `ALL_JOBS+=(e2e)`; the
cleanup sweep (label `ad-ci-local`) already covers its container. `--no-status --jobs e2e` runs it alone and writes its
log under `.ci-local/<sha>/e2e.log`.

Recent recorded durations (`.ci-local/*/summary`, newest six full runs): gate 86–108 s, ops-check 32–35 s, image
302–334 s on success.

**Measurement 1 — route (a), the pinned Playwright image** (throwaway container `ad-research-e2e`, removed):

| Fact | Observed |
|---|---|
| `docker pull mcr.microsoft.com/playwright:v1.65.0-noble` | 122 s, image size 2 541 621 169 B (≈2.54 GB), arm64 |
| `node --version` | `v26.13.1` (`.nvmrc` is `22`) |
| `corepack enable` / `pnpm install --frozen-lockfile` | exit 127 both (no corepack in Node 26, no pnpm) |

Verdict: **rejected** — Node major differs from `.nvmrc`, so `better-sqlite3` and the build would be tested on a Node
production never runs, and pnpm would have to be installed by hand. (The image was removed after the measurement.)

**Measurement 2 — route (b), `node:22-bookworm` (the gate image, 1.13 GB, already local) + per-run browser install**
(throwaway container `ad-research-e2e2`, removed; tree = `git archive HEAD`, `CI=1` for the tests):

| Step (in the container) | Wall clock | Result |
|---|---|---|
| `node --version` / arch | — | `v22.23.4` (matches `.nvmrc` 22), aarch64 on this Mac (the gate image; the VPS is amd64, the gate never was) |
| `corepack enable` | 0 s | ok |
| `pnpm install --frozen-lockfile` | 25 s | ok (native `better-sqlite3` installed; it loads: `engine-seed` passed) |
| `pnpm exec playwright install --with-deps chromium` | 46 s | ok: apt deps + Chrome for Testing 158.0.8127.18 (`chromium-1254`) + ffmpeg into `/root/.cache/ms-playwright` |
| `pnpm build` | 30 s | ok |
| `CI=1 pnpm exec playwright test --project anon` | 30 s (Playwright: „36 passed (28.5s)”) | **green**: 36 passed (engine-seed + setup + anon specs) |
| `CI=1 pnpm exec playwright test` (full) | 157 s (Playwright „2.6m”) | **red**: 79 passed, 1 failed (`stream-reports.spec.ts`, 3 tries), 32 did not run |
| whole job (all of the above) | 289 s | — |

Totals: 79 + 1 + 32 = 112, the baseline's E2E count on the host (`agent-contract.md` baseline line „e2e OK 112 passed”), so
the container saw the same suite. The failure is container/CI-specific as far as observed (host baseline green);
its cause was not investigated (the container was removed; inference candidates: timing of `route.fulfill` in Linux
Chromium or the report path under `CI` — open). **Job estimate for `anon` only**: ≈ 25 + 46 + ~60 s (the `webServer`
runs `pnpm build` itself, so the job body should not build first) ≈ **2–2.5 min**, i.e. +~2 min on a full run
(today gate ~100 s + ops-check ~33 s + image ~320 s). A job `timeout` of 900 s leaves a ≥ 6× margin. Browsers are
downloaded on every run (network on, as the gate's `pnpm install` already needs); a cached derived runner image
(`FROM node:22-bookworm` + `playwright install --with-deps chromium`, tagged per Playwright version) would save the
46 s — optional, not needed for the time budget (its size was not measured: the `docker commit` of the measurement container hung and was killed; base `node:22-bookworm` is 1 130 817 953 B ≈ 1.13 GB).

**Why `--project anon` is not small:** `playwright.config.ts` makes `anon` depend on `setup`, which depends on
`engine-seed`; `webServer` starts the SMTP sink (`tests/e2e/support/smtp-sink.ts`) and runs
`pnpm build && scripts/portal-local.sh serve <port>` itself (so the job's own `pnpm build` is paid again inside the
`webServer` unless the job skips its own build). With `CI` set: `workers: 1`, `retries: 2`, `forbidOnly`,
`reuseExistingServer: false`. Inside the runner container 3102/3103 are the container's own loopback ports; no `-p`.

**Twin in `.github/workflows/ci.yml`:** not needed — the workflow is dispatch-only and has one job `gate`; the plan
may add none and say so (a twin would spend Actions minutes the project does not have).

### OB-214 (11-23n) — what opens `portal.db`, and a valid config for the smokes

- `src/proxy.ts` `proxy`: `cfg = readSessionConfig(process.env)`; `token = cfg.ok ? cookie(sessionCookieName(secure)) : ""`;
  `signedIn = token !== "" && hasSession(process.env, token)`.
- `src/core/portal/config.ts` `readSessionConfig`: problems are only `AI_DIGEST_ROOT` (unset/blank) and
  `PORTAL_PUBLIC_URL` (`parsePublicUrl`: `https://…` or loopback `http://127.0.0.1|localhost`, path `/`). Cookie name
  `ai_digest_session` for http, `__Host-ai_digest_session` for https (`sessionCookieName`).
- `src/core/portal/login.ts` `hasSession` → `open` → `openPortalDb` (`src/core/db/portal-auth.ts`, `openDatabase` with
  `portalMigrationsDir`: creates and migrates the file) → `findSession`. `openPortalDb`'s only non-test caller is `open`
  in `login.ts` (grep over `src/`); `probePortalDb` (readiness, `src/core/portal/readiness.ts`) is side-effect free and
  answers `version 0` for an absent file (`src/core/db/open.ts` `probeDatabase`).
- **Image smoke** (`scripts/image-smoke.sh`, portal block): portal started with `-e PORTAL_PUBLIC_URL=http://127.0.0.1:3000`,
  image env `AI_DIGEST_ROOT=/srv/ai-digest`, state dir mounted at `/srv/ai-digest/data/portal` → session config ok →
  the `client_js` request `GET /` with `cookie: ai_digest_session=bogus` runs `hasSession` and creates `portal.db`;
  the readiness assertion expects `db=ok version=0/1` (probed before that request) and the `uv_js` read then requires
  `user_version 1`. So the image smoke **does** reach `hasSession` and the header comment („bogus session cookie, which
  makes the proxy open portal.db”) is true. Inference: the audit read `config=invalid` (the login config of
  `readPortalConfig`) as the session config. What the image smoke does not prove: the `signedIn === true` branch.
- **Gate smoke** (`scripts/portal-local.sh smoke`): starts the server with `env -u AI_DIGEST_ROOT … -u PORTAL_PUBLIC_URL`
  and the comment „Readiness must answer db=not_configured here: no root and no portal/mail variables, so no portal.db
  is opened”; no cookie is sent. So here `hasSession` never runs — the part of OB-214 that holds.

**Approach (test values only, no SMTP host, no secret):**
- `portal-local.sh smoke`: give the server `AI_DIGEST_ROOT=<mktemp -d under the script's temp dir>` and
  `PORTAL_PUBLIC_URL=http://127.0.0.1:<port>` (still no `SMTP_*`/`PORTAL_LOGIN_EMAIL`/`MAIL_*`, so readiness stays
  `503 ready=no config=invalid problems=…` and the smoke's readiness check keeps holding; the `db=` word changes from
  `not_configured` to `ok version=0/1`). Then (1) `GET /` with `Cookie: ai_digest_session=bogus` → still the landing,
  and `<root>/data/portal/portal.db` exists afterwards; (2) optionally a real session: create one with
  `node_modules/.bin/tsx` calling `openPortalDb` + `issueLoginToken` + `consumeLoginToken` on that temp root (exports of
  `src/core/db/portal-auth.ts`), then `GET /` with that cookie → 200 and **not** the landing (e.g. no
  `href="/login"` header link / the dashboard's `Przegląd` h1), proving `signedIn === true`. The engine root is empty,
  so the dashboard renders its degraded/empty state — still 200. The `serve` mode (E2E) is untouched.
- `image-smoke.sh`: keep the bogus-cookie request; add the same valid-session request (tsx is in the image: the script
  already runs `node --import tsx` and `node_modules/.bin/tsx` in it) against the mounted `$pstate`, asserting a 200
  that is not the landing; correct the comment to name `hasSession` → `openPortalDb` and the session config
  (`AI_DIGEST_ROOT` + `PORTAL_PUBLIC_URL`, not the login config).
- Tests: `scripts/portal-local.test.ts` drives the script against a fake HTTP server (`res.writeHead(200,
  {"Cache-Control": "private, no-store"}).end("<a>Zaloguj</a>")`); it gains the session branch and the tightened
  fixture of OB-213.

### OB-213 / OB-216 / OB-218 (11-23n) — smoke assertions

- Header link markup: `src/app/landing/landing-header.tsx` renders `<a className="login" href="/login"><span>Zaloguj</span> …`
  (its comment: the smokes read `>Zaloguj<`). An exact match is `<a class="login" href="/login"><span>Zaloguj</span>`
  in the server HTML; the landing h1 is „Mniej szumu. Więcej konkretów.” (asserted by
  `tests/e2e/portal-landing.anon.spec.ts`). Today `portal-local.sh` checks `*">Zaloguj<"*` and image-smoke
  `includes(">Zaloguj<")`.
- Cache-Control: `src/proxy.ts` sets exactly `private, no-store` on the landing rewrite; `portal-local.sh`
  (`cache_control`) and `portal-landing.anon.spec.ts` (HEAD test, `not.toMatch(/public|s-maxage/)`) only reject shared
  directives. Exact equality on GET and HEAD is a direct tightening (the spec change keeps every existing selector).
- Fonts: `src/app/fonts.css` names 8 `url("/fonts/<file>.woff2")`; `public/fonts/manifest.json` lists `file` entries and
  the 8 files exist in `public/fonts/`. No test compares them. The proxy matcher (`src/proxy.ts` `config.matcher`)
  skips `fonts/`, so a font GET needs no session. A Vitest test (beside `scripts/ui-literals.test.ts` or in
  `src/app/`) and one `curl -fsS` of the first `fonts.css` URL in `portal-local.sh` (the standalone `prepare` copies
  `public/`) close it; the image copies `public/` already (`Dockerfile`: `COPY public ./public` in the build
  stage, `COPY --from=portal-build /app/public /app/portal/public`); no Dockerfile change planned, so the conditional follow-up F9 does not fire).

### OB-217 (11-23n) — newsletter without `<form>`

- `src/app/landing/newsletter.tsx` `Newsletter`: `<form>` → `<fieldset disabled>` with `name="email"`, `name="consent"`,
  a `type="submit"` button, and the „Wkrótce — …” note.
- CSS that targets the element: `src/app/landing/landing.css` rules `.signal-landing form label` and
  `.signal-landing form .email-row` (plus `fieldset` / `fieldset:disabled label` rules that stay valid). Replacing
  `<form>` with a `<div className="…">` needs those two selectors retargeted to a class (else the layout changes —
  visual gate at 1280/400, both themes).
- `tests/e2e/signal-landing.anon.spec.ts` („the newsletter form is disabled, says wkrótce and sends nothing”) selects by
  label, role and text only (`getByLabel("Twój adres e-mail")`, `getByRole("checkbox")`,
  `getByRole("button", {name: /Zapisz mnie/})`, `getByText(/Wkrótce — …/)`): no `<form>` needed; the fieldset keeps the
  controls disabled. The button becomes `type="button"` (outside a form `submit` is inert, but `button` states intent).
- Render test: `src/app/landing/error.test.ts` already renders a landing module in Vitest; a `newsletter.test.ts` with
  `renderToStaticMarkup(createElement(Newsletter))` asserting no `<form` and no ` name=` fits.
  `src/app/landing/landing-imports.test.ts` is unaffected (no new import).

### OB-215 (11-23n) — `/` after a deploy

- `deploy/ops/ad-ops-root` `portal_state` prints `portal=`, `portal_active=`, `portal_tag=`, then (when a container
  exists) calls `portal_ready`, which runs `run timeout 15 docker exec "$PORTAL_CONTAINER" node -e "$js"` with a fixed JS
  string fetching `http://127.0.0.1:3000/api/health/ready` and printing `http=<status>` first; every value printed is
  picked from a fixed set. `deploy/ops/ad-ops` passes `status` lines through unfiltered (no key allowlist found in it).
- Same mechanism for `/`: a second fixed JS string, `fetch("http://127.0.0.1:3000/", {redirect: "manual"})` (no cookie →
  the landing rewrite), that prints **one word** computed in JS: `ok` (200, `cache-control` exactly `private, no-store`,
  body contains the exact header anchor of OB-213), `status_<n>` (any other 3-digit status), `shared_cache` (200 but
  the header is not exactly `private, no-store`), `no_marker` (200, header ok, anchor missing), and the shell maps
  anything else / no container / timeout to `unknown`. The shell re-validates the word with a regex
  (`^(ok|no_marker|shared_cache|unknown|status_[0-9]{3})$`, else `unknown`). No body or header text leaves the
  container. Print `portal_landing=` after `portal_share_db=` (append-only order, as the chat keys were).
- Limitation (stated for the plan): the loopback request inside the container cannot see a Caddy-side fault (site file,
  bind); OB-215's „broken rewrite behind Caddy” is covered only for the portal's own answer. A host-side request through
  Caddy would need the domain or bind on the server, which the repo never names — out of scope.
- `scripts/prod-verify.sh`: model on its `portal_ready` block (missing line → „ad-ops-root not reinstalled yet” notice,
  exit unchanged). Proposed: missing → notice; `unknown` → notice; `ok` → quiet; `status_<n>|no_marker|shared_cache` →
  exit 1 (image-attributable, rollback), checked only when `portal=enabled` and the portal is healthy on the tag. Tests:
  `scripts/prod-verify.test.ts` and `deploy/ops/ad-ops.test.ts` (stub `docker` per argv; the readiness stub must tell
  the two `node -e` calls apart by their JS string). Runbook `deploy/README.md` §§ 13/16 and the AGENTS.md
  `ssh ad-ops status` key list name the new key.
- Ordering: the new `prod-verify.sh` ships in the repo (used locally) before the server's `ad-ops-root` is reinstalled,
  so the missing-key notice is mandatory; reinstall after the verified deploy, never in the Friday window.

### OB-226 (11-23n) — degraded-state rendering

| View | Degraded branch (symbol) | Copy | Today's test |
|---|---|---|---|
| `/` | `src/app/page.tsx` `Dashboard`: `engine.state !== "ok"` → `StatTile value="—" detail={PLACEHOLDER[state]} muted` (three tiles incl. `LastDigestTile`, `SourcesTile`) and `<Card><EngineState kind=…/></Card>`; `src/app/dashboard/run-summary.tsx` `RunSummary` → `EngineState` for `runs.state` busy/unavailable | „—”, „Silnik pracuje” / „Niedostępne”, `EngineState` titles | none |
| `/items` | `src/app/items/page.tsx` `ItemList`: `list.state !== "ok"` → `EngineState`; `no_items` → „Brak materiałów” | as above | none |
| `/items/[id]` | `src/app/items/[id]/page.tsx` → `EngineState kind={result.state}` | as above | none |
| `/sources` | `src/app/sources/page.tsx` `Sources`: `"state" in list` → `EngineState kind="unavailable"`; `!list.statesKnown` → „Stan źródeł jest niedostępny: …” | DESIGN-GAP 10 copy | none |
| `/settings` | `src/app/settings/page.tsx` `Settings` → local `Unavailable` (`EmptyState` „Niedostępne” + `UNAVAILABLE_TEXT`) per section; props from `settings-props.ts` (tested: `settings-props.test.ts`) | „Niedostępne” | props only, not the render |
| preview | `src/app/settings/preview-pane.tsx` empty text „Brak materiałów z gotowym tekstem. …” (client leaf) | as given | none |

- `src/components/reading-desk/engine-state.tsx` `EngineState` is a pure component (two `EmptyState`s).
- Render tests exist in Vitest under `environment: "node"` with `createElement` + `renderToStaticMarkup` in `*.test.ts`
  files (`vitest.config.ts` includes only `*.test.ts`): `src/app/dashboard/usage-card.test.ts`,
  `src/app/items/[id]/summary-view.test.ts`, `src/app/items/[id]/chat/usage-meter.test.ts`, `src/app/landing/error.test.ts`.
- The page components are async and await `connection()` and `requireSession()` (cookies), so they cannot be rendered by
  `renderToStaticMarkup`. Cheapest route: extract one props-only, synchronous view per page (e.g. the body of `Sources`
  as `SourcesBody({ list })`, the section column of `Settings` as `SettingsSections({ view })`, the metric strip + engine
  card of `Dashboard`, the `ItemList` state switch) and render it with a degraded props object, asserting the degraded
  copy and the absence of „0” / „Brak źródeł” / „Brak materiałów” where the state is unknown. Client leaves inside
  (forms, `ManualRun`) render on the server without effects, as `usage-card.test.ts` shows for a server tree; where a
  leaf needs a Server Action import chain (`actions.ts` → `src/core`), keep it out of the extracted view or pass it as
  `children`.
- E2E alternative rejected: the suite has one engine root per run (`AI_DIGEST_E2E_DIR/root`, seeded by
  `tests/e2e/engine.seed.ts`) shared by every signed-in project; an unreadable engine would break the others, and a
  second root means a second `webServer` + seed. The audit's „one component-crash test” is already covered by the
  E2E crash probe (`src/components/reading-desk/e2e-crash.tsx`, portal-client-errors).

### OB-224 (11-23n) — thumbnails

- `src/components/reading-desk/thumb-image.tsx` `ThumbImage` (client): local `hidden` state set by the `check` ref
  (complete with `naturalWidth` 0 or `isPlaceholderThumbnail`), `onLoad` (placeholder) and `onError`; returns `null` when
  hidden; no attribute, no count. Its parent `src/components/reading-desk/item-thumb.tsx` `ItemThumb` renders the icon
  underneath; its one non-test user is `src/components/reading-desk/item-row.tsx` (grep of `ItemThumb|ThumbImage` over
  `src/`).
- `tests/e2e/support/test.ts` aborts every `i.ytimg.com` request, so in E2E **every** thumbnail fails — an E2E can
  assert `data-thumb="error"` deterministically (and none `ok`).
- `data-thumb` must sit on a node that stays rendered (the box in `ItemThumb` or a wrapper in `ThumbImage` that is not
  removed); today `ThumbImage` returns `null`, so the state needs to be reported upward or the `img` kept with
  `hidden`/`display:none` — a plan decision; either keeps the visual unchanged.
- Mass report: `src/lib/client-error.ts` `CLIENT_ERROR_KINDS` is the one word list (`boundary`, `global`, `window_error`,
  `unhandled_rejection`, `action_skew`, `action_reject`, `stream`, `poll`); `src/core/portal/client-error.ts`
  `acceptClientError` validates `kind` against it, `reason` only for `poll`/`stream` regexes. A `thumb` kind with a
  fixed `reason=all_failed` (once per page load, after ≥ N errors and 0 loads; module-level counter in the client leaf)
  would need: the word in `CLIENT_ERROR_KINDS`, a reason regex for it in `acceptClientError`, and the wrapper's owner
  count in `deploy/systemd/ai-digest-run.sh` (the `own=… grep -cE '^portal: client_error kind=[a-z_]+ .*caller=owner'`
  line; fixtures `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`) excluding `kind=thumb`, else the owner's own
  network outage raises the portal-error alarm. No URL or count of items leaves the client. No visible copy → no
  DESIGN-GAP.

## Code References

- `scripts/ci-local.sh` — `ALL_JOBS`, `start_runner`, `run_in`, `job_gate`, `ensure_image`, `run_job`
- `scripts/ci-local/gate.sh` — the job-body pattern
- `playwright.config.ts` — projects `engine-seed` → `setup` → `anon`; `webServer` (sink + `pnpm build && portal-local.sh serve`)
- `src/proxy.ts` — `proxy`, `config.matcher`
- `src/core/portal/config.ts` — `readSessionConfig`, `readPortalConfig`, `parsePublicUrl`, `sessionCookieName`
- `src/core/portal/login.ts` — `hasSession`, `open`
- `src/core/db/portal-auth.ts` — `openPortalDb`, `probePortalDb`, `issueLoginToken`, `consumeLoginToken`, `findSession`
- `scripts/image-smoke.sh` — portal block (`client_js`, `uv_js`, readiness ERE)
- `scripts/portal-local.sh` — smoke mode (`env -u …`, `cache_control`, `>Zaloguj<`), `prepare`
- `scripts/portal-local.test.ts` — fake-server fixture
- `src/app/landing/landing-header.tsx`, `src/app/landing/newsletter.tsx` `Newsletter`, `src/app/landing/landing.css`
- `src/app/fonts.css`, `public/fonts/manifest.json`
- `deploy/ops/ad-ops-root` — `portal_state`, `portal_ready`; `scripts/prod-verify.sh` readiness block
- `src/components/reading-desk/thumb-image.tsx` `ThumbImage`, `item-thumb.tsx` `ItemThumb`
- `src/lib/client-error.ts` `CLIENT_ERROR_KINDS`; `src/core/portal/client-error.ts` `acceptClientError`
- `deploy/systemd/ai-digest-run.sh` — owner `client_error` count
- `src/components/reading-desk/engine-state.tsx` `EngineState`; pages listed in the OB-226 table

## Architecture Insights

- Two portal configs: the session config (`AI_DIGEST_ROOT` + `PORTAL_PUBLIC_URL`) decides whether cookies are read; the
  login config adds SMTP and `PORTAL_LOGIN_EMAIL`. Readiness' `config=invalid` speaks of the second. A smoke can
  exercise sessions with no mail variable at all.
- ad-ops status values are computed in fixed vocabularies and the container-side JS is fixed argv; the landing check
  must keep that shape (word computed in the container).
- Degraded copy lives inline in async pages; testing it cheaply means extracting synchronous views (no behaviour
  change).

## Historical Context (from prior changes)

- `change.md` (this change): OB-219 route (a) preferred „pending Node major check” — contradicted by measurement 1
  (Node 26, no corepack); its stated reversal condition („Node major not matching `.nvmrc` → route (b)”) applies.
- `change.md` OB-214 row („`cfg.ok` is false in image-smoke … the bogus cookie is never read”) — **contradicted** for
  `image-smoke.sh` (session config is ok there, see above); **supported** for `portal-local.sh`.
- `change.md` OB-215 tolerance decision (missing key = notice) — supported by the existing `portal_ready` handling in
  `scripts/prod-verify.sh`.
- Profile § 11 and `context/foundation/test-stack.md` § E2E: „not yet a `scripts/ci-local.sh` job” — still true at
  `f872687`.

## Related Research

- `context/archive/2026-11-23-portal-error-alarms/` (owner `client_error` alarm counting, relevant to OB-224's report).

## Proposed phase shape (for `/10x-plan`)

Six coarse phases; drivers per natural fit; `Full e2e in phase gate` = yes where the phase touches rendered UI or an
E2E spec.

| # | Phase | Findings | Driver | Full e2e in phase gate |
|---|---|---|---|---|
| 1 | Landing markup + render/unit tests: newsletter without `<form>`/`name` (CSS retargeted), `newsletter.test.ts`; fonts-vs-manifest Vitest test | OB-217, OB-218 (test half) | tdd | yes (landing renders; `signal-landing.anon.spec.ts` must stay green) |
| 2 | Smoke tightening: exact header anchor + h1, exact `private, no-store` on GET and HEAD, one font GET (`portal-local.sh`, `image-smoke.sh` `client_js`, `portal-local.test.ts` fixture); session branch in both smokes (temp root + loopback `PORTAL_PUBLIC_URL`, bogus cookie → `portal.db`, tsx-made session → not the landing); corrected comments; `portal-landing.anon.spec.ts` exact header | OB-213, OB-214, OB-216, OB-218 (smoke half) | impl | yes (spec edited) |
| 3 | Degraded-state render tests: extract props-only views of `Dashboard`, `ItemList`, `Sources`, `Settings` (no behaviour change) + `renderToStaticMarkup` tests per state (`busy`, `unavailable`, `statesKnown=false`, section `Unavailable`, empty preview) | OB-226 | tdd | yes (pages refactored) |
| 4 | Thumbnails: `data-thumb="ok\|error\|placeholder"`, one `kind=thumb reason=all_failed` report per page, `CLIENT_ERROR_KINDS` + `acceptClientError`, wrapper owner-count exclusion + fixtures; E2E asserts `data-thumb="error"` (every thumbnail is aborted in E2E) | OB-224 | tdd (core + wrapper) with one e2e assertion | yes |
| 5 | `/` after deploy: `ad-ops-root` `portal_state` `portal_landing=`, `prod-verify.sh` classification + notice on a missing key, tests, runbook §§ 13/16, AGENTS.md key list | OB-215 | tdd | no (no UI; `deploy/` + scripts only) |
| 6 | ci-local `e2e` job: `scripts/ci-local/e2e.sh` (corepack, `pnpm install --frozen-lockfile`, `playwright install --with-deps chromium`, `CI=1 pnpm exec playwright test --project anon`), `job_e2e` in `node:<.nvmrc>-bookworm` with `run_in … e2e 900`, `ALL_JOBS+=(e2e)`, usage/header comments, `scripts/ci-local.test.ts` + runbook § 11; no `ci.yml` twin | OB-219 | impl | no (the job itself runs the anon suite; proven by `scripts/ci-local.sh --no-status --jobs e2e <sha>`) |

Last among impl/tdd because it changes the gate: from phase 6 on, `CI_JOBS` and profile § 5 (`gate ops-check image`)
gain `e2e` — **profile § 5 `CI_JOBS` and its env twin `autonomous-run.env`, and § 11 („not yet a ci-local job”)** must be
updated by the run (profile is skill-owned: via the run/`--setup`, not by the plan's phases); `test-stack.md` § E2E
(„Not yet a ci-local job”) is owned by `/10x-e2e-setup`. The local gate command list (profile § 2) does not change.
Image impact: phases 1, 2, 4 change files the image ships or smokes (`newsletter.tsx`, `thumb-image.tsx`,
`src/lib/client-error.ts` is already copied, `image-smoke.sh`) → impl-review builds the image and runs
`scripts/image-smoke.sh`. `deploy/` changes in phases 4 and 5 → reinstall after the deploy (not Friday 05:00–09:15
Warsaw).

## Open Questions

- OB-224: keep the `img` hidden in place vs. lift the state to `ItemThumb` for `data-thumb` — plan decision, no
  visible change either way.
- OB-219: why `tests/e2e/stream-reports.spec.ts` (stream cut) fails in the Linux container under `CI=1` while the host
  baseline is green — not investigated; until it is, the job runs `--project anon` (green) and the full suite is a
  follow-up (`Trigger: stream-reports green in the ci-local e2e container`).
- The Caddy-side half of OB-215 stays uncovered (no host name in the repo).

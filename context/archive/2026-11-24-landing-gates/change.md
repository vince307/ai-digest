---
change_id: landing-gates
title: Bramki wizytówki — dokładny smoke, sprawdzenie / po deployu, Playwright anon w ci-local
status: archived
created: 2026-11-24
updated: 2026-11-24
archived_at: 2026-11-24T03:44:47Z
---

## Notes

NON-ROADMAP change `fix:landing-gates` (run `2026-11-23-audit-fixes-2`, third and last of three changes, after
`fix:wrapper-alarm-gaps` (PR #113) and `fix:portal-error-alarms` (PR #114, merged as `b78b981`)), branch
`feat/landing-gates`, cut from `main` at `b78b981`. No roadmap item, so no roadmap lookup and no roadmap status edit.

### Source (verbatim from the run contract header)

Owner request 2026-11-23 „scal #111 i #112, potem kolejny run z poprawkami”; batch review of the open observability
findings per the maintainer's batching rule.

> `fix:landing-gates` — smoke and CI gates: audit 2026-11-23 night: OB-213 (smoke asserts the exact header link
> href="/login"), OB-214 (smoke reaches hasSession with a valid config, fix the false comment), OB-215 (portal_landing=
> word in ad-ops status), OB-216 (exactly private, no-store on GET and HEAD /), OB-217 (newsletter form cannot submit an
> address in a URL), OB-218 (fonts.css URLs exist in the manifest, one font GET in smoke), OB-219 (a Playwright job in
> ci-local — at least the anon project; the plan may choose the lightest route that runs inside ci-local's Docker model
> and must state its run time), OB-224 (mass thumbnail failure is visible), OB-226 (degraded-state render tests).

Every id below is from the **night report (11-23n)**
`context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md`. Ids repeat across reports
(the 2026-11-18 and 2026-11-23 evening reports reuse OB-213…OB-230 for other findings), so always cite them with
„(11-23n)”.

Binding run rules carried here: privacy (fixed words, counts, positions and ` | Name CODE` only; the public landing
opens no database, `src/app/landing/landing-imports.test.ts` stays); every existing E2E selector, role and text stays
unless the same phase updates the spec; `scripts/ui-literals.test.ts` holds; already-accepted copy (owner 2026-11-23,
PR #112) stays; phase gates never build the image, so a phase that changes what the image copies or imports updates the
`Dockerfile` in the same phase and impl-review builds the image and runs `scripts/image-smoke.sh`.

### Findings checked against the repo now (`feat/landing-gates` at `b78b981`, 2026-11-24, after PRs #113 and #114)

| Finding | Repo now | Scope |
|---|---|---|
| OB-213 (11-23n) smoke asserts only `>Zaloguj<`, not the header link | holds: `scripts/portal-local.sh` checks `*">Zaloguj<"*` on `GET /`; `scripts/image-smoke.sh` `client_js` checks `includes(">Zaloguj<")`; #114 added only the client-reporter bundle line to image-smoke, nothing on the link | **in scope** (exact `href="/login"` anchor with „Zaloguj” plus the landing h1 in both smokes; tighten the `scripts/portal-local.test.ts` fixture) |
| OB-214 (11-23n) no smoke reaches `hasSession`; image-smoke comment false | holds: `src/proxy.ts` `proxy` reads the cookie only when `cfg.ok`; `scripts/image-smoke.sh` starts the portal with only `PORTAL_PUBLIC_URL` (no `PORTAL_LOGIN_EMAIL`/`SMTP_*`/`MAIL_FROM`), so `cfg.ok` is false and the bogus cookie is never read; its header comment still says the cookie „makes the proxy open portal.db” (portal.db is opened by another path; research names which) | **in scope** (one smoke request under a minimal valid portal config, asserting the `session_check`/`db=` line or `portal.db` opened by `hasSession`; correct the comment) |
| OB-215 (11-23n) nobody checks `/` after a deploy | holds: `deploy/ops/ad-ops-root` `portal_state` prints no landing key; `scripts/prod-verify.sh` reads no `/` | **in scope** (`portal_landing=ok\|status_<n>\|no_marker\|shared_cache\|unknown` from one loopback `GET /` inside the container; `prod-verify.sh` reads it as a notice or exit per research; `deploy/` reinstall) |
| OB-216 (11-23n) `Cache-Control` only rejects `public`/`s-maxage` | holds: `scripts/portal-local.sh` `cache_control` and `tests/e2e/portal-landing.anon.spec.ts` (`not.toMatch(/public\|s-maxage/)`) | **in scope** (exactly `private, no-store` on GET and HEAD `/` in the smoke and the anon spec) |
| OB-217 (11-23n) newsletter `<form>` with `name="email"` would GET `/?email=…` once `disabled` goes | holds: `src/app/landing/newsletter.tsx` `Newsletter` `<form>` with no `action`/`method`, `<fieldset disabled>`, `name="email"`/`name="consent"` | **in scope** (no `<form>` element and no `name` attributes until an endpoint exists, a render test pinning it; `signal-landing.anon.spec.ts` keeps its label/role/text selectors, which do not need a `<form>`) |
| OB-218 (11-23n) a missing woff2 is a silent 404 | holds: no test compares `src/app/fonts.css` URLs with `public/fonts/manifest.json` (only `globals.css` and `scripts/ui-literals.test.ts` name `fonts.css`); `portal-local.sh` fetches one stylesheet of `/login`, no font | **in scope** (Vitest: every `url("/fonts/…")` in `fonts.css` is in the manifest and on disk; one font GET in `portal-local.sh` smoke; image-smoke optional) |
| OB-219 (11-23n) Playwright is not a `ci-local` job | holds: `scripts/ci-local.sh` `ALL_JOBS=(gate ops-check image)`; `scripts/ci-local/gate.sh` ends at `pnpm build` | **in scope** (an `e2e` job running at least the `anon` project; feasibility below) |
| OB-224 (11-23n) mass thumbnail failure invisible | holds: `src/components/reading-desk/thumb-image.tsx` `ThumbImage` hides on `onError`/placeholder per row, no state attribute, no count | **in scope** (`data-thumb="ok\|error\|placeholder"` on the box; research decides whether a mass failure also gets a client report through `src/lib/client-error.ts` (counts only, a new `kind` word) — no visible copy planned) |
| OB-226 (11-23n) degraded states untested | holds: no E2E or render test asserts `EngineState` („Stan jest niedostępny”, „Silnik właśnie pracuje”), „—” on tiles, `Unavailable` on `/settings` cards or „Stan źródeł jest niedostępny”; only `item-chat.spec.ts` asserts one chat-unavailable sentence | **in scope** (one render or E2E test per view with an unreadable engine / `settings.db`, asserting the degraded copy and never „0”/an empty list; research picks render tests over a second E2E seed where possible) |

Count: **9 in scope, 0 already fixed, 0 dropped.** (#114's image-smoke lines and Dockerfile copy guard cover the client
reporter bundle, not any of these nine.)

### OB-219 feasibility (ci-local's Docker model)

- **Model:** each job runs in a throwaway runner container started from the commit's `git archive` tree
  (`start_runner`, `run_in <container> <script> <seconds>` with an in-container `timeout`), job body
  `scripts/ci-local/<job>.sh` copied in. Network is on (the gate does `pnpm install`). Ports inside the container are its
  own: 3102 (portal) and 3103 (SMTP sink) bind on the container's loopback, never collide with the host's 3000/4321/3100
  and need no `-p`.
- **Browsers:** `node:22-bookworm` (the gate image) has no Chromium or its system libraries. Two routes: (a) the
  official `mcr.microsoft.com/playwright:v1.65.0-<distro>` image pinned to the lockfile's `@playwright/test` 1.65.0
  (browsers and deps baked in; research checks its bundled Node major against `.nvmrc` 22 and the native
  `better-sqlite3` build); (b) the gate image plus `pnpm exec playwright install --with-deps chromium` per run (apt +
  ~150 MB download every run). Preference: (a).
- **What `--project anon` pulls:** `engine-seed` (tsx, engine code, better-sqlite3) and `setup` (logs in through the
  SMTP sink), then the `anon` specs; `webServer` starts the sink, `pnpm build` and `scripts/portal-local.sh serve`.
  The sink is test-only and needs nothing outside the container. With `CI=1` the config uses `workers: 1`,
  `retries: 2`, `forbidOnly`.
- **Run time:** not measured yet. Expected: `pnpm install` + one `pnpm build` (the job's own; it cannot reuse the gate
  container) + the anon set at one worker. Research measures `--project anon` and the full suite in the container and
  the plan states the added CI time and the job's `timeout`; the full suite is the target only if it stays near the
  gate's own duration, otherwise `anon` (the landing's two specs are in it).
- **Status rule:** a new job joins `ALL_JOBS`, so every status-setting run pays it; `--jobs` subsets keep needing
  `--no-status`; the reuse rules (`reuse_from`) stay valid. `.github/workflows/ci.yml` mirrors job bodies — research
  decides whether the new job gets a workflow twin (manual dispatch only) or is ci-local-only.

### Migration

**None expected.** No change to `src/core/db/migrations/` or any separate track.

### `deploy/` changes and reinstall

**Yes.** `deploy/ops/ad-ops-root` `portal_state` gains `portal_landing=` (OB-215), with tests in `deploy/**` and
`scripts/prod-verify.sh` (+ its test) reading it; runbook `deploy/README.md` § 16. Per the standing owner rule Claude
reinstalls `deploy/` after the verified deploy (runbook § 15), **never in the Friday 05:00–09:15 Warsaw window**.
Order: the new `prod-verify.sh` must treat a missing `portal_landing=` (old `ad-ops-root` until the reinstall) as a
notice, not a failure.

### Engine image

**Affected.** `src/app/landing/newsletter.tsx` (OB-217) and `src/components/reading-desk/thumb-image.tsx` (OB-224) ship
in the portal entrypoint; `scripts/image-smoke.sh` changes (OB-213, OB-214). Per the run's binding lesson, a phase that
adds an import the image must copy (e.g. `src/lib/client-error.ts` into a new place, a `deploy/` fixture) updates the
`Dockerfile` in the same phase; impl-review builds the image and runs `scripts/image-smoke.sh`. No `Dockerfile` edit is
planned today (fonts are under the already-copied `public/`).

### UI — bound views (profile § 6, `designs/signal/`)

- Landing `/` newsletter section (`newsletter.tsx`): structure only (no `<form>`, no `name`), must render identically;
  visual gate at 1280/400 in both themes.
- Rows with thumbnails (`/` dashboard watch feature, `/items`, `/sources` if it shows one): a `data-thumb` attribute
  only, no visible change.
- OB-226 adds tests only; no view change.

### New user-facing Polish sentences (DESIGN-GAP proposals → `[human]` rows in the plan)

None planned. Already-accepted copy stays, the newsletter note („Wkrótce — …”) is unchanged. If research decides a mass
thumbnail failure needs visible copy (rejected here, see decisions), the proposal would be „Miniatury się nie ładują —
pokazujemy ikony.” and it would be a `[human]` row.

### Follow-ups from the two just-archived changes (trigger names landing, smoke, ci-local, E2E-in-CI or degraded states)

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-23-portal-error-alarms` F7 of portal-client-errors (landing boundary not proven in a browser) | a change that lets a landing module read state or run client code beyond `product-preview.tsx` | **not fired**: OB-217 removes a `<form>`, adds no client code or state; re-checked at impl-review |
| `2026-11-23-portal-error-alarms` F9 (`.dockerignore` excludes only the root `node_modules`) | the next edit of `Dockerfile` or `.dockerignore` | **conditional**: fires only if a phase edits the `Dockerfile`; then `**/node_modules` goes in that phase |
| `2026-11-23-wrapper-alarm-gaps` follow-ups (alert mount, `store=busy`, stamp writers, `test-mail` store) | engine/wrapper triggers | **not fired**: none names landing, smoke, ci-local, E2E or degraded states |

## Autonomous decisions

- **All nine findings in scope.** Each was re-checked by symbol on `b78b981`; none was touched by #113 or #114. Would
  change: a finding found fixed by research → moved to „already fixed” with evidence.
- **OB-219 route: a separate `e2e` ci-local job on the pinned Playwright image, at least `--project anon`.** Rejected:
  folding Playwright into `gate` (it would push the gate past its 1350 s limit and mix failures); installing browsers per
  run on `node:22-bookworm` (network and apt per run). Would change: the Playwright image's Node major not matching
  `.nvmrc` or failing the native build → route (b); a measured full-suite time close to the gate's → full suite instead
  of `anon`.
- **OB-224 without visible copy.** A `data-thumb` state plus (if cheap) a counted client report; no new sentence, so no
  DESIGN-GAP. Rejected: a banner on mass failure (new copy, owner decision needed, kosmetyczne per the audit). Would
  change: the owner asking for a visible notice.
- **OB-226 as render tests first.** Server-render tests of the view components with a degraded props object are
  cheaper and stable; an E2E seed with an unreadable engine only where the degraded state comes from a page-level read
  that a render test cannot reach. Would change: research finding the views' degraded branches untestable without the
  page's server reads.
- **OB-215 tolerance.** `prod-verify.sh` treats a missing `portal_landing=` as a notice (old installed `ad-ops-root`),
  `status_<n>`/`no_marker`/`shared_cache` as image-attributable (exit 1) unless research shows an external cause.
  Would change: research finding a Caddy- or host-side cause that the loopback request inside the container cannot see.
- **Next step `/10x-research`** (not `/10x-plan`): OB-219's container route and run time and OB-214's real
  `portal.db` opener must be measured before planning.

### Profile change: (for the orchestrator's Step 5b — no plan phase edits these files)

Applies once Phase 6 (ci-local job `e2e`) has shipped:

- `context/foundation/autonomous-run.md` § 5 „Jobs that must be green on the merge sha (`CI_JOBS`)”: `gate ops-check
  image` → `gate ops-check image e2e`; § 5 „CI” row: the jobs list gains `e2e` (Playwright `--project anon` in
  `node:<.nvmrc>-bookworm`, limit 900 s, ≈ 2.5 min). Twin: `context/foundation/autonomous-run.env` `CI_JOBS="gate
  ops-check image e2e"`.
- `context/foundation/autonomous-run.md` § 11 E2E row: „not yet a `scripts/ci-local.sh` job” → „the `anon` project
  runs in ci-local job `e2e`; the full suite is follow-up F1 (`Trigger: stream-reports.spec.ts green in the ci-local
  e2e container`)”.
- `context/foundation/test-stack.md` § E2E: „Not yet a ci-local job” → the same sentence (owned by `/10x-e2e-setup`).
- No change needed for the status path: `ci-status.sh` reads only `CI_STATUS_CONTEXT=ci-local`, which the new job
  reports through (one status per run of every job); `CI_JOBS` is read by no skill script except the `profile.sh`
  default. The local gate list (§ 2) is unchanged.

### Plan (2026-11-24)

`plan.md` + `plan-brief.md`: six phases (tdd/impl/tdd/tdd/tdd/impl; Full e2e yes/yes/yes/yes/no/no). Decisions that
narrow `change.md`: OB-219 route (b) (not the Playwright image), `anon` only; OB-214 session branch in the gate smoke
only (image smoke keeps the bogus cookie, comment made precise); OB-224 report + `thumb=` on the daily line, excluded
from `client_owner`. No DESIGN-GAP, no new sentence.

### Plan review (2026-11-24)

`reviews/plan-review.md`: VERDICT PROCEED (1 critical, 4 warnings fixed in `plan.md`). Changes to the plan: P4 keeps the
failed `img` and therefore updates `signal-portal-thumbnail`/`items-thumbnail` and makes the E2E fixture fulfil
`i.ytimg.com` with a fixed SVG (owner cap shared by the E2E run); each thumbnail counted once; P5 `prod-verify.sh` exits 1
on a failing `portal_landing=` only when `<want>` ships the landing needle (rollback-safe); P1 takes two fired
signal-landing follow-ups (newsletter space, landing-css guards); P6's follow-ups file records every fired archived
follow-up (closed, carried to F1, or deferred with a reason).

### Phase 6 (2026-11-24)

Job `e2e` shipped in `scripts/ci-local.sh` (`92fde8c`): `--project anon`, 36 passed, 143 s measured (about 2.5 min wall with container start). `--log <sha> e2e` needed a pattern fix (`^[a-z0-9-]+$`). Follow-ups: `follow-ups/review-fixes.md` F1-F7. Profile change for Step 5b stays as listed above.

# landing-gates — Plan Brief

> Full plan: `context/changes/landing-gates/plan.md`
> Research: `context/changes/landing-gates/research.md`

## What & Why

The public landing and the portal's gates trust weak checks: the smokes accept any `>Zaloguj<`, any non-shared cache
header and never reach the signed-in branch on the gate; nobody checks `/` after a deploy; Playwright never runs in
ci-local; degraded states and a mass thumbnail failure are invisible; the newsletter `<form>` would put an address in a
URL the day `disabled` goes. This change closes nine audit findings (11-23n) so those breaks fail a gate, not the owner.

## Starting Point

`portal-local.sh` smoke runs without a root or public URL (no session read); `image-smoke.sh` does read the bogus
cookie (its comment is true). `ad-ops-root` reports readiness but not `/`. `ci-local.sh` runs `gate ops-check image`.
Degraded copy sits inline in async pages; `ThumbImage` returns `null` on failure.

## Desired End State

Newsletter without `<form>`/`name`; fonts guarded against the manifest; both smokes assert the exact anchor
`<a class="login" href="/login"><span>Zaloguj</span>` and the h1; exact `private, no-store` on GET/HEAD `/`; the gate
smoke proves bogus → landing and a real (temp, test-only) session → dashboard. Render tests pin every degraded view.
Thumbnails carry `data-thumb`; ≥ 3 failures with no load send one `kind=thumb` report, shown as ` thumb=<n>` on the
daily line and never counted as an owner error. `ssh ad-ops status` prints `portal_landing=`, `prod-verify.sh` exits 1
on a broken `/`. ci-local gains job `e2e` (Playwright `anon`, ≈ 2.5 min) under the same single `ci-local` status.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| OB-219 route | `node:<.nvmrc>-bookworm` + lockfile-pinned chromium install, `--project anon`, limit 900 s | Playwright image has Node 26 and no corepack; full suite red on one spec in the container | Research (measured) |
| Full suite | follow-up F1, trigger: `stream-reports.spec.ts` green in the container | do not ship a red job | Orchestrator |
| Job placement | appended last, no `ci.yml` twin | jobs run serially to the end; no Actions minutes | Plan |
| OB-214 | session branch in the gate smoke (tsx-made session in a temp root); image smoke keeps bogus cookie + needle | avoids cross-container SQLite writes; CI `setup` login proves signed-in in a container | Plan |
| OB-224 | `data-thumb` on a kept `hidden` img; one `thumb`/`all_failed` report; wrapper excludes it, appends `thumb=` | visible to the owner, never an alarm for the owner's own outage | Research/Orchestrator |
| Report specs | one E2E helper ignoring `kind=thumb` | every E2E thumbnail is aborted, so reports would leak into existing assertions | Plan |
| OB-226 | extracted props-only views + `renderToStaticMarkup`; preview pane out; no E2E | async pages are not renderable; one shared E2E root | Research |
| OB-215 | word computed in the container; failing words exit 1; missing/unknown notice | rollback only on the image's own answer; old `ad-ops-root` tolerated | Research |
| Profile | no edits; Step 5b applies the recorded `Profile change:` | orchestrator owns the profile | Orchestrator |

## Scope

**In scope:** OB-213, OB-214, OB-215, OB-216, OB-217, OB-218, OB-219, OB-224, OB-226 (11-23n).

**Out of scope:** full Playwright suite in CI (F1), Caddy-side `/` check (F2), cached runner image, preview-pane empty
text, any visible copy, migrations, Dockerfile, unit files, roadmap, profile/test-stack text.

## Architecture / Approach

Local markup and guards first, then the smokes (the exact needle is born there and reused), the degraded views, the
thumbnail vertical (client → server word → wrapper → specs), the post-deploy check, and last the ci-local job because
it changes the gate. `deploy/` changes (P4, P5) reach the server by the post-ship reinstall.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Landing newsletter and font manifest (tdd, e2e yes) | no form/name, CSS retargeted, fonts test | layout drift (visual gate) |
| 2. Exact smokes, session branch, anon spec (impl, e2e yes) | needle + h1, exact header, font GET, bogus/valid session, needle pin | smoke flakiness on session creation |
| 3. Degraded-state render tests (tdd, e2e yes) | props-only views + render rows | non-verbatim extraction |
| 4. Thumbnail state and report (tdd, e2e yes) | `data-thumb`, `thumb` word, wrapper exclusion, spec helper, +1 E2E | existing report specs catching thumb reports |
| 5. `/` after a deploy (tdd, e2e no) | `portal_landing=`, `prod-verify.sh` rule, docs | old `ad-ops-root` window (notice) |
| 6. ci-local `e2e` job + seam sweep (impl, e2e no) | job, tests, runbook, follow-ups | container-only anon flake |

**Prerequisites:** Docker for shellcheck, the installer test and the real job run (sandbox disabled).
**Estimated effort:** six agent phases; the P6 job run ≈ 3 min each (green + break).

## Open Risks & Assumptions

- Thumb reports count against the owner's server cap; 60 offline page loads in 10 min would log one `capped` line.
- The `e2e` job downloads browsers every run; an apt/CDN outage fails the job.
- Runner is arm64 like the gate; amd64 stays covered by the image job.

## Success Criteria (Summary)

- Local gate green per phase (Vitest baseline 191 files / 3558 tests + delta; E2E 112 → 113).
- Real `ci-local.sh --no-status --jobs e2e` run green (≤ 300 s) and red on a broken anon spec.
- Post-ship: one `ci-local` success with four jobs; `portal_landing=ok` after the reinstall.

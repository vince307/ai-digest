# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-research` step of run `2026-11-23-audit-fixes-2`. `research.md` answers every in-scope finding with source anchors and proposes a 5-phase cut; `change.md` is `preparing`. The next agent must not lose three facts: the check timer is weekly (Fri 09:15), so a 24 h counter there sees one day in seven (research recommends the daily run, advisory reason `portal-errors`); the release identity is one baked `ARG` (client `build=` and server `tag=`), validated hex, never raw client input; and `deploy/` is reinstalled after the deploy, never in the Friday 05:00–09:15 Warsaw window.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | 2: `docs(portal-error-alarms): change identity (autonomous run)`, `docs(portal-error-alarms): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-alarms/research.md` | source-backed findings (§§ 1–8), proposed phase cut table, historical verdicts, open questions |
| `context/changes/portal-error-alarms/change.md` | frontmatter only: `status: new → preparing`, `updated` (body unchanged) |
| `context/changes/portal-error-alarms/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-error-alarms` |
| `ls src/` vs `Dockerfile` stage `portal-build` COPY lines | 7 entries vs 6 copies; missing exactly `instrumentation-client.ts` |
| `grep OnCalendar deploy/systemd/ai-digest-*.timer` | check `Fri 09:15`, daily `05:00` (Europe/Warsaw) |
| `grep portal-after-setup deploy/systemd/ai-digest-run.sh` | present in `portal_line` → OB-48 (2026-11-13) already shipped |
| `grep -n unavailable src/app/sources/messages.ts` | existing sentence „Lista źródeł jest niedostępna.” |
| `src/core/settings/effective.ts` `promptOf` | engine also falls back to the image prompt for a dangling pointer |
| local `.next/static/chunks` grep (worker, build of 2026-11-23 22:59, not an image) | `window_error` + `unhandled_rejection` in one root chunk; `action_skew` in none |
| gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed (baseline on main at `aa58b2d` inherited, unverified here) |

## 4. Next command

`/10x-plan portal-error-alarms`

## 5. Open

- Plan decisions left open (research § Open Questions): `portal-errors` placement (daily advisory recommended vs check `--since -7d`); emission point of `dropped=`/`suppressed=` (`acceptClientError`, `portalLog`); landing boundary proof (unit render test vs a landing-local crash probe, follow-up `2026-11-23-portal-client-errors` #10 F7).
- DESIGN-GAP `[human]` rows still needed: landing boundary copy (`src/app/landing/error.tsx`, change.md proposal 1); `run-notify-failure.ts` `ADVISORY_SENTENCE` for `portal-errors` (proposal 4) if the daily placement is chosen. Proposals 2 (`remove-source.tsx` reuses `messages.ts` `unavailable`) and 3 (no badge for OB-230) are dropped.
- E2E specs that must change with the wire body: `tests/e2e/client-errors.spec.ts`, `client-errors.anon.spec.ts` (exact key list `["digest","kind","name","route"]`).
- Test argv change: `deploy/ops/ad-ops.test.ts` „runs fixed argv only… one journalctl on the wrapper tag” asserts `-o cat`.
- Builders to pass the new `--build-arg`: `.github/workflows/deploy.yml`, `image.yml`, `scripts/prod-deploy-local.sh`, `scripts/ci-local.sh`.
- Follow-ups to close in the plan: `2026-11-13-portal-login-readiness` OB-48 (shipped as `portal-after-setup`), `2026-11-23-portal-client-errors` #7 F4 (met); F6 of `2026-11-15-portal-audit-fixes` is answered (dedup per identical line per 60 s per process) and goes into runbook § 15/16.
- Ship: impl-review builds the image and runs `scripts/image-smoke.sh` (new PASS line must FAIL on the `aa58b2d` image); reinstall `deploy/` after the verified deploy, never Fri 05:00–09:15 Warsaw.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Questions to research | derived from change.md findings table, § 5 of the previous handoff and the step prompt | asking the owner | contract rule 1: no human in the loop | — |
| 2 | Guard for the instrumentation-client omission | `COPY src ./src` + Vitest Dockerfile-copies test + image-smoke bundle grep | only adding one COPY line | the selective list is what caused the miss; a test over `ls src/` catches the next one | a reason to keep `src/` copies selective (then the test alone, with an exception list) |
| 3 | OB-232 placement | recommend daily run, advisory `portal-errors`, 24 h | check only with 24 h | check timer is weekly; 24 h there sees one day of seven | owner preferring no daily „ostrzeżenie” mail (then check with `-7d`) |
| 4 | OB-236 source | baked `ARG AI_DIGEST_BUILD_SHA` for client and server | wrapper `-e` (change.md decision 4), Next `deploymentId`, `.next/BUILD_ID` | one source for both ids, no reinstall dependency; `deploymentId` changes skew behaviour; BUILD_ID is random | a builder that cannot know the sha |
| 5 | Line width | 12-hex prefix / `same` on lines | full 40 hex | `cmd_runs` cuts at 300 chars | plan measuring the longest line under 300 with full hex |
| 6 | OB-230 | log line only, badge kept | new badge copy | engine runs the image prompt too, the badge is truthful; no new sentence | owner wanting the dangling state visible |
| 7 | OB-246 `unavailable` | reuse `messages.ts` `unavailable` | new DESIGN-GAP sentence | existing repo copy fits; fewer `[human]` rows | owner rejecting that wording in the dialog |
| 8 | OB-48 | close as shipped | in scope | `portal_line` already alarms `portal-after-setup` | — |
| 9 | Phase count | 5 coarse phases | 4 (change.md suggestion) | image identity and server lines are separable and testable alone | plan finding a phase too thin to stand alone |

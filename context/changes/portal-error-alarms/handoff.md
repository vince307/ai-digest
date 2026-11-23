# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-new` step of run `2026-11-23-audit-fixes-2`. The change identity exists: 12 findings in scope (11 named by the contract, all still open after PR #113, plus one new: `src/instrumentation-client.ts` is not copied into the image's `portal-build` stage). The next agent must not lose the privacy rule for OB-236 (tag and build id are validated hex words, never raw client input) nor the reinstall of `deploy/` after the deploy, outside the Friday 05:00–09:15 Warsaw window.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | 1: `docs(portal-error-alarms): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-alarms/change.md` | identity: verbatim source, finding table (finding \| repo now \| scope), migration / `deploy/` / image statements, bound views, DESIGN-GAP proposals, triggered follow-ups, target, phase cut, autonomous decisions |
| `context/changes/portal-error-alarms/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-error-alarms` |
| `ls context/changes context/archive \| grep portal-error` | no collision |
| reads of `src/lib/client-error.ts` `reportClientError`, `run-stream.ts` `runStream`, `src/core/portal/client-error.ts` `acceptClientError`, `src/app/api/client-error/route.ts` `POST`, `log.ts` `portalLog`, three stream hooks `stop`, `manual-run.tsx` `poll`, `share-composer.tsx`, `remove-source.tsx`, `settings-props.ts` `promptView`, `src/app/landing/`, `ai-digest-run.sh` `mode_check`/`mode_portal`, `ad-ops-root` `cmd_runs`, `Dockerfile` | every named finding still holds (table in `change.md`); `Dockerfile` `portal-build` copies `src/instrumentation.ts` but not `src/instrumentation-client.ts` |
| gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed (baseline on main at `aa58b2d` inherited, unverified here) |

## 4. Next command

`/10x-research portal-error-alarms`

## 5. Open

- Research questions: OB-232 threshold and what it counts (follow-up `2026-11-15-portal-audit-fixes` F6: `onRequestError` once per digest per process); OB-236 tag route (wrapper `-e` vs baked `ARG`), `cmd_runs` time prefix vs its sed heads, client build id source (Next `deploymentId` or a baked hex); OB-237 rate of 413/415 lines; OB-239 report kind for the manual-run poll; OB-212 whether `src/app/landing/error.tsx` may import `@/lib/client-error` (`landing-imports.test.ts`); confirm the instrumentation-client gap on a built image.
- DESIGN-GAP proposals (become `[human]` rows): landing error sentence and „Zaloguj” link (OB-212), `remove-source.tsx` `unavailable` sentence (OB-246), OB-230 badge wording (only if a badge is chosen), check-mail sentence for the portal-errors reason (OB-232). Wording in `change.md`.
- Triggered follow-ups: `2026-11-23-portal-client-errors` #6 F3 (in scope), #7 F4 (already met, close), #10 F7 (conditional); `2026-11-15-portal-audit-fixes` F6 (via OB-232); `2026-11-13-portal-login-readiness` OB-48 (candidate) and OB-46 (re-defer).
- Ship: reinstall `deploy/` after the verified deploy (runbook § 15), never Friday 05:00–09:15 Warsaw; new image must tolerate the old wrapper (no tag env) and vice versa. Impl-review builds the image and runs `scripts/image-smoke.sh`.

## 6. Autonomous decisions

See `change.md` `## Autonomous decisions` (8 rows). Summary: next step `/10x-research` (fixed by the run; changes never); roadmap skipped (non-roadmap; changes if the owner makes it a slice); instrumentation-client Dockerfile gap added to scope (changes if research shows the build gets the file another way); OB-236 tag from the wrapper env, never a request (changes if the deploy path lacks the sha at run time); OB-48 left to research (changes if no cheap marker); OB-46 re-deferred (changes on a production hang before the first healthy check); OB-212 reporting route left to research (binding import guard); new Polish sentences only as DESIGN-GAP proposals (changes if the owner pre-accepts a wording).

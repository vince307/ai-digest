# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-plan-review` step of run `2026-11-23-audit-fixes-2`. Verdict PROCEED: 0 critical, 5 warnings fixed in `plan.md`, 4 observations (3 in `## Known risks`, 1 fixed); `change.md` is `plan_reviewed`. The next agent (Phase 1, `tdd`) must not get wrong: the Dockerfile guard reads the real `src/` listing, the real `Dockerfile` and now also `.dockerignore`; an image built without `AI_DIGEST_BUILD_SHA` must start and log `build=none`; the phase gate never builds the image (impl-review does).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | 4: change identity, research, plan, `docs(portal-error-alarms): plan review` (this step) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 47 (`grep -c '^- \[ \]' plan.md`): 32 automated, 6 `[reviewer]`, 3 `[visual]`, 6 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-alarms/reviews/plan-review.md` | plan review report: verdicts, grounding, step-prompt attention points checked against the code, F1–F9, `VERDICT: PROCEED` |
| `context/changes/portal-error-alarms/plan.md` | triaged: retry rule (in-flight reservation, 429 final), `cmd_runs` prefix (optional `[pid]`, `$TS` spliced into the sed script, un-normalised lines dropped), daily counter (`|| rc=$?`, `portal_errors=unknown`), Phase 1 `.dockerignore` assertion, Phase 3/5 test rows and Progress 3.1/5.1, Phase 4 landing boundary (`retry`, own `landing.css` import, no `route` input), Phase 6 poll test moved into `manual-run.spec.ts`, new `## Known risks` (F6, F7, F9) |
| `context/changes/portal-error-alarms/change.md` | status `plan_reviewed` |
| `context/changes/portal-error-alarms/handoff.md` | this file |

## 3. Verification

| Command / check | Result |
|---|---|
| Progress↔Phase scan | one `## Progress` at the end; rows 6+1, 6+1, 5+1, 4+4, 8+7, 3+1 match the Success Criteria bullets; no checkbox outside Progress |
| `Driver:` / `Full e2e in phase gate:` per phase | present and right: tdd/no, tdd/yes, tdd/yes, impl/yes, tdd/no, e2e/yes (e2e after the P5 seam sweep, risks built in P3–P4) |
| `ls src`; `Dockerfile` `portal-build`; `.dockerignore` | 7 entries, 6 copied (missing `instrumentation-client.ts`); `.dockerignore` excludes nothing under `src` |
| `node_modules/next/dist/docs/01-app/02-guides/environment-variables.md` | `NEXT_PUBLIC_*` inlined at `next build` from the build env, direct reads only: the baked `ENV` before `next build` reaches the client bundle |
| `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md` | props `{ error, retry }` (F4) |
| `deploy/ops/ad-ops-root` `cmd_runs`, `deploy/ops/ad-backup` `note` | all filters `^`-anchored; portal sed single-quoted; `logger -t ad-backup` without `--id` (F2) |
| `deploy/systemd/ai-digest-run.sh` `mode_daily`, `set -euf -o pipefail` | counter slot before the alert line; bare capture would abort (F3) |
| grep for `ssh ad-ops runs` consumers | only `ad-ops.test.ts`, `install-ops.test.sh` (timer lines only), runbook |
| `playwright.config.ts` `fullyParallel: true`; `manual-run.spec.ts` serial + `resetSpool` | poll test race (F5) |
| `grep -rn Trigger: context` | follow-ups covered by change.md + two more checked (F7), none newly fired |
| gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step; baseline `183 files / 3451 tests, e2e 109` from the contract, unverified here |

## 4. Next command

`/10x-tdd portal-error-alarms phase 1`

## 5. Open

- Manual rows: 1.7, 2.7, 3.6, 5.11, 5.12, 6.4 `[reviewer]` (1.7 = impl-review builds the image WITHOUT the arg and runs `scripts/image-smoke.sh`; 5.12 = ci-local `image` job WITH the arg); 4.6–4.8 `[visual]` (local uncommitted edits reverted, recorded); 4.5, 5.9 `[human]` DESIGN-GAP sentences (`src/app/landing/error.tsx`, `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]`), 5.10 alarm policy and thresholds (F6: `reason=network` in the owner count), 5.13 reinstall `deploy/` (never Fri 05:00–09:15 Warsaw), 5.14, 5.15 post-ship lines.
- `plan.md` `## Known risks`: F6 network noise in the owner count, F7 two follow-ups not fired (record in Phase 5 `follow-ups/review-fixes.md`), F9 Phase 5 size (commit sub-steps 1–4 on green, return `NEEDS_CONTINUATION` if needed).
- Follow-ups to write in Phase 5: OB-46 (2026-11-13) and F7 re-deferred with `Trigger:`; OB-48, F3, F4, F6 closed; engine-store-faults OB-221 escalation and portal-client-errors #8 F5 noted as not fired.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill's interactive triage / save question | report saved, triage done in place, verdict PROCEED | AskUserQuestion | contract rule 1 | — |
| 2 | Sub-agent for codebase verification (skill Step 3) | inline checks | one general-purpose sub-agent | each risky claim was a few targeted reads; results recorded in the report | a claim needing a broad sweep |
| 3 | F1 429 handling | final, no retry | retry like 5xx | the server's cap window is 10 min; a 2 s retry only meets it again | a shorter server window |
| 4 | F3 failed journal read | `portal_errors=unknown`, no reason | alarm `portal-errors` or a new reason | an unread journal is not a portal fault; the counter is advisory | a stuck journal seen on the server |
| 5 | F5 poll test placement | `manual-run.spec.ts` (serial) | new file with its own spool cleanup | a separate file runs in parallel with the spool length assertions | a per-spec spool |
| 6 | F6 network words in the owner count | kept, Known risk | excluding `reason=network` now | still owner-visible; the owner row 5.10 decides with data | the owner's answer or a month of counts |
| 7 | F9 Phase 5 size | kept whole | split `cmd_runs` into its own phase | one cohesive deploy/ vertical before the seam sweep | the Phase 5 agent returning `NEEDS_CONTINUATION` |

# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-plan` step of run `2026-11-23-audit-fixes-2`. `plan.md` (six phases, drivers tdd/tdd/tdd/impl/tdd/e2e) and `plan-brief.md` are written; `change.md` is `planned`. The next agent must not lose three facts: the release id is one baked `ARG AI_DIGEST_BUILD_SHA` that all four Docker builders pass (an image without it must start and log `build=none`); the `portal-errors` counter lives in the daily run as an advisory reason (the check timer is weekly); and every `^`-anchored pattern of `ad-ops-root` `cmd_runs` changes together with `-o short-iso` in Phase 5.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | 3: `docs(portal-error-alarms): change identity (autonomous run)`, `docs(portal-error-alarms): research`, `docs(portal-error-alarms): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 47 (`grep -c '^- \[ \]' plan.md`): 32 automated, 6 `[reviewer]`, 3 `[visual]`, 6 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-alarms/plan.md` | full plan: 6 phases, Critical Implementation Details (release words, field order, Dockerfile layer order, retry rule, `cmd_runs` prefix, daily counter EREs and thresholds), Autonomous decisions, `## Progress` |
| `context/changes/portal-error-alarms/plan-brief.md` | two-page brief |
| `context/changes/portal-error-alarms/change.md` | status `planned`; appended „Plan outcome” note (DESIGN-GAPs kept/dropped, thresholds) |
| `context/changes/portal-error-alarms/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-error-alarms` |
| `grep -rnE "docker (buildx )?build\|build-push-action" scripts deploy .github` | builders: `deploy.yml`, `image.yml` (build-push-action), `scripts/prod-deploy-local.sh` (`docker build`), `scripts/ci-local.sh` (`docker_ buildx build`) — the four named in Phase 1 |
| `grep -rnE "ad-ops[\"' ]+runs" scripts deploy .github` | no parser of `ssh ad-ops runs` output outside `ad-ops-root` itself and `install-ops.test.sh` |
| `grep -rn "start config=" deploy scripts tests src` | only `startup.ts`/`startup.test.ts` and a runbook quote: the ` build=` word on `portal: start` breaks no parser |
| `sed -n '/AS portal-build/,/^FROM/p' Dockerfile` | six selective `COPY src/…` lines, no `ARG` for the sha (confirms research § 1) |
| `metadata-guard.mjs mark-planned` | `{"changed":true}`; roadmap has no `portal-error-alarms` item (untouched) |
| Progress ↔ Success Criteria | one-to-one per phase (6+1, 6+1, 5+1, 4+4, 8+7, 3+1) |
| gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step; baseline `183 files / 3451 tests, e2e 109` inherited from the contract, unverified here |

## 4. Next command

`/10x-plan-review portal-error-alarms`

## 5. Open

- Manual rows (post-implementation checklist): 1.7, 2.7, 3.6, 5.11, 5.12, 6.4 `[reviewer]` (1.7 = impl-review builds the image WITHOUT the arg and runs `scripts/image-smoke.sh`; 5.12 = ci-local `image` job WITH the arg, PASS lines named); 4.6–4.8 `[visual]` (landing error page, share skew notice, removal `unavailable` dialog; dark+light, 1280+400 px; two states via local uncommitted edits, reverted); 4.5, 5.9 `[human]` DESIGN-GAP sentences (`src/app/landing/error.tsx`, `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]`), 5.10 alarm policy and thresholds, 5.13 reinstall `deploy/` (orchestrator, runbook § 15, never Fri 05:00–09:15 Warsaw), 5.14 first `build=`/`tag=` and ISO times, 5.15 first real `window_error` and `portal_errors=` lines.
- Plan-review attention points: `cmd_runs` `cut -c1-330` widening; lazy `dropped=`; `suppressed=` placement before the ` | ` tail; the visual-gate local edits; P2 runs the full E2E with no spec change.
- Follow-ups to write in Phase 5 (`follow-ups/review-fixes.md`): OB-46 (2026-11-13) and F7 re-deferred with `Trigger:`; OB-48, F3, F4, F6 closed.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill interview (complexity, questions, phase approval, clipboard) | skipped, answers from research/change.md/handoff/step prompt | AskUserQuestion | contract rule 1 | — |
| 2 | OB-232 placement | daily run, advisory `portal-errors`, 24 h | Friday check 24 h or `-7d`; an alarm token | weekly check sees 1 day in 7; advisory keeps the digest stamp | owner preferring no daily „ostrzeżenie” (then check `-7d`) |
| 3 | Thresholds | request_error ≥ 3, owner client_error ≥ 5, owner skew ≥ 3, owner capped ≥ 1, anon never | lower/higher, counting anon | one owner, deduped lines, post-deploy skews expected; anon is a public endpoint | a month of `portal_errors=` lines or the owner's row 5.10 |
| 4 | Release id | baked `ARG AI_DIGEST_BUILD_SHA` in 4 builders; `build=` on `portal: start` | wrapper `-e`, `deploymentId`, `BUILD_ID` | one source for client and server; start line proves `build=none` | a builder that cannot know the sha |
| 5 | Phase cut | 6 phases incl. a final `e2e` phase after the P5 seam sweep | research's 5 | browser proofs need P3/P4 built; contract wants e2e after the seam sweep | plan-review finding a phase too thin |
| 6 | Landing boundary proof | static render test + visual gate; reports via `@/lib/client-error` | E2E with a landing crash probe | probe breaches the landing import guard or ships a flag | a production landing crash path |
| 7 | `cmd_runs` width | cut 300 → 330 with the time prefix | keep 300 | prefix must not eat the message budget | owner wanting the old width |
| 8 | `dropped=`/`suppressed=` | lazy on the next call/emission | timers | no background work in the route process | a lost count seen in practice |
| 9 | Retry | one retry after 2 s on throw/429/5xx; other 4xx final | queue flushed on `pagehide` | bounded, simple, `MAX_SENDS` counts attempts | evidence of reports lost on page exit |
| 10 | Client cap report | not done | an 11th send | the cap exists to stop sends; server `dropped=` covers floods | — |
| 11 | Visual states without a product path | local uncommitted edits, reverted, recorded | test-only probes in the landing | landing import guard; `unavailable` is practically unreachable | a probe that passes the import guard |

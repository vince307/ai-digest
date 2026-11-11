# Observability fixes — Plan Brief

> Full plan: `context/changes/observability-fixes/plan.md`
> Research: `context/changes/observability-fixes/research.md`

## What & Why

One fix slice for the open findings of the five observability audits (2026-11-07 … 2026-11-11), ordered by the
maintainer. Both CRITICALs (TR-1: a rate-limited video becomes terminal `unavailable`; D-1: nothing notices
production behind `main`) and the in-scope HIGHs make failures say their cause instead of a generic line, a wrong
class, or nothing. Non-roadmap: no roadmap row is touched.

## Starting Point

The engine's detail strings drop `cause` codes; the transcript chain ranks `unavailable` above `blocked`; the
summarise adapter ignores `is_error` and SDK error fields; the local CI can go green with a failed typegen and
mislabels gh errors; `ad-deploy-root` hides login/pull/smoke causes; `Deploy` skips silently and has no drift check.

## Desired End State

Every engine failure names class + transport code (key-redacted); blocked/rate-limited videos stay waiting; the
summarise batch reports auth, limit and API errors by name and counts what it did not reach; ci-local's status always
tells the truth; the deploy account logs `reason=`; `Deploy` explains every skipped deploy; `scripts/prod-drift.sh`
reports drift (0/1/2/4). Exit codes stay as documented everywhere.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Shared error text | `describeError` in `fatal.ts`, string `code` only, ≤ 3 cause levels, redact + scrub | one helper keeps test-plan risk #7 in one place | Research |
| TR-1 fix | rate-limit pattern before `UNAVAILABLE` + `blocked` ranked above `unavailable` | saves the video even if the primary also says "unavailable" | Research |
| T-4 detail | `proxy:` + deepest cause, old substring kept first | image smoke and README quote the old text | Research + Plan |
| SU-1 limits | `rate_limit` stops the batch (exit 1); `overloaded` keeps one retry | quota is account-wide; 529 is transient | Plan ([human] 6.14) |
| ad-deploy-root | text + `reason=` only, exit 1 kept | server and workflow update at different times | Research |
| `decide` job | additive, `always()` on dispatch / `ci-local` success, exits 0 | job ids and `if:` strings are pinned; rollback uses this file | Research |
| prod-drift.sh | stubbed tests only; profile § 5 entry left to the maintainer | the run may reach the server only through named scripts | Plan |
| `new_terminal=` | not added | the line already lists `unavailable=` / `age_restricted=` | Plan |
| Phases | six, all `tdd` | each has a red test today and one harness | Research + Plan |

## Scope

**In scope:** AS-1/AS-3/P-2, AS-2/P-3/PL-2, P-5 (truncated), TR-5, P-4, T-11; TR-1, T-4, T-5, T-7, P2/T-9/TR-3,
T-8/TR-2; SU-1, SU-2, SU-3 (visibility), SU-5; F6/P-1, C1, C4, F4/P-9, F5, C2; D-4, D-5, D-6, D-9; D-1, D-2, D-3,
D-11, D-12; docs, follow-ups (23 `Trigger:` lines), seam sweep.

**Out of scope:** S-07 server work (T-1 group, T-2, D-7, P5/P7/P9/T-13, P-6/SU-7, P-11); S-08 failure model
(SU-3 persistence, SU-4, TR-4, TR-6); T-3 proof; C3; P-5 zero-channel; the remaining MEDIUM/LOW rows; any migration
or data fix.

## Architecture / Approach

Strings, counts and classifications at existing boundaries, each behind its existing seam (fake fetch, yt-dlp
harness, fake `query`, gh/docker stubs, `AD_DEPLOY_TEST_PATH`, `AD_OPS_SSH`), plus extract-and-run tests for
workflow steps. Engine first (the shared helper), then CI, server script, workflow + drift + docs.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Engine error descriptions (tdd) | `describeError`, fatal handlers, per-video catch, `truncated=` | leaking the key through a cause message |
| 2. Transcript classification (tdd) | TR-1 rank + pattern, deep proxy cause, matched line, `degraded=`, per-half cap | image smoke substring; more retries |
| 3. Summarise SDK boundary (tdd) | auth/limit/API-error classification, stderr tail, `not_tried=`, `no_transcript=` | unproven live CLI sequences |
| 4. Local CI signal (tdd) | split gate, 422-only unknown, pre-pending `error`, orphan record, retry, ps-checked lock | stub harness changes |
| 5. Deploy account diagnostics (tdd) | login/pull/smoke causes, `reason=`, prune warnings | reaches prod only after reinstall |
| 6. Workflow, drift, docs, sweep (tdd) | `decide` job, `::error::` steps, `prod-drift.sh`, AGENTS/README, follow-ups | breaking rollback's workflow |

**Prerequisites:** branch `feat/observability-fixes`; Docker for the image smoke, container test, shellcheck, actionlint.
**Estimated effort:** six agent sessions, one per phase.

## Open Risks & Assumptions

- Runtime shapes pinned with fakes only: Claude CLI on expired token / limit / 529; YouTube primary reason under rate
  limit; tinyproxy wording; conclusion of an all-skipped `Deploy` run.
- Already-misclassified `unavailable` rows stay terminal (no data fix).
- `[human]`: reinstall `deploy/ops/`; first live `prod-drift.sh` + profile § 5 decision; C3; T-3; the rate-limit stop
  vs the PRD's per-item rule.

## Success Criteria (Summary)

- Local gate green at baseline + 1 test file; image smoke, container test, shellcheck, actionlint clean.
- The ship's `Deploy` run shows the `decide` notice and still deploys.
- Every deferral has a `Trigger:` in `follow-ups/review-fixes.md`.

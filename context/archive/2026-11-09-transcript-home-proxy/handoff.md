# Handoff — `transcript-home-proxy` (slice F-03)

Written by the `/10x-impl-review` step of run `2026-11-09-f02-f03`, final pre-merge state written by the ship step (archive + ship). Full-plan review of phases 1-4: APPROVED, `MERGE: CLEAR` (0 critical, 2 warnings fixed in the runbook by `9f52421`, 5 observations). The next agent must not get wrong: at archive F-03 becomes `in-progress` (never `done`), S-03 stays `proposed` (plan "Archive handling (roadmap)"), and no real proxy address or password is in the repo. Archived to `context/archive/2026-11-09-transcript-home-proxy/` (`change.md` `archived`), roadmap F-03 `in-progress`.

## 1. State

| | |
|---|---|
| Branch | `feat/transcript-home-proxy`, cut from `main` at `be799a5` |
| Commits | `main..HEAD`: docs commits + `f97dfd7` (P1) + `7ea69e6` (P2) + `34b6c43` (P3) + `442107e` (P4) + `a342b44` (epilogue) + `9f52421` (impl-review fix) + this step's docs commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-09-f02-f03/run-log.md |
| `change.md` status | `archived` (commit `chore(archive): zamknij transcript-home-proxy`) |
| Roadmap | F-03 `in-progress` (At a glance + `### F-03`), no `## Done` entry, Backlog F-03 Ready `no`; S-03 `proposed` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`: 11 (reviewer CI-at-ship 1.6, 2.8, 3.5; human 4.7-4.14) |
| Working tree | clean after the archive commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/transcript-home-proxy/reviews/impl-review.md` | review report: suites, breaks, security checklist, findings F1-F7, ends `MERGE: CLEAR — …` |
| `deploy/README.md` | § 14 step 3 (TCP `ok` does not prove tinyproxy `Allow` behind NAT; diagnosis), step 6 (replace host/port before pasting into § 12) — commit `9f52421` |
| `context/changes/transcript-home-proxy/follow-ups/review-fixes.md` | + #6 (`src/core/cli.ts` top-level catch without userinfo scrub; Trigger: S-03, S-07) |
| `context/changes/transcript-home-proxy/plan.md` | rows 1.5, 2.7, 4.6 ticked |
| `context/changes/transcript-home-proxy/change.md` | `status: impl_reviewed` |
| `context/changes/transcript-home-proxy/handoff.md` | this file |

## 3. Verification

All observed in this step (sandbox disabled for pnpm, Vitest, Docker).

| command | result |
|---|---|
| `git branch --show-current` | `feat/transcript-home-proxy` |
| `pnpm lint` / `next typegen && tsc --noEmit --pretty false` / `pnpm build` | exit 0 / 0 / 0 |
| `node_modules/.bin/vitest run --passWithNoTests` | 23 files / 441 tests passed (baseline 22 / 395, +1 file, +46 tests) |
| shellcheck (AGENTS.md set + `ad-deploy*`) | exit 0, no output |
| installer container test (`ubuntu:24.04`) | exit 0; the three plan PASS lines + `ALL PASSED` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | exit 0 / exit 0, fake-proxy PASS line + `ALL PASSED`; no `ad-smoke-px` network or container left |
| Break A: userinfo scrub removed from `sanitizeDetail` | red (`sanitizeDetail scrubs userinfo…`), restored; confirms Phase 1 tdd RED evidence |
| Break B: tailnet upper bound removed in `read_proxy_file` | red (`refuses an address just above the tailnet range…`), restored; proves the numeric range is tested |
| Break C: `cleanup` dropped from the EXIT trap in `ad-ops-root` | 5 cases red (env-file removal, stale-file/lock), restored; proves removal on the real exit path |
| bash EXIT trap under TERM/HUP/INT | runs (rc 143/129/130); SIGKILL handled by the stale `find … -delete` under the lock |
| `9f52421` | README prose only; suites above stand |
| E2E | off (profile § 11) |
| Server / Pi / real YouTube | not touched (no `ssh ad-ops` call needed) |

## 4. Next command

none — shipped

## 5. Open

- Ship rows (CI at ship): 1.6 `scripts/ci-local.sh --log <PR head sha> gate` → `Test Files .* passed`, none `failed`; 2.8 `… ops-check` → `^PASS: probe-transcripts without APP_TAG exits 3 before docker$` before `ALL PASSED`; 3.5 `… image` → `^PASS: probe-transcripts through a fake proxy: ` before `ALL PASSED`.
- Human checklist (`deploy/README.md` § 14, after § 13): 4.7 Pi tinyproxy + ACL; 4.8 server file root:root 0600, `ssh ad-ops status` → `proxy_file=set`; 4.9 bridge→tailnet one-liner prints `ok`; 4.10 ops re-install; 4.11 new image (`Deploy` or § 6); 4.12 `ssh ad-ops probe-transcripts` → `proxy_file=set`, header `proxy=set`, no row with `Unable to connect to proxy` / `Request was cancelled.`, record § 12 row with host/port replaced; 4.13 close OQ2 and F-03; 4.14 confirm decisions.
- Archive: plan "Archive handling (roadmap)" — F-03 `in-progress`, S-03 `proposed`, Backlog note text fixed there; close `2026-11-08-server-transcript-probe` #1 with a pointer.
- Follow-ups: `follow-ups/review-fixes.md` #1-#6 (each with `Trigger:`).
- Risks: bridge→tailnet egress and tinyproxy `Allow` after NAT inferred (impl-review F2); `NODE_USE_ENV_PROXY` experimental; DNS-name proxy accepted (`read_proxy_file`, 4.14).

## 6. Autonomous decisions

- Skill continuation question ("Triage now / later / Done"): triaged in place (unattended). WARNINGs F1, F2 fixed (cheap runbook prose in `deploy/README.md` § 14); F3 to a follow-up; F4-F7 recorded. Would change: a maintainer preferring code-level fixes now.
- F3 (`src/core/cli.ts` top-level catch) left as OBSERVATION + follow-up rather than fixed: no probe path reaches it, and reusing `sanitizeDetail` there would truncate/flatten `fetch` errors. Would change: a path observed where a proxy URL reaches that catch.
- F4 (`hardpx` duplicate in `scripts/image-smoke.sh`) not refactored: cosmetic, would need another image smoke. Would change: a later edit of the hardening flags.
- Suites not re-run after `9f52421`: it changes Markdown only. Would change: any non-doc edit.
- No `ssh ad-ops status` call: nothing on the server changes the review (the new `ad-ops-root` is not installed there). Would change: a need to read server state.
- **Archive despite 11 pending Progress rows** (ship step): chosen — `Continue archiving` (the skill's `(Recommended)` label: 0 automated, 11 manual). Rejected — `Resume implementation`, `Cancel`. Why: 1.6, 2.8, 3.5 are `(CI at ship)` rows ticked by the ship step from the ci-local logs; 4.7-4.14 are `[human]` rows = the post-run checklist (`deploy/README.md` § 14, after § 13), not a blocker. Would change: a pending automated row.
- **No SHA repoint at archive** (ship step): every cited sha is an ancestor of the branch head and the PR merges with `--merge`, so the shas stay valid. Would change: a squash merge.
- **Roadmap override** (ship step): F-03 `in-progress`, not `done`; no `## Done` entry; Backlog F-03 Ready `no` with the step prompt's note (it overrides the plan's longer wording); S-03 stays `proposed`. Why: plan "Archive handling (roadmap)", contract Change 2. Would change: a green re-probe through the proxy (then `/10x-roadmap` sets `done`).
- **Earlier follow-ups** (ship step): `2026-11-08-server-transcript-probe` #1 gets a `Closed 2026-11-09 by change transcript-home-proxy` line; its #3 and `2026-11-08-vps-agent-ops` #2 get a "still open" pointer to row 4.12 (plan "Archive handling (roadmap)"). Would change: nothing.

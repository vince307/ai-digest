# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-impl-review audit-fixes-ob158` step: full-plan review of phases 1-4, `MERGE: CLEAR`, `change.md` status `impl_reviewed`. Do not tick 3.7/4.7 before the ship step reads the `ci-local` logs, and never tick the `[human]` rows 4.8/4.9.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | Phases `031472d`, `ae05e4d`, `bff8573`, `95cbe74`; impl-review fix `923e9cf`; docs commits incl. this one |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-17-landing-obs-s07-s08/run-log.md |
| `change.md` status | `archived` (ship step) |
| `## Progress` rows remaining | 4 (`grep -c '^- \[ \]' plan.md`): `[reviewer] (CI at ship)` 3.7, 4.7; `[human]` 4.8, 4.9 |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-ob158/reviews/impl-review.md` | review report: APPROVED, 0 critical, 0 warnings, 3 observations (F1 fixed), evidence and breaks, ends `MERGE: CLEAR — …` |
| `deploy/ops/ad-ops-root` | `portal_ready` header comment now names the chat-word survivors (923e9cf, comment only) |
| `context/changes/audit-fixes-ob158/plan.md` | rows 1.5, 2.5, 3.6, 4.6 ticked (`— impl-review 923e9cf`) |
| `context/changes/audit-fixes-ob158/change.md` | status `impl_reviewed` |
| `context/changes/audit-fixes-ob158/follow-ups/review-fixes.md` | + F2 (AGENTS.md mode list for `portal_chat=`, with `Trigger:`) |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit --pretty false` | OK |
| Vitest (sandbox disabled) | 117 files / 2560 tests pass; baseline 116 / 2456 → +1 file (`src/core/blogs/http.test.ts`), +104 tests (13 + 10 + 38 + 43 per phase handoffs) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok`; port 3100 free after |
| `pnpm exec playwright test` (full) | 55 passed (baseline 55, +0); ports 3102/3103 free before and after |
| shellcheck v0.11.0 over the ops/scripts list | exit 0 (again on `ad-ops-root` after 923e9cf: exit 0) |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED`, exit 0 |
| `ad-ops.test.ts` after 923e9cf | 153 passed |
| Break OB-158: `transportTags` back to `levels.slice(1)` | 9 red (dns/refused/reset/tls through the real guarded transport, checkFeed message, raw/abort tag rows); restored |
| Break OB-147: `words.cause` line removed in `turn.ts`; map applied over `deadline` in `share.ts` | 4 red (timer, run-active, disconnect, Stop); 1 red (hung generator); restored |
| Break OB-149: `chat=*` case disabled in `ad-ops-root`; `no_token` as image in `prod-verify.sh` `chat_class` | 12 red in `ad-ops.test.ts`, `ai-digest-run.test.ts` green (fixtures bind each parser separately); 5 red (quiet production rows); restored |
| Meta-check | the breaks hit the real shell scripts (stub `ssh`/docker harness) and the real `createGuardedFetch`/`execute`, so they prove production lines, not mocks |

Rollout judged from tests only (nothing run against production): old `ad-ops-root` → missing-keys notice, exit 0; after reinstall `enabled none found ok ok` → exit 0, empty stderr.

## 4. Next command

`none — shipped`

## 5. Open

- `[reviewer] (CI at ship)` 3.7: `scripts/ci-local.sh --log <ship sha> ops-check` — `::: installer test` ends `ALL PASSED`, `::: shellcheck (<n> files)` no finding. 4.7: `--log <ship sha> gate` — Vitest step green incl. `scripts/prod-verify.test.ts`, `deploy/ops/ad-ops.test.ts`; plus the `ops-check` shellcheck section.
- `[human]` checklist after ship: [ ] 4.8 reinstall `deploy/` (runbook § 15, `install-ops.sh`); [ ] 4.9 `ssh ad-ops status` shows the five `portal_chat*`/`portal_share_db` keys and `scripts/prod-verify.sh <sha>` exits 0 without the `portal_chat keys missing` notice.
- Follow-ups in `follow-ups/review-fixes.md`: db-offsite-backup #4 (`cmd_status`), `turn.ts`/`share.ts` `execute` duplication (incl. `END_CAUSE`), F2 AGENTS.md `portal_chat=` mode list.
- `plan.md` `## Known risks` unchanged (`EPROTO` stays `other`; `add-source` timeout detail `AbortError ABORT_ERR`; store `busy` is EXTERNAL; `DB_TOO_NEW` notice vs Friday alarm).

## 6. Autonomous decisions

1. **Triage without asking**: no CRITICAL/WARNING; F1 (stale comment, `ad-ops-root` `portal_ready`) fixed because cheap and inside row 4.6's seam sweep; F2, F3 recorded/accepted. Would change: a reviewer reading F2 as a doc error worth an AGENTS.md edit now.
2. **Rows 1.5, 2.5, 3.6, 4.6 ticked** after performing them (diff of untouched files empty, parser regexes identical to the wrapper's, docs match `chat_class`). Would change: a seam found later in the CI logs.
3. **F1 committed as `fix(…)`** although an observation: it changes a file under `deploy/`, so it rides the same reinstall. Would change: none.
4. **E2E run once at slice level** (plan said no phase needs it) per step prompt: 55/55. Would change: none.
5. **Archive despite 4 pending Progress rows** (ship step; `/10x-archive` warning `0 automated, 4 manual`, `Continue archiving (Recommended)`). 3.7/4.7 are `[reviewer] (CI at ship)` rows ticked in the archived plan from the `ci-local` logs after the push; 4.8/4.9 are `[human]` post-ship checklist rows (reinstall of `deploy/` and the status check) that only the owner can run after the deploy, so they cannot block the archive. No SHA repointing: the phase SHAs live on this branch and the PR merges with `--merge`, so they stay in `main` history. Would change: a squash merge (then repoint).

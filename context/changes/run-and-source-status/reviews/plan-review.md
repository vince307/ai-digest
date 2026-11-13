<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Run and source status (M-2 S-02)

- **Plan**: context/changes/run-and-source-status/plan.md
- **Mode**: Deep (code checks done inline: a handful of targeted reads, no sub-agent)
- **Date**: 2026-11-13
- **Verdict**: SOUND after triage (REVISE before: 2 critical fixed in plan)
- **Findings**: 2 critical, 4 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS (F7 observation) |
| Blind Spots | WARNING (F3, F4, F5, F6) |
| Plan Completeness | FAIL → fixed (F1, F2) |

## Grounding

Grounding: 8/8 paths ✓ (`deploy/systemd/ai-digest-run.sh`, `ai-digest-run.test.ts`, `scripts/image-smoke.sh`,
`playwright.config.ts`, `next.config.ts`, `src/core/db/open.ts`, `src/core/portal/login.ts`, `src/core/cli.ts`),
symbols ✓ (`waitingVideos(now)`, `countExhausted`, `waitingForSummary`, `countNoTranscript`, `waitingPosts`,
`countPostsExhausted`, `eligible(now)` with `held`/`oldestHeld`, `failing(prev)`, `POST_BATCH_CAP` not exported,
`outputFileTracingIncludes` two tracks, portal describe pins one ` -v` and `not.toContain(${appDir}/root)`, `step`
post-timeout `docker rm -f`, `mode_check` 560 s comment, `TimeoutStartSec=10min`), brief↔plan ✓ (6 phases, same drivers).
Both containers run as `USER node` (uid 1000, `Dockerfile`); the engine image copies all of `src/core` (the new track
reaches the engine image without a Dockerfile change). Main is `c1409ce` = branch base; `673076f`..`c1409ce` touched
`open.ts` (`probeDatabase`), readiness and prod-verify, nothing the plan contradicts.

CI evidence re-read in this step (`scripts/ci-local.sh --log 029dd7e762c24359024d337bf7472e0ed74887b8 <job>`,
sandbox disabled): image `PASS: portal opens portal.db in the image (user_version 1)`, `PASS: portal healthy under the
server flags`, `ALL PASSED`; gate ` Test Files  66 passed (66)` (with ANSI colour codes; the row's regex
`Test Files .*passed` still matches); ops-check `PASS: systemd units installed and verified`, `ALL PASSED`. Rows 4.7
and 4.8 are grounded.

Follow-ups with `Trigger:` naming S-02: owner-login-link #1, #6 and (re-triggered by portal-readiness-classify) #2,
portal-readiness-classify F3, portal-login-readiness OB-52 and F3 — all in (P1, P4). OB-54/55/56/57 out with an owner
decision (PR #68: readiness/alarms unchanged) or a narrower re-trigger; audit-fixes-batch PL-3 narrowed (tag on the run
record); first-video-fetch items are M-1 IDs. Deferrals convincing.

## Findings

### F1 — Phase 1 changes the route gate but skipped E2E

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 — `Full e2e in phase gate`
- **Detail**: P1 § 5 makes `src/core/portal/login.ts` keep one `portal.db` handle per process. `hasSession` is what `src/proxy.ts` calls for every route with a session cookie, so P1 changes route behaviour (login, verify, every gated page), yet the line said `no`.
- **Fix**: `Full e2e in phase gate: yes` plus a `Full e2e why:` line; criterion and Progress 1.5 say "including e2e".
- **Decision**: FIXED

### F2 — `engine.setup.ts` would also run inside the `setup` project

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 § 3 E2E engine seed; Critical Implementation Details
- **Detail**: `playwright.config.ts` project `setup` has `testMatch: /.*\.setup\.ts/` (a recorded field the plan keeps untouched). A new `tests/e2e/engine.setup.ts` matches it, so the seed would run twice — once in `engine-seed`, once in `setup` in parallel with `auth.setup.ts` (`fullyParallel: true`) — inserting duplicate items/runs or racing the login landing on `/`.
- **Fix**: name it `tests/e2e/engine.seed.ts`, project `engine-seed` `testMatch: /engine\.seed\.ts/` (outside both `setup`'s regex and `chromium`'s default spec match); the seed also refuses an empty, relative or repo-`data/` root.
- **Decision**: FIXED

### F3 — The rw `data/` mount is a code-level, not a privilege-level, write barrier

- **Severity**: ⚠️ WARNING
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: Blind Spots
- **Location**: Phase 4 § 1; Autonomous decision 2; `[human]` 5.11 (c)
- **Detail**: The proof "portal never writes `ai-digest.db` / `runs.db`" (readonly flag, `SQLITE_READONLY`, byte-identical file after reads) is real for the portal's code paths. But the portal container runs as uid 1000 (same as the engine) with `$APP_DIR/root/data` writable, so any code in the public process that bypassed `openReadOnly` (a bug, a dependency, an RCE) could alter or delete both files. Narrower options checked: an `-shm`-only mount does not exist; a different portal uid with group write would leave a portal-created `-shm` unwritable for the engine; an engine-written snapshot is stale and adds a write path. Contained: `sources.yaml`, `digest/`, `backup-staging/` are under the `:ro` mount, `secrets.env` and the root-owned `backups/` are outside `root/`.
- **Fix**: Keep the mount (no workable narrower option); state the blast radius in the 5.11 (c) criterion text and in plan `## Known risks` so the owner decides knowingly.
- **Decision**: FIXED (recorded; owner row 5.11)

### F4 — Record call bound left unbounded docker calls; check budget margin thin

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (wrapper ordering); Phase 3 § 3
- **Detail**: `timeout --kill-after=5 15 docker run` kills only the docker client (the wrapper's own `step` comment says so and follows it with an unbounded `docker rm -f`). Without a bounded pre/post remove, a hung record container keeps its name (next record fails "name in use") and the 20 s bound is not the real bound. The `mode_check` sum becomes 580 s of 600 s, with unbounded `systemctl`/`docker image inspect` calls in the last 20 s; on `TimeoutStartSec` systemd kills the unit → `ai-digest-alert@` sends the check alarm (false alarm, never silent; final line missing). Also the planned `record=failed exit=<rc>` line carried a second `exit=` beside the run's own final line.
- **Fix**: pre `timeout 2 docker rm -f`, `timeout --kill-after=3 12 docker run`, on 124/137 `timeout 3 docker rm -f` (≤ 20 s total, test expects the rm), never `die` from inside; line renamed `record=ok|failed record_exit=<rc>`. Margin and timeout behaviour in `## Known risks`.
- **Decision**: FIXED

### F5 — Exact version gate shows "unavailable" after any future engine migration until the next run

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Autonomous decision 9; Phase 1 § 2
- **Detail**: Older file → `DB_TOO_OLD` → unavailable. Not hit in this slice (no engine migration), but the first deploy that ships 0009 leaves the dashboard unavailable until the next engine command migrates the file (up to the 05:00 daily).
- **Fix**: recorded in `## Known risks`; the slice that adds 0009 decides (additive-only + accept older, or a runbook step).
- **Decision**: ACCEPTED (Known risks)

### F6 — Bind mount pins `data/`; a cached handle pins the inode

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 § 1, § 3 (runbook § 17)
- **Detail**: Runbook § 17 restore moves `data/` aside; a running portal would keep reading the old directory/inode. Step 1 already stops the portal, so it is safe; `runs.db` stays in `data.broken-<date>`.
- **Fix**: recorded in `## Known risks`; no code change.
- **Decision**: ACCEPTED (Known risks)

### F7 — Reuse `open.ts` track counting and error codes

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 § 2
- **Detail**: `open.ts` already has `migrationCount(dir)` (with the `turbopackIgnore` read the standalone build needs) and a private `coded` helper; a second directory reader or error shape in `read-only.ts` would be pattern sprawl.
- **Fix**: P1 § 2 contract now names them.
- **Decision**: FIXED

### F8 — Phase 1 is the largest phase

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phase 1
- **Detail**: Opener, store `list()`, four extracted CLI helpers, `engineDbPath` across every `run-*.ts`, aggregator, schedule, format, two follow-ups. All small and test-first; within one agent, but `engineDbPath` in every `run-*.ts` is the optional part to drop if the phase runs long.
- **Decision**: RECORDED

### F9 — P6 `responseEnd < 1000 ms` on a cold standalone server

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 6 § 1
- **Detail**: The first request opens two handles and runs `eligible(now)` with zod; measure on a navigation after `setup` already landed on `/` (warm), or the assertion may flake.
- **Decision**: RECORDED

## Step-prompt questions

- **(a) rw `data/` mount.** `data/` holds `ai-digest.db` (+ `-wal`/`-shm`) and, new, `runs.db`; backups are root-owned in `$APP_DIR/backups`, staging under the `:ro` root. The no-write proof is real at the code level only (F3); no narrower workable mount exists; owner row 5.11 (c) now states the blast radius.
- **(b) Rollback.** Old image (`c1409ce`/`673076f`) + new wrapper: `record-run` hits `cli.ts` "Unknown command" exit 2 → `record=failed record_exit=2`, after the alert decision and stamp, `|| true`, bounded (F4), never `WORST`/`ALERT_REASONS`; old portal ignores `/srv/engine` and `AI_DIGEST_ENGINE_ROOT`. New image + old wrapper: no `AI_DIGEST_ENGINE_ROOT`, fallback `AI_DIGEST_ROOT=/srv/ai-digest` has no `data/ai-digest.db` (`fileMustExist`) → unavailable, no `runs.db` → none. `ai-digest.db` stays at 8. Sound.
- **(c) Check budget.** 560 + 20 = 580 of 600 s; worst case needs a full 300 s lock wait; on timeout the unit fails and the alert unit mails a false alarm (F4, Known risks).
- **(d) E2E seed.** Root = `$AI_DIGEST_E2E_DIR/root` (`mkdtemp`), never `data/`; seed now refuses empty/relative/repo-`data/` roots; ports 3102/3103 guarded by `playwright.config.ts` (3000/4321 throw); visual on 3101. Naming clash fixed (F2).

VERDICT: PROCEED — approach sound; two plan-completeness defects (P1 e2e line, seed file name) fixed in plan.md, risks of the rw mount, check budget and version gate recorded for the owner.

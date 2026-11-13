# Handoff — `run-and-source-status` (slice S-02), phase 4 done

Written by the `/10x-implement phase 4` step of run `2026-11-13-obsfix3-s02`. Phase 4 (portal engine mount, image smoke, runbook,
docs) is committed as `7d37a48`; rows 4.1–4.6 ticked, 4.7–4.11 are `[reviewer]`/`[human]`. Next is phase 5 (the dashboard); the
portal reads the engine only through `src/core/db/read-only.ts`.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` |
| Commits | earlier steps, `7d18264` (P1), `9bf3728` (P2), `281dd61` (P3), `7d37a48` (P4), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 26 (P4: 4.7–4.11 `[reviewer]`/`[human]` open) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `mode_portal` args gain `-v $APP_DIR/root:/srv/engine:ro -v $APP_DIR/root/data:/srv/engine/data` (after the state mount, outside `PORTAL_FLAGS`); missing or symlinked `root/data` is `die` (exit 3); `PORTAL_FLAGS` gains `-e AI_DIGEST_ENGINE_ROOT=/srv/engine`; header comments rewritten |
| `deploy/systemd/ai-digest-run.test.ts` | harness creates `root/data`; the portal mount case now pins exactly three `-v` in order plus the env name; new case for missing/symlinked `root/data`; flag-set equality with `portal_flags` unchanged |
| `scripts/image-smoke.sh` | `portal_flags` gets the env name; engine container (`check-sent`, `record-run`) fills a temp root; the portal gets the two engine mounts; new PASS lines (below); temp root removed on exit (container fallback for uid 1000 files) |
| `deploy/README.md` | § 15 580 s and the `record=` line, new § 16 block „Silnik w portalu”, § 17 `runs.db` not backed up |
| `AGENTS.md` | `record-run` entry, `status/`, `read-only.ts`, `runs.ts`+`runs-migrations/`, portal mount and `AI_DIGEST_ENGINE_ROOT`, tolerance policy, root page = dashboard |
| `context/changes/run-and-source-status/follow-ups/review-fixes.md` | new, 6 follow-ups each with `Trigger:` |
| `context/archive/{2026-11-13-owner-login-link,2026-11-13-portal-readiness-classify,2026-11-13-portal-login-readiness,2026-11-11-audit-fixes-batch}/follow-ups/review-fixes.md` | `Closed by run-and-source-status` lines (#1, #2, #6, F3, OB-52, PL-3 narrowed) |

## 3. Verification

| Command | Result |
|---|---|
| `vitest run deploy/systemd scripts` (sandbox off) | 17 files, 587 passed |
| full `vitest run` | `Test Files 73 passed (73)`, `Tests 1685 passed` = baseline 73/1684 + 1 test (new `root/data` refusal case; the mount case was rewritten) |
| `pnpm lint && format:check`, `next typegen && tsc --noEmit` | clean |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | ok |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` (Rosetta) | `ALL PASSED`; new lines `PASS: record-run in the image: runs.db user_version 1`, `PASS: portal reads the idle engine database read-only (user_version 8, write refused)`, `PASS: portal engine root read-only, data writable`, plus `PASS: portal refuses a missing engine database and creates nothing`; pinned `ready 503 … db=ok version=0/1` line unchanged; no container left |
| `install-ops.test.sh` | `ALL PASSED` |
| shellcheck (AGENTS.md command) | exit 0 (one SC2054 found and silenced in the smoke) |
| `validate-rule-files.sh` | PASS; `grep -n '510 s' deploy/README.md` empty; 6 `Trigger:` lines |
| E2E | skipped (phase says `Full e2e in phase gate: no`; no `src/app`, `src/proxy.ts`, `tests/e2e`, `playwright.config.ts` change) |
| Break 1: `:ro` dropped from the wrapper root mount | wrapper case red (`expected [ …(3) ] to deeply equal [ …(3) ]`); restored (cmp) |
| Break 1b: `:ro` dropped from the smoke root mount | `FAIL: engine mounts behave as 'root written data writable'`; restored (cmp) |
| Break 2: `root/data` mount dropped in the smoke | `FAIL: the portal cannot read the idle engine database` with `code: 'SQLITE_CANTOPEN'` (research experiment A reproduced); restored (cmp) |
| Meta-check | break 2 shows the rw `data/` mount is what makes the idle read work (a `:ro` only mount cannot create `-shm`/`-wal`); break 1/1b show the read-only line fails when the root is writable. The wrapper test pins the flags, the smoke proves behaviour with its own copy of the two mounts (not generated from the wrapper) |
| Native arm64 check | `node:22-bookworm` (arm64, Docker local image, no pull): nested `:ro` root + rw `data/`: root write `EROFS`, readonly open of the idle WAL db reads 1 row, write refused. Used `node:sqlite` (the image is amd64-only); a `:ro`-only mount also read here because the earlier run left `-wal`/`-shm`, so it does not reproduce research A, which stays Rosetta/Desktop evidence |

## 4. Next command

`/10x-implement run-and-source-status phase 5`

## 5. Open

- 4.7, 4.8 `[reviewer]` (CI at ship: image log regex lines, gate and ops-check logs); 4.9 `[human]` Deploy build smoke on the native runner; 4.10, 4.11 `[human]` server reinstall in the § 15 window, § 16 enable, live proof.
- AGENTS.md already says the root page is the dashboard and `status/` readers exist; the page itself arrives in P5 (until then `src/app/page.tsx` is the kit mark): P5 must make that sentence true.
- The smoke's engine mounts mirror the wrapper's by hand; the wrapper test does not compare them (only `PORTAL_FLAGS` vs `portal_flags`).
- Closing lines in the archive files are slice-level: OB-52 closes only when P5 ships the dashboard copy.
- Follow-ups for later: `context/changes/run-and-source-status/follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Driver `impl`** as planned; execution in this context (no subagent delegation prompt answered by a human).
2. **Manual gate / commit message / next phase prompts**: committed the planned set only, proposed message, stopped after P4.
3. **Smoke engine root is world-writable temp (`0777`)**, files made by uid 1000 containers; cleanup falls back to a container `rm` when the host user cannot delete them. Would change: a CI host where even that fails.
4. **Missing-database proof is a `docker exec` open with `fileMustExist` in the portal container**, because the dashboard page does not exist before P5. Would change: P5 adds a page-level smoke.
5. **`PORTAL_FLAGS`/`portal_flags` carry only `-e AI_DIGEST_ENGINE_ROOT=/srv/engine`**; the two mounts stay outside them (plan contract), so the equality test is unchanged.
6. **Smoke output matched with `grep -qx` on a line**, because `docker run` under Rosetta prints a platform WARNING on stderr that the `2>&1` capture includes.

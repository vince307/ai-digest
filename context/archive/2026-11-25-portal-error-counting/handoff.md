# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-impl-review portal-error-counting` (run `2026-11-24-audit-fixes-3`). All six phases reviewed; two CRITICAL findings (image smoke red on the new `settings_db=` readiness line; journal numbers able to abort the daily run) fixed in `f90344a`; `MERGE: CLEAR`. The next agent must not get wrong: rows 6.6 (CI at ship) and 6.7 (after deploy) stay open for the ship step, and the server gets the new wrapper and `ad-ops-root` only through `DEPLOY_CMD`'s reinstall.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, from `main` at `02bd102` |
| Commits | phases `d8c01d9`, `fd4bd8f`, `2ab3488`, `98d4880`, `8ab1726`, `7d4ef9f`; review fix `f90344a`; this docs commit on top |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-24-audit-fixes-3/run-log.md (ship step pushes, opens the PR, runs ci-local, merges and deploys after this archive) |
| `change.md` status | `archived` (by `/10x-archive` in the ship step) |
| `## Progress` rows remaining | 14 (`grep -c '^- \[ \]' plan.md`): 12 `[human]`, `[reviewer]` 6.6 and 6.7 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-counting/reviews/impl-review.md` | review report, `Reviewed phases: 1, 2, 3, 4, 5, 6`, ends `MERGE: CLEAR` |
| `scripts/image-smoke.sh` | readiness regex gains `settings_db=absent` (F1) |
| `deploy/systemd/ai-digest-run.sh` | `portal_count` and the `dropped` loop sum only 1–6 digits, base 10 (F2) |
| `deploy/systemd/ai-digest-run.test.ts` | row „planted journal numbers never abort the daily run” |
| `deploy/README.md` | § 16 write-fault sentence corrected (F3) |
| `src/core/usage/write-faults.ts` | header: half-open lets calls through until the first write result (F3) |
| `AGENTS.md` | `portal_settings_db=`/`portal_usage_db=` status keys with verify classes, `settings-db`/`usage-db` check reasons (F4) |
| `src/instrumentation.ts` | header names the process listeners (F4) |
| `context/changes/portal-error-counting/follow-ups/review-fixes.md` | F5, F7, F9 with `Trigger:` |
| `context/changes/portal-error-counting/plan.md` | rows 4.5, 5.5, 6.4, 6.5 ticked |
| `context/changes/portal-error-counting/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typegen + tsc (after fixes) | ok |
| Vitest (sandbox off) | 206 files / 3875 tests (main baseline 202 / 3751: +4 files, +124 tests; +1 from this step) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| Full E2E | 113 passed (baseline 113, +0), run on the code incl. the fixes |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh` | FAIL before `f90344a` (readiness body), then `ALL PASSED` (49 PASS) |
| shellcheck v0.11.0; `install-ops.test.sh` | rc 0; `PASS: systemd units installed and verified`, `ALL PASSED` |
| Deliberate break (Phase 4 a re-executed) | `noteUsageWriteOk()` removed → `expected 2 to be +0`; restored |
| Deliberate break (F2) | old wrapper with the new row → `expected '' to be 'faults=10 …'` (run aborted); restored; proves the real bash arithmetic |
| `ssh ad-ops runs` (read-only, once) | 20 portal lines: EREs hit `start` 7, `restart` 6 (all exit 143 → `restarts=0`); real wrapper code prints `… faults=0 … restarts=0 oom=0 starts=7 dropped=0` |
| Migrations / hook bypass / `Dockerfile` | none / none / unchanged |
| Background processes | none left (ports 3100, 3102, 3103 free) |

## 4. Next command

`none — shipped`

## 5. Open

- `[human]` rows: 1.7 (cookie-presence caller; see F5), 2.5, 3.5–3.10, 4.6, 4.7, 5.6, 5.7.
- `[reviewer]` 6.6 (CI at ship): `scripts/ci-local.sh --log <sha> ops-check` shows `PASS: systemd units installed and verified` and `ALL PASSED`. 6.7 (after deploy): `ssh ad-ops runs` `run: mode=daily portal_errors=… faults=… starts=…`; `ssh ad-ops status` `portal_settings_db=`, `portal_usage_db=`.
- Follow-ups in `follow-ups/review-fixes.md`: F5 `callerFromCookieHeader` forged cookie, F7 `optionalStoreLines` no `DB_TOO_NEW`, F9 `describeOne` throwing getter; earlier `usage_db=write_fault` persistence.
- No DESIGN-GAP added.
- Archived with the 12 `[human]` rows and `[reviewer]` 6.6/6.7 open: `[human]` rows are a post-run checklist for the owner (listed in the PR's „Dla właściciela produktu”), 6.6/6.7 are ticked by the ship step / orchestrator from CI and `ssh ad-ops` evidence. Follow-up triggers restated: F5 — the owner rejects row 1.7, or a `portal-errors` mail whose owner counts match no owner activity; F7 — the next change touching a store track or `optionalStoreLines`; F9 — the next change in `src/core/portal/log.ts`; `usage_db=write_fault` persistence — the owner decides with row 5.7.

## 6. Autonomous decisions

- **Triage done in place** (no AskUserQuestion): CRITICAL F1, F2 and cheap WARNING F3, F4 fixed in one commit `fix(portal-error-counting): poprawki z impl-review`; F5 deferred because the plan already put that exact trade-off to the owner (row 1.7). Would change: the owner rejecting row 1.7.
- **F2 rated CRITICAL** although the planted line needs Next to print free text starting `portal: …`: the consequence (no daily stamp, no other reason) is the guardian itself failing. Would change: proof that the portal tag never carries foreign text.
- **A 7+ digit count is ignored, not clamped**: simplest bound with no new arithmetic. Would change: real dedup counts above 999 999 per line.
- **Row 5.5 ticked** with F8 noted: `prod-verify` parses status keys, not the readiness body. Would change: the owner reading the row as „verify must loop the fixtures too”.

<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Side-effect-free portal readiness probe and the right "who fixes it" class (OB-63, OB-64, OB-66)

- **Plan**: context/changes/portal-readiness-classify/plan.md
- **Mode**: Deep (code checked inline; no sub-agent: the risky claims sit in 6 files read directly)
- **Date**: 2026-11-13
- **Verdict**: REVISE → SOUND after the fixes applied below
- **Findings**: 1 critical, 2 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1–F3 |
| Plan Completeness | PASS |

## Grounding

Grounding: 9/9 paths ✓ (`src/core/db/open.ts`, `portal-auth.ts`, `db.test.ts`, `src/core/portal/readiness.ts` + test,
`scripts/prod-verify.sh` + test, `scripts/prod-deploy.sh` + test, `deploy/ops/ad-ops.test.ts`,
`deploy/systemd/ai-digest-run.test.ts`, `tests/e2e/portal-readiness.anon.spec.ts`), symbols ✓ (`openDatabase`, `migrate`
— per-file `db.transaction` + `user_version`, `openPortalDb`, `portalMigrationsDir`, `checkDb` `BEGIN IMMEDIATE;
ROLLBACK`, `dbWord`/`DB_CODES`/`CODE`, `describeDbError` keeps the code, `prod-verify` `db=SQLITE_*` rule, `prod-deploy`
`verify()` passes the code through, `PROD_DEPLOY_GH`), route at `673076f` present / at `72a0e4b` absent (`git cat-file
-e`), brief↔plan ✓ (brief's D6 row updated with F1).

CI evidence re-checked (sandbox disabled): `scripts/ci-local.sh --log 7435a4b1039c240f698d323ce2c022eb9ef18958 image`
shows `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `PASS: portal opens
portal.db in the image (user_version 1)`, `ALL PASSED`; `ops-check` shows `PASS: status works; sudo env_reset drops
AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH`, `PASS: systemd units installed and verified`, `PASS: ad-ops runs
through the forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED`; `gate` shows `Test Files
65 passed (65)`. Every `[reviewer] (CI at ship)` row names a job and a line actually seen.

Phase tags: P1 `Driver: tdd` (no probe, no `MIGRATION_FAILED`, no `E*` pass-through exist — a failing test can lead) and
`Full e2e in phase gate: yes` (changes what `/api/health/ready` answers) — right. P2 `Driver: tdd` (no `http=`, no
`unsupported`, no git check exist) and `Full e2e in phase gate: no` (shell scripts, docs, no rendered UI or route) —
right. Progress↔phase: P1 6 automated + 3 manual (1.1–1.9), P2 6 + 6 (2.1–2.12), one `## Progress`, no checkboxes in
phase bodies.

Follow-ups whose trigger names this change or a readiness/verify fix: portal-login-readiness "impl-review F2" (OB-66) —
included; "Two readiness parsers kept in step by hand" — test half included (shared fixtures), the trigger (body format
change) does not fire since the body stays byte-compatible; portal-walking-skeleton #6 / OB-67 (`portal_restart` skips
a `failed` portal) — deferred, justified: its trigger is "portal enabled on the server or a verify failed on
`portal_active=failed`", neither has happened (portal installed, not enabled), and it lives in `ad-deploy-root`, outside
the readiness path; db-offsite-backup #4 — trigger "next change to `cmd_status`" not fired (the plan edits
`portal_ready`/`portal_state` comments only, not the `cmd_status` body).

## Findings

### F1 — A local-checkout fault rolls production back (D6 exit 1)

- **Severity**: ❌ CRITICAL
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Desired End State (prod-verify bullet); Phase 2 § 3; D6; row 2.12
- **Detail**: The plan made `prod-verify.sh` exit 1 when `<want>` is not in the local repo and `portal_ready` is
  `unknown|unsupported`. `scripts/prod-deploy.sh` `verify()` passes the code through, and the ship step
  (step-prompts sub-step 6b) answers exit 1 with `PROD_ROLLBACK_CMD`. A commit missing from the Mac checkout says
  nothing about the image, so this is a rollback decided blind — the very misclassification class (OB-63/64/66) the
  slice removes. The ship contract already has the safe lane: "any other exit code → BLOCKED, no rollback (never act
  blind)"; gates.md treats anything but 0/3 as a failed step. The plan's own reason for rejecting "notice + exit 0"
  (hiding a readiness-dead image) does not apply to a distinct non-zero code.
- **Fix (applied)**: exit 5 = "cannot tell" (commit unknown or git failing) with the notice; `prod-deploy.sh` header
  documents 5 and `prod-deploy.test.ts` gains a pass-through case; runbook § 13 and AGENTS.md exit lists name it; row
  2.11 asks the maintainer's `--setup` refresh to add 5 to profile § 5 `PROD_VERIFY_CMD`/`DEPLOY_CMD`; D6 rewritten
  (exit 2 rejected: the argument is a valid sha and `prod-deploy` documents 2 as usage; exit 4 rejected: means
  unreachable); row 2.12 and the brief updated.
- **Decision**: FIXED

### F2 — Never-writes proof only on a rollback-journal file; production portal.db is WAL

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 1 success criterion 1.1; Critical Implementation Details
- **Detail**: `openDatabase` sets `journal_mode = WAL` (persisted in the file header), so every real `portal.db` is
  WAL. The plan's "no `-wal`/`-shm` left" assertion names "a closed rollback-journal file" only. In WAL mode the probe's
  own connection creates `-wal`/`-shm`; they vanish only if the probe is the last connection to close, and a second
  handle (the portal's login handle in the same process) must not be checkpointed or disturbed.
- **Fix (applied)**: 1.1 adds the same assertions (mtime, size, sha256, `user_version`, `journal_mode` still `wal`,
  no side files) on a WAL file created by `openDatabase` and closed, and with a second `openDatabase` handle open; a
  Critical Implementation Details bullet states the WAL facts; Open Risks records the crashed-WAL checkpoint case.
- **Decision**: FIXED

### F3 — Image smoke accepts any db word, so its "db=ok" PASS proves nothing about the probe

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: What We're NOT Doing (image-smoke excluded); rows 1.8 (now 1.9) and 2.10
- **Detail**: `scripts/image-smoke.sh` asserts `db=[a-z_A-Z]+( version=[0-9/]+)?`, so `db=EACCES` or
  `db=ERR_DLOPEN_FAILED` print the same PASS line "(config=invalid, db=ok)". Rows 1.9 (CI at ship) and 2.10 (native
  amd64 Deploy build) rely on that line as proof the probe works in the read-only container — the only place the new
  `accessSync`/open path runs under `--read-only --cap-drop ALL`. The client asks `/api/health/ready` before the
  bogus-cookie request that makes the proxy create `portal.db`, so the new probe must answer `db=ok version=0/1`.
- **Fix (applied)**: Phase 1 change § 4 pins `db=ok version=0/1 smtp=skipped$` (label unchanged); new automated row
  1.6 builds the image locally and runs the smoke, with a deliberate break (`checkDb` back on `openPortalDb` →
  `version=1/1`, red); manual rows renumbered 1.7–1.9; the exclusion list and row 1.7 now allow the regex edit only.
- **Decision**: FIXED

### F4 — An absent portal.db reads ready; a create failure surfaces only at the first login

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: D2; Open Risks
- **Detail**: With the file absent the probe checks the track in `:memory:` and `accessSync(W_OK|X_OK)` on the nearest
  existing ancestor, so permission, read-only mount and SQL faults are caught; only a create that fails after a passing
  `access` (ENOSPC/quota at the edge, a filesystem refusing WAL side files) waits for the first login. Acceptable for a
  weekly Friday check: one owner, the login page shows the failure, `describeDbError` keeps the code on the `portal:`
  line, and the image smoke proves the create path per image. The alternative (create the file) is OB-63 itself.
- **Fix**: none; Open Risks sharpened; owner confirms D2 in `[human]` row 2.12.
- **Decision**: ACCEPTED (recorded)

### F5 — Rollback targets keep their own (older) readiness words

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Migration Notes; Open Risks
- **Detail**: Data side is safe: no migration, the probe never writes, `673076f` (readiness via `openPortalDb`) and
  `72a0e4b` (login only) use the same portal track 0001 and engine `user_version` 8; the new `prod-verify` classifies an
  old image without the route by git (`72a0e4b` → route absent → notice, 0). But `673076f` still maps `EACCES` to
  `db=other`, so a rollback onto it with a broken state dir verifies 1 and the ship report says "rollback FAILED"
  while production runs prev_sha. Pre-existing, needs two faults at once, not fixable from the new image.
- **Fix**: recorded in Open Risks.
- **Decision**: ACCEPTED (recorded)

### F6 — Crashed-portal WAL frames get checkpointed by the probe's last close

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Desired End State ("never persists a write")
- **Detail**: If a crashed portal left committed frames in `-wal` with no open handle, the probe's close checkpoints
  them into the main file. That is SQLite recovery of already committed data, not a probe write, but it changes the
  main file's mtime; the never-writes tests use cleanly closed files.
- **Fix**: recorded in Open Risks.
- **Decision**: ACCEPTED (recorded)

## Answers to the step's questions

- (a) Exit 1 on a `<want>` missing locally was wrong: overturned to exit 5 (F1). Exit 2 would mislabel a valid sha as
  usage (and `prod-deploy` documents its own 2 as usage); a distinct code keeps the diagnosis and, via the ship
  contract's "any other code → BLOCKED, no rollback", never rolls back. `prod-deploy.sh` passes it through unchanged;
  profile § 5 text needs the maintainer's `--setup` refresh (row 2.11).
- (b) Acceptable for the weekly check (F4): faults that `access` and the in-memory track can see are caught; the rest
  surface at the first login with their code.
- (c) Holds only after F2: the only write is the rolled-back `user_version` pragma in `BEGIN IMMEDIATE`, the probe never
  sets `journal_mode`, and the tests now cover the WAL shape and a concurrent handle; crashed-WAL recovery recorded (F6).
- (d) Safe on data (no schema change, same tracks); classification of `72a0e4b` handled by git; `673076f`'s older words
  recorded (F5).

## Triage summary

Fixed: F1, F2, F3 · Accepted (recorded in plan Open Risks): F4, F5, F6 · Verdict after fixes: SOUND.

VERDICT: PROCEED — approach sound; the blind-rollback exit (F1), the WAL never-writes proof (F2) and the toothless image-smoke regex (F3) are fixed in plan.md, the rest recorded as risks with `[human]` row 2.12 naming the audit-literal deviations.

<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Side-effect-free portal readiness probe and the right "who fixes it" class (OB-63, OB-64, OB-66)

- **Plan**: context/changes/portal-readiness-classify/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-11-13
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 3 observations

Reviewed `git diff 673076f...HEAD` (P1 `4684901`, P2 `2a5ef1f`) plus the review fix `d90cec7`. Run `2026-11-13-obsfix3-s02`,
autonomous: triage decided in place (contract rule 1), no AskUserQuestion.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Suites re-run by the reviewer (sandbox disabled, on `6b52a39`; the fix `d90cec7` touches AGENTS.md only)

| Command | Result |
|---|---|
| `pnpm lint`, `pnpm format:check` | exit 0, exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` | `Test Files 66 passed (66)`, `Tests 1609 passed (1609)`; contract baseline 65 / 1511 → +1 file (`src/core/db/probe.test.ts`), +98 tests (P1 +26 = 1537, P2 +72 = 1609) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | exit 0; `PASS: /api/health/ready answers` … `portal-local: ok` |
| `pnpm exec playwright test` (full, cold; 3102/3103 free first) | `7 passed (11.8s)` = baseline 7; `portal-readiness.anon.spec.ts` both cases green; ports 3100/3102/3103 free after |
| install-ops container test | `ALL PASSED` (exit 0) |
| shellcheck (AGENTS.md command) | exit 0 |
| actionlint (AGENTS.md command) | exit 0 |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | build exit 0; image-smoke `ALL PASSED` incl. `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` on the pinned `db=ok version=0/1` regex and `PASS: portal opens portal.db in the image (user_version 1)` (Rosetta) |
| `validate-rule-files.sh` after the AGENTS.md fix | PASS, missing 0 |

**Deliberate break re-executed**: in `src/core/db/open.ts` `probeDatabase` the rolled-back `db.pragma(\`user_version = ${version}\`)`
replaced by a comment → `probe.test.ts` red: `× a 0444 file reads SQLITE_READONLY (the write is the proof, BEGIN IMMEDIATE
alone passes)` — `AssertionError: expected function to throw an error, but it didn't` (1 failed | 16 passed); restored
from a copy, `cmp` equal, tree clean. Meta-check: the injected-`SQLITE_READONLY` case stayed green (it proves the mapping,
not the write); the write proof is the `0444` case, which `skipIf(getuid() === 0)` skips in root-run CI, so only a
non-root run (this Mac) proves it — as the plan's P1 break note records (O3).

**Real fetch scripts executed**: the exact `js` strings of `ad-ops-root` `portal_ready` and `ai-digest-run.sh`
`portal_ready` run with `node -e` against a local HTTP server: 401 empty → `"http=401\n"`, 200 → `"http=200\nready=yes…"`,
503 → `"http=503\nready=no\n"`, exit 0 each. The fixture rows (which stub the exec output) match the real script shape.

## Seams P1 ↔ P2

- **`db=` vocabulary (grep-driven)**: `coded(…)` codes in `src/core/db/` = `DB_TOO_NEW`, `ENOTDIR`, `MIGRATION_FAILED`,
  `MIGRATION_GAP`, `MIGRATION_NAME`, `MIGRATIONS_MISSING`; `readiness.ts` adds `not_configured`, `busy`, `other` and passes
  `SQLITE_*`, `^E[A-Z]{2,15}$`, `^ERR_[A-Z_]{1,28}$`. Each of these plus representative extended codes (38 words) was
  fed through the parsers' filter `^[A-Za-z_]{1,32}$` (all pass) and the copied `prod-verify.sh` token test: external =
  `not_configured`, `busy`, `ENOTDIR`, `EACCES`, `EPERM`, `EROFS`, `ENOSPC`, `EDQUOT`, `EIO`, `ENOENT`, `SQLITE_CANTOPEN*`,
  `SQLITE_READONLY*`, `SQLITE_FULL`, `SQLITE_IOERR*`, `SQLITE_CORRUPT*`, `SQLITE_NOTADB`, `SQLITE_PERM`; image = `other`,
  `DB_TOO_NEW`, `MIGRATION_*`, `ERR_DLOPEN_FAILED`, `SQLITE_ERROR`, and the unlisted rare codes (O2). No word is
  unclassified or dropped.
- **Shared fixtures**: `deploy/readiness-fixtures.ts` `READINESS_FIXTURES` (21 rows) is imported by both
  `deploy/ops/ad-ops.test.ts` and `deploy/systemd/ai-digest-run.test.ts` and looped with `it.each`; the P2 break 2a/2b
  (handoff p2) turned both red independently.
- **Stale docs**: AGENTS.md still enumerated `ready=<yes|no|unknown>` "(not `yes` is an alarm)" and
  `portal_ready=yes|no|unknown` → F1, fixed. `version_mismatch` absent from `src/`; no "kept in step by hand" left.

## Ship-step safety (reasoned from the scripts; production not contacted)

- **Merge ship on the current server** (installed `ad-ops-root` predates #66 → `status` has no `portal=` key; portal unit
  not enabled): `prod-verify.sh <merge sha>` takes the `else` branch (`portal not enabled (portal=missing)`) and prints
  `ok`: **exit 0** when `app_tag` = merge sha and `image_present=yes`; 1 only on a real tag/image mismatch. Exit 5 is
  reachable only inside `portal == enabled` → **impossible** here. `prod-deploy.sh wait` passes the code through
  (`prod-deploy.test.ts` pins 3 and 5).
- **Rollback to `673076f`, portal enabled**: `git cat-file -e 673076f:src/app/api/health/ready/route.ts` → present. Healthy
  portal → `portal_ready=yes` → **exit 0**; route silent (`unknown`) → exit 1; a state-dir fault reads `db=other` in that
  image → exit 1 (plan Open Risks, plan-review F5, accepted).
- **Rollback to `72a0e4b`, portal enabled**: route **absent** at `72a0e4b` (checked). An `ad-ops-root` from #66 says
  `unknown`, the new one `unsupported`; both → git: commit known (ancestor of main), route absent → notice
  `readiness not available in 72a0e4b…` → **exit 0** (portal active, healthy, on the tag). A pre-#66 `ad-ops-root` →
  no `portal=` → exit 0. Before this slice the same case was exit 1 (OB-66).

## Rows

- Ticked: 1.7, 1.8, 2.7 (`— d90cec7`); 2.1, 2.3 got their missing sha `2a5ef1f`.
- Left open, confirmed concrete: 1.9 `[reviewer] (CI at ship)` → `scripts/ci-local.sh --log <sha> image`, line
  `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` (now pinned to
  `db=ok version=0/1`); 2.8 → job `ops-check`, `PASS: status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and
  AD_OPS_TEST_PATH`; 2.9 → job `gate`, `Test Files  66 passed (66)`. All quoted lines exist in `scripts/image-smoke.sh` /
  `deploy/ops/install-ops.test.sh`.
- `[human]` 2.10–2.12 not this step's.

## Hook integrity

`.claude/settings.json` (mtime 2026-10-10) and `.claude/hooks/*.sh` (2026-11-06/07) predate the run; no `--no-verify`
or muted hook in this slice.

## Findings

### F1 — AGENTS.md still listed the old readiness vocabulary

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence (seam sweep, P2 change 5)
- **Location**: AGENTS.md (`deploy/` bullet: "the check line ends `ready=<yes|no|unknown>` … (not `yes` is an alarm)";
  `ssh ad-ops status` sentence: `portal_ready=yes|no|unknown`)
- **Detail**: P2 appended the `unsupported` sentence but left both enumerations, so a reader would treat `unsupported`
  as an alarm, contrary to D5 and to `deploy/systemd/ai-digest-run.sh` `portal_line`.
- **Fix**: list `unsupported` in both places, alarm = anything but `yes` or `unsupported`.
- **Decision**: FIXED — `d90cec7`; `validate-rule-files.sh` PASS.

### O1 — A transaction-control statement in a migration would escape the probe's ROLLBACK

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/db/open.ts `probeDatabase` / `applyMigrationFile`
- **Detail**: pending files run inside `BEGIN IMMEDIATE … ROLLBACK`; a file with `COMMIT`/`BEGIN`/`END`/`VACUUM` would
  commit or break the outer transaction. No shipped file contains one (grep of both tracks).
- **Fix**: guard in `validatedTrack` or a track-grep test.
- **Decision**: DEFERRED — follow-up with `Trigger:` (first portal migration 0002).

### O2 — Unlisted rare codes default to the image class

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/portal/readiness.ts `dbWord`; scripts/prod-verify.sh token loop
- **Detail**: `db=EMFILE`, `ENFILE`, `EBUSY`, `SQLITE_PROTOCOL`, `SQLITE_NOMEM` pass through and roll back; by design
  (plan Open Risks: allowlist external, default image).
- **Fix**: none now.
- **Decision**: DEFERRED — follow-up with `Trigger:` (first live sighting).

### O3 — The write proof of the probe runs only off-root

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/core/db/probe.test.ts (`it.skipIf(process.getuid?.() === 0)` 0444 case)
- **Detail**: CI's gate runs as root, so the case that proves the rolled-back write is skipped there; the local
  (non-root) gate is the proof, re-executed in this review. Known and recorded in the plan.
- **Fix**: none.
- **Decision**: ACCEPTED.

MERGE: CLEAR — no open critical, every automated criterion re-run green (Vitest 66/1609, E2E 7/7, build, smoke, ops checks, image smoke), the only warning fixed in d90cec7, and the ship sequence verifies exit 0 on the current server and after a rollback to 673076f or 72a0e4b with a healthy portal.

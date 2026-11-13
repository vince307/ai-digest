# Handoff — `portal-readiness-classify` (slice fix:portal-readiness-classify)

Written by the `/10x-new` step of run `2026-11-13-obsfix3-s02`. The change folder exists with `change.md` (identity,
audit-claims table, follow-up scope, constraints); nothing else is written yet. The next agent must not take the
audit's OB-64 text literally: filesystem errors already log their code (`Error EACCES`); the misclassification is in
`readiness.ts` `dbWord` and `scripts/prod-verify.sh`, and a native-binding failure stays an image fault.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-readiness-classify`, cut from `main` at `673076f` |
| Commits | 2 on the branch: `4b94a9d` change identity, plus the handoff commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-readiness-classify/change.md` | Identity; source line; scope OB-63/OB-64/OB-66; 13-row "audit claim / repo now / correction" table; follow-up scope table; hard constraints; autonomous decisions |
| `context/changes/portal-readiness-classify/handoff.md` | This file |

Sources read (not on this branch): audit report via `git show origin/docs/observability-audit-2026-11-13-obsfix2:context/audits/observability/2026-11-13_1802-portal-login-readiness.md` (PR #67); owner decisions via `git diff main...origin/docs/human-decisions-2026-11-13` (PR #68: archived plans rows 6.9, 4.8, 4.12).

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-readiness-classify` |
| `node -e` `fs.mkdirSync` on an unwritable path | `Error EPERM` — fs errors carry a code that `log.ts` `CODE` accepts (claim #7 correction) |
| `node -e` `process.dlopen` of a missing `.node` | `Error ERR_DLOPEN_FAILED` (claim #8) |
| `git show 72a0e4b:src/proxy.ts` | `OPEN_PATHS` lacks `/api/health/ready`; `/api/*` → 401 with empty body (claim #11) |
| Local gate (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline on main at `673076f` (from the contract, inherited, unverified): lint OK; typecheck OK; unit 65 files / 1511 tests; build OK; smoke OK; e2e 7 passed |

No deliberate break: nothing testable was added.

## 4. Next command

`/10x-research portal-readiness-classify`

## 5. Open

- Research questions (from `change.md` § Autonomous decisions): read-only open of `portal.db` in `better-sqlite3`
  without creating the file, and the codes for a missing file / unwritable dir / bad migration SQL (`open.ts`
  `openDatabase`, `migrate`; `readiness.ts` `checkDb`); keeping a writability signal without migrating (`checkDb`
  `BEGIN IMMEDIATE`); telling "no route" (old image, 401) from "route silent" in both `portal_ready` functions
  (`deploy/ops/ad-ops-root`, `deploy/systemd/ai-digest-run.sh`) without trusting body text.
- `db=version_mismatch` becomes live once the probe stops migrating; its exit class in `scripts/prod-verify.sh` is a
  plan decision.
- The existing test "portal_ready=unknown … is the image's fault: exit 1" in `scripts/prod-verify.test.ts` changes
  meaning.
- Follow-ups left open with their triggers (see `change.md` follow-up table): portal-login-readiness F3 (`log.ts`
  `seen`), db-offsite-backup #4 (`ad-ops-root` `cmd_status`), owner-login-link #2/#6/#7, portal-walking-skeleton #3/#6
  (OB-67), portal-backup-watch #4, OB-46/48/50. Closed by this slice once implemented: portal-login-readiness F2 and
  the two-parser seam entry.
- Expected `[human]` rows: reinstall `deploy/` after the verified deploy (`ad-ops-root`, wrapper).
- No DESIGN-GAP (no UI). No migration expected.

## 6. Autonomous decisions

- **Next step research, not plan/frame** — chosen research (step prompt); rejected plan (skill default) and frame
  (audit already separates symptom and direction; owner fixed exit 1/3). Would change: an orchestrator prompt naming
  another step.
- **Scope = OB-63, OB-64, OB-66 + F2 + the two-parser seam** — rejected OB-67, OB-68/69, OB-74, F3. Why: step prompt
  limits to the three HIGH findings and follow-ups on the same code; the others live in `ad-deploy-root`, `cmd_runs`,
  `log.ts` (no edit needed). Would change: research showing OB-66 needs a `no_route` word from OB-74 (pull only that).
- **Native-binding failure stays exit 1** — rejected the audit's broad "code-less = external" reading; a rollback
  fixes a binding that does not load. Would change: a code-less error a rollback cannot fix.
- **No migration, no design-kit work** — probe mode and words are code; no screen touched. Would change: a plan that
  stores probe state in `portal.db` or changes login copy.
- **No roadmap edit** — non-roadmap fix slice (step prompt). Would change: none.
- **No clipboard copy of the next command** (the skill's `pbcopy` step) — an autonomous step has no user clipboard;
  §4 carries the command. Would change: none.

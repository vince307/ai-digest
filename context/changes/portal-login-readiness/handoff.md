# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-research` step of run `2026-11-13-obsfix2`. `research.md` answers unknowns (a)–(f) with sources,
two local experiments (Next 16 scratch build, `ad-plr-*` containers) and a 4-phase shape; no product code. The one thing
the next agent must not get wrong: readiness (`/api/health/ready`, dynamic via `await connection()`) is **reported, never
wired to `health_js`** (liveness kill), and its SMTP verify runs only with `?smtp=1` from the Friday `portal_line`, never
from `ad-ops status`/`prod-verify`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | 2 on top of `72a0e4b`: change identity, `docs(portal-login-readiness): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files staged by path) |
| Roadmap | none: non-roadmap fix change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-login-readiness/research.md` | Research: recommendations (a)–(f), evidence, phase shape, open questions |
| `context/changes/portal-login-readiness/change.md` | Frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/portal-login-readiness/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| Scratch Next app (repo's Next 16.4.6, `next build --webpack`, standalone on 3109) | static GET `○` + `x-nextjs-cache: HIT`; `await connection()` and `request.headers` GET `ƒ`; `export const dynamic` fails the build under `cacheComponents`; `register` runs eagerly at start; throw → server stays up, 500s; `process.exit(1)` → exit 1. Turbopack not tested (symlinked `node_modules` refused) |
| `ad-plr-*` containers from `ai-digest:local` with production portal flags | write to `/proc/1/fd/2` from health cmd and `docker exec` (uid 1000, `--init`, `--cap-drop ALL`) appears in `docker logs`; with `--rm` `docker inspect` after exit = no such object; without `--rm` `exit=137 oom=false`, `Health.Log` readable. All `ad-plr-*` removed (`docker ps -a` shows none) |
| `grep` for migration-error text consumers (`src`, `deploy`, `scripts`, `tests`) | only `src/core/db/db.test.ts` `/newer/` |
| Gates (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline inherited, unverified |

No deliberate break: nothing testable was written. The scratch app dir `…/scratchpad/plr-next` remains in the session
scratchpad (removal denied by the permission prompt); no server is running (port 3109 freed by the agent).

## 4. Next command

`/10x-plan portal-login-readiness`

## 5. Open

- Plan decisions listed in `research.md` § Open Questions: `db=busy` → `ready=no` (recommended); OB-45 vehicle =
  readiness `?smtp=1` from `deploy/systemd/ai-digest-run.sh` `portal_line` (recommended) vs `check-mail --transport-only`.
- Unproven: `OnFailure=` merge into a running `ai-digest-alert@.service` (the `mode_alert` state line mitigates);
  server Docker log driver/version (runbook § 16 row 4.10); Turbopack prerender behaviour of `connection()` — P2 gate must
  check `prerender-manifest.json` of the real `pnpm build`.
- Human rows for the plan: maintainer re-runs `install-ops.sh` after the verified deploy (§ 15/§ 16 step 6) so
  `deploy/ops/ad-ops-root`, `ai-digest-run` and `ai-digest-portal.service` (`ExecStopPost` change) reach the server.
- Follow-ups firing (in scope): owner-login-link #7 (`src/proxy.ts` `OPEN_PATHS`), portal-backup-watch #4 (`cmd_runs`),
  portal-proc-lookup #1 (`ai-digest-run.test.ts` `lookupfx-` `afterAll`), db-offsite-backup #4 (`cmd_status`, optional).
  Out: portal-backup-watch #1 (no `notify-failure` edit), walking-skeleton #10 (no Caddy change).

## 6. Autonomous decisions

- **Research done by two parallel agents + main-context reading**, no `AskUserQuestion`. Why: contract rule 1; scope from
  `change.md`. Would change: nothing for this step.
- **Recommended no exit in `instrumentation.ts` `register`.** Rejected: `process.exit(1)` for bad config. Why: exit 1 →
  `Restart=on-failure` + `OnFailure=` loop into `StartLimitBurst=5` for a deterministic fault, against the "reported, not
  killed" constraint. Would change: the maintainer preferring a fail-fast unit over a running but not-ready portal.
- **SMTP verify not in `ad-ops status`/`prod-verify`.** Why: a transient SMTP outage would fail the release verify and could
  trigger a rollback. Would change: a separate non-failing `portal_smtp=` key the verify ignores.
- **Drop `--rm` + `ExecStopPost` wrapper mode** over `docker events`/`docker wait`. Why: proven state survival, smallest
  moving parts, keeps `exec` signal proxying. Would change: the `portal-stopped` step not fitting `TimeoutStopSec=20`.
- **Migration codes keep `name` `Error`.** Why: smallest engine output change (only ` | <CODE>` appended); exit codes
  untouched. Would change: a reader needing a distinct error class.
- **Scratch dir left in the session scratchpad.** Why: `rm` was denied by the permission system; it is outside the repo and
  session-scoped. Would change: nothing.

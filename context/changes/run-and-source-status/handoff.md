# Handoff — `run-and-source-status` (slice S-02)

Written by the `/10x-research` step of run `2026-11-13-obsfix3-s02`. `research.md` answers (a)–(e) with a Docker
experiment; `change.md` is `preparing`. The next agent must not plan a read-only (`:ro`) mount of the engine DB:
it fails `SQLITE_CANTOPEN` whenever the engine is idle (no `-wal`/`-shm`); the plan uses `:ro` root + read-write
`data/` and a `readonly` handle (research § (a)), and no engine-track migration (run records in `data/runs.db`).

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status`, cut from `main` at `c1409ce` |
| Commits | `1f38a43`, `e5e5a6d` (earlier steps), `a0742d1` (research), plus this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/run-and-source-status/research.md` | research (status `complete`): WAL/mount experiment table A–H, run-record shape, reuse table, DESIGN-GAP 1–8 copy recommendations, test strategy, 6-phase proposal, open questions |
| `context/changes/run-and-source-status/change.md` | frontmatter only: `status: new → preparing` |
| `context/changes/run-and-source-status/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/run-and-source-status` |
| WAL experiment: writer + readonly reader in separate `ai-digest:local` containers on a throw-away named volume (SQLite 3.53.4, better-sqlite3 13.0.3) | `:ro` idle → `SQLITE_CANTOPEN`; `:ro` with live/leftover `-wal`/`-shm` → ok, never BUSY during a 3 s held write tx; rw mount + `readonly` → ok in all states, writes refused `SQLITE_READONLY`; `immutable=1` URI unsupported (literal path). Volume removed, no container left (`docker ps -a` shows no `walx`) |
| Nested mount check: `-v root:/srv/engine:ro -v root/data:/srv/engine/data -v pstate:/srv/ai-digest/data/portal` in a `--read-only` container | data writable, root read-only, `sources.yaml` readable, portal-state writable (Docker Desktop VM, not the server) |
| Lint / typecheck / Vitest / build / smoke / E2E | not run: docs-only step, no product code changed (baseline on main `c1409ce` inherited, unverified) |

## 4. Next command

`/10x-plan run-and-source-status`

## 5. Open

- Phase proposal (research § Phase shape): 1 engine read layer (tdd), 2 runs track + store (tdd, migration alone),
  3 `record-run` CLI + wrapper `record_run` (tdd), 4 portal mount `mode_portal`/`PORTAL_FLAGS`/`image-smoke.sh`/
  runbook § 15–16 (impl), 5 dashboard `/` (impl, full E2E), 6 E2E seed setup project + specs + visual gate (e2e,
  full E2E).
- Risks: `mode_check` time budget (`deploy/systemd/ai-digest-run.sh` header comment, 560 s of 600 s; record call
  needs ≤ 20 s timeout; runbook § 15 says 510 s — drift); `deploy/systemd/ai-digest-run.test.ts` portal tests pin
  one `-v` and must be rewritten with `scripts/image-smoke.sh` `portal_flags`; `next.config.ts`
  `outputFileTracingIncludes` must add the runs track; the "busy" state is not reachable through the product
  (visual gate can only show it from a unit-rendered state or mark it not captured).
- DESIGN-GAPs 1–8: copy recommendations in research § (d); owner acceptance via a `[human]` plan row (S-01 route).
- Open questions (research § Open Questions): `started` row for "engine running", retention, backup run display.
- `context/foundation/test-stack.md` § E2E is stale ("auth setup project: none") — `/10x-e2e-setup` owns it.
- Follow-ups in scope unchanged from `change.md` (owner-login-link #1, #2, #6; F3 `src/core/portal/log.ts` `seen`;
  OB-52; PL-3 narrowed).

## 6. Autonomous decisions

1. **Mount: `:ro` engine root + read-write `data/` nested, at a new path (`/srv/engine`), engine-root env in
   `PORTAL_FLAGS`.** Rejected: whole-root `:ro` (fails idle, experiment A/F2), `immutable` (unsupported, unsafe),
   `data/` at `/srv/ai-digest/data` (nests `portal-state`, Docker creates `root/data/portal` on the host), single-file
   `sources.yaml` bind (stale after `writeFileAtomic` rename). Would change: a SQLite option that keeps `-shm`
   across close reachable from `better-sqlite3`, or the owner refusing any rw mount (then a snapshot copy written by
   the engine).
2. **Run records in `<root>/data/runs.db`, own track, written only by `record-run`, not backed up.** Rejected:
   engine 0009 (`DB_TOO_NEW` on rollback), backing it up (three whitelists + § 17 change for history data). Would
   change: owner wanting run history in the backup.
3. **Record call outside `step`, in `finish`, `|| true`, distinct `run: mode=… record=` line.** Rejected: through
   `step` (folds into `WORST`, triggers `daily_alerts`). Would change: tests showing `finish` cannot run it before
   the last line.
4. **Recommended copy for DESIGN-GAPs is marked recommendation, not kit**; „Następny digest” uses the real timer
   (Fri 06:00, daily 05:00), not the kit's 07:00. Would change: owner copy decision.
5. **No AskUserQuestion; scope from `change.md` and the step prompt.** Would change: nothing in this run.

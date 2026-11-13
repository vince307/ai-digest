# Side-effect-free readiness probe and "who fixes it" classes — Plan Brief

> Full plan: `context/changes/portal-readiness-classify/plan.md`
> Research: `context/changes/portal-readiness-classify/research.md`

## What & Why

Audit PR #67 (OB-63, OB-64, OB-66) found that the portal readiness probe changes state (creates and migrates
`portal.db`) and that `prod-verify` puts several answers in the wrong class: a broken migration is called external (no
rollback), a state-dir permission fault is called the image's (a rollback that fixes nothing), and an image older than
the readiness route makes a rollback "fail". Owner decisions PR #68 fix the policy: exit 1 = the image can cause or fix
it (shared engine + portal rollback), exit 3 = external, no rollback.

## Starting Point

`readiness.ts` `checkDb` opens through `openDatabase` (mkdir, create, migrate) and proves writability with
`BEGIN IMMEDIATE; ROLLBACK`, which research showed passes even on read-only files. Two shell parsers (`ad-ops-root`,
the Friday wrapper) drop the HTTP status; `prod-verify.sh` treats every `db=SQLITE_*` as external and `unknown` as image.

## Desired End State

Readiness is a rolled-back dry run that never creates or persists anything; each fault has one fixed word; both parsers
report `unsupported` for an image without the route; `prod-verify` classifies with explicit allowlists and asks git
whether the wanted sha ships the route. No migration (engine `user_version` 8, portal track 0001).

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Probe | Pending migrations + `PRAGMA user_version` write inside `BEGIN IMMEDIATE … ROLLBACK`, file opened `fileMustExist` | Only a real write proves writability; rollback leaves no trace | Research |
| Absent `portal.db` | `db=ok version=0/<n>` after `:memory:` track run + ancestor `accessSync` | A fresh server is not broken; first login creates it | Research |
| `migrate` failure | `MIGRATION_FAILED` only for SQL-semantic causes | Disk/readonly faults keep their external class | Research |
| `db=` classes | Explicit external allowlists (`SQLITE_CANTOPEN*`…, `EACCES`…); `SQLITE_ERROR`, `ERR_*`, rest → image | Fixes OB-63 and OB-64 misclasses | Research |
| Old image (OB-66) | `http=` line → `unsupported` in both parsers + git route check in `prod-verify` | Works before and after the maintainer's reinstall | Research |
| `unsupported` on Friday | Shown, no alarm | Matches the verify notice after a rollback | Plan (research rec.) |
| `<want>` not in local repo | Exit 5 with a "cannot tell" notice, no `git fetch` | A local-checkout fault must not roll production back (ship step: any code but 0/1/3 is BLOCKED, no rollback); verify stays network-free | Plan-review F1 (overturned exit 1) |
| Seam between parsers | One fixtures module looped by both tests | Closes the "kept in step by hand" follow-up's test half | Research |

## Scope

**In scope:** probe + `migrate` code + `dbWord` (P1); both parsers, `prod-verify.sh`, shared fixtures, runbook § 13/§ 16,
AGENTS.md, follow-ups file, seam sweep (P2).

**Out of scope:** OB-67, OB-68/69, OB-74 beyond `unsupported`, F3, owner-login-link #2/#6, db-offsite-backup #4, app
login path, `src/app/`, `src/proxy.ts`, image smoke, migrations, server steps.

## Architecture / Approach

`readiness.ts` → `probePortalDb` (`src/core/db/portal-auth.ts`) → `probeDatabase` (`open.ts`, shares the per-file step
with `migrate`). The body format stays byte-compatible. Readers: `ad-ops-root`/wrapper fetch scripts print
`http=<status>` before the body; `prod-verify.sh` is the single place that classifies.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Probe and db= vocabulary (`tdd`, full E2E: yes) | No-trace probe, `MIGRATION_FAILED`, `E*`/`ERR_*` words | CI runs as root: permission cases need injection |
| 2. Parsers, OB-66, prod-verify, fixtures, docs, sweep (`tdd`, full E2E: no) | `unsupported`, allowlists, git route check, one fixture set | CI tree has no history: git needs the `PROD_VERIFY_GIT` stub |

**Prerequisites:** branch `feat/portal-readiness-classify` at research commit; Docker for the installer test and shellcheck.
**Estimated effort:** ~2 implementation sessions.

## Open Risks & Assumptions

- `EROFS` on the read-only container root is inferred, covered by injection only.
- An absent-but-unwritable-at-create edge is seen only at the first login.
- A stale Mac checkout would make `prod-verify` exit 5 (BLOCKED, no rollback) on an unknown sha.

## Success Criteria (Summary)

- Readiness leaves the state dir byte-identical (proved by listing and sha256 in tests).
- Every `db=` word lands in its owner-decided class in `prod-verify` tests; both parsers agree on one fixture set.
- A rollback to an image without the route verifies with a notice, not a failure; 3 `[human]` rows for the maintainer.

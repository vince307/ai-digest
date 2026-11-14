# Follow-ups — portal-readiness-classify

## Closed by this slice

- portal-login-readiness impl-review F2 (readiness probe created and migrated `portal.db`; bare `SQLITE_*` was external): probe is a rolled-back dry run, external is an explicit allowlist.
- portal-login-readiness "Two readiness parsers kept in step by hand" (test half): `deploy/readiness-fixtures.ts` feeds both parser tests.
- OB-63, OB-64, OB-66 of the 2026-11-13 audit (probe side effects, `SQLITE_ERROR`/`MIGRATION_FAILED` class, image without the route).

## Open

### OB-67: `portal_restart` skips a `failed` portal
Trigger: next portal-supervision fix slice.

### OB-74 beyond the single `unsupported` word
Trigger: next portal-supervision fix slice, or a second status word needed.

### F3: `portalLog` dedup map
Trigger: S-02 (run-and-source-status).
Closed by run-and-source-status (bounded dedup map in `src/core/portal/log.ts`).

### owner-login-link #2 (newer-database tolerance under the previous image) and #6 (one handle per process)
Trigger: S-02, or the first portal slice that writes `portal.db` outside the login flow.
Closed by run-and-source-status (tolerance policy; one handle per process).

### db-offsite-backup #4 (`cmd_status` body)
Trigger: the next edit of `cmd_status`.

### The inferred `EROFS` from `accessSync` on a read-only container root
Trigger: the first observed `db=EROFS` on the server, or the maintainer's § 16 drill.

### Old test word `db=version_mismatch` in `scripts/prod-verify.test.ts`
It is no longer emitted by `readiness.ts`; the case still proves "unknown token is the image's".
Trigger: next edit of that `it.each` list.

## Added by impl-review (2026-11-13)

### Transaction-control statements in a migration file would escape the probe's ROLLBACK
`src/core/db/open.ts` `probeDatabase` runs pending files through `applyMigrationFile` inside `BEGIN IMMEDIATE … ROLLBACK`;
a file with `COMMIT`, `BEGIN`, `END` or `VACUUM` would commit (or fail) the outer transaction, so the probe would persist
a migration. No shipped file has one today (engine 0001–0008, portal 0001). Cheap guard: refuse such statements in
`validatedTrack`, or a test that greps the tracks.
Trigger: the first new file in `src/core/db/portal-migrations/` (0002), or any migration that needs `VACUUM`.

### Rare codes default to the image class
`readiness.ts` `dbWord` passes every `E*`, `ERR_*` and `SQLITE_*` code through; `scripts/prod-verify.sh` calls only the
allowlist external, so `db=EMFILE`, `db=ENFILE`, `db=EBUSY`, `db=SQLITE_PROTOCOL`, `db=SQLITE_NOMEM` roll back (by design,
plan Open Risks). Grep-driven list checked in impl-review: every word `src/` can emit passes both parsers' filter
(`^[A-Za-z_]{1,32}$`) and lands in exactly one class.
Trigger: the first of these codes seen live in `portal_problems=` or a `portal:` log line.

## Added by the owner session (2026-11-14)

- **Friday alarm while production runs an older image.** Owner decision on row 2.12 reverses D5: a rollback sends no
  mail (`deploy.yml`, `scripts/prod-deploy.sh`), so `ready=unsupported` without an alarm can leave production on an
  older image for weeks unnoticed. The Friday check must alarm when the portal (or engine) image is older than the head
  of `main`, or reports `ready=unsupported`, and say which sha runs.
  Trigger: the next fix slice (`fix:` batch of the audit findings, PR #73), before S-04.

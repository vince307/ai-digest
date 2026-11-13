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

### owner-login-link #2 (newer-database tolerance under the previous image) and #6 (one handle per process)
Trigger: S-02, or the first portal slice that writes `portal.db` outside the login flow.

### db-offsite-backup #4 (`cmd_status` body)
Trigger: the next edit of `cmd_status`.

### The inferred `EROFS` from `accessSync` on a read-only container root
Trigger: the first observed `db=EROFS` on the server, or the maintainer's § 16 drill.

### Old test word `db=version_mismatch` in `scripts/prod-verify.test.ts`
It is no longer emitted by `readiness.ts`; the case still proves "unknown token is the image's".
Trigger: next edit of that `it.each` list.

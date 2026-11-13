# Follow-ups — portal-login-readiness

Deferred findings of the 2026-11-13 audit (PR #65), each with its trigger. Findings fixed by this change (OB-39, OB-43, OB-45, OB-41, OB-42, OB-44, OB-51, OB-53, OB-40, OB-25, OB-49) are not listed.

## OB-48 A disabled portal is not an alarm
`portal_line` returns 0 for `portal=not-enabled`, also when the maintainer meant it to be on (with portal-walking-skeleton #4).
Trigger: next portal-supervision fix slice, or the portal enabled for 2 weeks

## OB-47 Runbook promised a mail on `docker stop`
Fixed in § 16 "Nadzór portalu" in this change (the paragraph was edited); the maintainer's drill (row 4.11) confirms it.
Trigger: the maintainer's § 16 drill (row 4.11)

## OB-50 `cmd_runs` 30-line window loses the Friday check
Timer lines are not under `^run: mode=`; the 30-line window can push a Friday check out. This change added only the portal journal read.
Trigger: next portal-supervision fix slice

## OB-46 Health not armed before the first success
`health_js` is not armed until the first success; its 4 s abort vs the 5 s `--health-timeout`.
Trigger: next portal-supervision fix slice

## OB-52 `unavailable` vs `busy` copy
Trigger: S-02 (copy from `designs/docs/SCREENS.md`)

## OB-54 Throttle counts failed sends
Trigger: S-02

## OB-55 `APP_TAG` in the portal env
The `portal: start tag=` line now carries the tag; the portal env itself still has no `APP_TAG`.
Trigger: S-02

## OB-56 No client context / Caddy access log
Trigger: S-02 or the next change under `deploy/caddy/`

## OB-57 `uncaughtException` only logged
Trigger: S-02

## OB-58, OB-59, OB-60, OB-61, OB-62
SMTP total timeout (`smtp.ts`), latent proxy ENOENT 404 (`proxy.ts`), portal log driver (`mode_portal`), Docker version, `ad-backup` `get` start line (`ad-backup`).
Trigger: next edit of the named file

## db-offsite-backup #4 still open
`ssh ad-ops status` still prints no backup keys (`backup_timer=`, `backup_ok_age=`, `pull_ok_age=`); this change added only the two portal readiness keys.
Trigger: the next change to `cmd_status` in `deploy/ops/ad-ops-root`

## Two readiness parsers kept in step by hand (seam sweep)
`portal_ready` in `deploy/systemd/ai-digest-run.sh` and in `deploy/ops/ad-ops-root` parse the same body (the wrapper also reads `smtp=`); the wrapper is installed separately from `ad-ops-root`, so there is no shared library. A vocabulary change must touch both; `ai-digest-run.test.ts` and `ad-ops.test.ts` cover each.
Trigger: any change to the readiness body format in `src/app/api/health/ready`

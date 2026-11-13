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
Closed by run-and-source-status (the dashboard separates `unavailable` from `busy`, copy from `designs/docs/SCREENS.md`).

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

## impl-review F2: a readiness-unaware image reads as `portal_ready=unknown`
An image without `/api/health/ready` (72a0e4b and older) answers the readiness read with a 401 body, so `deploy/ops/ad-ops-root` `portal_ready` and the wrapper's `portal_ready` report `unknown`: `scripts/prod-verify.sh` exits 1 and the Friday check alarms. Harmless for this merge (the portal is not enabled and `ad-ops-root` is reinstalled only after the verified deploy), but a rollback below this merge with an enabled portal would fail its own verify.
Trigger: a rollback (`prod-deploy.sh rollback`) to a sha older than the merge of portal-login-readiness while `portal=enabled`

## impl-review F3: `portalLog` dedup map never evicts
`src/core/portal/log.ts` `seen` keeps every key for the process lifetime; `login_link send failed` keys carry the redacted message tail, so distinct SMTP replies add keys. Bounded in practice by the global link throttle.
Trigger: S-02, or a portal process with an RSS growth seen in `ssh ad-ops status`

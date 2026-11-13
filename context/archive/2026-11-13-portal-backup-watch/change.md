---
change_id: portal-backup-watch
title: Nadzór zdrowia portalu i kopii bazy między deployami
status: archived
created: 2026-11-13
updated: 2026-11-13
archived_at: 2026-11-13T11:18:10Z
---

## Notes

**Non-roadmap fix slice.** Source: observability audit
`context/audits/observability/2026-11-12_2342-portal-db-backup.md` (commit `011d6a7`), findings **OB-15, OB-16,
OB-28, OB-29** (all `high`), merged in PR #59 (`58b39d8`). Maintainer decision 2026-11-13 (run
`2026-11-13-obsfix-s01`, Step 6): this fix slice runs before S-01 `owner-login-link`. There is no roadmap block and
no roadmap status edit.

**Outcome:** portal health and backup monitoring have a reader and an alarm between deploys (a hung or silently
stopped portal and a disabled backup timer reach the maintainer without waiting for the next deploy), and the cause
of a failed home pull is visible on the server, not only on the home device.

**No UI, no design kit** (profile § 6 not involved): the change is shell + systemd under `deploy/` (and possibly
`scripts/prod-verify.sh`). **No migration expected** (profile § 4): every signal lives in unit files, the wrapper,
stamps under `/opt/ai-digest` / `/var/lib/ad-backup` and journald; nothing touches `src/core/db/`. A migration
would appear only if the plan chose to store monitoring state in SQLite, which it must justify (the portal must not
depend on the engine database for its own liveness).

### Audit claims (2026-11-12) vs repo now (checked 2026-11-13 on `feat/portal-backup-watch` at `d2e4ab3`)

Commits since the audit (`39f9de9` → `d2e4ab3`) touched only `context/`, `playwright.config.ts`, `tests/e2e/`,
`package.json`, `AGENTS.md`: nothing under `deploy/` or `scripts/prod-verify.sh`.

| Audit claim | Repo now | Correction |
|---|---|---|
| OB-15: `mode_portal` sets `--health-cmd … --health-retries 3`; nothing acts on `unhealthy` (container keeps running, unit stays `active`) | True: `deploy/systemd/ai-digest-run.sh` `mode_portal` passes `--health-cmd "node -e '$health_js'"`, interval 30 s, retries 3, then `exec docker run --rm`; Docker health status has no consumer in the run | None |
| OB-15: the only readers are `ad-deploy-root` `portal_restart`, `ad-ops-root` `portal_state`, `scripts/prod-verify.sh` | True: `portal_restart` polls health 60 s after a deploy and only reports (`audit "portal_unhealthy …"`, never dies); `portal_state` prints `portal_health=` on request; `prod-verify.sh` fails an enabled unhealthy portal | None. `mode_check` does not read the portal at all (that is OB-17, same function as OB-28) |
| OB-16: `ai-digest-portal.service` has `SuccessExitStatus=130 143` + `Restart=on-failure`, `Wants=`/`After=docker.service`, no `PartOf=`/`BindsTo=` | True, verbatim (`StartLimitIntervalSec=300`, `StartLimitBurst=5`, `OnFailure=ai-digest-alert@%n.service`, `ExecStopPost=-/usr/bin/docker rm -f ai-digest-portal`) | None. Unverified premise kept from the audit § 8: what the `docker run` client returns when dockerd restarts or the container gets `docker stop`, and when `OnFailure=` fires on auto-restart, on the server's systemd version. Research must settle it from docs, not assume 143 |
| OB-28: `mode_check` gates the whole backup block on the current `systemctl is-enabled ai-digest-backup.timer`; otherwise prints `run: mode=check backup=not-enabled` with no liveness failure | True: `mode_check` `if [[ "$(systemctl is-enabled ai-digest-backup.timer …)" == enabled ]]` around `timer_line ai-digest-backup.timer`, `stamp_line "$APP_DIR/last-backup-ok" backup_ok 48 0`, `stamp_line "$PULL_STAMP" pull_ok 72 ad-backup`; else branch only echoes | None |
| OB-28: the check runs only on Friday (`OnCalendar=Fri *-*-* 09:15`) | True (`deploy/systemd/ai-digest-check.timer`) | None; the weekly cadence is FU-2 of db-offsite-backup (out of scope, see below) |
| OB-29: `deploy/ops/ad-backup` calls `logger` only in `reject()`; `need_store` exits 3 without a log; `list`/`get`/`ack` successes unlogged; an `ack` failure (`mktemp`/`mv`) is a bare `set -e` exit | True: one `logger -t ad-backup` call, in `reject`; `need_store` prints `ad-backup: store missing` to stderr (reaches only the Pi); `get` is `exec tar`, so its exit code is never seen by the script; `ack` writes only the epoch into `last-pull` | Detail added: because `get` `exec`s `tar`, a per-verb result line for `get` needs `exec` removed (or a start-only line); the plan decides |
| OB-29: the Pi keeps the cause only in its user journal | True: `deploy/home/ai-digest-pull.sh` reports to its own stderr/journal; nothing reaches the server except `ack` | None |
| Audit "fix together" groups name OB-15+OB-16 (group 2), OB-28+OB-17 (+FU-1, portal FU-4) (group 1), OB-29+OB-31+OB-20 (group 3) | Unchanged | Scope below takes OB-17 in (it is OB-15's in-run receiver, option (b), in the same `mode_check` function as OB-28) and leaves OB-31/OB-20 out |
| Audit premise: portal and backups are inert on the server | True per run log `context/runs/2026-11-13-obsfix-s01/run-log.md` (deploy of `d2e4ab3`, `portal not enabled`) and db-offsite-backup `[human]` rows 5.9–5.14 still open | Every alarm must stay silent while the portal is not enabled and before the first backup stamp exists, or the Friday check mails on every run before § 16/§ 17 are done |

### Follow-ups touching this fix

Searched `context/archive/*/follow-ups/review-fixes.md` for triggers naming this fix, an audit-fix slice, OB-15/16/28/29,
FU-1 or FU-4.

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-12-db-offsite-backup` § 1 (FU-1) "A backup timer never enabled stays silent" | S-04 or S-06 planning (OB-28 "rozszerza FU-1") | **Partly in.** OB-28's rule (alarm on `not-enabled` once a backup stamp or pull stamp exists) is in. "Never enabled" stays silent until the maintainer finishes § 17, because an unconditional alarm would mail every Friday while backups are deliberately inert; FU-1 stays open with its trigger |
| `2026-11-12-db-offsite-backup` § 4 (FU-4) `ad-ops status` backup keys | next change to `cmd_status` in `deploy/ops/ad-ops-root` | **In if the plan touches `cmd_status`** (OB-29's fix direction names `pull_acked=` / last attempt in `ad-ops status`, FU-4): read-only keys from stamps the check already reads. Otherwise stays open |
| `2026-11-12-portal-walking-skeleton` § 4 (portal FU-4) Friday check does not alarm on a disabled portal | the portal enabled for 2 weeks (not fired: portal not enabled) | **Out**, trigger not fired; note the same "was set up" marker the plan picks for OB-28 could serve it later |
| `2026-11-12-portal-walking-skeleton` § 6 `portal_restart` skips a `failed` enabled portal | portal enabled (row 6.13) or a verify failed on `portal_active=failed` | **Out** (trigger not fired, `ad-deploy-root`); OB-16's restart path reduces how often `failed` is reached |
| `2026-11-12-db-offsite-backup` § 2 (FU-2) weekly-only detection | incident with backups stopped > 3 days | **Out**: cadence is an owner decision (audit § 6 item 1) |
| "the batched audit-fix slice" triggers in `2026-11-11-automatic-friday-run` (#8, #13, #14–#17), `2026-11-11-env-failures-and-unsent-week` (#9, #10), `2026-11-12-blog-post-summaries` (#14) | batched audit-fix slice | **None open**: each carries a `Closed by …` line |

Other audit findings, **out of scope** (separate fix or next edit of the file): OB-18 (public path / certificate
probe; audit says before S-01, owner decision), OB-19 (`portal_restarts=`), OB-20 (`run: mode=portal` line, `unit=` in
`mode=alert`, `cmd_runs` for `ai-digest-portal`), OB-26, OB-31 (engine cause line in `cmd_runs`), OB-33 (check-mail
intro), OB-30, OB-34 and the lows. OB-20's single `run: mode=portal start tag=…` line before `exec` may be taken if
the plan edits `mode_portal` anyway (trivially co-located), never the `cmd_runs` part.

### Hard constraints that bind the plan

- A change under `deploy/systemd/` or `deploy/ops/` reaches the server only when the maintainer re-runs
  `install-ops.sh` after the deploy (runbook `deploy/README.md` § 15; § 16 portal, § 17 backup). The plan must add
  `[human]` rows: reinstall `deploy/` after the verified deploy, then check `ssh ad-ops status` / the check output.
  Changes under `deploy/home/` reach the Pi only by the maintainer's copy (§ 17).
- The run never installs, enables or starts units, never `ssh root@`, never `scp`; server access only through
  `ssh ad-ops <allowlisted>` and `scripts/prod-*.sh` (profile § 5).
- No real host, IP, tailnet name or domain in the repo; placeholders of § 17 only.
- Proof is static plus local: `ai-digest-run.test.ts`, `units.test.ts`, `ad-backup.test.ts`, `ad-ops.test.ts`, the
  container test `install-ops.test.sh` (`systemd-analyze verify`, Docker, sandbox disabled), shellcheck.
- Planned stops must not alarm (`systemctl stop`/restart in a deploy stays a success); `logger` lines carry only
  values from fixed sets or trimmed printable characters, never secrets.

## Autonomous decisions

- **Next step `/10x-research`, not `/10x-plan` or `/10x-frame`.**
  Chosen: research. Rejected: plan (skill default), frame. Why: the step prompt fixes the next command; OB-16 rests
  on unverified systemd/Docker behaviour (exit code of `docker run` on `docker stop`/dockerd restart, `OnFailure=`
  timing, `PartOf=` vs `Restart=always`) that needs a source-backed answer before choosing. Frame is not needed: the
  audit already separates symptom from fix direction. Would change: an orchestrator prompt naming another step.
- **OB-17 in scope.** Chosen: in. Rejected: four findings strictly. Why: OB-15's own fix direction (b) is "the check
  reads `portal_health` at `portal=enabled`", which is OB-17's fix, in the same `mode_check` edit as OB-28 (audit § 6
  group 1). Would change: the plan choosing OB-15 direction (a) only (health kills the container, `Restart=` +
  `OnFailure=` take over) and showing a permanently `failed` portal is mailed repeatedly anyway.
- **FU-1 only partly.** Chosen: alarm on `not-enabled` only after a stamp proves setup happened. Rejected: alarm on
  every `not-enabled`. Why: backups are inert until the maintainer finishes § 17; an unconditional alarm mails every
  Friday. Would change: § 17 step 8 done (then FU-1's full rule is safe), or the maintainer asking for it.
- **OB-31 / OB-20 out.** Chosen: out (except the optional one-line `run: mode=portal start`). Why: the prompt limits
  scope to the four findings plus trivially co-located; `cmd_runs` changes widen `ad-ops-root`'s read surface and
  deserve their own review. Would change: research showing OB-29's logger lines are invisible in `ad-ops runs`
  without the `cmd_runs` change, making the "cause visible on the server" outcome unreachable; then the `ad-backup`
  tag in `runs` comes in.
- **No migration.** Why: all state is stamps and journald (profile § 4). Would change: a plan storing alarm state in
  SQLite.

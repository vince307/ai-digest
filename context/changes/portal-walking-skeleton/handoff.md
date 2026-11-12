# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-tdd` phase 5 step: `cmd_deploy` restarts an active portal and only reports its health, `ad-ops status` prints four `portal_*` lines, `prod-verify.sh` requires the portal only when `portal=enabled`; phase 6 is pending. The one thing the next agent must not get wrong: production runs the OLD ad-ops until the maintainer reinstalls `deploy/`, so `prod-verify.sh` must stay exit 0 without portal lines (a test pins it).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | planning, phases 1-4 (+handoffs), `test(portal-walking-skeleton): Deploy restartuje portal, status i prod-verify potwierdzają jego sha (p5)` (7614712) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; phase 5 left 5.6, 5.7 `[reviewer]` (not mine); earlier: 1.8, 1.9, 2.6 `[visual]`, 2.7, 3.6, 3.7, 4.7, 4.8 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/ops/ad-deploy-root` | `portal_restart` (after `write_env`, before `prune`; reports, never dies; `AD_DEPLOY_PORTAL_TRIES`/`_SLEEP` honoured in dry-run only) |
| `deploy/ops/ad-ops-root` | `portal_state` + four lines after `proxy_file=` in `cmd_status` (values from fixed sets) |
| `scripts/prod-verify.sh` | portal rule + header doc; notice `prod-verify: portal not enabled (portal=<v\|missing>)` |
| `deploy/ops/ad-deploy.test.ts`, `ad-ops.test.ts`, `scripts/prod-verify.test.ts` | new `describe` blocks (deploy: portal; status portal lines; prod-verify portal rule); systemctl and `docker inspect` stubs |
| `deploy/ops/install-ops.test.sh` | status must carry the four portal keys |
| `plan.md`, `handoff.md` | rows 5.1-5.5 ticked; this handoff |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, tests before code) | 25 failed, other files passed. First assertions: `AssertionError: expected '' to contain 'prod-verify: portal not enabled (port…'`; `expected +0 to be 1` (enabled + other tag / unhealthy); `expected 'FLOCK -n 9\nDOCKER image inspect --fo…' to contain 'SYSTEMCTL try-restart ai-digest-porta…'`; the pinned status test failed on the new lines. Assertion failures, not missing modules |
| GREEN | `vitest run deploy/ops scripts/prod-verify` 147 passed |
| Old-server compatibility | tests: status without portal lines -> exit 0, stdout `prod-verify: ok <sha>`, stderr notice `portal=missing`; `portal=disabled\|not-found\|other` -> exit 0 with notice; deploy with no systemctl on PATH -> `portal=not-active`, exit 0. No server touched |
| `install-ops.test.sh` in Docker | `ALL PASSED` |
| shellcheck v0.11.0 (AGENTS.md command) | exit 0 |
| Break: verify ignores `portal_tag` | red (other-tag test) ; restored |
| Break: verify ignores `portal_health` | red (3 health cases); restored. Meta: verify is the only place an unhealthy enabled portal fails |
| Break: verify treats missing `portal=` as enabled | red (old-server case and the plain `exits 0` case); restored. Meta: this is the case that keeps production green before the reinstall |
| Break: restart after `prune` | red (order test); restored |
| Break: `cmd_deploy` exits 1 on an unhealthy portal | red (never-healthy test); restored |
| Break: status prints raw `docker inspect` image | red (raw-output test); restored |
| Gate: `pnpm lint`, `format:check`, typegen + `tsc`, `pnpm build` | all OK |
| `vitest run` | 53 files (baseline 53, +0), 1215 tests (p4 left 1189, +26; main baseline 1167) |
| E2E | skipped: phase says `Full e2e in phase gate: no`, E2E=off |
| Servers / containers | none left by me; no sleep/watcher started |

## 4. Next command

`/10x-implement portal-walking-skeleton phase 6`

## 5. Open

- **ARTIFACT GAP (carried):** profile §§ 2, 3, 6, 9 say "none" until Phase 6 edits them; phase agents use the plan's commands.
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`), recorded in `change.md` and `src/app/page.tsx`.
- Manual rows: 1.8, 1.9, 3.6, 3.7, 4.7, 4.8, 5.6 `[reviewer]` (ci-local ops-check log has `PASS: status works; sudo env_reset drops AD_OPS_APP_DIR, AD_OPS_DRY_RUN and AD_OPS_TEST_PATH` and `ALL PASSED`), 5.7 `[reviewer]` (exit codes of `prod-verify.sh`/`prod-deploy.sh` unchanged; not-enabled notice is the accepted risk), 2.6 `[visual]`, 2.7 `[reviewer]`.
- `pnpm format:check` covers `src/app` only; Phase 6: fold it into the profile's lint row.
- `deploy/ops` changes reach the server only on the maintainer's reinstall (runbook § 15); until then status prints no portal lines.
- Human checklist rows 6.9-6.17 unchanged. Follow-ups booked in Phase 6.

## 6. Autonomous decisions




1. **Exec mode: in this context** (Recommended was delegate; the breaks run here anyway). Would change: a much larger phase.
2. **Commit message approved as proposed**, staged by path.
3. **No `export const dynamic` in the health route:** `cacheComponents: true` rejects route segment config; a plain GET is prerendered static. Would change: a Next build error showing otherwise.
4. **Root page uses a plain `<img>`** for the kit SVG (with an eslint-disable and reason) rather than `next/image`, which gives nothing for a 32 px static SVG. Would change: the kit later specifies `ReadingDeskMark` (it is a nav component, out of scope here).
5. **Tokens:** `bg-background text-foreground font-display` from the kit's `@theme`; no raw hex.
6. Earlier plan-review decisions (deploy reports, verify fails; `/api/health*` closed at Caddy; `--health-start-interval 2s`; PL-3 re-deferred) stand.
7. **Phase 3 exec mode: in this context**, commit message as proposed. Would change: n/a.
8. **Portal build stage copies only `src/app`, `public`, `tsconfig.json`, `next.config.ts`** (not `src/core`): the portal imports no engine code in F-01. Would change: a later phase importing `src/core` from the app (then copy it into `portal-build`).
9. **Smoke client is a `node -e` container of the same image** (no curl in the image) on the `--internal` network; healthy state polled up to 60 s. No extra tmpfs was needed under `--read-only` (Next ran with `/tmp` and `.next/cache` only).
10. **Phase 4 exec mode / gate decisions:** `Driver: tdd` kept; scaffolding (unit file, installer list) done inline, the wrapper mode and units driven by tests. Commit message as proposed, planned set staged by path (plus the `scripts/portal-local.sh` shellcheck fix, needed for the phase's "shellcheck exits 0"). Would change: n/a.
11. **Dry-run portal path does not `exec`:** `run` is a shell function, so in dry-run `mode_portal` prints the command via `run` and `finish 0`; the real path sets `FINISHED=1` and `exec`s the same argument array. Would change: a test that must observe the exec itself.
12. **Unit values chosen:** `StartLimitIntervalSec=300`, `StartLimitBurst=5` (plan only said "set"). Would change: crash-loop behaviour seen on the server.
13. **Phase 5 exec mode: in this context**, `Driver: tdd` kept, commit message as proposed, planned set staged by path. Would change: n/a.
14. **Dry-run knobs for the health wait:** `AD_DEPLOY_PORTAL_TRIES` / `AD_DEPLOY_PORTAL_SLEEP`, read only when `AD_DEPLOY_DRY_RUN=1`, so production always waits 30 x 2 s. Would change: a need to tune the wait on the server.
15. **Status classification:** `is-enabled` text containing "No such file" or `not-found` -> `not-found`; anything outside enabled/disabled -> `other`; `portal_tag` from a non-`$IMAGE:` or non-40-hex image -> `invalid`. Would change: real systemd output differing on the server.

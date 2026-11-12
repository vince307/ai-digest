# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-tdd` phase 4 step: `ai-digest-run portal`, `ai-digest-portal.service` and the installer entry exist and are tested (inert until the maintainer enables the unit); phases 5-6 are pending. The one thing the next agent must not get wrong: `PORTAL_FLAGS` in `ai-digest-run.sh` must equal `portal_flags` in `scripts/image-smoke.sh` (a test compares them), and `cmd_deploy` must never fail the deploy on the portal.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | planning, phases 1-3 (+handoffs), `feat(portal-walking-skeleton): Usługa portalu na serwerze: tryb portal, unit, instalator (p4)` (2a50648) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; phase 4 left 4.7, 4.8 `[reviewer]` (not mine); earlier: 1.8, 1.9, 2.6 `[visual]`, 2.7, 3.6, 3.7 `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/systemd/ai-digest-run.sh` | `mode_portal`, `PORTAL_FLAGS` beside `HARDEN`; header and usage name `portal` |
| `deploy/systemd/ai-digest-portal.service` | new unit: `Type=simple`, restart on failure, `OnFailure` alert, no timer |
| `deploy/ops/install-ops.sh` | the unit added to `UNITS` (installed, never enabled) |
| `deploy/ops/install-ops.test.sh` | `UNITS`, verify list, explicit "portal not enabled" check |
| `deploy/systemd/ai-digest-run.test.ts`, `units.test.ts` | new `describe("ai-digest-run portal")` (4 tests) and a portal unit test; unit counts 7 -> 8 |
| `scripts/portal-local.sh` | shellcheck fixes (`cd ... \|\| exit 2`, split port check); behaviour unchanged |
| `plan.md`, `handoff.md` | rows 4.1-4.6 ticked; this handoff |

## 3. Verification

| Command | Result |
|---|---|
| RED (first run of `vitest run deploy/systemd`, new tests, wrapper without `portal`) | 7 failed / 69 passed; first assertion: `AssertionError: expected 2 to be +0 // Object.is equality` (wrapper `portal` exit 2 usage), `docker run for the portal: expected undefined to be defined`, units `expected [ 'ai-digest-alert@.service', ...(6) ] to deeply equal [ ...(7) ]`. Other files passed; the stack was assertion failures, not missing modules |
| GREEN | `vitest run deploy` 233 passed; `deploy scripts` 514 passed |
| `docker run ... ubuntu:24.04 bash install-ops.test.sh` | `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`, `ALL PASSED` |
| shellcheck v0.11.0 (AGENTS.md command) | exit 0 (first run found SC2054 in my `PORTAL_FLAGS` and SC2164/SC2015 in phase 2's `scripts/portal-local.sh`; both fixed) |
| Break: publish `-p 3100:3000` | red (`portal ... loopback publish` test); restored |
| Break: `-v` mount added | red (`carries no secrets, volume...`); restored |
| Break: `Type=oneshot` | red (`portal service: long-running...`); restored |
| Break: `systemctl enable ai-digest-portal.service` in installer | red, but in the EXISTING test `install-ops.sh never enables or starts anything` (static grep), not a new case; the Docker installer test was not re-run with this break. Restored |
| Meta-check: image-smoke `--memory 512m` changed to 256m only | red in the flag-equality test; restored. So the equality test fails when only the smoke changes |
| Gate: `pnpm lint`, `pnpm format:check`, typegen + `tsc`, `pnpm build` | all OK |
| `vitest run` | 53 files (baseline 53, +0), 1189 tests (baseline 1184, +5) |
| E2E | skipped: phase says `Full e2e in phase gate: no`, E2E=off |
| Servers / containers | none left; no sleep/watcher started |

## 4. Next command

`/10x-tdd portal-walking-skeleton phase 5`

## 5. Open

- **ARTIFACT GAP (carried):** profile §§ 2, 3, 6, 9 say "none" until Phase 6 edits them; phase agents use the plan's commands (`scripts/portal-local.sh smoke 3100`, visual `serve 3101`, protected 3000/4321).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`), recorded in `change.md` and in `src/app/page.tsx`.
- Manual rows: 1.8, 1.9, 3.6, 3.7, 4.7 `[reviewer]` (CI ops-check log: `PASS: systemd units installed and verified`, `ALL PASSED`), 4.8 `[reviewer]` (portal container: no secrets/volume/DB, loopback publish, limits; `HARDEN` and engine modes untouched), 2.6 `[visual]`, 2.7 `[reviewer]`.
- `pnpm format:check` covers `src/app` only; Phase 6: fold it into the profile's lint row.
- Implementer notes: Phase 5 `systemctl is-enabled` missing unit -> `portal=not-found`; `--health-start-interval` needs Docker >= 25; the portal unit is installed by `install-ops.sh` but the maintainer enables it (runbook step in Phase 6).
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

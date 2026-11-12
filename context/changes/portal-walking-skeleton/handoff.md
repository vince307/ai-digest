# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-implement` phase 6 step (last phase): the Caddy template, runbook § 16, agent docs, profile, follow-ups and seam sweep are done and committed; `change.md` is `implemented`. The thing the next agent must not get wrong: the public domain value is not in the repo (placeholder `AI_DIGEST_PORTAL_DOMAIN`), and rows 6.9-6.17 are the maintainer's.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | planning, phases 1-5 (+handoffs), `feat(portal-walking-skeleton): Szablon Caddy, runbook, dokumenty, profil i follow-upy (p6)` (sha in the Progress rows), this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`: only `[reviewer]`/`[visual]`/`[human]` rows (1.8, 1.9, 2.6, 2.7, 3.6, 3.7, 4.7, 4.8, 5.6, 5.7, 6.9-6.17) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `deploy/caddy/Caddyfile`, `deploy/caddy/sites/ai-digest-portal.caddy` | domain-free ingress: `default_bind {$AI_DIGEST_PORTAL_BIND}`, site `{$AI_DIGEST_PORTAL_DOMAIN}`, `/api/health*` 404, headers, `reverse_proxy 127.0.0.1:3100` |
| `deploy/caddy/caddy.test.ts` | 5 static tests (placeholders, upstream, 404 before proxy, headers, no hostname/IP literal) |
| `deploy/README.md` | § 1 rows, new § 16 (Polish): checks, DNS, Caddy + drop-in, UFW 80/443, reinstall and enable, proofs, rollback |
| `AGENTS.md` | `src/app` portal shell, `deploy/caddy/`, portal unit, scripts, commands, status lines |
| `Dockerfile` | line-1 comment only |
| `scripts/portal-local.sh` | smoke reuses a healthy portal already on the port (decision 18) |
| `context/foundation/autonomous-run.md` / `.env` | § 2 lint `pnpm lint && pnpm format:check`, smoke `scripts/portal-local.sh smoke 3100`; § 3 serve, ports 3100/3101, protected 3000/4321; § 6 `designs/`, tokens; § 9 1280/400; `updated: 2026-11-12`; § 12 note |
| `context/changes/portal-walking-skeleton/follow-ups/review-fixes.md` | 5 new follow-ups with `Trigger:` |
| four archived `follow-ups/review-fixes.md` | Closed (#1 source-health), Partly closed (#11 observability), Re-deferred (#6 vps-agent-ops, PL-3 audit-fixes-batch) |
| `plan.md`, `change.md`, `handoff.md` | rows 6.1-6.8 ticked; status implemented |

## 3. Verification

| Command | Result |
|---|---|
| `vitest run deploy/caddy` | 5 passed |
| `caddy validate` (Docker, `caddy:2.10.2`, placeholder domain) | `Valid configuration` |
| Break: site file upstream replaced by a hostname literal | red (2 tests: upstream, no-literal); restored |
| Break: `/api/health*` matcher and `respond` removed | red (404-before-proxy test); restored. Meta: the test pins the order (matcher before `reverse_proxy`), not just presence |
| `git grep -i -F` of the public subdomain (read from the run log at check time) | exit 1, no tracked or untracked match |
| `validate-rule-files.sh` | PASS (18 files, 169 paths, missing 0) |
| Break: bogus `deploy/caddy/nothing.caddy` in `AGENTS.md` | FAIL (missing 1); removed, PASS again |
| Profile/env agree | both carry `portal-local.sh smoke 3100`; `untouched Next.js template` absent from `AGENTS.md` |
| Follow-ups | 5 `Trigger:` lines; four archived files carry the lines |
| `grep 'seven units\|One-shot CLI image'` | nothing |
| Scope `git diff --name-only 89a02d1` | only planned files of Phases 1-6, `public/fonts/**`, roadmap, change dir |
| Gate: `pnpm lint`, `format:check`, typegen + `tsc`, `pnpm build` | all OK |
| `vitest run` | 54 files (baseline 51 on main; p5 left 53, +1 = caddy), 1220 tests (p5 1215, +5; main 1167) |
| `scripts/portal-local.sh smoke 3100` | PASS x3, `portal-local: ok`; with a portal already serving: reuses it |
| `baseline.sh` | `Baseline on feat/portal-walking-skeleton at 59d67b7: lint OK; typecheck OK; unit OK 54 passed; build OK; smoke OK` (first run printed `smoke FAIL`: port in use, fixed by decision 18) |
| `validate-rule-files.sh` after the profile edit | PASS (above); the env still parses (baseline ran from it) |
| shellcheck v0.11.0 on `scripts/portal-local.sh` | exit 0 |
| Seam sweep | see decision 20 |
| E2E | skipped: phase says `Full e2e in phase gate: no`, E2E=off |
| Servers / containers | none left (port 3100 free); no sleep/watcher |

## 4. Next command

`/10x-impl-review portal-walking-skeleton`

## 5. Open

- **ARTIFACT GAP closed:** profile §§ 2, 3, 6, 9 are filled; `--setup` has not re-proven them (row 6.16).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`), in `change.md` and `src/app/page.tsx`.
- Manual rows: 1.8, 1.9, 3.6, 3.7, 4.7, 4.8, 5.6 `[reviewer]`, 5.7 `[reviewer]`, 2.6 `[visual]`, 2.7 `[reviewer]`; human 6.9-6.17 (deviations D6/D7/D1/D4, server pre-checks, DNS, Caddy + UFW, reinstall and enable in the § 15 window, proofs, next deploy restarts the portal, `--setup` refresh, roadmap close-out). Exact steps: `deploy/README.md` § 16.
- Follow-ups: `follow-ups/review-fixes.md` (5 items).
- `deploy/` changes reach the server only on the maintainer's reinstall; until then status prints no portal lines and `prod-verify.sh` stays green.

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
16. **Phase 6 exec mode: in this context**, `Driver: impl`, commit message as proposed, planned set staged by path. Would change: n/a.
17. **Caddy tag `caddy:2.10.2`** for `caddy validate` (recorded in runbook § 16). Would change: a newer pinned tag the maintainer prefers.
18. **`portal-local.sh smoke` reuses a healthy portal already on the port** (checks it, never stops it) because `baseline.sh` starts `DEV_CMD` on the gate port and then runs the smoke row; without this the baseline printed `smoke FAIL` (port in use). A non-portal listener is still refused (exit 1). Would change: a baseline that stops starting a dev server for a self-starting smoke.
19. **Archived follow-up #1 (source-health-and-blog-fixes)** marked `Closed by portal-walking-skeleton (p1)`: the nine `minimumReleaseAgeExclude` entries are gone from `pnpm-workspace.yaml` (verified in the diff since 89a02d1).
20. **Seam sweep fixes:** `Dockerfile` line 1 comment (no longer "One-shot CLI image"); `deploy/README.md` § 1 file list, scope line and the unit count in § 15 now name the portal; `AGENTS.md` "untouched Next.js template" replaced. Found and left: `read_tag` exists in three root scripts (`ad-ops-root`, `ad-deploy-root`, `ai-digest-run.sh`) by the existing design (separately installed root scripts, no shared lib) and the health poll exists in `ad-deploy-root` and `image-smoke.sh` in different contexts; not a new duplicate from F-01. `install-ops.sh` already says "eight units"; `PORTAL_FLAGS` is the only flag set in the wrapper, pinned equal to the smoke by a test.


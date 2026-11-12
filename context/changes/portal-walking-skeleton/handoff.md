# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-implement` phase 3 step: the engine image now carries the portal (`/app/portal`, second entrypoint) and `scripts/image-smoke.sh` proves it under the server flags; phases 4-6 are pending. The one thing the next agent must not get wrong: `PORTAL_FLAGS` in `ai-digest-run.sh` must equal the `portal_flags` array of the image smoke (same set, a test compares them), and `cmd_deploy` must never fail the deploy on the portal (verify is the only path to rollback).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | planning, phase 1 (+handoff), phase 2 (+handoff), `feat(portal-walking-skeleton): Portal w obrazie silnika (drugi entrypoint) i smoke obrazu (p3)` (6cb49cf) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; phase 3 left 3.6, 3.7 `[reviewer]` (not mine); earlier: 1.8, 1.9, 2.6 `[visual]`, 2.7 `[reviewer]` |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `Dockerfile` | new stage `portal-build` (pnpm full install, `next build`); `runtime` copies standalone to `/app/portal`, static and public beside it; `runtime` still last, `ENTRYPOINT`/`USER node` unchanged |
| `scripts/image-smoke.sh` | portal block (flags array `portal_flags`, health cmd, `--internal` network, client container, four `PASS: portal` lines), cleanup extended; `ALL PASSED` still last |
| `plan.md`, `handoff.md` | rows 3.1-3.5 ticked; this handoff |

## 3. Verification

| Command | Result |
|---|---|
| `docker build --platform linux/amd64 -t ai-digest:local .` | OK (~2.3 min cold for the new stage) |
| `scripts/image-smoke.sh ai-digest:local` | all earlier lines PASS, four new `PASS: portal ...` lines, `ALL PASSED`; no `ad-smoke*` container left |
| bare `docker run ai-digest:local` | `Usage:` on stderr, exit 2 |
| Deliberate break: `.next/static` COPY removed from `runtime`, rebuilt as `ai-digest:brk` | smoke `FAIL: portal static asset is not 200`; Dockerfile restored from a saved copy, `:brk` image removed. Meta-check: the asset URL is taken from the served HTML (`/_next/static/...css|js` regex), not hard-coded, so the 404 is the missing copy. (A first attempt with BSD `sed -i` failed to edit and was then reverted by `git checkout`, so the Dockerfile edit was re-applied; the broken run above is the real one.) |
| `shellcheck v0.11.0` on `scripts/image-smoke.sh` | exit 0 |
| `pnpm lint`, `pnpm format:check`, typegen + `tsc`, `pnpm build` | all OK |
| `vitest run` | 53 files (baseline 53, +0), 1184 tests (+0) |
| Image size | `ai-digest:local` 1.07 GB total; no pre-change size was measured (not compared) |
| E2E | skipped: phase says `Full e2e in phase gate: no`, E2E=off |
| Registry check | no new package, base image or version introduced (same node and pnpm pins as `deps`); nothing to verify live |
| Servers / containers | none left; Docker 29.1.3 (health start interval supported) |

## 4. Next command

`/10x-tdd portal-walking-skeleton phase 4`

## 5. Open

- **ARTIFACT GAP (carried):** profile §§ 2, 3, 6, 9 say "none" until Phase 6 edits them; phase agents use the plan's commands (`scripts/portal-local.sh smoke 3100`, visual `serve 3101`, protected 3000/4321).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`), recorded in `change.md` and in `src/app/page.tsx`.
- Manual rows: 1.8, 1.9, 3.6 `[reviewer]` (CI image log: four `^PASS: portal ` and `ALL PASSED`), 3.7 `[reviewer]` (runtime last, entrypoint/USER unchanged, size noted above), 2.6 `[visual]` (screenshots root, `/nie-ma`, tab icon at 1280 and ~400 px, server on 3101), 2.7 `[reviewer]`.
- `pnpm format:check` covers `src/app` only (script from phase 1); `scripts/portal-local.test.ts` is outside it.
- Phase 6: fold `pnpm format:check` into the profile's lint row; rest of `observability-fixes` #11 stays open.
- Implementer notes: Phase 4 `exec` vs wrapper `run` and `EXIT` trap; Phase 5 `systemctl is-enabled` missing unit -> `portal=not-found`; `--health-start-interval` needs Docker >= 25.
- Human checklist rows 6.9-6.17 unchanged. Follow-ups booked in Phase 6.
- Image smoke notes: the `--platform linux/amd64` image on this arm64 host prints a platform WARNING into the client output (harmless, the greps are line-exact). `portal-build` copies only `src/app`, `public`, configs, so `tsconfig` `**/*.ts` sees only those.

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

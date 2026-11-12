# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-implement` phase 2 step: the portal shell (kit tokens, empty root page, `/api/health`, standalone
output, `scripts/portal-local.sh`) is committed; phases 3–6 are pending. The one thing the next agent must not get wrong: `cmd_deploy` must never fail the
deploy on the portal (it reports); an unhealthy enabled portal fails `prod-verify.sh`, which is the only path to the
run's rollback — and verify must still pass with a notice when the portal lines are missing (old server scripts).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | planning commits, phase 1 (+ handoff), `feat(portal-walking-skeleton): Portal shell … (p2)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | see `grep -c '^- \[ \]' plan.md`; phase 2 left: 2.6 `[visual]`, 2.7 `[reviewer]` (not mine); phase 1 left 1.8, 1.9 |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/globals.css`, `src/app/fonts.css`, `src/app/icon.svg`, `public/fonts/**`, `public/reading-desk-mark.svg` | kit global layer copied from `designs/` (fonts, licences, manifest, icon and mark byte-identical; the two CSS files only Prettier-formatted) |
| `src/app/layout.tsx`, `src/app/page.tsx` | kit root layout merged (`lang="pl"`, `dark`, title `AI Digest · Reading Desk`, no `next/font`); root page = mark + wordmark, DESIGN-GAP comment |
| `src/app/api/health/route.ts` | static GET answering `ok` (no `dynamic` export: `cacheComponents` is on and the route prerenders as static) |
| `next.config.ts` | `output: "standalone"`, `poweredByHeader: false` |
| `scripts/portal-local.sh`, `scripts/portal-local.test.ts` | `serve <port>` / `smoke <port>` (copies static and public into standalone, kills only its own server); usage and protected-port tests |
| deleted | `src/app/favicon.ico`, `public/{file,globe,next,vercel,window}.svg` |
| `plan.md`, `handoff.md` | rows 2.1-2.5 ticked; this handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-walking-skeleton` |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | `.next/standalone/server.js` written; three PASS lines and `portal-local: ok`, exit 0; `lsof -ti :3100` empty after |
| `grep -rn "next/font\|Geist\|vercel" src/app` | nothing; favicon and five template SVGs gone |
| `cmp`/`diff` against `designs/` | icon.svg, mark and all of `public/fonts` identical; `globals.css` and `fonts.css` differ only by Prettier formatting (not diffed line by line) |
| Deliberate break: health body `ok` -> `bad` | smoke FAIL `/api/health did not answer ok`; restored via `git checkout --`. Meta-check: the break is a wrong body, not a 500 as the plan words it; the check is the `ok` equality, so a 500 would fail it the same way (curl -f) |
| Deliberate break: wordmark text removed | smoke FAIL `GET / does not render >AI Digest<`; restored. Meta-check: the assertion needs the angle brackets, so the RSC payload copy of the text cannot satisfy it |
| Deliberate break: static copy skipped | FAIL `static asset ... is not 200` (404); restored |
| `pnpm lint`, `pnpm format:check`, typegen + `tsc`, `pnpm build` | all OK |
| `vitest run` | 53 files (baseline 52 after phase 1, +1), 1184 tests (+8) |
| E2E | skipped: phase says `Full e2e in phase gate: no`, E2E=off |
| Registry check | no new package or font name introduced (fonts and mark come from the local kit); nothing to verify live |
| Servers | only 3100, killed; none left |

## 4. Next command

`/10x-implement portal-walking-skeleton phase 3`

## 5. Open

- **ARTIFACT GAP (carried):** profile §§ 2, 3, 6, 9 say "none" until Phase 6 edits them; phase agents use the plan's commands (`scripts/portal-local.sh smoke 3100`, visual `serve 3101`, protected 3000/4321).
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`), recorded in `change.md` and in `src/app/page.tsx`.
- Manual rows: 1.8, 1.9, 2.6 `[visual]` (screenshots root, `/nie-ma`, tab icon at 1280 and ~400 px, server on 3101), 2.7 `[reviewer]`.
- `pnpm format:check` covers `src/app` only (script from phase 1); `scripts/portal-local.test.ts` is outside it.
- Phase 6: fold `pnpm format:check` into the profile's lint row; rest of `observability-fixes` #11 stays open.
- Implementer notes: Phase 4 `exec` vs wrapper `run` and `EXIT` trap; Phase 5 `systemctl is-enabled` missing unit -> `portal=not-found`; `--health-start-interval` needs Docker >= 25.
- Human checklist rows 6.9-6.17 unchanged. Follow-ups booked in Phase 6.

## 6. Autonomous decisions

1. **Exec mode: in this context** (Recommended was delegate; the breaks run here anyway). Would change: a much larger phase.
2. **Commit message approved as proposed**, staged by path.
3. **No `export const dynamic` in the health route:** `cacheComponents: true` rejects route segment config; a plain GET is prerendered static. Would change: a Next build error showing otherwise.
4. **Root page uses a plain `<img>`** for the kit SVG (with an eslint-disable and reason) rather than `next/image`, which gives nothing for a 32 px static SVG. Would change: the kit later specifies `ReadingDeskMark` (it is a nav component, out of scope here).
5. **Tokens:** `bg-background text-foreground font-display` from the kit's `@theme`; no raw hex.
6. Earlier plan-review decisions (deploy reports, verify fails; `/api/health*` closed at Caddy; `--health-start-interval 2s`; PL-3 re-deferred) stand.

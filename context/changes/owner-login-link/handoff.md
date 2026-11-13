# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-implement owner-login-link phase 3` step of run 2026-11-13-obsfix-s01: phase 3 (proxy gate, `/login`, `/login/verify`,
logout, kit Button, build config, smokes, Dockerfile source copy) is committed (`f472ec7`). What the next agent must not get wrong: the
unauthenticated `/` is a 307 to `/login`; Playwright's `getByRole("alert")` is ambiguous on these pages because Next's route announcer
also has `role="alert"` (use `p[role=alert]` / `#login-error` / `#confirm-error`); the E2E `webServer` has no mail/portal env, so the
login flow itself is not drivable until phase 4's harness sets it.

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | p1 `88a82ad`, p2 `b82d1e3`, p3 `f472ec7`, handoff commits between |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/proxy.ts` | the gate: open `/login`, `/login/verify`, `/api/health`; `/api/*` without session 401 empty; pages 307 `/login?next=`; signed-in `/login` 307 `/`; matcher excludes static assets; redirects via `NextResponse.redirect` (Next relativises same-host `Location`) |
| `src/app/login/{page,login-form,actions}.ts(x)` | request form (static shell, hidden `next` streams in behind Suspense so a click never loses form state) and the two login Server Actions |
| `src/app/login/verify/{page,confirm-form}.tsx` | GET confirm page (no state change), invalid/not-configured/busy states |
| `src/app/session.ts`, `src/app/logout.ts` | `requireSession` (DAL) and the logout action (re-checks the session, `endSession`, deletes the cookie with `secure`+`path`) |
| `src/app/page.tsx` | F-01 shell + ghost „Wyloguj” top-right (DESIGN-GAP 6) |
| `src/components/ui/button.tsx`, `src/lib/utils.ts`, `components.json` | kit copies (prettier-formatted); deps pinned exact: `class-variance-authority` 0.7.1, `radix-ui` 1.4.3, `clsx` 2.1.1, `tailwind-merge` 3.7.0 |
| `next.config.ts`, `package.json` | `outputFileTracingIncludes`, `images.unoptimized`, `format:check` scope |
| `scripts/portal-local.sh` (+ test), `scripts/image-smoke.sh`, `Dockerfile`, `tests/e2e/seed.spec.ts` | new smoke lines, stale-reuse refusal, portal-build copies, seed follows the redirect |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (format covers `src/app src/components src/lib src/proxy.ts`) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 62 files / 1432 tests passed (phase 2 end 62 / 1431: +0 files, +1 test; baseline on main 58 / 1364) |
| `pnpm build` | exit 0, no tracing warning; standalone has `0008_source_health.sql` and `0001_portal_auth.sql`, no `data/`; `data/` listing unchanged, no `data/portal` (build ran with a scratchpad `AI_DIGEST_ROOT` and local/test mail and portal variables) |
| `scripts/portal-local.sh smoke 3100` | PASS x4 (health, `/` redirects to `/login`, `/login` renders Wróć do czytelni, static asset), port free |
| `scripts/audit-prod.sh` | `audit: ok prod high=0 critical=0` |
| `playwright test` (full) | 1 passed (e2e baseline 1, +0), ports 3102 and 3100 free after |
| live check (scratchpad root) | `/api/anything` 401, `/api/health` 200 ok, bogus cookie `/` 307 `/login`, `/deep/path?a=1` 307 `/login?next=%2Fdeep%2Fpath%3Fa%3D1`; a real browser: request click gives the `failed` alert (no SMTP listener, `portal.db` created under the scratchpad root), bogus verify token gives the invalid state; a token issued through the store logs in (cookie httpOnly, Lax, path `/`), signed-in `/login` goes to `/`, „Wyloguj” ends the session; the server log holds no token |

Deliberate breaks (each restored, `cmp` against a backup):
- B1 `/` added to the proxy allowlist: smoke `FAIL: GET / is not a 307 to /login: 200` and the seed spec red (URL not `/login`). Meta-check: the smoke proves the redirect, the seed proves a browser lands on the login screen; both are the gate.
- B2 `outputFileTracingIncludes` removed (also after moving `.next` aside, rebuilt from cold): the standalone still contains both migration folders and the live check stays green — Turbopack traces the migration directories by itself. The break did NOT go red, so row 3.4 is left un-ticked; the includes stay as an explicit, harmless contract. A different proof (an asserted trace of the files) would need a build-output test; left to the reviewer.
Not run here: Docker image build and `image-smoke.sh` (phase 5, row 5.2); `Full e2e in phase gate: yes` was honoured.

## 4. Next command

`/10x-implement owner-login-link phase 4`

## 5. Open

- Row 3.4 un-ticked (B2 above); rows 3.7 [visual], 3.8 [human], 3.9 [reviewer] not mine. 5.12-5.15 and CI-at-ship 5.10, 5.11 later.
- Phase 4: the E2E `webServer` must set `AI_DIGEST_ROOT` (temp), the SMTP sink variables and `PORTAL_PUBLIC_URL` so the flow works; the seed currently passes with no portal env (not configured: every page is behind the gate anyway). Use `p[role=alert]` locators.
- `Dockerfile` changes (portal-build copies) are unbuilt locally; phase 5 builds the image and runs `image-smoke.sh`.

## 6. Autonomous decisions

1. Execution mode (delegate or in context), commit message and next-phase prompts: implemented in this context, proposed message, stopped after phase 3.
2. `radix-ui` pinned 1.4.3 (kit's `^1.4`, latest 1.x that is old enough), the others at the kit's resolved versions; `server-only` not imported (package absent).
3. The proxy redirects with `NextResponse.redirect(new URL(path, request.url))`: a hand-built relative `Location` makes Next throw `Invalid URL`; Next itself relativises same-host redirects, so the smoke still sees `/login…`.
4. The hidden `next` field streams behind Suspense inside a static form shell: a Suspense-swapped whole form lost its state when clicked before the swap (found in a live browser check).
5. Verify-page copy beyond the plan (DESIGN-GAP 3, marked in code): pending „Logowanie…”, busy „Nie udało się zalogować. Spróbuj ponownie za chwilę.”, not configured reused; a missing token shows the invalid state.
6. `prettier --write` reformatted the copied kit files; they are no longer byte-identical but carry the source header.
Would change: a maintainer-supplied copy for DESIGN-GAPs 1-6.

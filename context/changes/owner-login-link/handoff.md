# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-new` step of run 2026-11-13-obsfix-s01: the change folder and `change.md` (status `new`) exist, with the roadmap-claim table, the kit binding (PRD wins on behaviour; six DESIGN-GAPs), the migration call (0009, new tables) and a Production risks section. The thing the next agent must not get wrong: the portal container today has no DB mount, no secrets and no `src/core` in its build (`mode_portal`, `PORTAL_FLAGS`, `Dockerfile` stage `portal-build`), and a portal that migrates on start makes a rollback break the engine at once (change.md § Production risks 2).

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | 1: `docs(owner-login-link): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | no `plan.md` yet |
| Working tree | clean after the commit (`tree-clean.sh`) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/owner-login-link/change.md` | identity; roadmap claim vs repo table; design kit binding and DESIGN-GAPs 1–6; migration expected; Production risks 1–6; follow-ups with `Trigger:` S-01 and adjacent; Autonomous decisions 1–8 |
| `context/changes/owner-login-link/handoff.md` | this file |

## 3. Verification

Docs-only step: no code changed, so lint/typecheck/Vitest/build/smoke/E2E were not run (baseline on main at `bd96735` per the contract: unit 58 files / 1364 tests, e2e 1 passed — inherited, unverified in this step).

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/owner-login-link` |
| handoff heading check (schema's verifier loop) | no `MISSING:` lines |
| `.claude/skills/10x-autonomous-run/scripts/tree-clean.sh` after commit | see commit step (expected `CLEAN`) |
| Repo facts in change.md | read in this step: `deploy/systemd/ai-digest-run.sh` `mode_portal`/`PORTAL_FLAGS`, `Dockerfile`, `src/core/db/open.ts` `migrate`/`openDatabase`, `src/core/mail/smtp.ts` exports, `src/app/`, `next.config.ts`, `playwright.config.ts`, `designs/docs/SCREENS.md` § Login, `LoginSketch`, `designs/email/README.md` |

No servers, watchers or background shells were started.

## 4. Next command

`/10x-research owner-login-link`

## 5. Open

Questions `/10x-research` must answer (change.md § Production risks and claim table):
- Who applies migration 0009: engine only, or the portal on start (`openDatabase` → `migrate` in `src/core/db/open.ts`); rollback behaviour on v9 for the engine and the previous portal; runbook wording.
- Standalone tracing: do `better-sqlite3` and `src/core/db/migrations/*.sql` reach `/app/portal` (`Dockerfile` stage `portal-build` copies only `src/app` today); prove on the built tree and in `scripts/image-smoke.sh`.
- Portal container changes in `deploy/systemd/ai-digest-run.sh` `mode_portal` / `PORTAL_FLAGS` (root mount, uid 1000, env file) kept equal to `scripts/image-smoke.sh` `portal_flags`; which env file (narrow portal file vs `secrets.env`) — maintainer runbook step § 16.
- Next 16 `proxy.md` vs `middleware.md` (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/`); RSC/prefetch payloads also gated; `/api/health` stays open on loopback.
- Link base URL from server config, never the `Host` header; cookie flags behind Caddy (TLS terminated there).
- Link-request throttle and code attempt limits stored in the DB; codes never logged (test-plan risk #7, `notify-failure` reads the portal journal).
- E2E: capturing the login link in Playwright (in-process `smtp-server` as an extra `webServer` entry or a test sink), auth `setup` project + storageState (`test-stack.md` § E2E says S-01 adds them; that section belongs to `/10x-e2e-setup`).
- Smoke assertions (`scripts/portal-local.sh smoke`, `scripts/image-smoke.sh`) on `GET /` after `/` becomes the login screen.
- New prod deps for kit `Button` (`class-variance-authority`, `radix-ui`, `clsx`, `tailwind-merge`) vs `minimumReleaseAge` and `scripts/audit-prod.sh`.

DESIGN-GAPs (change.md § Design kit binding): request-link button copy; "link sent" state; expired/used/invalid link states; throttled state; the login-link e-mail; logout control.

Follow-ups in scope (archive `2026-11-12-portal-walking-skeleton/follow-ups/review-fixes.md`): #1 login-flow E2E, #5 kit-vs-PRD (resolved in change.md), #8 `images: { unoptimized: true }`, #2 widen `format:check` (fires with code outside `src/app`), #7 only if `scripts/portal-local.sh` is edited.

Carried: `context/foundation/test-plan.md` has no portal/login risk (phase-1 only) — the E2E "risk id in the title" rule has nothing to cite; the plan names the PRD quality-boundary line instead; a `/10x-test-plan --refresh` is the maintainer's.

Human (later `[human]` rows): runbook § 16 (DNS exists; Caddy, UFW, reinstall, enable) plus the new portal env file / login-address variable; first live login mail, single-use proof.

## 6. Autonomous decisions

See `context/changes/owner-login-link/change.md` § Autonomous decisions 1–8 (each with chosen, rejected, why, what would change it). In short: next step `/10x-research` (step prompt); title from the roadmap outcome; PRD wins over the kit on behaviour, kit layout/copy reused, gaps never invented (reversal: kit gains login-link copy); S-01 not gated on the F-02 restore drill (reversal: storing non-disposable data); migration 0009 with new tables (reversal: a stateless single-use design); login address is a new server variable, not `MAIL_TO` (reversal: plan defaults it to `MAIL_TO` with S-09 never writing it); production decisions deferred to research; no roadmap status edit.

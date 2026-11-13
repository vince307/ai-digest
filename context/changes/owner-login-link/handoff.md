# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-plan` step of run 2026-11-13-obsfix-s01: `plan.md` (6 phases, 45 Progress rows) and
`plan-brief.md` are written, `change.md` is `planned`, roadmap S-01 is `planning`. The thing the next agent must not
get wrong: auth state lives in a **separate `portal.db` with its own migration track** (not engine migration 0009),
and the `open.ts` build fix (P1) plus the `Dockerfile` source copy and both smoke changes (P3) must land before or
with the first `src/app` import of `src/core`.

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | 3 after this step: `docs(owner-login-link): change identity (autonomous run)`, `docs(owner-login-link): research`, `docs(owner-login-link): plan` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 45 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/owner-login-link/plan.md` | plan: 6 phases with Driver lines, Success Criteria, Autonomous decisions 1–12, `## Progress` |
| `context/changes/owner-login-link/plan-brief.md` | two-page brief: decisions table, phases at a glance |
| `context/changes/owner-login-link/change.md` | frontmatter `status: preparing → planned` |
| `context/foundation/roadmap.md` | S-01 `proposed → planning` (At a glance row + item Status), `updated: 2026-11-13` |
| `context/changes/owner-login-link/handoff.md` | this file |

## 3. Verification

Plan step: no product code changed; the local gate was not run (baseline on main at `bd96735` inherited, unverified here).

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/owner-login-link` |
| Python check: each `## Phase N:` body starts with `Driver:`, `Driver why:`, `Full e2e in phase gate:` | P1 tdd/no, P2 tdd/no, P3 impl/yes, P4 impl/yes, P5 impl/no, P6 e2e/yes |
| Same check: Success Criteria bullets vs Progress rows per phase | 1:1 for all six phases (auto 4/4/6/5/9/4, manual 1/1/3/1/6/1) |
| `metadata-guard.mjs inspect` then `mark-planned --expected-sha256 …` | `{"changed":true,…}` |
| CI log lines cited by rows 5.10/5.11 | read in `.ci-local/3c07ae5ce27b5a7191bc8f5fb1d67f99e9c868a6/{image,gate,ops-check}.log` (bd96735 and cddd6e0 reused that sha's result): `PASS: portal /api/health ok`, `PASS: portal static asset 200`, `PASS: portal healthy under the server flags`, `PASS: smtp-server not in the image`, `ALL PASSED`, `::: pnpm format:check`, `::: audit`, `Test Files  58 passed (58)`, `PASS: systemd units installed and verified` |
| handoff heading check (schema verifier loop) | no `MISSING:` lines |

No deliberate breaks (no code). No server, watcher or background shell started.

## 4. Next command

`/10x-plan-review owner-login-link`

## 5. Open

- Manual rows (human checklist): 3.7 `[visual]` all login states at 1280/~400 px; 3.8 `[human]` DESIGN-GAP copy 1–6
  incl. the login mail; 5.12 `[human]` deviations (separate `portal.db` not 0009, `PORTAL_LOGIN_EMAIL` not `MAIL_TO`,
  full proxy lookup, `portal.db` not backed up); 5.13 `[human]` `portal.env`, reinstall `deploy/`, runbook § 16;
  5.14 `[human]` live login proof incl. Server Actions Origin behind Caddy; 5.15 `[human]` refresh `test-stack.md`
  § E2E (`/10x-e2e-setup`) and `test-plan.md` portal risk (`/10x-test-plan --refresh`).
- CI-at-ship rows: 5.10 (`image` log, three new portal lines as regex), 5.11 (`gate` and `ops-check` logs).
- DESIGN-GAPs 1–6 (change.md) get code comments in P2 (gap 5, `src/core/mail/login-mail.ts`) and P3 (gaps 1–4, 6,
  `src/app/login/`, `src/app/page.tsx`).
- Follow-ups to file in P5 (`context/changes/owner-login-link/follow-ups/review-fixes.md`): S-02 read-only engine DB;
  `migrate` version tolerance; stale `test-stack.md` § E2E; `test-plan.md` portal risk; Playwright as a `ci-local` job.
- Plan-review attention: P3 is the largest phase (proxy, 2 pages, actions, Button, config, two smokes, Dockerfile,
  seed); the E2E run-dir pattern (`process.env.AI_DIGEST_E2E_DIR ??= mkdtemp` in `playwright.config.ts`) relies on
  workers inheriting the main process env.

## 6. Autonomous decisions

1. **No questions asked; complexity HIGH taken as given; zero substantive questions** — research answered every
   design question with a recommendation; the step prompt forbids `AskUserQuestion`. Would change: a human session.
2. **Six phases: tdd, tdd, impl, impl (E2E harness), impl (server/docs/seam sweep), e2e** instead of research's five.
   Chosen: the seam sweep must sit in the last impl/tdd phase with e2e after it, and the profile write must come later
   than the gate change (P4 adds port 3103, P5 writes profile §§ 2/3/9). Rejected: research order (e2e before the last
   impl phase). Would change: the contract letting an e2e phase write the profile.
3. **Dockerfile source copy and both smoke-assertion changes moved from research's P5 into P3** so the image builds and
   its smoke matches at every phase commit. Would change: none.
4. **Separate `portal.db`**, against change.md's literal "0009" (row 5.12). Would change: maintainer preferring one DB.
5. **Distinct throttled / not-configured / failed states** instead of research's single "sent if allowed" message (no
   address field, nothing to enumerate). Would change: an address input.
6. **Portal requires `AI_DIGEST_ROOT`** (no repo-root fallback) so a local portal never writes `data/`. Would change: none.
7. **DESIGN-GAP copy** chosen as listed in plan decision 9; `[human]` 3.8, `[visual]` 3.7. Would change: designer copy.
8. **P4 marked `Full e2e in phase gate: yes`** although it is test infrastructure (its only proof is the suite).
   Would change: the orchestrator requiring `no` (rows 4.1/4.2 still run it).
9. **Roadmap S-01 → planning committed with the plan** (step prompt), against the skill's "leave uncommitted". Would
   change: none.

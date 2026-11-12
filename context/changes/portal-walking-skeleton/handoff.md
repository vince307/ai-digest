# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-plan` step: `plan.md` (six phases, `## Progress` with 55 open rows) and `plan-brief.md` are
written, `change.md` is `planned`, roadmap F-01 is `planning`. The one thing the next agent must not get wrong:
`prod-verify.sh` must treat missing portal lines (old server `ad-ops-root`) or a not-enabled unit as a pass with a
notice — production verify has to stay green until the maintainer reinstalls `deploy/` and enables the portal.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | 3 on the branch after this step (identity, research, `docs(portal-walking-skeleton): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 55 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (five files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-walking-skeleton/plan.md` | Full plan: 6 phases with Driver lines, success criteria, Autonomous decisions D1–D13, Progress |
| `context/changes/portal-walking-skeleton/plan-brief.md` | Two-page brief |
| `context/changes/portal-walking-skeleton/change.md` | Frontmatter `status: preparing → planned` |
| `context/foundation/roadmap.md` | F-01 `ready → planning` (At a glance row and item body) |
| `context/changes/portal-walking-skeleton/handoff.md` | This handoff |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-walking-skeleton` |
| Plan structure check (grep) | 6 `## Phase N:` bodies, each with `Driver:`, `Driver why:`, `Full e2e in phase gate: no`; 6 `### Phase N:` Progress blocks; success-criteria bullets map 1:1 to rows (9/7/7/8/7/17) |
| `pnpm view` (registry, 2026-11-12) | next/eslint-config-next 16.4.6, react 19.3.1, nodemailer 10.5.0, smtp-server 3.21.4, tailwindcss 4.3.5, @types/node 22.20.5, prettier 3.10.1 (today) / 3.9.10, prettier-plugin-tailwindcss 0.8.1; SDK 0.3.322 published 2026-11-10 |
| `.ci-local/c56af58…/{gate,image,ops-check}.log` | Lines cited by `[reviewer] (CI at ship)` rows seen there (`::: pnpm lint`, `Test Files  51 passed (51)`, `ALL PASSED`, `PASS: systemd units installed and verified`, `PASS: status works; …`); new lines are regexes |
| Lint / typecheck / Vitest / build | not run: plan-only step, no code changed (baseline on main `89a02d1` from the contract, inherited, unverified) |
| Background processes | none started |

## 4. Next command

`/10x-plan-review portal-walking-skeleton`

## 5. Open

- **ARTIFACT GAP (carried, now planned):** profile §§ 2, 3, 6, 9 say "none"; Phase 6 edits them (port 3100/3101,
  protected 3000/4321, smoke `scripts/portal-local.sh smoke 3100`, design source `designs/`); until then phase agents
  use the commands the plan names. `[human]` row 6.16: `--setup` refresh confirms before S-01.
- **DESIGN-GAP:** no kit view for an empty root page (`designs/docs/SCREENS.md`); recorded in `change.md`; page shows
  only the mark and the wordmark.
- Human checklist (Progress rows 6.9–6.17, maintainer): confirm three literal-text deviations (no browser test, public
  empty page without login, public 80/443); server pre-checks; DNS A record for „domena portalu”; Caddy + drop-in +
  UFW 80/443; reinstall `deploy/` in the § 15 window and `systemctl enable --now ai-digest-portal.service`; HTTPS +
  `ad-ops status` + `prod-verify.sh` proof; next deploy restarts the portal; `--setup` refresh; roadmap close-out.
- Open items the phases resolve: pnpm 12 release-age default (Phase 1 steps down a refused version); `pnpm audit`
  output shapes (Phase 1 records); standalone under `--read-only` (Phase 3 image smoke).
- Follow-ups booked in Phase 6 (`follow-ups/review-fixes.md`): Playwright before S-01, Prettier widening, `deploy.yml`
  portal verify, Friday-check alarm on a disabled portal, kit `/login` vs PRD one-time link.

## 6. Autonomous decisions

1. **No questions asked; complexity HIGH; budget 0** (contract rule 1: never ask). Research + owner inputs answer the
   product questions; the rest is D1–D13 in `plan.md` § Autonomous decisions. Would change: a human in the loop.
2. **Six phases, impl ×4 / tdd ×2** (gate · shell · image · unit · deploy+verify · ingress/docs/sweep), as research
   proposed; Phases 4 and 5 kept apart. Would change: plan review asking to merge 4 and 5.
3. **`portal` mode of `ai-digest-run.sh` instead of research's separate wrapper** (D3): one `read_tag`. Would change:
   the wrapper's lock/exit semantics blocking a long-running mode.
4. **Deploy fails on an unhealthy enabled portal (D4)** so the run's rollback applies; `deploy.yml` untouched.
   Would change: false rollbacks from a flaky health check.
5. **Deviations from literal text, each a `[human]` row 6.9:** roadmap "pierwszy test przeglądarkowy" deferred (D6);
   PRD "wszystko za logowaniem" — public empty page until S-01 (D7); PRD "nie zabiera portów" read as CoiledSpring's
   ports (D1). Would change: the owner rejecting any of them.
6. **Audit CI-only, format check joins the local lint row** (D9, Phase 6 profile edit). Would change: a reliable
   offline audit mode.
7. **Roadmap status edit committed with the plan**, overriding the skill's "leave uncommitted" (step prompt: clean
   tree wins). Would change: none.

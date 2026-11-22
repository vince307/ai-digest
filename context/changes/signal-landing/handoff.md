# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Written by the `/10x-plan` step of run `2026-11-22-signal`. `plan.md` (5 phases, 27 Progress rows) and `plan-brief.md`
exist; nothing is implemented. The next agent must not miss that the login CTA stays an exact „Zaloguj” in its own
element (the three smoke scripts read `>Zaloguj<`) and that the Phase 1 agent takes the logged-in „before” shots before
its first edit to `globals.css`.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | 3 on top of `89b3b8e`: change identity, research, `docs(signal-landing): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| Progress rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (only the four files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-landing/plan.md` | full plan: P1 tokens (impl, e2e yes), P2 guards (tdd, e2e no), P3 landing + E2E/auth assertion updates (impl, e2e yes), P4 AGENTS.md + follow-ups + seam sweep (impl, e2e no), P5 anon E2E spec (e2e, e2e yes); `## Autonomous decisions`, `## Progress` |
| `context/changes/signal-landing/plan-brief.md` | two-page brief with the key-decisions table |
| `context/changes/signal-landing/change.md` | status `preparing` → `planned` |
| `context/changes/signal-landing/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-landing` |
| `metadata-guard.mjs inspect` / `mark-planned` | `changed: true`, status `planned` |
| `grep -c signal-landing context/foundation/roadmap.md` | 0 — no roadmap item, roadmap untouched (non-roadmap change) |
| Success Criteria ↔ Progress mapping | checked one-to-one per phase (P1 4+2, P2 3+1, P3 4+3, P4 3+2, P5 4+1 = 27) |
| `.ci-local/5a5ae54…/gate.log`, `image.log` read | real lines ` Test Files  164 passed (164)`, `├ ◐ /landing`, `PASS: portal / renders the landing` cited in row 4.5 |
| Gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan-review signal-landing`

## 5. Open

- Manual rows (human checklist): 1.5 `[visual]` logged-in before/after `/`, `/items`, `/settings` light+dark at 1280;
  1.6 `[human]` owner accepts the colour shift; 3.5 `[visual]` landing matrix at 1440/390; 3.6 `[human]` owner accepts the
  landing copy; 2.4, 3.7, 4.4, 5.5 `[reviewer]`; 4.5 `[reviewer] (CI at ship)` gate/image log lines.
- DESIGN-GAP planned: the newsletter „wkrótce” note wording (owner decided „disabled + wkrótce”, text ours) in
  `src/app/landing/newsletter.tsx`.
- Follow-ups P4 will record in `follow-ups/review-fixes.md`: favicon, radius scale + dialog shadow, `max-w-[68ch]`
  exceptions via `--container-reading` (all `signal-portal`); profile § 6 board (`[human]`); „Otwórz aplikację” label;
  newsletter backend.
- Risks: 87→~25 landing token consolidation fidelity (visual gate); before shots need the Playwright fallback on 3101.

## 6. Autonomous decisions

1. **Login CTA exact „Zaloguj”** (orchestrator: lower-risk). Rejected „Otwórz aplikację” + smoke marker `href="/login"`:
   three script edits, `image-smoke.sh` unexercised by any phase gate. Would change: owner asks for the design label.
2. **Beta label „Napisz w sprawie testów ↗”**, newsletter disabled + „wkrótce” (orchestrator/owner). Would change: owner word.
3. **Phase order impl, tdd, impl, impl, e2e** — seam sweep in P4, the last impl phase, E2E after it (orchestrator). Would
   change: plan review asking a merge.
4. **CSS scoping test added** (`landing-css.test.ts`, P2) beyond research, because Next keeps a page's global CSS after
   navigation. Would change: plan review choosing CSS Modules after a proving build.
5. **Token parity test in P1** (`globals-tokens.test.ts`) so the impl phase has a real deliberate break. Would change:
   plan review judging it redundant.
6. **Before shots by the P1 agent before its first edit**, fallback `ARTIFACT GAP` + visual gate rebuilds base. Would
   change: the visual gate preferring to build the base sha.
7. **h1 without `<br>`** (block span + space) so the accessible name is exactly „Mniej szumu. Więcej konkretów.”. Would
   change: E2E switching to a regex name.
8. No `plan-brief` skipped; skill's interactive steps (complexity, questions, phase approval, clipboard) skipped —
   unattended run (contract rule 1). No subagents: research already mapped the code; the few facts needed were read directly.

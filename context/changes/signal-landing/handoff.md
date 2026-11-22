# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Written by the `/10x-plan-review` step of run `2026-11-22-signal`. The plan is reviewed (VERDICT: PROCEED), four fixes
applied in `plan.md`; nothing is implemented. The Phase 1 agent must take the six logged-in „before” shots BEFORE its
first edit to `globals.css`, and the new `globals.css` header comment must name the Signal package without any
`designs/` path (review F2).

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | 4 on top of `89b3b8e`: change identity, research, plan, `docs(signal-landing): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| Progress rows remaining | 27 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (only the four files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-landing/reviews/plan-review.md` | review report: 2 critical, 2 warnings (all FIXED), 2 observations (Known risks); ends `VERDICT: PROCEED` |
| `context/changes/signal-landing/plan.md` | fixes: Phase 1 § 4 comment without a `designs/` path; Phase 1 § 5 exact block headers for the parity test; Phase 2 count „Phase 1 count + 2 files”; row 3.2 `localStorage.setItem` instead of `localStorage`; Phase 5 newsletter `force` click + request collector; new `## Known risks` |
| `context/changes/signal-landing/change.md` | status `planned` → `plan_reviewed` |
| `context/changes/signal-landing/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/signal-landing` |
| Grounding (read in this step) | `globals.css` block headers and the 24 role names = research § 1 rows; `layout.tsx` renders `<ThemeScript />` (`THEME_SCRIPT` inlines `localStorage.getItem`) → F1; `landing-imports.test.ts` `violations`/`resolveLocal`/`ALLOWED` as the plan says; `ui-literals.test.ts` `scan` `.tsx` only, `color-mix(` in `PATTERNS`; `src/proxy.ts` matcher; global reduced-motion block sets `scroll-behavior: auto !important` |
| `grep -rnE "AI Digest\|Zaloguj" tests/e2e scripts` | landing assertions only in the four specs + `auth.setup.ts` Phase 3 lists, and `>Zaloguj<` in the three smoke scripts; `seed.spec.ts` hits are logged-in |
| `grep -rnE "rgb\(\|toHaveCSS\|getComputedStyle" tests src scripts` | no computed-colour assertion → Phase 1 value shift breaks no test |
| `grep -c '^- \[ \]' plan.md` | 27 (Progress unchanged in count; row 3.2 text updated) |
| Gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

## 4. Next command

`/10x-implement signal-landing phase 1`

## 5. Open

- Manual rows (human checklist): 1.5 `[visual]` logged-in before/after `/`, `/items`, `/settings` light+dark at 1280;
  1.6 `[human]` owner accepts the colour shift; 3.5 `[visual]` landing matrix at 1440/390; 3.6 `[human]` owner accepts the
  landing copy; 2.4, 3.7, 4.4, 5.5 `[reviewer]`; 4.5 `[reviewer] (CI at ship)`.
- DESIGN-GAP planned: the newsletter „wkrótce” note wording in `src/app/landing/newsletter.tsx` `Newsletter`.
- Known risks (plan.md `## Known risks`): Phase 3 size (return `NEEDS_CONTINUATION` rather than cut the port);
  pure-hex id selectors would trip `scripts/ui-literals.test.ts` `PATTERNS`.
- Follow-ups Phase 4 will record in `follow-ups/review-fixes.md`: favicon, radius scale + dialog shadow,
  `--container-reading`, profile § 6 board (`[human]`), „Otwórz aplikację” label, newsletter backend.

## 6. Autonomous decisions

1. **Verdict PROCEED, not RETHINK** — every risky claim held against the code; the defects were local contradictions.
   Would change: a token or landing approach that breaks the portal at the Phase 1 visual gate.
2. **F1 fixed by narrowing the row to `localStorage.setItem` + a grep of `src/app/landing/`** (rejected: dropping the
   check). Would change: the theme script moving out of the root layout.
3. **F2 fixed by naming the package without a path** (rejected: allowing a comment exception in the sweep — the owner
   constraint says never reference `designs/` paths from code). Would change: an owner word allowing it.
4. **F6 kept Phase 3 whole** (rejected: splitting the landing from its spec edits — the intermediate commit would be red).
   Would change: Phase 3 returning `NEEDS_CONTINUATION` twice.
5. No sub-agent for the deep check: the risky claims were a handful of targeted reads, done inline. Triage decided in
   place (contract rule 1): CRITICAL/WARNING fixed, OBSERVATIONs to `## Known risks`.

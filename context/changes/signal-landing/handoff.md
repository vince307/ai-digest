# Handoff — `signal-landing` (slice non-roadmap, `fix:signal-landing`)

Written by the `/10x-impl-review signal-landing` step of run `2026-11-22-signal`. All suites re-run green, one CRITICAL (production host name in `change.md`) fixed in the tree, `MERGE: CLEAR`; `change.md` is `impl_reviewed`. The next agent must not miss that the host name still sits in the branch history (commit 60a33ea) — an owner follow-up, never a history rewrite by the run.

## 1. State

| | |
|---|---|
| Branch | `feat/signal-landing`, cut from `main` at `89b3b8e` |
| Commits | phases `79e6d9e`, `49ac9bb`, `0413cc7`, `acc283b`, `65f1fdd`; review fix `dde1be9`; this docs commit; plus earlier docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| Progress rows remaining | 5 (`grep -c '^- \[ \]' plan.md`): 1.5 `[visual]`, 1.6 `[human]`, 3.5 `[visual]`, 3.6 `[human]`, 4.5 `[reviewer] (CI at ship)` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/signal-landing/reviews/impl-review.md` | review report (F1 critical fixed, F2 warning follow-up, O1–O6), ends `MERGE: CLEAR — …` |
| `context/changes/signal-landing/change.md` | F1 fix (claim-table row „Login link” no longer names the host), status `impl_reviewed` |
| `context/changes/signal-landing/follow-ups/review-fixes.md` | four new entries with `Trigger:` (F2 dark border contrast, F1 history, O1 tablist semantics, O2 scoping-guard gaps) |
| `context/changes/signal-landing/plan.md` | `[reviewer]` rows 2.4, 3.7, 4.4, 5.5 ticked |
| `context/changes/signal-landing/handoff.md` | this file |

## 3. Verification

All observed in this step on `d50b63a` (the fix touches only `change.md`).

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 167 files / 3185 tests (baseline 164 / 3168, +3 files / +17 tests) |
| `pnpm build` | exit 0 (and again after the breaks, so `.next` is the clean tree) |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| `pnpm exec playwright test` | 90 passed (baseline 80, +10); no flake |
| Break, tdd phase: `src/app/landing/probe.tsx` importing `@/core/portal/gate` | `landing-imports.test.ts` real-tree row red; probe deleted, 4/4 green. Meta: the real-tree row, not a fixture, so it proves the scan's wiring |
| Break, e2e phase: `newsletter.tsx` `<fieldset disabled>` → `<fieldset>` | `signal-landing: the newsletter form is disabled…` red on `toBeDisabled`; restored (`git checkout`). Meta: product code read through the built page |
| Hook bypass check | `.claude/settings.json` unchanged (10 Oct), 3 hook entries, hook scripts unchanged; no lint/test config in the diff |
| Rollback | no migration, no store/route/action change; previous image needs no data change |
| Ports 3100–3103 | free after |

## 4. Next command

visual gate (orchestrator), then /10x-archive signal-landing

## 5. Open

- [ ] 1.5 `[visual]` logged-in before/after (`screenshots/before/`), 1280 px, light + dark — expect: light accent `#6b4fd8` → `#7250ad`, lavender-tinted sidebar, darker destructive; dark near-identical.
- [ ] 1.6 `[human]` owner accepts the logged-in colour shift.
- [ ] 3.5 `[visual]` landing 1440/390; also judge O4 (smooth scroll when leaving the landing) and the footer `.mono` type size (O6).
- [ ] 3.6 `[human]` owner accepts the landing copy (`Zaloguj`, beta label, `Newsletter` „wkrótce” note — DESIGN-GAP in `src/app/landing/newsletter.tsx` `Newsletter`).
- [ ] 4.5 `[reviewer] (CI at ship)` `scripts/ci-local.sh --log <ship sha> gate` → expect `Test Files  167 passed (167)` and `├ ◐ /landing`; `… image` → `PASS: portal / renders the landing`.
- Follow-ups in `follow-ups/review-fixes.md`: F2 dark `--border-strong` (`globals.css` `.dark`) 2.87:1; F1 resolved (history scrubbed before push); O1 `ProductPreview` tablist span; O2 `unscopedSelectors` gaps; plus the Phase 4 entries.
- Sandbox notes: Playwright, Vitest, servers and `lsof` need the sandbox disabled.

## 6. Autonomous decisions

1. **Triage now, decided in place** (step prompt). Would change: nothing.
2. **F1 rated CRITICAL and fixed in the tree only.** Rejected: rewriting commit 60a33ea (contract forbids rebase/amend). Would change: the owner asking for a squash merge or a history scrub. Orchestrator then scrubbed the unpushed history (no residual).
3. **F2 a follow-up, not a fix**: `#655b77` is the owner-accepted package value; changing it is a design call. Would change: the owner at the visual gate asking for a lighter border, or a `signal-portal` contrast row.
4. **O1/O2 follow-ups, not fixed**: O1 changes the preview layout (visual gate needed); O2 guards against selectors the stylesheet does not use. Would change: a flake or a new landing rule using a sibling combinator.
5. **`MERGE: CLEAR` despite the host name in history**: the tree is clean and the residual cannot be removed under the contract; it is flagged for the owner. Would change: the owner treating the history entry as blocking. Superseded: history scrubbed before push.
6. **Review subagent**: one read-only general-purpose agent did the safety/pattern scan; plan drift checked in this context. Its F2 contrast claim re-computed here (2.87:1).

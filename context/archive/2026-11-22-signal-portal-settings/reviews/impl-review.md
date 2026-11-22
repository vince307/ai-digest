<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: signal-portal-settings

- **Plan**: context/changes/signal-portal-settings/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-23
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 6 observations

Diff base `45e7dab` (`git merge-base main HEAD`). Two review sub-agents (plan drift; safety, quality and patterns) read
the code. The local gate was run in full by this step, before and after the fixes.

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

## Hard keeps checked against the code

| Check | Result |
|---|---|
| Server Actions, route handlers, `src/proxy.ts`, `src/core/**`, `src/app/dashboard/**` | 0 diff lines (`git diff 45e7dab..HEAD`) |
| `requireSession` first | `/sources` and `/settings` pages: `connection()` then `requireSession`; every action in `settings/actions.ts` and `sources/actions.ts` unchanged |
| No `src/core` import in client leaves | none in the 9 client files touched (`source-row.tsx` imports `core/status` but is a server component) |
| ui-literals | no literal colour or bracketed value added; `scripts/ui-literals.test.ts` unchanged, `EXCEPTIONS` empty |
| E2E offline | every spec and setup file imports `test`/`expect` from `support/test.ts` (other `@playwright/test` imports are `import type`); the two `browser.newContext()` users (`usage.spec.ts` `afterAll` → `/settings`, `portal-boundary.anon.spec.ts` → the static landing) load no thumbnail (no `ItemThumb`/`ytimg` under `src/app/landing` or `src/app/settings`) |
| No host name, IP or e-mail added | only `i.ytimg.com`, in the abort route of `support/test.ts` and the blocked request of `offline-fixture.spec.ts` |
| Dashboard `SourceRow` | `layout` defaults to `"compact"`; the compact path is unchanged, `dashboard/source-list.tsx` passes no `layout` |
| Prompt editor behaviour | dirty, saving, too-long, empty, „Przywróć domyślny” question, `VersionList` (unchanged file), preview (`use-preview-stream.ts` unchanged) kept; „Cofnij zmiany” client-only |
| AGENTS.md | „Signal decision of 2026-11-22” once; `designs/signal/` twice, as before; no duplicated Signal rule |

## Findings

### F1 — Editor E2E could type before hydration

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: tests/e2e/signal-portal-settings.spec.ts (`signal-portal-settings-editor`)
- **Detail**: The comment claimed hydration was proven by „Cofnij zmiany” and „Zapisz prompt” being disabled, but both are disabled in the server HTML. A `fill` before hydration can be lost and the „niezapisane zmiany” assertion would flake.
- **Fix**: Retry `fill` + the dirty marker inside `expect(...).toPass()`.
- **Decision**: FIXED in 22e4a43

### F2 — `className` on `FormMessage` drops its reserved height

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/settings/prompt-editor.tsx (`FormMessage className="text-small"`)
- **Detail**: The spread replaces the default `min-h-5 text-small`, so the two status lines under the editor take no height until a message appears. Deliberate (P3 handoff decision 12: avoid a gap under the counter); a small layout shift on a message.
- **Fix**: none now; owner judges it at the visual gate (row 3.4).
- **Decision**: ACCEPTED (documented trade-off)

### F3 — `succeeded` never reset in ConfirmDelete

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/reading-desk/confirm-delete.tsx (`ConfirmDelete` `onOpenChange`)
- **Detail**: After a success that leaves the row mounted, a later „Anuluj” would not return focus to the trigger.
- **Fix**: reset `succeeded.current = false` when the dialog opens.
- **Decision**: FIXED in 22e4a43

### F4 — Settings index hover uses the verdict token

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/settings/page.tsx (index link classes, `bg-watch-background`)
- **Detail**: `watch-background` otherwise marks the „obejrzyj” verdict and accent content; the package draws the active row lavender, which is the same value. Allowed by the token rule.
- **Fix**: none now; a dedicated nav-hover token if the owner changes the verdict colour.
- **Decision**: ACCEPTED

### F5 — Minor plan drifts (visual/naming)

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/reading-desk/primitives.tsx (`Card` kicker), tests/e2e/signal-portal-settings.spec.ts (titles), AGENTS.md (components line), src/app/settings/preview-pane.tsx (DESIGN-GAP comment)
- **Detail**: kickers „01”–„06” render as plain accent mono text, not a bordered chip; spec titles are `signal-portal-settings-<risk>:` rather than `signal-portal-settings:`; AGENTS.md names `Card` `kicker`/`aside`/`focusableHeading` and `quiet-destructive` in the /sources and S-07 clauses instead of the components line; the preview DESIGN-GAP comment still says „stacked below 1024 px” (now `wide`, 1150 px). Extras: `SourceAvatar` `size="lg"` (default unchanged), sticky index `nav:max-h-dvh nav:overflow-y-auto` (orchestrator row 3.5).
- **Fix**: none; the chip is judged at the visual gate, the rest is cosmetic.
- **Decision**: ACCEPTED

### F6 — `<details>` and locator notes

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/settings/prompt-editor.tsx (versions and explanation `<details>`), src/components/reading-desk/primitives.tsx (`SourceAvatar`)
- **Detail**: native `<details>` without state is accessible and `settings.spec.ts` proves it stays open across a restore; the spec finds it with `card.locator("details")` (no role exists). `SourceAvatar` builds its classes with a template string where the file uses `cn`.
- **Fix**: none.
- **Decision**: ACCEPTED

### F7 — ConfirmDelete trigger variant is global

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/components/reading-desk/confirm-delete.tsx (trigger `Button variant="quiet-destructive"`)
- **Detail**: every caller gets the quiet trigger; `RemoveSource` is the only caller today.
- **Fix**: a `triggerVariant` prop when a second caller needs the full destructive look (follow-up 6).
- **Decision**: ACCEPTED (follow-up)

## Success criteria

| Command | Result (observed, 2026-11-23) |
|---|---|
| `pnpm lint`, `pnpm format:check` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | exit 0 |
| `vitest run` | 171 files / 3223 tests passed (baseline 170 / 3214, +1 / +9) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok (`portal-local: ok`) |
| `pnpm exec playwright test` | 101 passed before the fixes and again after 22e4a43 (baseline 96, +5), no flake |

Progress rows ticked here: 4.4 `[reviewer]` (AGENTS.md matches Phases 1–4; follow-ups carry Trigger lines), 5.5
`[reviewer]` (role/label locators, no `waitForTimeout`, no network beyond the app through `support/test.ts`).
Left: 4.5 `[reviewer] (CI at ship)`, 1.5/2.4/3.4 `[visual]`, 5.6 `[human]`.

MERGE: CLEAR — no critical finding, the full local gate (lint, typecheck, Vitest, build, smoke, full E2E) is green on the branch, and the hard keeps hold; only visual/human rows and CI at ship remain.

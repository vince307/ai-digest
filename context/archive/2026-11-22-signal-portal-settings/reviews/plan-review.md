<!-- PLAN-REVIEW-REPORT -->
# Plan Review: signal-portal-settings Implementation Plan

- **Plan**: context/changes/signal-portal-settings/plan.md
- **Mode**: Deep (claims checked inline against the code; no sub-agent)
- **Date**: 2026-11-22
- **Verdict**: REVISE → SOUND after fixes
- **Findings**: 3 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F4, fixed) |
| Blind Spots | FAIL → PASS after F1, F2, F5 fixes |
| Plan Completeness | WARNING (F3, F6, fixed) |

## Grounding

Paths 12/12 ✓ (`src/app/sources/{page,add-source-form,remove-source}.tsx`, `src/app/settings/{page,prompt-editor,version-list,preview-pane,filters-form,recipients-form,form-message}.tsx`, `src/components/reading-desk/{primitives,confirm-delete}.tsx`, `src/app/globals-tokens.test.ts`, `scripts/ui-literals.test.ts`); symbols ✓ (`MAX_PROMPT_CHARS = 32_000` in `src/core/settings/operations.ts`, `EXCEPTIONS` empty, `--spacing-section-index: 11rem` / `--spacing-editor: 15rem` used only by `src/app/settings/`, `Card` labels its region by `<id>-heading` so a kicker outside the `h2` keeps the region name, `SourceRow` has exactly two callers (dashboard `source-list.tsx`, `sources/page.tsx`), `ConfirmDelete` exactly one (`remove-source.tsx`), 36 `<Card` uses); brief↔plan ✓.

Checks requested by the step, all verified against code:
- E2E text/role assertions on /sources and /settings: `portal-sources.spec.ts` (region „Źródła” / „Dodaj źródło”, h1 „Źródła”, row button „Usuń”, dialog „Usunąć „…”?”, „Anuluj”, „Usuń bezpowrotnie”), `portal-sources.anon.spec.ts`, `run-and-source-status.spec.ts` (dashboard region „Źródła”), `settings.spec.ts` (8 tests; regions „Filtry”, „Pula czatu”, „Prompt streszczania filmów”, „Adresy digestu”; strict `card.getByRole("status")` in filters; `.first()` in recipients; `button „Podgląd”`, list „Zapisane wersje”), `usage.spec.ts` (strict status in „Pula czatu”), `settings.anon.spec.ts`. Substring names „Filtry materiałów” / „Model streszczeń” keep them green; no new button name contains „Przywróć”, „Anuluj” or „Podgląd”.
- Playwright 1.65.0 `kImplicitRoleByTagName` has no `SUMMARY` entry (`DETAILS` → `group`), so the summary „Jak działa podgląd?” is not a `button` and cannot collide with `card.getByRole("button", { name: "Podgląd" })`.
- `PromptEditor` is keyed by `p.kind` in `settings/page.tsx` → an uncontrolled `<details>` survives revalidation; `VersionList` renders the `ul „Zapisane wersje”` only with versions (else a paragraph), so the hidden-list count really goes to 0 with the `<details>` closed.
- Import swap: `grep -rl '@playwright/test' tests/` = 26 files (24 specs + `auth.setup.ts` + `engine.seed.ts`); the plan's risk said 27 (fixed).
- settings.anon race fix keeps the 3xx and `location /login?next=` assertions; `mailCount` is used only in that test of the file.
- Server Actions, `MAX_PROMPT_CHARS`, the editor's dirty/saving/error states, `version-list.tsx`, `preview-pane.tsx` (two `rounded-lg`, the only ones in `src/app/settings`) match the plan.
- AGENTS.md already names Signal (Hard Rules line 10, § Phase 2 web app lines 84–85, 89): F3.

## Findings

### F1 — P5's focus-after-delete test needs a source the suite cannot add

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 — Spec contract, break (c)
- **Detail**: The plan's P5 row confirms the removal „of a source the spec added first”. E2E cannot add a source: the SSRF guard refuses every loopback feed and the portal runs without `YOUTUBE_API_KEY` (`portal-sources.spec.ts` header and its `beforeAll` key guard; the successful add lives in Vitest). The test would be unwritable or would remove a seeded source other specs read.
- **Fix**: The heading-focus assertion goes into the existing confirmed-removal test of `portal-sources.spec.ts` (`getByRole("heading", { name: "Źródła", level: 2 })).toBeFocused()` after the dialog hides); break (c) points at it; the new spec writes nothing.
- **Decision**: FIXED (plan P5 contract, File line, break (c), automated row, Progress 5.1)

### F2 — The new spec lands in project `settings`, unplanned

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 5 — Spec
- **Detail**: `playwright.config.ts` uses unanchored regexes: project `settings` `testMatch: /settings\.spec\.ts/` and `chromium` `testIgnore: …|settings\.spec\.ts|…` both match `signal-portal-settings.spec.ts`. It therefore runs in `settings`, in parallel (`fullyParallel: true`) with `settings.spec.ts`, which writes `data/sources.yaml` (filters, under the sources lock) and prompt versions. Any write in the new spec would race those (a lock-busy refusal, a version count off by one).
- **Fix**: The plan names the project and makes the spec write-free (dialogs cancelled, prompt edit only undone); `playwright.config.ts` is not edited.
- **Decision**: FIXED

### F3 — P4 would duplicate the Signal rule already in AGENTS.md

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Current State Analysis (AGENTS.md bullet); Phase 4 §4
- **Detail**: The plan says AGENTS.md „still says … 2026-11-14” and P4 rewrites that line. On disk (`AGENTS.md` lines 84–85) it already reads „UI values come from the owner's Signal decision of 2026-11-22 …” with the board as history, and the tokens line already names `narrow`/`nav`/`wide`. Following P4 literally would write a second Signal sentence.
- **Fix**: Current State corrected; P4 §4 updates in place (the Signal line stays, the tokens line gains the new token names) with a `grep -c "Signal decision of 2026-11-22" AGENTS.md` = 1 check.
- **Decision**: FIXED

### F4 — Focus after delete hangs on `onCloseAutoFocus`, which may never fire

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details — Focus after delete
- **Detail**: `ConfirmDelete` lives inside the `SourceRow` it removes. The action's revalidation can unmount the row (and the dialog's portal) before `setOpen(false)`; then the close path is the FocusScope unmount, and a success flag set after `await onConfirm()` may not exist yet. Relying on `onCloseAutoFocus` alone leaves the focus on `body` depending on React's commit order.
- **Fix**: Focus from the success continuation itself (`await onConfirm()` → ref → `requestAnimationFrame(() => afterDelete?.()?.focus())`, which runs even after unmount), with `onCloseAutoFocus` only preventing Radix's default when the ref is set.
  - Strength: independent of close-vs-unmount order; P5's `toBeFocused()` in `portal-sources.spec.ts` proves it.
  - Tradeoff: one more ref in `ConfirmDelete`.
  - Confidence: HIGH — a resolved promise continuation runs regardless of mount state.
  - Blind spot: Radix's own unmount refocus runs in a `setTimeout(0)`; the rAF runs after it, so the heading wins — observed only in P5.
- **Decision**: FIXED

### F5 — F6's break would still go red only by timeout

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 §3, break (c)
- **Detail**: `expect(posts).toHaveLength(0)` is a one-shot check. Placed only „once the dialog is visible and after Anuluj”, with the existing `await expect(row).toBeVisible()` in between, a fired action can make the row vanish first and the test fail as a 5 s visibility timeout — the exact F6 symptom.
- **Fix**: Count right after the dialog hides, before `row.toBeVisible()`, and once more after `page.reload()`.
- **Decision**: FIXED

### F6 — Footer rule ambiguous for the three-form recipients card

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 2 §2
- **Detail**: „Each form ends in a footer” — `recipients-form.tsx` has three forms (save, reset, test mail) and two statuses whose DOM order `settings.spec.ts` relies on (`.first()` = save). The plan also named the field a `Textarea`; it is an `Input`.
- **Fix**: Footer only on the save form; reset/test row with `data-test-mail-status` after it; note last; `Input` named.
- **Decision**: FIXED

### F7 — `browser.newContext()` bypasses the offline fixture

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 4 §1
- **Detail**: `usage.spec.ts` `afterAll` (`/settings`) and `portal-boundary.anon.spec.ts` (`/`) build their own contexts; neither loads a thumbnail today, so „no spec can reach i.ytimg.com” holds now, not by construction.
- **Fix**: Recorded in Open Risks with the 26-file count correction.
- **Decision**: FIXED (recorded)

### F8 — Deliberate breaks checked

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: all phases
- **Detail**: Each break traced to the assertion it hits: P1 (a) bracket → ui-literals regex, (b) token row reads `@theme`, (c) „Skasuj” → `row.getByRole("button", { name: "Usuń" })` red (by timeout, but red); P2 (a) React 19 resets an uncontrolled form after an action → field back to „180” ≠ „99999”, (b) a second `role=status` → strict-mode violation; P3 (a) closed `<details>` hides the list → count 0 ≠ 1 (`VersionList` renders the `ul`), (b) no other lowercase „niezapisane zmiany” in the card (the version question is capitalised; `toContainText` is case-sensitive), (c) `String(32000)` ≠ „32 000”; P4 (a) no route → no `ERR_BLOCKED_BY_CLIENT`, (b) an unknown `Next-Action` POST to an ungated `/settings` is not 3xx, (c) see F5, (d) grep on scratch copy; P5 (a) `lg:` (1024) applies at 1100 → side by side, (b) `flex-wrap` at 400 → different `y`, (c) see F1/F4, (d), (e) direct. None stays green after the fixes; no substring trap found (no region/button name grows to contain another asserted name).
- **Fix**: none.
- **Decision**: NOTED

### F9 — Phase shape

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Lean Execution
- **Location**: Phases 1–5
- **Detail**: Every phase carries `Driver:` (impl ×4, e2e last) and `Full e2e in phase gate: yes`, right for phases that change rendered UI or specs; each phase updates the specs whose asserted structure it changes in the same phase (P2 #14, P3 `<details>`), so each is green on its own. E2E (P5) follows the seam sweep (P4). P4 is the widest (26-file mechanical swap + fixture + two spec repairs + docs) but mechanical and sweep-checked; one fresh agent can carry it.
- **Fix**: none.
- **Decision**: NOTED

VERDICT: PROCEED — three critical gaps (unaddable source in P5, unplanned `settings` project placement, duplicate AGENTS.md rule) and three warnings are fixed in plan.md; every deliberate break now goes red against code-checked assertions.

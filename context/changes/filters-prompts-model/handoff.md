# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-implement phase 4` step: Phase 4 is committed (`ba8e091`). `/settings` exists and was seen working in the standalone build (save, preview on the E2E fake, reset). The next agent must not get wrong: `src/app/settings/**` (page, client leaves, `actions.ts`) must never reach `core/settings/preview.ts`, `core/summarise/input.ts`, `core/chat/turn.ts` or `core/chat/share.ts`; `settings-imports.test.ts` is the guard (the build does not catch it).

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model` |
| Commits | `51604b8` P1, `e134355` P2, `0dd2daa` P3, `ba8e091` P4 on top of the docs commits; this handoff follows |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` Phase 4 | 4.1-4.3 ticked; 4.4 `[reviewer]` left |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/settings/page.tsx`, `settings-props.ts` (+ test) | page (index nav, four `Card`s) behind `connection()` then `requireSession()`; props: filters from the effective sources file, model and prompts from `readSettingsState` + `imagePrompt`, candidates from `listPreviewCandidates`; a faulty section is „niedostępne” with one `portal: settings_db=<too_new\|unreadable\|sources\|default_prompt>` line |
| `src/app/settings/actions.ts` (+ test) | `saveFiltersAction`, `setModelAction`, `savePromptAction`, `restorePromptAction`, `resetPromptAction`: `requireSession` first, one `portal: settings_save=<ok\|refused\|busy\|failed> kind=<filters\|model\|prompt\|restore\|default>[ reason=<word>]` line, `revalidatePath("/settings")` |
| `src/app/settings/filters-form.tsx`, `model-form.tsx`, `prompt-editor.tsx`, `version-list.tsx`, `preview-pane.tsx`, `use-preview-stream.ts`, `form-message.tsx`, `copy.ts`, `types.ts` | client leaves (no `src/core` import), copy, view types; the editor syncs to the server text by render-time state (no effect); restore/default over unsaved edits ask inline |
| `src/app/settings/settings-imports.test.ts`, `nav.test.ts` | module-graph guard (forbidden modules, walk sanity, no engine import in client files); nav and copy cases |
| `src/app/items/[id]/summary-view.tsx` (+ test) | `SummarySections`/`SummaryView`/`stampSeconds` extracted from `item-detail.tsx` `Body` (`max-w-[68ch]` stays in `item-detail.tsx`, so the ui-literals exception list is unchanged) |
| `src/core/db/item-browse.ts` (+ test) | `listPreviewCandidates(db, kind, limit)` (accepted, ok transcript or stored post text, newest first, no text column) |
| `src/components/reading-desk/nav.ts`, `app-shell.tsx`, `icons.tsx` | „Ustawienia” `/settings` after „Źródła`, `SlidersIcon` |
| `src/app/globals.css` | tokens `--spacing-section-index` (11rem), `--spacing-editor` (15rem) |
| `context/changes/filters-prompts-model/change.md` | `## DESIGN-GAP S-07` rows S1-S10 |
| `plan.md` | Progress 4.1-4.3 ticked with the sha |

## 3. Verification

| Command | Result |
|---|---|
| lint / format:check / typecheck | green |
| unit (sandbox off) | 132 files / 2697 tests; baseline 127 / 2674: delta +5 files / +23 tests |
| build / smoke 3100 | green / `portal-local: ok` |
| e2e (full) | 55 passed (baseline 55, no new spec: Phase 6); ports 3102/3103 free after |
| Standalone probe | a temporary Playwright spec (deleted, not committed) loaded `/settings`, saw the image prompt text (so `imagePrompt` works in the traced build), saved a version, ran a preview on the E2E fake (`settings_preview=done`), reset to default; found and fixed a duplicate id (editor `id` equalled the Card id) |
| Deliberate breaks | `import "../../core/settings/preview"` in `actions.ts`: `settings-imports.test.ts` red (forbidden list non-empty); `bg-#ff0000` in `prompt-editor.tsx`: `ui-literals` red (`prompt-editor.tsx:33: #ff0000`); `requireSession` removed from `savePromptAction`: `actions.test.ts` „every action checks the session” red. All restored with `git checkout --`. Meta-check: the first break is a valid import (tsc passes, the plan notes the build stays green), so the test is the only guard; the third is proven by the mocked-session unit test, the proxy gate is S07-E4 in Phase 6; the second needs the file in `src/app` (the scan covers it) |

## 4. Next command

`/10x-implement filters-prompts-model phase 5`

## 5. Open

- Rows left in Phase 4: 4.4 `[reviewer]` (DESIGN-GAP comments match `change.md` S1-S10, `requireSession` first, no `src/core` in client files, copy sourced).
- Earlier: 2.5 `[reviewer]`, 2.6 `[reviewer] (CI at ship)`, 2.7 `[human]`; 3.5 `[reviewer]`, 3.6 `[human]`; Phase 6: `[human]` 6.5, 6.6, `[visual]` 6.4.
- DESIGN-GAPs added: `change.md` `## DESIGN-GAP S-07` S1-S10 (layout, nav label/icon, filters, model, editor, versions, preview, form messages, preview-only refusals, model labels).
- Phase 5 still to do: `AGENTS.md` (project structure, journal words `settings_save=`, `settings_preview=`, `settings_db=`), runbook `deploy/README.md` §§ 13/15-17, the E2E seed, `chat/agent.ts` follow-ups in `follow-ups/review-fixes.md`.
- The preview is gated by the chat guards only on the server; the client disables „Podgląd” for an empty or over-long editor text and offers no item picker when no candidate exists.
- `/settings` has no `[visual]` pass yet (Phase 6); a stored version can be restored only from the list, there is no diff view (not in scope).

## 6. Autonomous decisions

1. Driver `impl` kept. Execution mode in this context (no subagent): the step prompt fixed it.
2. Restore/default over unsaved edits use an inline confirm (text + „Przywróć mimo to” / „Anuluj”), not a dialog: `ConfirmDelete` hard-codes „Usuń” copy; a dialog variant would be a new shared component. Would change: the owner asking for a dialog.
3. `SummaryView` lives in `src/app/items/[id]/summary-view.tsx` and the 68ch measure wrapper stays in `item-detail.tsx`, so `scripts/ui-literals.test.ts` needs no new exception.
4. Client files define their own view types (`types.ts`, `SummaryData`) instead of importing engine types, so the "no `src/core` in client files" rule is a test, not a convention.
5. Filter and model refusals show the operation's reason word through one `formText` map; an unknown word falls back to the failure sentence.
6. The settings journal kinds are `filters|model|prompt|restore|default` (`kind=prompt` for a save, as the Phase 6 `[human]` row expects).
7. Vitest, build, smoke and Playwright ran with the sandbox disabled; no lessons file exists, none applied.

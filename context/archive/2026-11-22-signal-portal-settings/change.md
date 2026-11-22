---
change_id: signal-portal-settings
title: Przestylowanie Źródeł, Ustawień i edytora promptów do pakietu Signal
status: archived
created: 2026-11-22
updated: 2026-11-22
archived_at: 2026-11-22T23:39:53Z
---

## Notes

NON-ROADMAP change `fix:signal-portal-settings` (run `2026-11-22-signal`, third change; `signal-landing` shipped as
PR #103, `signal-portal` as PR #104, `main` at `45e7dab`), branch `feat/signal-portal-settings`. No roadmap status edit.

Source (owner request 2026-11-22, `context/runs/2026-11-22-signal/agent-contract.md` line 4): apply the owner-accepted
Signal package in the local-only folder `designs/signal/` (read-only, never committed, never referenced from code;
values are copied into `src/app/globals.css`). This change takes the three views `signal-portal` left inherited
(`context/archive/2026-11-22-signal-portal/change.md` § Scope after the split) and builds on its tokens
(`--radius-sm` 6 px, `--shadow-dialog`, breakpoints `narrow` 540 / `nav` 800 / `wide` 1150, `--spacing-section-index`,
`--spacing-editor`) and restyled primitives (`Card`, `Button`, `Input`, `Textarea`, `FilterSelect`, `SourceAvatar`,
`SourceRow`, `AppShell`):

- **Źródła** (`/sources`): list left, add form right, one column below 1150 px; the source name dominant, „✓ OK”
  secondary; „Usuń” a quiet text action; red only inside the dialog, which names the source, explains that collected
  items stay in the archive, has „Anuluj” and takes the focus. The YouTube-key-missing note stays driven by
  `readSourceStates().channelsEnabled` (backend), never a fixed prototype state.
- **Ustawienia** (`/settings`): section index left, forms right; the index becomes a horizontal, scrollable row at
  ≤800 px. Recipients, filters, model and pool stay separate sections, each with its own save; units, bounds and
  semantics unchanged.
- **Prompt editor** (`#prompt-summarise`, `#prompt-summarise-post`): one section per prompt reached by anchors (no new
  route, signal-portal decision 7); mono editor under an editor bar, counter against 32 000, „Cofnij zmiany” (drop the
  unsaved draft, client only), save enabled only when changed, versions and the preview explanation collapsible
  (`<details>`), the material + model choice and the preview result directly under the editor. Versioning
  (`VersionList`, restore, „Przywróć domyślny”), preview pool accounting (the route and guards are untouched) and the
  dirty / saving / error / too-long / empty / unavailable states are kept.
- Breakpoints 1150 / 800 / 540, reduced motion, visible focus, `role=status` on every save/result line (already there).

Hard keeps: auth (`requireSession` first in every page and action), `src/proxy.ts`, Server Actions and their
signatures, every behaviour and state, no `src/core` import in client leaves (`settings-imports.test.ts`), the
ui-literals rule (values → tokens in `globals.css`), every E2E selector/role/text unless the same phase updates the
spec. Not copied: prototype data and sample prompts, the demo strip, the identity block, the „↗ Landing page” link,
the prompts page slogan „Twój sposób na konkret.” as h1 (signal-portal decision 6: h1 stays the screen name), the
prototype's „Pokaż przykładowy wynik” static preview.

### Package claims checked against the repo now (`feat/signal-portal-settings` at `45e7dab`, 2026-11-22)

| Claim (package) | Repo now | Correction |
|---|---|---|
| Źródła: „lista po lewej, formularz dodania po prawej; poniżej 1150 px jedna kolumna” | `sources/page.tsx` `Sources`: `grid lg:grid-cols-2` (1024 px, equal columns), `Card title="Źródła"` + `Card title="Dodaj źródło"` | grid `wide:grid-cols-[…]` needs a token for the 1.7fr / min 260 px split (no bracketed value in views) or a utility in `globals.css`; one column below `wide` |
| Panel header „Obserwowane źródła” + „YouTube i blogi” | region name „Źródła” (`portal-sources.spec.ts` `list()` = `getByRole("region", { name: "Źródła" })`; the dashboard also has a region „Źródła”) | keep the heading „Źródła” (spec-asserted; „Obserwowane źródła” would still substring-match, but a rename is churn for no gain); the helper „YouTube i blogi” may be added as a small line |
| Row: name dominant, „Kanał/Blog” small under it, „✓ OK” secondary, quiet „Usuń” (`text-button`, red only on hover), row ≥76 px | `SourceRow` (shared with `dashboard/source-list.tsx`): avatar, bold name, kind, state word with icon, `od <data>`, reason inline in one wrapping line; trigger = `ConfirmDelete`'s red `Button variant="destructive"` | two-line copy block (name / kind) + state on the right; the dashboard's compact look must not regress → a `layout`/`variant` prop on `SourceRow` or a sources-only wrapper (research). Trigger becomes a quiet text button (`ghost`-like, destructive colour on hover/focus only), accessible name still contains „Usuń” (spec `row.getByRole("button", { name: "Usuń" })`); package `aria-label="Usuń <nazwa>"` still matches by substring — research decides |
| Failed/empty/never states („✓ OK” only in the prototype) | `SourceRow` `WORD`: OK / Błąd / Brak wpisów / Jeszcze nie sprawdzono, `od <data>`, stored reason, and `hideState` when the engine DB is unreadable (+ the DESIGN-GAP 10 sentence) | keep every state; the package draws only OK → the others take the same secondary slot (DESIGN-GAP, ours) |
| Page head: kicker „TWÓJ WYBÓR, TWÓJ DIGEST”, description, pill „✓ N aktywnych źródeł” | h1 „Źródła” only | kicker + description optional (signal-portal used kickers on its views — research reads `src/app/page.tsx`/`items/page.tsx` for the pattern); the pill needs the count inside the Suspense boundary (the head is outside it today) → take only if the count stays inside `Sources`; plural forms ours |
| Add form: label „Adres kanału RSS / Atom”, placeholder, helper, full-width „Dodaj źródło +” gradient, warning callout for YouTube off | label „Adres kanału (@nazwa) lub kanału RSS/Atom” (spec `getByLabel`), no placeholder (DESIGN-GAP 10), inline field + „Dodaj”/„Sprawdzanie…”, `role=status` lines, `channelsUnavailableNote` above the form when `!channelsEnabled` | keep production label and „Dodaj” (spec); stack field and full-width button in the side panel; the note becomes the package callout (left warning rule on `surface-raised`) and stays conditional on the backend. The prototype's blog-only wording is wrong for production (channels may be enabled) — not copied |
| Dialog: eyebrow „USUWANIE ŹRÓDŁA”, „Usunąć to źródło?”, the source named, „Dotychczasowe materiały pozostają w archiwum.”, „Anuluj” + red „Usuń źródło”, radius 16, `--shadow`, max 440 px | `ConfirmDelete` (Radix `AlertDialog`, only user `remove-source.tsx`): title „Usunąć „{name}”?” (names the source), kit line, `note` (materials still reach the next digest), focus on „Anuluj”, „Usuń bezpowrotnie”/„Usuwanie…”, error `role=alert`, `rounded-2xl` + `shadow-dialog`, `max-w-lg` (512 px) | holds for naming, cancel and focus. Add the archive sentence to `NOTE` in `remove-source.tsx` (true: removal keeps items); keep „Usuń bezpowrotnie” (spec). Width 440 px → a token (`--container-dialog` or similar) — fires sources follow-up 5 only partly (one dialog); research picks |
| Ustawienia: index „Ogólne / Prompt filmów / Prompt wpisów”, sticky, 160 px (130 px <1150), active row lavender; horizontal at ≤800 | `nav „Sekcje ustawień”` with 6 underlined anchors (Adresy digestu, Filtry, Model, Pula czatu, Prompt filmów, Prompt wpisów), sticky at `lg`, `w-section-index` 176 px, wraps (not scrolls) below `lg` | keep the 6 anchors (production has more sections than the prototype; „Adresy digestu” is production-only, DESIGN-GAP); restyle as quiet rows with hover/active, sticky from `nav`, horizontal `overflow-x-auto` row below `nav`. Active state without scroll-spy: `:target` is not reliable after scroll → research decides (hover/focus only, or a tiny client leaf). `--spacing-section-index` 176 → package 160/130 |
| Sections: numbered kicker „01/02/03”, title, right-side helper, body, footer with a note left and the save right (full-width ≤540) | `Card title=…` with forms; buttons + `FormMessage` in one row under the fields | footer row: note/`FormMessage` left, save right; numbering only if it survives 6 sections (recipients first) — research; titles: package „Filtry materiałów”, „Model streszczeń” substring-match the spec's `region „Filtry”`; „Pula czatu”, „Adresy digestu” stay |
| Filters: labels „Minimalna długość filmu” / „Maksymalny wiek materiału”, helpers „Sekundy · od 1 do 3600…” | labels with units „(sekundy)”/„(dni)” (`settings.spec.ts` `getByLabel`), bounds from `filters.bounds` | keep labels with units (spec; the package's own rule „nie zmieniaj jednostek”); helper text may lead with the unit word; bounds stay data-driven |
| Model: one select „Model”, tag „DOMYŚLNY”, helper | `ModelForm`: `FilterSelect „Model streszczeń”`, options with „(domyślny)”, source sentence („Wybrany w portalu.” / „Wbudowany domyślny.”) | restyle; the tag may show `model.source === "default"` as „DOMYŚLNY” (data exists) |
| Pool: intro, „Pula jednej rozmowy · tokeny”, „Pula dzienna · tokeny” | labels „… (tokeny)” (spec), `POOL_INTRO`, today's use line `data-pool-today` (spec) | keep labels and the today line; restyle only |
| Prompts: editor bar „INSTRUKCJA SYSTEMOWA · PL / JSON”, mono 300 px editor, counter „449 / 32 000 znaków”, „Cofnij zmiany” + „Zapisz prompt” (disabled until changed) | `PromptEditor`: label „Treść promptu” (spec), `min-h-editor` (240 px) mono, counter `{n} / {maxChars} znaków` + „ · niezapisane zmiany” (spec asserts the phrase), save disabled when `!dirty`/too long/empty, „Przywróć domyślny” with an inline unsaved-edit question (spec focus assertions) | **new** „Cofnij zmiany” (`setText(view.text)`, disabled when `!dirty`, no server call); keep the label (the editor bar may be the visible label only if `getByLabel("Treść promptu")` still resolves); counter grouping „32 000” is cosmetic; `--spacing-editor` 240 → 300 px; keep „Przywróć domyślny” and its question |
| Versions collapsible: `<details>` „Wersje promptu <n>” | `VersionList` always open under an `h3 „Wersje”`; spec reads `list „Zapisane wersje”` and clicks „Przywróć” rows, with focus checks | `<details>` with the count; a closed `<details>` hides the list from `getByRole` → the spec opens it in the same phase (or it opens by default when versions exist) — decision below |
| Preview explanation collapsible „Jak działa podgląd?” | the explanation is a visible paragraph under `h3 „Podgląd”` | move the existing sentence (true for production: pool accounting) into `<details>`; the prototype's text is not copied |
| „Sprawdź na materiale”: material + model selects, button, result directly under | `PreviewPane`: `FilterSelect`s „Materiał do podglądu”/„Model podglądu” (spec), „Podgląd”/„Zatrzymaj” (spec), status line (spec), stored vs candidate regions (spec), two `rounded-lg` | restyle the block as `surface-raised` panel; keep labels, button names, regions; `rounded-lg` (12 px) → `rounded-md`/`sm` (signal-portal follow-up „Full radius scale”: no remap needed) |
| Separate prompts view (`#prompts`, `#prompts-blog`) | two prompt `Card`s on `/settings` | anchors only, no route (signal-portal decision 7, re-confirmed here) |

### View-by-view binding (package view → production route / components)

| Package (`dist/app/#…`, screenshot) | Production route | Components touched |
|---|---|---|
| `#sources` (`sources-dark`, before `before-sources.png`) | `/sources` → `src/app/sources/page.tsx` `Sources`/`SourcesPage` | `sources/add-source-form.tsx` `AddSourceForm`, `remove-source.tsx` `RemoveSource` (`NOTE`), `messages.ts` (callout copy unchanged), `components/reading-desk/confirm-delete.tsx` `ConfirmDelete`, `source-row.tsx` `SourceRow` (sources layout without changing the dashboard), `globals.css` (layout/dialog tokens) |
| `#settings` (`settings-dark`, `settings-mobile`, before `before-settings.png`) | `/settings` sections `recipients`, `filters`, `model`, `pool` | `settings/page.tsx` (`SECTIONS`, index nav, layout), `recipients-form.tsx`, `filters-form.tsx`, `model-form.tsx`, `pool-form.tsx`, `form-message.tsx`, possibly `primitives.tsx` `Card` (a header slot for kicker/helper — only additive) |
| `#prompts`, `#prompts-blog` (`prompts-dark`, before `before-prompts.png`) | `/settings#prompt-summarise`, `#prompt-summarise-post` | `settings/prompt-editor.tsx` `PromptEditor`, `version-list.tsx` `VersionList`, `preview-pane.tsx` `PreviewPane`; `use-preview-stream.ts` and `actions.ts` untouched |
| dialog `#delete-dialog` | `/sources` row „Usuń” | `ConfirmDelete` |
| demo strip, identity block, „↗ Landing page”, sample prompts/data | — | not ported |

### Tests that assert current text/selectors per view (update in the phase that changes them)

| View | Test | Asserts today |
|---|---|---|
| Źródła | `tests/e2e/portal-sources.spec.ts` | nav link „Źródła”, `h1 „Źródła”`, `region „Źródła”` + `listitem`s, `region „Dodaj źródło”` + `status`, label „Adres kanału (@nazwa) lub kanału RSS/Atom”, buttons „Dodaj”, row „Usuń”, `alertdialog` with „Anuluj”/„Usuń bezpowrotnie”, dashboard `region „Źródła”` after removal |
| Źródła | `tests/e2e/portal-sources.anon.spec.ts` | redirect to `/login?next=%2Fsources`, no „Usuń” |
| Źródła | `src/app/sources/actions.test.ts` | action codes/logging (unchanged; must stay green) |
| Ustawienia | `tests/e2e/settings.spec.ts` (8 tests) | `region „Filtry”`, „Pula czatu”, „Adresy digestu”, „Prompt streszczania filmów”; labels with units, „Odbiorcy”, „Treść promptu”, „Materiał do podglądu”; buttons „Zapisz filtry”/„Zapisz prompt”/„Przywróć”/„Przywróć domyślny”/„Anuluj” (+ focus), „Podgląd”, „Zapisz adresy”, „Wyślij mail testowy”, „Przywróć adres z serwera”; `list „Zapisane wersje”`; „niezapisane zmiany”; `data-pool-today`, `data-test-mail-status`; regions „Podgląd z nowym promptem”/„Obecne streszczenie”; `status` lines |
| Ustawienia | `tests/e2e/settings.anon.spec.ts` | redirect, preview 401, anonymous action sends no mail (`mailCount`, racy — follow-up below) |
| Ustawienia | `tests/e2e/usage.spec.ts` | `/settings` pool card text |
| Ustawienia | `settings-props.test.ts`, `actions.test.ts`, `settings-imports.test.ts`, `nav.test.ts` | props/actions/import boundary/nav (unchanged) |
| all | `scripts/ui-literals.test.ts` | no literal colour/bracketed value in views; `EXCEPTIONS` is empty today and must stay empty or carry reasons |
| tokens | `src/app/globals-tokens.test.ts` | token presence/values (extend for new tokens) |
| new | `tests/e2e/signal-portal-settings.spec.ts` (proposed) | one column below 1150 / two above on `/sources`; horizontal index at ≤800 without page overflow; „Cofnij zmiany” drops the draft and disables save; dialog names the source and focuses „Anuluj”; no Server Action POST before „Usuń bezpowrotnie” |

### Migration

**None expected.** No table, store, migration, route handler or Server Action is added or changed; the read models
(`readSourceStates`, `settingsProps`) are read as they are. „Cofnij zmiany” and the `<details>` state are local client
state only. Rollback to `45e7dab` is safe (styles and client markup only).

### Follow-ups whose Trigger names this change or the files it edits — take

| Source | Item | Take |
|---|---|---|
| `archive/2026-11-22-signal-portal/follow-ups/review-fixes.md` „/sources, /settings and prompt layouts” (Trigger `signal-portal-settings`) | the three layouts | **take** — it is this change |
| same, „Full radius scale” (Trigger `signal-portal-settings`) | remap `--radius-lg` to 16 px | **leave, close as not needed**: the only `rounded-lg` users are `preview-pane.tsx` ×2 (this change moves them to the package's 6/8 px → `rounded-sm`/`rounded-md`) and `BrandMark` (signal-portal, 12 px tile, accepted at its visual gate). Remapping would move the brand mark for nothing. Would change: a later view needing a 16 px class besides `rounded-2xl` |
| same, „E2E specs other than signal-portal reach i.ytimg.com” (Trigger: next change editing `tests/e2e/`) | thumbnail requests leave the test browser | **take**: one shared fixture module (e.g. `tests/e2e/support/offline.ts`) exporting `test` extended with an auto `context` route that aborts `https://i.ytimg.com/**`; every spec imports `test`/`expect` from it (mechanical import swap). Page-level routes (`items.spec.ts` thumbnail test, `signal-portal.spec.ts`) are registered later on the page and take precedence over context routes, so they still win. Not the `webServer` entry (owned by `/10x-e2e-setup`). Rejected: a `beforeEach` per spec (easy to forget in the next spec); aborting every non-base-URL host (broader, could hide a real regression in self-hosted assets — research may reconsider) |
| same, „settings-gate mail count races with parallel workers” (Trigger: next change editing `settings.anon.spec.ts`/`mailbox.ts`) | `mailCount()` before/after over a shared sink | **take**: the global count cannot be made race-free while `settings.spec.ts` sends test mail in parallel. Proposed: drop the global count; keep the proof that no action ran (3xx to `/login?next=`), and make the mail check attributable — either a sink-side filter on a marker the anonymous request cannot set, or `test.describe.configure({ mode: "serial" })` is **not** enough (other workers). Research picks between dropping the count (with the reason in the spec comment) and a per-test marker; preference: drop + rely on the proxy proof, which `portal-boundary.anon.spec.ts` already covers for Server Action POSTs (research confirms) |
| `archive/2026-11-16-portal-sources/follow-ups/review-fixes.md` #8 (F6; Trigger: next edit of `portal-sources.spec.ts` or `confirm-delete.tsx`) | „Anuluj” test goes red only as a timeout | **take**: count Server Action POSTs (`next-action` header) and assert zero before „Usuń bezpowrotnie” |
| same, #11 (F9; Trigger: next edit of `src/app/sources/` or `source-row.tsx`) | log dedup keys, `not_listed` revalidate, focus to `body` after delete, `source-row` icon import, duplicated YAML mapping | **take** the focus-after-delete part (the dialog behaviour is in scope: move focus to the list or the next row's „Usuń”); icon import **already resolved** (`source-row.tsx` imports `reading-desk/icons`); `logEvent` dedup, `not_listed` revalidate, YAML mapping **leave** (actions/core, not UI) — re-arm with Trigger: next edit of `src/app/sources/actions.ts` or `src/core/status/sources.ts` |
| same, #5 (Trigger: a second dialog) | dialog width token | does not fire (one dialog); taking the 440 px width as a token closes it anyway if research chooses so |
| `archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` #14 (Trigger: next edit of `filters-form.tsx`) | a refused filters save resets the fields to stored values | **take** (small, same form): keep the submitted values in the action state (or controlled fields) so the refused value stays with its message |
| `archive/2026-11-22-signal-portal/…` „Items page needs JavaScript”, „Thumbnails off”, „Preview tablist (O1)”, „Processing-state filters” | — | not this change (triggers name other files / owner) |
| `archive/2026-11-22-signal-landing/…` and `signal-portal` „Autonomous-run profile still names the 2026-11-14 board” `[human]` | `autonomous-run.md` § 6 | not this change (skill-owned) — still `[human]` |

### Size (≤6 coarse phases, proposal for research/plan)

P1 shared bits + Źródła (tokens: source-layout split, dialog width, editor height, index width; `SourceRow` sources
layout, quiet „Usuń” trigger, dialog copy/focus-after-delete; page layout + callout); P2 Ustawienia sections (index
nav + horizontal ≤800, section headers/footers, filters #14, model tag, pool, recipients); P3 prompt editor („Cofnij
zmiany”, editor bar, `<details>` versions + explanation, preview block, `rounded-lg` out) with `settings.spec.ts`
updates in the same phase; P4 E2E: offline fixture, mail-race fix, F6 POST count, new `signal-portal-settings.spec.ts`;
P5 docs (`AGENTS.md` § Project Structure / Phase 2 web app lines for `/sources` and `/settings`) + seam sweep. Five
phases; drivers: impl for P1–P3/P5, e2e for P4 (P3's spec edits ride with P3).

### DESIGN-GAPs known now (research may add)

- „Adresy digestu” (recipients + test mail): production-only section, no Signal layout — drawn with the package's
  section pattern.
- Source states other than OK (Błąd, Brak wpisów, Jeszcze nie sprawdzono, `od <data>`, reason, state unknown) — the
  package draws only „✓ OK”.
- Settings index with 6 entries vs the package's 3 („Ogólne / Prompt filmów / Prompt wpisów”).
- Plural forms for a „N źródeł” pill, if taken.
- Preview result: the package shows a static sample; production shows stored vs candidate summaries — layout ours.

## Autonomous decisions

1. **Next step `/10x-research signal-portal-settings`** (fixed by the step prompt), not the skill default
   `/10x-plan`. Why: the dashboard/`SourceRow` sharing, the `<details>` vs spec interaction, the active-index
   question and two E2E infrastructure follow-ups need grounding. Would change: nothing — fixed by the prompt.
2. **Anchors, no new route for prompts** (signal-portal decision 7 re-confirmed). Rejected: `/settings/prompts` or a
   client tab switch hiding the other prompt. Why: hard keep of behaviour and the spec's `region „Prompt streszczania
   filmów”` on `/settings`; the index already deep-links. Would change: the owner asking for a separate page.
3. **Spec-asserted production copy wins** („Źródła” region, „Dodaj”, „Usuń bezpowrotnie”, labels with units, „Treść
   promptu”, „Podgląd”, „Prompt streszczania filmów”); package copy is taken where nothing asserts it and it is true
   for production (archive sentence, „Cofnij zmiany”, „Jak działa podgląd?”, „Wersje promptu”, section helpers).
   Rejected: the prototype's blog-only add-form wording and its static-preview copy (false for production). Would
   change: the owner asking for the package wording.
4. **Versions `<details>` closed by default, `settings.spec.ts` opens it in the same phase** (package behaviour).
   Rejected: open-by-default when versions exist (keeps the spec but defeats „zwijane” once a prompt is edited).
   Would change: research finding that the restore/re-render resets the `<details>` state (then open while a restore
   question or message is shown, or open by default).
5. **`SourceRow` keeps the dashboard's look**; the sources layout is a variant/wrapper. Why: the dashboard was
   accepted at signal-portal's visual gate; this change does not redesign neighbouring views. Would change: research
   showing the package row also fits the dashboard's compact list without regressing `run-and-source-status.spec.ts`.
6. **Offline E2E via a shared fixture module with a context-level abort of `i.ytimg.com`**, not a `webServer`
   change and not a per-spec `beforeEach`. Would change: Playwright giving context routes precedence over page routes
   in the pinned version (research checks) — then the fixture routes on `page` and the thumbnail tests unroute first.
7. **Mail-race: prefer dropping the global `mailCount` comparison** in `settings.anon.spec.ts` over a serial mode
   that cannot isolate other workers; research confirms the anonymous Server Action POST is already proven gated
   elsewhere. Would change: a cheap attributable marker on the sink (then keep a scoped count).
8. **Full radius remap not taken** (follow-up closed as not needed); `preview-pane.tsx` leaves `rounded-lg`. Would
   change: a future 16 px need outside `rounded-2xl`.
9. **Filters follow-up #14 and portal-sources F6/F9-focus taken** because their triggers fire on files this change
   edits and each is small; the F9 actions/core parts are re-armed, not silently dropped.

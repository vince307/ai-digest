---
date: 2026-11-22T22:27:37+01:00
researcher: Claude (autonomous run 2026-11-22-signal, research step)
git_commit: f05e65871b04a582399084b932f9857172d6c576
branch: feat/signal-portal-settings
repository: ai-digest
topic: "Signal restyle of Źródła, Ustawienia and the prompt editor (signal-portal-settings)"
tags: [research, signal, sources, settings, prompt-editor, confirm-delete, source-row, e2e, playwright, ui-literals]
status: complete
last_updated: 2026-11-22
last_updated_by: Claude (autonomous run 2026-11-22-signal)
---

# Research: Signal restyle of Źródła, Ustawienia and the prompt editor

**Date**: 2026-11-22T22:27:37+01:00
**Researcher**: Claude (autonomous run 2026-11-22-signal)
**Git Commit**: `f05e658` (branch cut from `main` `45e7dab` + the change-identity commit)
**Branch**: `feat/signal-portal-settings`
**Repository**: ai-digest

## Research Question

How to apply the owner-accepted Signal package (`designs/signal/`, local-only, read-only) to `/sources`, `/settings`
and the prompt editor, given `change.md` (claims table, follow-ups, decisions 1–9). Questions from the step prompt:
(1) sources layout, the `SourceRow` variant, the dialog copy/focus, F6/F9; (2) settings index, sections, recipients,
pool, filters incl. follow-up #14; (3) prompt editor (mono editor, 32 000 counter, „Cofnij zmiany”, dirty-only save,
collapsible versions and preview explanation, preview block under the editor, anchors); (4) the offline E2E fixture
and Playwright route precedence; (5) the settings.anon mail-count race; (6) ≤3 new UI components per phase and
ui-literals. Plus a coarse phase shape.

Method: three parallel read-only workers (sources, settings/prompt editor, E2E infrastructure) plus local
spot-checks of the decisive facts (`MAX_PROMPT_CHARS`, tokens in `globals.css`, Tailwind's `--grid-template-columns`
namespace, `SourceRow` callers, `ConfirmDelete` focus). `context/foundation/lessons.md` does not exist (checked).
No test, build or E2E was run.

## Summary

1. **Źródła.** `SourcesPage` renders an inline h1 and a Suspense-wrapped `Sources` with `grid lg:grid-cols-2`. The
   package split `minmax(0,1.7fr) minmax(260px,1fr)` is expressible bracket-free as a theme token
   `--grid-template-columns-sources` (Tailwind 4.3.5 reads the `--grid-template-columns-*` namespace for
   `grid-cols-*`) → `wide:grid-cols-sources`. `SourceRow` has exactly two callers (`dashboard/source-list.tsx`
   `SourceList`, `sources/page.tsx` `Sources`); an additive `layout?: "compact" | "list"` prop (default `compact`
   = today's markup) gives the package row on `/sources` and leaves the dashboard byte-identical. The quiet „Usuń”
   needs a new `Button` variant (no existing variant is muted-with-destructive-hover). Dialog: width 440 px → token
   `--container-dialog: 27.5rem`; archive sentence added to `RemoveSource` `NOTE`; focus after a successful delete
   is lost to `body` today (F9) and can be steered with Radix `onCloseAutoFocus` (available in
   `@radix-ui/react-alert-dialog` 1.1.15) to the list heading.
2. **Ustawienia.** `Settings` uses `lg:` for the index; switch to the `nav` (800 px) breakpoint: horizontal
   `overflow-x-auto` row below, sticky grid at and above. Active state: hover/focus only (no scroll-spy, no client
   leaf). `Card` can take optional `kicker`/`aside` props additively (≈37 callers untouched). The footer belongs inside
   each `<form>` (the submit button is a form child), not a `Card` slot. Follow-up #14: make the two filters fields
   controlled (the `RecipientsForm` / `PromptEditor` `seen` pattern) — no action change.
3. **Prompt editor.** The 32 000 limit is `MAX_PROMPT_CHARS` in `src/core/settings/operations.ts`, passed as
   `maxChars` by `settings-props.ts`. „Cofnij zmiany” = `setText(view.text)` is correct because every successful
   action revalidates `/settings` and `PromptEditor` re-syncs `text` from the new `view.text` (`seen` pattern) with a
   stable key. A closed `<details>` hides `list „Zapisane wersje”` from role queries, so `settings.spec.ts`
   `settings-prompt-versions` must open it (one `summary` click, again after `page.reload()`) in the same phase; an
   uncontrolled `<details>` (no `open` prop in JSX) keeps its user-opened state across revalidation.
4. **E2E offline.** Pinned-installed `@playwright/test` 1.65.0 documents: „Page routes take precedence over browser
   context routes … when request matches both handlers.” A shared fixture with an auto context abort of
   `https://i.ytimg.com/**` therefore never overrides the page-level routes in `items.spec.ts` „items-thumbnail…” or
   `signal-portal.spec.ts` „signal-portal-thumbnail…”. Swap the import in all 24 specs + `auth.setup.ts` +
   `engine.seed.ts` (one line each). Two `browser.newContext()` uses bypass a context fixture and reach no thumbnails.
5. **Mail race.** The anonymous POST uses a made-up action id (`"0".repeat(40)`) and cannot choose a recipient, so a
   marker filter is impossible and serial mode cannot isolate other projects. Least churn: drop the `mailCount`
   comparison and keep the 3xx → `/login?next=` assertion (it is the actual proof). No other spec covers an anonymous
   Server Action POST, so the test stays — only its racy half goes.
6. **Phases.** 5 coarse phases: P1 tokens + Źródła (impl), P2 Ustawienia sections (impl), P3 prompt editor (impl, with
   its `settings.spec.ts` edits), P4 test infrastructure + docs + seam sweep (impl), P5 E2E (e2e, last). New UI
   components: 0–1 per phase.

## Detailed Findings

### 1. Źródła (`/sources`)

**Page today.** `src/app/sources/page.tsx` `SourcesPage`: `AppShell active="/sources"`, `<div className="mb-6">` with
`h1 „Źródła”`, then `Suspense` (fallback `Card` + `LoadingState`) around async `Sources`. `Sources`: `connection()` →
`requireSession()` → `readSourceStates(process.env)`; unavailable → `Card` + `EngineState kind="unavailable"`; else
`div.grid items-start gap-4 lg:grid-cols-2` with `Card title="Źródła" id="sources"` (`EmptyState` or `ul.divide-y`
of `SourceRow hideState={!list.statesKnown} action={<RemoveSource/>}` + the „Stan źródeł jest niedostępny…” line) and
`Card title="Dodaj źródło" id="add-source"` (`channelsUnavailableNote` as a muted `<p>` when `!list.channelsEnabled`,
then `AddSourceForm`).

**Page head.** No shared `PageHead` exists (searched `src/components/reading-desk/`). `src/app/page.tsx` `Home` writes
its head inline (mono uppercase accent eyebrow + h1 + right-hand link); `src/app/items/page.tsx` has only the h1.
Recommendation: copy `Home`'s inline eyebrow pattern for the kicker „TWÓJ WYBÓR, TWÓJ DIGEST” + a muted description;
h1 stays „Źródła” (spec). The „✓ N aktywnych źródeł” pill needs the list, which only `Sources` (inside Suspense) has:
take it only inside `Sources` (e.g. as the list card's `aside`) or leave it (plural copy is ours, DESIGN-GAP).
Package values (`designs/signal/dist/app/app.css`): page head padding 37/29 px, eyebrow mono 0.75rem
`letter-spacing .12em` (≈ `tracking-widest`), description 13 px muted, `margin-top 11px`.

**Grid.** Package `.source-layout { grid-template-columns: minmax(0,1.7fr) minmax(260px,1fr); gap: 24px }`, one column
≤1150. `scripts/ui-literals.test.ts` bans bracketed values (`grid-cols-[…]`). Tailwind 4.3.5
(`node_modules/tailwindcss/package.json`) resolves `grid-cols-<name>` from `--grid-template-columns-<name>` (string
present in `node_modules/tailwindcss/dist/lib.js`). Recommendation: `@theme` token
`--grid-template-columns-sources: minmax(0, 1.7fr) minmax(16.25rem, 1fr)` and `grid gap-6 wide:grid-cols-sources`.
`globals.css` has no `@utility` today; a theme token is the lighter path.

**Row.** `src/components/reading-desk/source-row.tsx` `SourceRow({ source, hideState = false, action })`: one wrapping
line (avatar, name, kind, state word from `WORD` — „OK”/„Błąd”/„Brak wpisów”/„Jeszcze nie sprawdzono” — „od <data>”,
reason), `action` in a trailing `span.shrink-0`. Callers (grep of `src/`): `dashboard/source-list.tsx` `SourceList`
(no action, no `hideState`) and `sources/page.tsx` `Sources`. Specs: `run-and-source-status.spec.ts` asserts dashboard
list items contain „OK”, „Błąd” + `SEED_FAILURE_REASON`, „Brak wpisów”, „Jeszcze nie sprawdzono”;
`portal-sources.spec.ts` asserts „Kanał”/„Blog” in rows, `row.getByRole("button", { name: "Usuń" })` (substring, so
an `aria-label` „Usuń <nazwa>” still matches) and the dashboard row gone after removal. Package `.source-row`:
flex, gap 12, padding 15/20, `min-height: 76px` (`min-h-19`), name 0.875rem/500 `overflow-wrap:anywhere`, kind +
state 0.75rem, avatar 32 px (`size-8`; ours `size-6`); ≤1150 padding 14 gap 9; ≤540 wraps with the state under the
name. Recommendation: additive `layout?: "compact" | "list"` (default `compact`): `list` = name over kind in a
`min-w-0 flex-1` block, state + „od” + reason small and muted on the right, then the action; wraps below `narrow`.
Keeps `WORD` and the state logic in one place (a wrapper would duplicate them). Every non-OK state takes the same
secondary slot (DESIGN-GAP, the package draws only „✓ OK”).

**Quiet „Usuń”.** `src/components/ui/button.tsx` variants: `ghost` (`text-text-muted hover:bg-surface-raised
hover:text-accent`) and `link` (accent, underlined) — neither is destructive-on-hover. Package `.text-button`: no
background, muted, padding 8, min-height 36, `:hover` destructive. Recommendation: one new `Button` variant (e.g.
`quiet-destructive`: muted, `hover:`/`focus-visible:` destructive, no fill), keep `min-h-11` (touch target; package
36 px). `src/components/ui/` is outside the ui-literals scan, but the token rule applies.

**Add form.** `src/app/sources/add-source-form.tsx` `AddSourceForm`: label „Adres kanału (@nazwa) lub kanału
RSS/Atom” (spec `getByLabel`), `Input min-h-11 flex-1`, „Dodaj”/„Sprawdzanie…” (spec `name: "Dodaj"`), a
`role="status"` region. `messages.ts` `channelsUnavailableNote` „Kanały YouTube są niedostępne: portal nie ma klucza
YouTube. Blogi można dodawać bez zmian.” → package `.callout` (`border-left 2px warning`, `surface-raised`, muted,
0.75rem, line-height 1.7 ≈ `border-l-2 border-warning bg-surface-raised px-4 py-3 text-small`), still conditional on
`channelsEnabled`. Side panel: field and full-width button stacked (`.source-add form { display:grid; gap:12px;
padding:24px }`). Production label and „Dodaj” kept (spec, decision 3).

**Dialog.** `src/components/reading-desk/confirm-delete.tsx` `ConfirmDelete` (only user `sources/remove-source.tsx`
`RemoveSource`): trigger `Button variant="destructive" size="sm"` „Usuń”; content `fixed top-1/2 left-1/2 w-11/12
max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-2xl border-border-strong bg-popover p-6 shadow-dialog`;
`onOpenAutoFocus` → `preventDefault()` + focus on the `cancel` ref („Anuluj”); title „Usunąć „{name}”?”, kit line,
`note`; error `<p role="alert">`; confirm „Usuń bezpowrotnie”/„Usuwanie…”; `onOpenChange` blocked while busy.
`RemoveSource` `NOTE` = „Materiały z tego źródła, które już zebrano, nadal trafią do najbliższego digestu.”. Package
`dialog`: max 440 px, `width: calc(100% - 32px)`, radius 16, padding 28 (`p-7`), `--shadow` (= our `--shadow-dialog`),
eyebrow „USUWANIE ŹRÓDŁA”, „Dotychczasowe materiały pozostają w archiwum.”, „Anuluj” + danger. Recommendation:
token `--container-dialog: 27.5rem` → `max-w-dialog`; bracket-free `calc(100%-32px)` via `inset-x-4 mx-auto
max-w-dialog top-1/2 -translate-y-1/2` (closes portal-sources follow-up #5's reason for `w-11/12`); optional eyebrow
„Usuwanie źródła”; append the archive sentence to `NOTE` (true: removal keeps items); keep „Usuń bezpowrotnie”
(spec).

**Focus after delete (F9).** `removeSourceAction` calls `revalidateSources()` (`revalidatePath("/sources")` and `"/"`),
the keyed `<li>` unmounts with its `ConfirmDelete`, Radix returns focus to a trigger that no longer exists → `body`.
`radix-ui` 1.4.3 → `@radix-ui/react-alert-dialog` 1.1.15; `AlertDialogContentProps` keeps `onCloseAutoFocus`
(FocusScope `onUnmountAutoFocus`, dispatched on unmount too). Recommendation: a `ConfirmDelete` prop (e.g.
`afterDelete?: () => HTMLElement | null`) used only on success: `onCloseAutoFocus` → `preventDefault()` → focus the
target, with a `requestAnimationFrame` retry in case the event fires before the new tree commits. Target: the list
heading „Źródła” (stable, also for the last row) — needs `tabIndex={-1}` on the `h2`, which `Card` does not expose
today (additive prop, or a heading id lookup). **Unverified:** the order of `setOpen(false)` vs the row unmount;
confirm in the browser (P1 gate / P5 spec).

### 2. Ustawienia (`/settings`)

**Index.** `src/app/settings/page.tsx` `SECTIONS` (6: recipients, filters, model, pool, prompt-summarise,
prompt-summarise-post; labels partly from `copy.ts` `RECIPIENTS_TITLE`, `POOL_TITLE`); layout `flex flex-col gap-6
lg:flex-row lg:items-start`; `<nav aria-label="Sekcje ustawień">` with `lg:sticky lg:top-6 lg:w-section-index`, `ul
flex flex-wrap gap-x-4 lg:flex-col`, underlined links `min-h-11`. No `scroll-mt`/`scroll-margin` anywhere in `src`;
`globals.css` sets `scroll-behavior: smooth` (off under reduced motion). `AppShell` is sticky only at `nav` and up, so
anchors need no offset below 800 px. Package (`app.css` `.settings-layout`, `.settings-nav`): grid `160px 1fr` gap 32,
`130px 1fr` gap 20 below 1150, block below 800; nav sticky `top: 24px`, grid gap 6, links padding 10/13, radius 6,
muted 0.875rem, `.active` = primary text on `--watch-bg`; ≤800 static flex, `overflow:auto`, gap 5, nowrap.
Recommendation: `nav:` instead of `lg:`; `--spacing-section-index` 176 → `10rem` plus a new
`--spacing-section-index-narrow: 8.125rem` (`nav:w-section-index-narrow wide:w-section-index`); rows `rounded-sm
px-3 py-2.5 text-muted` with hover/focus-visible `bg-watch-background`. **Active state: hover/focus only** — `:target`
goes stale after manual scroll, an IntersectionObserver leaf adds a client file plus `aria-current` semantics; no test
touches it. The 6-entry index vs the package's 3 is a DESIGN-GAP (production has more sections).

**Sections and `Card`.** `src/components/reading-desk/primitives.tsx` `Card({ title, id, … })`: `h2` with negative
margins as a header bar, the section `aria-labelledby` `${id}-heading`; ≈37 uses in 17 files (6 in settings).
Package `.panel-head` (padding 20/24, space-between, border-bottom, h2 18 px, `small` 11 px right), `.panel-kicker
span` (10 px mono, 1 px border, radius 5, „01”–„03”). Recommendation: optional `kicker?` and `aside?` props on `Card`
(render nothing when absent → other callers unchanged). The kicker number must sit outside the `h2` or be
`aria-hidden` (else the region name becomes „01 Filtry”; Playwright substring match would pass, the accessible name
would degrade). Numbering 01–06 works for 6 sections (recipients first) — plan decides; titles: „Filtry materiałów”
and „Model streszczeń” still contain the spec's „Filtry”; „Pula czatu”, „Adresy digestu” unchanged. Footer: package
`.form-footer` (border-top, padding-top 20, margin-top 23, helper `small` left, button right; ≤540 column + full-width
button) → a footer `div` **inside each `<form>`** (the submit button is a form child), not a `Card` slot. The helper
must not carry `role=status`.

**Forms.** All use `useActionState`, submit `Button min-h-11` with „Zapisywanie…”, a `FormMessage`
(`form-message.tsx`: `<div role="status" aria-live="polite" class="min-h-5 text-small">`) beside it.
`FiltersForm` → `saveFiltersAction` (two uncontrolled `Input defaultValue`, hints from `filters.bounds`);
`ModelForm` → `setModelAction` (`FilterSelect „Model streszczeń”`, „(domyślny)” option, source sentence);
`PoolForm` → `savePoolAction` (intro, two fields, `data-pool-today`); `RecipientsForm` → `saveRecipientsAction`,
`resetRecipientsAction`, `sendTestMailAction` (controlled `useState(view.text)`, two `FormMessage`s, the second with
`data-test-mail-status`). Model tag „DOMYŚLNY”: data exists (`model.source === "default"`); package `.tag` 10 px
radius 4. „Adresy digestu” has no package layout (DESIGN-GAP) → same section pattern. Labels with units are kept
(spec, decision 3).

**Follow-up #14** (`context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` item 14): after a
refused filters save (`out_of_range`, `invalid_input`) the fields reset to stored values because they are uncontrolled
`defaultValue`s and React 19 resets a `<form action={fn}>` after the action; `saveFiltersAction` returns
`SettingsFormState = {tone, code} | null` (no echo). Least churn: controlled fields (`useState(String(filters.x))` +
`onChange`), re-synced from props after a successful save with `PromptEditor`'s `seen` pattern. No action/type change;
`actions.test.ts` untouched; the filters card must keep a single `<form>` (spec `card.locator("form")` sets
`noValidate`).

### 3. Prompt editor (`#prompt-summarise`, `#prompt-summarise-post`)

**State.** `src/app/settings/prompt-editor.tsx` `PromptEditor`: `text` + `seen` (re-sync when `view.text` changes),
`dirty = text !== view.text`, `tooLong`, `empty`, `askReset`/`refocusReset`; counter `${n} / ${maxChars} znaków` +
„ · niezapisane zmiany” when dirty (spec asserts the phrase); save disabled when `saving || tooLong || empty ||
!dirty` (already dirty-only); „Przywróć domyślny” only when `activeId !== "default"`, with an inline question
(„Przywróć domyślny mimo to”/„Anuluj”, autoFocus) when dirty, else submits the hidden `${fieldId}-reset` form.
**Limit:** `MAX_PROMPT_CHARS = 32_000` in `src/core/settings/operations.ts` (also enforced there: `too_long`), passed as
`maxChars` by `settings-props.ts`; `src/core/share/rules.ts` caps are unrelated. Package counter „32 000” →
`toLocaleString("pl-PL")` (cosmetic, NBSP grouping); keep „znaków” and „niezapisane zmiany”.

**„Cofnij zmiany”.** Every successful settings action calls `revalidatePath("/settings")`; the prompt `Card` key
(`p.kind`) is stable, so `PromptEditor` keeps its state and the `seen` check adopts the new `view.text` → `view.text`
is the last saved text. Button: `setText(view.text)`, disabled when `!dirty`, no server call, name „Cofnij zmiany”
(collides with no spec name: specs use „Przywróć…” and „Anuluj”). Matches `designs/signal/dist/app/app.js`.

**Editor.** Package `.editor-bar` (a `<label for>` with „INSTRUKCJA SYSTEMOWA” / „PL / JSON”, padding 11/16,
`surface-raised`, mono, radius 6 6 0 0) + `.editor` (`min-height: 300px`, mono 0.875rem, line-height 1.9, padding
19, radius 0 0 6 6). `--spacing-editor` 15rem → `18.75rem`. Keep the accessible name „Treść promptu” (spec
`getByLabel`): make the bar decorative (`aria-hidden`) or keep the `label` text „Treść promptu” in it; a second
`<label for>` would concatenate names (still a substring match, but noisier).

**Versions.** `PromptEditor` renders `h3 „Wersje”`; `src/app/settings/version-list.tsx` `VersionList` renders `ul
aria-label="Zapisane wersje"` (rows „Wersja N · date · origin” + „aktywna”, „Przywróć” with an inline question when
dirty, `refocus` back to the row button) or a `<p>` when empty. Package: two `<details>` side by side (`.prompt-options`
`1fr 1fr` gap 20, one column ≤800, border, radius 6, padding 15), closed by default; DESIGN.md § Prompty
„Wersje i wyjaśnienie podglądu są zwijane”. A closed `<details>` hides its content from role queries, so in
`tests/e2e/settings.spec.ts` `settings-prompt-versions` every step on `versions` (list-item counts after `save()`,
„Wersja 2 … aktywna”, the first row's „Przywróć” + question + both focus checks, the restore and „Wersja 3”) needs the
`summary` opened once and again after `page.reload()`; the final `not.toContainText("aktywna")` would pass vacuously on
a closed list, so it must run on the opened list. React: leave `open` out of the JSX (or controlled `open` +
`onToggle`); a literal `open={false}` would re-close it on every render. Revalidation re-renders without a remount
(stable key) → a user-opened `<details>` stays open (inferred from tree/key stability, not observed — verify in P3).
Change.md decision 4 stands (closed by default + spec opens it).

**Preview.** `src/app/settings/preview-pane.tsx` `PreviewPane`: `FilterSelect`s „Materiał do podglądu” (`max-w-xs`)
and „Model podglądu”, „Podgląd”/„Zatrzymaj”, a `role=status` line (spec filters it by text), result `lg:grid-cols-2`
with `section`s „Obecne streszczenie” / „Podgląd z nowym promptem”, both `rounded-lg border p-4`. The explanation
(„Uruchamia model…”) sits in `PromptEditor` under `h3 „Podgląd”`; no test asserts it → moves into a „Jak działa
podgląd?” `<details>` beside the versions one. Package `.preview-config` (padding 20, `surface-raised`, radius 8,
heading „Sprawdź na materiale”), `.preview-result` (`border-strong`, radius 8). `rounded-lg` → `rounded-md`
(change.md decision 8: no radius remap). Result layout is ours (DESIGN-GAP: the package shows a static sample).

**Anchors.** Prompts stay sections on `/settings` reached by `#prompt-summarise` / `#prompt-summarise-post` (change.md
decision 2); the spec's region „Prompt streszczania filmów” must keep „streszczania” in the title.

**Spec hazards** (`settings.spec.ts`, `usage.spec.ts`): `filtersCard.getByRole("status")` and
`poolCard.getByRole("status")` are strict — no second status in those cards; `recipientsCard.getByRole("status")
.first()` relies on DOM order (save status first); `[data-test-mail-status]`, `[data-pool-today]` attributes kept;
„Przywróć domyślny” count 0 when the default is active; at most one „Anuluj” per card at a time; a new button whose
name contains „Przywróć” or „Anuluj” would collide.

### 4. E2E offline fixture

- `package.json` `"@playwright/test": "^1.65.0"` (caret, not exact); installed `@playwright/test` and `playwright-core`
  1.65.0.
- `playwright-core/types/types.d.ts` `Page.route`: „If a request matches multiple registered routes, the most recently
  registered route takes precedence.” and „Page routes take precedence over browser context routes (set up with
  browserContext.route(...)) when request matches both handlers.” `BrowserContext.route` says the same.
  `Route.continue`: „other matching handlers won't be invoked. Use route.fallback([options]) If you want next matching
  handler in the chain to be invoked.” → a page route wins regardless of registration order; `items.spec.ts`
  „items-thumbnail…” (`route.fulfill` with SVGs) and `signal-portal.spec.ts` „signal-portal-thumbnail…” (held open)
  call no `fallback`, so the context abort never runs for them. Change.md decision 6 holds.
- All 24 specs + `engine.seed.ts` import `test`/`expect` from `"@playwright/test"`; `auth.setup.ts` uses `test as setup`.
  No fixture module exists in `tests/e2e/support/`. Config-level `use` has no route option.
- `browser.newContext()` appears twice (`usage.spec.ts` `test.afterAll` → `/settings` only;
  `portal-boundary.anon.spec.ts` „portal-boundary: a link logs in once…” → logged-out `/`): both bypass a context
  fixture and neither reaches thumbnails (only `ItemRow` on `/items` renders them).
- Recommendation: `tests/e2e/support/test.ts` exporting `test = base.extend({ context: async ({ context }, use) => {
  await context.route("https://i.ytimg.com/**", (r) => r.abort()); await use(context); } })` and `expect`; swap the
  import in all 26 files (one line each; type-only imports such as `type Page`/`type Route` stay on
  `@playwright/test`); drop the now-redundant `beforeEach` abort in `signal-portal.spec.ts`. The narrower 8-file swap
  (specs reaching `/items`) leaves the next spec to forget it. `context/foundation/test-stack.md` is owned by
  `/10x-e2e-setup` (stale since 2026-11-13; not edited here); record the module in `AGENTS.md` `tests/e2e/` bullet.

### 5. settings.anon mail race

`tests/e2e/settings.anon.spec.ts` „settings-gate: an anonymous Server Action POST to /settings sends no test mail”:
`request.post("/settings")` with `"Next-Action": "0".repeat(40)`, `text/plain` body `"[]"`, `maxRedirects: 0`;
asserts status 3xx, `location` matching `/\/login\?next=/`, and `mailCount()` unchanged. `tests/e2e/support/mailbox.ts`
`mailCount()` counts every `^\d+\.eml$` in `$AI_DIGEST_E2E_DIR/mail`; `support/smtp-sink.ts` writes every message
unfiltered, so login mails and test mails from parallel projects race it. The anonymous caller controls no recipient
or subject (test mail goes to the stored list; the action id is fake), so a marker filter (option b) is impossible;
serial mode (option c) cannot stop other projects. No other spec sends an anonymous Server Action POST (`next-action`
has no other hit in `tests/e2e/`); `portal-boundary.anon.spec.ts` covers deep-path redirect and API 401, not Server
Actions. Recommendation: keep the test, drop the `mailCount` lines and the `mailbox` import, retitle to „…is redirected
to login before any action runs”, and say in a comment why the count went (change.md decision 7, adjusted: the 3xx
proof lives in this same test, not in `portal-boundary`).

### 6. F6 (portal-sources „Anuluj” test)

`portal-sources.spec.ts` „portal-sources: Anuluj keeps the row and the store untouched” asserts the dialog text, the
dialog hidden after „Anuluj”, the row present before and after reload, `existsSync(<root>/data/sources.yaml)` false.
F6 fix: after `open(page)`, `page.on("request", r => { if (r.method() === "POST" && r.headers()["next-action"])
posts.push(r.url()) })` (header keys are lower-case), then `expect(posts).toHaveLength(0)` once the dialog is visible
and again after „Anuluj”. No spec counts Server Action POSTs today.

### 7. ui-literals, tokens and the component budget

`scripts/ui-literals.test.ts` scans `src/app/**/*.tsx`, `src/components/reading-desk/*.tsx` and `src/app/**/*.css`
(colours); forbids hex, colour functions, palette classes, bracketed values `[\w-]+-\[[^\]\s]+\](?!:)` and bare
arbitrary properties; `EXCEPTIONS` is empty and a stale entry fails. Existing tokens (`src/app/globals.css`):
`--breakpoint-narrow/nav/wide`, `--shadow-dialog` (both themes), `--spacing-section-index: 11rem`, `--spacing-editor:
15rem`, `--container-page/chat/reading`. New/changed tokens this change needs:

| Token | Value | Use |
|---|---|---|
| `--grid-template-columns-sources` | `minmax(0, 1.7fr) minmax(16.25rem, 1fr)` | `wide:grid-cols-sources` |
| `--container-dialog` | `27.5rem` | `max-w-dialog` |
| `--spacing-section-index` | `11rem` → `10rem` | index ≥1150 |
| `--spacing-section-index-narrow` | `8.125rem` | index 800–1150 |
| `--spacing-editor` | `15rem` → `18.75rem` | editor min height |

Non-token values ride on the 4 px scale or close utilities: 76 px `min-h-19`, 28 px `p-7`, 32 px avatar `size-8`,
`.12em` ≈ `tracking-widest`, kicker radius 5 / tag radius 4 → `rounded-sm` (6 px), editor line-height 1.9 →
`leading-loose` (2) or a `--leading-*` token (plan decides). `globals-tokens.test.ts` checks theme-block name parity;
the new tokens are theme-independent (`@theme`), so parity is unaffected; extend it if the plan wants value guards.

Component budget (≤3 new UI components per phase, process note ≤~2): P1 0 new (prop on `SourceRow`, variant on
`Button`, prop on `ConfirmDelete`; optional `PageHead` = 1), P2 0–1 (index can stay inline in `page.tsx`), P3 0
(`<details>` inline in `PromptEditor`), P4/P5 0 UI.

## Phase shape (coarse, for `/10x-plan`)

| # | Phase | Driver | UI / routes | New components | Full e2e in gate |
|---|---|---|---|---|---|
| 1 | Tokens + Źródła: the five tokens above; `Button` quiet-destructive variant; `SourceRow` `layout="list"` (dashboard default unchanged); `ConfirmDelete` width token, bracket-free inset, eyebrow, focus-after-delete (F9 focus); `RemoveSource` `NOTE` archive sentence; page head kicker/description; grid `wide:grid-cols-sources`; callout; add form stacked | impl | yes — `/sources` (dashboard must stay unchanged) | 0–1 | yes |
| 2 | Ustawienia sections: index `nav:` breakpoint, horizontal ≤800, widths 160/130, hover/focus rows; `Card` `kicker`/`aside`; per-form footer; model „DOMYŚLNY” tag; pool, recipients restyle; filters #14 (controlled fields) | impl | yes — `/settings` | 0–1 | yes |
| 3 | Prompt editor: editor bar, 300 px mono editor, counter grouping, „Cofnij zmiany”, versions + „Jak działa podgląd?” `<details>`, preview panel under the editor, `rounded-lg` out; `settings.spec.ts` `settings-prompt-versions` opens the versions `<details>` in the same phase | impl | yes — `/settings#prompt-*` | 0 | yes |
| 4 | Test infrastructure + docs + seam sweep: `tests/e2e/support/test.ts` offline fixture and the 26-file import swap, drop `signal-portal.spec.ts` `beforeEach`; settings.anon race fix; F6 POST counter in `portal-sources.spec.ts`; `AGENTS.md` (Project Structure `/sources`/`/settings` lines, tokens, `tests/e2e/support/test.ts`, the Phase 2 UI rule that names the 2026-11-14 board → Signal); seam sweep | impl | specs + docs only (no product UI) | 0 | yes (specs touched) |
| 5 | E2E `tests/e2e/signal-portal-settings.spec.ts`: `/sources` one column <1150 / two ≥1150; dialog names the source, focuses „Anuluj”, focus lands on the list heading after delete; index horizontal ≤800 without page overflow; „Cofnij zmiany” drops the draft and disables save; versions `<details>` opens and survives a restore | e2e | specs only | 0 | yes |

P4 is the last impl phase and carries the seam sweep; P5 (e2e) is last, as the step prompt requires. The e2e-infra
follow-ups (offline fixture, race, F6) are test infrastructure in P4, not in the e2e phase.

## Code References

- `src/app/sources/page.tsx` `SourcesPage`, `Sources` — page head, Suspense, grid, cards
- `src/components/reading-desk/source-row.tsx` `SourceRow`, `WORD` — shared row (2 callers)
- `src/app/dashboard/source-list.tsx` `SourceList` — dashboard caller to keep unchanged
- `src/components/reading-desk/confirm-delete.tsx` `ConfirmDelete` — dialog, `onOpenAutoFocus`, `max-w-lg`
- `src/app/sources/remove-source.tsx` `RemoveSource`, `NOTE`
- `src/app/sources/add-source-form.tsx` `AddSourceForm`; `src/app/sources/messages.ts` `channelsUnavailableNote`
- `src/app/sources/actions.ts` `removeSourceAction`, `revalidateSources`
- `src/components/ui/button.tsx` variants `ghost`, `link`, `destructive`
- `src/app/settings/page.tsx` `Settings`, `SECTIONS`; `src/app/settings/copy.ts` `RECIPIENTS_TITLE`, `POOL_TITLE`
- `src/components/reading-desk/primitives.tsx` `Card`
- `src/app/settings/filters-form.tsx` `FiltersForm`; `model-form.tsx` `ModelForm`; `pool-form.tsx` `PoolForm`;
  `recipients-form.tsx` `RecipientsForm`; `form-message.tsx` `FormMessage`; `actions.ts` `saveFiltersAction`
- `src/app/settings/prompt-editor.tsx` `PromptEditor`; `version-list.tsx` `VersionList`; `preview-pane.tsx`
  `PreviewPane`; `settings-props.ts` (`maxChars`)
- `src/core/settings/operations.ts` `MAX_PROMPT_CHARS`
- `src/app/globals.css` `@theme` (`--breakpoint-*`, `--spacing-section-index`, `--spacing-editor`, `--container-*`),
  `--shadow-dialog`
- `scripts/ui-literals.test.ts` `EXCEPTIONS`; `src/app/globals-tokens.test.ts`
- `tests/e2e/settings.spec.ts` `settings-prompt-versions`; `tests/e2e/settings.anon.spec.ts` „settings-gate: an
  anonymous Server Action POST…”; `tests/e2e/support/mailbox.ts` `mailCount`; `tests/e2e/portal-sources.spec.ts`
  „portal-sources: Anuluj keeps the row…”; `tests/e2e/signal-portal.spec.ts` (`beforeEach` abort,
  „signal-portal-thumbnail…”); `tests/e2e/items.spec.ts` „items-thumbnail…”
- `node_modules/playwright-core/types/types.d.ts` `Page.route`, `BrowserContext.route`, `Route.continue`

## Architecture Insights

- Shared primitives change additively (optional props with today's output as default) so neighbouring views accepted
  at signal-portal's visual gate do not move (`SourceRow`, `Card`, `ConfirmDelete`, `Button`).
- Bracketed layout values become `@theme` tokens in their Tailwind namespace (`--grid-template-columns-*`,
  `--container-*`, `--spacing-*`), keeping `EXCEPTIONS` empty.
- Client-only UI state (draft revert, `<details>` open) needs no action: revalidation + stable keys + the `seen`
  re-sync pattern already keep `view` authoritative.
- Spec-asserted production copy outranks package copy (change.md decision 3); package copy is taken where it is true
  for production and unasserted.

## Historical Context (from prior changes)

- `context/archive/2026-11-22-signal-portal/research.md` § 1/§ 7 — `--radius-sm` 6 px, `--shadow-dialog`, breakpoints,
  ui-literals rules (supported: all present in `globals.css` now).
- `context/archive/2026-11-22-signal-portal/follow-ups/review-fixes.md` — layouts, radius scale, i.ytimg.com offline,
  mail race (all four addressed above; radius remap left per change.md decision 8). The note „`items-thumbnail`
  registers its own route later, so it still wins” is supported, but for a stronger reason: page routes beat context
  routes regardless of order.
- `context/archive/2026-11-16-portal-sources/follow-ups/review-fixes.md` #5 (dialog width — closable by the token),
  #8 F6 (taken, P4), #11 F9 (focus part taken in P1; icon import already resolved — `source-row.tsx` imports
  `reading-desk/icons`; `logEvent` dedup, `not_listed` revalidate, duplicated YAML mapping left and re-armed).
- `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` #14 — taken (P2).

## Related Research

- `context/archive/2026-11-22-signal-portal/research.md`
- `context/archive/2026-11-22-signal-landing/` (tokens origin)

## Open Questions

- Order of `setOpen(false)` vs the row unmount after a delete (affects whether `onCloseAutoFocus` alone or a rAF retry
  lands the focus) — verify in the P1 browser check and pin in the P5 spec.
- Whether a user-opened `<details>` survives a restore's revalidation (inferred yes) — verify in P3 with the spec.
- Pill „✓ N aktywnych źródeł”: take inside `Sources` or leave (plan decides; plural copy is a DESIGN-GAP).
- Section numbering „01–06”: plan decides (the package numbers only 3).
- `[human]`: `context/foundation/autonomous-run.md` § 6 still names the 2026-11-14 board (setup interview, not this change).

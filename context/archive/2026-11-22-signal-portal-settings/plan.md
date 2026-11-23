# signal-portal-settings Implementation Plan

## Overview

Non-roadmap change `fix:signal-portal-settings` (run `2026-11-22-signal`, third change; `signal-landing` shipped as
PR #103, `signal-portal` as PR #104, `main` at `45e7dab`): Źródła (`/sources`), Ustawienia (`/settings`) and the two
prompt editors (`/settings#prompt-summarise`, `#prompt-summarise-post`) take the owner-accepted Signal package
(`designs/signal/`, local-only, read-only, never referenced from code), on the tokens and primitives `signal-portal`
shipped. The change also takes the follow-ups whose triggers fire on the files it edits: filters #14 (a refused save
keeps the typed values), portal-sources F6 (the „Anuluj” test counts Server Action POSTs) and the F9 focus part (focus
after a delete), the E2E offline fixture for `i.ytimg.com` and the settings.anon mail-count race. No database, store,
migration, route handler, Server Action signature, query parameter or proxy change.

## Current State Analysis

From `research.md` (authoritative; not re-explored) and spot-checks on `1a4587b`:

- **Źródła**: `src/app/sources/page.tsx` `SourcesPage` renders an inline `h1 „Źródła”` and a Suspense-wrapped `Sources`
  with `grid lg:grid-cols-2` (two equal columns from 1024 px): `Card title="Źródła" id="sources"` (list of
  `SourceRow … action={<RemoveSource/>}` or `EmptyState`) and `Card title="Dodaj źródło" id="add-source"`
  (`channelsUnavailableNote` as a muted `<p>` when `!channelsEnabled`, then `AddSourceForm` with an inline field and
  „Dodaj”). `SourceRow` has two callers: the dashboard `SourceList` (must not change) and `Sources`.
- **Dialog**: `ConfirmDelete` (only user `RemoveSource`) is Radix `AlertDialog`, `max-w-lg w-11/12`, focus on „Anuluj”
  on open, red `Button variant="destructive"` trigger „Usuń”, „Usuń bezpowrotnie”. After a successful delete the row
  unmounts and focus falls to `body` (F9).
- **Ustawienia**: `src/app/settings/page.tsx` `SECTIONS` (6 anchors), index `lg:sticky lg:w-section-index` wrapping
  below `lg`, six `Card`s titled „Adresy digestu”, „Filtry”, „Model”, „Pula czatu”, „Prompt streszczania filmów”,
  „Prompt streszczania wpisów”. Forms put button + `FormMessage` (`role=status`) in one row. `FiltersForm` fields are
  uncontrolled `defaultValue`s, so a refused save resets them (#14).
- **Prompt editor**: `PromptEditor` (`text`/`seen` re-sync, `dirty`, `tooLong`, `empty`, save disabled unless dirty,
  counter `{n} / {maxChars} znaków` + „ · niezapisane zmiany”), `h3 „Wersje”` + always-open `VersionList`
  (`ul aria-label="Zapisane wersje"`), `h3 „Podgląd”` + explanation paragraph + `PreviewPane` (two `rounded-lg`
  result sections). Limit `MAX_PROMPT_CHARS = 32_000` in `src/core/settings/operations.ts`, passed as `maxChars`.
- **Tokens** (`src/app/globals.css` `@theme`): `--breakpoint-narrow/nav/wide` (540/800/1150), `--spacing-section-index:
  11rem`, `--spacing-editor: 15rem`, `--container-page/chat/reading`, `--shadow-dialog`, `--radius-sm` 6 px. Tailwind
  4.3.5 reads `--grid-template-columns-*`, `--container-*`, `--spacing-*`, `--leading-*` namespaces.
- **Guards**: `scripts/ui-literals.test.ts` (`EXCEPTIONS` empty; bracketed values and literal colours fail in views),
  `src/app/globals-tokens.test.ts`, `src/app/settings/settings-imports.test.ts`. No component render tests exist
  (no `*.test.tsx` under `src/`), so layout is proven by E2E and the visual gate.
- **E2E**: 24 specs + `auth.setup.ts` + `engine.seed.ts` import from `@playwright/test`; `signal-portal.spec.ts` has its
  own `beforeEach` abort of `i.ytimg.com`; `settings.anon.spec.ts` compares a global `mailCount()` that races parallel
  projects; `portal-sources.spec.ts` „Anuluj” test can only go red as a timeout (F6).
- **AGENTS.md** already names Signal (written by `signal-landing`/`signal-portal`): Hard Rules „`designs/signal/` is the
  current visual source”, § Phase 2 web app „UI values come from the owner's Signal decision of 2026-11-22 …” (2026-11-14
  board as history) and the tokens line with the `narrow`/`nav`/`wide` breakpoints. This change only extends those
  lines (plan review F3); nothing about the source of truth is rewritten or repeated.
- No lessons file exists in the foundation folder (checked 2026-11-22); no lesson applied.

## Desired End State

- `/sources`: kicker „Twój wybór, twój digest”, h1 „Źródła”, description; list card „Źródła” (aside „YouTube i
  blogi”) left at `1.7fr`, add card (kicker „Rozbuduj swój przegląd”, title „Dodaj źródło”) right at min 260 px, one
  column below 1150 px; rows ≥76 px with the name dominant over the kind, the state („OK” / „Błąd” / „Brak wpisów” /
  „Jeszcze nie sprawdzono”, `od <data>`, reason) secondary on the right, a quiet text „Usuń” (destructive colour only on
  hover/focus); the add form stacked with a full-width „Dodaj” and the YouTube-key callout when `!channelsEnabled`; the
  dialog 440 px with the eyebrow „Usuwanie źródła”, the source named, the archive sentence, focus on „Anuluj” and, after
  a successful delete, focus on the list heading. The dashboard's source list is unchanged.
- `/settings`: kicker + h1 „Ustawienia” + description; the 6-entry index as quiet rows, sticky from 800 px (160 px wide
  from 1150, 130 px from 800), a horizontal scrollable row below 800 px; every section a `Card` with a decorative
  number kicker 01–06, the package title where it keeps the spec's substring („Filtry materiałów”, „Model streszczeń”),
  an aside (model „Domyślny” tag), and a footer inside each form: note + `FormMessage` left, buttons right, stacked with
  full-width buttons below 540 px. A refused filters save keeps the typed values.
- Prompt editor: the `<label>` as an editor bar („Treść promptu” + decorative „PL / JSON”), a 300 px mono editor with
  `leading-editor`, the counter „449 / 32 000 znaków”, „Cofnij zmiany” (client only) beside „Zapisz prompt”; two closed
  `<details>` side by side („Wersje promptu <n>” holding `VersionList`, „Jak działa podgląd?” holding the existing
  explanation); the preview panel „Sprawdź na materiale” directly under them; no `rounded-lg`.
- E2E runs offline for thumbnails through one fixture module; the mail race and F6 are fixed; a new
  `signal-portal-settings.spec.ts` pins the browser-only behaviour. `AGENTS.md` describes the new structure and names
  Signal as the UI source.

Verify: Vitest = baseline (170 files / 3214 tests) + delta, full E2E = baseline 96 + delta, smoke 3100, the visual and
owner rows.

### Key Discoveries:

- Playwright names are case-insensitive substrings: a region „Filtry materiałów” still answers
  `getByRole("region", { name: "Filtry" })`, „Model streszczeń” answers „Model”. A list card renamed „Obserwowane
  źródła” would also match „Źródła” — but it is kept „Źródła” (change.md decision 3).
- A `Card` kicker inside the `h2` would make the region name „01 Filtry materiałów”: the kicker renders outside the
  heading and `aria-hidden`.
- A closed `<details>` hides `list „Zapisane wersje”` from role queries: `settings.spec.ts`
  `settings-prompt-versions` opens it in the same phase (P3), again after `page.reload()`, and the final
  `not.toContainText("aktywna")` runs on the opened list (else it passes vacuously).
- `filtersCard.getByRole("status")` and `poolCard.getByRole("status")` are strict (one status per card); footer notes
  carry no role. `recipientsCard.getByRole("status").first()` relies on the save status coming first in DOM order.
- Playwright 1.65.0: page routes beat context routes, so a context-level abort never overrides the page-level
  thumbnail routes in `items.spec.ts` and `signal-portal.spec.ts`.
- `route.abort("blockedbyclient")` gives the failure text `net::ERR_BLOCKED_BY_CLIENT`, which no network outcome
  (success, DNS failure, sandbox refusal) produces — the fixture's self-test can assert it on any machine.

## What We're NOT Doing

- The „✓ N aktywnych źródeł” pill (needs the count in the page head outside the Suspense boundary and Polish plurals
  that are ours; DESIGN-GAP, follow-up). The prototype's demo strip, identity block, „↗ Landing page”, sample data and
  prompts, the slogan h1 „Twój sposób na konkret.”, the static „Pokaż przykładowy wynik”.
- A separate prompts route or client tabs (anchors only, signal-portal decision 7).
- A scroll-spy / `aria-current` active index row (hover/focus only, research).
- Remapping `--radius-lg` (follow-up closed as not needed: `preview-pane.tsx` moves to `rounded-md`).
- portal-sources F9 `logEvent` dedup, `not_listed` revalidate, duplicated YAML mapping (actions/core; re-armed).
- Any edit of `src/proxy.ts` (except a restored deliberate break), `src/core/**`, Server Actions, the preview route,
  `context/foundation/` (profile § 6 and `test-stack.md` § E2E stay `[human]` / skill-owned), the roadmap
  (non-roadmap change), `designs/` (read-only, never committed), the Playwright `webServer` entry.

## Implementation Approach

Tokens and the shared primitive props first, with the view that needs most of them (Źródła, P1), because P2/P3 reuse
the `Card` kicker/aside and the tokens. Then the settings sections (P2) and the prompt editor (P3) in separate phases,
each updating `settings.spec.ts` where it changes asserted structure. Test infrastructure, docs, follow-ups and the
seam sweep close the implementation (P4, last impl phase). The browser-only risks are driven last by `/10x-e2e`
against the finished views (P5).

## Critical Implementation Details

- **Dashboard untouched.** `SourceRow` gains `layout?: "compact" | "list"` with `compact` = today's markup byte for byte;
  only `Sources` passes `"list"`. `Card` gains optional `kicker?`, `aside?`, `focusableHeading?` that render nothing
  (and change no attribute) when absent — ≈37 other callers unchanged.
- **Kicker outside the heading.** `Card`'s kicker is a sibling of the `h2`, `aria-hidden`; region names stay the
  titles.
- **Accessible names kept.** „Usuń” trigger (quiet variant; an `aria-label` „Usuń <nazwa>” is allowed, still a
  substring), „Dodaj”, „Usuń bezpowrotnie”, „Anuluj”, labels with units, „Treść promptu”, „Zapisz prompt”,
  „Przywróć”, „Przywróć domyślny”, „Podgląd”, „Materiał do podglądu”, regions „Źródła”, „Dodaj źródło”, „Adresy
  digestu”, „Pula czatu”, „Prompt streszczania filmów/wpisów”, `data-pool-today`, `data-test-mail-status`. No new
  button name may contain „Przywróć” or „Anuluj” („Cofnij zmiany” is safe).
- **Uncontrolled `<details>`.** No `open` prop in JSX (a literal `open={false}` would fight the user); stable keys
  keep a user-opened `<details>` open across a restore's revalidation (verify in P3).
- **One `<form>` per filters card** (spec sets `noValidate` on `card.locator("form")`); the footer is inside each
  form because the submit button is a form child.
- **Focus after delete.** `ConfirmDelete` gets `afterDelete?: () => HTMLElement | null`, used only on success. The row
  (and with it the `ConfirmDelete` and its portal) can unmount through the action's revalidation before `setOpen(false)`
  runs, so the focus must not depend on `onCloseAutoFocus` alone (plan review F4): after `await onConfirm()` resolves, set
  a `succeeded` ref and call `requestAnimationFrame(() => afterDelete?.()?.focus())` from that continuation (it runs even
  when the component has unmounted), with one more rAF retry if the target is not yet connected; `onCloseAutoFocus`
  calls `preventDefault()` when the ref is set, so Radix does not move the focus back to the (gone) trigger. `RemoveSource` targets the list heading (`id="sources-heading"`, `Card focusableHeading` →
  `tabIndex={-1}`), which exists for the last row too (the card stays with `EmptyState`).
- **Stale exceptions fail.** `ui-literals` `EXCEPTIONS` stays empty; every new value is a token.
- **Counter grouping is deterministic.** `groupDigits` (pure, `src/lib/`) inserts U+00A0 every three digits from 5
  digits up (Polish style: „1000”, „32 000”) instead of `toLocaleString`, so server and client renders cannot differ.

## Phase 1: Tokens, shared props and Źródła

Driver: impl
Driver why: token values, additive props and a layout swap whose effect is visual; the guards that pin them
(ui-literals, token rows, `portal-sources.spec.ts`, `run-and-source-status.spec.ts`) exist; browser-only behaviour is
driven in P5.
Full e2e in phase gate: yes

### Overview

The tokens all three views need enter `globals.css`; `Card`, `SourceRow`, `Button` and `ConfirmDelete` gain additive
options; `/sources` takes the package layout.

### Changes Required:

#### 1. Before shots (first, before any edit)

**File**: `context/changes/signal-portal-settings/screenshots/before/` (new)

**Intent**: The restyle is reviewed as before/after; the „before” exists only before this phase edits.

**Contract**: `/sources`, `/settings` (top) and `/settings#prompt-summarise` (the video prompt section with versions and
preview) at 1280 and 400 px, stored `light` and `dark` (12 PNGs, `<view>-<width>-<theme>.png`, views `sources`,
`settings`, `prompts`), on the phase's base commit, through the profile § 9 Playwright fallback
(`.claude/skills/10x-autonomous-run/scripts/visual-capture.mjs`, auth via the login flow) on the visual port 3101 over
a scratch engine root (absolute path under the scratchpad, seeded like the E2E root, never `data/`); server killed
after. Base sha in handoff §3. If the capture cannot run: `ARTIFACT GAP: before shots` in handoff §5 and the visual gate
rebuilds them from the base sha.

#### 2. Tokens

**File**: `src/app/globals.css`, `src/app/globals-tokens.test.ts`

**Intent**: Every layout value of the three views as a token (no bracketed value in views).

**Contract**: `@theme`: `--grid-template-columns-sources: minmax(0, 1.7fr) minmax(16.25rem, 1fr)`; `--container-dialog:
27.5rem`; `--spacing-section-index: 10rem` (was 11rem); new `--spacing-section-index-narrow: 8.125rem`;
`--spacing-editor: 18.75rem` (was 15rem); new `--leading-editor: 1.9`. `globals-tokens.test.ts` gains a value row for
each of the six (name + value in the `@theme` block).

#### 3. Shared primitives

**File**: `src/components/reading-desk/primitives.tsx`, `source-row.tsx`, `confirm-delete.tsx`,
`src/components/ui/button.tsx`

**Intent**: The package looks for `/sources` and `/settings` without moving any other caller.

**Contract**:
- `Card`: optional `kicker?: ReactNode` (rendered before the title, outside the `h2`, `aria-hidden`), `aside?:
  ReactNode` (right side of the header row, muted small), `focusableHeading?: boolean` (`tabIndex={-1}` on the `h2`,
  focus ring visible). Absent → today's output.
- `SourceRow`: `layout?: "compact" | "list"` (default `compact` = today). `list`: `min-h-19`, avatar `size-8`, a
  `min-w-0 flex-1` block with the name (`text-body font-medium`, `wrap-anywhere`) over the kind (small, muted), on the
  right the state word with its icon, `od <data>` and the reason small and muted (every `WORD` state, `hideState`
  respected), then the action; below `narrow:` the state wraps under the name. `WORD` and the state logic stay in one
  place.
- `Button`: new variant `quiet-destructive` — no fill, muted text, `hover:`/`focus-visible:` destructive colour,
  keeps `min-h-11`.
- `ConfirmDelete`: trigger `variant="quiet-destructive"`; content `inset-x-4 mx-auto max-w-dialog top-1/2
  -translate-y-1/2 rounded-2xl p-7 shadow-dialog` (no `w-11/12`, no `max-w-lg`); optional `eyebrow?: string` (mono
  accent, above the title); `afterDelete?` (Critical Implementation Details). Kept: `onOpenAutoFocus` → „Anuluj”, the
  title naming the item, `role=alert` error, „Usuń bezpowrotnie”/„Usuwanie…”, close blocked while busy.

#### 4. Źródła

**File**: `src/app/sources/page.tsx`, `add-source-form.tsx`, `remove-source.tsx`

**Intent**: The package layout with production copy where specs assert it.

**Contract**: page head: mono accent kicker „Twój wybór, twój digest” (uppercase by class), h1 „Źródła”, muted
description „Obserwuj twórców, od których naprawdę chcesz się uczyć.” (the `Home` inline pattern, no new component);
`Sources`: `grid items-start gap-6 wide:grid-cols-sources`; list `Card title="Źródła" id="sources" aside="YouTube i
blogi" focusableHeading` with `SourceRow layout="list"` rows (padding from the package: `px-5 py-4`, `max-wide:px-3.5`),
the unavailable-state line kept; add `Card title="Dodaj źródło" id="add-source" kicker="Rozbuduj swój przegląd"`.
`AddSourceForm`: label, field and a full-width „Dodaj” stacked (`grid gap-3`), `role=status` kept; the
`channelsUnavailableNote` (copy unchanged) as a callout `border-l-2 border-warning bg-surface-raised px-4 py-3
text-small`, still only when `!channelsEnabled`. `RemoveSource`: `NOTE` gains „Dotychczasowe materiały pozostają w
archiwum.”, `eyebrow="Usuwanie źródła"`, `afterDelete={() => document.getElementById("sources-heading")}`.

### Success Criteria:

#### Automated Verification:

- Before shots exist (12 files) or the `ARTIFACT GAP` line is recorded
- `globals-tokens.test.ts` (six new value rows) and `scripts/ui-literals.test.ts` green with `EXCEPTIONS` empty; `portal-sources.spec.ts`, `portal-sources.anon.spec.ts`, `run-and-source-status.spec.ts` green unchanged
- Deliberate breaks, each red then restored: (a) write the split as `wide:grid-cols-[minmax(0,1.7fr)_minmax(16.25rem,1fr)]` in `sources/page.tsx` → ui-literals red; (b) delete `--grid-template-columns-sources` from `@theme` → its token row red; (c) give the quiet trigger the visible name „Skasuj” with no „Usuń” in its accessible name → `portal-sources.spec.ts` red on `row.getByRole("button", { name: "Usuń" })`. Meta-check: (a)/(b) read the real files, so they prove the code and that `wide:grid-cols-sources` really depends on the token; (c) proves the spec guards the restyled trigger's name in the rendered page. Default `layout="list"` on the dashboard would stay green in `run-and-source-status.spec.ts` (texts unchanged) — the dashboard look is guarded by the visual row, recorded as such
- Gate: lint, typecheck, Vitest = baseline 170 files / 3214 tests + the new rows, build, smoke 3100, full E2E = baseline 96 passed, green; ports 3100, 3101, 3102, 3103 free after

#### Manual Verification:

- [visual] `/sources` at 1280 and 400 px (and 1100 px for the one-column switch), light and dark, against `designs/signal/screenshots/sources-dark.jpg`: list (OK, Błąd with reason, Brak wpisów, Jeszcze nie sprawdzono, state unknown), add form idle / error status / YouTube-key-missing callout, delete dialog with focus on „Anuluj”, focus on the „Źródła” heading after a delete, empty list; the dashboard source list unchanged against the before shots of `signal-portal` (`context/archive/2026-11-22-signal-portal/screenshots/after/` or a fresh `/` shot)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Ustawienia sections

Driver: impl
Driver why: a layout and header/footer restyle over existing forms plus one controlled-field fix whose proof is a spec
assertion added in the same phase; no pure logic to drive test-first.
Full e2e in phase gate: yes

### Overview

The settings index and the four non-prompt sections take the package layout; filters #14 lands.

### Changes Required:

#### 1. Page and index

**File**: `src/app/settings/page.tsx`

**Intent**: Index left from 800 px, horizontal row below; the package page head.

**Contract**: page head: kicker „Dopasuj do swojego workflow”, h1 „Ustawienia”, description „Filtruj szum. Ustal
model. Nadaj streszczeniom własny kierunek.”; layout `flex flex-col gap-5 nav:flex-row nav:items-start wide:gap-8`
(the nav `nav:w-section-index-narrow wide:w-section-index nav:shrink-0`, content `min-w-0 flex-1`);
`<nav aria-label="Sekcje ustawień">` `nav:sticky nav:top-6`; its `ul` a `flex overflow-x-auto
whitespace-nowrap gap-1.5` row below `nav:`, `nav:flex-col nav:gap-1.5` above; links `rounded-sm px-3 py-2.5 min-h-11
text-text-muted` with hover/`focus-visible:` `bg-watch-background text-accent` (no active state). `SECTIONS` ids and
labels unchanged (6 entries; DESIGN-GAP comment: the package draws 3).

#### 2. Sections

**File**: `src/app/settings/page.tsx`, `recipients-form.tsx`, `filters-form.tsx`, `model-form.tsx`, `pool-form.tsx`,
`form-message.tsx` (only if its classes need the footer alignment)

**Intent**: Package section pattern: number kicker, title, aside, body, footer.

**Contract**: `Card` kickers „01”–„06” in `SECTIONS` order (bordered mono chip, `rounded-sm`); titles „Adresy
digestu” (DESIGN-GAP comment: production-only section), „Filtry materiałów”, „Model streszczeń”, „Pula czatu”; the
prompt cards keep their titles (P3 restyles their bodies). Each form ends in a footer `div` (`border-t pt-5 mt-6 flex
items-center justify-between gap-4`, `max-narrow:flex-col max-narrow:items-stretch`, buttons full-width below
`narrow:`): left the note (plain `p`, no role) and the `FormMessage`; right the buttons. Notes: filters „Dotyczy
kolejnych pobrań materiałów.”, model „Wybór dotyczy automatycznych streszczeń.”; recipients and pool keep their
existing intro texts in the body and add no note. Filters: labels with units kept, hints from `filters.bounds` with the
unit word first („Sekundy · od … do …”), the two fields in two columns from `narrow:`. Model: `aside` „Domyślny” tag
(`rounded-sm border`, small, uppercase by class) when `model.source === "default"`; the select, options and source
sentence kept. Pool: intro, two fields in two columns from `narrow:`, `data-pool-today` line kept. Recipients:
the `Input` „Odbiorcy”, both `FormMessage`s (save status first in DOM order), „Zapisz adresy”, „Wyślij mail testowy”,
„Przywróć adres z serwera” kept. The card has three forms (save, reset, test mail), so the footer rule applies to the
save form only (its `FormMessage` left, „Zapisz adresy” right); the reset and test-mail forms with the
`data-test-mail-status` status stay one row below it, after the save status in DOM order
(`recipientsCard.getByRole("status").first()`), and `TEST_TRANSPORT_NOTE` stays last (plan review F6).

#### 3. Filters #14

**File**: `src/app/settings/filters-form.tsx`, `tests/e2e/settings.spec.ts`

**Intent**: A refused save keeps the typed values next to its message
(`context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` #14).

**Contract**: both fields controlled (`useState(String(value))` + `onChange`), re-synced from props after a successful
save with `PromptEditor`'s `seen` pattern; no action or type change. `settings-filters` gains, after the out-of-range
refusal, `await expect(card.getByLabel("Minimalna długość filmu (sekundy)")).toHaveValue("99999")`.

### Success Criteria:

#### Automated Verification:

- `settings.spec.ts` (with the #14 assertion), `settings.anon.spec.ts`, `usage.spec.ts` green; `settings-props.test.ts`, `actions.test.ts`, `settings-imports.test.ts`, `ui-literals` green
- Deliberate breaks, each red then restored: (a) put the fields back on `defaultValue` → `settings-filters` red on the new `toHaveValue("99999")`; (b) render a second `role="status"` (the footer note with `role=status`) in the filters card → `settings-filters` red on the strict `card.getByRole("status")`. Meta-check: (a) is the product behaviour #14 asks for, read through the page (React 19 resets an uncontrolled form after the action, so the assertion distinguishes the two); (b) proves the strict-status hazard is guarded, so the footer cannot silently add a second live region
- Gate: lint, typecheck, Vitest = P1 count, build, smoke 3100, full E2E = P1 count, green; ports free after

#### Manual Verification:

- [visual] `/settings` at 1280 and 400 px (and 1000 px for the 130 px index), light and dark, against `settings-dark.jpg` / `settings-mobile.jpg`: index (desktop column, horizontal scroll row at 400 with no page overflow, hover/focus row), each section saving / saved / error (filters refused with the typed value kept), model „Domyślny” tag, pool with today's use, recipients card states unchanged (none stored, invalid list, saved list, test mail sent/partial), footer stacking at 400

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Prompt editor

Driver: impl
Driver why: a client-leaf restyle plus one client-only button; the only pure piece (`groupDigits`) is a three-line helper
written test-first inside the phase, not the phase's lead; the spec edits for the `<details>` ride here.
Full e2e in phase gate: yes

### Overview

Editor bar, 300 px mono editor, grouped counter, „Cofnij zmiany”, collapsible versions and explanation, the preview
panel under them; `settings.spec.ts` opens the versions `<details>`.

### Changes Required:

#### 1. Counter helper

**File**: `src/lib/group-digits.ts` (new), `src/lib/group-digits.test.ts` (new)

**Intent**: Deterministic Polish digit grouping for the counter (no locale data dependency).

**Contract**: `groupDigits(n: number): string` — integers below 10 000 unchanged, from 10 000 a U+00A0 every three
digits from the right. Rows: 0, 449, 1000, 9999, 10000, 32000, 123456, 1000000. Written first, seen red.

#### 2. Editor

**File**: `src/app/settings/prompt-editor.tsx`

**Intent**: The package editor with every production state kept.

**Contract**: the `<label htmlFor>` becomes the editor bar (`rounded-t-sm border bg-surface-raised px-4 py-2.75 font-mono
text-small`, „Treść promptu” left, `aria-hidden` „PL / JSON” right); `Textarea` `min-h-editor font-mono leading-editor
p-5 rounded-t-none rounded-b-sm`. Row under it: counter `groupDigits(n) / groupDigits(maxChars) znaków` + „ ·
niezapisane zmiany” when dirty (the over-limit and empty messages kept), buttons right: „Cofnij zmiany” (`outline`,
`onClick={() => setText(view.text)}`, disabled when `!dirty` or saving, no server call) and „Zapisz prompt” (disabled
rule unchanged); „Przywróć domyślny” and its inline question kept. Card `aside`: „Wbudowany” tag when the default is
active. Two `<details>` in a `grid gap-5 nav:grid-cols-2` (`rounded-sm border p-4`): summary „Wersje promptu” + a count
chip (number of versions) holding `VersionList` unchanged (`ul „Zapisane wersje”`, restore questions and refocus);
summary „Jak działa podgląd?” holding the existing explanation paragraph. The `h3 „Wersje”` and `h3 „Podgląd”` go (the
summaries name the parts; the preview panel has its own heading).

#### 3. Preview panel

**File**: `src/app/settings/preview-pane.tsx`

**Intent**: „Sprawdź na materiale” directly under the editor.

**Contract**: a `rounded-md bg-surface-raised p-5` panel with `h3` „Sprawdź na materiale”, the two `FilterSelect`s
(„Materiał do podglądu”, „Model podglądu”) in two columns from `narrow:`, „Podgląd”/„Zatrzymaj”, the status line,
the result `wide:grid-cols-2` with regions „Obecne streszczenie” / „Podgląd z nowym promptem” on `rounded-md
border-border-strong` (no `rounded-lg`; DESIGN-GAP comment: the package shows a static sample). Stream hook untouched.

#### 4. Spec

**File**: `tests/e2e/settings.spec.ts`

**Intent**: The versions list is reachable again behind its `<details>`.

**Contract**: in `settings-prompt-versions`, a helper `openVersions(card)` clicks the summary „Wersje promptu” when the
`<details>` is closed (`evaluate((d) => d.open)`), called before the first `versions` assertion, after `page.reload()`,
and before the final `not.toContainText("aktywna")`; a new assertion after the restore that the `<details>` is still
open (user-opened state survives revalidation). No other assertion weakened.

### Success Criteria:

#### Automated Verification:

- `group-digits.test.ts` rows written first, seen red, green after; `settings.spec.ts` (all 8 tests) and `settings.anon.spec.ts` green; `grep -n "rounded-lg" src/app/settings` finds nothing
- Deliberate breaks, each red then restored: (a) remove the first `openVersions` call → `settings-prompt-versions` red on the list-item count; (b) drop „ · niezapisane zmiany” from the restyled counter → `settings-prompt-versions` red on `toContainText("niezapisane zmiany")`; (c) make `groupDigits` return `String(n)` → the 32000 row red. Meta-check: (a) proves the `<details>` is really closed by default in the rendered page (an open one would stay green); (b) proves the restyle kept the asserted dirty marker; (c) proves the helper's rows test grouping, not just the type
- Gate: lint, typecheck, Vitest = P2 count + 1 file and its rows, build, smoke 3100, full E2E = P2 count, green; ports free after

#### Manual Verification:

- [visual] `#prompt-summarise` and `#prompt-summarise-post` at 1280 and 400 px, light and dark, against `prompts-dark.jpg`: clean, dirty with counter, near and over the limit (paste), empty, „Cofnij zmiany” undo, „Przywróć domyślny” question, versions collapsed / expanded (and still open after a restore), explanation expanded, preview idle / streaming / result / error, unavailable state

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Test infrastructure, docs, follow-ups and the seam sweep

Driver: impl
Driver why: a mechanical import swap, a fixture module, two spec repairs and rule-file prose; each test change is
proven by a break of the product or the fixture it protects.
Full e2e in phase gate: yes

### Overview

E2E stays off the internet through one fixture, the mail race and F6 are fixed, `AGENTS.md` and the follow-ups match
the code, and the sweep closes the implementation.

### Changes Required:

#### 1. Offline fixture

**File**: `tests/e2e/support/test.ts` (new), `tests/e2e/offline-fixture.spec.ts` (new), all 24 specs,
`auth.setup.ts`, `engine.seed.ts`, `tests/e2e/signal-portal.spec.ts`

**Intent**: No spec can reach `i.ytimg.com`, including the next one (signal-portal follow-up).

**Contract**: `support/test.ts` exports `test = base.extend({ context: async ({ context }, use) => { await
context.route("https://i.ytimg.com/**", (r) => r.abort("blockedbyclient")); await use(context); } })` and re-exports
`expect`; every file imports `test`/`expect` from it (`test as setup` in `auth.setup.ts`; type-only imports stay on
`@playwright/test`); the `beforeEach` abort in `signal-portal.spec.ts` goes. `offline-fixture.spec.ts` (one test,
title `offline-fixture: …`): on `/items`, a request to `https://i.ytimg.com/vi/x/mqdefault.jpg` started from the page
fails with `net::ERR_BLOCKED_BY_CLIENT` (`requestfailed` → `failure().errorText`).

#### 2. Mail race

**File**: `tests/e2e/settings.anon.spec.ts`

**Intent**: The test proves the gate without a global count other workers move.

**Contract**: drop the `mailCount` lines and the `mailbox` import; retitle to „settings-gate: an anonymous Server Action
POST to /settings is redirected to login before any action runs”; keep the 3xx and `location` `/login?next=`
assertions; a comment says why the count went (the anonymous caller chooses no recipient, so no attributable mail
check exists; the redirect is the proof).

#### 3. F6

**File**: `tests/e2e/portal-sources.spec.ts`

**Intent**: „Anuluj” goes red at once if a Server Action fires
(`context/archive/2026-11-16-portal-sources/follow-ups/review-fixes.md` #8).

**Contract**: in „portal-sources: Anuluj keeps the row and the store untouched”, a `page.on("request")` collector of
`POST`s carrying a `next-action` header; `expect(posts).toHaveLength(0)` once the dialog is visible, again right after
the dialog is hidden — BEFORE `await expect(row).toBeVisible()`, so a fired action is named by the count and not by the
row's visibility timeout — and once more after the `page.reload()` (by then any issued POST has been seen; plan review
F5).

#### 4. AGENTS.md

**File**: `AGENTS.md`

**Intent**: Rule files match the code (agent contract line 4).

**Contract** (update in place; Signal is already named, plan review F3): § Project Structure: the `/sources` sentence names the package layout (`SourceRow layout="list"`, quiet
„Usuń”, `ConfirmDelete` `eyebrow`/`afterDelete`, focus to the list heading); the `/settings` (S-07) sentence names the
6-entry index (horizontal below 800 px), numbered sections with in-form footers, „Cofnij zmiany”, the versions and
explanation `<details>`, `src/lib/group-digits.ts`; `primitives.tsx` `Card` `kicker`/`aside`/`focusableHeading`;
`ui/button.tsx` `quiet-destructive`; `tests/e2e/` names `support/test.ts` (every spec imports `test`/`expect` from it;
thumbnails aborted) and `offline-fixture.spec.ts`. § Phase 2 web app: the existing „UI values come from the owner's
Signal decision of 2026-11-22 …” line stays as it is (no second Signal sentence, no rewrite of the history clause); the
existing tokens line (breakpoints `narrow`/`nav`/`wide`, `--radius-sm`, `--shadow-dialog`) gains `--grid-template-columns-sources`, `--container-dialog`,
`--spacing-section-index(-narrow)`, `--spacing-editor`, `--leading-editor` in the same sentence style. Check:
`grep -c "Signal decision of 2026-11-22" AGENTS.md` is 1 before and after. The `next dev` managed block untouched.

#### 5. Follow-ups

**File**: `context/changes/signal-portal-settings/follow-ups/review-fixes.md` (new)

**Intent**: What this change leaves, greppable by trigger.

**Contract**: one entry each with a `Trigger:` line — the „N aktywnych źródeł” pill (owner asks); F9 `logEvent` dedup,
`not_listed` revalidate, duplicated YAML mapping (next edit of `src/app/sources/actions.ts` or
`src/core/status/sources.ts`); an active index row / scroll-spy (owner asks); „Full radius scale” closed as not needed
(a later view needing a 16 px class besides `rounded-2xl`); profile § 6 still names the 2026-11-14 board and
`test-stack.md` § E2E does not name `support/test.ts` (`[human]`, next `--setup` / `/10x-e2e-setup`).

#### 6. Seam sweep

**File**: none (greps)

**Intent**: No stale seam between the old and the new.

**Contract**, each with its expected count in handoff §3: no `from "@playwright/test"` value import of `test`/`expect`
in `tests/e2e/` outside `support/test.ts`; no `i.ytimg.com` route in `signal-portal.spec.ts` `beforeEach`; no
`mailCount` in `settings.anon.spec.ts`; no `rounded-lg`, `lg:` or `max-w-lg` in `src/app/settings/`,
`src/app/sources/`, `confirm-delete.tsx`; no `w-11/12` in `confirm-delete.tsx`; `variant="destructive"` absent from the
`ConfirmDelete` trigger; `spacing-section-index: 11rem` and `spacing-editor: 15rem` absent; `EXCEPTIONS` empty; no
`designs/` path under `src/` or `tests/`; „2026-11-14” in `AGENTS.md` only as history.

### Success Criteria:

#### Automated Verification:

- `offline-fixture.spec.ts`, `settings.anon.spec.ts`, `portal-sources.spec.ts`, `items.spec.ts` (thumbnail test), `signal-portal.spec.ts` green; seam sweep counts recorded
- Deliberate breaks, each red then restored: (a) remove the `context.route` from `support/test.ts` → `offline-fixture.spec.ts` red (the error text differs whether the network answers, fails DNS or is refused); (b) exempt `/settings` from the gate in `src/proxy.ts` → the retitled settings.anon test red on the 3xx; (c) make `ConfirmDelete` call its action when the dialog opens → the F6 test red at the first `toHaveLength(0)` (not a timeout); (d) run the sweep grep for value imports from `@playwright/test` on a scratch copy of one spec with the old import → it reports the hit. Meta-check: (a)/(b)/(c) break the fixture or product code the tests protect, read through the browser; (d) proves the sweep pattern matches what it guards
- Gate: lint, typecheck, Vitest = P3 count, build, smoke 3100, full E2E = P3 count + 1 (offline fixture), green (`team-summary-share.spec.ts:114` clipboard flake: re-run once); ports free after

#### Manual Verification:

- [reviewer] AGENTS.md § Project Structure and § Phase 2 web app match Phases 1–4; follow-ups each carry a `Trigger:`
- [reviewer] (CI at ship) `scripts/ci-local.sh --log <ship sha, 40 hex> gate` shows the Vitest summary and both routes, as `.ci-local/8ee24cede309f05bc3a44879555c1bcaba85d8bc/gate.log`: ` Test Files  170 passed (170)`, `      Tests  3210 passed | 4 skipped (3214)`, `├ ◐ /settings` and `└ ◐ /sources` (counts grow by this change's delta); and `--log <ship sha> image` shows `PASS: portal image carries the settings track` and `PASS: portal /items redirects to /login` (as the same sha's `image.log`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: E2E — Źródła, Ustawienia and the prompt editor in the browser

Driver: e2e
Driver why: the 1150/800 px layout switches, the dialog focus round-trip, the client-only „Cofnij zmiany” and the
`<details>` default exist only in a rendered page (built by P1–P3).
Full e2e in phase gate: yes

### Overview

One reviewed spec for the browser-only risks of this change, on the signed-in project.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/signal-portal-settings.spec.ts` (new), `tests/e2e/portal-sources.spec.ts` (one `toBeFocused()` assertion)

**Intent**: Prove what only the browser shows; model on `portal-sources.spec.ts` and `settings.spec.ts`; imports from
`support/test.ts`.

**Contract** (titles prefixed `signal-portal-settings:`; no store write at all, see „Project” below):
- `/sources` at 1280 px: list and add cards side by side (add card's box `x` greater than the list card's right edge);
  at 1100 px stacked (add card below the list); no horizontal overflow at 400 px (`scrollWidth <= clientWidth`).
- delete dialog (on `SEED_SOURCES.steady`, cancelled, nothing written): names the source, contains „Dotychczasowe
  materiały pozostają w archiwum.”, „Anuluj” focused.
- focus after delete — in `tests/e2e/portal-sources.spec.ts`, not in the new spec: E2E cannot add a source (the SSRF
  guard refuses every loopback feed, the portal has no YouTube key; `portal-sources.spec.ts` header), so the one real
  removal of the suite is the existing „a confirmed removal …” test; it gains, right after the dialog is hidden,
  `await expect(page.getByRole("heading", { name: "Źródła", level: 2 })).toBeFocused()` (plan review F1).
- Project: the file name matches the `settings` project's `testMatch: /settings\.spec\.ts/` and the `chromium`
  project's `testIgnore`, so it runs in project `settings`, in parallel with `settings.spec.ts` (`fullyParallel`). It
  therefore writes nothing: no save, no removal, every dialog cancelled, the prompt edit only undone (plan review F2).
  `playwright.config.ts` is not edited.
- `/settings` at 400 px: the index links are in one row (equal `y`), the nav scrolls horizontally, the page does not
  (`html` `scrollWidth <= clientWidth`); at 1280 px the index is left of the first section.
- prompt editor: typing marks dirty and enables „Cofnij zmiany”; clicking it restores the stored text, disables both
  „Cofnij zmiany” and „Zapisz prompt” and sends no Server Action POST; the versions `<details>` is closed on load.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/signal-portal-settings.spec.ts tests/e2e/portal-sources.spec.ts` green (the new spec runs in project `settings`; `portal-sources.spec.ts` carries the heading-focus assertion)
- Deliberate breaks, each red then restored: (a) `wide:grid-cols-sources` → `lg:grid-cols-sources` → the 1100 px stacked row red; (b) the index `ul` `flex-wrap` instead of `overflow-x-auto whitespace-nowrap` below `nav:` → the one-row assertion red; (c) remove `afterDelete` from `RemoveSource` → the `toBeFocused()` assertion in `portal-sources.spec.ts` red (focus on `body`); (d) make „Cofnij zmiany” a no-op → the restore row red; (e) give the versions `<details>` `open` → the closed-on-load row red. Meta-check: each breaks product code read through the page, so the spec proves the rendered views; (c) also settles research's open question (close vs unmount order) in the browser
- Full suite `pnpm exec playwright test` = P4 count + the new tests, green; ports 3102 and 3103 free after
- Gate: lint, typecheck, Vitest = P4 count, build, smoke 3100 green

#### Manual Verification:

- [reviewer] Spec follows `.claude/skills/10x-e2e/references/e2e-quality-rules.md`: role/text locators, no fixed sleeps, no network beyond the app
- [human] Owner accepts the look of Źródła, Ustawienia and the prompt editor (both themes, 1280 and 400 px), the DESIGN-GAP copy („Domyślny”/„Wbudowany” tags, section numbers 01–06, the „Adresy digestu” section) and leaving out the „N aktywnych źródeł” pill

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Six token value rows in `globals-tokens.test.ts`; `groupDigits` rows; ui-literals with `EXCEPTIONS` still empty;
  `settings-imports.test.ts` unchanged and green.

### Integration Tests:

- Smoke `scripts/portal-local.sh smoke 3100` over the real build in every phase.

### E2E:

- Existing specs green with: the #14 assertion (P2), the `<details>` opening (P3), the import swap, race fix and F6
  (P4); new `offline-fixture.spec.ts` (P4) and `signal-portal-settings.spec.ts` (P5).

### Manual Testing Steps:

1. Visual gate: P1 Źródła matrix, P2 settings matrix, P3 prompt-editor matrix, against the before shots and the package
   screenshots, light and dark, 1280 and 400 px.
2. Owner: the look and the DESIGN-GAP copy.

## Performance Considerations

No new client leaf; `PromptEditor` gains one button and a pure helper; `<details>` is native. No new server read.

## Migration Notes

None: no database, store, route or Server Action. Rollback to `45e7dab` restores the old look.

## References

- Research: `context/changes/signal-portal-settings/research.md`; identity, claims and decisions:
  `context/changes/signal-portal-settings/change.md`
- Package (local-only, read-only): `designs/signal/APP-HANDOFF.md`, `DESIGN.md`, `dist/app/app.css`, `dist/app/app.js`,
  `screenshots/sources-dark.jpg`, `settings-dark.jpg`, `settings-mobile.jpg`, `prompts-dark.jpg`
- Run contract: `context/runs/2026-11-22-signal/agent-contract.md`
- Format example: `context/archive/2026-11-22-signal-portal/plan.md` and its `reviews/plan-review.md`
- CI logs cited: `.ci-local/8ee24cede309f05bc3a44879555c1bcaba85d8bc/gate.log`, `image.log`
- Follow-ups taken: `context/archive/2026-11-22-signal-portal/follow-ups/review-fixes.md`,
  `context/archive/2026-11-16-portal-sources/follow-ups/review-fixes.md` #8, #11,
  `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` #14

## Open Risks & Assumptions

- Focus after delete depends on the order of Radix's close vs the row unmount; `afterDelete` with a rAF retry covers
  both, P1's visual row observes it, P5 pins it.
- A user-opened `<details>` surviving a restore is inferred from key stability; P3's spec assertion verifies it. If it
  re-closes, the plan's fallback is a controlled `open` + `onToggle` in `PromptEditor` (same phase).
- P4 touches 26 test files mechanically (24 specs, `auth.setup.ts`, `engine.seed.ts`; counted with
  `grep -rl '@playwright/test' tests/`) plus the new `support/test.ts` and `offline-fixture.spec.ts`; a missed file is
  caught by the sweep grep.
- `browser.newContext()` bypasses the `context` fixture: `usage.spec.ts` `afterAll` (visits `/settings`) and
  `portal-boundary.anon.spec.ts` (visits `/`) create their own contexts; neither page loads a thumbnail today. A future
  spec that opens an item list in a hand-made context must route `i.ytimg.com` itself (plan review F7).
- The visual gate judges the dashboard's unchanged source list; no automated test distinguishes the two `SourceRow`
  layouts.

## Autonomous decisions

- **Five phases impl, impl, impl, impl, e2e** (step prompt). P3 stays impl although `groupDigits` is written test-first:
  the helper does not lead the phase. Would change: a plan review asking for a tdd P3 (the helper alone would be too
  small for a phase).
- **`Card` kicker/aside/focusableHeading land in P1**, not P2 (research put them in P2): the Źródła cards need the
  kicker, the aside and the focusable heading. Rejected: a sources-only wrapper (duplicates the header). Would change:
  nothing short of a `Card` redesign.
- **Pill „✓ N aktywnych źródeł” left out** (DESIGN-GAP + follow-up). Rejected: inside `Sources` as the list aside
  (the aside carries „YouTube i blogi”; the count would need Polish plurals that are ours). Would change: owner asks.
- **Section numbers 01–06 for all six sections**, `aria-hidden`, outside the `h2`. Rejected: numbering only three like
  the package (the index has six). Would change: owner finding six numbers noisy.
- **No `PageHead` component**: kicker + h1 + description inline in both pages (the `Home` pattern). Would change: a
  third view needing it.
- **Editor line height as a token** `--leading-editor: 1.9` (package value), not `leading-loose` (2.0). Would change:
  nothing — cheap and exact.
- **Editor bar is the label** („Treść promptu” visible; „PL / JSON” decorative), not „Instrukcja systemowa”: the
  visible label must stay in the accessible name (spec `getByLabel`, WCAG label-in-name). Would change: owner asking
  for the package word (then „Treść promptu” would need to stay in the visible text too).
- **Model tag „Domyślny” / prompt tag „Wbudowany”** only when the default is in force; no tag for stored choices
  (DESIGN-GAP copy). Would change: owner wanting a tag for every state.
- **Counter grouping by a pure helper**, not `toLocaleString("pl-PL")` (server/client ICU could differ → hydration
  mismatch). Would change: nothing.
- **Offline fixture self-test with `blockedbyclient`** in its own spec in P4 (the fixture ships in P4 and must be
  proven there). Rejected: proving it inside the P5 spec (P4's commit would ship an unproven fixture). Would change:
  nothing.
- **F6 and the mail race in P4 (impl), not P5**: they repair existing specs (test infrastructure, step prompt).
- **Before shots: 12 PNGs** (`sources`, `settings`, `prompts` × 1280/400 × light/dark) on a scratch root, before P1's
  first edit (step prompt). Would change: the visual gate preferring to rebuild the base sha.
- **`[reviewer] (CI at ship)` row in P4** (the last impl phase), citing the real lines of
  `.ci-local/8ee24ce…/gate.log` and `image.log` read in this step.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run
  (contract rule 1); answers from research, `change.md`, the handoff and the step prompt.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Tokens, shared props and Źródła

#### Automated

- [x] 1.1 Before shots exist (12 files) or the ARTIFACT GAP line is recorded — 8f85a84
- [x] 1.2 globals-tokens.test.ts (six value rows) and ui-literals green with EXCEPTIONS empty; portal-sources, portal-sources.anon, run-and-source-status specs green unchanged — 8f85a84
- [x] 1.3 Deliberate breaks: bracketed grid split, token removed, trigger name without Usuń — each red then restored; meta-check recorded — 8f85a84
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline 96 green; ports free — 8f85a84

#### Manual

- [x] 1.5 [visual] /sources at 1280/1100/400 px, light and dark: list states, add form idle/error/YouTube-key-missing, dialog with focus, focus after delete, empty list; dashboard source list unchanged — visual gate (empty list unreachable through the product: code-reviewed only)

### Phase 2: Ustawienia sections

#### Automated

- [x] 2.1 settings (with the #14 assertion), settings.anon, usage specs green; settings unit tests and ui-literals green — b1b2d07
- [x] 2.2 Deliberate breaks: filters back on defaultValue, a second role=status in the filters card — each red then restored — b1b2d07
- [x] 2.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — b1b2d07

#### Manual

- [x] 2.4 [visual] /settings at 1280/1000/400 px, light and dark: index desktop and horizontal at 400, each section saving/saved/error, model tag, pool, recipients card states unchanged, footer stacking — visual gate (transient „Zapisywanie…” code-reviewed only)

### Phase 3: Prompt editor

#### Automated

- [x] 3.1 group-digits rows written first, seen red, green after; settings (8 tests) and settings.anon specs green; no rounded-lg in src/app/settings — 06b5356
- [x] 3.2 Deliberate breaks: first openVersions call removed, dirty marker dropped, groupDigits without grouping — each red then restored — 06b5356
- [x] 3.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — 06b5356

#### Manual

- [x] 3.5 Orchestrator addition: the /settings section index is sticky at ≥800 px (top-6, own max height, own scroll); verified by scrolling to the page end (nav box y=24) — 06b5356
- [x] 3.4 [visual] Prompt editor at 1280 and 400 px, light and dark: clean, dirty with counter, near/over limit, empty, undo, default question, versions collapsed/expanded/after restore, explanation, preview idle/streaming/result/error, unavailable — visual gate (preview paused not taken: writes the chat-wide pause)

### Phase 4: Test infrastructure, docs, follow-ups and the seam sweep

#### Automated

- [x] 4.1 offline-fixture, settings.anon, portal-sources, items, signal-portal specs green; seam sweep counts recorded — 93aaae3
- [x] 4.2 Deliberate breaks: fixture route removed, /settings exempt in proxy, action on dialog open, sweep grep on a scratch copy — each red then restored — 93aaae3
- [x] 4.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E P3 count + 1 green; ports free — 93aaae3

#### Manual

- [x] 4.4 [reviewer] AGENTS.md § Project Structure and § Phase 2 web app match Phases 1–4; follow-ups carry Trigger lines — impl-review
- [ ] 4.5 [reviewer] (CI at ship) ci-local gate log shows the Vitest summary, ├ ◐ /settings and └ ◐ /sources; image log shows PASS: portal image carries the settings track and PASS: portal /items redirects to /login

### Phase 5: E2E — Źródła, Ustawienia and the prompt editor in the browser

#### Automated

- [x] 5.1 signal-portal-settings.spec.ts (project settings, no writes) and portal-sources.spec.ts (heading focus) green — e7b4875
- [x] 5.2 Deliberate breaks: lg instead of wide split, wrapping index, afterDelete removed, Cofnij zmiany no-op, versions open by default — each red then restored — e7b4875
- [x] 5.3 Full suite P4 count + new tests green; ports 3102 and 3103 free — e7b4875
- [x] 5.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green — e7b4875

#### Manual

- [x] 5.5 [reviewer] Spec follows e2e-quality-rules: role/text locators, no fixed sleeps, no network beyond the app — impl-review
- [x] 5.6 [human] Owner accepts the look of Źródła, Ustawienia and the prompt editor, the DESIGN-GAP copy and the pill left out — decyzja właściciela 2026-11-23: wygląd przyjęty; tekst kontrolek 13 px po poprawce cn (32f7e6c) zostaje

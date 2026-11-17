---
change_id: filters-prompts-model
title: Filtry, prompty streszczania i model w portalu, z podglądem i cofnięciem
status: in_progress
created: 2026-11-17
updated: 2026-11-17
archived_at: null
---

## Notes

Roadmap slice **S-07** `filters-prompts-model` (run `2026-11-17-landing-obs-s07-s08`, third of four slices), branch
`feat/filters-prompts-model`, cut from `main` at `31add89`. PRD refs: `context/foundation/prd-v2.md` FR-011 (with
FR-014, FR-015, FR-016, § Business Logic Changes, § Constraints). Prerequisites S-06 and S-03 are `done`.

Outcome (roadmap): the owner changes the filters (length, age), the summarise prompts and the model in the portal;
previews a new prompt on a chosen item before saving; restores the previous version. Preview obeys the same precedence
rule as chat: never while a scheduled run is active, within the daily budget, before the subscription limit the
nightly summarise needs.

### Source claims checked against the repo now (`feat/filters-prompts-model` at `31add89`, 2026-11-17)

| Claim | Repo now | Correction |
|---|---|---|
| FR-011 „Było: edycja w repo + wdrożenie” | Filters: `filters.min_duration_sec`, `filters.max_age_days` in the sources YAML (`src/core/config/sources.ts` `parseSources`, `z.strictObject`), read by `src/core/collect.ts` and `src/core/collect-blogs.ts`. Since S-06 the effective file is `<root>/data/sources.yaml` when it exists (`src/core/paths.ts` `resolveSources`), so on the server filters are already **outside the image** — but no command or form edits them (only a hand edit of the data file). Prompts: `src/core/prompts/summarise.md` and `summarise-post.md`, read by `src/core/summarise/input.ts` `PROMPT_PATH`/`POST_PROMPT_PATH` (`new URL(…, import.meta.url)`) through `loadPrompt`, baked into the image (`Dockerfile` `COPY src/core`). Model: the code constant `SUMMARY_MODEL = "claude-sonnet-5-5"` in `src/core/summarise/agent.ts` `createAgentSummariser` (also `CHAT_MODEL = SUMMARY_MODEL` in `src/core/chat/agent.ts`) | holds for prompts and model (repo + deploy); filters: a server-side file edit, not a deploy |
| Roadmap Risk: „korzysta z tego samego przejścia ustawień do bazy” (S-06) | S-06 did **not** move sources into a database: the store is the YAML file `data/sources.yaml`, written only by `src/core/sources/operations.ts` (`addSource`, `removeSource`) under `src/core/sources/lock.ts`, seeded from the root file on the first write | there is no settings table to reuse. Filters can ride the S-06 file store (same lock, same seeding, a new operation beside `addSource`/`removeSource`); prompts and the model need a **new** store |
| `ai-digest-2-PLAN.md` § 4 „allow override per run (`--model opus`)” | `src/core/cli.ts` usage: `summarise [--force] [<video-id>]`; no `--model` flag anywhere | the model is not selectable at all today; § 4's flag was never built |
| Plan § 8.5 „`settings(key,value)` table … engine reads through one `config.ts`” | no `settings` table in any track (`src/core/db/migrations/0001–0008`, `portal-`, `runs-`, `chat-`, `share-migrations`); `src/core/config/` holds only the sources parser and writer | the § 8.5 design is unbuilt; the slice picks the store (default below) |
| Plan § 8.2 „Prompt editor for `prompts/summarise.md` and `prompts/share.md`” | FR-011 says „prompty streszczania”; `share.md` is the S-05 team-summary prompt, `chat.md` the S-04 chat prompt | scope = `summarise.md` (videos) and `summarise-post.md` (blog posts); `share.md`/`chat.md` out (decision 3) |
| „Preview obeys the same precedence rule as chat” | chat's guards: `src/core/chat/guards.ts` `chatAvailability` (refusals `disabled`, `run_active` via the wrapper's `data/run-active` marker `runActiveMarker`, `window` = `QUIET_WINDOWS`, `paused` after a `rejected` limit, `budget` = `CHAT_DAILY_TURNS` 30), one running turn per process (`src/core/chat/active-turn.ts`); S-05's `src/core/chat/share.ts` `runShareGeneration` already reuses slot, guards and budget for a non-chat generation | holds: a preview is a third sibling of `runShareGeneration` (same slot, guards, adapter shape, counted against `CHAT_DAILY_TURNS`) |
| „Previews a new prompt on a chosen item” | the summarise adapter `createAgentSummariser({ query, prompt })` takes the prompt text as `systemPrompt` and validates `outputFormat: json_schema` from `summarySchema`; the user message comes from `buildUserMessage`/`buildPostMessage` (`src/core/summarise/input.ts`, which reads files through `import.meta.url` at module level — never importable from a module the item page bundles, the same trap as `chat/turn.ts`). The portal reads transcripts and post texts read-only (`src/core/db/read-only.ts`) | holds; a preview needs the item's `ok` transcript or stored post text, never writes `summaries`, and must keep the JSON-schema contract (a prompt edit cannot change the output shape) |
| „Restores the previous version” | no history exists; `summaries` rows already record `model` and `prompt_sha256` (migration 0003), and `run-summarise.ts` prints `prompt=<sha8>` per item | history is new; the existing per-summary `prompt_sha256` lets a version be traced to the summaries it produced |
| FR-014 „silnik czyta ustawienia przy każdym przebiegu, także gdy portal nie działa” | the engine already reads `data/sources.yaml` per run without the portal; prompts/model are read per process from the image | the new store must be a file under `<root>/data/` the CLI reads directly (no HTTP, no Next.js), absent = the image defaults |
| FR-015 „portal wywołuje te same operacje silnika co wiersz poleceń” | S-06 pattern: one operation in `src/core/sources/operations.ts`, two entries (`src/app/sources/actions.ts`, `pnpm run add-source`/`remove-source`) | the settings operations live in `src/core/` and get a CLI entry (default: decision 6) |
| Backup covers the settings | `src/core/run-backup.ts` copies the effective sources file as `sources.yaml` (`meta` `sources_store=data|root`) and snapshots `chat.db`/`share.db` when they exist; the server wrapper `deploy/systemd/ai-digest-run.sh` (`SNAP_FILE_RE`, `SUMS_LINE_RE`) and the home pull script `deploy/home/ai-digest-pull.sh` (`SUMS_LINE_RE`) **allow-list the file names** (`data/(ai-digest|chat|share)\.db|sources\.yaml|…`) | filters are backed up already (inside `sources.yaml`); a new prompts/model store is not, and adding it changes both regexes in `deploy/` |
| Image ships the prompts the portal needs | `next.config.ts` `outputFileTracingIncludes` lists `src/core/prompts/chat.md` and `share.md` only | the portal (default text, preview) needs `summarise.md` and `summarise-post.md` traced too |

### Where filters, prompts and the model live today, and what an editable store means

- **Filters**: one YAML block in the effective sources file. Editing them is a new sources-store operation
  (`setFilters` beside `addSource`/`removeSource`, same lock and seeding, same `z.strictObject` schema) — the file
  format does not change, so the previous image reads it after a rollback, and `backup` already copies it.
- **Prompts**: two files baked into the image; `loadPrompt` hashes the exact bytes. An editable store holds owner
  versions outside the image; the engine resolves „the active version, else the image file” at the start of each
  `summarise` process (one snapshot per batch, so a save mid-batch never mixes prompts). The image file stays the
  built-in default and the „restore default” target.
- **Model**: a code constant. An editable store holds the chosen id from a **closed allow-list in code**; absent =
  `SUMMARY_MODEL`. The summary row's existing `model` column records what actually ran.
- **Cron without Next.js**: the engine reads the store from `<root>/data/` directly; the portal writes it through the
  same `src/core/` operation; nothing depends on the portal process.
- **Rollback**: the previous image never opens the new store, so after a rollback the engine silently runs the
  image's prompt and `SUMMARY_MODEL` until the next deploy (filters survive, they are in `sources.yaml`). Carried risk,
  named in the plan; the store must be one the previous image ignores (never new keys in `sources.yaml`, whose
  `z.strictObject` would make the previous image refuse the whole file).

### Migration

- **Engine track `ai-digest.db`: none expected** (stays at `user_version` 8; `summaries.model`/`prompt_sha256` already
  exist). Profile § 4 rules for `src/core/db/migrations` do not fire.
- **A new separate store is expected** for prompt versions and the model (default: decision 4 — a separate SQLite file
  `data/settings.db` with its own forward-only track `src/core/db/settings-migrations/0001_…`, the `chat.db`/`share.db`
  pattern: created by the first writer, readers answer „defaults” when absent, the previous image never opens it).
  Research confirms file vs table; either way `next.config.ts` traces the new migration directory.

### `deploy/` changes

**Yes, expected (small):** the backup allow-lists `SNAP_FILE_RE`/`SUMS_LINE_RE` in
`deploy/systemd/ai-digest-run.sh` and `SUMS_LINE_RE` in `deploy/home/ai-digest-pull.sh` must accept the new store
(`data/settings.db`), plus their tests (`deploy/systemd/ai-digest-run.test.ts`, `deploy/home/ai-digest-pull.test.ts`). These
reach the server only after the maintainer re-runs the installer and updates the home device (`[human]` rows). Optional
and out by default: a `settings_db=` readiness word and a Friday alarm on it (decision 8). No `deploy/caddy/` change.

### Owner decisions this slice needs (defaults chosen; `[human]` acceptance row candidates)

- [ ] [human] **Models offered** — default: a closed allow-list of two, the pinned Sonnet (`SUMMARY_MODEL`,
  `claude-sonnet-5-5`, the default) and one Opus id; exact ids checked in research against the installed SDK and the
  Claude API reference, never guessed. Chat and share stay on their pinned `CHAT_MODEL`.
- [ ] [human] **Version history depth** — default: keep the last 20 versions per prompt kind; restore copies an old
  version forward as a new active version (history never rewritten), and „przywróć domyślny” returns to the image file.
  The model and filters keep only „previous value” (one-step undo via the same history table/rows).
- [ ] [human] **When a save applies** — default: at once, from the next `summarise` process (the nightly run); no
  scheduled activation. Already-written summaries are never re-summarised by a save (re-summarising stays
  `summarise <id> --force` on the CLI).
- [ ] [human] **Preview budget** — default: a preview counts as one turn against `CHAT_DAILY_TURNS` (like S-05's
  generation) and is refused in quiet windows, during an active run and after a `rejected` limit, with the chat's copy.
- [ ] [human] **Filter bounds** — default: `min_duration_sec` 0–3600, `max_age_days` 1–60, integers (the schema today
  only says positive; a bound stops a typo from collecting a year of videos).
- [ ] [human] **Prompt size cap** — default: 32 000 characters, CR/LF allowed, NUL refused; empty refused.
- [ ] [human] Accept the DESIGN-GAP layout and copy from the visual-gate screenshots (both themes, 1280/400).
- [ ] [human] Re-run the installer (`deploy/README.md` § 15/§ 17) and update the home pull script so backups carry the
  new store.

### Design source (profile § 6) and copy

- **Visual values**: the owner's 2026-11-14 board (https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco) and
  `context/archive/2026-11-14-portal-theme-refresh/theme-values.md`; tokens in `src/app/globals.css`; no literal colour
  or bracketed value (`scripts/ui-literals.test.ts`). The board has no settings screen → **DESIGN-GAP** (layout).
- **Historical kit** `designs/` (read-only): `designs/DESIGN.md` § Settings gives the only layout hint — „Ustawienia”
  page, sections `Źródła | Harmonogram | SMTP | Prompty`, a sticky 176 px section index at ≥ 1024 px, labels above
  controls, „Prompt editor takes the full form width, min-height 240px”, monospace. It has **no** filters or model
  section, no preview, no version list, no restore → **DESIGN-GAP** for each. `designs/docs/SCREENS.md` nav lists
  „Ustawienia”; it has no settings section and no copy for these controls → **DESIGN-GAP** (copy). Reusable kit
  patterns named there: `FilterSelect`, `ConfirmDelete` (already in `src/components/reading-desk/primitives.tsx`).
- **Shared components**: `src/components/ui/` (`button.tsx`, `input.tsx`, `textarea.tsx`), `src/components/reading-desk/`
  (`AppShell` + `nav.ts` for the new nav entry, `Card`, `EmptyState`, `LoadingState`, `FilterSelect`); the S-06
  `/sources` page is the pattern for a form page with Server Actions calling `requireSession` first.
- **Copy sources**: labels from FR-011's own words („filtry”, „długość”, „wiek”, „prompty streszczania”, „model”,
  „podgląd”, „przywróć”); refusal copy reused from `src/app/items/[id]/chat/availability-copy.ts` and
  `status-copy.ts`; verdict labels from `src/core/status/verdict.ts`. Anything else is a DESIGN-GAP comment, never
  invented. Route and nav label: `/settings` „Ustawienia” (kit nav and plan § 8.2), a DESIGN-GAP for the board.

### Open follow-ups whose `Trigger:` names S-07, this change, prompts, model or filters

`grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md`, filtered on `S-07|filters-prompts-model|prompt|model|filter`:

- **ID collision, out of scope (all of them):** every `Trigger: S-07` in archives dated 2026-11-07 … 2026-11-11
  (`first-video-fetch`, `first-video-fetch-review`, `gated-server-deploy`, `transcript-home-proxy`,
  `video-transcripts`, `video-verdict-summary` #1–#2, `digest-email-delivery`, `failed-item-retries`,
  `observability-fixes`, `env-failures-and-unsent-week`) and `db-offsite-backup` („S-07 follow-up of `deploy/README.md`
  § 7”) name the **phase-1** roadmap's S-07 „Automatyczny piątkowy run” (`automatic-friday-run`, roadmap commit
  `e15980e`), not this slice. They are server-run/cron items; many are already closed by `automatic-friday-run`.
  Not taken here; the phase-1 open ones belong to a supervision/audit slice.
- `2026-11-10-video-verdict-summary` #6 „SDK or model bump procedure: re-run the tuning set … compare verdicts”
  (`Trigger: next … SUMMARY_MODEL bump`) — **in scope as design input, not as a task**: a model change in the portal
  is exactly that bump; the preview on a chosen item is the in-product form of the tuning comparison, and the model
  select gets the same preview. The constant itself does not change here, so the trigger does not fire literally.
- `2026-11-10-video-verdict-summary` #3 „Summary history for verdict-shift review” (`Trigger: … first request to
  compare verdicts across prompt versions`) — **partly fires**: the preview compares the candidate verdict with the
  stored one side by side (no write). Persistent summary history stays out (`--force` still overwrites).
- `2026-11-10-video-verdict-summary` #8 „Prompt-input hardening” (`buildUserMessage` header whitespace, store `safeParse`,
  `ON CONFLICT`) — no trigger naming this slice; **candidate only**: the preview reuses `buildUserMessage`, so the
  header-field whitespace collapse is a cheap, related fix the plan may take; the rest stays out.
- `2026-11-16-portal-sources` #4 „No enable/disable toggle per source” (`Trigger: owner asks to pause a source … (S-07
  or later)`) — **out of scope**: not in FR-011 and the owner has not asked.
- `2026-11-07-first-video-fetch` „Odświeżanie metadanych API” (`Trigger: S-07 albo osobny slice …`) — phase-1 id;
  out of scope (not a filter edit).

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. Store + operations (`src/core/settings/`): prompt versions and model in the new store, filters through the sources
   store; resolve „active or default”; CLI entry; backup snapshot + `deploy/` regexes. TDD.
2. Engine reads the store: `run-summarise.ts` uses the active prompt/model per batch; `summarise:` header names the
   prompt source (`prompt_source=data|image`, sha8) and model. TDD.
3. Preview operation: sibling of `runShareGeneration` (guards, slot, budget, adapter) on a chosen item, no write.
4. Portal `/settings`: nav entry, filters form, model select, prompt editor with preview and version list/restore;
   Server Actions with `requireSession`; journal words with fixed words only.
5. E2E (fake query) + visual gate, both themes; docs (`AGENTS.md`, runbook § 17 backup file list).

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan`** (the skill's default). Chosen: research — fixed by the step prompt;
   the store choice, model ids, the Next bundling trap of `input.ts` and the backup regexes need grounding. Rejected:
   `/10x-frame` (the outcome is a clear FR, not a bug framing). Would change: nothing — the prompt fixed it.
2. **PRD bound to `prd-v2.md`** (the roadmap's `prd_version: 2` source), not `prd.md` (phase 1). Would change: a PRD
   merge.
3. **Prompts in scope = `summarise.md` + `summarise-post.md` only.** Rejected: `share.md`/`chat.md` (plan § 8.2 lists
   `share.md`, FR-011 says „prompty streszczania”, and the preview contract — JSON schema, verdict — only fits the
   summarise prompts). Would change: the owner asking for the share/chat prompt in the editor (a later slice).
4. **Store: filters stay in `data/sources.yaml`; prompt versions + model in a new `data/settings.db` (own forward-only
   track).** Rejected: new keys in `sources.yaml` (its `z.strictObject` would make the previous image refuse the file
   on rollback — fetch would stop); rejected: a table in `ai-digest.db` (an engine migration both images must
   tolerate, and the portal must never write `ai-digest.db` — it opens it read-only); rejected as default but open to
   research: plain files `data/prompts/<kind>/<n>.md` (simpler, but history, active pointer and atomic restore are
   hand-built). Why: the `chat.db`/`share.db` pattern is proven for a portal-written, engine-read, lazily created,
   backed-up-when-present file. Would change: research showing the engine cannot read a portal-created SQLite file
   under the server's mounts/uids, or that a file store is materially simpler.
5. **Model from a closed allow-list, summarise only.** Rejected: free-text model id (a typo stops every nightly
   summary); rejected: one model for summarise and chat (chat's limits and cost are tuned to `CHAT_MODEL`). Would
   change: the owner wanting chat on the same selector.
6. **CLI entry (FR-015): `pnpm run settings show | restore <summarise|summarise-post> [<version>|default] |
   set-model <id> | set-filters …`** as the emergency path (bad prompt while the portal is down). Rejected: portal-only
   (breaks FR-015's „wiersz poleceń zostaje wejściem awaryjnym”). The plan may cut it to `show` + `restore`. Would
   change: the owner saying the server file edit is enough.
7. **Preview never writes and counts against `CHAT_DAILY_TURNS`**, refused like chat (run active, quiet window,
   paused, budget, disabled), one per process slot. Rejected: a separate budget (two budgets can together exhaust the
   subscription before the nightly summarise). Would change: the owner wanting previews free of the chat budget.
8. **Readiness/Friday check unchanged by default.** Chosen: no `settings_db=` alarm; only the backup regexes change in
   `deploy/`. Rejected: a new Friday alarm word (more `deploy/` surface and a reinstall for an optional file). Would
   change: research finding the engine fails hard (not falls back) on an unreadable `settings.db` — then it must be
   visible on the Friday check.
9. **No roadmap status edit in this step**: `/10x-new` does not own roadmap edits; the status moves with archive.

## DESIGN-GAP S-07 (Phase 4, `/settings`)

The board has no settings screen and the kit has no filters, model, preview, version list or restore (`designs/DESIGN.md`
§ Settings gives a sticky 176 px section index, labels above controls, a full-width monospace editor with min-height 240 px
and nothing else). Each row is a `DESIGN-GAP` comment in the code named here; the owner accepts them from the screenshots
(Phase 6 `[human]`). Reused, not invented: `Card`, `EmptyState`, `LoadingState`, `FilterSelect`, `Input`, `Textarea`,
`Button`, `VerdictBadge`, `TagChip`; refusal sentences of the chat (`chat/status-copy.ts` `pausedText`/`errorText`).

| # | Gap | Where | Chosen here |
|---|---|---|---|
| S1 | Page layout | `src/app/settings/page.tsx` | h1 „Ustawienia”; sticky section index (`w-section-index` token, 11 rem) at 1024 px and up, a wrapping link row below; four `Card`s: Filtry, Model, Prompt streszczania filmów, Prompt streszczania wpisów |
| S2 | Nav entry | `reading-desk/nav.ts`, `icons.tsx` `SlidersIcon` | label „Ustawienia” (kit nav), route `/settings`, after „Źródła”; lucide sliders-horizontal icon |
| S3 | Filters control and copy | `filters-form.tsx` | two number fields, labels above, hints „Od 1 do 3600. Krótsze filmy są pomijane.” / „Od 1 do 60. Starsze materiały są pomijane.”, „Zapisz filtry” |
| S4 | Model control and copy | `model-form.tsx` | `FilterSelect` „Model streszczeń”, ids as labels with „(domyślny)”, source line „Wybrany w portalu.” / „Wbudowany domyślny.”, note that chat and share keep their own model, „Zapisz model” |
| S5 | Prompt editor | `prompt-editor.tsx` | monospace `Textarea` (`min-h-editor` token, 15 rem), counter „n / 32000 znaków · niezapisane zmiany”, „Zapisz prompt”, „Przywróć domyślny” |
| S6 | Version list and restore | `version-list.tsx` | rows „Wersja n · date · zapisana / przywrócona z wersji m”, „aktywna”, „Przywróć”; over unsaved edits an inline „Niezapisane zmiany w edytorze zostaną zastąpione.” with „Przywróć mimo to” / „Anuluj” (the same for the default); empty: „Brak zapisanych wersji. Obowiązuje wbudowany prompt.” |
| S7 | Preview pane | `preview-pane.tsx` | pickers „Materiał do podglądu” (20 newest with text) and „Model podglądu”, „Podgląd” / „Zatrzymaj”, „Generowanie podglądu…”, result as two sections „Obecne streszczenie” / „Podgląd z nowym promptem” side by side at 1024 px and up, stacked below; no stored summary: „Ten materiał nie ma zapisanego streszczenia.”; no candidates: „Brak materiałów z gotowym tekstem. …” |
| S8 | Form messages | `copy.ts` | saved/refused/busy/failed sentences (`formText`), „Niedostępne: nie można odczytać zapisanych ustawień.” for a section whose store cannot be read |
| S9 | Preview refusals not in the chat copy | `copy.ts` `previewEndText` | `invalid` „Nie można uruchomić podglądu: sprawdź tekst promptu i model.”, `no_text` „Ten materiał nie ma tekstu do streszczenia.”, `unavailable` „Podgląd niedostępny: …”, done „Podgląd gotowy. Nic nie zostało zapisane.”; budget, run active, window, paused, disabled, auth reuse the chat sentences |
| S10 | Model labels | `settings-props.ts`, `model-form.tsx` | the closed list shows the model ids unchanged (no marketing names) |

# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-research` step (run `2026-11-22-signal`). `research.md` answers the seven research questions for
the **narrowed** scope (orchestrator accepted the split: shell + shared components, Przegląd, Materiały, item detail
+ chat, F2, E2E + docs; Źródła/Ustawienia/prompts → next change `signal-portal-settings`). The next agent must not
get wrong: the queue sentence on `/`, every `items.spec.ts` constraint (first `<a>` in an `article` is the item link,
no extra `h2`/`role=status` in `main`) and every asserted name stay; stale `ui-literals` `EXCEPTIONS` fail the test.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal`, cut from `main` at `b9bfae7` |
| commits | 2 on top of `b9bfae7`: `docs(signal-portal): change identity (autonomous run)`, `docs(signal-portal): research` |
| pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | no `plan.md` yet |
| working tree | clean after the commit (`designs/` excluded via `.git/info/exclude`, `.claude/` ignored) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/signal-portal/research.md` | research: missing tokens (radius-sm 6 px, `--shadow-dialog`, breakpoints 540/800/1150, sidebar 224/190, nav-active, F2 `#6f6585` with contrast table), shell, dashboard composition + watch population check, items rows/thumbnails/filters/chips, detail + chat, responsive/a11y, ui-literals, 6-phase shape |
| `context/changes/signal-portal/change.md` | status `preparing`; new § „Scope after the split” (in scope + what `signal-portal-settings` inherits); autonomous decisions 10–14 (10 = orchestrator's split decision) |
| `context/changes/signal-portal/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| local gate | not run — docs-only step, no code changed; baseline per contract `b9bfae7` (unit 167 files / 3185 tests, e2e 90) inherited, unverified here |
| contrast of dark `--border-strong` candidates | computed (WCAG relative luminance) by a research sub-agent: `#655b77` 2.87 on `--surface`; `#6f6585` 3.35 / 3.58 / 3.47 / 3.05 on surface / background / sidebar / surface-raised |
| `metadata-guard.mjs inspect` + `mark-researched` | ok (`new` → `preparing`) |

No deliberate break (no test written).

## 4. Next command

`/10x-plan signal-portal`

## 5. Open

- Phase shape for the plan (research § Phase shape): P1 foundation + shell (impl), P2 pure helpers `itemsHref` /
  `activeFilterChips` / `youtubeThumbnailUrl` / watch-block plural (tdd), P3 Przegląd (impl, `WatchFeature`), P4
  Materiały (impl, `ItemThumb`, `FilterToggle` client, `FilterChips`), P5 detail + chat (impl), P6 E2E + docs (e2e).
- Open questions for the plan: copy for 0 watch items (DESIGN-GAP), chips at every width vs ≤540 only, optional skip
  link, thumbnail failure look and `#6f6585` at the visual gate (owner veto).
- DESIGN-GAPs: production-only „Ręczny przebieg”/„Zużycie Claude” panels; processing-state filter options (read-model
  change, out of scope); zero-count overview copy.
- Follow-ups taken/left: `change.md` § Open follow-ups; O1 (`src/app/landing/product-preview.tsx` `ProductPreview`
  tablist) left; item-browse #11 already fixed (`src/app/dashboard/run-summary.tsx` `KINDS`).
- `[human]` still open from signal-landing: `context/foundation/autonomous-run.md` § 6 names the 2026-11-14 board.
- Shared components restyled here (`Card`, `Button`, `Input`, `SourceRow`, `ConfirmDelete`) change `/sources` and
  `/settings` by inheritance — the visual gate should glance at both.

## 6. Autonomous decisions

1. Scope narrowed per the orchestrator's split decision (recorded in `change.md` decision 10 as the orchestrator's).
   Would change: orchestrator/owner merging the two changes.
2. Radius: remap only `--radius-sm` → 6 px (0 uses), not `--radius-lg` → 16 (would move a settings file). Would change:
   the settings change wanting the full scale.
3. O4 via a plain `<a href="/login">` in `LandingHeader` (precedent `src/app/global-error.tsx`). Would change: a
   smoke or spec requiring client navigation there.
4. ≤540 toggle = client leaf collapsing only after hydration; rejected `<details>`. Would change: owner accepting
   no-JS-collapsed filters.
5. Thumbnail fallback with no client code (image over the icon box, `alt=""`). Would change: the visual gate showing a
   broken-image glyph.
6. F2 proposal `#6f6585` (clears 3:1 on all four dark surfaces); rejected `#685e7a` (3.00 on surface only). Would
   change: owner veto at the visual gate.
7. Research fan-out: three read-only sub-agents (tokens/shell, dashboard + E2E, items/detail/chat); no question was
   asked (contract rule 1).

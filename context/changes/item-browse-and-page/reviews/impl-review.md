<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Item browse and page (M-2 S-03)

- **Plan**: context/changes/item-browse-and-page/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-14
- **Verdict**: APPROVED (after the fixes in `e2bae37`)
- **Findings**: 0 critical, 3 warnings (all fixed), 6 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS (after F1, F2) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F3 fixed; F5 observation) |
| Success Criteria | PASS |

## Verification re-run by the reviewer (sandbox disabled, ports 3100–3103 free before and after)

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | before fixes 79 files / 1737 tests (as reported); after fixes 79 / 1738. Baseline 73 / 1686 → +6 files, +52 tests (+51 from the phases, +1 `readyEntryVerdict` case) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test`, cold | 20 passed before fixes and 20 passed after (baseline 11 → +9: p3 list and seed checks, p4 verdict-submit, p5/p6 list, item page, anon, boundary) |
| `validate-rule-files.sh` | PASS (21 files, 222 paths) |

Deliberate breaks re-executed (one at a time, each restored and confirmed with `cmp`):

1. **Handoff break A** (`itemVerdict` returns `skip` for a held item): `items-browse-matches-engine: each filter narrows …` red, `Expected value: "e2eVidTrWait"`, `Received array: ["e2eVidFailed1", "e2eVidNoCap01"]`; dashboard specs stayed green (the dashboard counts held items without `itemVerdict`). The phase-6 spec does not survive its named break.
2. **Phase-2 tdd RED** (`itemIdFromParam` returns the decoded value unchecked): `expected '../x' to be null` (the assertion the phase-2 RED evidence names) plus `item-route.test.ts` `expected 'pass' to be 'missing'`.
3. **Row 1.1 by mutation**: `classifyPost` exhausted post with `cause: "summary"` → `classifies every post branch with its cause` red; `labelFor` falling back to `""` → `expected '' to be 'UC9'`; `readyEntryVerdict` without the no-transcript branch → `expected 'skim' to be 'none'`.
4. **F1 fix**: form `key` removed → `toHaveValue("")` red, `Received: "none"`.
5. **F2 fix**: header always passed through → `expected … to contain "Nie ma takiej strony"` red (the body held „Nie ma takiego materiału”).

**`DigestStore.eligible` parity (production Friday digest)**: read by hand. The two branch chains moved unchanged into `classifyVideo`/`classifyPost`. The only computed change is that the per-row `youngNoCaptions` statement (`julianday(?) > julianday(?)`) became the column `(julianday(i.published_at) > julianday(@cutoff)) AS ncYoung`, which compares the same values. A NULL from an unparseable date stays "not young" in both. Post-then-video order, held reasons and `oldestHeld` are the same. On top of the committed parity case I ran a throw-away differential test: the `main` version of `digests.ts` (copied from `git show main:src/core/db/digests.ts`) against the branch on 15 random databases of 120 items each. It covered every filter status, every transcript status with 0–4 attempts, valid, invalid and absent summaries, 0–4 failures, posts with and without text, timestamps on the 48 h boundary (non-`Z`, space-separated, fractional, garbage), three `now` values, and a claim followed by a later `now`. `eligible` gave deep-equal results in every case. Both temporary files were deleted and nothing was committed. **No difference.**

## Findings

### F1 — „Wyczyść filtry” left the filter form stale

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/items/filters.tsx `Filters`
- **Detail**: The clear link is a `next/link` soft navigation. React keeps the same `<form>`, and `defaultValue` applies only on mount. The list therefore cleared while the selects kept their last value (e.g. „Bez werdyktu”), and the next „Filtruj” re-applied the old filters. Phase 6 had worked around it with a fresh `page.goto`.
- **Fix**: `key={JSON.stringify(query)}` on the form (a remount on every query change; paging keeps the same filters, so it does not remount). The spec now asserts that `Werdykt` is `""` and the search field is empty after clearing, and the workaround `goto` is gone. Break 4 is red.
- **Decision**: FIXED — e2bae37

### F2 — a client-sent `x-ai-digest-item-missing` header reached the not-found UI

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/proxy.ts `proxy` (`NextResponse.next()` paths)
- **Detail**: The proxy reads only the session cookie, but it forwarded every incoming header, so a signed-in client could make any unknown path show the item 404 copy. The effect was cosmetic: no data, no oracle, and anonymous requests are redirected before rendering.
- **Fix**: A new `pass(request)` helper drops the header on every pass-through except the rewrite target `ITEM_MISSING_PATH`. `item-page.spec.ts` sends the header to `/no-such-page` and expects 404 with „Nie ma takiej strony”. Break 5 is red.
- **Decision**: FIXED — e2bae37

### F3 — second copy of the ready-entry verdict rule

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/status/dashboard.ts `readEngineStatus`; tests/e2e/support/engine-expected.ts
- **Detail**: Phase 1 removed the copied counting loop (S-02 follow-up #7). However, the same `itemVerdict({kind:"ready", section, cause: …}, …)` lambda stayed in both places, so the E2E expectation copied the dashboard's rule instead of checking it. The phase-5 seam sweep missed it.
- **Fix**: `readyEntryVerdict(r, summaryOf)` in `src/core/status/verdict.ts`, used by both, with a unit case (break 3, red). The behaviour is equivalent and the dashboard E2E is green.
- **Decision**: FIXED — e2bae37

### F4 — row 1.1 (phase-1 cases never seen red first)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md row 1.1
- **Detail**: The classifier, verdict and label cases were written together with the code. The substance of the row is now proven: parity against `main` by the differential run, and each case family red under a mutation (break 3). The order cannot be redone after the fact. The row is ticked with that annotation, and the plan's `Driver: impl` for phase 1 is unchanged.
- **Decision**: ACCEPTED — ticked with evidence, e2bae37

### F5 — duplicated copy strings and an unreachable sentence

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/items/filters.tsx, src/components/ui/verdict-badge.tsx `verdicts`, src/app/items/page.tsx `weekHeading`; src/app/items/[id]/item-detail.tsx `transcriptSentence`
- **Detail**: The verdict labels and „Jeszcze nie w digeście” are each written in two or three places. The `blocked`/`error` sentence „Pobieranie zostanie ponowione.” cannot render, because those items are `waiting` and show „W kolejce”.
- **Fix**: Follow-ups #6 and #7 (Trigger: the row 5.9 copy decision or the next change to the file).
- **Decision**: FOLLOW-UP

### F6 — page-level `notFound()` answers 200

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/app/items/[id]/page.tsx `Detail`
- **Detail**: This is documented Next 16 behaviour under Cache Components (plan Key Discoveries). The proxy answers 404 for every unknown or malformed id of a signed-in request (E2E proves `doesNotExist1`, `%2E%2E%2Fx`, `%E0%A4%A`). The page fallback is reached only when an item vanishes between the proxy check and the render, or when the engine was busy in the proxy and answered `not_found` afterwards. The body carries `noindex` and no data. Recorded for the `[human]` row 5.10 (f).
- **Decision**: ACCEPTED

### F7 — access control, read side and the id param hold

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/proxy.ts; src/app/items/page.tsx, [id]/page.tsx; src/core/status/items.ts; src/core/status/item-query.ts `itemIdFromParam`
- **Detail**: The proxy runs `itemExists` only when `signedIn`. An anonymous request to `/items/<any>` gets the same 307 to `/login?next=…` and never touches the database, so existing and missing ids look the same (`items.anon.spec.ts`). `next=` goes through `safeNextPath`, which is unchanged from S-01. The id is decoded and checked against `^[A-Za-z0-9_-]{1,64}$` (traversal, `%2F` and bad escapes are refused), and the route regex takes one segment, so the two-segment rewrite target cannot loop. Both pages call `connection()` and then `requireSession()` before any read. `ai-digest.db` is read only through `readOnlyHandle`/`withReadPass` (synchronous passes, a failed open is not cached), with no `openDatabase` and no SQL in `src/app`. The stores' constructors prepare INSERT statements on the read-only handle but never run them. There is no `"use client"` and no `dangerouslySetInnerHTML`. Post URLs are stored only through `safePostLink` (http/https), so no `javascript:` href is possible.
- **Decision**: NONE NEEDED

### F8 — minor items

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/status/items.ts `yamlSources`, `classify`; src/core/status/item-route.ts; AGENTS.md
- **Detail**: `yamlSources` swallows an unreadable `sources.yaml` without a log line (follow-up #8). `classify` has a redundant spread. `item-route.ts` had an orphaned JSDoc and a comment claiming that the rewrite meets the proxy again; both were corrected in e2bae37. AGENTS.md `status/` now lists the new modules (e2bae37). The plan's literal grep `SELECT|prepare\(` under `src/core/status` hits test files only (`items.fixture.ts`, `*.test.ts`), with no product SQL.
- **Decision**: FIXED (comments, AGENTS.md) / FOLLOW-UP (#8)

### F9 — Scope extras

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: src/core/status/item-route.ts, src/app/items/item-not-found.tsx, src/components/reading-desk/icons.tsx, src/core/status/items.fixture.ts, src/core/status/format.ts
- **Detail**: These files are not in the plan's file lists but serve planned contracts: the proxy decision unit (it replaces the planned `src/proxy.ts` test; `item-route.test.ts` plus the E2E 404 status), the shared 404 copy, the kit fallback icons, the vitest seed and the date and week formatters. `dashboard.test.ts` was not extended in P1; the dashboard E2E and the parity case cover the counts.
- **Decision**: ACCEPTED

## Reviewer rows

Ticked `— e2bae37`: 1.6 (`eligible` is only `place()`; the classifiers are pure, without Next or SQL; `channel-label.ts` has no `import.meta`), 2.8 (one synchronous pass, failures not cached, no Next import under `src/core`, the fold never reads `t.text`/`p.text`), 3.7 (no client component, `requireSession` first, no raw hex, kit tokens, kit grid `80px minmax(0,1fr)`), 4.5 (GET form, the params `q`/`source`/`verdict`/`week`/`tag`/`page`, works without JS, visible labels), 5.12 (no client component, `requireSession` first, no hex, `text-small` = 14 px and no `text-xs`, `h-11`/`min-h-11`, `rel="noopener noreferrer"`), 6.5 (role/label locators, the `details` element located by tag, state waits, no sleeps, expected values from `readItemList` plus independent anchors, no test-only product path), and 1.1 (F4).
Left open: 6.6 `[reviewer]` (CI at ship, needs the PR head's `ci-local` logs), `[visual]` 5.8, `[human]` 5.9–5.11 and 6.7.

MERGE: CLEAR — no open CRITICAL, all three warnings fixed in e2bae37 with breaks proven red, every suite green on the re-run (vitest 79/1738, e2e 20), and `eligible` output equal to `main`'s.

<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Item browse and page (M-2 S-03)

- **Plan**: context/changes/item-browse-and-page/plan.md
- **Mode**: Deep (claims checked in code and the installed Next 16 docs by the reviewer directly; no sub-agent)
- **Date**: 2026-11-13
- **Verdict**: REVISE → SOUND after the in-plan fixes below
- **Findings**: 2 critical, 2 warnings, 4 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | FAIL → PASS (F1 fixed) |
| Lean Execution | PASS |
| Architectural Fitness | WARNING → PASS (F3, F4 fixed) |
| Blind Spots | PASS (observations only) |
| Plan Completeness | FAIL → PASS (F2, F5 fixed) |

## Grounding

Grounding: 7/7 paths ✓ (`src/core/db/digests.ts`, `post-texts.ts`, `read-only.ts`, `src/core/summarise/input.ts`,
`blog-label.ts`, `src/app/dashboard/engine-state.tsx`, `src/components/reading-desk/primitives.tsx`), symbols ✓
(`eligible`, `validate`, `youngNoCaptions`, `CandidateRow`, `PostCandidateRow`, `PostTextStore.insert` only,
`readOnlyHandle`, `withReadPass`, `channelLabels`/`labelFor` beside module-level `import.meta.url`, `postId` =
`post-<hex16>`, `hasSession` reading `portal.db` from `src/proxy.ts`), brief↔plan ✓ (brief synced with F1/F2).
Progress↔Phase: 6/8/7/5/12/7 criteria bullets = Progress rows; one `## Progress`.
CI citation (row 6.6) re-observed with the sandbox disabled: `scripts/ci-local.sh --log
cb377f6cba6c6f7a3cd0fc24501b2b27938c8f96 gate` → `Test Files  73 passed (73)` (ANSI-coloured; the row's regex
`Test Files .*passed` matches), `✓ Compiled successfully in 4.2s`; `image` → `PASS: portal reads the idle engine
database read-only (user_version 8, write refused)` and last line `ALL PASSED`.

## Findings

### F1 — Variant A (page-level 404 before Suspense) is ruled out by the Next 16 docs

- **Severity**: ❌ CRITICAL
- **Impact**: 🔬 HIGH — architectural stakes; think carefully before deciding
- **Dimension**: End-State Alignment
- **Location**: Phase 5 § 404 placement; Critical Implementation Details; P5/P6 deliberate breaks
- **Detail**: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/loading.md` § Status codes:
  "With Cache Components, an interrupt can preserve its status when it runs during prerendering … A request-time check
  inside the page runs after the shell is sent, even when the shell is empty and the route sets `instant = false`, so
  the status remains `200`." The existence check needs the session cookie and a DB read, both request-time, so variant
  A can never give 404 (`next.config.ts` has `cacheComponents: true`); the plan would spend P5 trying it and fall to
  B (200), weakening the end state. The same section names the supported path: "For a `404`, you can check the slug
  in Proxy, then rewrite it to a not-found route or return a `404` response. Keep Proxy checks fast." `src/proxy.ts`
  already runs on Node and reads SQLite per request (`hasSession`), so one indexed engine lookup there fits the
  existing pattern. `generateStaticParams` does not apply (ids are runtime data behind a session). A Route Handler
  cannot render the page.
- **Fix (applied)**: variant C — P2 adds `itemExists(env, id, now) → yes|no|unknown` (core, tdd); P5 wires it into
  `src/proxy.ts` for signed-in `/items/<one segment>` only (malformed or `no` → 404 with the not-found UI via
  rewrite; `yes`/`unknown` → next, so busy/unavailable never become 404; anonymous requests keep the login redirect,
  no existence oracle); the page keeps `notFound()` inside Suspense as a safety net. Variant B stays as the recorded
  fallback with `[human]` 5.10 (f). Scope line "No change to `src/proxy.ts`" narrowed; owner-login-link follow-up #7
  (trigger: next change to `src/proxy.ts`) now rides along — it looks already done on `5427696`, so P5 confirms and
  closes it. Probe and deliberate breaks rewritten (P5 rows 5.2/5.4, P6 row 6.2).
- **Decision**: FIXED

### F2 — Phase 1 `Driver: tdd` is wrong for an extraction

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 1 Driver line
- **Detail**: P1 moves behaviour that already exists (`DigestStore.eligible` branch chains, the
  `readEngineStatus` counting loop, `channelLabels`). The `/10x-tdd` gate stops when the phase's behaviour already
  exists ("nie pisz testów retrospektywnie"); the parity test is a characterisation test that is green first by
  design, not a red that leads code.
- **Fix (applied)**: `Driver: impl` with the reason; criterion 1.1 renamed "Parity first" (written and green on the
  unmodified code before the move); Autonomous decision 1 and the brief updated.
- **Decision**: FIXED

### F3 — Classifier output cannot tell „summary failed” from a terminal transcript

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 § Tests contract / § Classifiers; Phase 2 `ItemView.state`
- **Detail**: In `eligible` an `ok` transcript with summary failures at `ATTEMPT_LIMIT` and an `unavailable`/old
  `no_captions`/exhausted `blocked` transcript all push `section: "no_transcript"`; a post with text and exhausted
  summary pushes `section: "post"`. The list (`summary_failed` row variant) and detail („Limit prób wyczerpany”, „Nie
  udało się podsumować”) need the cause, so P2 would re-derive it — a second copy of the rule the slice exists to
  remove.
- **Fix (applied)**: `ready` carries `cause: "summary" | "transcript" | "summary_failed"`; `eligible` ignores it, so
  parity holds.
- **Decision**: FIXED

### F4 — `classifyVideo(row, now)` contradicts "take the SQL `young` boolean"

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details › Classifier parity vs Phase 1 § Classifiers contract
- **Detail**: Today `young` is `julianday(published_at) > julianday(cutoff)` (`youngNoCaptions`). A JS
  `Date.parse` re-implementation differs for non-`Z` strings (V8 reads `YYYY-MM-DD HH:MM:SS` as local time;
  `julianday` as UTC) — a silent drift in the engine's Friday digest.
- **Fix (applied)**: `ncYoung` computed in the candidate SQL (same expression, same cutoff) in both `digests.ts` and
  `item-browse.ts`; `classifyVideo(row)` takes no `now`.
- **Decision**: FIXED

### F5 — P3 break targets `tests/e2e/seed.spec.ts`, which P3 does not list

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Plan Completeness
- **Location**: Phase 3 § E2E seed extension
- **Fix (applied)**: file added to P3's list.
- **Decision**: FIXED

### F6 — (c) Text filter without transcripts vs FR-003 „tekst”

- **Severity**: 💬 OBSERVATION
- **Impact**: 🔎 MEDIUM
- **Dimension**: Blind Spots
- **Location**: Autonomous decision 3
- **Detail**: FR-003 says „tekst”, not full text; the decision is defensible and named in `[human]` 5.10 (a) with a
  follow-up trigger. Note for the owner: at one year's scale (2 000 items) research measured transcript `LIKE` at
  71 ms (ASCII fold); the deferral rests on 5× scale (0.4–1.3 s) and Polish folding. Not overturned.
- **Decision**: ACCEPTED (owner row 5.10 a)

### F7 — (d) Seed `source_id` change is safe for S-02's dashboard specs

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Blind Spots
- **Detail**: `readEngineStatus` never reads `items.source_id`; `source_health` is keyed by the `sources.yaml` key
  (`SEED_SOURCES.*`), unchanged. New unclaimed seed items move the counts, but
  `run-and-source-status.spec.ts` compares against `engineExpected()` (recomputed), not literals; claimed items leave
  `eligible`. P3's full-e2e gate proves it.
- **Decision**: ACCEPTED

### F8 — (e) Phase sizing

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW
- **Dimension**: Lean Execution
- **Detail**: P3: 3 new components (`VerdictBadge`, `TagChip`, `ItemRow`) + page + `nav.ts` + `engine-state` move +
  seed — at the upper bound but one agent's work. P4: `Input`, `FilterSelect`, filters, pager — ~3–4 small server
  components. P5: page, `item-detail`, `not-found` + proxy wiring + seam sweep; F1 put `itemExists` in P2 so P5 only
  wires it. No split needed.
- **Decision**: ACCEPTED

## Checks requested by the step

- Every phase has `Full e2e in phase gate:` — P1 yes (dashboard counts rewired), P2 no (core only), P3–P6 yes: right.
- Driver lines: P1 tdd → impl (F2); P2 tdd (new code, red-first possible); P3–P5 impl; P6 e2e after P5's seam sweep: right.
- (b) Parity: populated DB with one item per branch, full `eligible(now)` output asserted, green on old code first;
  deliberate break must fail through `eligible` — kept; F3/F4 keep `eligible`'s output byte-identical.
- Follow-ups with `Trigger:` naming S-03/item-browse-and-page: run-and-source-status #7 (in, P1); owner-login-link #7
  (now in via the proxy change, F1); the rest are M-1 `S-03` ids (video-transcripts), out — justified in `change.md`.

VERDICT: PROCEED — approach sound; the two CRITICALs (impossible page-level 404 under cacheComponents → proxy check; P1 driver) and two WARNINGs were fixed in plan.md.

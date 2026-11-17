<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: filters-prompts-model (S-07)

- **Plan**: context/changes/filters-prompts-model/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-17
- **Verdict**: APPROVED (after the fixes in `c59d6bb`; NEEDS ATTENTION before them)
- **Findings**: 0 critical, 4 warnings, 6 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

The only plan item not done is the `[visual]` gate (row 6.4, `reviews/visual-review.md`). It belongs to the next step.

## Suites re-run in this step (baseline `31add89`: 117 files / 2560 tests, e2e 55)

| Suite | Result |
|---|---|
| `pnpm lint && pnpm format:check` | green (twice) |
| `next typegen` + `tsc --noEmit` | green (twice) |
| Vitest, before the fixes | 132 files / 2697 passed: +15 files, +137 tests. The baseline's 2 skipped run here (`it.skipIf(getuid()===0)` in `paths.test.ts` and `db/probe.test.ts`: the baseline ran as root, this run does not), so 2560 + 137 = 2697 |
| Vitest, after the fixes | 132 files / 2700 passed: +3 cases, two in `preview.test.ts` and one in `run-settings.test.ts` |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | green (twice) |
| Full `pnpm exec playwright test` | 60 passed (55 + 5 new), twice; ports 3100, 3102 and 3103 free afterwards |
| shellcheck over the ops/scripts list | clean, no output |
| `install-ops.test.sh` container | `PASS: systemd units installed and verified`, `ALL PASSED` |
| `docker build` + `scripts/image-smoke.sh ai-digest:local` | `PASS: portal image carries the settings track`, `PASS: backup in the image: settings.db snapshotted when present`, `ALL PASSED` |
| `validate-rule-files.sh` | PASS (24 files, 281 paths) |

## Deliberate breaks re-executed (each restored from a backup copy; tree verified)

| Area | Break | Result |
|---|---|---|
| Store | `readHandle` without `existsSync` | 4 red: the store's absent case and the preview "no file" cases |
| Engine fallback | the `try` around `handle(path)` removed in `readSettingsState` | 3 red: two `effective.test.ts` cases (too_new, unreadable) and run-summarise "an unreadable store does not stop the batch" |
| Preview guard | `runAvailability` refusal moved after `beginPreview` | red: "refuses … without creating settings.db" |
| `preview.ts` itself | `setPause` dropped on a rejected limit | red: "a rejected limit writes the chat pause" |
| `preview.ts` itself | an agent throw mapped to `stopped` instead of `failed/query_failed` | **survived** (whole settings suite green), F3. Red after the new case |
| `preview.ts` itself | the request-signal listener dropped | red after the new disconnect case (no case covered it before) |
| Page module graph | `import "../../core/settings/preview"` in `actions.ts` | red: `settings-imports.test.ts` |
| E2E rule | `restorePromptVersion` takes the newest version | red: `settings-prompt-versions` (`toHaveValue`, 1 failed, 1 did not run, 39 passed) |
| F4 fix | the old `settings show` code with the new case | red: "a stored model off the allow-list shows the image model" |

**TDD judgement (Phase 3, handoff §6.1 "RED by a stub").** The tests pin the contract the plan names:
- refusals create no file;
- one query call;
- the done frame carries the candidate and the stored summary;
- limit pause;
- Stop;
- fixed journal words.

Two real breaks of `preview.ts` turned red. Error edges were not pinned: an agent throw and a disconnect survived. Both now have cases. The rest are follow-up #10.

**E2E (phase 6).** Every spec turned red on its named break: three in the Phase 6 handoff, one again here. `settings-gate` also carries a 401 that the proxy alone would answer. That is defence in depth, and `route.test.ts` pins the route's own check (F10).

## Findings

### F1 — Runbook § 13 said filters are lost on rollback

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: deploy/README.md § 13, paragraph „Cofnięcie a ustawienia”
- **Detail**: The paragraph claimed "poprzedni obraz czyta `root/sources.yaml`". The rollback target `31add89` already has `resolveSources` (`git show 31add89:src/core/paths.ts`) and reads `data/sources.yaml`. The plan says filters stay "as last saved".
- **Fix**: Reworded: filters stay as last saved; the S-06 rule applies only to a pre-S-06 image.
- **Decision**: FIXED — c59d6bb

### F2 — Journal and installer words in the docs did not match the code

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md Settings bullet; deploy/README.md § 15 „Ustawienia (filters-prompts-model, S-07)”, § 16 „Strona `/settings` (S-07)”
- **Detail**: Three mismatches:
  - AGENTS.md said `refused` carries `reason=` only, but the route's own refusal logs `reason=bad_request cause=bad_type|too_large|bad_body` (`route.ts` `refused`).
  - § 15 left out `limit_type=`/`until=`/`cause=`, and it listed `ai-digest-pull.sh` in the installer's `changed:` output. `install-ops.sh` never touches that script.
  - The fail-closed effect of a faulty `settings.db` on chat and share (`guards.ts` budget sum) was only in the plan and in follow-up #9.
- **Fix**: Corrected the word lists and the `changed:` line. Added one § 16 sentence on the chat/share effect and where the cause shows (`/settings` „niedostępne”, `settings=` header).
- **Decision**: FIXED — c59d6bb

### F3 — Preview error edges not pinned by tests

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Success Criteria
- **Location**: src/core/settings/preview.test.ts; src/core/settings/preview.ts `execute`
- **Detail**: Two paths could break with every test green: an agent throw (the `catch` gives `query_failed`) and a client disconnect (`onSignal`). One re-executed break proved it. Still unpinned:
  - the deadline and `TURN_MAX_MS` causes;
  - the `FALLBACK_PAUSE_MS` limit fallback;
  - `limitWarning` words;
  - a `beginPreview` failure;
  - a throwing `emit`;
  - `previews.status` for done and paused;
  - the refusal journal lines;
  - the guard order when two refusals hold at once.
- **Fix**: Added "an agent that throws ends failed with cause query_failed and a failed row" and "a client disconnect … stopped with cause disconnected". Each asserts the row status and the journal line, and each was red on its break. The rest go to follow-up #10.
  - Strength: The two paths most likely to regress (adapter crash, browser tab closed) are now pinned.
  - Tradeoff: The timer and deadline cases need fake timers. Left for the next edit.
  - Confidence: HIGH — both breaks red, both green restored.
  - Blind spot: The guard order with several refusals is pinned only for chat (`guards.test.ts`), not through the preview.
- **Decision**: FIXED (partly) + follow-up #10

### F4 — `settings show` disagreed with `summarise` on an off-list stored model

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/run-settings.ts `runSettings` case `show`
- **Detail**: `show` printed the stored id with `source=data` and hard-coded `"claude-sonnet-5-5"` as the fallback. `effectiveSummariseConfig` falls back to `SUMMARY_MODEL`/`image` for an id off the allow-list, so the emergency CLI misreported what the night would use.
- **Fix**: The model line now comes from `effectiveSummariseConfig(env)`. A new case sets `claude-retired-1` in the store and expects `model=claude-sonnet-5-5 source=image`; it was red on the old code.
- **Decision**: FIXED — c59d6bb

### F5 — Prompt save is three transactions, not one

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/settings/operations.ts `savePromptVersion`, `restorePromptVersion`
- **Detail**: `insertVersion`, `setActive` and `pruneVersions` are separate short writes. A fault between them leaves an inactive extra version and answers `failed`. This is benign: the cap prunes it and the active pointer is never wrong.
- **Fix**: One store helper in one `db.transaction`.
- **Decision**: DEFERRED — follow-up #11

### F6 — Duplicated rules and a wider chat adapter surface

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/settings/preview.ts `invalid`; src/core/settings/operations.ts; src/core/db/settings.ts `STALE_GRACE_MS`; src/core/chat/agent.ts exports
- **Detail**: Four duplications:
  - `invalid()` repeats the empty, too_long and NUL rules of `savePromptVersion`.
  - sha256 is computed in two places.
  - `STALE_GRACE_MS` copies `DEADLINE_GRACE_MS` by comment only.
  - Ten `chat/agent.ts` internals were exported for `preview-agent.ts`, which the plan does not list. Behaviour is unchanged.
- **Fix**: One shared `promptTextRefusal` and hash helper; import the grace constant.
- **Decision**: DEFERRED — follow-up #12

### F7 — `settings_db=` word reused for a sources-file fault

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/settings/settings-props.ts
- **Detail**: A sources-file fault logs `settings_db=sources` and a missing image prompt logs `settings_db=default_prompt`. Other pages use `sources=`. The docs describe it as it is, so nothing contradicts.
- **Fix**: Rename on the next edit of the word list.
- **Decision**: DEFERRED — follow-up #13

### F8 — DESIGN-GAP S10 row named a file without the comment

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/changes/filters-prompts-model/change.md `## DESIGN-GAP S-07`, row S10
- **Detail**: The row named `settings-props.ts`, which carries no DESIGN-GAP comment; only `model-form.tsx` has one. Every other row matches its code comment.
- **Fix**: Row now names `model-form.tsx` only.
- **Decision**: FIXED (this commit)

### F9 — Preview imports a writer-capable summaries store

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/settings/preview.ts `readPreviewInput`
- **Detail**: `createSummaryStore(db)` has writer methods, but it runs on a `readOnlyHandle` and only `findInput`/`get` are called. Three things prove nothing is written:
  - the unit case "no summary written" (rows compared byte for byte);
  - the Phase 6 E2E break 2;
  - SQLite itself, which refuses a write on that handle.

  Row 3.5 is ticked on that basis.
- **Fix**: none needed; a read-only store view would make it structural.
- **Decision**: ACCEPTED

### F10 — Anonymous 401 spec also satisfied by the proxy; engine opens settings.db read-write

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: tests/e2e/settings.anon.spec.ts; src/core/db/settings.ts `readSettingsState`
- **Detail**: Two points:
  - The proxy answers 401 for every `/api/*` without a session, so the spec passes even without the route's `hasSession`. `route.test.ts` pins the route check, so this is defence in depth.
  - The engine reads the store through `openDatabase` (migrating) by plan design. A transient fault gives the image defaults for that night, and it is visible only as `settings=unreadable` in the header (plan decision 4, no alarm).
- **Fix**: none.
- **Decision**: ACCEPTED

## Security and safety checklist (the step prompt's list)

- Session first: every Server Action in `src/app/settings/actions.ts` calls `requireSession()` as its first statement; the preview route checks `hasSession` before the content type and the body; `page.tsx` calls `requireSession`; `/settings` is not in the proxy's `OPEN_PATHS`. PASS
- No client component imports `src/core` (traced to the `"use server"` boundary). PASS
- No `import.meta` prompt reader (`summarise/input.ts`, `settings/preview.ts`, `chat/turn.ts`, `chat/share.ts`) is reachable from the page, the actions or the client leaves. The module-graph test is red on a break. PASS
- Journal lines carry fixed words, plus `describeDbError` name and code. No prompt text, item id or secret; asserted in `preview.test.ts`. PASS
- The 32 000 cap, the non-empty rule and the NUL rule are enforced in `savePromptVersion` and in `preview.ts` `invalid`, not only in the UI. PASS
- Model ids come from the closed `SUMMARY_MODELS`; `isSummaryModel` is checked in `setModel`, the preview and `effectiveSummariseConfig`. PASS
- The preview never writes a summary and answers a limit once (`calls === 1`). PASS
- A broken or newer `settings.db` never breaks the nightly summarise: fallback, `settings=too_new|unreadable`, exit unchanged (break B red). Its fail-closed effect on chat and share is now in runbook § 16 (F2). PASS
- The filters schema is unchanged (`src/core/config/sources.ts` not in the diff), so the previous image reads `data/sources.yaml`. PASS
- Backup includes `settings.db` only when the file is present, so the current server wrapper stays green until the first save; image smoke shows both cases. PASS
- No hook bypass: no `.claude/` in the diff, no `--no-verify`, no `eslint-disable`, `@ts-ignore` or `@ts-expect-error` added. PASS

## Manual rows

- Ticked here: 1.4, 2.5, 3.5, 4.4, 5.4, 6.3.
- Left open for the ship step: 2.6 `[reviewer] (CI at ship)`. It names the `image` job log line `PASS: backup in the image: settings.db snapshotted when present` + `ALL PASSED`, and the `ops-check` log line `PASS: systemd units installed and verified` + `ALL PASSED`. Both were observed locally here.
- Open: `[visual]` 6.4.
- Open: `[human]` 2.7, 3.6, 6.5 and 6.6.

MERGE: CLEAR — no open CRITICAL, every automated criterion met and re-run green (Vitest +140 over baseline, E2E 55+5, image smoke and installer ALL PASSED), four warnings fixed in c59d6bb or deferred with Trigger lines; [visual] and [human] rows stay open by design.

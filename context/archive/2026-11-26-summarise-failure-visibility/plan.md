# summarise-failure-visibility Implementation Plan

## Overview

First (and only) change of run `2026-11-26-summarise-failures`, non-roadmap, change `fix:summarise-failure-visibility`,
branch `feat/summarise-failure-visibility` from `main` at `b2d50f7`. Source: the closing observability audit
`context/audits/observability/2026-11-26_verdict-assignment-summarise-failures-digest-mail.md` (static, `eb42cc2`).

Closes the HIGH findings OB-316 (verdict counts on the `summarise:` summary line, a verdict-skew alarm), OB-324 (auth
words and a retired model classified as item failures), OB-325 (a stopping streak already spent attempts), OB-335
(an invalid stored summary is never reclaimed; the Friday exit 1 repeats weekly), OB-336 (unreadable claimed rows
skipped without an id), plus the cheap same-file findings OB-317, OB-327, OB-328, OB-331, OB-332, OB-334, OB-339,
OB-340 (build line), OB-341, the Friday part of OB-337 (`digest-skipped`), and the fired follow-ups listed in
`change.md` („in”). The theme: every summarise and digest failure, and a week whose videos all got one verdict, ends
up as a word on an engine line and, where it matters, as a reason on the existing daily or Friday alarm.

Binding rules applied: user-facing text (alarm sentences) is Polish and every new sentence is a DESIGN-GAP proposal
with a `[human]` row; every journal word the wrapper, `ad-ops-root` and `deploy/engine-line-fixtures.ts` parse keeps
its spelling unless the parser and its seam test change in the same phase (contract); never `summarise` against
`data/` or with `ANTHROPIC_API_KEY` (profile § 8; no live call is planned). `context/foundation/lessons.md` does not
exist (checked), so no lesson applies.

## Current State Analysis

From `research.md` (commit `94a451d`, code identical to `b2d50f7`), symbols re-read for this plan:

- `src/core/summarise/agent.ts` `attempt`: `AUTH_ERRORS` has 4 of the 13 `SDKAssistantMessageError` words of SDK
  `0.3.322`; on an `is_error` result environment = `!(terminal ∈ ITEM_TERMINAL_REASONS) && (status == null || status >=
  500)`, so `verification_required`, `cloud_credential_error`, `model_not_found` and `invalid_request` with a 4xx come
  out as `class=item` and spend attempts (OB-324). `issues[0]?.message` loses the path (OB-317); the `catch` prints
  `err.message` (OB-331); error results get no `tailSuffix()` (OB-334); `oneLine` keeps `"` and control characters
  inside `reason="…"` (follow-up `filters-prompts-model` #1/#3).
- `src/core/run-summarise.ts` `summariseOne` calls `store.recordFailure` for an item failure before the batch loop
  sees `streak` (OB-325); `databaseFailure` adds a „database write failed” entry to `pending` that `settle` later
  spends, also after a paid success whose `save` threw (OB-327); `stopped: authentication failure` carries no word
  (OB-332). `summaryLine` = `summarise: ok= failed= exhausted= uncounted= posts_deferred=` + `usageWords()` with no
  verdict counts (OB-316). With nothing waiting the run prints `No videos waiting for a summary` and **no** summary
  line.
- `src/core/pending-failures.ts` `createPendingFailures` (rule R) is shared with `src/core/run-transcripts.ts`.
- `src/core/db/summaries.ts` `waiting`/`waitingPosts` and `countExhausted`/`countPostsExhausted` filter
  `s.item_id IS NULL`; `get` parses the stored JSON unvalidated (a non-JSON row throws after a paid success).
  `summaries` has `verdict` (CHECK `watch|skim|skip`) and `created_at` (ISO, rewritten by the upsert); `items.kind` is
  `video|post`.
- `src/core/db/digests.ts` `classifyVideo`/`classifyPost` return `invalid` for any stored JSON failing
  `validateSummary`, whatever the attempts; `weekEntries` computes `summaryFailed` in SQL from `s.item_id IS NULL`.
- `src/core/digest/render.ts` `renderDigest` counts an unreadable entry in `counts[v]` (subject „warto obejrzeć”) and
  `verdictOf` falls back to `e.verdict ?? "skim"` without checking the word (OB-339, OB-341); `src/core/run-build-digest.ts`
  prints `item=<id> skipped reason=` only for `eligible.invalid` (OB-336); the `build-digest:` line has `posts=` but no
  verdicts (OB-340).
- `deploy/systemd/ai-digest-run.sh` `daily_alerts` returns at `((rc == 1)) || return 0` before the summarise greps,
  so an all-`skip` night (exit 0) reaches no grep; only `settings_alerts` runs before the gate. `friday_alerts`
  reads `send` only. `only_advisory_reasons` must equal `ADVISORY_REASONS` (`src/core/run-notify-failure.ts`; seam test
  in `deploy/systemd/ai-digest-run.test.ts`), and `runNotifyFailure` indexes `ADVISORY_SENTENCE[t]!`.

**Production volume (orchestrator input, read-only copy of the 2026-11-26 backup):** videos summarised per night
2026-11-13…25 = 2, 2, 0, 1, 2, 3, 2, 3, 0, 1, 3, 0 (max 3); posts 1–10 a night. Every 7-night window of that series
holds 11–14 video summaries. Research's „≥ 5 in ONE night” would never fire.

## Desired End State

- `summarise` prints, on every run that reaches the batch (the nothing-waiting run included), one summary line
  `summarise: ok= failed= exhausted= uncounted= posts_deferred= watch= skim= skip= post_watch= post_skim= post_skip=
  recent_watch= recent_skim= recent_skip= tokens= cost_usd= usage=` (the `recent_*` words are the stored video
  summaries of the last 168 h by verdict, `-` when the read fails).
- An auth word stops the batch with `stopped: authentication failure error=<word>`; a retired model, `invalid_request`
  and any unmapped status are environment (held, never spent in a stopped batch); `max_output_tokens` is item.
- A batch stopped by 3 failures in a row spends no attempt; item failures are counted at a natural end even without a
  pass; a write fault prints `record=failed` and is never spent as an attempt.
- An unclaimed invalid stored summary is re-summarised by the next nightly run; at 3 failed attempts it is claimed once
  under „⚠️ Bez transkryptu … — nie udało się streścić”, so the Friday exit 1 ends within 3 nights.
- Every skipped digest item prints `item=<id> skipped reason=…` (claimed ones with ` claimed=yes`); an unreadable entry
  no longer counts as „warto obejrzeć”; the `build-digest:` line carries `post_watch= post_skim= post_skip= unreadable=`.
- The daily run adds the advisory reasons `verdict-skew` (≥ 8 video summaries in the last 168 h, all one verdict) and
  `summarise-exhausted` (summary line `exhausted>0`); the Friday run adds `digest-skipped`.

### Key Discoveries:

- New words go **before** `usageWords()` on the summary line and **before** ` sources_failing=` on the build line:
  `AGENTS.md` documents both endings, and the wrapper greps never anchor on them.
- The header line also carries ` exhausted=<all-time>`; `summarise-exhausted` must match the summary line
  `^summarise: ok=[0-9]+ failed=[0-9]+ exhausted=[1-9]` or it alarms nightly (handoff warning).
- `verdict-skew` and `summarise-exhausted` must sit before the rc gate in `daily_alerts` (next to `settings_alerts`):
  an all-`skip` night exits 0.
- A second `createPendingFailures` instance for item entries keeps `pending-failures.ts` and transcripts untouched.
- An old-image summary line has no `recent_watch=` and must not alarm: the reinstall of `deploy/` and the image deploy
  happen at different times (runbook § 15).

## What We're NOT Doing

- No migration on any track. The by-id `weekEntries` „nie udało się streścić” suffix follow-up (needs a stored claim
  cause) stays carried; OB-319, OB-322, OB-329 stay out.
- No post verdict alarm: the shipped post prompt v2 gives all `skip` on the corpus by design (verdict-skim follow-up 5).
- No `run: mode=friday verdicts=` wrapper line (OB-340 second half), no `send-*` Friday tokens (rest of OB-337).
- OB-318, OB-320, OB-321, OB-323, OB-326, OB-330, OB-333, OB-338, OB-342…344, EF-4, digest language, draft-7
  `cliJsonSchema`, minimal SDK `env`, OB-9: later, as `change.md` says.
- No change to `src/core/chat/agent.ts` / `preview-agent.ts` `AUTH_ERRORS` (filed as a follow-up), no change to
  `pending-failures.ts` or `run-transcripts.ts`.
- No new UI, no new portal copy, no digest copy change: an invalid + exhausted item shows the existing
  „Podsumowanie nie powstało” / „ — nie udało się streścić” texts.
- No live Claude call (research § Live call).

## Implementation Approach

Five coarse phases, each one subsystem with its own unit suite, all test-led (`tdd`): every behaviour is absent and a
fake `query`, a temporary database or the wrapper stub harness can fail first. Order follows the data path: classifier
→ batch accounting and the summary line → the stores' reclaim → digest build/render → the wrapper and alarm mail that
read the new words. No phase renders UI or touches a route (Phase 3 changes what two portal readers return for one rare
state, with existing copy), so every phase says `Full e2e in phase gate: no`; impl-review and CI run the full suite.
Phase 5 carries all of `deploy/` (reinstall at ship), the docs and the seam sweep.

## Critical Implementation Details

- **Verdict-skew window (orchestrator input; `[human-review]`)**: the engine reads the window, the wrapper only
  compares numbers. New store method `recentVideoVerdicts(sinceIso: string): { watch: number; skim: number; skip:
  number }` = stored `summaries` rows joined to `items.kind = 'video'` with `created_at >= sinceIso`, grouped by the
  `verdict` column; `sinceIso = now − 168 h`. Read once when the summary line is printed (tonight's saves included);
  a throw prints `recent_watch=- recent_skim=- recent_skip=-` and never changes the exit code. Wrapper rule:
  `total = recent_watch + recent_skim + recent_skip`; alarm when `total >= VERDICT_SKEW_MIN` (8) and one of the three
  equals `total`. A row re-saved by a reclaim or `--force` moves into the window with its new `created_at` (intended:
  its verdict is the current one).
- **Item-hold rule (OB-325)**: item entries go to a second pending instance. `pass()` counts both instances; a stop
  (3 in a row, auth, limit) `drop()`s both (summed into `uncounted=`); natural end: environment `end(hadPass)`, item
  `end(true)`. `counted=age` (`STUCK_AFTER_MS`) applies to both classes before the hold. The single-id path counts an
  item failure at once (no batch, no streak) and never an environment one.
- **Write order (OB-327)**: print the per-item outcome line first, then write; a failed `recordFailure` or `save`
  prints `<kind>=<id> failed class=environment record=failed | <cause>` (unchanged spelling, `db-write` alarm keeps
  matching), increments the streak and is **not** added to `pending`.

## Phase 1: Classifier — SDK words, auth, retired model, clean reasons (OB-324, OB-317, OB-331, OB-332 word, OB-334)

Driver: tdd
Driver why: the new word map, the `error=` word, the path-carrying reason and the scrubbed `oneLine` are absent and `agent.test.ts` with a fake `query` can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/summarise/agent.ts`); **`deploy/` affected: no**. No rendered UI, no route.

### Changes Required:

#### 1. The word → class map

**File**: `src/core/summarise/agent.ts` `AUTH_ERRORS`, `attempt` (+ `agent.test.ts`)

**Intent**: Account-wide failures stop the batch and spend nothing; anything not positively the item's fault is held
by rule R (OB-324).

**Contract**: map as in research (a): auth = `authentication_failed`, `oauth_org_not_allowed`, `account_on_hold`,
`billing_error`, `verification_required`, `cloud_credential_error`; limit = `rate_limit`; environment =
`overloaded`, `server_error`, `model_not_found`, `invalid_request`, `unknown`; item = `max_output_tokens`. Without a
word: 401/403 → auth, 429 → limit, any other status or none → environment (replaces `status == null || status >=
500`). Item also on `ITEM_TERMINAL_REASONS`, subtypes `error_max_turns`/`error_max_structured_output_retries`, invalid
structured output (unchanged). **Precedence (plan-review F1)**, first match wins on one attempt: (1) API-key
`init` → auth; (2) an auth word, or no word with 401/403 → auth; (3) `rate_limit`, or no word with 429 → limit;
(4) positive item evidence — `max_output_tokens`, a terminal in `ITEM_TERMINAL_REASONS`, subtype `error_max_turns` /
`error_max_structured_output_retries`, invalid structured output → item; (5) everything else → environment (an
environment word, a subtype in `ENVIRONMENT_SUBTYPES`, an **unknown future subtype**, any other status or none). Step
(5) deliberately changes today's „every other non-success subtype is item” to environment (item only on positive
evidence); `assistantError` is the last non-null word of the attempt, as today. The outcome carries the allow-listed word (`error: <word> | status_<n> | api_key`) so
Phase 2 can print `stopped: authentication failure error=<…>`; the reason gets ` error=<word>` only from the allow
list, never free text.

#### 2. Reasons that say where and stay one clean line

**File**: `src/core/summarise/agent.ts` `attempt`, `oneLine`, `tailSuffix`, the `catch`

**Intent**: A schema failure names its path; a thrown error keeps its name/code; error results carry the CLI tail; a
reason never breaks `reason="…"` (OB-317, OB-331, OB-334, follow-up #1/#3).

**Contract**: invalid output reason `at <path>: <message> issues=<n>` (the `validateSummary` format of
`src/core/db/digests.ts`); the `catch` uses `describeError` (`src/core/fatal.ts`) through `oneLine`; `tailSuffix()`
appended to error results; `oneLine` drops `"` and control characters (compare `sanitizeDetail`,
`src/core/transcripts/types.ts`); the 300/500 caps stay.

### Success Criteria:

#### Automated Verification:

- `agent.test.ts` rows red first: each of the 13 SDK words gives its class (table-driven over the map); `verification_required` and `cloud_credential_error` → auth; `model_not_found` with status 404 → environment; `invalid_request` with 400 → environment; no word + 403 → auth, + 429 → limit, + 404 → environment; `max_output_tokens` → item; `error_max_turns` stays item; precedence rows: `error_max_turns` with word `server_error` → item, subtype `error_during_execution` with word `verification_required` → auth, an unknown subtype with no word → environment
- Reason rows red first: invalid output → `at <path>: … issues=<n>`; a thrown `TypeError` with a code → `TypeError … CODE` form; an error result carries the tail; a reason with `"` and `\n` comes out without them; caps unchanged
- Deliberate breaks, each red then restored: (a) drop `verification_required` from the auth set → its row red; (b) restore `status >= 500` → the 404 row red; (c) keep `"` in `oneLine` → the scrub row red. Meta-check: (b) proves the status fallback, not the word map (the row carries no word)
- Gate: lint, typecheck, Vitest = baseline 206 files / 3877 tests + delta (sandbox disabled), build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] The map in `agent.ts` matches research (a) word for word and no free text reaches ` error=`

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Batch accounting and the summary line (OB-325, OB-327, OB-332, OB-316 engine part)

Driver: tdd
Driver why: the item hold, the write order, the stop word and the verdict/window counts are absent and `run-summarise.test.ts` on a temporary database with a fake agent can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/run-summarise.ts`, `src/core/db/summaries.ts`); **`deploy/` affected: no**
(the wrapper reads the new words in Phase 5; an old wrapper ignores them).

### Changes Required:

#### 1. Item failures held, stops spend nothing

**File**: `src/core/run-summarise.ts` `summariseOne`, batch loop, `settle`, single-id path (+ test)

**Intent**: Three failures that stop the batch leave every attempt unspent; a lone bad item on a quiet night is still
counted (OB-325).

**Contract**: as in Critical Implementation Details (second pending instance, end rule, `counted=age` for both,
single-id counts an item failure at once). `recordFailure` leaves `summariseOne`. `uncounted=` counts dropped entries
of both classes.

#### 2. Outcome first, then the write

**File**: `src/core/run-summarise.ts` `databaseFailure`, `summariseOne`

**Intent**: A paid success whose `save` throws is visible as such and never spent as a failed attempt (OB-327).

**Contract**: as in Critical Implementation Details; `record=failed` / `count=failed` spellings unchanged.

#### 3. The stop word and the summary line

**File**: `src/core/run-summarise.ts` `summaryLine`, the auth/limit returns, the nothing-waiting return;
`src/core/db/summaries.ts` new `recentVideoVerdicts`

**Intent**: Every summary line says what the night decided and what the last week holds (OB-316), and an auth stop
names its word (OB-332).

**Contract**: `stopped: authentication failure error=<word|status_<n>|api_key>` (prefix `^stopped: ` kept). Summary
line as in Desired End State: ` watch= skim= skip= post_watch= post_skim= post_skip=` (this run's successes by
kind) then ` recent_watch= recent_skim= recent_skip=` (`recentVideoVerdicts(now − 168 h)`, `-` on a throw), all
before `usageWords()`. The nothing-waiting run prints `No videos waiting for a summary` and then the summary line
(zeros, plus the window), still exit 0. `AGENTS.md` summarise command text: „failures … held”, the new words, the
nothing-waiting line.

### Success Criteria:

#### Automated Verification:

- `run-summarise.test.ts` rows red first: 3 item failures in a row → `stopped:` and `failure(id)` undefined for all three, `uncounted=3`; item failure then a pass → counted; a lone item failure at a natural end with no pass → counted; an environment failure alone at the end → dropped (rule R unchanged); an aged item failure in a stopped batch → `counted=age`; single id item failure → counted, environment → not
- Write-order rows red first: `save` throws after a success → verdict line, then `record=failed`, no failure row, streak +1; three such → `stopped:`; `recordFailure` throws in `settle` → `count=failed`
- Summary-line rows red first: 2 video `skip` + 1 post `skip` → `watch=0 skim=0 skip=2 post_watch=0 post_skim=0 post_skip=1`; seeded rows 8 days old are outside `recent_*`, 6 days old inside, posts never counted; a throwing `recentVideoVerdicts` → `recent_watch=-` and exit unchanged; nothing waiting → the summary line follows `No videos waiting…`; auth stop → `stopped: authentication failure error=verification_required` and a summary line; the line still ends ` usage=<ok|record_failed>`
- `src/core/pending-failures.ts` and `src/core/run-transcripts.ts` unchanged (`git diff --stat main -- src/core/pending-failures.ts src/core/run-transcripts.ts` empty)
- Deliberate breaks, each red then restored: (a) item entries `end(hadPass)` → the lone-item row red; (b) item `recordFailure` back in `summariseOne` → the 3-in-a-row row red; (c) window `>` 168 h → the 6-days row stays green but the 8-days row red. Meta-check: (b) is the OB-325 bug itself, so the row proves the fix, not the helper. Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped

#### Manual Verification:

- [human] Owner accepts the item-hold rule: a stopped batch spends no attempt; an item failure is counted at a natural end even when nothing passed (FR-013 attempt limit kept)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Reclaim invalid stored summaries (OB-335, verdict-skim follow-up 4 `get` part, DG-2)

Driver: tdd
Driver why: the reclaim filter, the validated `get`, the exhausted branch and the code-side `summaryFailed` are absent and the store tests on a temporary database can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/db/summaries.ts`, `src/core/db/digests.ts`, `src/core/run-summarise.ts`
single-id path); **`deploy/` affected: no**. Portal readers (`src/core/status/items.ts` `stateOf`,
`src/core/status/dashboard.ts` `counts.invalid`) return a different existing class for an invalid + exhausted item;
no component changes.

### Changes Required:

#### 1. Waiting lists and counts see invalid rows

**File**: `src/core/db/summaries.ts` `waiting`, `waitingPosts`, `countExhausted`, `countPostsExhausted`, `get` (+ tests)

**Intent**: An unclaimed row whose JSON fails the schema waits for a new summary like a missing one.

**Contract**: research (c) 1, 2, 6: select rows with no summary or an unclaimed one (`NOT EXISTS digest_items`), with
`s.json`, attempts `< ATTEMPT_LIMIT`, order unchanged; keep in code only rows with no summary or
`validateSummary(json).ok === false`; exhausted counts by the same code-side filter; `get` returns `undefined` for an
invalid or non-JSON row (so `previous` and the single-id „existing” check skip it, and `summarise <id>` re-summarises
without `--force`). `save` unchanged (upsert + `clearFailure`).

#### 2. Classification and week entries

**File**: `src/core/db/digests.ts` `classifyVideo`, `classifyPost`, `weekEntries`/`entries` (+ tests)

**Intent**: Once retries are spent, the item is listed once as failed instead of blocking every Friday build.

**Contract**: research (c) 4, 5: invalid JSON with `sAttempts >= ATTEMPT_LIMIT` → `{ kind: "ready", section:
"no_transcript" | "post", cause: "summary_failed" }`; invalid under the limit stays `invalid`; `entries` selects
`f.attempts` and sets `summaryFailed = attempts >= ATTEMPT_LIMIT && (json == null || !valid)` with `summary: null`.

### Success Criteria:

#### Automated Verification:

- Store rows red first: an unclaimed invalid video row is in `waitingForSummary()` and an unclaimed invalid post in `waitingPosts()`; a claimed invalid row is not; at 3 attempts neither waits and `countExhausted()` counts it; `get` on invalid and on non-JSON rows → `undefined`; a valid row unchanged
- `run-summarise.test.ts`: a batch re-summarises an invalid row and the new verdict is stored; `summarise <id>` on an invalid row calls the agent without `--force`
- `digests` rows red first: invalid + 3 attempts → claimed as `summary_failed` and `renderDigest` lists it with „ — nie udało się streścić”, build exit 0; invalid + 1 attempt → still `invalid`, build exit 1
- Portal readers: `src/core/status/items` test: invalid + exhausted → `summary_failed`; dashboard `counts.invalid` excludes it and an invalid + exhausted **post** (now `ready`, section `post`) counts under `withoutVerdict` — `readyEntryVerdict` reads `summaries.get`, so this row proves the validated `get` (plan-review F5)
- Deliberate breaks, each red then restored: (a) drop the `NOT EXISTS digest_items` guard → the claimed-row row red; (b) classify ignores attempts → the exhausted row red. Meta-check: (a) uses a real claim through `claim`, so it proves the guard, not fixture shape. Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped

#### Manual Verification:

- [reviewer] No E2E spec or seed depends on an invalid summary (`grep -rn "nieczytelne\|invalid" tests/e2e`), so the class change needs no E2E edit

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Digest build and render (OB-336, OB-339, OB-341, OB-340, verdict-skim follow-up 1)

Driver: tdd
Driver why: the unreadable ids, the readable-only counts, the verdict guard and the build-line words are absent and `render`/`run-build-digest` tests can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/digest/render.ts`, `src/core/run-build-digest.ts`); **`deploy/` affected:
no** (Phase 5 greps the line). The digest mail changes in counts only (subject number), no copy.

### Changes Required:

#### 1. Render

**File**: `src/core/digest/render.ts` `renderDigest`, `verdictOf` (+ test)

**Intent**: An unreadable entry is never counted as „warto obejrzeć” and its id is reported (OB-339, OB-341, OB-336).

**Contract**: `counts[v]++` only for readable entries; `verdictOf` uses the column only when it is one of `VERDICTS`,
else `skim` placement; `renderDigest` returns `unreadableIds: { id: string; reason: string }[]` (reason from
`validateSummary`). Placement and strings (`UNREADABLE`) unchanged.

#### 2. Build line

**File**: `src/core/run-build-digest.ts` (+ test); `AGENTS.md` build-digest text

**Contract**: for each `unreadableIds` entry `item=<id> skipped reason=<…> claimed=yes`; existing `eligible.invalid`
lines byte-identical; the `build-digest:` line gains ` post_watch=<n> post_skim=<n> post_skip=<n> unreadable=<n>`
before ` sources_failing=` (still last); exit 1 rule unchanged.

### Success Criteria:

#### Automated Verification:

- Render rows red first: a week with one valid `watch` and one unreadable entry whose column says `watch` → subject count 1; an unknown column word → placed under `skim`, no throw; `unreadableIds` lists the id with its `at <path>:` reason
- Build rows red first: a claimed unreadable row prints `item=<id> skipped reason=… claimed=yes`; the unclaimed-invalid line is byte-identical to today's; the line carries `post_watch=… unreadable=1` and still ends ` sources_failing=<n>`
- Deliberate breaks, each red then restored: (a) count before the readable check → subject row red; (b) drop the `VERDICTS` guard → unknown-word row red. Meta-check: (a) asserts the mail subject through `src/core/mail/compose.ts` `SUMMARY_LINE`, so it proves the user-visible number. Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped

#### Manual Verification:

- [reviewer] A rendered sample digest (test fixture) still shows the unreadable entry under its column verdict with „streszczenie nieczytelne”, and the subject counts readable `watch` only

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: Wrapper, alarm mail, seam, docs and the seam sweep (OB-316 alarm, OB-328, OB-337 part)

Driver: tdd
Driver why: the three reasons, their EREs and sentences are absent and the wrapper stub harness, the fixture seam and `run-notify-failure` tests can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/run-notify-failure.ts` sentences; no new `src/core` import of `deploy/` or
`src/lib`, so the `Dockerfile` stays); **`deploy/` affected: yes** (`ai-digest-run.sh`, `engine-line-fixtures.ts`,
`README.md`) — reaches the server only through `DEPLOY_CMD`'s reinstall at ship.

### Changes Required:

#### 1. EREs, one source

**File**: `deploy/engine-line-fixtures.ts` (+ `deploy/systemd/ai-digest-run.test.ts`)

**Contract**: new EREs spelled as the wrapper greps them: summary verdict window
`^summarise: ok=[0-9]+ .* recent_watch=([0-9]+) recent_skim=([0-9]+) recent_skip=([0-9]+)( |$)`; summary exhausted
`^summarise: ok=[0-9]+ failed=[0-9]+ exhausted=[1-9]`; build skipped `^build-digest: week=[0-9]{4}-W[0-9]{2} .*
skipped=[1-9]`. Fixture rows: an old-image summary line (no `recent_*`) and a `recent_watch=-` line → no alarm; a
header with `exhausted=40` and a summary `exhausted=0` → no alarm. The `reason` union gains the three tokens.

#### 2. Wrapper

**File**: `deploy/systemd/ai-digest-run.sh` `daily_alerts`, `friday_alerts`, `only_advisory_reasons`, new
`VERDICT_SKEW_MIN=8`

**Intent**: A week of one-verdict videos and a newly exhausted item mail an advisory; a skipped digest item names
itself on Friday.

**Contract**: for `summarise`, before the rc gate (beside `settings_alerts`): `verdict-skew` per Critical
Implementation Details, `summarise-exhausted` on the summary ERE; both advisory (added to `only_advisory_reasons`).
`friday_alerts build-digest` → `check_fail digest-skipped`; the `send` branches byte-identical.

#### 3. Alarm mail sentences

**File**: `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE`, `FRIDAY_SENTENCE` (+ test)

**Contract**: the two advisory tokens in `ADVISORY_REASONS` (seam equality with the wrapper); sentences marked
`// DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).`:
- `verdict-skew`: „Wszystkie streszczenia filmów z ostatnich 7 dni (co najmniej 8) dostały ten sam werdykt — sprawdź prompt i model streszczeń (linia `summarise: … recent_watch=`).”
- `summarise-exhausted`: „Co najmniej jedna pozycja wyczerpała limit prób streszczenia i trafi do digestu bez streszczenia („nie udało się streścić”); przyczyna w liniach `failed … reason=`.”
- `digest-skipped` (Friday): „build-digest pominął pozycję z nieczytelnym streszczeniem (linie `item=… skipped`); digest wyszedł bez niej.”

#### 4. Docs, follow-ups, seam sweep

**File**: `deploy/README.md` § 7 (alarm policy, the `build-digest:` example), `AGENTS.md` (wrapper reasons, advisory
list), `context/changes/summarise-failure-visibility/follow-ups/review-fixes.md` (new), `change.md`

**Contract**: README and `AGENTS.md` name the three reasons, the window rule and `VERDICT_SKEW_MIN`. Follow-ups, each
with `Trigger:`: chat/preview `AUTH_ERRORS` lack `verification_required`/`cloud_credential_error` (Trigger: the next
edit of `src/core/chat/agent.ts` error classification); by-id `weekEntries` suffix (carried, Trigger unchanged: next
edit of `render.ts` or `weekEntries` with a migration on `digest_items`); closed with evidence: DG-2
(`audit-fixes-batch` #2 / `blog-post-summaries` #1), verdict-skim #1, `filters-prompts-model` #1/#3, the `get` part of
verdict-skim #4 / `filters-prompts-model` #5. Seam sweep: no second copy of the word map or of the pending end rule,
no stale comment (`pending-failures.ts` header still true for transcripts, `run-summarise.ts` rule-R comments,
`agent.ts` map comment, `summaries.ts` `waiting` doc, wrapper `daily_alerts` header), runbook and `AGENTS.md` match
the lines of Phases 2 and 4.

### Success Criteria:

#### Automated Verification:

- Harness rows red first (stub `STUB_OUT_summarise`): `recent_watch=0 recent_skim=0 recent_skip=9`, exit 0 → `verdict-skew`, stamp still written; `recent_skip=7` total 7 → no reason; `recent_watch=1 recent_skip=10` → no reason; old-image line and `recent_watch=-` → no reason; summary `exhausted=1` (exit 1) → `summarise-exhausted`; header `exhausted=40` with summary `exhausted=0` → none; Friday `build-digest: … skipped=1` → `digest-skipped` in `run: mode=friday alert=yes reasons=`; existing rows green and the `send` rows byte-identical
- Seam rows: the script contains each new fixture ERE verbatim; the engine side matches them too (plan-review F2, the `SUMMARISE_SETTINGS_WORD_ERE` pattern of `run-summarise.test.ts`): a real `runSummarise` summary line matches the window ERE and, with an exhausted item, the summary-exhausted ERE while its header does not; a real `runBuildDigest` line with a skipped item matches the build-skipped ERE; the advisory set of the script equals `ADVISORY_REASONS`; `run-notify-failure` test: a daily mail with `verdict-skew,summarise-exhausted` carries both sentences under `ADVISORY_INTRO`, a Friday mail with `digest-skipped` its sentence
- Deliberate breaks, each red then restored: (a) skew check after the rc gate → the exit-0 row red; (b) exhausted ERE without `ok=… failed=` → the header row red; (c) `summarise-exhausted` missing from `only_advisory_reasons` → the seam row red. Meta-check: the harness runs the real script on stub output, so (a) proves the bash placement, not the TS fixture
- Seam sweep greps: `grep -rn "status >= 500" src/core/summarise` empty; `git diff --stat main -- src/core/pending-failures.ts src/core/run-transcripts.ts Dockerfile .dockerignore` empty
- `bash -n deploy/systemd/ai-digest-run.sh`; shellcheck over the shell scripts clean and `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` ends `ALL PASSED` (sandbox disabled; `AGENTS.md` commands). Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100; E2E skipped

#### Manual Verification:

- [reviewer] Seam sweep: duplicated helpers, stale comments, runbook § 7 and `AGENTS.md` drift; no address, host or message text in any new line
- [reviewer] impl-review builds the engine image (`docker build --platform linux/amd64 -t ai-digest:local .`) and runs `scripts/image-smoke.sh ai-digest:local`: every PASS line; `Dockerfile` unchanged
- [reviewer] (CI at ship) ci-local `ops-check` job on the PR head: the seen lines `PASS: systemd units installed and verified` and `ALL PASSED` (`scripts/ci-local.sh --log <40-hex sha> ops-check`)
- [human] Owner accepts `verdict-skew`: window = stored video summaries of the last 168 h, threshold `VERDICT_SKEW_MIN=8`, one verdict = 100 %, advisory, posts never judged
- [human] Owner accepts `summarise-exhausted` as advisory (not a hard alarm)
- [human] Owner accepts `digest-skipped` as a Friday reason (the build exit 1 is unchanged, the reason only names it)
- [human] Owner accepts the three Polish sentences (`verdict-skew`, `summarise-exhausted`, `digest-skipped`)
- [human] (after deploy + reinstall) `ssh ad-ops runs` shows the next nightly run with no new false reason, and the summarise output carries `watch=… recent_skip=…` (manual-run log or journal)
- [human] (after deploy) the first Friday run after the deploy: `run: mode=friday` line without `digest-skipped` unless an item was really skipped

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- `src/core/summarise/agent.test.ts` (Phase 1), `src/core/run-summarise.test.ts` and summary-store tests (Phases 2–3),
  `src/core/db/digests` tests, `src/core/status/items` / dashboard tests (Phase 3), `src/core/digest/render.test.ts`,
  `src/core/run-build-digest.test.ts` (Phase 4), `deploy/systemd/ai-digest-run.test.ts`,
  `src/core/run-notify-failure.test.ts` (Phase 5).

### Integration Tests:

- The wrapper stub harness runs the real script (Phase 5); `install-ops.test.sh` (Phase 5, CI `ops-check`);
  `scripts/image-smoke.sh` at impl-review and CI `image`; the full Playwright suite at impl-review and CI `e2e`.

### Manual Testing Steps:

1. After the deploy and reinstall: the next nightly summary line shows the verdict and window words.
2. The first Friday after: no `digest-skipped` unless an item was skipped.

## Performance Considerations

One grouped `SELECT` over `summaries` ⋈ `items` per run (indexed `item_id`, a few hundred rows); the `waiting` filter
reads `json` of unclaimed rows only; the wrapper adds three greps over the same captured output.

## Migration Notes

No database migration. Rollback of the image: the older summary line has no `recent_*`/`exhausted` change and the
new wrapper does not alarm on it (fixture row); an invalid row reclaimed by the new image is simply a valid summary to
the old one. Rollback of `deploy/`: the older wrapper ignores the new words.

## References

- Research: `context/changes/summarise-failure-visibility/research.md`; identity and claims: `change.md`
- Audit: `context/audits/observability/2026-11-26_verdict-assignment-summarise-failures-digest-mail.md`
- Format: `context/archive/2026-11-25-portal-error-counting/plan.md`; rule R origin
  `context/archive/2026-11-11-env-failures-and-unsent-week/plan.md`; corpus verdicts
  `context/archive/2026-11-26-verdict-skim-narrowing/handoff.md` § 3
- Code: symbols named per phase above

## Open Risks & Assumptions

- The SDK word a retired model really sends is unproven (report § 8); every candidate path (`model_not_found`, a bare
  404, `model_error` terminal) ends environment and uncounted at the 3-streak stop.
- `verdict-skew` false positives: with the corpus skip share (16/20) an 11-summary week is all `skip` with ≈ 9 %
  probability; the alarm then repeats every night while the window stays skewed (advisory mails).
- Re-saving a reclaimed or `--force`d row moves its `created_at` into the window.

## Known risks

From the plan review (`reviews/plan-review.md`):

- **F3 `verdict-skew` repeats and its base rate.** With the corpus skip share (0.8) an all-`skip` 7-day window has
  P ≈ 0.8^11 ≈ 8.6 % (11 summaries) to 0.8^14 ≈ 4.4 % (14); once skewed, the 168 h window usually stays skewed for
  several nights, so one skewed week can mean several consecutive advisory mails. Accepted for now (advisory, row 5.9
  owner decision); would change: more than one such episode a month → edge-trigger with a stamp or raise
  `VERDICT_SKEW_MIN`.
- **F4 a reclaimed invalid row is „aged” at once.** Its `waitingSince` is the transcript / post-text time, usually
  older than `STUCK_AFTER_MS`, so an environment failure while reclaiming it is counted at once (` counted=age`); three
  outage nights exhaust it into „nie udało się streścić” instead of a retry. Invalid stored rows are rare (a schema
  change or a hand edit); accepted. Would change: a schema change that invalidates many unclaimed rows at once.

## Autonomous decisions

- **Five phases as research proposed.** Each is one subsystem with its own suite; Phase 5 keeps all of `deploy/`
  together (one reinstall unit). Rejected: a sixth docs phase (the docs are small and belong to the phase that changes
  the lines). Would change: plan-review judging Phase 5 too large → split docs/sweep out.
- **`verdict-skew` window = stored video summaries of the last 168 h, `VERDICT_SKEW_MIN = 8`, one verdict = 100 %,
  read by the engine (`recent_*` words), compared by the wrapper** `[human-review]`. Rejected: research's „≥ 5 in one
  night” (production max is 3 a night: never fires); „since the last built digest” (resets on Friday, blind
  Saturday–Tuesday, needs a digests read); computing in bash from the journal (needs 7 days of journal and the wrapper
  has none). Why 8: every 7-night window of the 2026-11-13…25 series holds 11–14, so 8 is reached every week with
  margin, while a 2-night burst cannot alarm. Would change: weekly video volume below 8 (raise the window to 14 days),
  or the alarm firing in a week the owner judges correct more than once a month (require ≥ 12 or switch to „zero
  watch and zero skim” with a higher minimum).
- **Posts never judged** (research). Would change: a post prompt that gives `skim` (verdict-skim follow-up 5).
- **The nothing-waiting run prints the summary line too** — so the window is visible on a quiet night. Rejected:
  window only on nights with work (the alarm would blink on quiet nights). Would change: a parser found that treats a
  summary line as „work done” (none in research (e)).
- **OB-324 map: ambiguous words → environment, item only on positive evidence; `model_not_found` stops after 3, not
  at once** (research (a)). Would change: SDK evidence that a 404 is retried at length by the CLI (then auth-like stop).
- **Item-hold rule: counted at a natural end, dropped on a stop** (research (b)). `[human]` row 2.6. Would change: the
  owner preferring full rule R for items.
- **Reclaim by re-summarising, claimed rows not reclaimed, invalid + exhausted → `summary_failed`** (research (c)).
  Would change: a reclaim that loops (impossible: attempts bound it).
- **`summarise-exhausted` advisory, `digest-skipped` an ordinary Friday reason, no Friday verdict line**
  `[human-review]`, rows 5.10–5.11. Would change: the owner wanting a hard alarm or a weekly tally in `ad-ops runs`.
- **Three new Polish sentences proposed as DESIGN-GAP** (no source copy exists) `[human-review]`, row 5.12.
- **No `e2e` phase, `Full e2e in phase gate: no` everywhere**: no phase renders UI or touches a route; the one portal
  effect (an invalid + exhausted item's class) reuses existing copy and is covered by `status` unit rows. Would
  change: a new portal string.
- **No decision against the PRD's literal text**: the skew alarm is one more reason on the existing daily mail (PRD
  Non-Goals „Brak alertów w czasie rzeczywistym” untouched); FR-013 attempt limit kept.
- **Roadmap**: no item has this change id (non-roadmap change); no roadmap edit.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Classifier — SDK words, auth, retired model, clean reasons (OB-324, OB-317, OB-331, OB-332 word, OB-334)

#### Automated

- [x] 1.1 agent.test.ts: 13 SDK words to their class, status fallback 401/403 auth, 429 limit, other environment, max_output_tokens item, precedence rows — f356dd5
- [x] 1.2 Reason rows: path and issues count, describeError form, tail on error results, quotes and control characters stripped, caps kept — f356dd5
- [x] 1.3 Deliberate breaks (auth word, status >= 500, oneLine scrub) red then restored, meta-check recorded — f356dd5
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — f356dd5

#### Manual

- [x] 1.5 [reviewer] The map in agent.ts matches research (a) and no free text reaches error= — impl-review: KNOWN_WORDS = sdk.d.ts 13 words

### Phase 2: Batch accounting and the summary line (OB-325, OB-327, OB-332, OB-316 engine part)

#### Automated

- [x] 2.1 run-summarise.test.ts: stopped streak spends nothing, item counted on pass and at natural end, environment rule R unchanged, counted=age both classes, single id — 6148e58
- [x] 2.2 Write-order rows: save throws after success gives record=failed without a failure row; settle count=failed — 6148e58
- [x] 2.3 Summary-line rows: verdict counts by kind, recent_* 168 h window video-only, - on a read fault, nothing-waiting line, auth stop error= word, usage ending kept — 6148e58
- [x] 2.4 pending-failures.ts and run-transcripts.ts unchanged — 6148e58
- [x] 2.5 Deliberate breaks (item end rule, recordFailure placement, window bound) red then restored, meta-check; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 6148e58

#### Manual

- [x] 2.6 [human] Owner accepts the item-hold rule: a stopped batch spends no attempt; an item failure is counted at a natural end even when nothing passed — decyzja właściciela 2026-12-01: reguła wstrzymania przyjęta (H-224)

### Phase 3: Reclaim invalid stored summaries (OB-335, verdict-skim follow-up 4 get part, DG-2)

#### Automated

- [x] 3.1 Store rows: unclaimed invalid rows wait, claimed do not, exhausted counted, get returns undefined for invalid and non-JSON — 7bac271
- [x] 3.2 run-summarise.test.ts: batch reclaims an invalid row; summarise <id> re-summarises without --force — 7bac271
- [x] 3.3 digests rows: invalid + 3 attempts claimed as summary_failed, build exit 0; under the limit still invalid — 7bac271
- [x] 3.4 Portal readers: items stateOf summary_failed, dashboard counts.invalid excludes it, exhausted invalid post counted without verdict — 7bac271
- [x] 3.5 Deliberate breaks (claim guard, attempts in classify) red then restored, meta-check; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 7bac271

#### Manual

- [x] 3.6 [reviewer] No E2E spec or seed depends on an invalid summary — impl-review: grep tests/e2e only *.invalid addresses

### Phase 4: Digest build and render (OB-336, OB-339, OB-341, OB-340, verdict-skim follow-up 1)

#### Automated

- [x] 4.1 Render rows: unreadable not counted in the subject, unknown column word placed under skim, unreadableIds with reason — 16d2a5b
- [x] 4.2 Build rows: claimed=yes skipped line, unclaimed line byte-identical, post verdict and unreadable words before sources_failing — 16d2a5b
- [x] 4.3 Deliberate breaks (count order, VERDICTS guard) red then restored, meta-check; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 16d2a5b

#### Manual

- [x] 4.4 [reviewer] A rendered sample digest shows the unreadable entry under its column verdict and the subject counts readable watch only — impl-review: render.test.ts OB-339 row

### Phase 5: Wrapper, alarm mail, seam, docs and the seam sweep (OB-316 alarm, OB-328, OB-337 part)

#### Automated

- [x] 5.1 Harness rows: verdict-skew on exit 0, under 8 and mixed no reason, old image and - no reason, summarise-exhausted on the summary line only, digest-skipped on Friday, send rows byte-identical — a1a24f3
- [x] 5.2 Seam rows: fixture EREs verbatim in the script and matched by real engine lines (summary window, summary exhausted not header, build skipped), advisory set equals ADVISORY_REASONS, notify mails carry the new sentences — a1a24f3
- [x] 5.3 Deliberate breaks (rc gate placement, header exhausted, advisory list) red then restored, meta-check recorded — a1a24f3
- [x] 5.4 Seam sweep greps: no status >= 500 in summarise, pending-failures, run-transcripts, Dockerfile, .dockerignore unchanged — a1a24f3
- [x] 5.5 bash -n wrapper, shellcheck clean, install-ops.test.sh ALL PASSED; gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — a1a24f3

#### Manual

- [x] 5.6 [reviewer] Seam sweep: duplicated helpers, stale comments, runbook § 7 and AGENTS.md drift; no address, host or message text — impl-review + 472e50a
- [x] 5.7 [reviewer] impl-review builds the engine image and runs scripts/image-smoke.sh; Dockerfile unchanged — impl-review: 49 PASS, ALL PASSED
- [ ] 5.8 [reviewer] (CI at ship) ci-local ops-check: PASS: systemd units installed and verified, ALL PASSED
- [x] 5.9 [human] Owner accepts verdict-skew: last 168 h of stored video summaries, threshold 8, one verdict 100 %, advisory, posts never judged — decyzja właściciela 2026-12-01: verdict-skew przyjęty: 168 h, próg 8, 100 % jednego werdyktu, doradczy (H-225)
- [x] 5.10 [human] Owner accepts summarise-exhausted as advisory — decyzja właściciela 2026-12-01: summarise-exhausted doradczy (H-226)
- [x] 5.11 [human] Owner accepts digest-skipped as a Friday reason — decyzja właściciela 2026-12-01: digest-skipped jako powód piątkowy (H-227)
- [x] 5.12 [human] Owner accepts the three Polish sentences (verdict-skew, summarise-exhausted, digest-skipped) — decyzja właściciela 2026-12-01: zdania exhausted i skipped przyjęte; zdanie verdict-skew do poprawy, bo reguła jednego wyboru już działa (H-228, follow-up 4)
- [x] 5.13 [human] (after deploy + reinstall) ssh ad-ops runs shows the next nightly run with no new false reason and the summary line carries watch= and recent_ words — decyzja właściciela 2026-12-01: sprawdzone: noce 29.11–01.12 run: mode=daily alert=no (H-229)
- [x] 5.14 [human] (after deploy) the first Friday run has no digest-skipped unless an item was really skipped — decyzja właściciela 2026-12-01: sprawdzone: piątek 27.11 run: mode=friday alert=no, bez digest-skipped (H-230)

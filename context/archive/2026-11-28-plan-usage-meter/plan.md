# plan-usage-meter Implementation Plan

## Overview

Slice S-01 of milestone M-3 (`context/foundation/roadmap.md` `### S-01`, PRD v4 FR-023), run `2026-11-28-m3`, branch
`feat/plan-usage-meter` from `main` at `1eecf49`. The owner sees the subscription plan's utilisation in its two windows
(5 h and 7 days): the last known reading taken from the Claude calls the engine and the portal make anyway, with its
age, and a pure `fresh | stale | unknown` classification that S-03 (`guest-chat-pool`) will gate guests on.

Approach (research recommendation, adopted): read the undocumented `rate_limit_info.unifiedWindows` of every
`rate_limit_event` (fallback: the documented top-level `rateLimitType` + `utilization`), hand it from each adapter
to its caller through an injected callback, store it in a new optional `data/plan.db` with its own forward-only track,
and show it on the dashboard card „Zużycie Claude” and in `pnpm run usage`. S-01 measures and shows; it refuses
nothing and leaves the owner's chat guards as they are (PRD FR-029).

Binding rules applied: forward-only data change the previous image tolerates (PRD v4 Constraints; profile § 4);
journal words added with their parser and seam test in the same phase (run contract); Polish owner copy with no
source in `designs/signal/` → `DESIGN-GAP` comment + `change.md` note + `[human]` row (profile § 6); no live Claude
call against `data/`, no `ANTHROPIC_API_KEY` (profile § 8); AGENTS.md describes the new store, words and surfaces in
the phase that adds them. `context/foundation/lessons.md` does not exist (checked), so no lesson applies.

## Current State Analysis

From `research.md` (commit `26fbc58`, code identical to `1eecf49`), symbols re-read for this plan:

- Nothing stores a plan reading. `usage.db` `calls` (`src/core/db/usage-migrations/0001_usage.sql`) has tokens,
  cost, outcome and `measured`, no window column; `src/core/usage/extract.ts` reads only `result`/`stream_event`.
- `src/core/summarise/agent.ts` `createAgentSummariser` → `attempt` handles `system`, `assistant`, `result` only: no
  `rate_limit_event` branch. A limit is known from `assistantError === "rate_limit"` / 429.
- `src/core/chat/agent.ts` `createChatAgent` → `run` (chat turns via `src/core/chat/turn.ts`, share via
  `src/core/chat/share.ts`) and `src/core/settings/preview-agent.ts` `run` read `info.status`, `info.rateLimitType`
  (`toLimitType` → `seenType`) and `info.resetsAt` (`parseResetsAt`); `utilization`/`unifiedWindows` are dropped.
- Each adapter already takes an injected recorder (`onUsage?: UsageRecorder` on `ChatAgentInput`,
  `PreviewAgentInput`, and `Summariser`'s `opts`) whose fault never changes an outcome. Engine callers:
  `src/core/run-summarise.ts` `runSummarise` (`recorderFor`, `usageWords` closing the `summarise:` line with
  ` tokens= cost_usd= usage=<ok|record_failed>`). Portal callers: `bindUsage` in `turn.ts`, `share.ts`,
  `src/core/settings/preview.ts` (`src/core/usage/record.ts`, logs `portal: usage_db=error` once per binding and feeds
  `src/core/usage/write-faults.ts`, which gates the chat pool).
- Store pattern: `src/core/db/usage.ts` (one read-write handle per path, created only by the writer; readers through
  `readOnlyHandle` + `withReadPass`, absent → `none`). `next.config.ts` `outputFileTracingIncludes["/*"]` lists every
  track; `scripts/image-smoke.sh` checks the usage track in the image.
- Surfaces: `src/app/dashboard/usage-card.tsx` `UsageCard` (DESIGN-GAP 18; placeholder branch for
  `none|busy|unavailable`, else three `StatTile`s) fed by `src/core/status/usage.ts` `readUsageStatus` from
  `src/app/page.tsx` → `src/app/dashboard/dashboard-view.tsx`; CLI `src/core/run-usage.ts` `runUsage`
  (`usage: none` when `usage.db` is absent, else `usage: source=…` lines and one `usage: week=` line);
  `src/core/db/week-cost.ts` `WeekCost` has no `known` count (follow-up `2026-11-17-usage-metering` #6).
- E2E fake `src/core/chat/e2e-query.ts`: a normal answer emits **no** `rate_limit_event`
  (`src/core/chat/query-source.test.ts` asserts that); `[e2e:limit]` → `rejected`, `[e2e:warning]` →
  `allowed_warning` `five_hour`. `tests/e2e/support/engine-seed.ts` deletes `usage.db*` between suites.
- Parsers that must keep matching: `deploy/engine-line-fixtures.ts` `SUMMARISE_VERDICT_WINDOW_ERE` (ends `( |$)`,
  position-free after `recent_skip=`), `SUMMARISE_SETTINGS_*`, `SUMMARISE_EXHAUSTED_ERE`; `deploy/ops/ad-ops-root`
  `runs` keeps only the whitelisted `portal:` words (the awk pattern listing `usage_db=` … `logout`).

## Desired End State

- Every summarise (video and post), chat, share and preview call whose response carries the plan windows stores one
  row per window in `<root>/data/plan.db` (`readings`), created by the first such write; no window is ever stored as a
  guessed 0.
- `readPlanStatus(env, now)` answers both windows with `{ freshness: fresh|stale|unknown, utilization, resetsAt,
  observedAt, ageMs, source }` and never throws; an absent file is `unknown` for both windows.
- The dashboard card „Zużycie Claude” shows two plan tiles (5 h, 7 dni) in every branch, including the `none`
  placeholder branch; `pnpm run usage` prints two `usage: plan …` lines, also when `usage.db` is absent.
- The `summarise:` closing line ends ` usage=<ok|record_failed> plan=<n|record_failed>`; a plan write fault in the
  portal logs `portal: plan_db=error | <Name CODE>` once per binding and `ssh ad-ops runs` shows it.
- Rollback: the previous image never names `plan.db`; `usage.db`, the engine track and every other track keep their
  lengths. `plan.db` stays out of the backup.
- Verify: the local gate green per phase; the new E2E spec green; after the first nightly run in production the
  `summarise:` line shows ` plan=` above 0 (`[human]` row).

### Key Discoveries:

- `unifiedWindows` is absent from `sdk.d.ts` (stripped internal field) → the parser takes `unknown` input and is
  tested against a fixture copied from the live probe event (research § C), so a later SDK that drops the field fails
  a named test row instead of silently storing nothing.
- `utilization` is a fraction 0–1 and `resetsAt` epoch seconds in the event (bundle `j`, `qe`; live 0.23 / 0.31); the
  experimental usage API uses 0–100 and ISO — not used.
- Every SDK `query()` is a fresh CLI process, so the first response of each call emits one event; a call that got a
  response without an event got no plan headers, which makes the stored reading's age a fair measure.
- The plan write must **not** feed `src/core/usage/write-faults.ts` (that breaker closes the owner's chat pool; S-01
  gates nothing).

## What We're NOT Doing

- No guest gate, no breaker threshold, no refusal on a stale/unknown reading, no change to `src/core/chat/guards.ts`
  or the pool sizes (S-03, PRD Open Question 2).
- No extra Claude call or periodic probe to refresh a reading; no use of
  `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET` (carried: follow-up, trigger „production lines show
  `plan=0` while calls succeed, or a stable usage API”).
- No `usage-migrations/0002`, no column on `calls`, no engine-track change.
- No readiness line (`plan_db=`), no `ssh ad-ops status` key, no alarm or advisory reason for a stale reading.
- `plan.db` is not backed up (`SNAP_FILE_RE`, `SUMS_LINE_RE`, the Pi pull script unchanged).
- No reading derived from a `rejected` event without `utilization` (e.g. „100 % until `resetsAt`”) — S-03 decides.
- No ride-along of `2026-11-26-summarise-failure-visibility` #1 (`AUTH_ERRORS` words): the chat edit stays in the
  `rate_limit_event` branch, so its trigger does not fire. The summarise-agent follow-ups (result parsing /
  classification) are not fired either: the new branch touches neither.
- The PRD and the roadmap text are not hand-edited (only the roadmap `Status` field by this skill).

## Implementation Approach

Five coarse phases, each green on its own. Phase 1 builds the store, the parser, the classification and the read
side (all pure or temp-file testable, `tdd`). Phase 2 is the engine capture plus the CLI (`tdd`, fake `query`).
Phase 3 is the portal capture, the E2E fake event and the ops word (`tdd`). Phase 4 is the dashboard tiles, the seed,
docs and the seam sweep (`impl`, rendered UI → full E2E in its gate). Phase 5 is the browser-level proof through the
chat fake (`e2e`). Capture goes through an injected callback beside `onUsage`, so the adapters stay free of store
imports (pattern of `src/core/summarise/agent.ts`) and every return path — success, error, limit, abort — keeps the
reading it saw.

## Critical Implementation Details

- **Parser order**: `unifiedWindows.five_hour` / `.seven_day` first (each needs finite `utilization` ≥ 0 and finite
  `resetsAt`); only when `unifiedWindows` is absent or not an object, fall back to top-level `rateLimitType` ∈
  `{five_hour, seven_day}` with finite `utilization` (and `resetsAt` if present). Any other window key
  (`seven_day_opus`, `overage`, …) is ignored. `resetsAt` < 1e12 is seconds, else milliseconds (same rule as
  `parseResetsAt`). A value outside the rules yields no window, never a 0.
- **Freshness** (`classifyPlanReading`, one module, named constants): `unknown` when no reading or `resetsAt` ≤ now
  (the figure describes a window that has already reset); `stale` when `now − observedAt` > `PLAN_STALE_MS.five_hour`
  = 30 min or `PLAN_STALE_MS.seven_day` = 6 h; else `fresh`. A future `observedAt` (clock skew) counts as age 0.
- **Latest reading** = the row with the greatest `observed_at` per window across all sources; ties broken by `id`
  descending (insert order) — both orders give the same figure in practice (same event, one row per window).
- **Adapter behaviour stays byte-equal**: the new callback is called inside the existing `rate_limit_event` branch
  (chat, preview) or a new one (summarise) **before** the `rejected`/`allowed_warning` handling, inside a try/catch;
  outcomes, `seenType`, `limitWarning` and journal lines do not change.

## Phase 1: Plan store, parser, freshness and read side

Driver: tdd
Driver why: the store, the parser and the classification are absent and pure or temp-file rows can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (new track in the image); **`deploy/` affected: no**. No rendered UI, no route.

### Changes Required:

#### 1. The track

**File**: `src/core/db/plan-migrations/0001_plan.sql` (new)

**Intent**: a separate optional database the previous image never opens, created only by the first write.

**Contract**: `CREATE TABLE IF NOT EXISTS readings (id INTEGER PRIMARY KEY, observed_at TEXT NOT NULL, source TEXT NOT
NULL CHECK (source IN ('summarise','summarise_post','chat','share','preview')), window TEXT NOT NULL CHECK (window IN
('five_hour','seven_day')), utilization REAL NOT NULL CHECK (utilization >= 0), resets_at TEXT NOT NULL, status TEXT,
origin TEXT NOT NULL CHECK (origin IN ('unified','top_level')))` + `CREATE INDEX IF NOT EXISTS readings_window_at ON
readings (window, observed_at)`. Header comment as in `usage` 0001 (numbers and fixed words only; ISO UTC; IF NOT
EXISTS because two first writers can both apply it). Times ISO UTC text.

#### 2. The store

**File**: `src/core/db/plan.ts` (new), test `src/core/db/plan.test.ts` (new)

**Intent**: write and read readings with the `usage.ts` handle discipline.

**Contract**: `planMigrationsDir`, `planDbPath(env)` (`join(engineRoot(env), "data", "plan.db")`, null without a root —
the same resolver as `usageDbPath`, so the portal reads `AI_DIGEST_ENGINE_ROOT` and the CLI `AI_DIGEST_ROOT`), `closePlanDbs()`,
`recordPlanReadings(env, readings: PlanReading[], source: UsageSource, now: Date): number` (one transaction, returns
rows written, creates the file; also deletes rows with `observed_at` older than 35 days), `withPlanRead<T>(env, fn)` →
`{ok:true,value} | {ok:false,state:"none"|"busy"|"unavailable"}` (read-only, never creates or migrates),
`latestPlanReadings(db): Partial<Record<PlanWindow, StoredPlanReading>>`.

#### 3. Parser and classification

**File**: `src/core/usage/plan.ts` (new), test `src/core/usage/plan.test.ts` (new), fixture
`src/core/usage/recordings/rate-limit-event.json` (new; the live probe event of research § C with the reset times
kept as numbers, no account data)

**Intent**: one pure parser for all adapters and one classification S-03 will import.

**Contract**: `type PlanWindow = "five_hour" | "seven_day"`; `interface PlanReading { window; utilization: number
/* 0–1 */; resetsAt: Date; status: string | null; origin: "unified" | "top_level" }`;
`planReadingsOf(info: unknown): PlanReading[]` (rules of § Critical Implementation Details); `type PlanRecorder =
(readings: PlanReading[]) => void`; `PLAN_STALE_MS`; `classifyPlanReading(reading: {observedAt: Date; resetsAt: Date}
| null, window, now): "fresh" | "stale" | "unknown"`. No I/O.

#### 4. Read side

**File**: `src/core/status/plan.ts` (new), test `src/core/status/plan.test.ts` (new)

**Intent**: the one view both surfaces read.

**Contract**: `readPlanStatus(env, now): PlanStatus`, never throws; `PlanStatus = { state: "ok" | "none" | "busy" |
"unavailable"; windows: Record<PlanWindow, PlanWindowView> }` where `PlanWindowView = { freshness; utilization: number
| null; resetsAt: Date | null; observedAt: Date | null; ageMs: number | null; source: string | null }`; `none`, `busy`
and `unavailable` give both windows `unknown` with nulls.

#### 5. Image and docs

**File**: `next.config.ts`, `scripts/image-smoke.sh`, `AGENTS.md`

**Intent**: ship the track in the portal bundle and the image; document the store.

**Contract**: `"src/core/db/plan-migrations/*.sql"` in `outputFileTracingIncludes["/*"]`; an image-smoke twin of the
usage check printing `PASS: plan track in the image`; AGENTS.md Project Structure gains a „Plan reading
(`plan-usage-meter`)” bullet naming `data/plan.db` (own forward-only track, created by the first write, readers answer
absent, not backed up, a separate file so the previous image never opens it), `src/core/db/plan.ts`,
`src/core/usage/plan.ts` (`planReadingsOf`, `classifyPlanReading`, bounds 30 min / 6 h) and
`src/core/status/plan.ts` `readPlanStatus`; the `next.config.ts` track list sentence names `plan-migrations`.

### Success Criteria:

#### Automated Verification:

- `plan.test.ts` (db): absent file → `none`, nothing created by a reader; first write creates the file; re-applying
  0001 on an existing file is a no-op; a newer `user_version` → `unavailable` for the reader; latest per window across
  sources; prune of rows older than 35 days; CHECKs refuse an unknown window/source and a negative utilization
- `usage/plan.test.ts`: the recorded fixture gives two readings (0.23 / 0.31, `origin=unified`); top-level fallback
  for `five_hour`/`seven_day` only; ignored keys (`seven_day_opus`, `overage`); missing/NaN/negative utilization or
  missing reset → no window; seconds vs milliseconds; `null`/string/array input → `[]`; classification fresh / stale
  at each bound ±1 ms / unknown on no reading and on a passed reset / future `observedAt`
- `status/plan.test.ts`: ok with one window read and the other unknown; none/busy/unavailable never throw
- Deliberate breaks (drop the `unifiedWindows` branch; compare `>=` instead of `>` at the stale bound; let the
  reader open with `openDatabase`) each turn a named row red, restored; meta-check recorded in handoff §3
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the plan track line, twin of the line `PASS: usage track in the image` seen in `scripts/ci-local.sh --log 35fc17f174a64c9953e3947bd63964492b690c2b image` — regex `^PASS: plan track in the image$` in the merge sha's image log

**Implementation Note**: phase commit only on the local gate.

---

## Phase 2: Engine capture and the usage CLI

Driver: tdd
Driver why: the summarise adapter has no `rate_limit_event` branch and fake-`query` rows can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes**; **`deploy/` affected: test-only fixtures file comment**. No rendered UI, no route.

### Changes Required:

#### 1. Summarise adapter

**File**: `src/core/summarise/agent.ts`, test `src/core/summarise/agent.test.ts`

**Intent**: capture the plan windows of every attempt without touching result parsing or error classification.

**Contract**: `Summariser` opts gain `onPlan?: PlanRecorder`; `attempt` gains a `rate_limit_event` branch that calls
`onPlan(planReadingsOf(m.rate_limit_info))` when the list is non-empty, inside a try/catch (a fault never changes an
outcome). No other branch changes.

#### 2. Engine recording and the journal word

**File**: `src/core/run-summarise.ts`, test `src/core/run-summarise.test.ts`

**Intent**: store each reading with its source and show in the journal that capture works in production.

**Contract**: `RunSummariseDeps` gains an optional `recordPlan` (default `recordPlanReadings`); each call passes
`onPlan` bound to `summarise`/`summarise_post`; a write fault sets a flag, never changes the exit. The closing
`summarise:` line ends `${usageWords()} plan=<rows written|record_failed>` (`plan=0` when no event or nothing
waiting); every full-line expectation in the test (e.g. `NOTHING_LINE`) gains ` plan=0`.

#### 3. Seam rows

**File**: `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts` (fixture lines only)

**Intent**: prove the wrapper's summarise EREs still match a line ending ` plan=<n>`.

**Contract**: the comment above `SUMMARISE_VERDICT_WINDOW_ERE` names ` plan=` as informational, not parsed; real-line
rows in `run-summarise.test.ts` for `SUMMARISE_VERDICT_WINDOW_ERE` and `SUMMARISE_EXHAUSTED_ERE` against a real closing
line with ` plan=2` and with ` plan=record_failed` (`SUMMARISE_SETTINGS_WORD_ERE` reads the header line, which this
phase does not change; its existing row stays as is). No ERE change, no wrapper change.

#### 4. The usage CLI and the week's known count

**File**: `src/core/run-usage.ts`, `src/core/db/week-cost.ts`, `src/core/status/usage.ts`, tests
`src/core/run-usage.test.ts`, `src/core/db/week-cost.test.ts` (or the existing test that covers `weekSummaryCost`)

**Intent**: FR-015 parity — the CLI shows the same plan view as the card; close follow-up #6.

**Contract**: after the `usage: source=` lines (and also after `usage: none`, which no longer returns early), two
lines in window order: `usage: plan window=<five_hour|seven_day> state=<fresh|stale|unknown> utilization=<0-100
integer|-> resets_at=<ISO|-> age_min=<n|-> source=<s|->`, from `readPlanStatus`; a plan store `busy|unavailable`
prints the lines with `state=unknown` and ` store=<word>` appended, exit unchanged. `WeekCost` gains `known: number`
(rows with a numeric `cost_usd`); the `usage: week=` line gains ` known=<n>` at its end (`known=-` when unreadable);
`UsageStatusOk.week` gains `known` (update the `toEqual` rows of `src/core/status/usage.test.ts`).

#### 5. Docs

**File**: `AGENTS.md`

**Intent**: document the new engine word and CLI lines.

**Contract**: `pnpm run summarise` entry: the closing line ends ` usage=<ok|record_failed> plan=<n|record_failed>`
(rows written to `data/plan.db`); `pnpm run usage` entry: the two `usage: plan …` lines and ` known=<n>` on
`usage: week=`.

### Success Criteria:

#### Automated Verification:

- `summarise/agent.test.ts`: a live-shaped event before the result calls `onPlan` with two readings; an event without
  windows does not call it; a throwing `onPlan` leaves the outcome equal; existing rows unchanged
- `run-summarise.test.ts`: ` plan=2` after one call with the event (rows stored with `summarise` / `summarise_post`),
  ` plan=0` with nothing waiting, ` plan=record_failed` with a throwing `recordPlan` and exit unchanged; the two closing-line
  EREs match the new real lines
- `run-usage.test.ts`: plan lines after source lines and after `usage: none`; fresh/unknown/store rows; ` known=` on
  the week line; `week-cost` `known` counts only numeric costs
- Deliberate breaks (skip the `onPlan` call; put ` plan=` before ` usage=`; let `usage: none` return early) each red,
  restored; meta-check recorded
- `git diff --stat main -- deploy/systemd/ai-digest-run.sh deploy/ops` empty
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 3: Portal capture, the E2E fake event and the ops word

Driver: tdd
Driver why: the chat and preview adapters drop the windows and fake-`query` rows plus a `bindPlan` row can fail first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (portal); **`deploy/` affected: yes** (`deploy/ops/ad-ops-root` word list → the
orchestrator's `DEPLOY_CMD` reinstall carries it). No rendered UI, no route.

### Changes Required:

#### 1. Chat and preview adapters

**File**: `src/core/chat/agent.ts`, `src/core/settings/preview-agent.ts`, tests `src/core/chat/agent.test.ts`,
`src/core/settings/preview-agent.test.ts`

**Intent**: hand the windows to the caller; every existing behaviour byte-equal.

**Contract**: `ChatAgentInput` and `PreviewAgentInput` gain `onPlan?: PlanRecorder`; inside the existing
`rate_limit_event` branch, before the status handling, `onPlan(planReadingsOf(info))` when non-empty, in a try/catch.

#### 2. Portal binding

**File**: `src/core/usage/record.ts` (sibling `bindPlan`), test `src/core/usage/record.test.ts` (or a new
`plan-record.test.ts`); wiring in `src/core/chat/turn.ts`, `src/core/chat/share.ts`, `src/core/settings/preview.ts`

**Intent**: the portal writes readings like usage, never throws into a turn and never touches the pool breaker.

**Contract**: `bindPlan(env, source: "chat"|"share"|"preview", deps: {now; log?; record?}): { onPlan: PlanRecorder }`;
a fault logs `portal: plan_db=error | <Name CODE>` once per binding through `portalLog`, never calls
`noteUsageWriteFault`/`noteUsageWriteOk`. The three callers pass `onPlan` next to `onUsage`; `src/core/chat/share.ts`
and `preview.ts` change only that line (follow-up `2026-11-17-usage-metering` #3 not fired beyond the wiring).

#### 3. E2E fake

**File**: `src/core/chat/e2e-query.ts`, test `src/core/chat/query-source.test.ts`

**Intent**: give the browser test a deterministic reading.

**Contract**: every normal answer (chat, share and preview, `[e2e:warning]` included) first yields
`{type:"rate_limit_event", rate_limit_info:{status:"allowed", rateLimitType:"five_hour", resetsAt:<now+1 h s>,
unifiedWindows:{five_hour:{utilization:0.42, resetsAt:<now+1 h s>, status:"allowed"}, seven_day:{utilization:0.17,
resetsAt:<now+3 d s>, status:"allowed"}}}}`; `[e2e:limit]`, `[e2e:auth]`, `[e2e:error]` unchanged. The test row that
asserts „no rate_limit_event on a normal answer” becomes „exactly one `allowed` event with both windows”.

#### 4. Ops word

**File**: `deploy/ops/ad-ops-root`, test `deploy/ops/ad-ops.test.ts`

**Intent**: `ssh ad-ops runs` shows a plan write fault.

**Contract**: the `runs` portal-word alternation gains `plan_db=` (after `usage_db=`); a test row with a journal line
`portal: plan_db=error | SqliteError SQLITE_FULL` printed by `runs`.

#### 5. Docs

**File**: `AGENTS.md`

**Intent**: document the portal capture and the new journal word.

**Contract**: the plan bullet gains the portal side (`bindPlan`, `portal: plan_db=error | <Name CODE>`, never part of
the chat pool breaker); the `ssh ad-ops runs` word list gains `plan_db=`; the item-chat bullet names the fake's
`allowed` event with fixed windows.

### Success Criteria:

#### Automated Verification:

- `chat/agent.test.ts` and `preview-agent.test.ts`: windows passed on `allowed`, `allowed_warning` and `rejected`
  events; outcomes, `limitType`, `limitWarning` and journal words equal to today's for the existing event rows; a
  throwing `onPlan` changes nothing
- `bindPlan` rows: one row per window with the bound source; a fault logs `portal: plan_db=error | <Name CODE>` once
  for two faults; the usage write breaker state is untouched (`write-faults` stays closed-free)
- `turn.ts`/`share.ts`/`preview.ts` tests: a fake answer stores readings under `chat`/`share`/`preview`
- `query-source.test.ts`: the new event row; limit/warning/auth/error rows unchanged
- `deploy/ops/ad-ops.test.ts`: the `plan_db=` row
- Deliberate breaks (feed the breaker from `bindPlan`; call `onPlan` after the `rejected` return; drop `plan_db=` from
  the `ad-ops-root` alternation) each red, restored; meta-check recorded
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green with the `ad-ops-root` change — line `ALL PASSED` seen in `scripts/ci-local.sh --log 35fc17f174a64c9953e3947bd63964492b690c2b ops-check` (regex `^ALL PASSED$`)

**Implementation Note**: phase commit only on the local gate.

---

## Phase 4: Dashboard plan tiles, seed, docs and the seam sweep

Driver: impl
Driver why: a server-component view over a finished read side, with copy and layout, not a test-led logic change.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (portal); **`deploy/` affected: no**. Rendered UI: the dashboard „Przegląd” card
`usage`.

### Changes Required:

#### 1. Card

**File**: `src/app/dashboard/usage-card.tsx`, test `src/app/dashboard/usage-card.test.ts`; formatting in
`src/lib/usage-format.ts` (client-safe: `formatPercent`, `formatAge`), Warsaw time through `src/lib/warsaw-clock.ts`

**Intent**: show both windows with their age in every branch of the card, cautious for stale and unknown.

**Contract**: `UsageCard({ usage, plan }: { usage: UsageStatus; plan: PlanStatus })`; a row of two `StatTile`s
(`sm:grid-cols-2`) rendered in both the placeholder branch and the ok branch, each tile inside a wrapper `<div>` carrying
`data-plan-window=<window>` and `data-plan-freshness=<freshness>` (`StatTile` passes no data attributes; do not widen its
props): label „Plan: okno 5 h” / „Plan: okno 7 dni”; value `23 %` (rounded
`utilization*100`, `—` when unknown); detail fresh „odczyt sprzed 12 min · reset 21:50” (7 d: „· reset pt 21:50”),
stale „nieaktualny odczyt sprzed 3 h · reset …” with the tile `muted`, unknown „brak odczytu” `muted`. One note under
the tiles: „Odczyt pochodzi z ostatniego wywołania Claude przez aplikację; użycie poza nią zmienia plan bez śladu
tutaj.” Week tile detail gains „, koszt znany dla <known>” only when `known < summaries`. Existing titles, notes,
`data-usage-source` and tile labels unchanged. A `DESIGN-GAP` comment beside DESIGN-GAP 18 names the tiles, labels,
details and note as proposed copy. Existing tokens and `StatTile`/`Card` only; no new colour.

#### 2. Wiring

**File**: `src/app/page.tsx`, `src/app/dashboard/dashboard-view.tsx`, `src/app/dashboard/dashboard-view.test.ts` (its
props fixture gains `plan`), `src/app/usage-imports.test.ts`

**Intent**: read the plan status in the same request-time pass and pass it down.

**Contract**: `readPlanStatus(process.env, now)` beside `readUsageStatus`; `DashboardView` prop `plan: PlanStatus`;
`src/core/status/plan.ts` added to the allowed server-surface imports, `src/lib/usage-format.ts` stays free of
`src/core`.

#### 3. Seed

**File**: `tests/e2e/support/engine-seed.ts`

**Intent**: a leftover reading of an earlier suite must not make the card fresh.

**Contract**: the usage-file deletion loop also removes `plan.db`, `plan.db-wal`, `plan.db-shm`.

#### 4. Copy note, docs and the seam sweep

**File**: `context/changes/plan-usage-meter/change.md`, `AGENTS.md`

**Intent**: record the DESIGN-GAP; describe the surface; leave no duplicate or stale text behind.

**Contract**: `change.md` `## Portal, design and copy` gains one bullet naming every proposed string and `[human]` row
4.6. AGENTS.md plan bullet gains the dashboard tiles (`data-plan-window`, `data-plan-freshness`) and the E2E seed
deletion. Sweep: one parser (`planReadingsOf`) and one freshness rule (`classifyPlanReading`) — no second copy in the
adapters, `run-usage.ts` or the card; one `plan.db` path builder; no stale comment in `usage-card.tsx` (DESIGN-GAP 18
text still true), `extract.ts`, `record.ts`, `e2e-query.ts`; `2026-11-17-usage-metering` follow-ups #5 and #6 marked
closed by this change in `follow-ups/review-fixes.md` (new file) with the carried usage-API follow-up and its trigger;
the same file gives one status line (closed earlier, closed here, or carried with a reason) for each older follow-up
whose trigger this slice fires by its edits: `2026-11-11-observability-fixes` #14 and `2026-11-11-markdown-weekly-digest`
#7 (`scripts/image-smoke.sh`), `2026-11-13-portal-backup-watch` § 4, `2026-11-15-portal-audit-fixes` F4 and
`2026-11-13-run-and-source-status` #8 (`cmd_runs`), `2026-11-17-filters-prompts-model` #13 (the `portal:` word list),
`2026-11-22-signal-portal` „E2E specs other than signal-portal reach i.ytimg.com” (`tests/e2e/`).

### Success Criteria:

#### Automated Verification:

- `usage-card.test.ts`: fresh, stale and unknown tiles in the ok branch and in each placeholder branch; `—` and
  „brak odczytu” for unknown; existing rows unchanged; the week `known` detail only when lower
- `usage-imports.test.ts` and `scripts/ui-literals.test.ts` green (no literal colour, no bracketed value)
- Seam sweep greps: `planReadingsOf` and `classifyPlanReading` defined once and called from the adapters/read side
  only; `plan.db` named only in `src/core/db/plan.ts`, the seed and docs
- Deliberate break (drop the plan row from the placeholder branch) turns a named card row red, restored; meta-check
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 (no existing selector or
  text changed: `run-and-source-status.spec.ts`, `usage.spec.ts` UM-E4)

#### Manual Verification:

- [human] Owner accepts the Polish copy: „Plan: okno 5 h”, „Plan: okno 7 dni”, „odczyt sprzed …”, „nieaktualny odczyt …”, „brak odczytu”, the note under the tiles and „koszt znany dla …”
- [visual] Dashboard card „Zużycie Claude” with the plan tiles, states fresh (after one fake chat turn) and unknown (fresh seed), both themes, 1280 and 400 px (plus 1000 px for the sidebar), against the accepted `2026-11-22-signal-portal` gate shots; stale is covered by the card unit row (not reachable through the product without waiting 30 min)
- [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md plan bullet, summarise/usage entries and the ad-ops word list match the code; follow-ups file written

**Implementation Note**: phase commit only on the local gate.

---

## Phase 5: Browser proof of the plan reading

Driver: e2e
Driver why: the risk crosses the chat adapter, `plan.db` and the rendered dashboard, built in Phases 3–4, and E2E=on.
Full e2e in phase gate: yes

### Overview

No test-plan risk id covers it (`context/foundation/test-plan.md` § 2 lists engine risks #1–#7 only); the spec carries
the slice id `plan-usage-meter PU-E1/PU-E2`. Modelled on `tests/e2e/usage.spec.ts`.

Placement (plan-review F1): the `chromium` project runs `item-chat.spec.ts`, whose fake turns write a fresh reading, so
„no reading” holds only before `chromium`; and the name `plan-usage.spec.ts` would be caught by the unanchored
`usage\.spec\.ts` of the `usage` project's `testMatch` and the `chromium` `testIgnore`. Deleting `plan.db` from the spec
does not work either: the portal keeps one cached read-only handle per path (`readOnlyHandle`), which still sees the
unlinked file. Hence a spec named `plan-reading.spec.ts` in its own project that runs between `setup` and `chromium`.

### Changes Required:

#### 1. Spec

**File**: `tests/e2e/plan-reading.spec.ts` (new), `playwright.config.ts` (new project `plan-reading`: `testMatch:
/plan-reading\.spec\.ts/`, `dependencies: ["setup"]`, owner `storageState`; `chromium` gains `plan-reading\.spec\.ts`
in its `testIgnore` and `dependencies: ["plan-reading"]`; a comment like the other projects' says why), `AGENTS.md`
(`tests/e2e/` bullet names the project)

**Intent**: prove end to end that a call's windows reach the owner's card, and that no reading shows as unknown.

**Contract**: PU-E1: with no reading, the card region „Zużycie Claude” shows both plan tiles with
`data-plan-freshness="unknown"` and „brak odczytu”. PU-E2: `clearChatPause()`, one fake chat turn on a seeded item,
then `/`: the 5 h tile shows „42 %” and the 7 d tile „17 %”, both `data-plan-freshness="fresh"`, detail starting
„odczyt sprzed”. Order inside the file (`test.describe.serial`) so PU-E1 runs before the turn; the turn uses a seeded
item and a new thread that no later spec counts (check `item-chat.spec.ts` and `usage.spec.ts` thread assertions before
choosing; the fake's 1 201 tokens stay far below every pool); selectors by role, region name and the `data-plan-*`
attributes, never by CSS class.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/plan-reading.spec.ts` green (2 passed; the run includes its `setup` dependency)
- Deliberate break (fake utilization 0.42 → 0.43, or the card reading `plan` from `usage`) turns PU-E2 red, restored;
  quoted in handoff §3 before the spec is committed
- Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 2

#### Manual Verification:

- [reviewer] (CI at ship) ci-local e2e: the whole suite green with the new spec — line `112 passed` seen in `scripts/ci-local.sh --log 35fc17f174a64c9953e3947bd63964492b690c2b e2e` (regex `^\s+[0-9]+ passed`), expected baseline + 2
- [human] After the first nightly run in production, the `summarise:` closing line shows ` plan=` above 0 and the dashboard card shows a fresh 5 h reading the next morning; if it stays `plan=0` while summaries succeed, open the usage-API fallback follow-up — blocks: S-03
- [human] Owner confirms the freshness bounds (5 h window: stale after 30 min; 7 d window: stale after 6 h; unknown after the window's reset) before S-03 gates guests on them — blocks: S-03

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Phase 1: `src/core/db/plan.test.ts`, `src/core/usage/plan.test.ts` (recorded fixture), `src/core/status/plan.test.ts`.
- Phase 2: `src/core/summarise/agent.test.ts`, `src/core/run-summarise.test.ts` (seam rows), `src/core/run-usage.test.ts`.
- Phase 3: `src/core/chat/agent.test.ts`, `src/core/settings/preview-agent.test.ts`, `bindPlan` rows, the turn/share/
  preview tests, `src/core/chat/query-source.test.ts`, `deploy/ops/ad-ops.test.ts`.
- Phase 4: `src/app/dashboard/usage-card.test.ts`, `src/app/usage-imports.test.ts`.

### Integration Tests:

- `run-summarise.test.ts` and the turn tests run over temporary roots (real `plan.db` written and read back).
- Phase 5 E2E through the chat fake; the full suite, the image smoke and the ops checks at impl-review and CI.

### Manual Testing Steps:

1. Visual gate of the card (Phase 4 row).
2. First nightly production run: ` plan=` above 0, card fresh next morning.
3. Owner reads the copy and the freshness bounds.

## Performance Considerations

One small INSERT per window per event (two rows per call) and a 35-day prune in the same transaction; the dashboard
adds one indexed read per window. Negligible against the call itself.

## Migration Notes

New optional file `data/plan.db`, track `src/core/db/plan-migrations/` with one idempotent file. The previous image
(1eecf49) has no reader or writer of it, so a rollback never opens it; `usage.db`, `chat.db`, `share.db`,
`settings.db`, `runs.db`, `portal.db` and the engine track keep their lengths. Out of the backup (explicit file list in
`src/core/run-backup.ts`; wrapper and Pi regexes unchanged): losing it restarts the week of measurement only.
`deploy/ops/ad-ops-root` changes (Phase 3), so the ship's `DEPLOY_CMD` reinstall carries it. The migration-on-data
proof is the orchestrator's gate after Phase 1.

## References

- Research: `context/changes/plan-usage-meter/research.md`; identity and claims: `change.md`
- PRD v4 FR-023, FR-024, FR-029, § Constraints, Open Question 2; roadmap `### S-01`, `### S-03`
- Format: `context/archive/2026-11-27-digest-always-one-pick/plan.md`
- Pattern: `src/core/db/usage.ts` `recordCall`, `withUsageRead`; `src/core/usage/record.ts` `bindUsage`;
  `src/core/summarise/agent.ts` `createAgentSummariser`; `src/core/chat/agent.ts` `createChatAgent`, `parseResetsAt`
- Follow-ups: `context/archive/2026-11-17-usage-metering/follow-ups/review-fixes.md` #3–#7;
  `2026-11-16-chat-share-obs-fixes` (usage API)

## Open Risks & Assumptions

- `unifiedWindows` is undocumented; the server's setup token was not observed (research Open Question 1). Mitigated by
  the fixture test, the ` plan=` word and the `[human]` production row; fallback = the experimental usage API.
- A call that hits a 429 without an event leaves the previous reading in place; it ages into `stale`, which is the
  cautious direction.
- The owner's use of Claude outside the app moves the plan without a trace here; the card note says so.

## Known risks

- (plan-review F6) Phase 3 changes the E2E fake (`e2e-query.ts`: an `allowed` event before every normal answer) and the
  turn/share/preview wiring that the browser suite runs through, with `Full e2e in phase gate: no` (it edits no rendered
  UI and no route file). The first full E2E run is Phase 4's gate: a red there in a chat, share or settings-preview spec
  is to be attributed to Phase 3 first (the event sets `seenType` on an `allowed` event exactly as before, so no
  journal word should change).
- (plan-review F7) The 35-day prune runs inside every write transaction; two writers (engine container and portal) may
  both prune — harmless (idempotent `DELETE`), and a `SQLITE_BUSY` on the write is a `plan=record_failed` /
  `portal: plan_db=error` word, never an outcome change.

## Autonomous decisions

- **Source = `rate_limit_event` `unifiedWindows`, top-level fallback; usage API not used** (research). Rejected: the
  experimental usage API (scope unverified for the setup token, an extra fetch per call, labelled unstable). Would
  change: production `plan=0` with successful calls.
- **Capture through an injected `onPlan` callback, not an outcome field** (research proposed `planReading?` on the
  outcome). Why: the adapters return from many branches (limit, auth, error, abort); a callback beside `onUsage` keeps
  every reading without touching each return, and keeps the summarise result/classification code (with its carried
  follow-ups) unedited. Would change: plan-review finding the callback hides a reading from a path that matters.
- **One row per window per event, latest by `observed_at`** (not one buffered reading per call). Why: an aborted or
  failed call still keeps what it saw; rows are tiny and pruned at 35 days. Would change: row volume becoming visible.
- **Store `data/plan.db`, own track, out of the backup, no readiness line** (research). `[human-review]`: losing the
  file loses the measured week S-03 waits for; the owner may want it backed up (then the wrapper/Pi regexes and
  follow-up `usage-metering` #4 fire). Would change: the owner asking for the backup.
- **Freshness bounds 30 min (5 h) / 6 h (7 d), unknown after the reset** `[human-review]`: the PRD names no number;
  proposal in one module for S-03 to tighten. `[human]` row 5.6 — blocks: S-03. Would change: the owner's bound.
- **S-01 refuses nothing** (change.md decision 2): no guests exist; PRD OQ 2 sets thresholds after the week of data;
  FR-029 keeps the owner's chat. Would change: the owner asking for an owner-side breaker now.
- **Plan writes never feed the chat-pool write breaker**; a portal fault is one `portal: plan_db=error` line and it
  is added to the `ad-ops-root runs` word list (a reinstall the ship already performs). Rejected: a readiness word
  (every readiness consumer would change). Would change: S-03 making a plan-store fault close the guests' gate.
- **Follow-up #6 (`known` on the week) in, Phase 2 and the card**: its trigger fires on these files and it is one
  count. Ride-along `AUTH_ERRORS` (#1 of `summarise-failure-visibility`) out: trigger not fired.
- **Five phases**: research's shape kept, the read side folded into Phase 1 and the CLI into Phase 2 (every phase pays
  a fixed gate cost), the browser proof split out as an `e2e` phase after the seam sweep (the skill's rule). Would
  change: plan-review finding Phase 3 too large for one agent.
- **E2E fake emits the event on every normal answer** (fixed 0.42 / 0.17). Why: deterministic browser proof without a
  new marker. Would change: an existing spec asserting the absence of the event (only the unit row does; updated).
- **Copy and placement are a DESIGN-GAP proposal** inside the existing card; `[human]` row 4.6. Would change: a Signal
  screen for plan usage.
- **Roadmap**: S-01 `Status: ready → planning` (At a glance row and the `### S-01` block), committed with this plan.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Plan store, parser, freshness and read side

#### Automated

- [x] 1.1 plan.test.ts (db): absent/none, lazy create, idempotent 0001, too-new reader, latest per window, prune, CHECKs — cc55698
- [x] 1.2 usage/plan.test.ts: recorded fixture, top-level fallback, ignored keys, invalid values, units, classification bounds — cc55698
- [x] 1.3 status/plan.test.ts: ok with one window unknown; none/busy/unavailable never throw — cc55698
- [x] 1.4 Deliberate breaks (unifiedWindows branch, stale bound, reader opener) red then restored, meta-check recorded — cc55698
- [x] 1.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — cc55698

#### Manual

- [x] 1.6 [reviewer] (CI at ship) ci-local image: `scripts/image-smoke.sh` prints the plan track line, twin of the line `PASS: usage track in the image` seen in `scripts/ci-local.sh --log 35fc17f174a64c9953e3947bd63964492b690c2b image` — regex `^PASS: plan track in the image$` in the merge sha's image log — CI ci-local@bc78fb7

### Phase 2: Engine capture and the usage CLI

#### Automated

- [x] 2.1 summarise/agent.test.ts: onPlan with two readings, none without windows, throwing onPlan leaves the outcome — 0cbef4b
- [x] 2.2 run-summarise.test.ts: plan=2 / plan=0 / plan=record_failed, sources stored, two closing-line EREs match the new lines — 0cbef4b
- [x] 2.3 run-usage.test.ts: plan lines after source lines and after usage: none, store rows, known= on the week line — 0cbef4b
- [x] 2.4 Deliberate breaks (onPlan call, plan= placement, usage: none early return) red then restored, meta-check recorded — 0cbef4b
- [x] 2.5 Wrapper and deploy/ops unchanged — 0cbef4b
- [x] 2.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 0cbef4b

### Phase 3: Portal capture, the E2E fake event and the ops word

#### Automated

- [x] 3.1 chat/agent.test.ts and preview-agent.test.ts: windows on every status, existing outcomes and words equal, throwing onPlan — 4920abc
- [x] 3.2 bindPlan rows: bound source, one log line for two faults, usage write breaker untouched — 4920abc
- [x] 3.3 turn/share/preview tests store readings under their source — 4920abc
- [x] 3.4 query-source.test.ts: one allowed event with both windows on a normal answer; other markers unchanged — 4920abc
- [x] 3.5 ad-ops.test.ts: plan_db= row printed by runs — 4920abc
- [x] 3.6 Deliberate breaks (breaker fed, onPlan after rejected return, plan_db= dropped) red then restored, meta-check recorded — 4920abc
- [x] 3.7 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100; E2E skipped — 4920abc

#### Manual

- [x] 3.8 [reviewer] (CI at ship) ci-local ops-check: shellcheck and the installer container test stay green with the `ad-ops-root` change — line `ALL PASSED` seen in `scripts/ci-local.sh --log 35fc17f174a64c9953e3947bd63964492b690c2b ops-check` (regex `^ALL PASSED$`) — CI ci-local@bc78fb7

### Phase 4: Dashboard plan tiles, seed, docs and the seam sweep

#### Automated

- [x] 4.1 usage-card.test.ts: fresh/stale/unknown tiles in the ok and placeholder branches, existing rows unchanged, known detail — c4388f2
- [x] 4.2 usage-imports.test.ts and ui-literals.test.ts green — c4388f2
- [x] 4.3 Seam sweep greps: one parser, one freshness rule, plan.db named once in src — c4388f2
- [x] 4.4 Deliberate break (plan row dropped from the placeholder branch) red then restored, meta-check recorded — c4388f2
- [x] 4.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 0 — c4388f2

#### Manual

- [x] 4.6 [human] Owner accepts the Polish copy: „Plan: okno 5 h”, „Plan: okno 7 dni”, „odczyt sprzed …”, „nieaktualny odczyt …”, „brak odczytu”, the note under the tiles and „koszt znany dla …” — decyzja właściciela 2026-11-29: teksty kafelków planu przyjęte bez zmian (H-065)
- [x] 4.7 [visual] Dashboard card „Zużycie Claude” with the plan tiles, states fresh (after one fake chat turn) and unknown (fresh seed), both themes, 1280 and 400 px (plus 1000 px for the sidebar), against the accepted `2026-11-22-signal-portal` gate shots; stale is covered by the card unit row (not reachable through the product without waiting 30 min) — fresh + unknown × dark/light × 1280/1000/400 captured in Claude-in-Chrome, `reviews/visual-review.md` VISUAL: PASS
- [x] 4.8 [reviewer] Seam sweep: duplicated helpers, stale comments, AGENTS.md plan bullet, summarise/usage entries and the ad-ops word list match the code; follow-ups file written — a0541e8

### Phase 5: Browser proof of the plan reading

#### Automated

- [x] 5.1 plan-reading.spec.ts green in its own project before chromium (PU-E1 unknown, PU-E2 fresh 42 % / 17 %) — 64ad644
- [x] 5.2 Deliberate break (fake utilization or card source) turns PU-E2 red, restored, quoted in handoff §3 — 64ad644
- [x] 5.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E baseline + 2 — 64ad644

#### Manual

- [x] 5.4 [reviewer] (CI at ship) ci-local e2e: the whole suite green with the new spec — line `112 passed` seen in `scripts/ci-local.sh --log 35fc17f174a64c9953e3947bd63964492b690c2b e2e` (regex `^\s+[0-9]+ passed`), expected baseline + 2 — CI ci-local@bc78fb7
- [x] 5.5 [human] After the first nightly run in production, the `summarise:` closing line shows ` plan=` above 0 and the dashboard card shows a fresh 5 h reading the next morning; if it stays `plan=0` while summaries succeed, open the usage-API fallback follow-up — blocks: S-03 — zweryfikowane 2026-12-02: kafel „Plan: okno 7 dni” 4 % z odczytu nocnego przebiegu; fallback niepotrzebny (H-077)
- [x] 5.6 [human] Owner confirms the freshness bounds (5 h window: stale after 30 min; 7 d window: stale after 6 h; unknown after the window's reset) before S-03 gates guests on them — blocks: S-03 — decyzja właściciela 2026-11-29: progi świeżości przyjęte: 30 min dla okna 5 h, 6 h dla okna 7 dni, po resecie okna „brak odczytu” (H-066)

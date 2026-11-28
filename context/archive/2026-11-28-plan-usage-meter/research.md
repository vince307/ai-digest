---
date: 2026-11-28T19:33:00Z
researcher: Claude (autonomous run 2026-11-28-m3, /10x-research step)
git_commit: 26fbc587eb365757ca6640e036ac02302db44126
branch: feat/plan-usage-meter
repository: ai-digest
topic: "Which source gives the plan-utilisation windows (5 h, 7 d) on each Claude call, and how to store and show the last known reading with its age (S-01 plan-usage-meter, PRD v4 FR-023)"
tags: [research, agent-sdk, rate-limit, usage, plan-db, dashboard, usage-card]
status: complete
last_updated: 2026-11-28
last_updated_by: Claude (autonomous run 2026-11-28-m3)
---

# Research: plan-utilisation reading for S-01 `plan-usage-meter`

**Date**: 2026-11-28T19:33:00Z
**Researcher**: Claude (autonomous run 2026-11-28-m3)
**Git Commit**: 26fbc587eb365757ca6640e036ac02302db44126
**Branch**: feat/plan-usage-meter
**Repository**: ai-digest

## Research Question

From `change.md` § Key unknown: does the pinned Agent SDK 0.3.322 expose the subscription's plan-utilisation windows
(5 h and 7 days) on the calls of the engine (`summarise`, video and post) and of the portal (`chat`, `share`,
`preview`); which source is reliable — `rate_limit_event` messages or the experimental usage API on `Query`; what
does the repo record today; how is the reading stored rollback-safely; what does the owner see; and how should the
plan be phased. PRD v4 FR-023, § Business Logic Changes, § Constraints; roadmap `### S-01` (unknown: „Czy odczyt okien
planu jest dostępny przy każdym wywołaniu…”, Owner: plan) and `### S-03` (consumes the reading; „nieznany albo stary
odczyt wstrzymuje gości”).

## Summary

1. **Source answer: the `rate_limit_event` message, field `rate_limit_info.unifiedWindows`, gives both windows on
   every SDK `query()` that gets a model response with the plan's rate-limit headers** — evidence of three kinds:
   - **types**: `sdk.d.ts` `SDKRateLimitInfo` documents `status`, `resetsAt?`, `rateLimitType?` (one window),
     `utilization?`, `surpassedThreshold?`; `unifiedWindows` is **not** in the published type (the type has blank
     lines where internal fields were stripped). `SDKRateLimitEvent` is described „emitted when rate limit info
     changes”.
   - **bundle** (the bundled CLI binary of `@anthropic-ai/claude-agent-sdk-darwin-arm64@0.3.322`, version string
     `2.1.322`): the limits tracker class (minified `Ve`, singleton `E`) calls `emitStatusChange` from
     `extractQuotaStatusFromHeaders` when the derived limit differs from `currentLimits` **or** when any window's
     part string `j(…)` = `round(utilization*100)@resets_at:status:surpassedThreshold` differs from
     `lastEmittedWindowParts`; `lastEmittedWindowParts` starts as `{}` per process, and every SDK `query()` spawns a
     new CLI process, so the first response of each call emits one event. The frame emitter (`HA`) builds it through
     `eVt` → `gmi` → `Umr(…, {unifiedWindows: Zi(wee(), nDi())})`, where `Zi` returns
     `{five_hour?, seven_day?, seven_day_overage_included?}` each `{utilization, resetsAt, status?, surpassedThreshold?}`.
     Header values come from `anthropic-ratelimit-unified-5h-utilization` / `-7d-utilization` and `-reset`
     (fraction 0–1: `j` multiplies by 100, `deriveTrackedLimits` compares `utilization<1`; reset in epoch seconds:
     `qe` compares `resets_at` with `now/1000`).
   - **live** (1 call, § Live probe): one `rate_limit_event` arrived before the first assistant message with
     `status:"allowed"`, top-level `rateLimitType:"five_hour"`, **no** top-level `utilization`, and
     `unifiedWindows: {five_hour:{utilization:0.23,resetsAt:<epoch s>,status:"allowed"}, seven_day:{utilization:0.31,…}}`.
   Within one process a further event fires only when a window's rounded percent, reset, status or threshold changes
   (the bundle condition above), so a multi-turn call can emit more than one; S-01 takes the last one per call.
2. **The documented top-level fields alone are not enough**: with `status:"allowed"` the live event carried no
   `utilization` (live probe), and `rateLimitType` names one window. The top-level `utilization` is set only on a
   derived `allowed_warning`/`rejected` limit (bundle: `Nt` builds `{status:"allowed_warning",…,utilization}` from a
   surpassed threshold). Recommended: read `unifiedWindows` first; fall back to the top-level
   `rateLimitType`+`utilization` (only `five_hour`/`seven_day`) when `unifiedWindows` is absent; store nothing for a
   window not present (never a guessed 0).
3. **The experimental usage API works locally but is rejected as the S-01 source**:
   `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({skipBehaviors:true})` answered on the open query
   before the first model response, with `rate_limits_available:true`, `subscription_type:"max"`, `five_hour` /
   `seven_day` `{utilization: 0–100, resets_at: ISO}` and `session.total_cost_usd: 0` (live). Reasons not to use it:
   (a) `sdk.d.ts` `SDKControlGetUsageResponse.rate_limits_available` is false for „missing profile scope”, and the
   bundle's scope constants are `user:inference` (`gv`) vs `user:profile` (`p3`); the server authenticates with
   `CLAUDE_CODE_OAUTH_TOKEN` (a setup token), whose scopes this step could not observe — **unverified on the
   server**; (b) it is an extra HTTP fetch per call inside the CLI; (c) its name says „do not rely on it”. It stays
   the recorded fallback if production shows events without `unifiedWindows` (§ Open Questions 1).
4. **Server token**: the header-reading path needs `zMn(Tt())` true, where `Tt()` = `Qa() && fkt(scopes)` and `fkt`
   checks `user:inference` (bundle). A setup token is an inference token, and the existing chat already relies on
   `rate_limit_event` `rejected` in production code paths; but no production event has been observed by this step.
   The plan must add a journal word that proves capture in production (`plan=` on the `summarise:` summary line) and a
   `[human]`/run-check row on the first nightly run after deploy.
5. **Repo today records nothing of the plan windows** (inspected set: `src/core/chat/agent.ts` `createChatAgent` `run`,
   `src/core/settings/preview-agent.ts` `run`, `src/core/summarise/agent.ts` `createAgentSummariser` `attempt`,
   `src/core/usage/extract.ts`, `src/core/chat/e2e-query.ts`, `src/core/db/usage-migrations/0001_usage.sql`). The
   chat and preview adapters read `status`, `rateLimitType`, `resetsAt` only; summarise has no `rate_limit_event`
   branch.
6. **Store**: a new optional file `<root>/data/plan.db` with its own forward-only track
   `src/core/db/plan-migrations/0001_plan.sql` (idempotent `CREATE TABLE IF NOT EXISTS`, like `usage` 0001), created
   by the first writer only, readers answer „absent”. The previous image (1eecf49) never names the file, so a
   rollback cannot meet it; `usage.db` 0002 is rejected (previous image's `openDatabase` → `migrate` → `DB_TOO_NEW` in
   `recordCall`). Keep it **out of the backup** (the snapshot copies an explicit list, so an unlisted `data/` file is
   ignored; adding it would need both `SNAP_FILE_RE`/`SUMS_LINE_RE` and the Pi pull script changed).
7. **Owner surface**: extend `src/app/dashboard/usage-card.tsx` `UsageCard` (itself DESIGN-GAP 18) with two plan
   tiles and `pnpm run usage` (`src/core/run-usage.ts` `runUsage`) with `usage: plan …` lines; the Signal kit has no
   view or copy for it → DESIGN-GAP proposal + `[human]` row. Classification `fresh|stale|unknown` is a pure exported
   function for S-03.
8. **Phases**: 5 coarse phases (§ Proposed phase shape); phases 4 (CLI/read side, no route) and 5 (dashboard card,
   E2E) — only phase 5 touches rendered UI and a route.

## Detailed Findings

### A. SDK types (0.3.322, `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`)

- `SDKRateLimitEvent` — `{type:'rate_limit_event', rate_limit_info: SDKRateLimitInfo, uuid, session_id}`, doc
  „Rate limit event emitted when rate limit info changes.”
- `SDKRateLimitInfo` — `status: 'allowed'|'allowed_warning'|'rejected'`, `resetsAt?: number`,
  `rateLimitType?: 'five_hour'|'seven_day'|'seven_day_opus'|'seven_day_sonnet'|'seven_day_overage_included'|'overage'`,
  `utilization?: number`, overage fields, `surpassedThreshold?`; scale and unit undocumented in the type; blank lines
  mark stripped internal members (no `unifiedWindows`).
- `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET(opts?: {skipBehaviors?})` →
  `SDKControlGetUsageResponse` (`rate_limits.five_hour|seven_day {utilization 0-100 | null, resets_at ISO | null}`;
  `rate_limits_available` false for API key, Bedrock, Vertex, „missing profile scope”). Request type
  `SDKControlGetUsageRequest` `subtype:'get_usage'`. The SDK JS (`sdk.mjs`) sends it as a control request
  (`request({subtype:"get_usage", skip_behaviors})`).
- `SDKUsageReport` — carried only on `/usage` synthetic assistant messages (`SDKAssistantMessage.usage_report`), not
  on ordinary calls; not a source for S-01.

### B. Bundle (CLI binary in `node_modules/.pnpm/@anthropic-ai+claude-agent-sdk-darwin-arm64@0.3.322/…/claude`)

Minified symbol names below are from this build only; they will change on an SDK bump (follow-up trigger).

- Header parsing: per window key the tracker reads `anthropic-ratelimit-unified-<5h|7d>-utilization`, `-reset`,
  `-surpassed-threshold`, `-status` into `{utilization, resets_at: Math.round(reset), surpassedThreshold?, status?}`.
- Scale: `function j(e,n)` returns `` `${Math.round(e.utilization*100)}@${e.resets_at}:…` `` → utilization is a 0–1
  fraction; `iLe(e)` requires finite `utilization` and `resets_at`; `qe(e,n)` keeps a window only when
  `resets_at > now/1000` and below now+1 year → epoch seconds.
- Emission rule (`extractQuotaStatusFromHeaders`): `L = deriveTrackedLimits(…)`; `if (!nn(currentLimits, L))
  emitStatusChange(L); else if (window part of five_hour|seven_day|seven_day_overage_included !==
  lastEmittedWindowParts[…] || grace status changed) emitStatusChange(L)`. Fresh process: `lastEmittedWindowParts={}`
  → the first response with any valid window emits.
- Non-subscriber guard: `if(!zMn(Tt()))` clears windows and returns (no window event); `Tt()` = `Qa() &&
  fkt(Un()?.scopes)`, `fkt` = scopes include `"user:inference"`; the env token is a recognised token source
  (`source:"CLAUDE_CODE_OAUTH_TOKEN"`).
- Frame: `HA({emit,…})` subscribes `H_e` (status changes) and `NSr` (quota rejections, throttled 30 s by `uJs`) and
  emits `eVt(Z)` → `gmi` → `{type:"rate_limit_event", rate_limit_info: Umr(e,{unifiedWindows: Zi(wee(), nDi())})}`;
  `Umr` adds `unifiedWindows` when defined.
- Print-mode passthrough: `rate_limit_event` is in the SDK-forwarded type table (`rate_limit_event:!0`), and the repo's
  adapters already receive it (chat/preview branches).
- A 429 without the event (`assistantError === "rate_limit"` / status 429 in the adapters) carries no window figure.

### C. Live probe (profile § 8)

- Calls made: **1** of the allowed 5. Script `…/scratchpad/probe/probe.mjs` (not in the repo): `query({prompt:"Odpowiedz
  jednym słowem: ok", options:{model:"claude-haiku-4-5", tools:[], settingSources:[], maxTurns:1, env, cwd}})`,
  `env` = process env without `ANTHROPIC_API_KEY`, `AI_DIGEST_ROOT` and `cwd` an absolute scratchpad path (no
  database, never `data/`), local subscription login. On the first `system` message it called the usage API.
- Observed order: `system/init` → usage API answer → `rate_limit_event` → `system/thinking_tokens` ×2 → `assistant` ×2
  → `result success` (527 input tokens).
- Usage API: `rate_limits_available:true`, `subscription_type:"max"`, `five_hour.utilization:23`,
  `seven_day.utilization:32`, `resets_at` ISO with microseconds, `session.total_cost_usd:0`; the body also carries many
  undocumented keys (`limits[]`, `model_scoped`, codenamed nulls).
- Event: `{"status":"allowed","resetsAt":<s>,"rateLimitType":"five_hour","overageStatus":"rejected",
  "overageDisabledReason":"org_level_disabled","isUsingOverage":false,"unifiedWindows":{"five_hour":{"utilization":0.23,
  "resetsAt":<s>,"status":"allowed"},"seven_day":{"utilization":0.31,"resetsAt":<s>,"status":"allowed"}}}`.
  The 7-day figure differs by one point from the usage API (0.31 vs 32): two sources, two moments/roundings.
- Not observed: the server's setup token; `allowed_warning`/`rejected` with `unifiedWindows`; a summarise
  (`outputFormat` json_schema) call. The sandbox denied a telemetry host (no effect on the result).

### D. What the repo reads today

- `src/core/chat/agent.ts` `createChatAgent` → `run`: `rate_limit_event` branch reads `info.rateLimitType`
  (`toLimitType`, closed set `LIMIT_TYPES`), `info.status` (`rejected` → `limit(…)`, `allowed_warning` →
  `limitWarning`), `info.resetsAt` (`parseResetsAt`: < 1e12 → seconds). `utilization` and every other field dropped.
  Used by chat turns (`src/core/chat/turn.ts`) and share (`src/core/chat/share.ts` through `createChatAgent`).
- `src/core/settings/preview-agent.ts` `run`: same logic, helpers imported from `chat/agent.ts`.
- `src/core/summarise/agent.ts` `createAgentSummariser` `attempt`: loop handles `system`/`assistant`/`result` only; a
  limit is known from `assistantError === "rate_limit"` or 429.
- `src/core/usage/extract.ts`: `usageOfResult`, `accumulateStream`, `usageOfStream`; no rate-limit read.
- E2E fake `src/core/chat/e2e-query.ts`: emits `rate_limit_event` `rejected` (`[e2e:limit]`, chat and preview) and
  `allowed_warning` `five_hour` (`[e2e:warning]`); never `utilization` or `unifiedWindows`
  (`src/core/chat/query-source.test.ts` asserts these events).
- Unit fakes `limitEvent` in `src/core/chat/agent.test.ts`, `src/core/settings/preview-agent.test.ts`,
  `src/core/chat/agent.usage.test.ts`: none include `utilization`.

### E. Where a capture hooks in (recording side)

- Engine: `src/core/run-summarise.ts` `runSummarise` → `recorderFor({source, itemId, promptSha256})` →
  `deps.recordUsage ?? recordCall(…)`; `usageWords()` builds ` tokens= cost_usd= usage=` at the end of the closing
  `summarise:` line. No parser reads that tail: `deploy/engine-line-fixtures.ts` has `SUMMARISE_SETTINGS_ERE*`,
  `SUMMARISE_VERDICT_WINDOW_ERE` (ends `( |$)`), `SUMMARISE_EXHAUSTED_ERE`; `deploy/systemd/ai-digest-run.sh`
  `summarise_alerts` uses them. Full-line asserts in `src/core/run-summarise.test.ts` (e.g. `NOTHING_LINE`) must be
  updated in the same phase.
- Portal: `src/core/usage/record.ts` `bindUsage(env, bind, …)` (never throws; logs `portal: usage_db=error` once;
  feeds `src/core/usage/write-faults.ts`). A plan write should be a sibling that never throws and must **not** feed
  the usage write breaker (it gates the chat pool; S-01 gates nothing).
- The agent outcome is the natural carrier: the adapters return an outcome object; add `planReading?` (last event's
  windows) and let the caller record it next to usage — the adapters stay free of store imports (pattern: injected
  `query`, pure adapter, `src/core/summarise/agent.ts`).

### F. Store and rollback

- `src/core/db/open.ts` `migrate`/`probeDatabase`: `DB_TOO_NEW` when `user_version > files.length`; `validatedTrack`
  requires `NNNN_name.sql` contiguous from 0001.
- `src/core/db/usage.ts`: lazy creation by `writeHandle` (`recordCall`), `readHandle` null when absent,
  `withUsageRead` read-only with `none|busy|unavailable`. This is the model for `src/core/db/plan.ts`.
- `usage-migrations/0001_usage.sql`: `CREATE TABLE IF NOT EXISTS` so two first writers (engine + portal) both apply it —
  the reason `2026-11-17-usage-metering` follow-up #7 (user_version read outside the transaction) is not triggered by
  a new track whose only file is idempotent.
- Proof-test pattern: `src/core/db/usage.test.ts` (absent file, too_new, re-applying 0001), `settings.test.ts`
  `describe("settings.db track")`, `share.test.ts` `describe("share.db track")`, `db.test.ts`
  `describe("migration tracks")` (engine track pinned to 8 — untouched by this slice).
- Rollback: the previous image (1eecf49) has no `plan.db` reader or writer (no `plan` name in its stores), so it never
  opens the file; the engine track and `usage.db` stay at their current lengths.
- Backup: `src/core/run-backup.ts` builds an explicit file list (chat/share/settings when present, usage behind
  `AI_DIGEST_BACKUP_USAGE=1`); `ai-digest-run.sh` `publish_backup` rejects any staged file outside `SNAP_FILE_RE`; the
  Pi `deploy/home/ai-digest-pull.sh` `verify_snapshot` uses the same `SUMS_LINE_RE`. An unlisted `data/plan.db` is
  ignored by all three. `2026-11-17-usage-metering` follow-up #4 is therefore not fired.
- Build/image: `next.config.ts` `outputFileTracingIncludes["/*"]` names every track (`usage-migrations/*.sql` …);
  `plan-migrations/*.sql` must be added, and `scripts/image-smoke.sh` gets a `PASS: plan track in the image` twin of
  the usage check.
- Readiness: `src/core/portal/readiness.ts` `optionalStoreLines` prints informational `usage_db=`; a `plan_db=` line
  is **optional** and not recommended for S-01 (every readiness consumer — `ad-ops-root`, `prod-verify.sh`,
  `deploy/readiness-fixtures.ts` — would need checking; the card's „nieznany” state already shows absence).

### G. Owner surface and design

- `src/app/dashboard/usage-card.tsx` `UsageCard` (exports `USAGE_TITLE` „Zużycie Claude”, `USD_NOTE`, `NO_MODEL_NOTE`;
  `DESIGN-GAP 18`): placeholder branch for `none|busy|unavailable`, else three `StatTile`s in `sm:grid-cols-3`, the
  per-source list `data-usage-source`, the notes. Data from `src/core/status/usage.ts` `readUsageStatus(env, now)`
  (never throws), wired in `src/app/page.tsx` `Dashboard` → `src/app/dashboard/dashboard-view.tsx`. Unit test
  `src/app/dashboard/usage-card.test.ts` (`renderToStaticMarkup`). Formatting `src/lib/usage-format.ts`
  (`isUnknown` → „—”).
- Import rule `src/app/usage-imports.test.ts`: the card is in `SERVER_SURFACES` (may import types from
  `core/status/usage`, must not reach `core/chat/turn.ts` etc.).
- E2E assertions to keep: `tests/e2e/run-and-source-status.spec.ts` (region „Zużycie Claude”, „nie rachunek”,
  „nie wywołują modelu”), `tests/e2e/usage.spec.ts` UM-E4 („Dziś (czat, notatki, podglądy)”, pool regex
  `/\d[\d\s]*\s\/\s1\s?000\s?000/`, USD note), `tests/e2e/portal-readiness.anon.spec.ts` (`usage_db=` line);
  `tests/e2e/support/engine-seed.ts` deletes `usage.db*` — the seed must also delete `plan.db*`.
- Kit: `designs/signal/DESIGN.md` mentions „pula czatu” only on Settings („Nie zmieniaj jednostek ani semantyki
  istniejących limitów”); no usage, plan or limit view → DESIGN-GAP. Proposal (Polish, for the plan's `[human]` row):
  two tiles in the ok branch, labels „Plan: okno 5 h” / „Plan: okno 7 dni”, value „23 %”, detail „odczyt sprzed
  12 min · reset 21:50” (Warsaw, `src/lib/warsaw-clock.ts`); `stale` → value kept, muted, detail prefix
  „nieaktualny odczyt”; `unknown` → „—” muted, detail „brak odczytu”. A note: „Odczyt pochodzi z ostatniego wywołania
  Claude przez aplikację; użycie poza nią zmienia plan bez śladu tutaj.” The tiles also render when the usage store
  is `none` (plan.db can exist without usage rows and vice versa) — the placeholder branch needs a plan row too.
- CLI: `src/core/run-usage.ts` `runUsage` (lines pinned by `src/core/run-usage.test.ts`): add
  `usage: plan window=<five_hour|seven_day> state=<fresh|stale|unknown> utilization=<0-100|-> resets_at=<ISO|-> age_min=<n|->`.
  Follow-up #6 (week `known` count) fires on this edit and is cheap: add `known` to
  `src/core/db/week-cost.ts` `WeekCost` and ` known=<n>` to the `usage: week=` line.

### H. Freshness classification (for S-03)

- PRD v4 FR-023: „zbyt stary odczyt jest traktowany ostrożnie (goście wstrzymani, gdy nie wiadomo)”; § Business Logic
  Changes: the owner sees the reading with its age; PRD gives **no** number. Proposal (recorded `[human-review]` in
  `change.md` decision 5): per window `unknown` (no row, or `resets_at` passed — the figure no longer describes the
  current window), `stale` (age above a bound: 5 h window 30 min, 7 d window 6 h), else `fresh`. Bounds as named
  constants in one module (`src/core/usage/plan.ts`), so S-03 can tighten them. Note: by the bundle rule (§ B) „no
  event” in a call that got a response means no headers (non-subscriber or failure), not „unchanged”, because every
  call is a fresh process — so a stored reading's age is a fair measure.

## Code References

- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` `SDKRateLimitEvent`, `SDKRateLimitInfo`,
  `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET`, `SDKControlGetUsageResponse`, `SDKUsageReport`
- bundled CLI `claude` (darwin-arm64 0.3.322): `extractQuotaStatusFromHeaders`, `emitStatusChange`,
  `lastEmittedWindowParts`, `j`, `iLe`, `qe`, `Zi`, `Xt`, `Umr`, `eVt`, `gmi`, `HA`, `zMn`, `Tt`, `fkt`
- `src/core/chat/agent.ts` `createChatAgent`, `LIMIT_TYPES`, `toLimitType`, `parseResetsAt`
- `src/core/settings/preview-agent.ts` `run`
- `src/core/summarise/agent.ts` `createAgentSummariser` `attempt`
- `src/core/chat/e2e-query.ts` (fake events), `src/core/chat/query-source.test.ts`
- `src/core/usage/extract.ts`, `src/core/usage/record.ts` `bindUsage`, `src/core/usage/write-faults.ts`
- `src/core/run-summarise.ts` `runSummarise` `recorderFor`, `usageWords`
- `src/core/db/usage.ts` `recordCall`, `withUsageRead`; `src/core/db/usage-migrations/0001_usage.sql`;
  `src/core/db/open.ts` `migrate`, `validatedTrack`
- `src/core/run-backup.ts`; `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`, `SUMS_LINE_RE`, `publish_backup`;
  `deploy/home/ai-digest-pull.sh` `verify_snapshot`
- `src/core/portal/readiness.ts` `optionalStoreLines`; `next.config.ts` `outputFileTracingIncludes`;
  `scripts/image-smoke.sh` (usage track check)
- `src/app/dashboard/usage-card.tsx` `UsageCard`; `src/core/status/usage.ts` `readUsageStatus`;
  `src/lib/usage-format.ts`; `src/app/usage-imports.test.ts`; `src/core/run-usage.ts` `runUsage`;
  `src/core/db/week-cost.ts` `weekSummaryCost`
- `tests/e2e/usage.spec.ts`, `tests/e2e/run-and-source-status.spec.ts`, `tests/e2e/support/engine-seed.ts`

## Architecture Insights

- One adapter per use, injected `query`, outcome objects; capture belongs in the adapters as data on the outcome and
  the write in the caller (engine `runSummarise`, portal `bindUsage` sibling).
- Every optional database is a separate file with its own forward-only track that the previous image never opens;
  readers create nothing; writers never throw into the user path.
- Unknown is shown as „—”, never 0 (`src/lib/usage-format.ts` `isUnknown`).
- A shared pure parser (`planReadingOf(info: unknown)`) used by all three adapters avoids three copies; it must
  tolerate the undocumented `unifiedWindows` disappearing (types cannot protect it — the field is not in `sdk.d.ts`),
  so it parses `unknown` input defensively and has a recorded live fixture as its test.

## Historical Context (from prior changes)

- `context/archive/2026-11-17-usage-metering/change.md` proposed a `limit_utilization` column on `calls` — **never
  shipped** (supported by `0001_usage.sql`, which has no such column). Its follow-ups #5 (plan gauge — closed by this
  slice), #6 (week `known` — fires, cheap, in), #4 (optional DB in backup — not fired: plan.db stays out), #7
  (user_version outside the transaction — not fired: idempotent 0001) are in
  `context/archive/2026-11-17-usage-metering/follow-ups/review-fixes.md`.
- `2026-11-16-chat-share-obs-fixes` „Revisit the usage API…” fires on the `rate_limit_event` edit; this research
  answers it: the experimental usage API is not adopted (scope unverified for the setup token, extra fetch, unstable);
  carry with the trigger „production events lack `unifiedWindows`, or a stable usage API”.
- `2026-11-15-item-chat` „Revisit the usage API for the chat budget” (Trigger: SDK upgrade) — not fired (no bump).
- `2026-11-26-summarise-failure-visibility` #1 (`AUTH_ERRORS` words) — not fired if the chat edit stays in the
  `rate_limit_event` branch; candidate ride-along for the plan.

## Related Research

- `context/archive/2026-11-17-usage-metering/research.md` (usage extraction, `usage.db` design) — exists; not
  re-read for this question beyond its change.md and follow-ups.

## Proposed phase shape (for `/10x-plan`)

| # | Phase | Driver | UI / route | Gate e2e |
|---|---|---|---|---|
| 1 | **Plan store + parser + freshness**: `src/core/db/plan-migrations/0001_plan.sql` (`readings`: `window` CHECK `five_hour|seven_day`, `utilization` REAL 0–1, `resets_at`, `observed_at`, `source` CHECK as `calls.source`, `status`), `src/core/db/plan.ts` (`recordPlanReading` lazy create, `latestPlanReadings` read-only, prune older than 35 days on write), `src/core/usage/plan.ts` (`planReadingOf(info)`, `classifyPlanReading(reading, now)`), track proof tests, `next.config.ts` include, `scripts/image-smoke.sh` PASS line | tdd | no | no |
| 2 | **Engine capture**: `src/core/summarise/agent.ts` `attempt` `rate_limit_event` branch → outcome `planReading`; `run-summarise.ts` records it (fault → word, never exit change); closing line gains ` plan=<n|record_failed>` (count of stored readings) after ` usage=`; fake-`query` tests with the live-shaped fixture | tdd | no | no |
| 3 | **Portal capture**: `src/core/chat/agent.ts` and `src/core/settings/preview-agent.ts` pass `planReading` (keeping `rejected`/`allowed_warning` behaviour byte-equal), recording beside `bindUsage` (never throws, no breaker), `src/core/chat/e2e-query.ts` adds `unifiedWindows` to a normal answer's event (fixed values) | tdd | no | no |
| 4 | **Read side + CLI**: `src/core/status/plan.ts` `readPlanStatus(env, now)` (never throws; `absent|busy|unavailable|ok` + per-window state), `run-usage.ts` `usage: plan …` lines, follow-up #6 `known` on `WeekCost` and the `usage: week=` line | tdd | no | no |
| 5 | **Dashboard card + E2E + docs**: `UsageCard` plan tiles (DESIGN-GAP comment, proposal copy), `page.tsx` wiring, unit test, E2E spec through the chat fake (ask → dashboard shows „Plan: okno 5 h” with a figure), seed deletes `plan.db*`, `AGENTS.md` lines, visual gate (dashboard, both themes, 1280/400), `[human]` rows (copy acceptance, freshness bounds, first nightly `plan=` in production) | impl (+ e2e spec) | **yes** (dashboard `/`) | **yes** |

## Open Questions

1. Does the production setup token (`CLAUDE_CODE_OAUTH_TOKEN`) receive the unified headers so that `unifiedWindows`
   appears? Code evidence says yes (`fkt` needs only `user:inference`), live evidence exists only for the local login.
   Settled by the first nightly `summarise:` line with ` plan=` above 0 after deploy (a `[human]`/run-check row). If
   it stays 0: fallback = the usage API on the open query, guarded by `rate_limits_available` (decision to revisit).
2. Freshness bounds (30 min / 6 h) and copy are proposals — `[human-review]`, Step 6.
3. A rejected call (429 without event) gives no figure; S-03 may want „100 % until resets_at” from `rejected` events'
   `rateLimitType`+`resetsAt`. Out of S-01 unless the plan finds it free (the parser can emit it).

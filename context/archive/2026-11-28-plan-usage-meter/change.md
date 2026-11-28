---
change_id: plan-usage-meter
title: Pomiar wykorzystania planu (okna 5 h i 7 dni) z wiekiem odczytu
status: archived
created: 2026-11-28
updated: 2026-11-28
archived_at: 2026-11-28T20:46:02Z
---

## Notes

Roadmap slice S-01 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-01`), PRD v4
FR-023 (`context/foundation/prd-v4.md`). Outcome: the owner sees the subscription plan's utilisation (5 h and 7 day
windows): the last known reading taken from each Claude call and its age; a reading that is too old or unknown is
treated cautiously (for the guests of S-03: paused when unknown).

Run `2026-11-28-m3`, branch `feat/plan-usage-meter` cut from `main` at `1eecf49`. HOW FAR: full ship (profile § 5).
Not a `[M-2]` slice: the archived M-2 slices also used the ids S-01…S-09; their triggers do not name this one.

## Source

- PRD v4 FR-023 (must-have) and its Socrates note: the reading exists only at calls, the owner's own use outside the
  app moves the plan too, so a remembered last reading **with its age** is the answer; unknown or too old blocks guests.
- PRD v4 § Business Logic Changes: inputs visible to the owner are the last known reading of both windows with its age
  and the breaker threshold; „zbyt stary lub nieznany odczyt oznacza dla gości „niedozwolone””; the nightly engine is
  never limited by guests; the owner's chat keeps today's pool rules.
- PRD v4 § Constraints: forward-only data changes tolerated by the previous image on rollback; „Rezerwa planu: goście
  są wstrzymywani, zanim plan dojdzie do miejsca, w którym nocne streszczanie albo rozmowa właściciela zostałyby
  odrzucone.”
- PRD v4 Open Question 2: the breaker threshold and reserve (e.g. 60 % of 5 h, 70 % of 7 d) are set after a week of
  measurement — **not this slice** (S-03), but S-01 is what that week measures.
- Roadmap Risk: S-01 first because S-03 waits for a week of readings with the owner alone.

## Claims checked against the repo (2026-11-28, branch at `1eecf49`)

| Roadmap / PRD claim (plan-time) | Repo now | Correction |
|---|---|---|
| A reading of the plan windows can be „taken from each call” | Nothing stores one. `usage.db` `calls` (`src/core/db/usage-migrations/0001_usage.sql`) holds tokens, cost, outcome, `measured`, no window column; the `limit_utilization` column the `usage-metering` change.md proposed was **never shipped**. `src/core/usage/extract.ts` reads only `result` and `stream_event` usage | Corrected: S-01 starts from zero stored readings; every reading must be newly captured and stored. |
| The engine call sees the plan windows | `src/core/summarise/agent.ts` `createAgentSummariser` `attempt` has **no** `rate_limit_event` branch at all (only `system/init`, `assistant`, `result`); a limit is known only from `assistantError === "rate_limit"` / 429 | Corrected: the summarise (video and post) adapter drops every rate-limit event today; capturing it is new code in the engine adapter (and its fake-`query` tests). |
| The chat call sees the plan windows | `src/core/chat/agent.ts` `createChatAgent` `run` (used by chat turns and, through `createChatAgent`, by `src/core/chat/share.ts`) and `src/core/settings/preview-agent.ts` read `rate_limit_event` `status` and `rateLimitType` only: `rejected` ends the call and pauses chat (`setPause` in `src/core/db/chat.ts`), `allowed_warning` becomes the journal words `limit_status=allowed_warning limit_type=<w>`; `utilization`, `surpassedThreshold` and (except on `rejected`) `resetsAt` are dropped | Sharpened: the hook exists in two adapters (three uses), but the utilisation number is discarded. |
| „Odczyt z każdego wywołania” — the SDK gives both windows on every call | SDK pinned **0.3.322** (`package.json` exact). `sdk.d.ts` `SDKRateLimitEvent` is documented „emitted when rate limit info changes” (not per call); `SDKRateLimitInfo` carries **one** `rateLimitType` (`five_hour`, `seven_day`, `seven_day_opus`, `seven_day_sonnet`, `seven_day_overage_included`, `overage`), optional `utilization?` (scale undocumented here), `resetsAt?` (epoch seconds per the E2E fake; unit undocumented), `surpassedThreshold?`. A second source: `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true })` → `SDKControlGetUsageResponse` `rate_limits.five_hour` / `seven_day` `{ utilization 0–100, resets_at ISO }`, `rate_limits_available` false for API key or „missing profile scope”; also an `SDKUsageReport` message type (`rate_limits.limits[]` server rows) | **The key unknown — research, not decided here** (see § Key unknown). The roadmap's „Block: no” stays plausible only if the slice is honest about gaps (age + unknown). |
| The owner „widzi” the reading | The dashboard „Przegląd” has the card „Zużycie Claude” (`src/app/dashboard/usage-card.tsx` `UsageCard`, over `src/core/status/usage.ts` `readUsageStatus`, DESIGN-GAP 18 of `usage-metering`): tokens today vs the day pool, the last nightly run, the week's digest cost, per-source 7 days. No plan-window figure anywhere; `pnpm run usage` (`src/core/run-usage.ts`) has none either | Corrected: the surface to extend exists (card + CLI, FR-015 parity); the window figures and their age are new. |
| „Zbyt stary odczyt … goście wstrzymani” | No guest role exists (S-02 `guest-access` is not built); the pool gate `src/core/chat/guards.ts` (`pool_day`, `threadPoolRefusal`, sizes `src/core/settings/pool.ts`) counts our own `usage.db` rows | Scope: S-01 delivers the stored reading, its age and a **pure classification** (`fresh` / `stale` / `unknown`) that S-03 will gate on; it adds **no** refusal and does not change the owner's chat guards (FR-029, PRD „Rozmowa właściciela zachowuje dzisiejsze zasady puli”). The staleness bound is a proposal here, the breaker threshold is PRD OQ 2 (S-03). |
| Engine and portal share one view of the plan | They are separate processes (engine CLI container from cron; portal container) that both already write `root/data/usage.db` (`recordCall` from `run-summarise.ts` and from `src/core/usage/record.ts` `bindUsage`) | Sharpened: the reading needs a store both processes write and the portal reads; „last known” is the newest reading by time across both sources. |
| Data change rollback-safe | `src/core/db/open.ts` throws `DB_TOO_NEW` on a newer `user_version`; `usage.db` is opened read-write by both images. A `usage-migrations/0002` would make the **previous image's** `recordCall` throw on every call (write-fault breaker `src/core/usage/write-faults.ts` closes the chat pool gate after 3, `summarise` prints `usage=record_failed`, the card shows „Niedostępne”) | **Migration expected: yes, but not on `usage.db`.** The rollback-safe pattern of this repo is a separate optional file with its own forward-only track that the previous image never opens (`chat.db`, `share.db`, `settings.db`, `usage.db` itself). Research confirms the shape (new file vs. another store); the engine track `src/core/db/migrations` is not touched. Backup (`SNAP_FILE_RE` in `deploy/systemd/ai-digest-run.sh`, the Pi pull script) is a research question: a disposable reading may stay out of backups like `portal.db`. |

## Key unknown for research (framed, not decided)

**Does the installed Agent SDK 0.3.322 expose the subscription's plan-utilisation windows (5 h and 7 days) on every
call of the engine (`summarise`, video and post) and of the chat (`chat`, `share`, `preview`), and what does the repo
already record from them?**

Research answers, with evidence (types in `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`, the CLI bundle, and
at most a capped, counted live probe on a temporary `AI_DIGEST_ROOT` with the subscription login — profile § 8, never
`data/`, never `ANTHROPIC_API_KEY`):

1. Is a `rate_limit_event` emitted on every query, or only on change / near a threshold? With `status: "allowed"` does
   it carry `utilization`? One event per window type, or one per call? Scale of `utilization` (0–1 or 0–100) and unit
   of `resetsAt`.
2. Does `usage_EXPERIMENTAL…` (or the `SDKUsageReport` message) work for the `CLAUDE_CODE_OAUTH_TOKEN` setup token in
   the server container (profile scope?), what does it cost (an extra HTTP fetch inside the CLI, no model tokens?),
   and can it be called on the already open `Query` of an existing call so no extra call is made? Its „do not rely
   on it” label is a stability risk to weigh (pinned SDK, so no silent change).
3. Already recorded: nothing (see table) — research confirms no other file reads `utilization` and lists every
   adapter path a capture must cover (summarise `attempt`, chat `run`, preview adapter, the E2E fake
   `src/core/chat/e2e-query.ts`).
4. If neither source gives both windows reliably, what the owner sees: per-window last reading with its own age, and
   „nieznane” for a window never read — never a guessed 0 (the `usage-metering` rule: an unknown count is „—”).

## Portal, design and copy

- **Design kit binds nothing here.** `designs/signal/` (`DESIGN.md`, `APP-HANDOFF.md`, `dist/`, `screenshots/`) has no
  usage, plan or limit view; `DESIGN.md` names „pula czatu” only on `/settings` („Nie zmieniaj jednostek ani semantyki
  istniejących limitów”). The existing „Zużycie Claude” card is itself DESIGN-GAP 18 of `usage-metering`.
- **DESIGN-GAP (this slice):** the plan-window figures (two values, 5 h and 7 d, with reset time and the reading's
  age, plus „nieznane” / „nieaktualne” states) have no screen or copy in the kit. Expected placement: inside or next
  to the dashboard card `UsageCard` (`src/app/dashboard/usage-card.tsx`), using `StatTile`/`Card` from
  `src/components/reading-desk/primitives.tsx` and existing tokens only (no new colour unless a token is added in
  `globals.css`). Copy is a proposal for the plan; it gets a `[human]` acceptance row (Polish owner-facing text).
- **Proposed copy (DESIGN-GAP 18 comment in `usage-card.tsx`, `[human]` row 4.6):** tiles „Plan: okno 5 h” and „Plan: okno 7 dni”
  (value `23 %`, `—` when unknown), details „odczyt sprzed 12 min · reset 21:50” (7 d: „· reset pt 21:50”), „nieaktualny
  odczyt sprzed 3 h · reset …” (muted), „brak odczytu” (muted), the note „Odczyt pochodzi z ostatniego wywołania Claude przez
  aplikację; użycie poza nią zmienia plan bez śladu tutaj.” and the week tile's „, koszt znany dla <known>” (only when
  `known < summaries`).
- Bound views: dashboard „Przegląd” (`src/app/page.tsx` → `src/app/dashboard/`), card id `usage`. Visual gate expected
  (dashboard, both themes, 1280/400) — the card changes. E2E: existing selectors of the card (`data-usage-source`,
  „Zużycie Claude”) must stay; a new E2E case is plausible through the fake `query` (`AI_DIGEST_CHAT_FAKE=1`), which
  already emits `rate_limit_event` (`e2e-query.ts`).
- Journal: a new informational word is likely (e.g. on the `summarise:` summary line or readiness); every word the
  wrapper, `ad-ops-root` and `deploy/engine-line-fixtures.ts` parse must keep matching (run contract). No alarm is in
  scope for S-01 unless research shows a cheap advisory (stale reading) is needed — then `ADVISORY_REASONS` and the
  wrapper case list move together.

## Open follow-ups whose Trigger names this slice or usage metering

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-17-usage-metering` #5: plan utilisation (`rate_limit_event` `utilization`, 5 h and 7 d) as a dashboard gauge instead of the pool counted from own rows | „the owner asks for a subscription-limit gauge, or the next edit of `src/core/usage/extract.ts`” | **Fires (the owner asked: PRD v4 FR-023); this slice closes it** — as a gauge next to the pool; replacing the owner's pool gate is out (PRD keeps today's pool rules). |
| `2026-11-16-chat-share-obs-fixes` „Revisit the usage API… only the stable usage API half remains” (+ `2026-11-15-item-chat` „Revisit the usage API for the chat budget”, Trigger: SDK upgrade) | „a stable SDK usage API, or the next slice that edits `src/core/chat/agent.ts` `rate_limit_event`” | **Fires** (the capture edits that branch). Take: research decides whether the experimental usage API is used; the chat budget itself (`CHAT_DAILY_TURNS`, pools) stays. The item-chat one (SDK upgrade) is **not fired** unless research recommends a bump. |
| `2026-11-17-usage-metering` #6: week digest cost lacks a `known` count | „the next edit of `src/core/db/week-cost.ts`, `src/app/dashboard/usage-card.tsx` or `src/core/run-usage.ts`” | **Fires** (the card and probably `run-usage.ts` are edited). Take: **in, if cheap** (one count, one word on the card and the `usage: week=` line); otherwise carry with a reason. |
| `2026-11-17-usage-metering` #4 (a newer optional database fails the whole snapshot) | „`usage-migrations/0002` or any later optional-database track” | **Fires if** the reading gets a new optional database **and** it enters the backup. Take: prefer keeping the reading out of the backup (disposable, like `portal.db`) → not fired; if research puts it in the backup, the per-file skip is in scope. |
| `2026-11-17-usage-metering` #7 (`migrate` reads `user_version` outside the transaction) | „`usage-migrations/0002` or any later migration on a track written by two processes” | **Fires if** the new store is a track written by both the engine and the portal (likely). Take: the first file of a new track can be idempotent (`IF NOT EXISTS`) like `usage` 0001, so not needed now; research confirms, else in. |
| `2026-11-26-summarise-failure-visibility` #1: chat/preview `AUTH_ERRORS` lack `verification_required`, `cloud_credential_error` | „the next edit of `src/core/chat/agent.ts` error classification” | **Not fired** if the edit stays in the `rate_limit_event` branch; a two-word set change in the same file — **candidate ride-along**, plan decides. |
| `2026-11-17-usage-metering` #1, `2026-11-17-filters-prompts-model` #1–#5 (and the older summarise-agent triggers they carry: `audit-fixes-batch`, `env-failures-and-unsent-week`, `failed-item-retries`, `observability-fixes` #24, `source-health-and-blog-fixes` #2) | „the next edit of the error classification or result parsing in `src/core/summarise/agent.ts`” | **Not fired**: adding a `rate_limit_event` branch to `attempt` touches neither the `result` parsing nor the classification. Carried unchanged; the plan must keep that edit separate. |
| `2026-11-17-filters-prompts-model` #9, #10 (`guards.ts` `chatAvailability` / `runAvailability`) | „the next edit of `src/core/chat/guards.ts` …” | **Not fired**: S-01 adds no refusal (the gate is S-03). Fires in S-03. |
| `2026-11-17-usage-metering` #3 (shared runner for chat/share/preview) | „the next edit of `src/core/chat/share.ts` or `src/core/settings/preview.ts`” | **Not fired** if capture lives in the adapters (`chat/agent.ts`, `preview-agent.ts`) and the recorder binding; carry. |
| `2026-11-23-portal-client-errors` #5, `2026-11-25-portal-error-counting` (`usage_db=write_fault`) | `withUsageRead` gaining the fault / the owner's row 5.7 | Not fired. |
| `2026-11-12-portal-walking-skeleton` „S-01 planning” / „S-01” | M-2 S-01 (owner login) | **Not this slice** (M-2 id). |

## Autonomous decisions

1. **Next step `/10x-research plan-usage-meter`, not the skill default `/10x-plan`.** Chosen: research (fixed by the
   step prompt; the SDK's emission rule for `rate_limit_event`, the experimental usage API's availability for the
   setup token and the store shape are open). Rejected: `/10x-plan` (the source of the reading is unknown),
   `/10x-frame` (the framing is the PRD's own, reviewed by Socrates). Would change it: the SDK question answered on
   disk already.
2. **S-01 measures and shows; it gates nothing.** Chosen: store the reading + age, a pure `fresh/stale/unknown`
   classification exported for S-03, owner-facing display (dashboard card + `pnpm run usage`). Rejected: adding the
   guest breaker or touching the owner's chat guards now (no guests exist; PRD OQ 2 says thresholds come after a week
   of data; FR-029 keeps the owner's chat as today). Would change it: the owner asking for an owner-side breaker on the
   plan reading, or S-02/S-03 merged into this slice.
3. **No extra Claude call to refresh a reading.** The reading comes from calls that run anyway (PRD: „ostatni znany
   odczyt z każdego wywołania”); a periodic probe would spend the plan it measures. Research may still use a get-usage
   control request **on an already open query** if it costs no model tokens. Would change it: research proving a
   zero-token refresh outside calls, and the owner wanting it.
4. **Migration expected: yes, as a new optional store with its own forward-only track (not `usage-migrations/0002`,
   not the engine track).** Why: the previous image opens `usage.db` read-write and refuses a newer `user_version`
   (`DB_TOO_NEW`), which would break its usage writes and the chat pool gate after a rollback; the repo's pattern is a
   separate file the previous image never opens. Rejected: a column on `calls` (needs 0002), a JSON file without a
   track (no forward-only proof, two writers). Would change it: research finding a way for 0002 that the previous image
   tolerates (it cannot: exact-length check), or a non-DB store with an atomic write that both processes can use.
   `[human-review]` only if research chooses to back the new file up (touches the Pi pull script, an owner step).
5. **Staleness bound is a proposal, not a PRD number.** The plan proposes one (e.g. older than the 5 h window itself
   ⇒ `stale` for the 5 h figure); it is shown to the owner and confirmed in Step 6. `[human-review]` Would change it:
   the owner fixing the bound, or research showing events arrive only near thresholds (then „no event” ≠ „unknown”).
6. **Copy and placement are a DESIGN-GAP proposal** next to the existing card, existing tokens and primitives only;
   `[human]` acceptance row in the plan. Would change it: a Signal screen for plan usage appearing in `designs/signal/`.

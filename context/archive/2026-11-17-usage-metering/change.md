---
change_id: usage-metering
title: Pomiar tokenów i kosztu każdego wywołania Claude oraz pula tokenów czatu
status: archived
created: 2026-11-17
updated: 2026-11-17
archived_at: 2026-11-17T17:54:42Z
---

## Notes

NON-ROADMAP change `fix:usage-metering` (run `2026-11-17-landing-obs-s07-s08`; ships before S-08), branch
`feat/usage-metering`, cut from `main` at `77468c8` (after PR #92). Not in `context/foundation/roadmap.md`: no roadmap
status edit.

Source (owner, 2026-11-17, verbatim intent): "musimy mieć możliwość mierzenia zużycia tokenów i kosztów jakie są
generowane przez skrypty w nocy i podczas wysyłki digestu, na ich podstawie chcę abyśmy też stworzyli bramkę w aplikacji,
że jak ktoś będzie prowadził zbyt długą rozmowę w chacie to ma po prostu pewną pulę do wykorzystania i tyle, a potem
stop; … usprawnień musimy szukać w tych streszczeniach, musimy mieć dane". Context: on 2026-11-17 the nightly
`summarise` stopped on the weekly subscription limit (shared with development work).

### Owner decisions (2026-11-17, binding)

- Measure every Claude call: nightly summarise (videos and posts), chat turns, team-summary generation, settings
  preview. Record tokens (input, output, cache read, cache creation, as the SDK reports them) and the SDK's cost
  (`total_cost_usd`, the API-price equivalent; the subscription has no real per-call bill, and the UI copy says so).
  `build-digest` and `send` do not call Claude: say so, and attribute the digest's cost as the sum of the week's
  summaries.
- Chat pool: per THREAD and per DAY, counted in TOKENS, USD shown beside it. When it is used up the turn is refused with
  a visible reason (no loop, no retry). Team-summary generation and previews count against the daily pool.
- Pool size: measure first, start cautiously, editable in the portal's Settings (S-07 store, `settings.db`) with no
  deploy needed to change it.
- Order: this change ships before S-08.

### Claims checked against the repo now (`feat/usage-metering` at `77468c8`, 2026-11-17)

| Claim | Repo now | Correction |
|---|---|---|
| The pinned SDK reports usage and cost per call | `@anthropic-ai/claude-agent-sdk` **0.3.322**, `sdk.d.ts`: **both** `SDKResultSuccess` and `SDKResultError` carry `total_cost_usd: number` (an estimate, "not a billing statement"), `usage: NonNullableUsage` (BetaUsage: `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`; **main loop only**, the type's own comment says "Prefer modelUsage for token/cost accounting"), `modelUsage: Record<model, ModelUsage>` (`inputTokens`, `outputTokens`, `cacheReadInputTokens`, `cacheCreationInputTokens`, optional `thinkingTokens` (inside output), `webSearchRequests`, `costUSD`, `contextWindow`, `maxOutputTokens`, optional `costBasis` `list\|managed\|unknown`), `num_turns`, `duration_ms`, `duration_api_ms`. Crash/startup-error results "may carry zeroed values". `SDKRateLimitInfo` (the `rate_limit_event`) has an optional `utilization` (percent of the window). `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET()` exists (plan windows, session totals) and is explicitly unstable; `maxBudgetUsd` option exists (USD, not tokens) | **holds**; source of truth = the `result` message's `modelUsage` (summed over models) + `total_cost_usd`. Every adapter runs `persistSession: false` and one `query()` per call, so the "cumulative across turns" caveat does not apply: one result = one call. The experimental usage API is **not** used (unstable; `item-chat` follow-up "Revisit the usage API" stays open on its own trigger). `maxBudgetUsd` is not the pool (tokens, cross-call). |
| Every adapter drops the usage | `src/core/summarise/agent.ts` `attempt`: on success keeps `usage: m.modelUsage ?? null, costUsd: m.total_cost_usd ?? null` (the only adapter that keeps anything); **drops** it on every failure result (`retry`/`auth`/`limit` branches return only a reason) and for the **first attempt** when the second one succeeds (`MAX_ATTEMPTS = 2`, only the last attempt's numbers survive). `src/core/chat/agent.ts` `createChatAgent`: `result` → `{kind: "complete", text, reason, cause}`, nothing of `usage`/`modelUsage`/`total_cost_usd`; a Stop/abort, `TURN_MAX_MS`, deadline or `rate_limit_event` `rejected` returns **before** any `result`, so those turns have no result numbers at all (it streams with `includePartialMessages: true`, so `stream_event` `message_start`/`message_delta` usage is seen and dropped). `src/core/settings/preview-agent.ts`: same as chat (no partial messages, so an aborted preview has nothing). `src/core/chat/share.ts` reuses `createChatAgent` → same drop. The E2E fake `src/core/chat/e2e-query.ts` yields `result` messages **without** `usage`/`modelUsage`/`total_cost_usd` | **holds**, with two refinements: summarise keeps the success numbers already; the dropped part is failures and retried attempts. The reader must tolerate absent fields (E2E fake, zeroed crash results) → "unknown", never 0 presented as measured. |
| Summaries already store something | Engine migration `0003_summaries.sql`: `summaries.model`, `prompt_sha256`, `input_chars`, `trimmed`, `usage TEXT` (the `modelUsage` JSON), `cost_usd REAL`, `created_at`. Saved by `src/core/db/summaries.ts` (`ON CONFLICT DO UPDATE`); `run-summarise.ts` prints `cost_usd=` per item. `--force` overwrites the row, so the earlier cost is lost. No reader of `usage`/`cost_usd` in `src/app` or `src/core/status` (only fixtures set `costUsd: null`) | **holds and helps**: the digest's cost (sum of the week's summaries through `digest_items`) and per-prompt-version comparisons (`prompt_sha256`, `model`, `input_chars`, `trimmed`) can be read from `ai-digest.db` **today, with no migration** for every successful summary since 0003. What the existing columns miss: failed attempts, retries, `--force` history, chat/share/preview. |
| Chat already has a daily budget | `src/core/chat/guards.ts` `CHAT_DAILY_TURNS = 30`; `restRefusal` counts `countTurnsSince` (`chat.db` messages) + `countGenerationsSince` (`share.db`) + `countPreviewsSince` (`settings.db`) since `warsawMidnight(now)` and answers `budget`; order `run_active` → `window` → `paused` → `budget`. Copy: `chat/availability-copy.ts` and `chat/status-copy.ts` „Dzisiejszy limit rozmów wykorzystany.”, `share/status-copy.ts` the same sentence. No per-thread limit anywhere | **holds**; the pool adds a token count beside the turn count and a new per-thread refusal. |
| Where a usage store fits (rollback safety) | `src/core/db/open.ts` `migrate` throws `DB_TOO_NEW` when `user_version` exceeds the code's track, and `read-only.ts` answers „unavailable” for any other version. So a migration on an **existing** track breaks the previous image after a rollback: `ai-digest.db` 0009 → the old engine CLI exits 2 every night; `chat-migrations/0002` → chat unavailable (item-chat follow-up F6); `settings-migrations/0002` → `/settings` and, through the shared budget count, chat and share down (filters-prompts-model #9); `runs-migrations/0002` → `record-run` fails. `settings.db` `settings` is a key/value table read through a `Map` (`readSettingsState`): unknown keys are ignored by the previous image | **new separate track `usage.db`** (`src/core/db/usage-migrations/0001_usage.sql`, `root/data/usage.db`, created lazily by the first writer, readers answer empty when absent), written by the engine (`summarise`) and the portal (chat, share, preview). The previous image never opens it (the pattern of `runs.db`/`chat.db`/`share.db`/`settings.db`). **Pool sizes go into `settings.db` `settings` as new keys** (no migration). |

### Proposed shape (for `/10x-research` to ground and `/10x-plan` to cut)

- **One extractor, four adapters.** A pure `usageOf(result)` (sums `modelUsage` over models; falls back to `usage`
  when `modelUsage` is absent; `cost_usd` from `total_cost_usd`; every field nullable) used by all adapters, so the
  numbers have one definition. Chat additionally keeps the last `stream_event` usage so a stopped/timed-out turn
  records `measured=partial` instead of nothing; preview and summarise record `measured=none` on such ends.
- **`usage.db` rows**, one per Claude call (per summarise attempt, not per item): time, `source`
  (`summarise|summarise_post|chat|share|preview`), `item_id`, `thread_id` (chat/share), the owning row id (message,
  share, preview), `model`, `outcome` (fixed word), `measured` (`full|partial|none`), the four token counts,
  `cost_usd`, `num_turns`, `duration_ms`, optional `limit_utilization`. No prompt, item or output text.
- **Pool tokens = input + output + cache read + cache creation** (all processed tokens, as reported), cost beside.
- **Pool check** in `restRefusal` after `budget`: day pool (chat + share + preview tokens since Warsaw midnight) →
  `pool_day`; thread pool (chat tokens of that thread) → `pool_thread`, chat turns only. Checked **before** a call
  (the turn that crosses the line finishes; the next one is refused).
- **Visible surfaces** (default below).

### Where the owner sees the data — default and `[human]` candidates

Default (in scope):

1. **Chat pane**: under the composer, the open thread's use „<n> / <pool> tokenów (~<x> USD, równowartość ceny API)”
   and today's day pool; the refusal copy for `pool_thread`/`pool_day`.
2. **`/settings`**: a „Pula czatu” form (tokens per thread, tokens per day) with today's use beside it, saved through a
   shared operation; the same operation from the CLI (`pnpm run settings set-pool <thread> <day>`, FR-015 parity).
3. **Dashboard „Przegląd”**: one „Zużycie” card: last night's `summarise` (calls, tokens, USD), this ISO week's
   digest cost (sum of the week's summaries) with the sentence that `build-digest` and `send` call no model, today's
   chat/share/preview tokens against the day pool.
4. **CLI**: `summarise` summary line gains ` tokens=<n> cost_usd=<x>` (totals of the batch, failures included); a
   read-only `pnpm run usage [--week <YYYY-Www>]` printing the same totals per source and the week's digest cost.
5. **`ssh ad-ops runs`**: the existing `portal: chat_turn=…`, `share_generate=…`, `settings_preview=…` lines gain
   ` tokens=<n>` (a count, fixed format; no new prefix word, so the `ad-ops-root` filter needs no change — research
   confirms the filter keeps the whole line); a store fault is `usage_db=<word>` (a **new** prefix word: allow-list
   change, reinstall).

`[human]` candidates (not built unless the owner asks):

- A footer line in the weekly digest mail with the week's summary cost.
- Per-item cost on the item page (`summaries.cost_usd` + the item's chat threads).
- A Friday-check alarm on a cost or token threshold.
- Plan utilisation (`rate_limit_event` `utilization`, five-hour/seven-day) as a dashboard gauge.
- Backing up `usage.db` (default: not backed up, see decision 4).

### Migrations

- **New track** `src/core/db/usage-migrations/0001_usage.sql` (own forward-only track, `openDatabase(path, dir)`),
  named in `next.config.ts` `outputFileTracingIncludes` beside the other tracks and copied into the engine image.
- **No** migration on `ai-digest.db` (engine track stays `0008`), `chat.db`, `share.db`, `settings.db`, `runs.db`,
  `portal.db`. Pool sizes are new keys in `settings.db` `settings`.

### `deploy/` changes and reinstall

- Expected: `deploy/ops/ad-ops-root` journal filter gains `usage_db=` (only if the plan adds that word); runbook
  `deploy/README.md` § 15 (new journal fields/words), § 16 (`usage.db` as one more portal write in `root/data`, the
  pool in `/settings`), § 17 (why `usage.db` is not in the snapshot), § 13 rollback paragraph (the previous image
  ignores `usage.db` and the pool keys; chat falls back to `CHAT_DAILY_TURNS` only).
- **Not expected**: `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE`, `deploy/ops/ad-backup`,
  `deploy/home/ai-digest-pull.sh` — `usage.db` stays out of the backup, so the S-07 reinstall-order trap (old
  publisher refuses an unknown staged file, old pull script rejects the snapshot) cannot fire. The engine container
  already mounts `root/data` read-write; `summarise` writes `usage.db` there.
- A reinstall is needed only for the `usage_db=` word reaching `ssh ad-ops runs` → `[human]` row: re-run
  `install-ops.sh` after the verified deploy (runbook § 15). Without it the new word is cut, nothing else breaks.

### Security and privacy

`usage.db` holds counts, fixed words, ids and model ids only — never prompt, transcript, question or answer text. The
journal gains integers only. The USD figure is labelled an API-price estimate everywhere it is shown.

### Open follow-ups whose `Trigger:` names usage, cost, tokens, budget, `CHAT_DAILY_TURNS` or an adapter

`grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md` (2026-11-17), with the take on scope:

| Follow-up (file, entry) | Trigger | Fires? | Take |
|---|---|---|---|
| `2026-11-17-filters-prompts-model` #1–#5 (carried `observability-fixes` #24 redaction of `oneLine`/`is_error` reason; `audit-fixes-batch` #6 429 thrown by message; `env-failures-and-unsent-week` #1/#2; `source-health-and-blog-fixes` #2 stored-JSON validation, draft-7 schema, minimal `env`) | next edit of the error classification **or result parsing** in `src/core/summarise/agent.ts` | **yes** (reading `modelUsage` on failure results is result parsing) | **Out of scope**: none is metering; the edit adds a read of numeric fields and changes no reason text or class. Re-defer with "the next edit of the error classification or the reason text in `src/core/summarise/agent.ts`" in this change's follow-ups. #1's line-breaking quote is untouched because the new fields are numbers. |
| `2026-11-11-audit-fixes-batch` #6, `2026-11-11-failed-item-retries` #1 (closed), `observability-fixes` #24, `env-failures-and-unsent-week` #1/#2, `markdown-weekly-digest` #6, `source-health-and-blog-fixes` #2 | next edit of `src/core/summarise/agent.ts` (or `summaries.ts`) | wording fires | Same items as the row above (already re-collected there by S-07); same take. `summaries.ts` is **not** expected to change (the summary row keeps its success numbers; history goes to `usage.db`). |
| `2026-11-10-video-verdict-summary` #3 "Summary history for verdict-shift review (`--force` overwrites)" | test-plan § 3 Phase 2, or the first request to compare verdicts across prompt versions | **partly** (the owner's "usprawnień musimy szukać w tych streszczeniach" is a comparison request, but for cost) | **Cost half in scope** (`usage.db` keeps every attempt, `--force` included, with `prompt_sha256`/`model`); verdict history stays out. |
| `2026-11-15-item-chat` "Revisit the usage API for the chat budget" (+ `2026-11-16-chat-share-obs-fixes` note that its premise is stale) | SDK upgrade / a stable SDK usage API / the next edit of `chat/agent.ts` `rate_limit_event` | no SDK bump; `rate_limit_event` is edited only if the plan records `utilization` | **Not fired**; this change replaces the guess with measured tokens but leaves the experimental API alone. If the plan reads `utilization` in that branch, the stale note is closed by this change. |
| `2026-11-16-team-summary-share` (shared runner; `recentRecipients`, `ADDRESS` charset, resend counting) | a third chat-path use of the Claude adapter | **arguable** (preview is a separate adapter, not a use of `createChatAgent`) | The shared **usage extractor** is the small common piece this change needs; the full shared runner stays out (it would refactor three `execute` loops in a metering slice). Re-defer. |
| `2026-11-17-filters-prompts-model` #9 (settings store fault takes chat/share down through the budget count) | next edit of `chat/guards.ts` `chatAvailability` | **yes** (`restRefusal` gains the pool) | **In scope as a constraint**: the pool also reads `settings.db`, so the fail-closed rule now has two reasons; keep it (decision 6) and make the cause visible (`usage_db=`/`settings_db=` words), do not widen it. |
| `2026-11-17-filters-prompts-model` #10 (preview test gaps, guard order with two refusals) | next edit of `settings/preview.ts` or `guards.ts` `runAvailability` | **yes** | **Partly in scope**: the guard-order cases including the new `pool_*` refusals and `preview` recording usage on `done`/`stopped`; the other listed gaps stay. |
| `2026-11-17-filters-prompts-model` #12 (`chat/agent.ts` exports ten internals) | next edit of `chat/agent.ts` exports | **maybe** (only if the extractor is exported from there) | Put the extractor in its own module (`src/core/usage/`), not in `chat/agent.ts`; then it does not fire. |
| `2026-11-15-item-chat` F6 (bad `chat.db` takes the item page down) | first `chat-migrations/0002` | **no** (no chat migration) | Same rule applies to `usage.db` reads in the pane: degrade, never throw (in scope for the new reader). |
| `2026-11-15-item-chat` F7 (Warsaw helper triplication) | S-05 | stale | The pool reuses `guards.ts` `warsawMidnight`; no fourth helper. |

## Autonomous decisions

1. **Next step `/10x-research`, not `/10x-plan`** (the skill's default). Chosen: research — fixed by the step prompt;
   also the extractor's contract on real result shapes, the `stream_event` partial usage, the `ad-ops-root` filter
   behaviour on extra fields and the engine image's write path to `usage.db` need grounding. Rejected: `/10x-frame`
   (the owner fixed the framing). Would change: none — the prompt fixed it.
2. **Store: new `usage.db` track; pool sizes as `settings.db` keys.** Rejected: columns on `summaries`/`messages`/
   `shares`/`previews` (each is a migration on an existing track → `DB_TOO_NEW` for the previous image after a rollback,
   breaking the nightly run or chat), `runs.db` (fixed-vocabulary run record, one writer `record-run`), `settings.db`
   tables (a 0002 there takes `/settings`, chat and share down on rollback). Why: the project's rollback rule
   ("separate tracks the previous image never opens"). Would change: a decision to accept a rollback that breaks the
   old image, or a single-writer requirement for `usage.db` (then the engine would write its rows into `ai-digest.db`
   through a migration shipped one release ahead).
3. **Tokens in the pool = input + output + cache read + cache creation**, USD beside. Rejected: input+output only
   (would hide the transcript that is re-sent every turn, mostly as cache reads — the real driver of a long thread);
   a cost-weighted token (not what the owner asked). Would change: a week of measurements showing cache reads dominate
   and the owner preferring USD or a weighted count as the limit.
4. **`usage.db` is not backed up.** Rejected: adding it to the snapshot. Why: it is a measurement log (like `runs.db`);
   adding it re-opens the S-07 reinstall-order trap (old `SNAP_FILE_RE` publisher and old pull script refuse the
   snapshot until the maintainer reinstalls and copies the script), and the successful summaries' cost already lives in
   the backed-up `ai-digest.db`. Loss = the pool resets and the call history is gone. Would change: the owner wanting
   cost history to survive a server loss (then a `[human]`-ordered rollout like S-07 row 2.7).
5. **`CHAT_DAILY_TURNS` kept as an extra guard** (unchanged value 30), the token pool checked after it. Rejected:
   replacing it. Why: it bounds calls the pool cannot see (a stopped turn, a preview whose result never came, the E2E
   fake without usage), and is already tested and copied. Would change: measurements showing the turn count refusing
   before the token pool in normal use (then raise or drop it, a settings key).
6. **Fail closed on a `usage.db` fault for the pool** (chat/share/preview refused „niedostępne”, word `usage_db=`), like
   the budget on a `settings.db` fault; the **engine never fails** on a `usage.db` fault (summarise goes on, prints
   `usage=record_failed` once, exit unchanged). Why: the pool is a gate; the nightly summary is the product. Would
   change: the owner preferring chat to stay open when the meter is broken.
7. **Share counts against the day pool only, not the thread pool; previews against the day pool only.** Why: the owner
   should be able to send a team summary after a thread used its pool; previews have no thread. Would change: the owner
   seeing share generations as part of "the conversation".
8. **Checked before the call; the crossing turn finishes.** Rejected: estimating the next turn and refusing early, or
   `maxBudgetUsd` per call (USD, a single call). Why: a turn's size is unknown beforehand; refusing mid-stream would
   waste the spent tokens. The overshoot is at most one turn (bounded by the context caps: transcript 60 000 chars,
   history 40 000 chars, `TURN_MAX_MS`). Would change: measured single turns larger than ~20 % of the thread pool.
9. **Start pool values (cautious, measured first): 200 000 tokens per thread, 1 000 000 tokens per day**, reset at
   Warsaw midnight (the same `warsawMidnight` as the daily budget). Basis: a turn re-sends the trimmed transcript
   (`TRIM_LIMITS.max` 60 000 chars) and up to 40 000 chars of history, roughly 15–35 k tokens per turn, so ~6–10 long
   turns per thread and ~30–60 turns a day, in line with `CHAT_DAILY_TURNS = 30`. No live call is made to measure
   (the subscription limit is the scarce resource): research reads the per-turn numbers from the first metered week in
   production and the owner retunes in `/settings`. Would change: the first week's numbers.
10. **Refusal copy** (proposal, `DESIGN-GAP`: the kit has no wording): thread — „Ta rozmowa wykorzystała swoją pulę
    (<n> tokenów). Zacznij nową rozmowę albo zwiększ pulę w Ustawieniach.”; day — „Dzisiejsza pula czatu wykorzystana
    (<n> tokenów). Odnowi się o północy.”; USD always with „równowartość ceny API, subskrypcja nie nalicza opłat za
    wywołanie”. Would change: owner copy.
11. **Where the owner sees it: chat pane, `/settings`, one dashboard card, CLI, `ssh ad-ops runs` integers** (list
    above); mail footer, item-page cost, Friday cost alarm, utilisation gauge and backup are `[human]` candidates.
    Why: the owner asked for data to find savings in summaries (dashboard + CLI + `usage.db`) and a chat gate (pane +
    settings); the mail is the product and stays content-only by default. Would change: the owner asking for any
    candidate.
12. **Follow-ups**: the summarise-adapter batch (#1–#5 of filters-prompts-model and their sources) is re-deferred,
    although the "result parsing" wording fires, because the edit reads numbers and changes no classification or text;
    `settings`/guards #9 and #10 are taken as a constraint and partly as tests. Would change: research finding that the
    usage read needs a change to the failure classification itself.

## DESIGN-GAP usage-metering (Phase 4)

The board and `designs/` have no screen or wording for these surfaces; each carries a `DESIGN-GAP 18` comment in code (decision 10 covers the refusal copy, `DESIGN-GAP 17`).

- `/settings` „Pula czatu”: a `Card` between „Model” and the prompts, two integer fields (labels above, the allowed range under each, as the filters form), today's use under them. Copy in `src/app/settings/copy.ts` (`POOL_INTRO`, `pool_saved`) and `pool-form.tsx`.
- Chat pane meter: two plain muted lines („Ta rozmowa: x / pula tokenów”, „Dziś: x / pula tokenów, ~y USD (…)”) between the refusal block and the composer; „—” for an unknown count, „Zużycie: niedostępne.” on a store fault (`chat/usage-meter.tsx`).
- Dashboard „Zużycie Claude”: three `StatTile`s (dziś, ostatni nocny przebieg, koszt streszczeń tygodnia „ostatnia udana próba” beside „wszystkie próby”), a 7-day per-source list, the not-a-bill note and „Budowanie digestu i wysyłka nie wywołują modelu” (`dashboard/usage-card.tsx`).
- The USD figure is the SDK's API-price estimate (`total_cost_usd`), never a bill: every USD string carries „równowartość ceny API, subskrypcja nie nalicza opłat za wywołanie” (or the card's „nie rachunek” sentence).

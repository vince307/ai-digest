# Handoff — `usage-metering` (slice fix:usage-metering)

Written by the `/10x-new usage-metering` step: the change identity exists with the claims checked against the pinned
SDK and the stores, a proposed shape, defaults for every open owner question and the triggered follow-ups. Nothing is
implemented. The next agent must not put metering columns into an existing migration track (any of them breaks the
previous image after a rollback, `DB_TOO_NEW`): the store is the new `usage.db` track, pool sizes are `settings.db` keys.

## 1. State

| | |
|---|---|
| Branch | `feat/usage-metering`, cut from `main` at `77468c8` |
| Commits | 1 on top of `77468c8`: `docs(usage-metering): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/usage-metering/change.md` | identity, owner decisions, claim / repo now / correction table (SDK 0.3.322 fields, where each adapter drops usage, `summaries.usage`/`cost_usd`, budget, rollback rule), proposed shape, visible surfaces with `[human]` candidates, migrations, `deploy/`, follow-up triage, 12 autonomous decisions |
| `context/changes/usage-metering/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/usage-metering` |
| `grep` of `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` (version 0.3.322) | `SDKResultSuccess` and `SDKResultError` both carry `total_cost_usd`, `usage` (main loop only), `modelUsage` (per model, the field the SDK recommends for accounting), `num_turns`, `duration_ms`; `SDKRateLimitInfo.utilization` optional; experimental usage API marked unstable |
| `grep` of the four adapters (`summarise/agent.ts`, `chat/agent.ts`, `settings/preview-agent.ts`, `chat/share.ts` via `createChatAgent`) | only summarise keeps `modelUsage`/`total_cost_usd`, on success only; the others keep nothing |
| `sqlite3 -readonly data/ai-digest.db` (local) | 0 summaries locally: no local measurement possible; no live Claude call was made (the subscription limit is the scarce resource) |
| lint / typecheck / unit / build / smoke / e2e | not run: a docs-only step (no code changed); baseline unchanged from the contract line |

No deliberate break: nothing executable changed.

## 4. Next command

`/10x-research usage-metering`

## 5. Open

- Research must ground: (a) a real `result` message's `modelUsage`/`usage` shape for a chat turn and a summarise call
  (from the SDK types and tests, or a recorded fixture; no live call unless the owner allows it); (b) whether
  `stream_event` `message_start`/`message_delta` usage is usable for `measured=partial` in `src/core/chat/agent.ts`
  `createChatAgent`; (c) that `deploy/ops/ad-ops-root` `cmd_runs` filter keeps extra ` tokens=<n>` fields on
  `chat_turn=`/`share_generate=`/`settings_preview=` lines; (d) the engine image's write path for `root/data/usage.db`
  (`deploy/systemd/ai-digest-run.sh` mounts) and `next.config.ts` `outputFileTracingIncludes` for the new track;
  (e) two writers (engine + portal) on one SQLite file: WAL and `busy_timeout` in `src/core/db/open.ts`.
- Pool start values (200 000 tokens per thread, 1 000 000 per day) are a cautious guess; retune from the first metered
  week (`[human]` candidate row for the plan).
- `[human]` candidates listed in `change.md` (mail footer, item-page cost, Friday cost alarm, utilisation gauge,
  backing up `usage.db`).
- `[human]` row expected: reinstall `deploy/` after the verified deploy only if the plan adds the `usage_db=` journal
  word to `deploy/ops/ad-ops-root`.
- `DESIGN-GAP`: refusal and usage copy for the chat pane, `/settings` „Pula czatu” and the dashboard card (proposals in
  `change.md` decision 10).
- Follow-ups re-deferred (to be written into `context/changes/usage-metering/follow-ups/review-fixes.md` by the plan or
  impl step): filters-prompts-model #1–#5 (summarise adapter), team-summary-share shared runner; taken as constraint:
  filters-prompts-model #9 (`guards.ts` `chatAvailability` fail-closed) and part of #10 (guard-order tests).

## 6. Autonomous decisions

Recorded in full (chosen, rejected, why, what would change the answer) under `## Autonomous decisions` in
`context/changes/usage-metering/change.md`. Summary:

1. Next step `/10x-research` (fixed by the step prompt). Would change: none.
2. Store `usage.db` (new track) + pool keys in `settings.db`; rejected columns on existing tracks (rollback
   `DB_TOO_NEW`). Would change: accepting a rollback that breaks the old image.
3. Pool tokens = input + output + cache read + cache creation. Would change: measurements + owner preferring USD.
4. `usage.db` not backed up (avoids the S-07 reinstall-order trap; success costs already in `ai-digest.db`). Would
   change: owner wanting cost history to survive a server loss.
5. `CHAT_DAILY_TURNS` kept (30) as an extra guard. Would change: it refusing before the pool in normal use.
6. Pool fails closed on a `usage.db` fault; the engine never fails on it. Would change: owner preferring an open chat.
7. Share and preview count against the day pool only. Would change: owner counting share as part of the thread.
8. Pool checked before the call; the crossing turn finishes. Would change: single turns > ~20 % of the thread pool.
9. Start values 200 000/thread, 1 000 000/day, Warsaw midnight reset, no live measuring call. Would change: first
   metered week.
10. Refusal copy proposed (DESIGN-GAP). Would change: owner copy.
11. Surfaces: chat pane, `/settings`, dashboard card, CLI, journal integers; mail footer etc. `[human]`. Would change:
    owner asking for a candidate.
12. Summarise-adapter follow-ups re-deferred although "result parsing" fires. Would change: research finding the usage
    read needs a classification change.

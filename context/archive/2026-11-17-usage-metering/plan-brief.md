# usage-metering — Plan Brief

> Full plan: `context/changes/usage-metering/plan.md`
> Research: `context/changes/usage-metering/research.md`

## What & Why

On 2026-11-17 the nightly `summarise` stopped on the weekly subscription limit, and nobody could say what had used it.
The owner: "musimy mieć dane". Every Claude call is now measured in tokens and in the SDK's USD estimate (API-price
equivalent, not a bill). Chat gets a token pool per thread and per day, which refuses the next turn once the pool is
used up.

## Starting Point

Only `summarise` keeps any numbers, and only the last successful attempt's (`summaries.usage`/`cost_usd`). Chat, share
and preview drop the SDK's `modelUsage` entirely. The chat's only limit is `CHAT_DAILY_TURNS` = 30 turns a day.

## Desired End State

- A new `usage.db` holds one row per call, for every summarise attempt, chat turn, share generation and preview.
- The owner sees the numbers:
  - a dashboard „Zużycie Claude” card (today, last night, this week's digest cost, 7 days);
  - a meter in the chat pane;
  - `pnpm run usage`;
  - ` tokens=` in the journal lines.
- The pool sizes are set in `/settings` „Pula czatu”.
- A turn over the thread pool or the day pool is refused before any call, with copy.
- The nightly run is never gated.

## Key Decisions Made

| Decision | Choice | Why | Source |
|---|---|---|---|
| Store | New track `usage.db`; pool sizes as `settings.db` kv keys | No existing track migrates, so the previous image survives a rollback | Research / change.md |
| Capture | Optional recorder, first in each `result` branch, plus one `none`/`partial` from `finally` | Every attempt is recorded, a late result is kept, classification is untouched | Research |
| Pool tokens | input + output + cache read + cache creation | Cache reads of the re-sent transcript drive long threads | change.md |
| Gate | `pool_day` after `budget` in `restRefusal`; `threadPoolRefusal` for chat only; checked before the call; fail-closed | One place for chat, share and preview; a broken meter never runs unpooled | Research |
| Start sizes | 200 000 per thread, 1 000 000 per day, editable | Measure first, start cautiously | change.md |
| Meter refresh | Existing `router.refresh()` on turn end; `done` frame unchanged | The ARTIFACT GAP read showed the refresh already happens | Plan |
| Backup | (ii′): in the snapshot only with `AI_DIGEST_BACKUP_USAGE=1` from the reinstalled wrapper | An old installed regex would refuse every snapshot from the first night | Research |
| E2E isolation | Own `usage` project after `settings`; seed deletes `usage.db` from Phase 2 | A lowered day pool must not refuse parallel specs | Plan |

## Scope

**In scope:**

- The store and the extractor.
- Capture in four adapters.
- The ` tokens=`, ` cost_usd=` and ` usage=` fields on the `summarise:` line, and ` tokens=` on the journal lines.
- The pool gate and its settings, through the CLI and `/settings`.
- The pane meter, the dashboard card, the `usage` CLI and the readiness `usage_db=` line.
- Backup opt-in, `deploy/` regexes and the journal word.
- Runbook and `AGENTS.md`.
- E2E and the visual gate.

**Out of scope:**

- Mail cost line, per-item cost, Friday cost alarm, utilisation gauge (`[human]` candidates).
- Any change to summarise error classification.
- The experimental SDK usage API.
- A pool on the nightly run.
- Migrations on existing tracks.

## Architecture / Approach

The adapter's `result` (or its absence) goes to `usageOfResult`/`usageOfStream`, then to the caller's recorder closure
(which binds ids), then to `recordCall` (one sync INSERT into `usage.db`). The guards read `sumTokensSince` and
`sumThreadTokens` against `readPoolSizes` from `settings.db`. The surfaces read the same store, and the dashboard also
reads `summaries` × `digest_items` for the week's cost.

## Phases at a Glance

| Phase | Driver / full e2e | What it delivers | Key risk |
|---|---|---|---|
| 1. Store + extractor | tdd / no | `usage.db`, readers, one numbers definition | 0 shown as measured |
| 2. Capture | tdd / yes | rows from all four adapters, summary line, journal, fake usage | a recorder fault changing an outcome or exit |
| 3. Pool + settings | tdd / yes | `pool_day`, `pool_thread`, `setPool`, CLI, pool view states and refusal copy (plan-review F1) | a fault running unpooled; a refused turn calling Claude |
| 4. Surfaces | impl / yes | `/settings` card, pane meter, dashboard card, `usage` CLI, readiness | a view throwing on a broken store |
| 5. Backup + deploy + docs | impl / no | (ii′) opt-in, regexes, journal word, runbook | the old-wrapper snapshot trap |
| 6. E2E + visual | e2e / yes | serial pool spec, screenshots | a lowered day pool leaking into other specs |

**Prerequisites:** branch `feat/usage-metering` on `77468c8`, with S-07 (`settings.db`) merged.
**Estimated effort:** six fresh-agent phases.

## Open Risks & Assumptions

- Whether SDK error results carry real or zeroed usage. Rows keep `is_error`/`subtype`, and the first metered week
  answers it.
- Rollout before the owner's reinstall: `usage.db` stays on the server only. After the reinstall plus the Pi copy, it
  reaches the snapshot. If only the server is reinstalled, the Pi rejects pulls and `pull-stamp` alarms after 72 h.
- Rollback: the previous image never opens `usage.db` and ignores the pool keys. Chat falls back to `CHAT_DAILY_TURNS`.

## Success Criteria (Summary)

- After the first night, the dashboard shows last night's calls, tokens and USD (labelled not a bill). `pnpm run usage`
  agrees with it.
- A long thread is refused with „Ta rozmowa wykorzystała swoją pulę…”, while a new thread still works. Lowering the day
  pool in `/settings` stops chat and share at once, with no deploy.
- No metering fault ever changes a summary, a turn or an exit code.

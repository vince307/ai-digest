# Live tuning — video-verdict-summary (Phase 5)

Run 2026-11-10/11 on a temporary root (copy of `data/ai-digest.db` and `channels.json`), local subscription login, `ANTHROPIC_API_KEY` unset (name count 0). Model `claude-sonnet-5-5`, prompt sha8 `e3fad1a8`, no prompt edit (no iteration needed). No transcript text recorded.

Model calls: 4 successful (cap 10). Eight earlier attempts (4 videos x 2) failed in the CLI argument validation (`--json-schema ... no schema with key or ref ".../draft/2020-12/schema"`) before any model call; fixed by dropping `$schema` (`cliJsonSchema()`), unit-tested. Total cost 0.3265 USD.

| video id | channel | lang | chars | trimmed | verdict | cost_usd | output tokens |
|---|---|---|---|---|---|---|---|
| ANeMTAvDlxs | UCb2Y3vMeD6N4WDt5Acw7Arw | pl | 23753 | no | watch | 0.0734 | 1291 |
| XzjSx7u9mGw | UCn8ujwUInbJkBhffxqAPBVQ | en | 60016 (from 229530) | yes | skip | 0.1076 | 1208 |
| RYIV5E2Xq60 | UCMwVTLZIRRUyyVrkjDpn4pA | en | 25690 | no | skim | 0.0569 | 1319 |
| 1v7ldJiyH-Y | UC_x36zCEGilGpB1m-V4gmjg | en | 22816 | no | skip | 0.0889 | 3526 |

`verdict_reason` (Polish), abridged:

- ANeMTAvDlxs (watch): installable with one script and usable this week (parallel agent sessions, persistence, inter-agent skill); first half is comparison, skip to about 06:30.
- XzjSx7u9mGw (skip): beginner Python course, long setup sections and an ad; nothing a senior TS/Node engineer deploys this week.
- RYIV5E2Xq60 (skim): test data and the role split are applicable now; sponsor and intro are filler; the results from about 11:10 suffice.
- 1v7ldJiyH-Y (skip): mostly intro and concept demo with no code, tool name or instructions.

All four passed the schema; Polish fields, tool names in English, timestamps cited from the transcript. `num_turns` is not stored by the adapter. The one trimmed input (60016 chars) still gave a coherent verdict. Verdict quality is the `[human]` row 5.8.

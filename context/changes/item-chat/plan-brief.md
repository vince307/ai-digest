# item-chat — Plan Brief

> Full plan: `context/changes/item-chat/plan.md`
> Research: `context/changes/item-chat/research.md`

## What & Why

Roadmap S-04 (FR-006): the owner talks to Claude about one item, with its summary and transcript in context, sees the
reply stream, and can come back to saved threads. Chat must yield to scheduled engine runs and stop, with a visible
reason, before it eats the subscription limit the nightly summarise needs (PRD Guardrails, Business Logic Changes).

## Starting Point

The item page (`src/app/items/[id]/`) renders a read-only item over `readItem`. The portal cannot call Claude today:
no token in `portal.env`, no SDK in the standalone output, no writable Claude home in `PORTAL_FLAGS`. No signal tells
the portal a run is active, and the backup covers only `ai-digest.db`.

## Desired End State

A chat pane on the item page with a thread disclosure, streaming replies, Stop that cancels the server's Claude child,
Regenerate that keeps prior versions, and visible refusals (disabled, no context, run active, quiet window, limit
pause, daily budget). Threads live in a backed-up `chat.db`. The code ships safe with chat disabled; the owner turns
it on by adding the token after the reinstall.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Thread store | `<root>/data/chat.db`, own forward-only track | Backup sees `root/data`; portal never writes the engine DB; previous image never opens it | Research |
| Backup | Snapshot `chat.db` only when it exists; file created on the first turn | Old root/home scripts reject an extra file until the reinstall | Plan |
| Run active | Wrapper marker `root/data/run-active` + Warsaw quiet windows | No live signal exists; windows cover the time before the reinstall | Research |
| Limit | Stop at any `rate_limit_event` status ≠ `allowed`, 429 or `rate_limit`; pause until `resetsAt` (else +5 h); 30 turns/day; never retried | `allowed_warning` is the SDK's own near-limit signal; usage API is experimental | Research + Plan |
| Streaming | POST route handler with SSE; thread edits as Server Actions | Server Actions are sequential and cannot stream | Research |
| Stop | Fetch abort + `stopTurnAction` | Disconnect propagation in the standalone server is unproven | Plan |
| No real Claude in tests | Fake `query` in unit/route tests; E2E-only scripted `query` behind three env/root conditions, feeding the real adapter | E2E=on needs streaming/Stop/limit without the subscription | Plan |
| Container | `/home/node` tmpfs, `CLAUDE_CONFIG_DIR`, `--memory 1g`; `/tmp` no exec unless the smoke proves it | Mirrors the engine's hardening; memory measured on the server later | Research + Plan |
| Readiness | Informational `chat=enabled|disabled|fake`, never a `problems` name | A name would make every deploy exit 3 | Research |
| Answers | Plain text; Markdown rendering deferred to S-05 | Safe with incomplete Markdown | Plan |

## Scope

**In scope:** `chat.db` + store + backup/restore; chat adapter, context, prompt, guards, `runChatTurn`; wrapper
marker; route, actions, packaging, image-smoke proof, readiness line, `portal-local.sh` token isolation; chat pane UI
(threads, states, composer, streaming, Stop, Regenerate); E2E specs.

**Out of scope:** thread delete or list page, Markdown rendering, recall across items (FR-007), the experimental usage
API, backup-timer alarm (F-02 #1), adding the token or reinstalling on the server.

## Architecture / Approach

Browser → `POST /api/items/[id]/chat` (session check) → `src/core/chat/turn.ts` `runChatTurn` (guards → context from
`readItem` + history → `createChatAgent` over an injected `query` → SSE events; persists to `chat.db` through
`src/core/db/chat.ts`). The wrapper writes `root/data/run-active` under its lock; the guard reads it. The SDK's bundled
CLI runs as a child of the portal under the portal's container flags with a minimal env.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. `chat.db` + backup (tdd) | Track, store, optional snapshot, scripts, § 17, wrapper run-active marker | Old scripts rejecting the new file |
| 2. Core turn (tdd) | Adapter, context, guards, turn, query source + guarded E2E fake | A retry loop or a missed stop path |
| 3. Server surface (tdd, full e2e) | Route, actions (Vitest `include` widened to `src/app`), packaging, readiness, image smoke | SDK/CLI not starting under the portal flags |
| 4. Pane: threads and states (impl, full e2e) | Thread picker, history, refusal states | Invented copy (DESIGN-GAPs) |
| 5. Composer and streaming (impl, full e2e) + seam sweep | Send, stream, Stop, Regenerate, drafts | Client/server stop mismatch |
| 6. E2E (e2e) | Streaming, Stop frees the server, refusals, saved threads, anon 401 | Flaky timing of the scripted stream |

**Prerequisites:** S-03 and F-02 done (they are); branch `feat/item-chat`.
**Estimated effort:** six agent phases plus impl-review, visual gate and ship; production enablement is five `[human]` rows.

## Open Risks & Assumptions

- CLI memory under a real turn is unmeasured (1g guess); `resetsAt` unit undocumented (fallback +5 h).
- `allowed_warning` may pause chat often; owner can tune the budget/rule later.
- Quiet windows mirror today's timers; a timer change must update them.

## Success Criteria (Summary)

- Locally and in E2E: a question streams and persists, Stop frees the server at once, refusals show their reason,
  saved threads stay readable — with no token and no Claude call anywhere in tests.
- In production after the `[human]` rows: one live turn streams and stops; backups carry `chat.db`; readiness stays `yes`.

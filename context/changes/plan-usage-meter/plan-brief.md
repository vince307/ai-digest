# plan-usage-meter — Plan Brief

> Full plan: `context/changes/plan-usage-meter/plan.md`
> Research: `context/changes/plan-usage-meter/research.md`

## What & Why

The owner sees the subscription plan's utilisation in its 5 h and 7 day windows — the last known reading taken from
the Claude calls the app makes anyway, with its age (PRD v4 FR-023, roadmap S-01). S-03 will pause guests on an
unknown or old reading and set its breaker after a week of these readings, so S-01 must measure first.

## Starting Point

Nothing stores a plan reading today. The chat and preview adapters see `rate_limit_event` but keep only its status and
type; the summarise adapter ignores the event. The dashboard card „Zużycie Claude” and `pnpm run usage` show tokens
and cost only.

## Desired End State

Every summarise, chat, share and preview call that carries the plan windows writes them to a new `data/plan.db`. The
dashboard card shows two tiles („Plan: okno 5 h”, „Plan: okno 7 dni”) with the percentage, the reading's age and the
reset time, muted when stale and „brak odczytu” when unknown; `pnpm run usage` prints the same as two lines; the
nightly `summarise:` line ends ` plan=<n>`, proving capture in production.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Source of the reading | `rate_limit_event` `unifiedWindows`, top-level fallback | arrives on every call with a response, zero extra fetch (bundle + 1 live call) | Research |
| Experimental usage API | not used | scope unverified for the setup token, extra fetch, labelled unstable | Research |
| Capture shape | injected `onPlan` callback beside `onUsage` | keeps every reading on every return path without editing result parsing | Plan |
| Store | new `data/plan.db`, own forward-only track, not backed up | the previous image never opens it; no backup regex change `[human-review]` | Research |
| Rows | one per window per event, latest by `observed_at`, 35-day prune | an aborted call still keeps what it saw | Plan |
| Freshness | stale after 30 min (5 h) / 6 h (7 d), unknown after reset | PRD names no number; one module S-03 can tighten `[human-review]` | Research / Plan |
| Gating | none in S-01; owner's chat guards untouched | no guests yet; thresholds after the week (PRD OQ 2, FR-029) | change.md |
| Fault handling | plan writes never feed the chat-pool breaker; `portal: plan_db=error` | S-01 gates nothing | Research |
| Follow-up #6 | week `known` count in, CLI and card | its trigger fires on these files, one count | Research |

## Scope

**In scope:** plan store + parser + classification + read side; engine and portal capture; `summarise:` word
` plan=`; `usage: plan` CLI lines; dashboard tiles; E2E fake event; `ad-ops-root runs` word `plan_db=`; AGENTS.md;
one E2E spec.

**Out of scope:** guest gate and thresholds (S-03); usage API; `usage.db` migration; readiness/status keys; alarms;
backup of `plan.db`; readings derived from `rejected` events.

## Architecture / Approach

Adapters (`summarise/agent.ts`, `chat/agent.ts`, `settings/preview-agent.ts`) parse each `rate_limit_event` with the
shared pure `planReadingsOf` and hand readings to an injected `onPlan`; callers (`run-summarise.ts`, and `bindPlan`
for `turn.ts`/`share.ts`/`preview.ts`) write them through `src/core/db/plan.ts`; `src/core/status/plan.ts`
`readPlanStatus` classifies them with `classifyPlanReading` for the card and the CLI.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Store, parser, freshness, read side (tdd) | `plan.db` track, `planReadingsOf`, `classifyPlanReading`, `readPlanStatus` | undocumented field shape |
| 2. Engine capture + usage CLI (tdd) | summarise `onPlan`, ` plan=` word, `usage: plan` lines, week `known` | full-line test expectations |
| 3. Portal capture + fake + ops word (tdd) | chat/preview `onPlan`, `bindPlan`, fake event, `plan_db=` in `runs` | byte-equal limit behaviour |
| 4. Dashboard tiles + seed + docs + sweep (impl, e2e gate) | two tiles in every card branch, DESIGN-GAP copy | existing E2E texts kept |
| 5. Browser proof (e2e) | `plan-reading.spec.ts` PU-E1/PU-E2 in its own project before `chromium` | serial order vs shared root |

**Prerequisites:** branch at `1eecf49` + research; no secret, no live call needed.
**Estimated effort:** ~5 agent sessions, one per phase.

## Open Risks & Assumptions

- The server's setup token was not observed delivering `unifiedWindows`; the ` plan=` word and a `[human]` row after
  the first nightly run settle it (fallback: the usage API) — blocks S-03.
- Use of Claude outside the app moves the plan without a trace; the card says so.

## Success Criteria (Summary)

- After one chat turn the dashboard shows both windows fresh with their age; with no reading it says „brak odczytu”.
- The first nightly production run prints ` plan=` above 0.
- Nothing the owner uses today changes behaviour (chat pool, limits, journal words, E2E texts).

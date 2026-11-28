# Handoff — `plan-usage-meter` (slice S-01)

Written by the `/10x-new` step of run `2026-11-28-m3`. The change identity exists with the roadmap claims checked
against the repo; nothing is researched or planned yet. The next agent must not assume the SDK gives both plan
windows on every call: that is the key unknown framed in `change.md` § Key unknown, to be answered with evidence.

## 1. State

| | |
|---|---|
| Branch | `feat/plan-usage-meter`, cut from `main` at `1eecf49` |
| Commits | 1 on the branch after this step (`docs(plan-usage-meter): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below changed) |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/plan-usage-meter/change.md` | change identity: source (PRD v4 FR-023), roadmap-claim vs repo table, key unknown for research, design/copy (DESIGN-GAP), triggered follow-ups, autonomous decisions |
| `context/changes/plan-usage-meter/handoff.md` | this handoff |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/plan-usage-meter` |
| gate (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |
| `ls context/foundation/lessons.md` | absent (no lesson to apply) |

No deliberate break: nothing executable changed.

## 4. Next command

`/10x-research plan-usage-meter`

## 5. Open

- Key unknown (research): does SDK 0.3.322 emit `rate_limit_event` with `utilization` on every call (summarise
  `src/core/summarise/agent.ts` `attempt` ignores the event today; `src/core/chat/agent.ts` `createChatAgent` `run` and
  `src/core/settings/preview-agent.ts` drop `utilization`), and is `Query.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET`
  usable with `CLAUDE_CODE_OAUTH_TOKEN` at zero model tokens? Live probe only on a temporary `AI_DIGEST_ROOT` (profile § 8).
- Store shape (research): new optional DB with its own track (previous image must never open it); `usage-migrations/0002`
  is not rollback-safe (`src/core/db/open.ts` `DB_TOO_NEW` in the previous image's `recordCall`).
- DESIGN-GAP: plan-window figures on the dashboard card `src/app/dashboard/usage-card.tsx` `UsageCard` — no Signal view or
  copy; proposal + `[human]` acceptance row in the plan.
- Follow-ups fired (see `change.md` § Open follow-ups): `2026-11-17-usage-metering` #5 (closed by this slice), #6 (in if
  cheap), #4/#7 (conditional on the store shape); `2026-11-16-chat-share-obs-fixes` usage-API note (fires on the
  `rate_limit_event` edit).
- Staleness bound: proposal in the plan, owner confirms (`[human-review]` decision 5 in `change.md`).

## 6. Autonomous decisions

1. Next step `/10x-research` instead of the skill default `/10x-plan` — fixed by the step prompt; the reading's source is
   unknown. Would change: the SDK question already answered on disk.
2. Clipboard hand-off of the skill skipped (unattended run); the next command is §4.
3. Scope: S-01 measures and shows, gates nothing (guest breaker is S-03, owner's chat guards unchanged, FR-029). Would
   change: the owner asking for an owner-side breaker now.
4. Migration expected: yes, as a new optional store with its own forward-only track, not `usage.db` 0002 and not the
   engine track. Would change: research proving another rollback-safe store.
5. Remaining decisions (no extra refresh call, staleness bound `[human-review]`, DESIGN-GAP copy) are recorded in
   `change.md` § Autonomous decisions with their reversal conditions.

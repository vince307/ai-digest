# team-summary-share — Plan Brief

> Full plan: `context/changes/team-summary-share/plan.md`
> Research: `context/changes/team-summary-share/research.md`

## What & Why

Roadmap S-05 (FR-008, must-have): „Właściciel może jednym przyciskiem zamienić wątek w podsumowanie dla zespołu,
przejrzeć je i poprawić, a potem wysłać mailem na wybrane adresy albo skopiować (Markdown / format do komunikatora
zespołu).” Copy is in scope so sharing never depends on sending mail to third parties.

## Starting Point

S-04 shipped item chat (`chat.db`, guards, single-flight slot, Agent SDK adapter, SSE route); the portal sends only the
login mail through `src/core/mail/smtp.ts`. A bad `chat.db` still takes the whole item page down (F6), the agent call has
no hard deadline (F7), and chat turns leave no journal line (F5). Production chat is `disabled` (owner's S-04 row 3.8).

## Desired End State

A thread with a complete answer shows „Podsumuj i wyślij”; the share page generates a team note (EN default, PL) through
every chat guard and the shared daily budget, the owner edits it beside a rendered preview and sends one mail to typed
addresses („Przekazano do wysyłki”) or copies it as Markdown / Slack text. Drafts and send records live in a new
`share.db`, backed up when present; the previous image never opens it. Production stays dark until the chat token.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Store | new `data/share.db`, own track | `chat.db` 0002 breaks item pages, chat and backup on the previous image | Research |
| Backup | `share.db` snapshotted when present; both regexes accept it | it can exist only after the token, and S-04 row 1.8 already orders the reinstall before it | Plan (orchestrator input, verified) |
| Generation path | `createChatAgent` + `chatAvailability` + shared slot + hard deadline | one Claude use, same guards and subscription rules | Research |
| Budget | chat turns + generations against the same 30 per day | portal work must not eat the nightly summarise's limit | Plan |
| Transport | SSE route mirroring chat | live text and Stop | Plan |
| One button | share page auto-starts generation when no draft exists | literal FR-008 wording | Plan |
| Input | only `complete` answers | SCREENS: sharing for completed answers | Plan |
| Recipients | typed or clicked chips only; ≤ 10 per send; ≤ 10 sends/day; one mail to all | no model-chosen recipients; bounded volume | Plan (owner row 4.5) |
| Send safety | `draft → sending` DB transition as the lock; certain failure keeps draft; lost reply → `uncertain` | mirrors `run-send.ts`; double submit sends once | Research |
| Copy formats | kit `copyForSlack` ported to markdown-it in `src/lib` (+ vitest include) | no new dependency, client-safe | Research |
| Follow-ups | F5, F6, F7 (rest), F8 in; chat Markdown, FR-009 out | same surface; F6 is rollback safety | change.md D6 |

## Scope

**In scope:** chat hardening (F5–F8), `share.db` store and backup, generation route, send/preview/draft operations and
actions, copy formats, share page and entry link, real 404 for `/items/<id>/share`, journal words, E2E.

**Out of scope:** FR-009 archive/resend/forward, recipients from settings (S-09), domain allow-list, chat-answer Markdown,
readiness changes, any secret or `portal.env` change, enabling chat in production.

## Architecture / Approach

Page `/items/[id]/share?thread=` → SSE route → `runShareGeneration` (`src/core/chat/share.ts`) → guards → adapter → rows
in `share.db` (`src/core/db/share.ts`). Edits/preview/send → Server Actions → `src/core/share/operations.ts` →
`composeShareMail` + the existing transport. Copy → `src/lib/copy-for-slack.ts` in the client.

## Phases at a Glance

| Phase | Driver / full E2E / image smoke | What it delivers | Key risk |
| --- | --- | --- | --- |
| 1. Chat hardening | tdd / yes / yes (+ install-ops) | F6 degrade, deadline, item tie, copy, `chat_turn` line, `ad-ops` filter words | broad phase; split point after F6 + turn |
| 2. `share.db` + backup | tdd / no / yes (+ install-ops) | track, store, send lock, budget sum, backup ± `share.db` | old installed scripts if the token comes first |
| 3. Generation | tdd / yes / yes | prompt, operation, SSE route, fake reply | a disabled chat must create no file |
| 4. Send + copy | tdd / no / no | rules, share mail, send/draft/preview ops, actions, Slack text | double submit, header injection |
| 5. Page + seam sweep | impl / yes / no | share page, entry link, 404, DESIGN-GAPs, docs | many states without a board design |
| 6. E2E | e2e / yes / no | generate → edit → send to sink → copy; anon | reused E2E dir or server |

**Prerequisites:** S-04 merged (done); branch `feat/team-summary-share` at `6f421de` + docs.
**Estimated effort:** 6 phase sessions plus review, visual gate and ship.

## Open Risks & Assumptions

- Token before reinstall → backups refused until reinstall (loud alarm, no data loss); `[human]` row 2.7 orders it.
- Cap values and EN default need the owner's confirmation (4.5); DESIGN-GAP copy and layout (5.7).
- Live proof only after S-04 rows 3.8/5.6 (5.8).

## Success Criteria (Summary)

- With chat enabled (fake in E2E), a note is generated, edited, sent once to typed addresses and copied, all from one page.
- With chat disabled, production is unchanged: no link, no new file, same readiness.
- A bad `chat.db`/`share.db` never takes an item page down; every share outcome leaves a fixed journal line.

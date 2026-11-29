# item-chat-below — Plan Brief

> Full plan: `context/changes/item-chat-below/plan.md`
> Research: `context/changes/item-chat-below/research.md`

## What & Why

PRD v4 FR-019 (S-05 of M-3): the owner talks about a material in a chat pane **under** the material at the full
content width, the page follows a growing answer while the user is at the bottom, and a jump „Rozmowa” at the top
leads to the chat. The owner's own words (`context/ideas/m3-scope.md` M3-04): a side column squeezes the chat and a long
answer runs out of view.

## Starting Point

`ItemBody` stacks article and pane below 1150 px and puts the pane in a 26rem side column above it. No scroll code
exists in `src/`; the window (not `main`) scrolls. The transcript is already collapsed by default. A guest gets no pane.

## Desired End State

One column at every width; the pane spans the content column with message text at 68ch. While an answer streams and
the user is at the bottom, each delta keeps the end and „Zatrzymaj” in view; scrolling up stops it and shows
„↓ do najnowszej”, which returns and refocuses „Zatrzymaj”. The owner-only link „Rozmowa” jumps to the pane and
focuses its heading.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Layout | one column at every width, `--container-chat` removed | owner decision M3-04 and FR-019's literal text | Research / change.md |
| Width `[human-review]` | pane at column width, text at `max-w-reading` | readable lines at 1280+ without shrinking the pane | change.md decision 3 |
| Jump | `<a href="#chat">` „Rozmowa” in `ItemBody`, focus `#chat-heading` | works without JS, guest-safe through the existing `chat !== null` | Research |
| „At the bottom” | ≤ 64 px from the document bottom, window scroll listener; any upward scroll or a wheel/touch/key intent unpins | the window is the scroller; growth never unpins; the user's scroll beats the next delta (plan-review F1) | Research / plan-review |
| Scroll motion `[human-review]` | instant everywhere, no smooth scroll | smooth scroll emits events that would unpin; no reduced-motion branch needed | Plan |
| Pinning | send and regenerate pin; thread switch never scrolls | the user's own action is the intent | Research |
| „↓ do najnowszej” | fixed bottom-centre, only while streaming and unpinned, `z-40` under the toast | in-flow would be invisible when the user reads above | Research / Plan |
| Sticky composer `[human-review]` | not in this slice | collides with the S-04 toast, not required by FR-019 | Research |
| E2E answer | `[e2e:long]` marker inside the existing fake, only under `fakeAccepted` | the 20-word answer cannot outgrow a viewport | Research |

## Scope

**In scope:** `ItemBody` layout, `chat-jump.tsx`, pane `focusableHeading` and message measure, `src/lib/answer-follow.ts`,
`use-answer-follow.ts`, „↓ do najnowszej”, `[e2e:long]`, `AGENTS.md` sync, a new E2E spec, GA-E2 link assertion.

**Out of scope:** sticky composer, smooth scrolling, following on the share page or settings preview, Markdown answers,
`item-detail.tsx` edits, any store/migration/journal/deploy change, guest chat (S-03).

## Architecture / Approach

Server markup changes in `ItemBody`; a pure client-safe rule (`reduceFollow`, `atBottom`) in `src/lib/` led by tests;
a thin client hook in the chat leaf feeds it window scroll metrics and stream phase/text and performs instant
`scrollTo` calls; Playwright proves the window behaviour with a long scripted answer at a short viewport.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Chat under the material and the jump (impl, e2e yes) | one column, full-width pane, 68ch text, jump + heading focus | header-row variant of the pane heading looks off |
| 2. Follow rule (tdd, e2e no) | `src/lib/answer-follow.ts` with boundary rows | a transition missed (end vs thread switch) |
| 3. Following, „↓ do najnowszej”, `[e2e:long]`, seam sweep (impl, e2e yes) | hook, control, marker, AGENTS.md | button vs toast at 400 px |
| 4. Browser proof (e2e, e2e yes) | ICB-E1…E5 in their own project `chat-below`, GA-E2 link count 0 | overflow anchoring shifting `scrollY` while unpinned |

**Prerequisites:** none (S-04 shipped; branch at `b5cb325`).
**Estimated effort:** ~4 phase sessions; e2e 124 → 129.

## Open Risks & Assumptions

- Chromium's scroll anchoring keeps the unpinned reading position (asserted by ICB-E2).
- A 5 s thread toast can overlap the fixed button on a narrow screen (visual row 3.8).
- `[human]` rows 1.6, 3.9 block S-03 (guests will see this view); 4.4 is a VoiceOver check.

## Success Criteria (Summary)

- On a 1280 px screen the chat sits under the article and an answer stays in view while it streams.
- Scrolling up leaves the reader in place; one button brings them back.
- „Rozmowa” at the top takes keyboard and screen-reader users straight to the chat; guests see neither.

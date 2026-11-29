# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-new item-chat-below` step of run `2026-11-28-m3`: the change identity exists, no research or plan
yet. The next agent must not get wrong that the transcript is **already** collapsed by default (no work there) and that
the jump „Rozmowa” and the chat pane exist for the owner only (a guest's item page has no chat since S-02).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` (merge of #137, S-04) |
| Commits | 1 on the branch: `docs(item-chat-below): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat-below/change.md` | change identity: source (PRD v4 FR-019, owner decision `context/ideas/m3-scope.md` `### M3-04`), roadmap-claim corrections table, bound kit view, DESIGN-GAPs 1–4, migration verdict, triggered follow-ups, autonomous decisions 1–6 |
| `context/changes/item-chat-below/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat-below` (observed) |
| uniqueness: `ls context/changes context/archive \| grep item-chat-below` | none (only `2026-11-15-item-chat`, a different id) |
| repo checks behind the claims table | read in this step: `src/app/items/[id]/item-body.tsx` `ItemBody`, `item-detail.tsx` `ItemDetailView`, `page.tsx` `Detail`, `reader-chat.ts` `chatForRole`, `chat/chat-pane.tsx` `ChatPane`, `chat/message-list.tsx`, `src/components/reading-desk/app-shell.tsx`, `action-message.tsx`; greps for `scrollIntoView`/`scrollTo` (none), `max-w-chat` (one user), „Rozmowa” in `tests/e2e` (all scoped to the pane region, GA heading count 0) |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research item-chat-below`

## 5. Open

- DESIGN-GAPs (proposals for the plan, each needs a `[human]` acceptance row): 1 the jump link's form and place;
  2 the „↓ do najnowszej” control after following stops; 3 a sticky composer vs. the S-04 toast at the viewport bottom
  (`src/components/reading-desk/action-message.tsx` toast placement, `data-top`); 4 the pane width at ≥1150 px (frame
  `max-w-page`, text `max-w-reading`) — `change.md` § Portal, design and copy.
- Research questions: follow logic against the window scroll (`AppShell` `main` is not a scroll box) with a bottom
  threshold and `prefers-reduced-motion`; follow on regeneration and on thread switch; whether `--container-chat`
  (`src/app/globals.css`) is removed; rewrite of `src/app/items/[id]/item-body.test.ts` (asserts `wide:max-w-chat`);
  `tests/e2e/item-page.spec.ts` `DETAIL_DISCLOSURE` keeps working only while the pane keeps `id="chat"`.
- Follow-ups fired or likely: `2026-11-16-team-summary-share` „Chat answers rendered as Markdown” (fired, proposed out
  of scope); `2026-11-13-item-browse-and-page` #7 `item-detail.tsx` `transcriptSentence` (fires if `item-detail.tsx`
  is edited, cheap ride-along); `2026-11-29-portal-feedback-overview` #8 (new specs must not wait on the fallback h1)
  and #7 (share composer, not fired) — table in `change.md`.
- `[human-review]` decision 3 in `change.md` (width reading of „na całą szerokość”).

## 6. Autonomous decisions

Recorded in full in `change.md` `## Autonomous decisions` (1–6). Summary:
1. Next step `/10x-research` (step prompt) instead of the skill default `/10x-plan`; would change if the follow
   mechanics were already settled on disk.
2. The departure from the Signal two-column detail is the owner's decision (`context/ideas/m3-scope.md` `### M3-04`,
   PRD v4 FR-019), not tagged for review; would change with a new Signal detail screen.
3. `[human-review]` „cała szerokość” = the `max-w-page` content column, message text at `max-w-reading`; would change if
   the owner wants unbounded lines.
4. Scope: the item chat only, not the share page or the settings preview streams; would change if the owner asks for
   following there.
5. The jump „Rozmowa” only where the chat pane exists (owner); would change with S-03 guest chat.
6. No live region on the streamed text, following never moves focus, reduced motion = instant scroll.
- The skill's clipboard copy of the next command was skipped (unattended run; the orchestrator dispatches it).

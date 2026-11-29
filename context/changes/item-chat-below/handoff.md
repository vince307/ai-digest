# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-research item-chat-below` step of run `2026-11-28-m3`: research is done, no plan yet. The next
agent must not get wrong that the window (not `main`) is the scroller and that the per-delta follow must be an
**instant** scroll (a smooth programmatic scroll emits scroll events that would unpin the follow) — `research.md`
§ Summary.

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` (merge of #137, S-04) |
| Commits | 2 on the branch: `docs(item-chat-below): change identity (autonomous run)`, `docs(item-chat-below): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat-below/research.md` | research: layout switch, follow rule against the window scroll, jump target and focus, toast interplay, guest, E2E selectors, Playwright approach, kit copy/gaps, 4 proposed phases |
| `context/changes/item-chat-below/change.md` | frontmatter only: `status: preparing`, `updated: 2026-11-29` |
| `context/changes/item-chat-below/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat-below` (observed) |
| source reads in this step | `item-body.tsx` `ItemBody`, `item-body.test.ts`, `page.tsx` `Detail`, `reader-chat.ts` `chatForRole`, `item-detail.tsx` `ItemDetailView`, `chat/chat-pane.tsx` `ChatPane`/`LiveAnswer`, `chat/use-chat-stream.ts` `useChatStream`, `chat/run-stream.ts` `runStream`, `chat/composer.tsx` `Composer`, `chat/message-list.tsx`, `chat/thread-picker.tsx` (toast use), `primitives.tsx` `Card`, `src/lib/action-message.ts` `SUCCESS_MS`, `globals.css` scroll/reduced-motion/tokens, `src/core/chat/e2e-query.ts` markers |
| delegated read-only sweeps (2 Explore workers) | E2E specs/selectors/viewport/fake stream; Signal kit detail view + `ActionToast`/`AppShell`/observers — both completed, findings cross-checked against the reads above |
| lint / typecheck / unit / build / smoke / e2e | not run: research-only step, no code changed |

## 4. Next command

`/10x-plan item-chat-below`

## 5. Open

- DESIGN-GAPs 1–4 (`change.md` § Portal, design and copy) with the research's recommendations (`research.md` § Open
  Questions): 1 jump „Rozmowa” in `ItemBody` (accessible name exactly „Rozmowa”, focus to `#chat-heading` via `Card`
  `focusableHeading`); 2 a fixed „↓ do najnowszej” only while streaming and unpinned; 3 no sticky composer this slice
  (`ActionToast` has no scroll/resize recompute of `data-top`); 4 full column frame, messages at `max-w-reading`. Each
  needs a `[human]` acceptance row in the plan.
- E2E: no existing spec should need an edit; following needs a new E2E-only marker in `src/core/chat/e2e-query.ts`
  `createE2eQuery` (none gives a long/slow answer) plus `page.setViewportSize`. New specs wait on the region
  „Rozmowa”, not the fallback h1 (follow-up `2026-11-29-portal-feedback-overview` #8). `guest-access.spec.ts` "GA-E2"
  should gain a link „Rozmowa” count 0.
- Follow-up `2026-11-13-item-browse-and-page` #7 (`item-detail.tsx` `transcriptSentence`): fires only if the plan
  edits `item-detail.tsx`; the default branch is reached for `transcriptStatus` `null`/unlisted words — recheck before
  calling it unreachable.
- Markdown answers follow-up (`2026-11-16-team-summary-share`): fired, deferred (change.md table).
- `[human-review]` decision 3 in `change.md` (width reading) still open.

## 6. Autonomous decisions

1. **Research scope taken from `change.md` and the step prompt, no interview.** Chosen: the listed unknowns. Rejected:
   asking the owner. Would change: a new owner note on M3-04.
2. **Instant per-delta follow; smooth scrolling only for explicit controls and only without `prefers-reduced-motion`.**
   Why: smooth programmatic scroll emits intermediate scroll events that defeat the „user left the bottom” test; JS
   `scrollTo({behavior})` ignores the CSS reduced-motion rule. Would change: a measured E2E showing smooth follow
   without false unpins.
3. **Recommend no sticky composer in S-05** (`[human-review]`, DESIGN-GAP 3). Why: collides with the bottom toast,
   whose `data-top` is not recomputed on scroll; FR-019 does not require it. Would change: the owner asking for it.
4. **Recommend the jump in `ItemBody`** (condition `chat !== null` already there) rather than `page.tsx` or
   `ItemDetailView`. Would change: the visual gate showing it reads poorly above the article.
5. **Four coarse phases** (impl layout+jump; tdd follow; impl fake marker+docs; e2e proof), docs before the e2e phase.
   Would change: the plan finding the marker small enough to fold into phase 2.

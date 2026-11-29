# Handoff — `item-chat-below` (slice S-05)

Written by the `/10x-plan item-chat-below` step of run `2026-11-28-m3`: plan and brief are written, no code yet. The
next agent must not get wrong that every programmatic scroll is **instant** (`behavior: "instant"`, never smooth — a
smooth scroll emits scroll events that would unpin the follow) and that the window, not `main`, is the scroller
(`plan.md` § Critical Implementation Details).

## 1. State

| | |
|---|---|
| Branch | `feat/item-chat-below`, cut from `main` at `b5cb325` (merge of #137, S-04) |
| Commits | 3 on the branch: change identity, research, `docs(item-chat-below): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 26 (all `[ ]`; 4 phases) |
| Working tree | clean after the commit (five files staged by path) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/item-chat-below/plan.md` | the plan: 4 phases (impl / tdd / impl / e2e), Autonomous decisions, Known risks, Progress |
| `context/changes/item-chat-below/plan-brief.md` | two-page brief with the decision table |
| `context/changes/item-chat-below/change.md` | frontmatter `status: planned` |
| `context/foundation/roadmap.md` | S-05 `ready` → `planning` (At a glance row and `### S-05` Status) |
| `context/changes/item-chat-below/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/item-chat-below` (observed) |
| `scripts/ci-local.sh --log 5aff188a4bfc7169b6653cd03f09e27bd8adafab e2e` (sandbox disabled) | `124 passed (2.6m)` — regex `^\s+[0-9]+ passed`, used by row 4.5 |
| `scripts/ci-local.sh --log 5aff188a4bfc7169b6653cd03f09e27bd8adafab gate` | `Test Files  227 passed (227)`, `Tests  4229 passed \| 4 skipped (4233)` — regex `Tests .*[0-9]+ passed`, row 4.6 |
| `metadata-guard.mjs inspect` / `mark-planned` | ok, `changed: true` |
| Success Criteria ↔ Progress mapping | 1:1 checked (P1 5+2, P2 4, P3 6+3, P4 3+3) |
| source reads in this step | `item-body.tsx`/`.test.ts`, `page.tsx` `Detail`, `chat-pane.tsx`, `composer.tsx` (`#chat-question`, „Zatrzymaj”), `message-list.tsx`, `primitives.tsx` `Card` `focusableHeading`, `e2e-query.ts` `createE2eQuery`, `query-source.ts` `fakeAccepted` (via tests), `globals.css` tokens, `AGENTS.md` breakpoint sentence |
| lint / typecheck / unit / build / smoke / e2e | not run: planning step, no code changed |

## 4. Next command

`/10x-plan-review item-chat-below`

## 5. Open

- Human checklist (Progress rows): 1.6 `[human]` DESIGN-GAP 1 + 4 (jump form/place; width/measure) — blocks: S-03;
  3.9 `[human]` DESIGN-GAP 2 + 3 + instant scroll — blocks: S-03; 4.4 `[human]` VoiceOver; visual rows 1.7, 3.8;
  reviewer rows 3.7 (seam sweep), 4.5/4.6 (CI at ship).
- Visual gate for the streaming state (row 3.8) needs the fake: serve the visual port with the E2E seed root and
  `AI_DIGEST_CHAT_FAKE=1` + `AI_DIGEST_E2E_DIR` for that server only, or capture inside the E2E run (`plan.md` Phase 3
  Implementation Note).
- Known risk: Chromium scroll anchoring while unpinned (`use-answer-follow.ts`, ICB-E2); fixed button vs the S-04 toast
  at 400 px (`ActionToast`, row 3.8).
- Follow-ups: Markdown answers (`2026-11-16-team-summary-share`) fired, deliberately deferred; `2026-11-13-item-browse-and-page`
  #7 not fired (`item-detail.tsx` untouched); `2026-11-29-portal-feedback-overview` #7 not fired; #8 applied (specs
  wait on the region „Rozmowa”).

## 6. Autonomous decisions

1. **No interview; complexity MEDIUM, 0 questions asked** — research and change.md settled every solution choice;
   the remaining ones were decided from them (contract rule 1). Would change: an owner note on M3-04.
2. **Four phases: impl layout+jump, tdd follow rule, impl wiring+control+marker+docs+seam sweep, e2e proof.** Rejected:
   a separate docs phase (no code of its own). Would change: plan-review finding Phase 3 too wide.
3. **Instant scroll everywhere, no smooth scrolling** `[human-review]` (row 3.9). Would change: owner wants smooth.
4. **No sticky composer** `[human-review]` (row 3.9). Would change: owner asks for it.
5. **Pane at column width, text at `max-w-reading`** `[human-review]` (row 1.6). Would change: owner wants full lines.
6. **„↓ do najnowszej” fixed bottom-centre, `z-40`, focus to „Zatrzymaj” (`#chat-stop`)**; **jump in `ItemBody`
   focusing `#chat-heading`**; **threshold 64 px**; **`--container-chat` removed**; **`[e2e:long]` only inside the
   fake under `fakeAccepted`** — reasons and reversal conditions in `plan.md` § Autonomous decisions.
7. **`[human]` rows 1.6 and 3.9 carry `— blocks: S-03`** because S-03 `guest-chat-pool` shows this view to guests.
   Would change: S-03 rescoped away from the item page.

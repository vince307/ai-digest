# Handoff — `signal-portal` (slice fix:signal-portal)

Written by the `/10x-implement signal-portal phase 5` step (run `2026-11-22-signal`). Phase 5 (item detail, chat, docs, seam sweep,
plus the two orchestrator additions) is committed; the last impl phase is done and the next step is Phase 6 (E2E). The next agent must not get
wrong: `tests/e2e/items.spec.ts` already holds the `items-thumbnail` test (route-mocked i.ytimg.com), so phase 6 must not duplicate it, and
the throwaway screenshot spec is gone — do not commit one.

## 1. State

| | |
|---|---|
| branch | `feat/signal-portal` |
| commits | docs commits + p1 `0141de2` + p2 `843336d` + p3 `91de546` + p4 `aa951ce` + p5 (`feat(signal-portal): Szczegół materiału, czat i dokumentacja (p5)`, sha in `git log -1`) |
| pushed / PR / merged | no / none / no |
| `change.md` status | `in_progress` |
| `## Progress` rows remaining | 12 (`grep -c '^- \[ \]' plan.md`: manual 1.5 1.6 2.4 3.4 3.5 4.4 4.5 5.4 5.5 5.6 + phase 6) |
| working tree | clean after the p5 commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/items/[id]/page.tsx`, `item-detail.tsx` | `wide:` two columns (`wide:max-w-chat`), article on `bg-surface border rounded-md p-7 max-narrow:p-5`, `text-body`, three `max-w-reading` |
| `src/app/items/[id]/chat/chat-pane.tsx`, `message-list.tsx` | question on `bg-watch-background rounded-md`, „Claude” a mono accent eyebrow |
| `scripts/ui-literals.test.ts` | `EXCEPTIONS` is now empty |
| `src/components/reading-desk/primitives.tsx` | `FilterSelect` `w-full` (orchestrator (a)) |
| `src/components/reading-desk/thumb-image.tsx` (new client leaf), `item-thumb.tsx`, `src/lib/youtube-thumbnail.ts` (+ test) | orchestrator (b): `isPlaceholderThumbnail(naturalWidth)` (<= 120), image hides on load/error/already-complete, icon shows |
| `tests/e2e/items.spec.ts` | new `items-thumbnail` test (route-mocked SVG 120x90 vs 320x180) |
| `AGENTS.md` | Project Structure and Phase 2 web app updated (see plan P5 §3) |
| `context/changes/signal-portal/follow-ups/review-fixes.md` | six entries, each with `Trigger:` |
| `screenshots/after/detail-{1280,1100,400}-{dark,light}.png`, `detail-chat-*`, `items-{1280,400}-{dark,light}.png` | P5 after-shots (e2e seed, port 3101; fake video ids, offline, so the icon fallback shows) |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/signal-portal` |
| lint, format:check, typecheck | green |
| Vitest | 170 files / 3214 tests (P4 3210, +4: `isPlaceholderThumbnail` rows) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | green |
| full `pnpm exec playwright test` | 91 passed (P4 90, +1 `items-thumbnail`), no flake |
| break (a) | `max-w-[68ch]` back in `item-detail.tsx`: `ui-literals.test.ts` red (`item-detail.tsx:36: max-w-[68ch]`), restored |
| break (b) | chat `Card` title „Czat”: `item-chat.spec.ts` red on `region „Rozmowa”`, restored |
| break (c) | sweep grep `max-w-\[68ch\]` on the broken file reports 1 hit, 0 after restore |
| break (b-thumb) | `isPlaceholderThumbnail` forced false: `items-thumbnail` red (`Expected 0, Received 1` img), restored |
| meta-check | (a)/(b) are product code read by the real guards; (c) proves the grep pattern matches what it guards; the thumb break proves the hydrated component path, the unit rows only the helper |
| seam sweep | `max-w-[68ch]` in src 0; ui-literals entries for item-row/app-shell/68ch 0; `dashboard/icons.tsx` absent, imports 0; `--spacing-sidebar: 232px` 0; `md:` in app-shell/theme-toggle 0; `pager.tsx` builds no URL (`itemsHref` only); `i.ytimg.com` only in `youtube-thumbnail.ts` + test; `shadow-card` in primitives 0; `designs/` under src 0; one `VERDICT_LABELS` definition (`verdict-badge.tsx`), `filters.tsx` options use it |
| ports 3100-3103 | free after |

## 4. Next command

`/10x-e2e signal-portal phase 6`

## 5. Open

- Manual rows: 1.5 `[visual]`, 1.6 `[human]`, 3.4 `[visual]`, 3.5 `[human]`, 4.4 `[visual]`, 4.5 `[human]`, 5.4 `[visual]`, 6.6 `[human]`;
  `[reviewer]` 2.4, 5.5, 5.6, 6.5.
- Implementer compared detail + chat at 1280 (dark) with `detail-dark.jpg` and 400 (dark) by eye: surface, two columns, chat card, accent question and
  mono „Claude” match. Not shot: light compared against nothing, 1100 px one-column glance, generating/stopped/paused/error chat lines, share page.
- DESIGN-GAPs unchanged: the package's media block above the title and the chat „PRZYKŁAD” badge are not drawn (no player; demo-only).
- Follow-ups: `follow-ups/review-fixes.md`; still `[human]`: profile § 6 names the 2026-11-14 board.
- `share-composer.tsx` still uses Tailwind `xl:` (inherits, out of plan scope).
- No lessons file in the foundation folder; none applied.

## 6. Autonomous decisions

1. Phase driver `impl` as planned. Orchestrator (a): `FilterSelect` gets `w-full` (grid column fills at every width); rejected a grid-only fix
   (other `FilterSelect` users keep content width). Would change: another `FilterSelect` user wanting content width (pass `className`).
2. Orchestrator (b): a new client leaf `ThumbImage` (the plan's "0 new components in P5" is exceeded by this one, on the orchestrator's request).
   Detection: `naturalWidth <= 120` on load, on error and on a ref callback for an image complete before hydration. Rejected: CSS only (cannot detect),
   `next/image` (fetches through our server). Would change: YouTube changing the placeholder size, or the owner dropping thumbnails (follow-up).
3. The thumbnail proof is a committed e2e test (route-mocked i.ytimg.com with SVGs) in `items.spec.ts` rather than a throwaway check; no network.
4. Chat: the question block reuses `bg-watch-background` (the Signal tint) as planned; the package's „CLAUDE” eyebrow is mono accent without uppercase transform.
5. Seam sweep `md:` check read narrowly (app-shell and theme-toggle only, as the plan says); `xl:` left in `share-composer.tsx`.
6. Earlier decisions (P1-P4 handoffs, `plan.md` `## Autonomous decisions`) stand.

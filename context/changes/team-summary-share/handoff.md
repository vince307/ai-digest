# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-tdd` Phase 1 step of run `2026-11-15-obsfix4-s04-s06-s05`: Phase 1 (chat hardening, F5–F8) is
committed as `803996d`, rows 1.1–1.4 ticked. Do not get this wrong: `share.db` must never be created before
`chatAvailability` passes — including by `settleStaleShares`, which opens only an existing file (plan-review F1); and
`chatAvailability` in Phase 2 will read `share.db` (existence-gated), so Phase 1's turn/props degrade must keep covering it.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share` (from `main` at `6f421de`) |
| Commits | plan-review commits plus `803996d feat(team-summary-share): utwardzenie czatu: degradacja, termin, zakres wątku, dziennik (p1)`; this handoff + plan ticks in the next commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged; Phase 1 done) |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`); Phase 1 left: 1.5, 1.6 ([reviewer]) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/chat/deadline.ts` (+ test) | `withDeadline`, `DEADLINE_GRACE_MS` |
| `src/core/chat/turn.ts` (+ `turn.test.ts`) | degrade to refusal `unavailable` (`settleStale`, `chatAvailability`, `readThread`), deadline race at `TURN_MAX_MS + 10 s`, one `chat_turn=` line per turn, `deps.chatAvailability` test seam |
| `src/app/items/[id]/chat-props.ts` (+ test) | `chatProps(env, itemId, thread, item, now, log?)` moved out of `page.tsx`; `unavailable` view + deduped `chat_db=error` line |
| `src/app/api/items/[id]/chat/route.ts` (+ test) | 413 `too_large` over 16 KiB (header, then bounded read); `chat_turn=error` line from the `.catch` |
| `src/app/items/[id]/chat/actions.ts` (+ test) | `renameThreadAction(itemId, threadId, title)`, `setPinnedAction(itemId, threadId, pinned)`; foreign item → `invalid` |
| `src/app/items/[id]/chat/status-copy.ts` (+ test) | `statusLine(status, hasContent)`, `STREAMING_LABEL` |
| `chat-pane.tsx`, `message-list.tsx`, `composer.tsx`, `thread-picker.tsx`, `types.ts` | unavailable block (DESIGN-GAP 10), one streaming label, rename focus |
| `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`, `AGENTS.md` | five new portal words in the `runs` filter |
| `tests/e2e/item-page.spec.ts` | `DETAIL_DISCLOSURE` locator excludes `#chat details` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| RED (stub first) | `status-copy.test.ts`: `AssertionError: expected null to be 'Zatrzymano. Zachowano częściową odpow…'`; `chat-props.test.ts`: real `DB_TOO_NEW` thrown by `listThreads` (file at `user_version = 2`); actions: `expected { ok: false, reason: 'invalid_title' } to deeply equal { ok: true, … }`; route: 3 failures (no 413, no log); ad-ops: `expected [] to deeply equal [ …(7) ]`; deadline/never-settling agent: test timed out (30 s hang = slot never freed) |
| `vitest run` | baseline 96 files / 2189 + 3 files / 21 tests = 99 files / 2210, all green |
| Deliberate breaks (each red, restored) | chatProps try removed: version-2 case red with the real `database version 2 is newer than the code` error (real file via `openDatabase`, not a mock); `withDeadline` replaced by a plain await: never-settling case red (timeout); item check dropped in `threadOf`: `expected { ok: true, threadId: 1 } to deeply equal { ok: false, reason: 'invalid' }` |
| `pnpm lint && pnpm format:check` | clean (Prettier fixed `chat-props.ts`, `actions.ts`) |
| `next typegen && tsc --noEmit`, `pnpm build` | clean |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| `pnpm exec playwright test` | baseline 41 + 0 = 41 passed (the new `chat_turn=` lines appear in the WebServer log) |
| shellcheck (AGENTS.md command) | clean |
| `install-ops.test.sh` in Docker | `ALL PASSED` |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` |
| Ports 3100–3103 | free after |

Not covered by a test: the rename-field focus (a `useEffect` + ref in `thread-picker.tsx`; no jsdom in the suite, no E2E case).

## 4. Next command

`/10x-tdd team-summary-share` (Phase 2, `Driver: tdd`)

## 5. Open

- [human] rows (post-merge checklist): 2.7 reinstall `deploy/` from this merge or later + copy `ai-digest-pull.sh` before
  the chat token; 4.5 product values (10 recipients, 10 sends/day, subject 200, body 32 000, EN default, generations in the
  daily 30, complete answers only); 5.7 DESIGN-GAP copy (now also DESIGN-GAP 10, the „nie można odczytać zapisanych rozmów”
  line), route, auto-start, layout; 5.8 live generation + send after S-04 rows 3.8/5.6.
- [reviewer] rows: 1.5, 1.6 (CI), 2.5, 2.6 (CI), 3.5, 3.6 (CI), 4.4, 5.4, 5.5 (seam sweep), 6.3. [visual]: 5.6.
- Phase 2 must have `chatAvailability` read `share.db` only through an existence-gated handle (no file created) and the turn/props
  degrade already catches its throws (a newer `share.db` → `unavailable`).
- Plan contract deviation: `statusLine(status, hasContent)` has no `reason` argument (nothing in the views carries a reason; an
  unused parameter fails lint). No later phase depends on it.
- Risk: token added before the reinstall → installed publisher refuses snapshots with `data/share.db` (loud alarm).
- DESIGN-GAPs to record in Phase 5 (`plan.md` Phase 5 § 4), plus DESIGN-GAP 10 from this phase.
- Follow-ups the Phase 5 seam sweep files in `follow-ups/review-fixes.md`: `runBackup` newer optional db; chat-answer
  Markdown; FR-009. Item-chat follow-ups F5–F8 are implemented here (F7's SDK pin note and the third Warsaw time helper stay).

## 6. Autonomous decisions

- **Phase 1 driver stayed `tdd`**: no implementation existed; skill prompts (complexity, manual gate, clipboard) skipped, commit
  message the proposed one in Polish.
- **`deps.chatAvailability` test seam** on `runChatTurn` (chosen) over mocking the module: lets the „throw from
  `chatAvailability`” case be tested without module mocks. Would change: a project rule against test-only seams.
- **One streaming label kept under the live answer**, the composer's duplicate removed (chosen; the E2E specs use `.first()`).
- **Thread-action reason `invalid`** for a foreign item (chosen) with the same user text as `not_found`; the item id passes
  through `itemIdFromParam` first.
- **Deadline outcome** `{kind:"error", reason:"deadline"}` is internal; the stored and logged reason stays `error`.
- **`chat_turn` lines are not deduped** (random `dedupKey`): one line per turn, `reason=none` for `complete`.
- No AskUserQuestion; earlier decisions (plan, plan review) remain in `plan.md` `## Autonomous decisions`.

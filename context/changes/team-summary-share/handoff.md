# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-tdd` Phase 4 step of run `2026-11-15-obsfix4-s04-s06-s05`: Phase 4 (rules, share mail, send/save/preview operations,
Server Actions, Slack converter) is committed as `c4c8d84`, rows 4.1-4.3 ticked. Phase 5 is `Driver: impl`: the page must call only these
actions and import nothing from `src/core` in client files.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share` (from `main` at `6f421de`) |
| Commits | Phase 1 `803996d`, Phase 2 `24fba59`, Phase 3 `b17a440`, Phase 4 `c4c8d84`; this handoff in the next commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 20 (`grep -c '^- \[ \]' plan.md`); Phase 4 left: 4.4 [reviewer], 4.5 [human] |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/share/rules.ts` (+ test) | `RECIPIENTS_MAX` 10, `SENDS_PER_DAY` 10, `SUBJECT_MAX` 200, `MARKDOWN_MAX` 32000; `parseRecipients` (CR/LF/NUL refused before splitting), `checkSubject`, `checkMarkdown` |
| `src/core/mail/share-mail.ts` (+ test), `src/core/mail/smtp.ts` | `composeShareMail` (own markdown-it, `html: false`, eyebrow EN/PL DESIGN-GAP); `MailTransport.sendMail` accepts `to: string \| string[]` |
| `src/core/share/operations.ts` (+ test) | `sendShare`, `saveShareDraft`, `previewShare`, `warsawDayStart`; `SendResult`; line `portal: share_send=<sent\|failed\|uncertain\|refused\|cap\|busy> recipients=<n>` |
| `src/app/items/[id]/share/actions.ts` (+ test) | `saveDraftAction`, `previewAction`, `sendAction`: `requireSession` first; item id via `itemIdFromParam`; source read server-side |
| `src/lib/copy-for-slack.ts`, `src/lib/share-text.ts` (+ tests) | pure client-safe `copyForSlack` (markdown-it tokens) and `withSource` (also used by the mail) |
| `vitest.config.ts` | `include` gains `src/lib/**/*.test.ts` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| RED (stubs first) | all 32 new cases red on stubs (`Error: not implemented`); first assertion RED during GREEN: `AssertionError: expected '<https://x.com/p?q=1%7C2|a¦b> and [ba…' to be '<https://x.com/p?q=1%7C2|a¦b> and bad'` (markdown-it never parses a `javascript:` link, so it stays inert text; test corrected to say so) |
| `vitest run` (sandbox off) | baseline 103 files / 2278 -> 109 files / 2310 (+6 files, +32 tests), all green; `vitest list src/lib` collects the 4 lib tests |
| Deliberate breaks (each red, restored) | `beginSend` status guard dropped: first run left the concurrent case GREEN (meta-check: `sendShare`'s own `sending` precheck masked it), so the precheck was removed and the database transition alone guards; re-break: concurrent, lost-reply-resend and stale-`sending` cases red plus 2 `share.test.ts` cases; CR/LF/NUL check dropped: 4 cases red (rules + operations header cases); `src/lib/**` removed from `include`: `vitest run src/lib` -> `No test files found` |
| `pnpm lint && pnpm format:check` | clean |
| `next typegen && tsc --noEmit`, `pnpm build` | clean |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok`; port free after |
| E2E | skipped: `Full e2e in phase gate: no` (the page is Phase 5/6); impl-review and CI run the full suite |

## 4. Next command

`/10x-implement team-summary-share phase 5` (Phase 5, `Driver: impl`)

## 5. Open

- [human] rows (post-merge checklist): 2.7 reinstall `deploy/` + copy `ai-digest-pull.sh` before the chat token; 4.5 product values; 5.7 DESIGN-GAP copy, route, auto-start, layout (also DESIGN-GAP 10); 5.8 live generation + send.
- [reviewer] rows: 1.5, 1.6, 2.5, 2.6 (CI), 3.5, 3.6 (CI), 4.4, 5.4, 5.5 (seam sweep), 6.3. [visual]: 5.6.
- Phase 5 page: actions return typed results (`SendResult`, `SaveResult`, `PreviewResult`); an `uncertain` row resends only with `confirmUncertain: true`; `saveShareDraft` stores an empty recipients field as none and refuses an invalid one (an autosave of a half-typed address returns `invalid`, the client must tolerate it); the recipient chips come from `recentRecipients` (not wired yet).
- `previewAction`/`sendAction` read the item through `readItem`; a share whose item is gone is `not_found`.
- Generation records a failed reply's partial text in `markdown` (subject empty); a `complete` reply with an empty body is `generation_failed` reason `error`.
- The route streams `meta{shareId, turnId}`; Stop uses the shared `stopTurn(turnId)` (a Server Action for share Stop is Phase 5's client concern; the chat `stopTurn` action already works on the shared slot).
- Follow-ups for the Phase 5 seam sweep: `runBackup` newer optional db fails the whole snapshot; chat-answer Markdown; FR-009.

## 6. Autonomous decisions

- **Phase 3 driver stayed `tdd`**: no implementation existed; skill prompts skipped, commit message the proposed one in Polish.
- **`ShareDeps = TurnDeps`** (same injection points as a chat turn) instead of a new interface: less surface, and tests reuse the chat's helpers. Would change: share needing a dependency the chat has no use for.
- **Answers are fenced as `<odpowiedz>` with their own neutraliser** (a smuggled `</odpowiedz>` becomes `[/odpowiedz]`), on top of `fenceSafe`. Cap = the chat's `HISTORY_MAX_CHARS`, newest kept.
- **A failed or stopped generation stores its partial text** in `markdown` with an empty subject; the owner can see what arrived, the status is `generation_failed`.
- **The share route body cap is 4 KiB** (plan) and its `.catch` logs `share_generate=failed reason=error` with the error-name tail.
- **The fake's share branch keys on the prompt ending in the task line** (regex anchored to the end); chat prompts end in `Pytanie:`.
- No AskUserQuestion; earlier decisions remain in `plan.md` `## Autonomous decisions`.
- **Phase 4 driver stayed `tdd`**: no implementation existed; skill prompts skipped, commit message the proposed one in Polish.
- **Mail composed before the send lock** (plan order was lock, then compose): a compose error then never leaves a `sending` row. Would change: compose becoming costly or stateful.
- **`sendShare` has no in-process `sending` precheck**: the `beginSend` transition is the only concurrency guard (the first break showed a precheck masks it).
- **A `javascript:` link in the Slack copy stays literal text** (markdown-it does not tokenise it as a link); escaped, so inert.
- **`saveShareDraft` accepts an empty recipients field** (saved as none) so autosave works before the owner types anything.
- **Source line** `Source|Źródło: [title](url)` is Markdown from `withSource` for both mail text and HTML; title brackets escaped.

# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-e2e` Phase 6 step of run `2026-11-15-obsfix4-s04-s06-s05`: the browser specs are committed as `af26f8c`, rows 6.1-6.2 ticked, `change.md` is `implemented`. Phase 6 was the last phase; the next step is impl-review. Do not move the share spec back into the `chromium` project: it needs the chat-wide state to itself.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share` (from `main` at `6f421de`) |
| Commits | Phases 1-5 `803996d`, `24fba59`, `b17a440`, `c4c8d84`, `b858e4d`; Phase 6 `af26f8c`; handoff commits after it |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | only `[reviewer]`/`[visual]`/`[human]` rows (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/team-summary-share.spec.ts` | five serial cases (risk `team-summary-share`): no entry link before a complete answer (a stopped answer does not count), then link -> auto-started draft with the fake subject; edit survives reload; invalid address refused per address, nothing sent; two valid recipients -> one mail (subject, escaped HTML, source line) through the sink; both copy buttons on the clipboard |
| `tests/e2e/team-summary-share.anon.spec.ts` | anonymous POST to the share route 401, share page redirects to `/login?next=` |
| `tests/e2e/support/chat-state.ts` | test-only `clearChatPause` (deletes the `chat_pause` row of the E2E root `chat.db`) |
| `tests/e2e/support/mailbox.ts` | `waitForMailAfter(count)` (decoded text of the next mail) |
| `tests/e2e/support/engine-seed.ts` | seed removes `share.db`, `-wal`, `-shm` of a reused root |
| `playwright.config.ts` | new project `share` (depends on `chromium`, clipboard permissions); `chromium` ignores the share spec; `webServer` untouched |
| `plan.md`, `change.md` | rows 6.1, 6.2 ticked with `af26f8c`; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean |
| `vitest run --passWithNoTests` (sandbox off) | 110 files / 2317 tests (baseline 110 / 2317, +0: Phase 6 adds no Vitest file) |
| `pnpm exec playwright test` (sandbox off) | 47 passed (baseline 41, +6: five share cases, one anon); ports 3100-3103 free after |
| Not run | `pnpm build` and `portal-local.sh smoke` (no product code changed; the Playwright `webServer` builds and serves it) |
| Break 1: `parseRecipients` returns only the first address | red on `expect(mail).toContain(B)` (Expected substring: the second address), restored. Meta-check: the sink mail lacks the second recipient, so the rule, not a locator, is what the test guards |
| Break 2: `saveShareDraft` skips `saveDraft` and answers `saved` | red on `toHaveValue(/Ręczna poprawka .../)` after reload (the saved status still appeared), restored. Meta-check: proves persistence in `share.db`, not client state |
| Break 3: `shareable: view !== null` | red on `toHaveCount(0)` (Expected 0, Received 1) of the entry link on the empty thread, restored (`git checkout -- src`) |
| Cross-spec interference found | the limit case of `item-chat.spec.ts` pauses chat for an hour in `chat.db` and chat turns share one slot, so the share spec first failed with a disabled send button. Fix: project `share` runs after `chromium`, and `beforeAll` lifts the pause through `chat-state.ts` |

## 4. Next command

`/10x-impl-review team-summary-share`

## 5. Open

- [human] rows (post-merge checklist): 2.7 reinstall `deploy/` + copy `ai-digest-pull.sh` before the chat token; 4.5 product values; 5.7 DESIGN-GAP copy, route, auto-start, layout; 5.8 live generation + send.
- [reviewer] rows: 1.5, 1.6, 2.5, 2.6 (CI), 3.5, 3.6 (CI), 4.4, 5.4, 5.5, 6.3. [visual]: 5.6 (twelve states, light and dark, 1280 and 400 px; also check the preview iframe stays a light canvas in the dark theme: `PREVIEW_HEAD` in `share-composer.tsx`).
- The signed-in `/items/<unknown>/share` 404 is still not browser-checked (unit-tested in `item-route.test.ts`; Phase 6 kept to the plan cases).
- The mailbox helper decodes quoted-printable per byte, so Polish letters in a sink mail are mojibake: specs assert ASCII text and the URL beside the title.
- The limit case of `item-chat.spec.ts` leaves the pause for the rest of the run; a future generation spec must run in the `share` project or lift the pause itself.
- DESIGN-GAPs 11-15 in `change.md`; follow-ups in `follow-ups/review-fixes.md`.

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
- **Phase 5 driver stayed `impl`**, skill prompts (exec mode, commit message) skipped: in-context, proposed Polish message.
- **Share page degrades with the chat's pattern** (`shareProps`, one journal line); a newer `share.db` surfaces as `chat_db=error` because `chatAvailability` reads it first. Would change: a distinct `share_db` line being wanted (then split the guard's count).
- **Auto-start is a one-shot ref in the composer**, never keyed to the row, so a refused or failed generation with no row shows „Spróbuj ponownie” instead of looping. Would change: owner row 5.7 preferring an explicit start.
- **Language change regenerates at once** (confirm when edited) instead of a second „Generuj” step; the select is disabled when generation is refused. Would change: owner not wanting a model call on a language switch.
- **The mail preview sits on a light canvas in both themes** (`color-scheme: light` + `Canvas` in the srcdoc head), since the mail has its own light styling and no hex may be written in a view.
- **`completeAnswers` split into its own module** to keep the item page bundle free of `import.meta.url` prompt readers; `share-input.ts` re-exports it. Would change: those readers moving behind a lazy import.
- **Copy buttons include the source line** (kit copies raw Markdown): a pasted note keeps its source. Would change: owner row 5.7.
- **Recipients are one text field** with „Ostatnio:” buttons, no chips with a remove button (listed in follow-ups).
- **Phase 6: share spec in its own Playwright project** after `chromium` instead of editing `item-chat.spec.ts`; the pause is lifted by a test-only helper. Would change: the item-chat limit case clearing its own pause (then the helper is unneeded).
- **No separate 404 spec**: kept to the plan cases. Would change: a reviewer wanting the browser proof of the share 404.

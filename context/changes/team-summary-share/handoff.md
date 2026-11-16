# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-implement` Phase 5 step of run `2026-11-15-obsfix4-s04-s06-s05`: the share page, the entry link, the real 404 and the seam sweep are committed as `b858e4d`, rows 5.1-5.3 ticked. Phase 6 is `Driver: e2e`: the page exists, so E2E specs may drive it; do not let a spec hit a real Claude or SMTP host (fake `query` and the sink only).

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share` (from `main` at `6f421de`) |
| Commits | Phase 1 `803996d`, Phase 2 `24fba59`, Phase 3 `b17a440`, Phase 4 `c4c8d84`, Phase 5 `b858e4d`; this handoff in the next commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged); gets a `## Design gaps (Phase 5)` table and `## Follow-ups closed by this slice` |
| `## Progress` rows remaining | 17 (`grep -c '^- \[ \]' plan.md`); Phase 5 left: 5.4 [reviewer], 5.5 [reviewer], 5.6 [visual], 5.7 [human], 5.8 [human] |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/share/page.tsx` | server page: `requireSession`, `readItem`, `shareProps`; cards for unavailable / no_answer / refused (DESIGN-GAP 12, 13) |
| `src/app/items/[id]/share/share-composer.tsx` | client composer (remounts on the share row id): subject, language, recipients + „Ostatnio:”, editor, sandboxed preview iframe (300 ms, request sequence), autosave 1 s, send / uncertain confirm, copy buttons, Stop; auto-starts one generation on mount when no share row and `canGenerate` (once, ref guard) |
| `src/app/items/[id]/share/use-share-stream.ts`, `types.ts` | SSE client of the share route (`onEnd(end, reason, hasRow)`), view types |
| `src/app/items/[id]/share-props.ts` (+ test) | the page's view: no_answer / refused / composer / unavailable; `settleStaleShares` first; one `chat_db=error` or `share_db=error` line (the guard counts generations in `share.db`, so a newer `share.db` is reported as `chat_db`) |
| `src/app/items/[id]/chat/availability-copy.ts`, `sse-frames.ts` | `stateBlock` moved out of `chat-pane.tsx` (shared refusal copy); `takeFrames` shared by both stream hooks |
| `src/app/items/[id]/chat/chat-pane.tsx`, `types.ts`, `chat-props.ts` (+ test) | entry link „Podsumuj i wyślij” (`shareable` prop; absent when `disabled`/`unavailable`); `availabilityView` exported |
| `src/core/chat/complete-answers.ts` | `completeAnswers` split out of `share-input.ts` (re-exported there): `share-input.ts` imports `context.ts` and prompt readers using `import.meta.url`, which broke `pnpm build` when the item page bundled it |
| `src/core/status/item-route.ts` (+ test) | pattern `^/items/([^/]+)(/share)?/?$`: a signed-in `/items/<unknown>/share` rewrites to the 404 path |
| `AGENTS.md`, `deploy/README.md` §§ 15-17 | seam sweep: share.db track and backup, page, route, actions, caps, uncertain state, `src/lib` tests, five journal words; reinstall before the token; restore of `data/share.db` |
| `follow-ups/review-fixes.md` (new), `change.md` | follow-ups with `Trigger:` lines; DESIGN-GAP table 5, 8, 10-15; F5-F8 closed with `803996d` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `vitest run --passWithNoTests` (sandbox off) | baseline 109 files / 2310 -> 110 files / 2317 (+1 file, +7 tests), all green (in the sandbox 47 env-bound tests fail: not product bugs) |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean |
| `pnpm build` | first run red: `fileURLToPath(new URL(...import.meta.url))` in `src/core/summarise/input.ts` reached through `share-input.ts` -> `context.ts` from the item page; fixed by `complete-answers.ts`; then green, `/items/[id]/share` listed |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok`, port free after |
| `pnpm exec playwright test` | 41 passed (baseline 41, +0: the share page's specs are Phase 6); ports 3100-3103 free after |
| Deliberate breaks | `bg-red-500` in `share-composer.tsx` -> `ui-literals` red (`share-composer.tsx:226: bg-red-500`); `(\/share)?` removed from the `item-route` pattern -> only the new share case red, the rest green; both restored from the staged copy, green again. Meta-check: the first proves the scan covers the new file; the second proves the share case is what protects the pattern (it did not pass by accident through the old cases) |
| Seam greps | `rg 'core/' share-composer.tsx use-share-stream.ts`: the composer imports `@/lib/*`, `../chat/availability-copy` and local actions only; `rg 'share\.db' AGENTS.md deploy/README.md` hits the map and §§ 16-17 |
| Not run | the signed-in `/items/<unknown>/share` 404 in a browser (Phase 6 spec; the decision is unit-tested and `proxy.ts` is unchanged) |

## 4. Next command

`/10x-e2e team-summary-share phase 6` (Phase 6, `Driver: e2e`)

## 5. Open

- [human] rows (post-merge checklist): 2.7 reinstall `deploy/` + copy `ai-digest-pull.sh` before the chat token; 4.5 product values; 5.7 DESIGN-GAP copy, route, auto-start, layout; 5.8 live generation + send.
- [reviewer] rows: 1.5, 1.6, 2.5, 2.6 (CI), 3.5, 3.6 (CI), 4.4, 5.4, 5.5, 6.3. [visual]: 5.6 (twelve states, light and dark, 1280 and 400 px; a visual run must also check the preview iframe stays a light canvas in the dark theme: `PREVIEW_HEAD` in `share-composer.tsx`).
- DESIGN-GAPs added: 11-15 (and 12, 13 in `page.tsx`), listed in `change.md`.
- Phase 6 facts: composer labels „Sugerowany temat”, „Odbiorcy (adresy po przecinku)”, „Edytuj Markdown”, „Podgląd wiadomości”; buttons „Wyślij”, „Kopiuj Markdown”, „Kopiuj dla Slacka”, „Wygeneruj ponownie”, „Zatrzymaj”; sent block `data-share-state="sent"` with „Przekazano do wysyłki”; `data-share-state` also `failed`, `uncertain`, `smtp_unconfigured`; generating block `data-share-generating`; regenerate/language change on an edited draft use `window.confirm`; the E2E SMTP is unconfigured unless the spec's env sets `SMTP_*` (the existing login mail already uses the sink on 3103, so send should be enabled).
- Autosave marks a draft `edited` on every save, so only user changes trigger it; an empty recipients field is saved as none.
- Copy buttons add the source line (`withSource`) to both formats, as the mail does.
- Follow-ups: `follow-ups/review-fixes.md` (backup of a newer optional db, chat answers as Markdown, FR-009, recipient chips).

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

# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-tdd` Phase 3 step of run `2026-11-15-obsfix4-s04-s06-s05`: Phase 3 (generation: prompt, input builder, operation,
SSE route, E2E fake, `share_generate` line) is committed as `b17a440`, rows 3.1–3.4 ticked. `createShare` sits after every refusal, so a
refused generation creates neither `chat.db` nor `share.db`.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share` (from `main` at `6f421de`) |
| Commits | Phase 1 `803996d`, Phase 2 `24fba59`, Phase 3 `b17a440`; this handoff in the next commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 23 (`grep -c '^- \[ \]' plan.md`); Phase 3 left: 3.5, 3.6 ([reviewer]) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/prompts/share.md` | Polish share prompt: `Subject:` first line, four sections EN/PL, task line `Zadanie: podsumowanie dla zespołu (<en\|pl>)` |
| `src/core/chat/context.ts` | new `itemContextParts(item)` (the item block, shared) and exported `fenceSafe`; `buildChatInput` behaviour unchanged |
| `src/core/chat/share-input.ts` (+ test) | `completeAnswers(turns)` (newest `complete` per question), `buildShareInput`, `parseShareReply`, `ShareContextError`, `SHARE_SUBJECT_MAX` |
| `src/core/chat/share.ts` (+ test) | `runShareGeneration(env, {itemId, threadId, language}, emit, deps)`; `ShareDeps = TurnDeps`; events `meta{shareId,turnId}`, `delta`, `done{shareId}`, `paused`, `stopped`, `error`; `ShareResult`; line `portal: share_generate=<draft\|failed\|refused\|busy> reason=<word>` |
| `src/app/api/items/[id]/share/route.ts` (+ test) | `POST {threadId, language}`: session first, JSON content type (415), 4 KiB cap (413), 404 bad id, 400 body; SSE frames of fixed words |
| `src/core/chat/e2e-query.ts` (+ `query-source.test.ts`) | the fake answers a prompt ending in the task line with a subject and four sections in chunks (en or pl); chat reply unchanged |
| `next.config.ts`, `scripts/image-smoke.sh` | `share.md` in `outputFileTracingIncludes`; the share-track smoke line also requires `/app/src/core/prompts/share.md` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| RED (stub first) | route test against a 501 stub: `AssertionError: expected 501 to be 401 // Object.is equality` (and `501 to be 415`); `share-input.test.ts`: `AssertionError: expected error to be instance of ShareContextError` (rest threw `not implemented`); `share.test.ts` on stubs threw `not implemented` |
| `vitest run` | baseline 100 files / 2229 -> 103 files / 2278 (+3 files, +49 tests), all green |
| Deliberate breaks (each red, restored) | `createShare` before the guard: 7 `share.test.ts` cases red incl. disabled, API key, run-active, foreign thread, `no_answer` and budget (meta-check: those cases assert on the real filesystem for `chat.db`/`share.db`, so they prove the creation order); `completeAnswers` including stopped answers: 2 input cases and the `no_answer` case red; route session check removed: both 401 cases red |
| `pnpm lint && pnpm format:check` | clean |
| `next typegen && tsc --noEmit`, `pnpm build` | clean |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| E2E (full, `Full e2e in phase gate: yes`) | baseline 41 -> 41 passed (+0; the share UI is Phase 5/6) |
| `docker build --platform linux/amd64 -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `PASS: portal image carries the share track` (now incl. `share.md`), `PASS: backup in the image: share.db snapshotted when present`, `ALL PASSED` |
| Ports 3100-3103 | free after |

## 4. Next command

`/10x-tdd team-summary-share phase 4` (Phase 4, `Driver: tdd`)

## 5. Open

- [human] rows (post-merge checklist): 2.7 reinstall `deploy/` + copy `ai-digest-pull.sh` before the chat token; 4.5 product values; 5.7 DESIGN-GAP copy, route, auto-start, layout (also DESIGN-GAP 10); 5.8 live generation + send.
- [reviewer] rows: 1.5, 1.6, 2.5, 2.6 (CI), 3.5, 3.6 (CI), 4.4, 5.4, 5.5 (seam sweep), 6.3. [visual]: 5.6.
- Phase 4: `beginSend` takes `dayStart` (Warsaw midnight); source line and recipients come server-side/body only; `share_send` lines carry a count, never an address.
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

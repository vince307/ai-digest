# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-tdd` step (Phase 3) of run `2026-11-16-chat-share-fixes`. Phase 3 is implemented test-first and committed (`17e88de`). Journal heads stay on prefixes `ad-ops-root` already passes (`share_db=`, `share_send=`, `source_add|source_remove`, `engine_db=`, `sources=`); no new head.

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 4 docs + P1 `4217ecf` + handoff + P2 `d08fb9c` + handoff + P3 `17e88de` + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 25 (rows 3.1-3.3 ticked with sha; 3.4 [reviewer], 3.5 [reviewer] left) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/share/operations.ts` | `sendShare`: transport built before `beginSend` (`deps.makeTransport` test seam, failure -> `failed`, row untouched); every `finishSend` guarded, store errors are their own `share_db=error \| Name CODE` line; `smtp=<3 digits>` on the failed/uncertain send line; best-effort `close` in a `finally`; `saveShareDraft` store error -> `{status:"error"}` |
| `src/app/items/[id]/share/actions.ts` | `SaveResult` gains `error`, `PreviewResult` and new `SendActionResult` gain `unavailable`; `context()` reads under a try; every action logs one `share_db=error` line |
| `src/core/sources/operations.ts` | `SourceCause`, `sourceCause(err)` (dns/timeout/tls/refused/reset/http_<n>/other); `failed` carries `error`, `temporary` carries `cause` |
| `src/app/sources/actions.ts` | line `source_add result=<r> kind=<k>[ cause=<w>][ \| Name CODE]`, remove likewise |
| `src/core/status/sources-list.ts` (new) | `loadSourcesList(root, {log, quiet})` used by `dashboard.ts` (quiet, keeps its `engine_db=unavailable code=sources_<w>`), `items.ts`, `sources.ts` |
| `src/core/status/sources.ts` | `readSourceStates` never throws (`unavailable`/`engine_error`), logs `engine_db=<state> code=` on a handle failure and `sources=<word>` |
| `src/app/items/[id]/share/share-composer.tsx` | only a compile fix: `unavailable` shares the existing `failed` copy (Phase 5 owns real copy) |
| Tests | `core/share/operations.test.ts`, `app/items/[id]/share/actions.test.ts`, `core/sources/operations.test.ts`, `app/sources/actions.test.ts`, new `core/status/sources.test.ts` |

## 3. Verification

| Command | Result |
|---|---|
| RED (assertions) | `expected { status: 'uncertain' } to deeply equal { status: 'failed' }` (transport build); `expected 'uncertain' to be 'sent'` (close throws); `expected [] to have a length of 1 but got +0` (share_db line after failed finishSend); `expected { status: 'closed' } to deeply equal { status: 'error' }`; `expected { status: 'temporary', ... } to match object` (cause words); `expected [ Array(1) ] to deeply equal [ Array(1) ]` (sources action tails); sources status test red on the missing line/reason |
| Break 1: `createTransport` moved after `beginSend` | red (`expected { id: 1, ... } to match object { status: 'draft' }`), restored |
| Break 2: try around the read pass removed (`status/sources.ts`) | red (`TypeError: secret detail` thrown), restored |
| Break 3: `error: e` dropped from the failed result (`sources/operations.ts`) | red (`expected undefined to be an instance of Error`), restored; meta-check: only the operation-level test sees it, the action tail tests feed a mocked result (they prove the action, not the operation) |
| Break 4 (extra): `finishSend(draft)` guard turned into a rethrow | red (`expected [] to have a length of 1 but got +0`), restored |
| lint, format:check (prettier --write on two files), typegen+tsc | OK |
| Vitest | 111 files / 2374 tests = baseline 110 / 2320 + 1 file / + 54 tests (run with the sandbox disabled) |
| build, smoke 3100 | OK |
| Playwright (full, `Full e2e in phase gate: yes`) | 47 passed = baseline 47 + 0 |
| Ports 3100-3103 | free |

## 4. Next command

`/10x-implement chat-share-obs-fixes phase 4`

## 5. Open

- Rows 3.4, 3.5 [reviewer] are not mine; 2.4, 2.5 and 1.4-1.6 also still open.
- `unavailable` (share actions) and `error` (autosave) are not yet read by the client with their own copy (Phase 5); `unavailable` reuses the `failed` text, autosave `error` just clears the status line as any non-saved answer.
- Channel `temporary` cause comes from `YouTubeError.status` or transport tags; channel path has no dedicated cause test (blog path does).
- `previewAction`/`sendAction` on a broken store: `sendShare` itself catches and answers `failed` (line `share_send=failed ... | Name CODE`); `unavailable` from `sendAction` only when `sendShare` throws.
- No migration; `ad-ops-root` untouched.

## 6. Autonomous decisions

- Manual gate, commit-message approval and next-phase question decided in place: committed the planned set only (subject `feat(...)`, production code dominates), stopped after Phase 3. Driver stays `tdd`; no implementation existed.
- Added a `makeTransport` dep to `SendDeps` as the test seam for "transport cannot be built" and "close throws"; rejected a module mock. Would change: reviewer prefers `vi.mock`.
- `readSourceStates` unclassifiable error answers `reason: "engine_error"` with only the line `withReadPass` already logs (`engine_db=error | Name`), so exactly one line.
- Dashboard keeps its own `engine_db=unavailable code=sources_<w>` line (loader `quiet`), items/sources log `sources=<w>`; rejected one shared line word because existing line words must stay.
- The sent-record store failure now logs `share_send=uncertain recipients=<n>` plus a separate `share_db=error | Name CODE` line (the tail moved off the send line).

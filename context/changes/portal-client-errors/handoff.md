# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-tdd` Phase 3 step of run `2026-11-23-audit-fixes`: `guardAction`, `callGuarded`, the skew prompt and the guarded call sites are committed (`06fe02f`).
The next agent must not get wrong: every `useActionState` in `src/app` now starts with `guardAction(` (scan test enforces it); `unstable_rethrow` runs first in every catch, so the login confirm redirect still works (E2E `setup` proves it); stream reasons (Phase 4) reuse `reportClientError` kind `stream`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | identity, research, plan, plan review, `e7f10df` (p1), `db5598a` (p2), `06fe02f` feat(p3), then a docs commit with this handoff and the ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 26 (`grep -c '^- \[ \]' plan.md`; rows 3.1–3.4 ticked; 3.5 `[visual]`, 3.6 `[human]`, 3.7 `[reviewer]` open) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/lib/guard-action.ts` (+ test) | `guardAction(action, onFail(kind, prev))`, `callGuarded(fn)`, `reportActionFailure(e)`, `ActionFailure`; `unstable_rethrow` first, then `unstable_isUnrecognizedActionError` → `action_skew`, else `action_reject` |
| `src/lib/confirm-outcome.ts` (+ test) | `runConfirm(onConfirm)` → `{done}` or `{done:false, skew, message}`; `CONFIRM_FAILED` fixed sentence; a thrown message is never shown |
| `src/components/ui/stale-page-notice.tsx` | `StalePageNotice` (`role="alert"`, „Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.” + „Odśwież”), DESIGN-GAP in header |
| `src/app/guard-action-scan.test.ts` | scan: every `useActionState(<…>)(` in `src/app` has `guardAction(` as first argument (generic and multi-line forms matched) |
| `src/app/settings/fail.ts`, `form-message.tsx` | `settingsFail`; `FormMessage` shows `StalePageNotice` for code `stale` |
| `src/app/settings/{filters,model,pool,recipients}-form.tsx`, `prompt-editor.tsx`, `version-list.tsx` | all `useActionState` wrapped; recipients keeps typed text via `prev.text` |
| `src/app/sources/{add-source-form,remove-source,types,messages}.ts(x)` | add form wrapped (code `stale` added to `SourceFormState`/`CODE`); `RemoveSource` returns `CODE` sentences / `CONFIRM_FAILED`, no throw |
| `src/app/login/{actions,login-form}.ts(x)`, `verify/confirm-form.tsx` | `RequestState`/`ConfirmState` accept client-set `stale`; both forms wrapped |
| `src/components/reading-desk/confirm-delete.tsx` | `onConfirm(): Promise<string \| null>`, classified by `runConfirm`; skew shows the prompt in the dialog |
| `src/app/items/[id]/chat/thread-picker.tsx`, `src/app/dashboard/manual-run.tsx` | direct awaits through `callGuarded` (skew → prompt; failed → new sentence „Nie udało się zapisać zmiany. Spróbuj ponownie.” / `REQUEST_REFUSAL_COPY.io`) |
| `src/app/items/[id]/share/share-composer.tsx` | three catches call `reportActionFailure(e)` first |
| `context/changes/portal-client-errors/plan.md` | rows 3.1–3.4 ticked with ` — 06fe02f` |

## 3. Verification

| Command | Result |
|---|---|
| First RED (stub that only passes the action through) | `guard-action.test.ts`: 6 failed, e.g. `maps an UnrecognizedActionError to skew…`; `confirm-outcome.test.ts` `expected { done: true } to deeply equal { done: false, skew: false, … }`; scan: `expected [ …(12) ] to deeply equal []` listing `src/app/login/login-form.tsx: requestLink,` … `src/app/sources/add-source-form.tsx: async` |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 180 files / 3309 tests (phase 2 left 177 / 3292; this phase +3 files, +17 tests; baseline 172 / 3226) |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 101 passed (baseline 101); setup project (login confirm redirect) green; ports 3100/3102/3103 free after |
| Break (a) every throw classified as skew (real `UnrecognizedActionError` imported from the installed package) | red: 4 rows (`maps any other throw to failed and reports action_reject`, `hands the previous state to onFail`, `reports action_skew for a skew and action_reject otherwise`, `classifies skew and failure and reports`); restored |
| Break (b) `prompt-editor.tsx` unwrapped | red: scan row lists `src/app/settings/prompt-editor.tsx: savePromptAction,`; restored |
| Break (c) `runConfirm` shows an error text instead of the fixed sentence | red: `never shows a thrown message, only the fixed sentence`; restored |
| Meta-check | (a) the skew class is the installed Next class, so the rows prove the `instanceof` detector, not a lookalike, and the plain-throw rows bind the failed arm. (b) the scan reads source text, so it proves the wrapper is present, not that it works — behaviour is the `guardAction` rows. (c) bound to `runConfirm`, the one place `ConfirmDelete` and `RemoveSource` take their text from; the JSX of the dialog is not rendered in Vitest (no jsdom), Phase 6 E2E covers the dialog |
| Full E2E in the phase gate | yes, run |

## 4. Next command

`/10x-tdd portal-client-errors phase 4`

## 5. Open

- Manual rows: 1.5, 1.6 (`[reviewer]`, 1.6 at ship); 2.5 `[reviewer]`; 2.6 `[visual]`; 2.7 `[human]`; 3.5 `[visual]` (refresh prompt on `/settings` prompt editor with the draft, and in the „Usuń” dialog on `/sources`; no browser trigger exists yet — Phase 6 builds the skew spec); 3.6 `[human]` wording; 3.7 `[reviewer]` (no action awaited outside `guardAction`/`callGuarded`; `stopTurnAction` in the stream hooks and the `logout` form remain outside, `share-composer.tsx` reports through `reportActionFailure`); 5.6 `[human]`; 6.5 reinstall `deploy/` after deploy; 6.6 production report.
- DESIGN-GAPs added: `stale-page-notice.tsx` (sentence, „Odśwież”), `thread-picker.tsx` `TRANSPORT_FAILED`, `confirm-outcome.ts` `CONFIRM_FAILED` (the old kit line kept).
- `reportActionFailure` in a `.catch` of `share-composer.tsx` rethrows Next control flow as an unhandled rejection (session expiry mid-preview); the window hook of Phase 2 will report it as `unhandled_rejection`: acceptable noise.
- Skew inside `ConfirmDelete`/forms has no rendered-DOM unit test (no jsdom); Phase 6 E2E must cover one form and the dialog.
- Earlier opens still hold (anon bad-JSON caller class, in-memory caps, share clipboard flake, tell `fix:engine-store-faults` OB-216 is done in Phase 5).

## 6. Autonomous decisions

- Driver `tdd` kept (testable core is `guardAction`/`runConfirm`/scan; JSX wiring done inline). Skill prompts (manual gate, how to proceed, commit message) decided in place: Polish message, stop after the phase.
- Skew state travels as a `code`/`result`/`reason` of `"stale"` inside each form's own state type (client-set), rendered as `StalePageNotice`; rejected: a separate skew `useState` per form (breaks the `useActionState` generic contract). Would change: a form needing both a server `stale` and the client one.
- `onFail(kind, prev)` receives the previous state so the recipients form keeps the typed text; rejected: a fixed state. Would change: nothing needing it.
- Login confirm failure arm maps to the existing `busy` copy (no new login text); skew shows the prompt. Would change: owner copy decision (row 3.6).
- `runConfirm` lives in `src/lib/confirm-outcome.ts` (client-safe, testable in Vitest) rather than inside the component; the scan test is `src/app/guard-action-scan.test.ts` (vitest includes `src/app/**`).
- `unstable_rethrow` of a cause-wrapped redirect rethrows the inner redirect, not the wrapper (Next's behaviour); the test asserts the inner error.

# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-e2e` Phase 6 step (previous: `/10x-tdd` Phase 5 step of run `2026-11-23-audit-fixes`: the four local fixes and the seam sweep are committed (`36f8096`)); Phase 6 E2E is committed (`0133b36`), the last phase; next is impl-review.
The next agent must not get wrong: all six phases are committed; rows 6.4-6.6 and the earlier `[reviewer]`/`[visual]`/`[human]` rows stay open for the owner and impl-review.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | identity, research, plan, plan review, `e7f10df` (p1), `db5598a` (p2), `06fe02f` (p3), `63f77d2` (p4), `36f8096` fix (p5), then a docs commit with this handoff and the ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 15 (all `[reviewer]`/`[visual]`/`[human]`; rows 6.1-6.3 ticked) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/dashboard/queue-copy.ts` (+ test) | `invalidWords(n)`; `queue-sentences.tsx` shows „<n> streszczeń nie da się odczytać” in the queue line |
| `src/app/sources/actions.ts` (+ test) | `source_remove result=unavailable kind=unknown`; `not_listed` revalidates |
| `src/app/settings/settings-props.ts` (+ test) | `settings_db=recipients`, `settings_db=error`, `usage_db=error` with the error; `poolView` takes `log` |
| `src/app/settings/copy.ts` (+ `nav.test.ts`) | `NEUTRAL_TEXT` for an unknown word; partial with no addresses has no colon |
| `src/core/settings/operations.ts`, `src/core/mail/recipients.ts`, `src/core/settings/test-mail.ts` | exported word lists `SETTINGS_REFUSALS`, `RECIPIENTS_REFUSALS`, `TEST_MAIL_CODES`; `SettingsResult.reason` is now typed |
| `AGENTS.md`, `deploy/README.md`, `src/proxy.ts` | proxy exception for `POST /api/client-error`, the client-errors bullet, `client_error` in the word lists, README § 15 note |
| `tests/e2e/client-errors.spec.ts`, `client-errors.anon.spec.ts`, `action-skew.spec.ts`, `portal-boundary.anon.spec.ts` (+1 test) | phase 6 specs: server and client crash card, anon window_error and login crash, skew in the prompt editor and the delete dialog, chat 502 |
| `follow-ups/review-fixes.md` | the dispositions of plan review F6, each with a `Trigger:` |

## 3. Verification

| Command | Result |
|---|---|
| New specs | 8 tests green: server crash card + report, client crash (digest none), anon landing `window_error`, anon `/login` crash, skewed prompt save, skewed removal dialog, chat 502, `portal-boundary` POST/GET/planted `message` |
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK |
| `vitest run` | 183 files / 3330 tests (unchanged, phase 5: 183 / 3330) |
| `pnpm build`; `smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 109 passed (baseline 101, +8), no flake; ports 3100/3102/3103 free after |
| Break (a) `ErrorView` stops calling `reportClientError` | red: both `client-errors.spec.ts` rows time out waiting for the 204; restored |
| Break (b) `guardAction` removed from `savePromptAction` | red: the prompt-draft row (refresh notice never shows); restored |
| Break (c) `clientErrorOpen` always false | red: the anon `window_error`, the anon `/login` crash and the `portal-boundary` POST row; restored |
| Break (d) `runStream` not reporting a fault | red: the chat 502 row (`waitForRequest` timeout); restored |
| Meta-check | (b) fulfils the real Next skew response (409, `x-nextjs-action-not-found`, `text/plain`) on the action POST, so the detector is proven against what the server sends; (a) and (c) turn red on the 204 the server gives, not on copy. A first attempt at (c)/(d) with `if (false)`/`return false` failed the build, so they were redone as `&& length < 0` |
| Not E2E | privacy (no message/query in the report) stays in Vitest; skew in other forms is covered by the guardAction unit rows |
| Full E2E in the phase gate | yes, run |

## 4. Next command

`/10x-impl-review portal-client-errors`

## 5. Open

- Manual rows: 1.5, 1.6 (`[reviewer]`, 1.6 at ship); 2.5 `[reviewer]`; 2.6 `[visual]`; 2.7 `[human]`; 3.5 `[visual]`; 3.6 `[human]`; 3.7 `[reviewer]`; 4.5 `[reviewer]`; 5.5 `[visual]` (Przegląd with the unreadable-summaries sentence, 1280 and 400 px, light and dark; „Wyloguj” in the top bar); 5.6 `[human]` (the sentence and the neutral settings sentence); 5.7 `[reviewer]` (sweep); 6.4 `[reviewer]` (specs vs e2e-quality-rules); 6.5 reinstall `deploy/` after deploy (README § 15 says `client_error` reaches `ssh ad-ops runs` only then); 6.6 production report.
- `usage_db=error` from `/settings` carries `state=<busy|unavailable>` and no error name (`withUsageRead` returns none); follow-up 5.
- Skew in `ConfirmDelete` and the prompt editor is now covered by `action-skew.spec.ts`; other forms rely on the `guardAction` unit rows.
- Earlier opens still hold (anon bad-JSON caller class, in-memory caps, share clipboard flake; tell `fix:engine-store-faults` that OB-216 (2026-11-18) is done here).

## 6. Autonomous decisions

- Driver `tdd` kept; skill prompts (manual gate, how to proceed, commit message) decided in place: Polish message, planned set only, stop after the phase.
- The word lists are exported from the core and `SettingsResult.reason` is typed (was `string`), so the enumeration test cannot drift from a copy. Would change: a core word set that cannot be listed as a const.
- The neutral sentence is new (`NEUTRAL_TEXT`, DESIGN-GAP „Nie udało się ustalić wyniku. Odśwież stronę, żeby sprawdzić stan.”), used for `formText` and `testMailText` unknown words; `nav.test.ts` row that wanted the failure sentence was updated. Would change: the owner picks other wording (row 5.6).
- A non-ok, non-`none` usage read has no error object: logged as `usage_db=error state=<word>`. Would change: `withUsageRead` returning the fault.
- Earlier phases' decisions stand.
- Phase 6: the dialog skew spec asserts the open dialog, not the row (a modal dialog hides the background from role queries); it uses the `empty` seed source, never the removable one the serial portal-sources spec deletes.
- Phase 6 driver `e2e` kept; commit message, next-phase and gate prompts decided in place; epilogue run (status implemented) with `[reviewer]`/`[visual]`/`[human]` rows open.

# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-tdd` Phase 5 step of run `2026-11-23-audit-fixes`: the four local fixes and the seam sweep are committed (`36f8096`); the next step is the E2E phase.
The next agent must not get wrong: Phase 6 builds on Phases 1-4 only; `AGENTS.md` and runbook §§ 15-16 already name `client_error`, the crash probe and `guardAction`, so Phase 6 adds no docs.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | identity, research, plan, plan review, `e7f10df` (p1), `db5598a` (p2), `06fe02f` (p3), `63f77d2` (p4), `36f8096` fix (p5), then a docs commit with this handoff and the ticks |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`; rows 5.1-5.4 ticked; 5.5 `[visual]`, 5.6 `[human]`, 5.7 `[reviewer]` open) |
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
| `follow-ups/review-fixes.md` | the dispositions of plan review F6, each with a `Trigger:` |

## 3. Verification

| Command | Result |
|---|---|
| First RED | `expected 'streszczeń nie da się odczytać' to be 'streszczenie nie da się odczytać'` (stub helper); `testMailText`/`formText` unknown word: `expected 'Nie udało się zapisać.' to be undefined`; revalidate `expected [] to deeply equal [ '/sources', '/' ]`; log rows `expected [] to have a length of 1` |
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK (one prettier fix in `copy.ts`) |
| `vitest run` | 183 files / 3330 tests (phase 4: 182 / 3322; +1 file, +8 tests) |
| `pnpm build`; `smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 101 passed (baseline 101), no flake; ports 3100/3102/3103 free after |
| `validate-rule-files.sh` | PASS (27 files, 0 missing) |
| Break (a) drop the `recipientsView` log | red: two `settings-props` rows; restored |
| Break (b) delete the `nul` sentence | red: `every core refusal and result word has its own sentence`; restored |
| Break (c) `plPlural` replaced by a fixed form | red: the 1, 2 and 22 rows (the 5 and 12 rows share the fixed form, so they stay green); restored |
| Meta-check | (b) walks `SETTINGS_REFUSALS`/`RECIPIENTS_REFUSALS`/`TEST_MAIL_CODES`, exported by the core and typed into its results, so a new core word fails the type or the row; the enumeration row was green from the start (every word already had a sentence), so it guards growth, not today's state |
| Seam sweep | one `DIGEST` and one `NAME` (`src/lib/client-error.ts`), one `routePattern`, one E2E directory rule (`e2e-dir.ts`); `client_error` in `AGENTS.md`, `deploy/README.md`, `deploy/ops/ad-ops-root`; no stale „zapisany w dzienniku” text |
| Full E2E in the phase gate | yes, run |

## 4. Next command

`/10x-e2e portal-client-errors phase 6`

## 5. Open

- Manual rows: 1.5, 1.6 (`[reviewer]`, 1.6 at ship); 2.5 `[reviewer]`; 2.6 `[visual]`; 2.7 `[human]`; 3.5 `[visual]`; 3.6 `[human]`; 3.7 `[reviewer]`; 4.5 `[reviewer]`; 5.5 `[visual]` (Przegląd with the unreadable-summaries sentence, 1280 and 400 px, light and dark; „Wyloguj” in the top bar); 5.6 `[human]` (the sentence and the neutral settings sentence); 5.7 `[reviewer]` (sweep); 6.5 reinstall `deploy/` after deploy (README § 15 says `client_error` reaches `ssh ad-ops runs` only then); 6.6 production report.
- `usage_db=error` from `/settings` carries `state=<busy|unavailable>` and no error name (`withUsageRead` returns none); follow-up 5.
- Skew inside `ConfirmDelete`/forms has no rendered-DOM unit test; Phase 6 E2E must cover one form and the dialog.
- Earlier opens still hold (anon bad-JSON caller class, in-memory caps, share clipboard flake; tell `fix:engine-store-faults` that OB-216 (2026-11-18) is done here).

## 6. Autonomous decisions

- Driver `tdd` kept; skill prompts (manual gate, how to proceed, commit message) decided in place: Polish message, planned set only, stop after the phase.
- The word lists are exported from the core and `SettingsResult.reason` is typed (was `string`), so the enumeration test cannot drift from a copy. Would change: a core word set that cannot be listed as a const.
- The neutral sentence is new (`NEUTRAL_TEXT`, DESIGN-GAP „Nie udało się ustalić wyniku. Odśwież stronę, żeby sprawdzić stan.”), used for `formText` and `testMailText` unknown words; `nav.test.ts` row that wanted the failure sentence was updated. Would change: the owner picks other wording (row 5.6).
- A non-ok, non-`none` usage read has no error object: logged as `usage_db=error state=<word>`. Would change: `withUsageRead` returning the fault.
- Earlier phases' decisions stand.

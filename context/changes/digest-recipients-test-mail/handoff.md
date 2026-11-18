# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-implement` Phase 3 step of run `2026-11-18-silent-fallbacks-s09`. Phase 3 is committed (`0104a25`) and green;
rows 3.1–3.4 ticked; 3.5, 3.6 `[human]`, 3.7 `[visual]`, 3.8 `[reviewer]` are not mine. The next agent must not get wrong: the
`ad-ops-root` filter must learn `test_mail=` and `prompt_image=` (Phase 4); the action journals `portal: test_mail=<word> recipients=<n>[ reason=][ accepted= rejected=][ smtp=]`
(counts only, never an address); the card does not use `FormMessage` (its state carries the typed text / rejected list), it has its own live regions.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail` |
| Commits | 4 docs + `a59a22f` (P1) + `f259e8e` (P2) + handoffs + `0104a25` (P3) + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 22 (open `[reviewer]`: 1.5, 2.5, 3.8; `[human]`: 3.5, 3.6; `[visual]`: 3.7; Phases 4–5 untouched) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/settings/recipients-form.tsx` | client leaf: one-line field, save, „Przywróć adres z serwera”, „Wyślij mail testowy” (disabled while the field differs from the saved list), own status regions; no `src/core` import |
| `src/app/settings/actions.ts` | `saveRecipientsAction`, `resetRecipientsAction`, `sendTestMailAction` (`fallback: "none"`, `source: "portal"`), `requireSession` first; kinds `recipients`, `recipients_default` |
| `src/app/settings/settings-props.ts`, `types.ts` | `RecipientsView`, `RecipientsFormState`, `TestMailFormState`; `recipientsView` never reads `MAIL_TO`; follow-up 13: `sources=<cause>`, `prompt_image=missing`; a stored value the parser refuses logs `settings_db=recipients` |
| `src/app/settings/copy.ts`, `page.tsx` | G1/G2 copy with DESIGN-GAP comments; section `recipients` first |
| tests | `actions.test.ts` (+10), `settings-props.test.ts`, `settings-imports.test.ts` |
| follow-up 13 | `Closed by digest-recipients-test-mail (p3)` line in the archived `review-fixes.md` |

## 3. Verification

| Command | Result |
|---|---|
| lint + format | green |
| typecheck | `next typegen` + `tsc --noEmit` clean |
| unit (sandbox disabled) | 164 files / 3162 tests = after phase 2 (164 / 3152) + 0 files / 10 tests |
| build, smoke 3100 | green; ports free after |
| E2E full | 75 passed = baseline 75 + 0 (existing settings specs unchanged); ports 3102/3103 free after |
| ui-literals | green |
| Deliberate breaks | (a) `requireSession` removed from `sendTestMailAction`: session row red; (b) `test-mail` import in `recipients-form.tsx`: import rows red; (c) `fallback: "env"` in the action: no_list row red; all restored, 34 settings rows green |
| Meta-check | (a) the row asserts `sendTestMail` is not called and no `settings.db`, so it proves the ordering; (c) uses the real operation with `MAIL_TO` set in env, so it proves the action's argument, not the operation; (b) a direct specifier check (a walk through `./actions` legitimately reaches `test-mail`, so the leaf is checked by its own specifiers) |

## 4. Next command

`/10x-tdd digest-recipients-test-mail phase 4`

## 5. Open

- 3.8 `[reviewer]`: the card reuses `Card`/`Input`/`Button` but not `FormMessage` (different state shape); DESIGN-GAP comments are in `copy.ts`, `recipients-form.tsx`, `page.tsx`.
- 3.7 `[visual]` is not done: needs the scratch-root visual gate of the plan's Phase 3 note (one-line field, so no CR/LF; refusal keeps the typed text).
- Phase 4 must add `test_mail=` and `prompt_image=` to the `ad-ops-root` filter and runbook/AGENTS word lists (also `settings_db=recipients`, `kind=recipients|recipients_default`).
- Phase 1 row 1.5 and Phase 2 row 2.5 `[reviewer]` still pending.
- Known risks unchanged.

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill prompts (manual gate, next phase, commit message) | proposed message, stopped after Phase 3 | AskUserQuestion | contract rule 1 | none |
| 2 | Recipients field | one-line `Input` | `Textarea` | `parseRecipients` refuses CR/LF; a form textarea sends CRLF | owner wanting multi-line |
| 3 | Form state | own states carrying the typed text, invalid and rejected lists | reuse `SettingsFormState`+`FormMessage` | the refusal must keep what was typed (follow-up 14 bug not repeated) | none |
| 4 | Test-mail enable rule | button disabled while the normalised field differs from the saved list | always enabled | tests what is saved (plan) | none |
| 5 | Invalid stored value | card „niedostępne” plus `settings_db=recipients` | show raw text | the engine would fall back to `MAIL_TO` for it | none |
| 6 | Driver | stays `impl` | — | rendered form | none |

# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-e2e` Phase 5 step of run `2026-11-18-silent-fallbacks-s09`. Phase 5 is committed (`406f664`) and green; rows 5.1–5.4 ticked;
5.5 `[reviewer]` is not mine. The next agent must not get wrong: the four serial recipients tests share `settings.db` and send 2 test mails of the cap 5, so a CI retry could meet the cap.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail` |
| Commits | 4 docs + P1 `a59a22f` + P2 `f259e8e` + P3 `0104a25` + P4 `db8d11a` + P5 `406f664` + handoffs |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | open `[reviewer]`: 1.5, 2.5, 3.8, 4.7, 4.8, 5.5; `[human]`: 3.5, 3.6, 4.9–4.11; `[visual]`: 3.7 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/settings.spec.ts` | four `digest-recipients (risk #1)` tests (server state + no_list, invalid refused and text kept + reload, mail to both addresses + partial, restore server address) |
| `tests/e2e/settings.anon.spec.ts` | `settings-gate: an anonymous Server Action POST to /settings sends no test mail` |
| `tests/e2e/support/mailbox.ts` | `waitForRawMailAfter` (headers needed for To/Subject) |

## 3. Verification

| Command | Result |
|---|---|
| settings + anon specs | green (first run red on an RFC 2047 Q-encoded subject: spec decoder added) |
| Break (a) `to: list[0]` in `sendTestMail` | both-in-To test red; restored |
| Break (b) `setText("")` on save | typed-text test red (`Expected "…, nope"`, received `""`); restored |
| Break (c) portal `fallback: "env"` (plan's MAIL_TO-rendered break is not possible: the portal never holds the value) | no-list test red; restored |
| Break (d) `/settings` added to proxy OPEN_PATHS | anon gate tests red (new Server Action test: 400 not a redirect); restored |
| Full Playwright suite | 80 passed = baseline 75 + 5; ports 3102/3103 free after |
| lint, tsc, prettier, Vitest | green; Vitest 164 files / 3168 tests (unchanged); build + smoke 3100 green, port free |

## 4. Next command

`/10x-impl-review digest-recipients-test-mail`

## 5. Open

- `[reviewer]` 1.5, 2.5, 3.8, 4.7, 4.8, 5.5; `[human]` 3.5, 3.6, 4.9–4.11; `[visual]` 3.7.
- Known risks unchanged (CI retries vs cap 5).

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Break (c) "render MAIL_TO in server state" | portal fallback `"env"` instead | literal render | the portal has no MAIL_TO value to render; the real rule is no fallback | none |
| 2 | Mixed phase | browser part only; delivery addressing logic covered by Phase 2 unit rows | AskUserQuestion | contract rule 1 | none |

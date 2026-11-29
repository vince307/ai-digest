# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-tdd two-weekly-editions phase 2` step of run 2026-11-28-m3 wrote this. Phase 2 is built test-first and committed (`1a6b910`). The engine commands now work per edition; no wrapper, unit or installer change yet (Phase 3).

The slot rule is unchanged: the **caller's flag, never the weekday**. No argument is the Friday edition on any day; `--tuesday` is the Tuesday one.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` |
| Commits | `7faf7bd` phase 1, `1a6b910` phase 2, plus the docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the orchestrator moves it) |
| `## Progress` rows remaining | 26 (`grep -c '^- \[ \]' plan.md`): 2.1–2.9 ticked |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/run-build-digest.ts` | `build-digest [--tuesday]`; edition file `digest/<E>.md` plus the cumulative `digest/<W>.md`; `openEditions` seam; the `editions.db` write is the last statement in the `ai-digest.db` transaction |
| `src/core/run-send.ts` | per-edition send (a `Target` is a legacy week or an edition); week-row mirror; older editions and legacy weeks first; `--tuesday`, `<W>-<d>`, bare week refused when it has editions |
| `src/core/run-check-sent.ts` | `--tuesday`, edition lines, legacy line when the week has no edition rows |
| `src/core/db/digests.ts` | `createWeekMirror` (start/restoreStart/sent); `weekEntries` keeps `summaryFailed` for a `no_transcript` claim at the limit |
| `src/core/db/editions.ts` | `previousBuiltAt(label)` |
| `src/core/digest/edition.ts` | `editionSendState` also reads a send the previous image started (`startedByTheWeek`) |
| `src/core/digest/render.ts`, `src/core/mail/compose.ts` | edition header (`RenderModel.edition`), subject slot word, `verdictOf` fallback to `skip` |
| `deploy/engine-line-fixtures.ts`, `deploy/systemd/ai-digest-run.test.ts` | edition sent lines in `NEW_SENT_LINES`, `EDITION_BUILD_SKIPPED_LINE`, two wrapper rows |
| `src/core/editions-rollback.test.ts` | the rollback proof (new) |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| First RED (no stubs needed: the commands still printed the old lines) | assertion failures, e.g. `expected '# AI Digest — tydzień 49 (30 listopad…' to be '# AI Digest — tydzień 49 · piątek (1–…'`, `expected 2 to be 1` (a `--tuesday` build exited 2 with the old usage), `expected { id: 'v1', … } to match object { summaryFailed: true }`, `expected '## ⏭ Pomiń…'` for an unreadable entry |
| GREEN | targeted files green, then the full suite |
| Deliberate break A: ` edition=` between `week=` and `sent` | red: 4 rows in `run-send.test.ts` (the edition sent line, `--tuesday`, legacy-first, the `SENT_REJECTED_ERE` row); restored. Meta-check: the wrapper greps themselves are covered by `ai-digest-run.test.ts` fixture rows |
| Deliberate break B: the mirror writes `sent_at` on every edition | red: `the mirror: the first edition sets the week row…`; restored. Meta-check: the F3 rollback row stayed green, so it needed break D |
| Deliberate break C: `saveBuilt` before `claim` | red: `a claim fault leaves editions.db without the edition`; restored. Meta-check: the opposite fault row (`editions.db` write fails, no claim) is green in both orders, so the claim-fault row is the one that proves the order |
| Deliberate break D: the mirror drops the „equals the edition's previous own `sent_at`” clause | red: the F3 rollback row and the mirror row; restored |
| `deploy/systemd/ai-digest-run.sh` | unchanged (`git diff --quiet`) |
| `pnpm lint && pnpm format:check` | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | clean |
| `node_modules/.bin/vitest run --passWithNoTests` (last run, after the final edit) | 232 files / 4345 tests passed (after phase 1: 231 / 4296; +1 file, +49 tests) |
| `pnpm build` / `scripts/portal-local.sh smoke 3100` | OK / `portal-local: ok` |
| E2E | not run: `Full e2e in phase gate: no`; the first full E2E is Phase 4 |

Rollback-proof situations green (`editions-rollback.test.ts`): Tuesday sent; Tuesday certain failure; Tuesday uncertain; roll forward after the previous image built and sent the week; `editions.db` deleted with an unsent edition; `editions.db` deleted after a sent Tuesday; F3 explicit resend with an earlier-built Friday; Tuesday timer off versus the twin previous-image sequence (file and subject byte-equal); plus the cross-file fault row.

ADAPT notes:
- Existing tests that assert `build-digest: week=… ` lines gained ` edition=<E>` (the token the plan names). In `run-send.test.ts` the helper `build` now emulates the previous image (a legacy week row), so the unchanged week-keyed rows keep covering the legacy path; the edition path has its own `describe` blocks.
- `run-backup.test.ts` restore proof: the build line says `edition=<W>-5 already sent`.

## 4. Next command

`/10x-implement two-weekly-editions phase 3`

## 5. Open

- Manual-only Progress rows (human checklist), unchanged: `[reviewer]` 1.6, 3.10, 4.9, 4.10; `[visual]` 4.8; `[human]` 4.11–4.15.
- Risk (F1 residue): with the Tuesday timer on, a manual dashboard `build-digest` on Monday or early Tuesday puts items into Friday's edition.
- Risk (F4): `QUIET_WINDOWS` `days: [2, 5]` pauses chat on Tuesday mornings even with the timer off. Accepted.
- Risk (F2 design): the Tuesday/Friday split of `friday` rows relies on the two `weekday_gate`s (Phase 3/4).
- Risk: `file=` on the build line stays the week file (`digests.path`); the edition file name is `digest/<edition>.md` and is not printed.
- Risk: a missing edition that the previous image's week send covers prints `already sent at <ts>` (send and check-sent) instead of `not built`; the Friday run therefore does not alarm after a roll forward.
- QUESTION: Accept that after a rollback following a sent Tuesday edition the previous image skips that Friday's mail and the items wait a week, with no alarm? — `src/core/run-send.ts` `sendOne` (week-row mirror) — blocks: none
- QUESTION: Accept the edition label `YYYY-Www-d`, the subject `AI Digest W49 · wtorek — <n> warto obejrzeć` and the Tuesday slot 06:00 + 07:30 instead of FR-020's literal „05:00”? — `src/core/digest/edition.ts` `editionFor`, `src/core/mail/compose.ts` `composeDigestMail`, `deploy/systemd/ai-digest-tuesday.timer` — blocks: none

## 6. Autonomous decisions

1. **Phase 2 prompts decided in place:** commit only the planned set, stop after the phase, no clipboard hand-off; the phase keeps `Driver: tdd` (no implementation existed). The „TDD gate” had no mixed question to answer.
2. **`editionSendState` extended** with `startedByTheWeek` (symmetric to rule 3): a send the previous image started on the week after the edition was built is `uncertain`. Without it the unchanged „sent-week rule” build tests (week row marked started only) would have rebuilt a closed week. The mirror rule is symmetric as well: the week's `send_started_at` is set when null or equal to the edition's previous own `send_started_at`, and restored on a certain failure only if this send changed it. Rejected: leave rule 3 only, because a started-but-unconfirmed old send would then be re-mailed after a roll forward. Would change: the owner wanting the narrower plan text (started only when null).
3. **A missing edition covered by a previous-image send** (`missingEditionState` is `sent`) prints `already sent` in `send` (exit 0) and `check-sent`, so the Friday run does not alarm after a roll forward.
4. **Current send target:** a Friday run with no edition rows for the week and a legacy week row (or `editions.db` absent) sends the legacy week with today's lines; `--tuesday` always names an edition.
5. **The rollback test uses a fake `MailTransport` object** (no network, no SMTP host) for brevity instead of the in-process `smtp-server`; the edition `run-send.test.ts` rows use the in-process server. Would change: a reviewer wanting the server there too.
6. **`file=` on the build line stays the week file** (every other token in place, as the plan says); the Friday-only edition file has identical content.
7. **Follow-ups closed here** (`verdict-skim-narrowing` #1, `digest-email-delivery` #1): `summaryFailed` stays true for a `no_transcript` claim at the failure limit even after a by-id summary; this reads the plan's „keeps `summaryFailed: true`” as that case.

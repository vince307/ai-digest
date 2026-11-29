# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-implement two-weekly-editions phase 4` step of run 2026-11-28-m3 wrote this. Phase 4 (dashboard editions, docs, seam sweep) is built and committed (`d2a1d3e`), the last code phase; the full E2E is green. The next step is the implementation review; do not re-open phases 1–3.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` |
| Commits | `7faf7bd` p1, `1a6b910` p2, `dbbfaf7` p3, `d2a1d3e` p4, plus the docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` (unchanged; the orchestrator moves it) |
| `## Progress` rows remaining | 10 (`grep -c '^- \[ \]' plan.md`): all manual (`[reviewer]` 1.6, 3.10, 4.9, 4.10; `[visual]` 4.8; `[human]` 4.11–4.15) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/status/dashboard.ts` | `lastDigest` gains `edition`/`slot`, `EngineStatus.tuesday`; the latest edition and its send state read through `withEditionsRead` + `editionSendState`, fallback to the week row |
| `src/core/db/editions.ts` | `EditionStore.hasTuesday` |
| `src/core/status/schedule.ts` | `SCHEDULE.tuesdayAt`, `nextDigest(now, { tuesday })`, `nextDigestAt` wrapper |
| `src/app/page.tsx`, `src/app/dashboard/dashboard-view.tsx` | tiles `W49 · wt` / `W49 · pt`, next detail `wtorek|piątek 06:00 · pobieranie codziennie o 05:00`, `nextSlot` prop; DESIGN-GAP comments |
| `src/app/dashboard/run-summary.tsx`, `manual-copy.ts` | „Wtorkowy” row only with a Tuesday record, „Piątkowy” from `slots.friday`, `SCHEDULED_WORDS.tuesday`, new `BUILD_HELPER` |
| tests | `dashboard.test.ts`, `schedule.test.ts` (incl. Tuesday timer equality), `dashboard-view.test.ts`, `manual-copy.test.ts` |
| `tests/e2e/support/engine-seed.ts` | deletes `editions.db*`; Friday run record on a Friday (decision 17) |
| `AGENTS.md`, `deploy/README.md` | Editions bullet, fourteen units, `tuesday` mode, commands `--tuesday`, § 7 editions, § 13 windows and Deploy-disabled, § 15 timer row, enable (Fri–Mon), disable and rollback notes, § 17 |
| `follow-ups/review-fixes.md` | new: the out-of-scope items with their `Trigger:` and the seam sweep |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| `pnpm lint && pnpm format:check` | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit` | clean |
| `node_modules/.bin/vitest run --passWithNoTests` (last run, after the final code edit; docs and the plan came after) | 232 files / 4419 tests (baseline after p3: 232 / 4408, +11 tests, +0 files) |
| `pnpm build` / `scripts/portal-local.sh smoke 3100` | OK / `portal-local: ok` |
| `pnpm exec playwright test --reporter=list` (whole suite, log `$TMPDIR/e2e-p4.log`) | `128 passed (2.2m)` (baseline 128, +0), no flaky |
| Deliberate break 1: `nextDigest` ignores `opts.tuesday` (Tuesday shown without a slot-2 edition) | red: 4 rows of `schedule.test.ts` (the Friday-only cases and „nextDigestAt defaults to Friday only”); restored. Meta-check: the existing pre-slice Friday rows go red too, so the break proves the default-off rule, not just the new rows |
| Deliberate break 2: the dashboard read opens `editions.db` through the writer | red: „with no editions store falls back … and creates nothing”, the unreadable-store row and the unavailable-state row of `dashboard.test.ts`; restored. Meta-check: the red comes from the file existing after a read, i.e. the reader contract, not from a copy of the rule |
| Seam sweep greps | one `EDITION_LABEL` and one `editionFor` (`src/core/digest/edition.ts`); `editions.db` opened by path only in `src/core/db/editions.ts` (others: comments, `scripts/image-smoke.sh`, the seed delete); `ADVISORY_REASONS` equals the wrapper's advisory case list; stale „week” comments on edition paths: none found in `run-build-digest.ts`, `run-send.ts`, `run-check-sent.ts`, `digest/` |
| `scripts/ui-literals.test.ts`, `manual-imports.test.ts` | green (in the full run) |

ADAPT notes:
- Plan said `lastDigest` gains `edition: string | null` and `slot: 2 | 5 | null`; done, plus `EngineStatus.tuesday`.
- `RunStatus.slots` (phase 3) is what the runs card reads.

## 4. Next command

`/10x-impl-review two-weekly-editions`

## 5. Open

- Manual-only Progress rows (human checklist): `[reviewer]` 1.6, 3.10, 4.9, 4.10; `[visual]` 4.8 (dashboard tiles in four states, both themes, 1280/1000/400 px); `[human]` 4.11–4.15. Not run here.
- DESIGN-GAPs added (each with a `// DESIGN-GAP:` comment, copy accepted by row 4.13): tile value `W49 · wt` / `W49 · pt` (`dashboard-view.tsx` `editionShort`), next detail with the slot word (`StatTileNext`), „Wtorkowy” (`run-summary.tsx` `KINDS`), `BUILD_HELPER` (`manual-copy.ts`).
- Follow-ups: `follow-ups/review-fixes.md` (items 1–8, each with a `Trigger:`).
- Risk: the tile keeps announcing Tuesday after the owner disables the timer (F5) and does not announce the first Tuesday after enabling; the runbook says so.
- Risk (F1 residue, F4, check-on-Wednesday enable): unchanged from phase 3, now written in README § 15.
- Risk: the E2E seed fix (decision 17) is outside the plan's file list; it is a weekday-dependence fix, not a behaviour change.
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
8. **Phase 3 prompts decided in place:** commit only the planned set, stop after the phase; driver stays `impl`.
9. **The Tuesday state is read by a quiet reader** (`tuesday_enabled`, exact word `enabled`, never sets `UNIT_EN` or `SYSTEMCTL_UNKNOWN`) instead of `unit_enabled`: an empty answer on a server where the unit is absent must not raise `systemctl-unknown` while the timer is off (hard rule). Rejected: `unit_enabled` (would alarm on an older install). Would change: the owner wanting an unknown Tuesday answer to alarm.
10. **Copy changes beyond the Tuesday intro** (named by the plan: „wydanie” in the check intro and `FRIDAY_SENTENCE`): check intro `Kontrola: wydanie digestu nie wyszło,…`, `recipients-rejected` „adres wysłanego wydania”, `recipients-ignored` `send <wydanie>`, and the owner-accepted `guardian-timer` sentence now says „piątkowego lub wtorkowego runu”. `[human-review]` (row 4.13 covers the copy). Would change: the owner keeping the old text (revert in `run-notify-failure.ts` and its test).
11. **Reinstall timer loop** runs on the server in one ssh call (`TIMER_CMD`, each timer asked alone, empty answer becomes `not-found`) rather than six ssh calls. Would change: a server shell that cannot run the loop (none known).
12. **`prod-deploy-local.sh` got the test seam `PROD_DEPLOY_LOCAL_NOW`** (like the reinstall script's) so the Tuesday window is tested without the real clock; the old tests keep their real-clock skip, widened to `Friday|Tuesday`.
13. **`slotOf` classifies Monday as `friday`** (only Tuesday to Thursday is the Tuesday slot): the wrappers' gates never record a Monday run, so the case is a fallback.
14. **Phase 4 prompts decided in place:** commit only the planned set plus the follow-ups file, stop after the phase; driver stays `impl`.
15. **`nextDigest(now, { tuesday })` returns `{ at, slot }`; `nextDigestAt` stays as a thin wrapper** (default Friday only), so the page passes `nextSlot` to `DashboardView` (optional prop, default 5) and existing renders keep working. `EngineStatus` gains `tuesday: boolean` (any slot-2 edition, new store method `hasTuesday`), read in the engine pass beside `lastDigest`.
16. **Edition read before the engine pass** (`withEditionsRead`, its own handle): `busy`/`unavailable`/`none` all fall back to the week row with `edition: null`, `tuesday: false`; the tile then makes no edition claim. Rejected: a distinct `unavailable` tile state (plan says fall back).
17. **E2E seed fix:** the seed's `friday` run record was `now - 9 days`, whose Warsaw weekday varies; since `slotOf` makes Tue–Thu the Tuesday slot, „Piątkowy” would vanish on three weekdays. The seed now puts it on the latest Friday 10:00 UTC at least 9 days back (still stale > 8 days). Existing selectors unchanged.
18. **Docs wording:** the Tuesday-slot reason in README § 7 says the fetch runs at 05:00 so the slot sits after it (an inference, marked `[human-review]` with the FR-020 „05:00” question); README § 13 records Deploy as disabled and leaves `digest-always-one-pick` unchanged. `[human-review]`: the exact Polish runbook text (row 4.13/4.14 covers copy and slot).


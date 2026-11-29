# Handoff — `two-weekly-editions` (slice S-06)

The `/10x-impl-review two-weekly-editions` step of run 2026-11-28-m3 wrote this. The whole plan (phases 1–4) was reviewed against the code; one critical finding (a part-way `editions.db` write could mail an item twice) and two small ones were fixed in `97ee712`, and the review ends `MERGE: CLEAR`. Next is the visual gate, row 4.8; do not re-open the phases.

## 1. State

| | |
|---|---|
| Branch | `feat/two-weekly-editions`, cut from `main` at `3d0a8d8` |
| Commits | `7faf7bd` p1, `1a6b910` p2, `dbbfaf7` p3, `d2a1d3e` p4, `97ee712` impl-review fix, plus the docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 10 (`grep -c '^- \[ \]' plan.md`): all manual (`[reviewer]` 1.6, 3.10, 4.9, 4.10; `[visual]` 4.8; `[human]` 4.11–4.15) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/two-weekly-editions/reviews/impl-review.md` | the review: 8 findings, answers to (a)–(d), `MERGE: CLEAR` |
| `src/core/db/editions.ts` | `EditionStore.recordBuild`: `saveBuilt` + `attribute` in one `editions.db` transaction (F1) |
| `src/core/run-build-digest.ts` | `runBuildDigest` calls `recordBuild` as its last statement |
| `src/core/editions-rollback.test.ts` | new row: a fault on the second `edition_items` insert leaves no edition, Friday mails each item once |
| `scripts/prod-reinstall-local.sh`, `scripts/prod-reinstall-local.test.ts` | the Tuesday window refuses with its own message (F2) + test row |
| `deploy/README.md`, `AGENTS.md` | F3 wording: check asks `--tuesday` instead of `--previous`, Tuesday timer in „Wyłączenie”, § 17 week file, `check-sent` reads `editions.db` |
| `context/changes/two-weekly-editions/follow-ups/review-fixes.md` | items 9–12 with `Trigger:` |
| `context/changes/two-weekly-editions/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/two-weekly-editions` |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled), before the fix | 232 files / 4419 tests (= p4 baseline) |
| same, after `97ee712` | 232 files / 4421 tests (+2 rows, +0 files) |
| `pnpm exec playwright test --reporter=list` (log `$TMPDIR/e2e-ir.log`, after the fix, ports 3102/3103 free before and after) | `128 passed (2.2m)` (baseline 128, +0), no flaky |
| `pnpm lint && pnpm format:check`; `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | clean |
| `pnpm build` (E2E webServer) and `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| shellcheck v0.11.0 on the four changed/central shell files | clean |
| Docker installer test | not re-run (no unit or installer change in this step); row 3.10 at ship |
| Deliberate break (F1) | the new row against the unfixed code: red (edition `2026-W46-2` left behind; with that assertion lifted the Friday mails held `[1, 2, 2]`); green after `recordBuild`. Meta-check: the fault hits only the second `edition_items` insert, so the red is the partial cross-file write |
| Ports 3100–3103 at the end | empty |

## 4. Next command

`visual gate two-weekly-editions` (the [visual] row 4.8)

## 5. Open

- Manual-only Progress rows (human checklist): `[visual]` 4.8 (next step); `[reviewer]` 1.6, 3.10, 4.10 (CI at ship), 4.9 (seam sweep; this review checked the docs against the code and fixed F3); `[human]` 4.11–4.15.
- DESIGN-GAPs unchanged from phase 4 (`dashboard-view.tsx` `editionShort`, `StatTileNext`; `run-summary.tsx` `KINDS`; `manual-copy.ts` `BUILD_HELPER`; `render.ts` `headerLine`; `compose.ts` `composeDigestMail`).
- Follow-ups: `follow-ups/review-fixes.md` items 1–12 (9–12 from this review, each with `Trigger:`).
- Risk carried: chat pauses Tuesday mornings while the timer is off (plan Known risk F4); alarm-mail copy says „wydanie” (decision 10 `[human-review]`).
- QUESTION: Accept that after a rollback following a sent Tuesday edition the previous image skips that Friday's mail and the items wait a week, with no alarm? — `src/core/run-send.ts` `sendOne` (week-row mirror) — blocks: none
- QUESTION: Accept the edition label `YYYY-Www-d`, the subject `AI Digest W49 · wtorek — <n> warto obejrzeć` and the Tuesday slot 06:00 + 07:30 instead of FR-020's literal „05:00”? — `src/core/digest/edition.ts` `editionFor`, `src/core/mail/compose.ts` `composeDigestMail`, `deploy/systemd/ai-digest-tuesday.timer` — blocks: none
- QUESTION: With the Tuesday timer off, keep the dashboard forms `W49 · pt` and `piątek 06:00 · …` once a Friday edition exists, or show the slot word only for a week with a Tuesday edition (like the mail subject)? — `src/app/dashboard/dashboard-view.tsx` `editionShort`, `StatTileNext` — blocks: none

## 6. Autonomous decisions

19. **Impl-review prompts decided in place:** no AskUserQuestion; triage per the step prompt (CRITICAL/HIGH fixed with a test, small MEDIUM/LOW fixed, the rest recorded); the skill's „how to proceed” means stop after this step.
20. **F1 fixed in the store, not the caller:** `recordBuild` owns the one `editions.db` transaction so every future caller gets it. Rejected: wrapping in `runBuildDigest` with the raw handle (the store hides it). Would change: a store that must expose its handle for another reason.
21. **F4 kept as planned** (the dashboard copy) and asked as a QUESTION instead of changed: the plan and visual row 4.8 expect `W49 · pt`. Would change: the owner preferring the subject's rule.
22. **Tuesday deploy refusal kept while the timer is off** (F7): fail-safe, cheap. Would change: the owner wanting Tuesday-morning deploys while Tuesday is off.

Earlier decisions (implement steps, unchanged):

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

# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-impl-review` step (full plan, phases 1–3). Verdict APPROVED, `MERGE: CLEAR`; two doc warnings fixed in `84b9bc1`, `change.md` is `impl_reviewed`.
The next agent must not read the first CI=true E2E red as this slice's: it was the known flaky #143 (`team-summary-share.spec.ts:39`), green 142/142 on the rerun.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, from `main` at `efd5874` |
| Commits | `efd5874..HEAD`: docs x5, `6ee6507` p1, `4957595` p2, `30c0f7b` p3, `84b9bc1` impl-review fix, plus this handoff commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-12-03-newsletter-audit-fixes/run-log.md |
| `change.md` status | `archived` (ship step: `/10x-archive`, folder moved to `context/archive/2026-12-03-newsletter-delivery-audit-fixes/`) |
| `## Progress` rows remaining | 6 (`grep -c '^- \[ \]' plan.md`): [reviewer] (CI at ship) 1.9, 2.10, 3.8; [human] 1.8, 3.9, 3.10 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `reviews/impl-review.md` | the review: verdicts, evidence table (suites, breaks, real runs, rollback), F1–F5, reviewer rows, `MERGE: CLEAR` line |
| `src/app/api/newsletter/unsubscribe/route.ts` | `POST` header comment names the one-click 503 (F1) |
| `deploy/README.md` | § 16 open-paths bullet: one-click 200, 503 on `busy\|failed` (F1) |
| `AGENTS.md` | `src/app/` bullet `newsletterOpen` sentence names the 503 (F1); Observability bullet's Friday/Tuesday reasons list gains `newsletter-start`, „six sentences” (F2) |
| `plan.md` | rows 2.9, 3.7 ticked |
| `change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| `pnpm lint && pnpm format:check`, typegen + `tsc --noEmit` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 250 files / 5041 passed; baseline 250 / 5013 → +0 files, +28 tests |
| doc-reading tests (`caddy.test.ts`, `ad-ops.test.ts`, `ci-local.test.ts`, `prod-reinstall-local.test.ts`) after the F1/F2 edits | 478 passed |
| `role-guard-scan.test.ts`, `journal-emitters-scan.test.ts` after the route comment edit | 17 passed |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `CI=true pnpm exec playwright test`, run 1 | 1 failed (`team-summary-share.spec.ts:39`, all 3 attempts: Stop clicked after the fake answer completed — known flaky #143, open), 42 did not run, 99 passed |
| `CI=true pnpm exec playwright test`, run 2 | 142 passed (2.7m), no `flaky` line; baseline 142 + delta 0 |
| Break: `handleDoor` one-click always `answer(200)` | `door.test.ts` 2 failed `expected 200 to be 503` (busy, failed); restored 51/51. Meta: red on the status, not only the journal line |
| Break: `mode_newsletter` `result=none` guard → `:` | `ai-digest-run.test.ts` 1 failed `… to contain 'run: mode=newsletter result=none\n'`; restored (git shows no diff) |
| Real CLI `newsletter send` (temp root in scratchpad, real `renderDigest` edition `2026-W49-2` with both owner sections, 1 confirmed subscriber, in-process `smtp-server`) | exit 0, `newsletter: send edition=2026-W49-2 subscribers=1 sent=1 rejected=0 uncertain=0 held=0 gone=0 left=0`; the delivered mail has `List-Unsubscribe: <https://digest.example.test/api/newsletter/unsubscribe?token=…>`, `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, the footer „Wypisz się jednym kliknięciem: …/newsletter/unsubscribe?token=…”, and neither „Bez transkryptu” nor „Źródła z błędami” (nor their item markers) anywhere in the raw message |
| Forced store fault, one-click (real `handleDoor`, `newsletter.db` = non-SQLite bytes) | 503, `cache-control: private, no-store`, no `Location`; journal `newsletter_db=error \| SqliteError SQLITE_NOTADB`, `newsletter_unsubscribe=failed via=one_click`; healthy store unknown token → 200 `=unknown via=one_click`; no token and no `@` in any line |
| Migrations | none changed under any `*-migrations/` |
| Hooks | `.claude/settings.json`, `.claude/hooks/*` untouched (mtimes predate the branch); no `--no-verify` |
| Rollback | old wrapper ERE (efd5874) does not match the `held` line; daily `doorFailed`/`fault`/`originMismatch` EREs match the new `via=` lines as intended; `ad-ops-root` `cmd_runs` keeps them by prefix |
| Servers | Playwright stopped its 3102/3103 servers; smoke stopped 3100; the temp SMTP sink closed in-process |

## 4. Next command

none — shipped

## 5. Open

- [reviewer] (CI at ship): 1.9 ops-check `^ALL PASSED$`; 2.10 e2e `^\s+[0-9]+ passed` = 142, no `flaky` line (if `team-summary-share.spec.ts:39` flakes, it is #143); 3.8 gate `Test Files .*[0-9]+ passed` = 250 — each read with `scripts/ci-local.sh --log <full sha> <job>`.
- [human] 1.8: owner accepts `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["newsletter-start"]` (DESIGN-GAP) and plan decision 1 `[human-review]` — blocks: none.
- [human] 3.9, 3.10 post-ship: reinstall `deploy/` outside the Friday/Tuesday window 05:00–09:15 (Friday 2026-12-04 refuses deploy and reinstall), then the first Friday/Tuesday journal shows `newsletter=started` before the alert line — blocks: none.
- Follow-ups: `follow-ups/review-fixes.md` #1 OB-424 deferred with its Trigger; nothing new from this review.
- Known flaky #143 (`team-summary-share.spec.ts` „no entry link before a complete answer…”) recurred locally once.

## 6. Autonomous decisions

1. Skill continuation question („Triage now / later / Done”) decided in place: triage now; warnings F1, F2 fixed (cheap, docs only), observations recorded. Would change: a fix touching product code (then a separate fix phase).
2. Review done inline instead of the skill's two subagents: the production diff is about 200 lines in eight files, read whole here; delegation would only lose detail. Would change: a diff too large to read in one context.
3. The run-1 E2E red accepted as #143, not as this slice's: no chat/share file in the diff, open issue names the same test and cause, run 2 green 142 without retries (lesson: known flaky with an open issue). Would change: a second recurrence in ci-local on this sha, or the failure in any other spec.
4. Store fault for the one-click proof forced with a non-SQLite `newsletter.db` (gives `failed`) rather than a held lock (`busy`): both map to the same 503 branch, and the `busy` row is covered by `door.test.ts`. Would change: a doubt that `busy` reaches `handleDoor` from the real store.
5. Ship step, `/10x-archive` prompt („Archive anyway?”, warnings: 6 Progress rows pending — 3 `[reviewer] (CI at ship)` 1.9, 2.10, 3.8 and 3 `[human]` 1.8, 3.9, 3.10; 2.9 and 3.7 cite a review note, not a sha) decided in place: Continue archiving. The `[human]` rows are a post-run checklist, not a blocker; the `(CI at ship)` rows are ticked by this same ship step from the ci-local logs. SHA-repoint offer declined: the phase SHAs are the run's evidence, Progress unchanged. Roadmap: non-roadmap fix, no `Change ID` row, roadmap untouched. Would change: a pending automated row other than the CI-at-ship ones.

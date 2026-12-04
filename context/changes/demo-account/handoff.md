# Handoff — `demo-account` (slice S-10)

Written by the `/10x-impl-review demo-account` step of run `2026-12-04-audit-batch`: the full-plan review is done (`reviews/impl-review.md`, verdict APPROVED, `MERGE: CLEAR`), three warnings fixed in `2b39d6b0`, `change.md` is `impl_reviewed`. Do not get wrong: the door still ships closed (`PORTAL_DEMO` unset), so the visual gate must start its portal with `PORTAL_DEMO=1` to see the landing block and log a demo in; the remaining open rows are [visual], [human] and `(CI at ship)` only.

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | docs commits, p1 `01861bd2` … p6 `4b8194b7`, review fix `2b39d6b0` `fix(demo-account): poprawki z przeglądu`, then this docs commit `docs(demo-account): przegląd implementacji` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| Progress rows remaining | `grep -c '^- \[ \]' plan.md` = 11: [visual] 3.9, 4.8, 5.8; [human] 5.9, 5.13, 5.14, 5.15; `(CI at ship)` 1.8, 5.11, 5.12, 6.5. Ticked here: 1.5 (accepted limitation), 1.7, 2.8, 4.9, 5.10, 6.4 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/demo-account/reviews/impl-review.md` | the review: verdicts, the security surface map from the code, live evidence, suites, breaks, row 1.5 decision, findings F1–F10, `MERGE: CLEAR` |
| `src/app/demo-actions.ts` `ANSWER` / `sendDemoSampleAction` | non-session refusals → `failed`; `uncertain` → own code (F1) |
| `src/app/demo-actions.test.ts` | new: guard first, only the cookie token passed, the refusal mapping, no retry copy after `uncertain` |
| `src/lib/demo-sample.ts` `DemoSampleCode`, `TEXT` | new `uncertain` copy (DESIGN-GAP 8, owner row 5.9) |
| `src/core/db/demo.test.ts` `removeContact` | asserts `sessions`/`tokens` rows gone (F4) |
| `src/app/session.ts`, `src/proxy.ts` `decide`, `src/app/proxy.test.ts`, `src/app/guests/guests-props.ts` `DEMO_GUEST_ROWS` | stale comments / title / DESIGN-GAP label (F5) |
| `AGENTS.md`, `deploy/README.md` § 16 | door pairs and order, `demo_db=` grammar, three cookies, caller words, readiness last line, connector (F2) |
| `context/changes/demo-account/follow-ups/review-fixes.md` | #1 wording; new #7 (sample refusals not alarmed) and #8 (owner-side fault handling), each with `Trigger:` |
| `context/changes/demo-account/plan.md`, `change.md`, `handoff.md` | rows ticked, status, this file |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean (before and after fixes) |
| `vitest run` (sandbox off) | before fixes 266 files / 5368; after `2b39d6b0` **267 / 5372** = baseline 251 / 5122 + 16 files / +250 tests |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `CI=true pnpm exec playwright test` (full) | before fixes 152 passed + 1 flaky (`team-summary-share.spec.ts:39`, 30 s timeout, passed on retry: it **recurred**; not this diff; known flaky, open issue #143); after fixes **153 passed, no retry** = baseline 142 + 11 |
| Live probe (fixed build on 3100, SMTP sink on 3101, seeded scratch root with planted recipient, prompt body, guest and chat thread) | door: evil origin 403, no consent 400, `GET {"open":true}`, accepted 202, link to the typed address; demo cookie httpOnly, Lax, 7 days; `/`, `/sources`, `/settings`, `/guests`, `/items`, `/items/<id>` (+`?thread=1`) 200 with strip and **no marker** in HTML+RSC; share → 307 item; 4 owner routes 403; `/login` → `/`; sample one mail to the session address only, `[Próbka] …`, no `List-Unsubscribe`, no owner section; second press 0 mails; logout clears the cookie and the session row; journal lines carry no `@` |
| `pnpm run demo` on real SQLite | `counts|prune store=absent` exit 0; `counts contacts=1 new7d=1 sessions=0`; `list` prints the address; `prune deleted=0 contacts=1`; `remove` not_found / invalid exit 1, ok exit 0; bad subcommand exit 2 |
| `ai-digest-run.sh daily` (dry-run, docker stub forwarding only `demo`/`newsletter` to the real CLI) | new code: `demo: prune deleted=0 contacts=0`, `step=demo-prune exit=0`, no reason; previous image code (`ce38697` worktree): `Unknown command: demo`, `step=demo-prune exit=2`, advisory `demo-prune`, stamp written |
| Rollback (`demo-migrations/0001` only; root with real data in the other stores + `demo.db` with a live session) | previous image: `sessionRole` → null for the demo token in any slot; `checkReadiness` ready=yes, no demo line; `backup` integrity=ok without `demo.db`; `guests list`, `newsletter counts`, `settings show`, `check-sent` normal. Row 1.7 grep: 0 hits |
| Break A (phase 2, tdd RED evidence): `requireOwner` redirects only `guest` | RED `session.test.ts > the demo role > requireOwner sends a demo session to /items`; scan green (as the plan's meta-check says). Restored |
| Break B (new row F4): `ON DELETE CASCADE` dropped from `sessions` in `0001_demo.sql` | RED `removeContact` on `count("sessions")` and `prune` 366-day row. Restored, 18/18 |
| Meta-check | A proves the runtime guard, not the scan; B proves the cascade itself (the old assertion went through `sessionContact`'s JOIN and could not). Phase-6 E2E breaks not re-run (handoff of p6 quotes four RED assertions; the live marker scan covers the same properties) |
| Leftovers | sink, portal and E2E servers stopped (3100–3103 free); `ce38697` worktree removed; scratch roots only under the session scratchpad |

## 4. Next command

`visual demo-account` (the visual gate, rows 3.9, 4.8, 5.8: landing demo block, demo banner, read-only `/settings`, `/guests` with „Kontakty demo”, the sample button — portal started with `PORTAL_DEMO=1`), then `/10x-archive demo-account`

## 5. Open

- [visual] rows 3.9, 4.8, 5.8 (visual gate). [human] 5.9 (copy DESIGN-GAP 1–12 incl. the new `uncertain` sample line in `src/lib/demo-sample.ts` `TEXT`, and the `[human-review]` decisions), 5.13 (post-ship daily journal), 5.14 (consent text, `PORTAL_DEMO=1`), 5.15 (backup decision).
- `(CI at ship)` rows 1.8 (`image`, `^PASS: demo track in the image$`), 5.11 (`ops-check`, `ALL PASSED`), 5.12 (`gate`, expected `Test Files  267 passed`), 6.5 (`e2e`, expected 153): the sibling lines were confirmed in `.ci-local/2277b2ac72f20bcd950388f67e18f746a9b5a397/<job>.log`. A retry-only pass of `team-summary-share.spec.ts:39` is the known flaky of issue #143; name it in row 6.5 if it recurs.
- Follow-ups with triggers in `follow-ups/review-fixes.md`: #7 `src/core/demo/sample.ts` `sendDemoSample` refusals `config|file|compose` not in `PORTAL_ERROR_EREs.fault`; #8 `src/core/demo/operations.ts` `removeDemoContact`/`pruneDemo` handle drop, `src/core/run-demo.ts` fault tail, sample FK race, `GuestsView` contacts hidden on a guests-store fault, dead `demo_db=unavailable`; #5 `settingsProps` demo read; #6 row 1.5.

## 6. Autonomous decisions

1. **Row 1.5 accepted as a recorded limitation (follow-up 6), not proved.** Why: the row's „or” clause is met and the single-use property holds through `used_at IS NULL` inside the transaction; a two-process timing proof costs more than it buys. Would change: a second consume ever seen succeeding, or a journal-mode change.
2. **F1 fixed in code, its alarm half deferred (follow-up 7).** The copy fix is local; counting the refusals needs an ERE change, a wrapper copy and a reinstall. Would change: the owner's go-live (row 5.14), the follow-up's trigger.
3. **New sample copy „Nie wiemy, czy próbka dotarła. Sprawdź skrzynkę — następna jutro.”** under DESIGN-GAP 8 `[human-review]` (row 5.9). Rejected: reusing „Spróbuj ponownie” (contradicts the spent slot). Would change: the owner's wording.
4. **F3 (switch before type/size/body) accepted as an ADAPT**, documented in AGENTS.md rather than reordered: a closed door reveals nothing. Would change: a need for 415/413 answers while closed.
5. **Wrapper step run with a forwarding `docker` stub** in the wrapper's dry-run mode (only `demo`/`newsletter` reach the real CLI): the closest real run possible without Docker images or Claude calls. Would change: an image build in the review step.
6. **The flaky recurrence does not block**: known flaky with open issue #143 (lesson). Would change: a second distinct flaky, or #143 closed.

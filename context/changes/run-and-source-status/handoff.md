# Handoff — `run-and-source-status` (slice S-02)

Written by the visual-gate step of run `2026-11-13-obsfix3-s02`; final pre-merge state written by the archive + ship step (archived to `context/archive/2026-11-13-run-and-source-status/`). Every row-5.9 state was captured at 1280 and 400 px against the kit Dashboard frame; two real discrepancies (counts sentence style and separators, mono „06:00”) were fixed in `b546139`; **VISUAL: PASS**; impl-review `MERGE: CLEAR`. The E2E counts assertion expects the kit's „ / ” separators, not „ · ”.

## 1. State

| | |
|---|---|
| Branch | `feat/run-and-source-status` (cut from `main` at `c1409ce`) |
| Commits | `1f38a43` … `6e6fbcd` (earlier steps), `b546139` (visual fix), `b2fe6cc` (visual review + screenshots), `1623cab` (visual handoff), this handoff commit and `chore(archive): close run-and-source-status` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-13-obsfix3-s02/run-log.md` |
| `change.md` status | `archived` (folder `context/archive/2026-11-13-run-and-source-status/`) |
| `## Progress` rows remaining | 4.7, 4.8 `[reviewer] (CI at ship)` — ticked by the ship step from the ci-local logs; 4.9, 4.10, 4.11, 5.10, 5.11, 6.6 `[human]` (post-run checklist, not a blocker) |
| Working tree | clean |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/dashboard/num.tsx` | `Num`: bold tabular body face (was mono) — V1, `b546139` |
| `src/app/dashboard/queue-sentences.tsx` | `join(parts, separator)`; `KIT_SEPARATOR` muted „ / ” for the counts sentence; waiting sentence keeps „ · ” — V1 |
| `src/app/page.tsx` | `Dashboard`: „06:00” `tabular-nums` without `font-mono` — V2 |
| `tests/e2e/run-and-source-status.spec.ts` | counts assertion uses „ / ” |
| `context/changes/run-and-source-status/reviews/visual-review.md` | findings V1–V5, judgement, hand-checked number, verification; ends `VISUAL: PASS — …` |
| `context/changes/run-and-source-status/screenshots/` | 19 portal PNG + 2 kit PNG + `README.md` (state · desktop · mobile · how reached) |
| `context/changes/run-and-source-status/plan.md` | row 5.9 ticked `— b546139, reviews/visual-review.md` |

## 3. Verification

Baseline (contract, `c1409ce`): 66 files / 1609 tests, e2e 7.

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | clean after the fix |
| `vitest run` (full, sandbox off) | 73 files / 1686 tests (+7 / +77, unchanged by the fix) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | 5 PASS + `portal-local: ok`; 3100 free |
| `pnpm exec playwright test` (full) | 11 passed (+4); 3102/3103 free |
| Break: counts sentence `join(digest)` (old „ · ”) | `dashboard-matches-engine` counts test red (`Expected substring: "5 nowych / 1 warto obejrzeć …"`), restored, spec 4 passed. Meta: the assertion reads the rendered text, so it pins the separator, not only the numbers |
| Hand-check | „2 czeka na transkrypt” = `e2eVidTrWait` (no row) + `e2eVidBlockd` (blocked, 1 < 3) from a scratch copy of the seeded DB; counts 1+1+0+3 = 5 |
| Visual capture | Playwright at `b546139` build, every mobile shot `scrollWidth=400`; Chrome (own tab, closed) for focus outline `solid 2px rgb(213,172,115) 3px`, tab order, 48 px source rows |

All roots, the sink (3104), the kit server (3102), the portal (3101) and the lock script were mine, under the scratchpad, and are stopped; ports 3100–3104 free.

## 4. Next command

`none — shipped`

## 5. Open

- `[reviewer] (CI at ship)`: 4.7 (`image` log: the three new PASS regex lines, `ALL PASSED`), 4.8 (`gate` `Test Files .*passed`; `ops-check` units verified, `ALL PASSED`).
- `[human]`: 4.9 Deploy smoke, 4.10 reinstall + § 16, 4.11 live proof; 5.10 DESIGN-GAP copy 1–8 (also V4 double rule below the run list and V5 English mode word in `RunLine`, `reviews/visual-review.md`); 5.11 deviations (a)–(f); 6.6 test-plan / test-stack refresh.
- V3: nav focus outline clipped top/bottom by `overflow-x-auto` in `src/components/reading-desk/top-nav.tsx` `TopNav` (same in the kit); not fixed.
- Follow-ups #1–#8 in `follow-ups/review-fixes.md` (unchanged).

## 6. Autonomous decisions

1. **Playwright for the PNG files, Chrome for the live judgement** (as the S-01 gate did): the Chrome window cannot reach 400 px and the profile names no mobile trick; Playwright gives exact 1280/400 viewports. Rejected: an iframe trick in Chrome (extra harness, same content). Would change: a profile § 9 mobile trick for Chrome.
2. **V1/V2 fixed toward the kit sketch**, not toward the plan's "numbers mono tabular": the kit frame is the design source (profile § 6) and DESIGN.md limits mono to code, timestamps and token labels. The waiting sentence keeps „ · ” because that copy is the plan's DESIGN-GAP 4. Would change: the owner preferring the digest's „ · ” or mono numbers (row 5.10).
3. **One portal root, one engine root per state** through `AI_DIGEST_ENGINE_ROOT`, so one login served all restarts (a single link request beyond Chrome's). Rejected: a fresh `AI_DIGEST_ROOT` per state (a login each). Would change: nothing for the result; `engineRoot` reads that name first.
4. **Busy reached with a lock on a scratch copy** (`locking_mode=EXCLUSIVE` + `BEGIN EXCLUSIVE` + an uncommitted insert, killed after); the same lock's 1 s busy timeout made the loading fallback observable. Would change: nothing.
5. **V3–V5 left as observations**: they follow the kit copy or earlier decisions; changing them is a redesign the owner owns. Would change: the owner's row 5.10 answer.
6. **Archived with 8 open Progress rows** (archive + ship step): 0 automated, 8 manual — 4.7/4.8 are ticked by this ship step from the ci-local logs; the six `[human]` rows are the owner's post-run checklist (deploy smoke, reinstall + § 16, live proof, DESIGN-GAP copy, deviations, test-plan refresh), never a merge blocker under profile § 5. Six done rows without a SHA suffix (4.3, 4.4, 5.1, 5.2, 5.4, 5.6) are gate/break rows proven inside their phase commits; left as they are. Would change: an automated row still open.

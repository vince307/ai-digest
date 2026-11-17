# Handoff — `portal-sources` (slice S-06)

Written by the visual-gate step of run `2026-11-15-obsfix4-s04-s06-s05`. The gate is done: `VISUAL: PASS`, 12 states (48 shots), one layout fix `562292a`, and row 4.6 is ticked. The one thing the next agent must not get wrong: **`562292a` changed a view after impl-review, so the archive and ship steps must use a `ci-local` run on the new head; the gate in § 3 is green locally only.**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | change identity … review fix `1c175cc`, review docs `d5ae549`, visual fix `562292a`, plus this step's docs commit `docs(portal-sources): bramka wizualna` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-15-obsfix4-s04-s06-s05/run-log.md (ship step) |
| `change.md` status | `impl_reviewed` → `archived` by `/10x-archive` in the ship step |
| `## Progress` rows remaining | 9: 1.6 and 3.5 `[reviewer] (CI at ship)`; 3.6, 3.7, 3.8, 4.7, 4.8, 4.9, 4.10 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/components/reading-desk/source-row.tsx` `SourceRow` | fix V1 (`562292a`): the row text wraps in its own `min-w-0 flex-1` column, the trailing action sits in a `shrink-0` column; a row without an action (dashboard) renders as before |
| `context/changes/portal-sources/screenshots/*.png` | 48 shots: 12 states × dark/light × desktop/mobile |
| `context/changes/portal-sources/screenshots/README.md` | index: state · files · how reached; what was not captured and why |
| `context/changes/portal-sources/reviews/visual-review.md` | method, findings (V1 fixed, dashboard no regression, one observation), hand check, gate after the fix, `VISUAL: PASS` line |
| `context/changes/portal-sources/plan.md` | row 4.6 ticked `— 562292a` |
| `context/changes/portal-sources/handoff.md` | this file |

## 3. Verification

Contract baseline (main `c538ca8`): Vitest 90 files / 2003 tests, e2e 33.

| Command | Result |
|---|---|
| `/api/health/ready` on the visual portal (3101) | `sources_channels=disabled`, `engine_db=ok version=8/8`; engine-unavailable root: `engine_db=SQLITE_CANTOPEN` |
| Capture, 48 shots | every `html` class asserted against the theme; `scrollWidth − clientWidth` 0 in all; dialog initial focus „Anuluj” (4/4) |
| `pnpm lint && pnpm format:check` | OK (after `562292a`) |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `vitest run` (sandbox off) | 96 files / 2189 tests (baseline 90 / 2003, +6 / +186; = impl-review step, +0); `scripts/ui-literals.test.ts` 2 passed |
| `pnpm build`; `scripts/portal-local.sh smoke 3100` | OK; `portal-local: ok` |
| `pnpm exec playwright test` | 41 passed (baseline 33 + 8) |
| Hand check | tile „5 · 2 z błędem” = 5 list rows; failed 1 + empty 1 = 2; after two removals „3 · 1 z błędem” (0 + 1) |
| Deliberate break | none: V1 is a layout change no test protects; seen in the first capture of `01-list-*` (overwritten), judged on the recapture after the rebuild |
| Ports 3100–3103 | free; sink and both visual portals stopped |

## 4. Next command

none — shipped

## 5. Open

- `[reviewer] (CI at ship)` 1.6 (`ci-local.sh --log <ship sha> image`: `PASS: fetch exits 2 with the YOUTUBE_API_KEY message`, `ALL PASSED`) and 3.5 (`--log <ship sha> ops-check`: `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED`).
- `[human]` checklist:
  - 3.6: decide whether to put the key in `portal.env`.
  - 3.7: if yes, add the key and restart the portal.
  - 3.8: reinstall `deploy/`.
  - 4.7: accept the DESIGN-GAP copy (`change.md` DESIGN-GAP 10), the route `/sources` and the label „Źródła”; also whether the kit's solid destructive „Usuń” trigger (`ConfirmDelete`) stays on every row (visual-review observation).
  - 4.8: accept that a removed source's items still go to the digest.
  - 4.9: accept the PRD reading of the one-time switch.
  - 4.10: after the deploy, add and remove one blog in production.
- Not captured (code-reviewed only): a successful add (SSRF guard refuses every local feed, no test bypass) and the empty list `EmptyState` in `src/app/sources/page.tsx` (unreachable: `last_channel`).
- Deferred, in `follow-ups/review-fixes.md`: #7 stale-lock race in `withSourcesLock`; #8 E2E dialog assertion; #9 extra reserved ranges in `isBlockedAddress`; #10 `invalid_entry` mapping in `addSource`; #11 portal seams; items 1–6 as before (#3 collector-side SSRF).

## 6. Autonomous decisions

- **Archived with 7 open `[human]` rows** (3.6–3.8, 4.7–4.10) and the two `[reviewer] (CI at ship)` rows (ticked from the ship CI logs after the archive): the `[human]` rows are a post-run checklist for the owner, listed in the PR's „Dla właściciela produktu”, not a blocker (step prompt). Would change: a row that the code cannot ship without — none (blogs work without the key; channels are gated with a visible reason).

- **Playwright, not Claude-in-Chrome**: Chrome's screenshot tool cannot write the PNG files the gate commits (same as the `item-chat` gate). Would change: a Chrome tool that saves files.
- **V1 fixed in the slice**: misaligned destructive buttons on a list built for removal are a real defect, and the fix is one component with no change to the dashboard. Rejected: a follow-up. Would change: the owner preferring the wrapped layout.
- **The „Usuń” trigger left destructive**: the kit's `ConfirmDelete` uses `variant="destructive"`; changing it would invent design. Would change: the owner asking for a lighter trigger (row 4.7).
- **Pending state by holding the POST in the browser** (`page.route`, 3 s), not by a slow server: no product or guard change. Would change: a product-side slow path the tests already use.
- **Dialog error through `last_channel`** (removing `@e2e-failing`, then the last channel), the product's own refusal; the generic kit line („Nie udało się usunąć…”) needs a store failure and was not forced. Would change: a row asking for the generic line specifically.
- **Engine-unavailable through a second engine root without a database** (configuration, not a DB write), as the `item-chat` gate's budget root. Would change: nothing.
- **Successful add and empty list not captured**: neither is named in row 4.6; the first needs weakening the SSRF guard, the second is unreachable. Would change: a test-only feed mechanism the code already accepts.

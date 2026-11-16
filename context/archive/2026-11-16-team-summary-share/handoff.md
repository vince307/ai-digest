# Handoff — `team-summary-share` (slice S-05)

Written by the visual-gate step, final pre-merge state by the ship step, of run `2026-11-15-obsfix4-s04-s06-s05`. Row 5.6 is captured and ticked; `reviews/visual-review.md` ends with `VISUAL: PASS`. One layout fix (`55ed15b`) was made and the full local gate was re-run after it.
The next agent must not move the share spec back into the `chromium` Playwright project: it needs the chat-wide state to itself.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share`, cut from `main` at `6f421de` |
| Commits | Phases 1-6: `803996d`, `24fba59`, `b17a440`, `c4c8d84`, `b858e4d`, `af26f8c`. Review fix: `e529cc8`. Visual fix: `55ed15b`. Docs commits sit between them; this step's docs commit (`docs(team-summary-share): bramka wizualna`) comes after `55ed15b` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-15-obsfix4-s04-s06-s05/run-log.md` (ship step) |
| `change.md` status | `impl_reviewed` → archived by the ship step (`/10x-archive`) |
| `## Progress` rows remaining | 7 (`grep -c '^- \[ \]' plan.md`): [reviewer] (CI at ship) 1.6, 2.6, 3.6; [human] 2.7, 4.5, 5.7, 5.8 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/share/share-composer.tsx` | `Composer` intro sentence: `flex-1` → `grow basis-64` (commit `55ed15b`), so at 400 px „Wróć do materiału” wraps under it instead of squeezing it |
| `context/changes/team-summary-share/screenshots/*.png` | 56 shots: 14 states × dark/light × 1280/400 px |
| `context/changes/team-summary-share/screenshots/README.md` | Index: state · files · how reached |
| `context/changes/team-summary-share/reviews/visual-review.md` | Method, findings (V1 fixed), keyboard path, hand check, gate after the fix; ends with the `VISUAL:` line |
| `context/changes/team-summary-share/plan.md` | Row 5.6 ticked with `55ed15b` |
| `context/changes/team-summary-share/follow-ups/review-fixes.md` | New entry „Visual gate observations”, `Trigger: owner row 5.7` |
| `context/changes/team-summary-share/handoff.md` | This file |

## 3. Verification

Contract baseline: Vitest 96 files / 2189 tests, E2E 41. Every row below was observed in this step.

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `/api/health/ready` on 3101 before generations | `chat=fake`; restarts showed `config=invalid problems=MAIL_FROM,SMTP_HOST,SMTP_PASS,SMTP_PORT,SMTP_USER` (no mail vars) and `chat=disabled` (no fake) |
| Capture (Playwright, repo Chromium, scratchpad script) | 56 shots; every shot asserted `html` class = theme |
| Unavailable root | journal `portal: share_db=error \| SqliteError SQLITE_NOTADB` |
| Hand check: sent time | `sent_at 2026-11-16T04:46:17.451Z` + 1 h (CET) = 05:46, shown „· 05:46” ✓ |
| Hand check: cap | 1 sent + 1 uncertain + 8 seeded = 10 rows since `2026-11-15T23:00:00.000Z` ≥ `SENDS_PER_DAY` 10 → cap alert ✓ |
| `pnpm lint && pnpm format:check` (after the fix) | clean |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `vitest run --passWithNoTests` (sandbox off) | 110 files / 2320 tests = baseline +14 / +131 (same as impl-review), `ui-literals` included |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | exit 0, `portal-local: ok` |
| `pnpm exec playwright test` | 47 passed = baseline 41 + 6 |
| Ports 3100-3103 after | free |
| Break for the fix | none possible: no test covers a flex basis. The before-fix shots (scratchpad) show the squeezed sentence, and the after-fix shots show it full width. The meta-check: the screenshot is the only proof for this class |

## 4. Next command

none — shipped

## 5. Open

- **[reviewer] (CI at ship)**: each names its job and log line.
  - 1.6: `ops-check`, `PASS: ad-ops runs through the forced command…`
  - 2.6: `image`, `PASS: backup in the image: snapshot verified`
  - 3.6: `image`, `PASS: portal starts the bundled Claude CLI under the server flags`
- **[human] checklist after the merge:**
  - 2.7: reinstall `deploy/` and copy `ai-digest-pull.sh` before the chat token.
  - 4.5: owner accepts the product values.
  - 5.7: owner accepts the DESIGN-GAP copy (11–15), the route, auto-start and the layout. Screenshots are in `screenshots/`.
  - 5.8: one live generation and one send to the owner's own address.
- **Native confirm not drawn**: the regenerate confirm (`Composer` `regenerate`) cannot be screenshotted; its text was verified from the dialog event.
- **WARNING (F5)**: the live generation and the real SMTP mail were only simulated (fake `query`, sink). They stay [human] rows. A partial accept (nodemailer `info.rejected`) is not surfaced.
- **Docker VM disk at 94%** (impl-review): free space before the ship's `scripts/ci-local.sh`. The run never prunes.
- **Follow-ups** in `follow-ups/review-fixes.md`, including the new „Visual gate observations”:
  - disabled refusal copy „Rozmowa niedostępna” repeated, from `stateBlock` on the share page;
  - „Ostatnio:” chips repeat addresses already in the field;
  - the preview iframe is a tab stop.
  - Earlier entries: store errors, duplication and bounds, and the `share` project's dependency on `chromium`.
- **DESIGN-GAPs** 11–15 in `change.md`; none added.

## 6. Autonomous decisions

- **Playwright instead of Claude-in-Chrome.** Same as the accepted item-chat gate: Chrome's screenshot tool cannot write the PNG files this gate commits. Would change: a Chrome tool that saves files.
- **Viewport grown to the page height at 400 px too, not `fullPage`.** A `fullPage` stitch left the out-of-view preview iframe blank; a probe at 400 × 860 with the iframe scrolled into view showed the light canvas. Would change: none, because this is a capture artefact and not a product bug.
- **Uncertain and cap reached through the store functions** (`beginSend`/`finishSend`, `createShare`/`finishGeneration`) on the temporary root's `share.db`, and unavailable through a non-SQLite `share.db` on a second root. The step prompt allows this. Rejected: breaking the sink mid-DATA, which no test-only hook offers. Would change: a test hook for an SMTP timeout.
- **Clipboard permission granted** for the SMTP-unconfigured capture, so „copy works” shows „Skopiowano Markdown.” (the E2E `share` project does the same). Would change: none.
- **V1 fixed in place (`grow basis-64`), not left as a follow-up.** The fix is cheap, has no literal, and is a real readability defect on the 400 px view. Rejected: moving the link above the card, a new layout the board does not have. Would change: the owner choosing another position in row 5.7.
- **Copy observations deferred to owner row 5.7** (follow-up). The refusal copy is the existing chat copy that the plan reuses („the share page shows the existing refusal”). Would change: the owner asking for share-specific wording.
- **Extra captures 11b/11c** (disabled with an existing draft, and no entry link in the pane) document the plan's disabled behaviour beyond the share-page refusal. Would change: none.

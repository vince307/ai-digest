# Handoff — `team-summary-share` (slice S-05)

Written by the `/10x-impl-review` step of run `2026-11-15-obsfix4-s04-s06-s05`.
- The full-plan review is saved at `reviews/impl-review.md`. Its final line is `MERGE: CLEAR`.
- The review fix is commit `e529cc8`; `change.md` status is `impl_reviewed`.
- Next is the visual gate (row 5.6). Do not move the share spec back into the `chromium` Playwright project: it needs the chat-wide state to itself.

## 1. State

| | |
|---|---|
| Branch | `feat/team-summary-share`, cut from `main` at `6f421de` |
| Commits | Phases 1-6: `803996d`, `24fba59`, `b17a440`, `c4c8d84`, `b858e4d`, `af26f8c`. Review fix: `e529cc8`. Docs commits sit between them, and this review's docs commit comes after `e529cc8` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 8 (`grep -c '^- \[ \]' plan.md`): [reviewer] (CI at ship) 1.6, 2.6, 3.6; [visual] 5.6; [human] 2.7, 4.5, 5.7, 5.8 |
| Working tree | clean after the review commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/team-summary-share/reviews/impl-review.md` | Full-plan review (phases 1-6). 0 critical, 5 warnings, 5 observations, each with its decision; ends with `MERGE: CLEAR` |
| `src/core/share/operations.ts` | `sendShare`: a store error after the SMTP server accepted the mail now answers `uncertain`, never `failed`. `saveShareDraft`: a store error logs `share_db=error` |
| `src/core/share/operations.test.ts` | Two new cases: a store error after an accepted mail; a store error while saving |
| `src/core/db/share.ts` | `beginSend` reads the row status first: a row that cannot move answers `busy` before the daily cap. Same `.immediate()` transaction; the guarded `UPDATE` is kept |
| `src/core/db/share.test.ts` | New case: a row already sending on a day at the cap is `busy`, not `cap` |
| `src/app/items/[id]/share/share-composer.tsx`, `src/core/mail/share-mail.ts` | DESIGN-GAP 14 and 15 comments corrected to match the code |
| `context/changes/team-summary-share/change.md` | Status `impl_reviewed`; DESIGN-GAP row 15 now also names `share-mail.ts` |
| `context/changes/team-summary-share/plan.md` | Reviewer rows 1.5, 2.5, 3.5, 4.4, 5.4, 5.5, 6.3 ticked with `e529cc8`. The send-order note is in § Critical, and an impl-review addendum is in `## Autonomous decisions` |
| `context/changes/team-summary-share/follow-ups/review-fixes.md` | Three new entries, each with a `Trigger:` line: store errors outside typed results, duplication and small bounds, the `share` project's dependency on `chromium` |

## 3. Verification

Contract baseline: Vitest 96 files / 2189 tests, E2E 41. Every row below was observed in this step.

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/team-summary-share` |
| `pnpm lint && pnpm format:check` | clean, before and after the fix |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0, before and after |
| `vitest run --passWithNoTests` (sandbox off) | Before the fix: 110 files / 2317 tests = baseline +14 files / +128 tests. After `e529cc8`: 110 / 2320 = baseline +14 / +131 |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | exit 0 and `portal-local: ok`, before and after |
| `pnpm exec playwright test` | 47 passed = baseline 41 + 6, before and after the fix; ports 3100-3103 free afterwards |
| Signed-in share 404 (temporary probe spec, deleted, against the built portal and the E2E seed root) | `/items/doesNotExist1/share` → **404**; `/items/%2E%2E%2Fx/share` → 404; `page.goto` → 404; seeded `/items/e2eVidFailed1/share` → 200 |
| shellcheck (AGENTS.md command) | exit 0 |
| `install-ops.test.sh` in `ubuntu:24.04` | `ALL PASSED` (22 PASS lines) |
| `docker build` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` (39 PASS lines), including the share-track and share.db backup lines. Docker VM disk 94% (3.4G free); nothing pruned |
| Break (tdd): drop the status guard in `beginSend` | 5 red, e.g. `two concurrent sends of one draft deliver exactly one mail` got `['sent','sent']`. Restored. Meta-check: two calls on one real file, so the database transition is proven to be the only lock |
| Break (impl): revert the `itemRouteDecision` pattern | the share 404 case went red (`Expected "missing" Received "pass"`). Restored |
| Break (e2e): `parseRecipients` returns only the first address | the sink case went red (`Expected substring` = the second address). Restored |
| Break (review fix) | both new operations cases red against the pre-fix `operations.ts`; the new `beginSend` case red against the pre-fix `share.ts`; dropping both guards after the fix turns the concurrent-send case red |

## 4. Next command

Visual gate for row 5.6 (`.claude/skills/10x-autonomous-run/references/visual-gate.md`): twelve states, light and dark, at 1280 and 400 px.

## 5. Open

- **[visual] 5.6**: entry link, generating, draft, regenerate confirm, invalid address, cap, SMTP unconfigured, sent, uncertain, disabled, no complete answer, unavailable. Also check that the preview iframe stays a light canvas in the dark theme (`PREVIEW_HEAD` in `share-composer.tsx`).
- **[reviewer] (CI at ship)**: each names its job and log line, and each line was seen locally in this step.
  - 1.6: `ops-check`, `PASS: ad-ops runs through the forced command…`
  - 2.6: `image`, `PASS: backup in the image: snapshot verified`
  - 3.6: `image`, `PASS: portal starts the bundled Claude CLI under the server flags`
- **[human] checklist after the merge:**
  - 2.7: reinstall `deploy/` and copy `ai-digest-pull.sh` before the chat token.
  - 4.5: owner accepts the product values.
  - 5.7: owner accepts the DESIGN-GAP copy, the route, auto-start and the layout.
  - 5.8: one live generation and one send to the owner's own address.
- **WARNING (F5)**: the live generation and the real SMTP mail were only simulated (fake `query`, sink). They stay [human] rows. A partial accept (nodemailer `info.rejected`) is not surfaced.
- **Docker VM disk at 94%**: the maintainer should free space before the ship's `scripts/ci-local.sh`. The run never prunes.
- **Follow-ups** in `follow-ups/review-fixes.md`:
  - `previewAction` `context` throws on a broken `share.db`.
  - In `runShareGeneration` the limit case writes before `setPause`.
  - Duplication between `runChatTurn` and `runShareGeneration`, and `readBoundedBody` copied in both routes.
  - `warsawDayStart` / `warsawMidnight`, and `SUBJECT_MAX` / `SHARE_SUBJECT_MAX`.
  - `recentRecipients` has no LIMIT, and the `ADDRESS` charset is broad.
  - The `share` project depends on `chromium`.
- **Mailbox helper**: it decodes quoted-printable per byte, so specs assert ASCII text.
- **E2E pause**: the limit case of `item-chat.spec.ts` leaves the chat paused; a future generation spec must run in the `share` project or lift the pause itself.
- **DESIGN-GAPs** 11-15 are in `change.md`.

## 6. Autonomous decisions

- **F1, `sendShare` record failure after an accepted mail → `uncertain`.** Rejected: `sent`, because the row is not recorded and a later settle marks it `uncertain` anyway. Would change: a store write that is guaranteed after the mail leaves.
- **F2, `beginSend` status-first check inside the same transaction.** Kept the guarded `UPDATE` as defence in depth. Rejected: reordering the copy in the composer instead. Would change: a single-statement guard being preferred, which would mean dropping the `SELECT`.
- **F3, plan text corrected in place.** An annotation in § Critical plus an addendum under `## Autonomous decisions`; the original wording was not rewritten. Would change: none.
- **Observations F6-F8 deferred to follow-ups, not fixed in this review.** All of them are outside the hard safety list, and per the step prompt cheap WARNINGs only are fixed. Would change: an owner request, or their triggers.
- **The 404 browser proof is a temporary probe spec run in project `chromium`.** It was deleted afterwards and not committed, because the plan's Phase 6 kept to its own cases. Would change: the reviewer wanting a permanent spec; then add it to `item-page.spec.ts`.
- **No AskUserQuestion.** The skill's "how to proceed" step was answered as "triage now", done by this step.

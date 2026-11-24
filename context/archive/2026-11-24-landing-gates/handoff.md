# Handoff — `landing-gates` (slice fix:landing-gates)

Written by the visual-gate step (run `2026-11-23-audit-fixes-2`) after `/10x-impl-review` (APPROVED, `MERGE: CLEAR`). Row 1.5 is verified: `VISUAL: PASS`; one real discrepancy (consent label 11 px instead of 10 px) fixed in `791d1e2`.
Must not be got wrong: Step 5b still owes the profile edits under „Profile change:” in `change.md` (`CI_JOBS` gains `e2e`); `deploy/` changed in P4 and P5, so the post-ship reinstall (runbook § 15, never Friday 05:00–09:15 Warsaw) is owed; the image serves the proxy's `private, no-store` while the host build serves Next's own value (both pass the token rule, follow-up F3).

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | phase commits `bdd1799`…`92fde8c`, epilogue `6cbd1d7`, review fix `5e33e80`, review docs `0fcdae1`, visual fix `791d1e2` (`fix(landing-gates): zachowaj rozmiar etykiety zgody w newsletterze`), this docs commit (`docs(landing-gates): bramka wizualna`) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-23-audit-fixes-2/run-log.md |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 3 (`grep -c '^- \[ \]' plan.md`): 5.7, 5.8 `[human]` (post-ship); 6.9 `[reviewer] (CI at ship)` |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/landing-gates/reviews/impl-review.md` | the review report, evidence, findings F1–F4 and O1–O5, `MERGE:` line |
| `scripts/landing-needle.test.ts` | two rows pin the literals `prod-verify.sh` `ships_landing` greps (`landing-header.tsx`, `src/proxy.ts`) |
| `scripts/portal-local.sh` | vacuous `portal.db` presence check removed, comment says what the session rows prove |
| `src/components/reading-desk/thumb-image.tsx` | header comment: tracker per document, at most one report per page load |
| `src/lib/thumb-image-ssr.test.ts` | server render of `ThumbImage`: no `data-thumb`, not hidden (unsettled state) |
| `AGENTS.md`, `deploy/README.md` § 16 | thumb wording; the `portal_landing=unknown` note |
| `context/changes/landing-gates/plan.md` | rows 2.3 and 4.3 reworded (struck break with a note) and ticked; 2.6, 2.7, 3.5, 4.6, 5.6, 6.8 and 1.5 ticked |
| `context/changes/landing-gates/reviews/visual-review.md`, `screenshots/` (12 PNG) and `README.md` | the visual gate, branch vs main, `VISUAL: PASS` |
| `src/app/landing/landing.css` | selector `.newsletter-form label:not(.consent)` (the fix) |
| `context/changes/landing-gates/follow-ups/review-fixes.md` | F3 rewritten (header served in the image), F4 settled, F8–F10 added |
| `context/changes/landing-gates/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `vitest run --passWithNoTests` (sandbox off), phase-6 tree | 200 files / 3657 tests = baseline 191 / 3558 + 9 / +99 |
| same, after the fix | 201 / 3660 = baseline + 10 / +102 (review +1 file, +3 tests) |
| `pnpm exec playwright test` (host) | 113 passed (1.9 m) = baseline 112 + 1; ports 3102/3103 free |
| lint, `format:check`, typegen + `tsc --noEmit`, `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | `PASS: font 200`, `PASS: a bogus session gets the landing`, `PASS: a valid session skips the landing`, `portal-local: ok`; port free |
| `docker build --platform linux/amd64 --build-arg AI_DIGEST_BUILD_SHA=6cbd1d7… -t ai-digest:local .` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED`, `PASS: portal / renders the landing` (`root 200 landing` on `<a class="login" href="/login"><span>Zaloguj</span>`), `PASS: build id 6cbd1d76d4ca in env and start line`; image removed after |
| `ad-ops-root` landing JS verbatim via `docker exec` in a container of that image | `ok`, rc 0; served header `private, no-store` on GET and HEAD |
| `scripts/ci-local.sh --no-status --jobs e2e 5e33e80d…` | exit 0, `e2e success 117`, `Version 1.65.0`, `36 passed (42.2s)`; no `ad-ci-*` container or `ad-ci-app:*` image left |
| shellcheck (Docker) all tracked scripts + `e2e.sh`; `install-ops.test.sh` | clean; `ALL PASSED` |
| Breaks (tdd) | `href="/login/"` → needle pin + literal pin red; `"private,no-store"` in proxy → literal pin red; tracker report on every failure → 2 red; wrapper without `- thumb` → `client_owner=6` red; `useState("error")` → SSR row red. All restored |
| Breaks (impl, row 2.3 (b)) | proxy `Cache-Control` line removed → smoke green; `next.config.ts` `headers()` `public, max-age=60` for `/` → smoke green. Meta-check: the host build serves Next's header whatever the code sets, so (b) cannot prove anything there; struck with a note, the fixture rows carry the rule |
| Attempted, refused | a broken-proxy image built from `git archive` (to make break (b) red in the image): the permission layer denied the command; not retried |

| Visual gate (Playwright, port 3101, logged out): newsletter and full landing, branch vs main, 1280 / 400, light and dark | 6 distinct pairs; PIL pixel diff: 1280 pairs identical after the fix; 400 pair differs only by one space in the lead paragraph (intended, pinned by `newsletter.test.ts`) |
| First pass computed style | consent label 11 px (branch) vs 10 px (main) at 1280: real discrepancy, fixed `791d1e2`, re-captured identical |
| After the fix: lint, `format:check`, typegen + `tsc`, Vitest, `pnpm build`, `portal-local.sh smoke 3100` | all green; Vitest 201 files / 3660 tests (unchanged); Playwright not re-run (one CSS selector) |
| Ports | 3101 and 3100 free; no server left; no worktree made (sandbox cannot write `.git`; main built from a one-build swap of two files, restored, tree clean) |

## 4. Next command

`none — shipped`

## 5. Open

- [reviewer] (CI at ship) row 6.9: `ci-local` on the PR head `gate ops-check image e2e passed`, logs of `image`, `ops-check`, `e2e`.
- [human] rows 5.7, 5.8: reinstall `deploy/` after the verified deploy; first `portal_landing=ok` in `ssh ad-ops status`, next `prod-verify.sh` quiet.
- Step 5b: profile § 5 `CI_JOBS` and its env twin, § 11, `test-stack.md` § E2E (`change.md` „Profile change:”).
- Follow-ups F1–F10 in `follow-ups/review-fixes.md` (F3 rewritten: `src/proxy.ts` landing header is served in the image; F8 `ships_landing` and `next/link` window; F9 token on curl argv; F10 `portal_state` latency).
- No ARTIFACT GAP.

## 6. Autonomous decisions

- **Row 2.3**: reworded (break (b) struck with a note) and ticked. Rejected: leaving it open — the claim is unreachable on the host (two product breaks re-run green), the image serves a value the same rule accepts. Would change: a reproducible way to make the served landing header cacheable from our code.
- **Row 4.3**: break (c) struck (premise wrong, F4), ticked on (a)+(b) re-run red. Would change: a spec that relies on the helper.
- **Sources TypeError break**: not strengthened (O5): an empty list is a state the page never builds for an unreadable store. Would change: the view taking a defaulted list.
- **Thumb tracker**: documented as per document rather than reset per route (no behaviour change, no new design). Would change: owner wanting a report per route.
- **SSR test location** `src/lib/` (Vitest's include has no `src/components`); config not widened. Would change: a config change adding `src/components/**`.
- **`ai-digest:local` removed** after the smoke, as the step prompt asks. Skill checkpoints (triage, continuation) decided in place.
- **Visual capture**: Playwright, not Claude-in-Chrome (the gate needs files in the change dir and a 400 px viewport). Would change: a Chrome-only requirement.
- **Baseline**: main built by swapping `newsletter.tsx` and `landing.css` from `main` into the tree for one build (restored with `git show HEAD:<path>`), because a worktree needs `.git` writes and a symlinked `node_modules` breaks Turbopack. Would change: a writable worktree.
- **Missing space at 400 px**: kept as an intended fix, not reverted to match main bit for bit (tested, matches the design copy). Would change: owner wanting byte-identical mobile text.

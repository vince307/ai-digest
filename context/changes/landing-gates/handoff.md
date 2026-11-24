# Handoff — `landing-gates` (slice fix:landing-gates)

Written by `/10x-impl-review landing-gates` (run `2026-11-23-audit-fixes-2`, full plan, phases 1–6). Verdict APPROVED, `MERGE: CLEAR`; four warnings fixed in `5e33e80`, `change.md` is `impl_reviewed`.
Must not be got wrong: Step 5b still owes the profile edits under „Profile change:” in `change.md` (`CI_JOBS` gains `e2e`); `deploy/` changed in P4 and P5, so the post-ship reinstall (runbook § 15, never Friday 05:00–09:15 Warsaw) is owed; the image serves the proxy's `private, no-store` while the host build serves Next's own value (both pass the token rule, follow-up F3).

## 1. State

| | |
|---|---|
| Branch | `feat/landing-gates`, cut from `main` at `b78b981` |
| Commits | phase commits `bdd1799`…`92fde8c`, epilogue `6cbd1d7`, review fix `5e33e80` (`fix(landing-gates): poprawki z przeglądu implementacji`), this docs commit (`docs(landing-gates): przegląd implementacji`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 4 (`grep -c '^- \[ \]' plan.md`): 1.5 `[visual]`; 5.7, 5.8 `[human]` (post-ship); 6.9 `[reviewer] (CI at ship)` |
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
| `context/changes/landing-gates/plan.md` | rows 2.3 and 4.3 reworded (struck break with a note) and ticked; 2.6, 2.7, 3.5, 4.6, 5.6, 6.8 ticked |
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

## 4. Next command

`visual gate (orchestrator), then /10x-archive landing-gates`

## 5. Open

- [visual] row 1.5: newsletter section identical to main, light/dark, 1280 and ~400 px (`src/app/landing/newsletter.tsx` `Newsletter`).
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

# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-impl-review owner-login-link` step of run 2026-11-13-obsfix-s01: the full plan (phases 1-6) is reviewed, one CRITICAL (open redirect after login through `next=/.//evil`) and one WARNING (local portal loading the repo `.env`) are fixed in `f7b2acd`, and the review says `MERGE: CLEAR`. What the next agent must not get wrong: `scripts/portal-local.sh` now deletes `.next/standalone/.env` on every start, so a local portal sees only the names its caller sets (the visual gate must pass `AI_DIGEST_ROOT`, both `PORTAL_*` and the five SMTP names pointing at the sink, as `playwright.config.ts` does).

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | p1 `88a82ad` … p6 `0a755fc`, epilogue `4b67ed2`, impl-review fix `f7b2acd`, then this docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 8 (`grep -c '^- \[ \]' plan.md`): 3.7 [visual], 3.8 [human], 5.10/5.11 [reviewer, CI at ship], 5.12-5.15 [human] |
| Working tree | clean after this commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/login.ts` | `safeNextPath` judges and returns the normalised path (`NEXT_BASE` URL parse, same origin, no leading `//`) — F1 |
| `src/core/portal/login.test.ts` | `safeNextPath` table + 6 dot-segment cases (`/.//evil.test`, `/..//`, `/a/..//`, `/%2e//`, `/%2e%2e//`, `/a/./b/../c?d` → `/a/c?d`) |
| `scripts/portal-local.sh` | `prepare` removes `.next/standalone/.env` — F2 |
| `scripts/portal-local.test.ts` | new `portal-local.sh serve` case (the `.env` is gone after a start); header comment updated |
| `context/changes/owner-login-link/reviews/impl-review.md` | the review report (9 findings, evidence table, `MERGE:` line) |
| `context/changes/owner-login-link/plan.md` | rows 1.5, 2.5, 3.4, 3.9, 4.6, 6.5 ticked |
| `context/changes/owner-login-link/follow-ups/review-fixes.md` | items 6 (F3, per-request DB open, `Trigger: S-02`) and 7 (F7/F9, matcher anchors and the dot-segment E2E case) |
| `context/changes/owner-login-link/change.md` | status `impl_reviewed` |

## 3. Verification

Baseline main `bd96735`: 58 files / 1364 tests, e2e 1. All observed in this step.

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check` | OK (before and after the fixes) |
| `next typegen && tsc --noEmit --pretty false` | OK |
| `vitest run --passWithNoTests` | head before fixes 62 / 1435 (+4 / +71); after `f7b2acd` 62 / 1442 (+4 / +78) |
| `pnpm build` | exit 0, no tracing warning, both migration tracks in standalone, no `data/portal` created |
| `scripts/portal-local.sh smoke 3100` | 4 PASS lines + `portal-local: ok`; after the fix `.next/standalone/.env` absent; port free |
| `pnpm exec playwright test` (cold) | 5 passed (baseline 1, +4) before and after the fixes; 3102/3103 free after |
| `docker build --platform linux/amd64 -t ad-ir-s01:local .` + `scripts/image-smoke.sh ad-ir-s01:local` | ALL PASSED incl. the three new portal lines and `smtp-server not in the image`; no `.env*` anywhere in the image |
| `install-ops.test.sh` (ubuntu:24.04) | ALL PASSED |
| shellcheck / actionlint | exit 0 / exit 0 (shellcheck re-run after the script fix) |
| Migration on a temp root | portal track empty → v1, re-open idempotent; engine `ai-digest.db` sha256 unchanged, v8, no portal tables, no `-wal`/`-shm` created |
| Previous engine (`bd96735`, `git archive`) on the same root | `check-sent` exit 1 `not built` (expected), `build-digest` exit 0; engine v8, portal v1 after |
| Live probes on `serve 3100` (scratch root, SMTP at a closed loopback port, no mail sent) | proxy bypass paths 404 without content; foreign `Origin` on the confirm action refused (500, no cookie); before the fix `next=/.//example.com` landed on `http://example.com/`, after it on `http://127.0.0.1:3100/` |

Deliberate breaks (each restored; `git diff` empty after; final `pnpm build` from the restored tree):
1. Consume `UPDATE` without `used_at IS NULL`: Vitest 5 red; E2E `a link logs in once …` red at `getByRole('alert').filter({ hasText: 'nieważny' })`, sibling did not run.
2. `/` in `OPEN_PATHS`: smoke `FAIL: GET / is not a 307 to /login: 200`.
3. `outputFileTracingIncludes` removed: build still traces both dirs (`middleware.js.nft.json`) — the include is not load-bearing (F4).
4. Fix-first REDs: `safeNextPath` 6 cases `expected '/.//evil.test' to be '/'`; `portal-local.sh serve` case `expected true to be false`.
Meta-check: break 1 targets the SQL rule, not a label, and turns both the store tests and the browser lifecycle test red; break 2 is caught only by the smoke (the seed runs under storageState now, the anon deep-path test uses `/anything`); the F1 RED proved the old rule really let dot segments through, and the browser probe proved the exploit, not only the string.
RED evidence of tdd phases 1-2 in earlier handoffs names real assertions (`expected 8 to be 1`; `expected '' to be 'AI Digest — link logowania'`).

## 4. Next command

visual gate (orchestrator), then /10x-archive owner-login-link

## 5. Open

- [visual] 3.7: every login state at 1280 px and ~400 px (orchestrator). Start `scripts/portal-local.sh serve 3101` with explicit `AI_DIGEST_ROOT` (scratchpad), `PORTAL_PUBLIC_URL`, `PORTAL_LOGIN_EMAIL` and the five SMTP names at the test sink: the repo `.env` is no longer loaded.
- [human] 3.8 DESIGN-GAP copy; 5.12 deviations (a)-(f); 5.13 server steps (§ 16); 5.14 live proof incl. the Server Actions Origin check behind Caddy (F5); 5.15 test-stack/test-plan refresh.
- [reviewer] (CI at ship) 5.10 (`image` job lines + three regexes) and 5.11 (`gate`, `ops-check`) — both name the job and a seen line or a regex.
- Follow-ups `follow-ups/review-fixes.md` items 6 (`src/core/portal/login.ts` `open`, per-request DB open, `Trigger: S-02`) and 7 (`src/proxy.ts` `config.matcher` anchors, E2E dot-segment case).
- Accepted observations F5, F6 (Suspense `next` fallback: a pre-swap click lands on `/`, never off-site), F8 in the report.

## 6. Autonomous decisions

1. F1 classed CRITICAL and fixed in place (step prompt: CRITICAL → fix). Chosen: normalise with `URL` and return the normalised path, so the value judged is the value used. Rejected: adding more string rules (`/.`, `%2e`) — an incomplete blacklist. Would change: none.
2. F2 fixed although a WARNING (cheap: one line + one test). Chosen: delete `.next/standalone/.env` in `portal-local.sh` `prepare`, matching the image. Rejected: overriding names per caller (plan-review F5's posture), which leaked engine secrets into every local portal process. Would change: the maintainer relying on `.env` for a local portal (then an explicit `--env-file` option).
3. F3 deferred (MEDIUM impact, handle lifetime needs its own tests). Would change: a measured latency or log-volume problem before S-02.
4. Row 3.4 closed: the `/` allowlist break is red (re-run here); the tracing-include break cannot go red because Turbopack traces the dirs itself, and the image-smoke `portal.db user_version 1` line (proven red by P5 on an image without the migrations) is the stronger proof that the migrations ship. Would change: an orchestrator rule that a substitute break never closes a row.
5. The E2E spec was not widened for F1 (F9 follow-up): the unit cases pin the single implementation and the browser probe proved the fix; a spec change would need its own red run. Would change: the orchestrator requiring every security fix to carry an E2E case.
6. The login-page Suspense double `next` input (phase 6 note) judged not a product defect (F6): before the swap only the fallback `""` is inside the form.

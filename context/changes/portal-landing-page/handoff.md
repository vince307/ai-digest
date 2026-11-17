# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-impl-review portal-landing-page` step: full-plan review done, `MERGE: CLEAR`, one fix commit `bb75a49`.
The next agent must not get wrong: `/landing` is reachable with the proxy's own `LANDING_HEADER` mark (a client may send it;
probed, static and data-free, F2 accepted). The visual gate is still owed before archive.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | Phases 1-3 (`9f44e45`, `c4918f9`, `d7a19e8`) + docs, fix `bb75a49`, this review/handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 4: 2.8 [human], 2.9 [human], 2.12 [reviewer] (CI at ship), 2.13 [visual] |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-landing-page/reviews/impl-review.md` | review report: probes, breaks, F1-F7, `MERGE: CLEAR` |
| `tests/e2e/portal-landing.anon.spec.ts` | F1: `HEAD /` with `maxRedirects: 0` and a no-`public`/`s-maxage` Cache-Control check |
| `src/proxy.ts` | F7: `pass` comment no longer hedges on proxy re-entry |
| `AGENTS.md` | gate sentence names the `LANDING_HEADER` mark |
| `context/changes/portal-landing-page/follow-ups/review-fixes.md` | +#3 stack-assessment stale line, +#4 `gate.ts` Prettier |
| `context/changes/portal-landing-page/plan.md` | rows 1.4, 2.5, 2.7, 2.10, 2.11, 3.4 ticked |
| `context/changes/portal-landing-page/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result (observed in this step) |
|---|---|
| lint + format:check, typecheck | OK |
| Vitest | 116 files / 2456 tests = baseline 114 / 2441, +2 files / +15 tests |
| build | OK (`/landing` `◐`, like `/login`) |
| smoke 3100 | OK with `PASS: / renders the landing`, `PASS: /items redirects to /login` |
| full E2E | 55 passed = baseline 51 + 4, before and after `bb75a49` |
| curl probes (3100) | `/`, `/?x=1`, HEAD `/` 200 with `private, no-cache, no-store…`; POST `/` 307 `/login`; `/landing` 307 login; mark opens only exact `/landing` (POST 405); `/items`, `/sources`, `/api/*` gated with the mark; no open redirect |
| Break 1: landing branch disabled | smoke `/` FAIL; anon specs alone (`--no-deps`): run-and-source-status, portal-boundary replay, portal-landing 1 and 4 red; `HEAD /` test green → F1 fixed, then red (200 vs 307); restored |
| Break 2: `core/status/items` import in `brand-mark.tsx` | `landing-imports.test.ts` red via the transitive walk; restored |
| Break 3: landing branch above signed-in | `seed.spec.ts` alone after a clean `setup`: dashboard test red; restored |
| Meta-check | breaks 1 and 3 run the built server through the real proxy; break 2 passes the direct allowlist, so only the transitive walk catches it |
| Ports 3100-3103 | free after |

## 4. Next command

`visual gate (landing logged out light + dark, signed-in / dashboard), then /10x-archive portal-landing-page and ship`

## 5. Open

- [visual] 2.13: landing logged out light + dark, signed-in `/` dashboard light + dark, 1280 and ~400 px → `reviews/visual-review.md`.
- [human] 2.8 `prd-v2.md` FR-001 amendment via `/10x-prd`; 2.9 owner accepts landing copy/layout (DESIGN-GAP in `src/app/landing/page.tsx` `LandingPage`).
- [reviewer] (CI at ship) 2.12: `scripts/ci-local.sh --log <ship sha> image` must show `PASS: portal /login renders the login screen`, `PASS: portal / renders the landing`, `PASS: portal /items redirects to /login`, `ALL PASSED`.
- Follow-ups `follow-ups/review-fixes.md` #1-#4 (PRD, `LANDING_HEADER` mark, `stack-assessment.md`, `gate.ts` Prettier).
- F6: a raw RSC request with a bad `_rsc` hash to `/` gets 307 `/landing?_rsc` (then login); real client navigation verified 200.

## 6. Autonomous decisions

1. Review done inline instead of two subagents: the diff is ~10 small code files, so the evidence fit in one context. Would change: a larger diff.
2. F2 (`LANDING_HEADER` client-sendable) accepted, not replaced by a signed mark: probes show it opens only a static, import-scanned page. Would change: any data on the landing (follow-up #2 trigger).
3. F1 fixed in place (WARNING, cheap) rather than deferred. Would change: nothing.
4. Row 2.5 ticked: all three breaks observed red here, the anon specs and smoke on their own via `--no-deps` and a fixed `AI_DIGEST_E2E_DIR`. Would change: nothing.
5. F3/F6 recorded without code change (Next behaviour, no data). Would change: an E2E seeing a logged-out client navigation to `/` land on login.
6. No lesson applied (`lessons.md` absent).

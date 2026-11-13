# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-e2e owner-login-link phase 6` step of run 2026-11-13-obsfix-s01: phase 6 (portal-boundary E2E) is committed (`0a755fc`) and the change is `implemented`. What the next agent must not get wrong: the login page's `next` input is streamed behind a Suspense fallback (two `input[name=next]` exist until the swap), so a spec must wait for exactly one before clicking; serial specs mean one red test marks the rest "did not run".

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | p1 `88a82ad`, p2 `b82d1e3`, p3 `f472ec7`, p4 `49caf5e`, p5 `7d824e9`, p6 `0a755fc`, epilogue + handoff commits after |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 14 (`grep -c '^- \[ \]' plan.md`), all [reviewer]/[visual]/[human] plus 3.4 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/portal-boundary.anon.spec.ts` | 3 tests, risk portal-boundary (project `anon`): deep path to login with `next` and API 401; serial block: link logs in once, lands on `next`, reuse is invalid, logout ends the session and the replayed old cookie gets the login screen; external `next=//example.com` stays on the portal origin |
| `context/changes/owner-login-link/plan.md` | rows 6.1-6.4 ticked with `0a755fc` |
| `context/changes/owner-login-link/change.md` | status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| spec alone (cold) | 4 passed incl. setup (3 new) |
| `playwright test` full, cold, twice | 5 passed 11.9 s and 5 passed 9.9 s (baseline 2, +3); ports 3102/3103 free after |
| `pnpm lint`, `format:check`, `next typegen`, `tsc` | OK |
| `vitest run --passWithNoTests` | 62 files / 1435 tests (unchanged) |
| `pnpm build`, `portal-local.sh smoke 3100` | OK, PASS lines |

Deliberate breaks (each red, restored via `git checkout src`):
1. `consumeLoginToken` without `AND used_at IS NULL`: test 2 red at "nieważny" alert (reuse); test 3 "did not run" (serial), test 1 green.
2. `/anything` added to `OPEN_PATHS` in `src/proxy.ts`: test 1 red (`toHaveURL /login?next=...`, received `/anything?x=1`); the serial tests did not run (setup is the only other test, green).
3. `safeNextPath` without the `raw.startsWith("//")` rule: test 3 red (navigated to `http://example.com/`); tests 1 and 2 green. (First attempt, an early `return raw`, broke the build instead; replaced by this rule removal.)
4. Extra: `endSession` not calling `deleteSession`: test 2 red at the replayed old cookie (`/` instead of `/login`).
Meta-check: each break targets the rule (guard, SQL condition, validation, session delete), not a label; each turned only its own test red (the others green or not run).
Local gate: all green including e2e.

## 4. Next command

`/10x-impl-review owner-login-link`

## 5. Open

- Un-ticked and not mine: 3.4, 3.7 [visual], 3.8 [human], 3.9 [reviewer], 4.6 [reviewer], 5.10/5.11 [reviewer, CI at ship], 5.12-5.15 [human], 6.5 [reviewer].
- Spec 3 asserts the `Wyloguj` button before the origin, so under break 3 it fails on navigation to example.com (still the right test).
- `test-stack.md` § E2E stale on auth/webServer: row 5.15 [human].
- Server steps (portal.env, reinstall, Caddy, enable, live proof) are runbook § 16 text and [human] rows only.

## 6. Autonomous decisions

1. Phases 1-5: see earlier handoff commits.
2. Phase 6: risk named descriptively `portal-boundary` (test-plan.md has no id); three tests (deep path; serial link lifecycle with logout and cookie replay; external `next`); the cookie replay is folded into the lifecycle test to stay within 2 link requests. Waiting for a single `input[name="next"]` uses a CSS locator because a hidden input has no role. Would change: a role-bearing hook for that field.
3. Break 3 uses removal of the `//` rule instead of the plan's "return next raw" wording (the early return broke the build); same protected rule.

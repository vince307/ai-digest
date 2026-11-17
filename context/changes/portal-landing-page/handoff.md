# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-implement portal-landing-page phase 2` step: Phase 2 is committed (`c4918f9`) except that Progress row 2.5 stays open.
The next agent must not get wrong: the proxy DOES run again on the rewrite target, so `/landing` is reachable only with `LANDING_HEADER`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | Phase 2 `c4918f9` and this handoff commit on top of the Phase 1 commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`: 1.4, 2.5, 2.7-2.13, 3.1-3.4 |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/landing/page.tsx` | static landing (BrandMark, h1, three steps, „Zaloguj” link), `DESIGN-GAP` comment, noindex metadata |
| `src/app/landing/landing-imports.test.ts` | transitive import scan |
| `src/proxy.ts`, `src/core/portal/gate.ts` | landing branch after the signed-in block; `Cache-Control: private, no-store`; `LANDING_HEADER` mark |
| `tests/e2e/auth.setup.ts`, `run-and-source-status.anon.spec.ts`, `portal-boundary.anon.spec.ts` | old redirect assertions replaced |
| `scripts/portal-local.sh`, `portal-local.test.ts`, `image-smoke.sh` | new PASS lines (`/ renders the landing`, `/items redirects to /login`) |
| `AGENTS.md` | gate sentences and `landing/` clause |
| `follow-ups/review-fixes.md` | PRD amendment; rewrite re-entry note |

## 3. Verification

| Command | Result |
|---|---|
| lint, format:check, typecheck | OK |
| Vitest | 116 files / 2456 tests (baseline 114 / 2441, +2 files / +15 tests) |
| `pnpm build` | OK; `/landing` is listed `◐` (Partial Prerender, the Cache Components static shell), not `○` as the plan wrote |
| `curl -sI` logged-out `/` | 200, `cache-control: private, no-cache, no-store, max-age=0, must-revalidate` (no `public`, no `s-maxage`); body has `>Zaloguj<` and noindex; direct `GET /landing` 307 `/login?next=%2Flanding` |
| smoke 3100 | OK, both new PASS lines |
| Full E2E | 51 passed (baseline 51, +0) |
| Image | built `ai-digest:local`; `image-smoke.sh`: `PASS: portal / renders the landing`, `PASS: portal /items redirects to /login`, `PASS: portal /login renders the login screen`, `ALL PASSED` |
| Break (a) landing branch disabled | `auth.setup.ts` red (landing heading missing); the two anon specs did not run (they depend on setup); smoke `/` block not run separately; restored |
| Break (b) `import "../session"` and `item-row` into the page | `landing-imports.test.ts` red both times (the second also reports the transitive reach); restored |
| Break (c) landing branch above the signed-in block (passing `false`) | red, but through `auth.setup.ts` (owner lands on the landing), not `seed.spec.ts` which did not run; restored |
| Meta-check | (a) and (c) prove wiring and order through the real proxy, but only via the setup project; row 2.5 left un-ticked because the anon specs and the smoke were not seen red |
| Ports 3100, 3102, 3103 | free after |

## 4. Next command

`/10x-e2e portal-landing-page phase 3`

## 5. Open

- Row 2.5 open: anon specs and smoke `/` block not individually seen red under break (a); seed.spec not seen red under (c).
- Plan assumption wrong: the proxy re-runs on the rewrite target (the first smoke got 307). Fixed with `LANDING_HEADER` (client-sendable, harmless: same data-free page). Phase 3 test (3) must still see a plain `GET /landing` 307.
- Rows: `[reviewer]` 1.4, 2.7, 2.10, 2.11, 2.12; `[human]` 2.8, 2.9; `[visual]` 2.13; Phase 3 rows.
- `src/core/portal/gate.ts` is not formatted to Prettier (format:check does not cover `src/core`); left as committed in Phase 1.
- DESIGN-GAP in `src/app/landing/page.tsx` (layout and copy await the owner).

## 6. Autonomous decisions

1. **Skill's prompts decided in place** (exec mode, manual gate, dirty paths, commit message, next phase): implemented in this context, committed the planned set with the proposed message, stopped after the phase.
2. **`LANDING_HEADER` mark on the rewrite** instead of an `OPEN_PATHS` entry for `/landing` (which would open a direct GET and break Phase 3 test 3). Would change: a requirement that `/landing` ignore client headers.
3. **Row 2.1 ticked despite `◐`**: the page reads no request data and is the prerendered shell; the plan's `○` is a Cache Components naming difference.
4. **Row 2.5 left un-ticked** rather than claiming the breaks proved more than observed.
5. No lesson applied (`lessons.md` absent).

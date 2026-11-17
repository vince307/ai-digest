# Handoff — `portal-landing-page` (slice fix:portal-landing-page)

Written by the `/10x-tdd portal-landing-page phase 1` step: Phase 1 is committed (`9f44e45`), `change.md` is `implementing`.
The next agent must not get wrong: `landingRewrite` is still unwired (no `src/proxy.ts` edit yet); Phase 2 wires it, adds
`/landing`, and changes the old-redirect tests and smokes in the same commit.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-landing-page`, cut from `main` at `2f44d88` |
| Commits | 6 on top of `2f44d88`: identity, research, plan, plan review, `test(portal-landing-page): decyzja o stronie startowej (p1)` (`9f44e45`), this handoff/SHA commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 18 (`grep -c '^- \[ \]' plan.md`): Phase 1 1 (`1.4` [reviewer]), Phase 2 13, Phase 3 4 |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/gate.ts` | `LANDING_PATH`, `landingRewrite(pathname, method, signedIn)`; imports nothing |
| `src/core/portal/gate.test.ts` | `describe("landingRewrite")`, 14 cases over the research § 4 table |
| `context/changes/portal-landing-page/plan.md` | Progress rows 1.1–1.3 ticked with `9f44e45` |
| `context/changes/portal-landing-page/change.md` | `status: implementing` |
| `context/changes/portal-landing-page/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `landingRewrite` returning `false`) | `gate.test.ts`: `AssertionError: expected false to be true` at `logged-out GET / gets the landing` and `logged-out HEAD / …` (2 failed, 12 passed); the stub was used so the failure is an assertion, not a missing module |
| GREEN | `gate.test.ts` 14/14 |
| Break (a): method check dropped | red: `POST /`, `PUT /`, `OPTIONS /`, `get /` rows (4 failed); restored |
| Break (b): `pathname.startsWith("/")` | red: `//`, `/x`, `/landing`, `/items`, `/login`, `/api/health` rows (6 failed); restored, `diff` against the backup clean |
| Meta-check | rows call the real exported function with literal inputs; the breaks prove the rule, not a mock. Note the `//` row also goes red under (b), beyond the plan's `/x` and `/items` |
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 115 files / 2455 tests (baseline 114 / 2441, +1 file / +14 tests) |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | OK (old `/ redirects to /login` line still passes; unwired); port 3100 free after |
| E2E | skipped: phase says `Full e2e in phase gate: no` |
| Hooks | no complaints blocked the commit |

## 4. Next command

`/10x-implement portal-landing-page phase 2`

## 5. Open

- `[reviewer]` 1.4: `gate.ts` imports nothing, no caller yet, `LANDING_PATH` the only naming of `/landing` in `src/core`.
- `prd-v2.md` FR-001 and § Access Control Changes contradict the public `/` until the owner amends them (`[human]` 2.8).
- DESIGN-GAP: no landing view on the board or in `designs/docs/SCREENS.md` (`[human]` 2.9; comment goes atop `src/app/landing/page.tsx`).
- Risk: proxy `Cache-Control` precedence (`send-payload.js` `sendRenderResult`); Phase 2's `curl -sI` and smoke pin it.
- Risk (F4, accepted): login from `/login?next=%2Flanding` lands the owner on the static landing.
- Phase 2 carries the F1 transitive import scan, F3 `scripts/portal-local.test.ts` change, and the five old-redirect assertions.
- Human checklist: `[human]` 2.8, 2.9; `[visual]` 2.13; `[reviewer]` 1.4, 2.7, 2.10, 2.11, 2.12, 3.4.

## 6. Autonomous decisions

1. **Skill's gates decided in place** — manual confirmation gate, commit-message approval, unrelated-dirty-paths and next-phase
   prompts: committed the planned set only (gate.ts, gate.test.ts, plan.md, change.md), took the proposed message, stopped after
   the phase. Would change: a dirty unrelated path (none existed).
2. **Driver stays `tdd`** — the implementation did not exist (`src/core/portal/gate.ts` absent), no redirect.
3. **RED via a stub** — a throwing/`false` stub so the quoted failure is an assertion. Rejected: quoting "Cannot find module".
4. **Test count 14 cases in one `describe`** (above the 2–5 budget) — the plan requires every table row asserted; `it.each`
   keeps it one file. Would change: the plan trimming the table.
5. **Edits via python3 for the breaks** — BSD `sed -i` failed on this host; restored from a backup and diffed clean.
6. **No lesson applied** — `context/foundation/lessons.md` absent.

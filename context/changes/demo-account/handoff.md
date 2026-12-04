# Handoff — `demo-account` (slice S-10)

Written by the `/10x-e2e demo-account phase 6` step of run `2026-12-04-audit-batch`: phase 6 (the last plan phase) is committed (`4b8194b7`) and `change.md` is `implemented`. Do not get wrong: the specs plant and remove their own private markers (settings recipient, prompt body, a guest) and the `demo-sample` project must stay last because it writes `editions.db`; the door still ships closed and rows 1.5, 3.9, 4.8/4.9 and the [visual]/[reviewer]/[human] rows are not E2E's to tick.

## 1. State

| | |
|---|---|
| Branch | `feat/demo-account`, cut from `main` at `ce38697` |
| Commits | docs commits, p1 `01861bd2`, p2 `da15c41c`, p3 `a4901c8d`, p4 `5733b3de`, p5 `a252e439`, p6 `4b8194b7` `test(demo-account): wejście, widoki tylko do odczytu, odmowy i próbka (p6)`, then this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| Progress rows remaining | see `grep -c '^- \[ \]' plan.md`: 6.1–6.3 ticked with `4b8194b7`; open and not mine: 1.5, 3.9, 4.8, 4.9, 5.8–5.15, 6.4, 6.5 |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/demo-readonly.spec.ts` | project `demo`: DA-E4 login lands on `/` with the strip, DA-E5 five pages carry no private value (owner pages do, meta-check), DA-E6 share redirect, DA-E7 four routes 403, DA-E8 owner page + swapped demo cookie: addSource, filters, manual run refused, nothing changed, DA-E9 owner contact, tile, removal ends the session |
| `tests/e2e/demo-sample.spec.ts` | project `demo-sample` (last): DA-E10 one `[Próbka]` mail to the confirmed address only, no owner section (owner's own mail has it), DA-E11 second press refused, no mail |
| `tests/e2e/demo-entry.anon.spec.ts` | unchanged (phase 3: landing block, consent refusal, link mail) |
| `tests/e2e/support/demo.ts`, `demo-markers.ts`, `edition-send.ts`, `seed-constants.ts` | demo login through the real chain; plants/removes recipient and prompt markers through the settings operations (tsx, E2E root only); builds and sends one Tuesday edition by label through the CLI; `DEMO_PRIVATE`, the two demo addresses |
| `playwright.config.ts` | projects `demo` (after `guests`, `feedback` now depends on it) and `demo-sample` (after `list-delivery`, `subscribers`, `anon`); `chromium` ignores the two new specs; no `webServer` change |
| `plan.md`, `change.md`, `handoff.md` | rows 6.1–6.3 ticked, status `implemented`, this file |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | clean |
| `vitest run` (sandbox off) | 266 files / 5368 tests green (baseline 266 / 5368, +0) |
| `CI=true pnpm exec playwright test` (full) | 153 passed, no retry (baseline 145, +8: six `demo`, two `demo-sample`), 2.9 min. An earlier full run of the same tree passed on retry only `team-summary-share.spec.ts:39` (30 s timeout, `share` project, runs before and does not touch the demo specs); the rerun was clean. Not accepted silently: see §5 |
| `scripts/portal-local.sh smoke 3100` | `portal-local: ok` |
| Break 1: the demo settings page renders the owner's `SettingsSections` with the strip kept | RED DA-E5 `demo /settings leaks zzdemo-recipient@example.org`. Restored. First attempt (`&& false` on the demo branch) went red on the missing strip instead of the leak, so the leak check was moved before the strip and caption checks and the break re-run |
| Break 2: `await requireOwner()` removed from `addSourceAction` | RED DA-E8 (`toHaveURL(/items/)`: the action ran under the demo session and the page stayed on `/sources`). Restored |
| Break 3: `demoRedirect` returns null for the share path | RED DA-E6 (URL stays `/items/<id>/share`). Restored |
| Break 4: the sample is sent to `env.MAIL_TO ?? contact.address` (address from somewhere other than the session row) | RED DA-E10 `mailsTo(sample address)` length 0. Restored |
| Meta-check | break 2 proves the runtime: the source list alone would not go red (the feed is unreachable by design), so the discriminator is the server's redirect; the structural scan would also go red, this row is the browser-level proof. Break 4 is the plan's „address from a field” rewritten to the action's real shape (it has no field): it proves the recipient is checked at the sink, not only in a unit |
| Leftovers | no server on 3102/3103/3100 after the runs; the specs clear their markers and remove the planted guest in `afterAll` |

## 4. Next command

`/10x-impl-review demo-account`

## 5. Open

- Manual rows (not E2E's): 1.5, 3.9, 4.8/4.9, 5.8 [visual], 5.9 [human], 5.10–5.12 [reviewer], 5.13–5.15 [human], 6.4 [reviewer] (specs write nothing under `data/`, sink-only addresses, demo links 3 per run: anon entry, readonly, sample, well under 10; `demo-sample` last), 6.5 [reviewer] (CI at ship: expected 145 + 8 = 153).
- Flaky to watch: `tests/e2e/team-summary-share.spec.ts` first case timed out once at 30 s in a full run on this tree (passed on retry, clean on the rerun). No issue is open for it; the lesson says a retry-only pass needs a known flaky with an open issue, so the ship step should re-read the CI run and open one if it recurs.
- Not covered in the browser, covered elsewhere: the manual-run `LOG-MARKER` and the dashboard cost figure (`*.demo-props.test.ts` of phase 4; the dashboard HTML check here looks only for the USD note). The plan's „4th request for the same address → full” case was not added: the durable per-address limit lives in `src/core/demo/door.test.ts` and `operations.test.ts`, and each extra browser request spends a link of the daily 10.
- DESIGN-GAP copy of phases 3–5 stays the owner's to accept; follow-ups with triggers: `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

1. **Markers planted by the spec through a tsx helper**, not by the engine seed: a seeded recipient list or prompt version would change `settings.spec` and `portal-feedback` expectations; the helper sets and clears them (recipient row deleted, prompt reset to default) around the demo specs only.
2. **A guest marker through the owner's own `/guests` UI** (like `guest-access`), removed in `afterAll`.
3. **Edition for the sample sent by explicit label** (`send <label>` from the build line): the seed leaves older unsent week rows without files and a bare `send` tries them first.
4. **Refusal case asserts the server's redirect to `/items`** plus unchanged source list, filters page and spool; the add-source input is an unreachable feed so the list alone could not discriminate.
5. **Owner mail of the same edition used as the meta-check** for the stripped owner sections (the mail body is quoted-printable with non-ASCII garbled by the sink helper, so only the ASCII phrase „Bez transkryptu” is compared).
6. **Commit message** `test(demo-account): … (p6)` in Polish, plan-fixed form; no push.

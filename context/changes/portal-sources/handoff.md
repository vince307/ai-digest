# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-e2e portal-sources phase 5` step of run `2026-11-15-obsfix4-s04-s06-s05`. All five phases are implemented and committed (p5 `f99355b`); `change.md` is `implemented`. The one thing the next agent must not get wrong: **the specs need `sources_channels=disabled` (no `YOUTUBE_API_KEY` on the server under test) and a fresh E2E root; a reused server on 3102 from an older run carries another root.**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | change identity, research, plan, plan review, p1 `5bd3414`, p2 `f2abd2a`, p3 `107ad55`, p4 `9d6ba7b`, p5 `f99355b` + handoff commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 16 (all [reviewer]/[visual]/[human]: 1.5, 1.6, 2.4, 3.4-3.8, 4.4-4.10, 5.3) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `tests/e2e/portal-sources.spec.ts` | serial signed-in spec, 8 tests: nav + list with kinds; four network-free refusals (invalid text, loopback address, channel without key, duplicate) each with its message and an unchanged list; Anuluj keeps the row and no `data/sources.yaml`; confirmed removal leaves `/sources` and the dashboard, lands in `data/sources.yaml`, root file byte-identical; `beforeAll` requires `sources_channels=disabled` |
| `tests/e2e/portal-sources.anon.spec.ts` | `/sources` redirects to `/login?next=%2Fsources` |
| `tests/e2e/support/seed-constants.ts`, `engine-seed.ts` | `SEED_SOURCES.removable` (blog) in the root `sources.yaml`; the seed deletes leftover `data/sources.yaml` and its lock |
| `plan.md`, `change.md` | rows 5.1, 5.2 ticked with sha; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| `playwright test tests/e2e/portal-sources` | 10 passed (incl. seed + setup), then full suite |
| Break 1: first click on „Usuń” calls `onConfirm` (dialog skipped) in `confirm-delete.tsx` | „Anuluj keeps the row” test red (30 s locator timeout, the row is gone while the dialog is open); restored. Meta-check: red is from the removal happening without confirmation, a timeout rather than a clean assertion message |
| Break 2: `removeSource` writes `<root>/sources.yaml` instead of `sourcesStorePath` | removal test red (file assertion); restored. Proves the store location through the product |
| Break 3: the no-key outcome of a channel add replaced by `temporary` | channel refusal test red (message mismatch); restored. Deviation from plan: the plan's break (drop the gate) would send a request to YouTube with an empty key, which E2E must never do |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK |
| `vitest run` (sandbox disabled) | 96 files / 2186 (baseline 2186, +0) |
| `pnpm exec playwright test` | 41 passed (baseline 33, +8) |
| `pnpm build`, `portal-local.sh smoke 3100` | not re-run: no product code changed in this phase (breaks restored, `git status` clean of src) |
| Ports 3100-3103 | free |

## 4. Next command

`/10x-impl-review portal-sources`

## 5. Open

- [reviewer] 5.3 and all earlier [reviewer]/[visual]/[human] rows; DESIGN-GAP 10 in `change.md` lists copy to accept.
- Successful blog add is Vitest-only (guard refuses loopback; no real network in E2E).
- Follow-ups in `follow-ups/review-fixes.md`.

## 6. Autonomous decisions

- **Whole `portal-sources.spec.ts` is one serial describe** (plan said serial for the removal): the removal changes the list the refusal tests count. Would change: refusals asserted by name only.
- **Break 3 changed** (see §3) to avoid a real YouTube call. Would change: a fake YouTube host guarded by an E2E switch.
- **Mixed phase**: the successful add (network) is covered by Vitest `src/core/sources/operations.test.ts`, not the browser.

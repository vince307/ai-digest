# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-impl-review portal-sources` step of run `2026-11-15-obsfix4-s04-s06-s05`. The review is done and `MERGE: CLEAR`. One CRITICAL was fixed in `1c175cc`: `scripts/image-smoke.sh` expected the old readiness line, so the CI `image` job would have failed. `change.md` is `impl_reviewed`. The one thing the next agent must not get wrong: **the visual gate's portal must run without `YOUTUBE_API_KEY` (`portal-local.sh serve` unsets it) on a fresh E2E-seeded root, because the removal state writes `data/sources.yaml` into that root.**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | change identity, research, plan, plan review, p1 `5bd3414`, p2 `f2abd2a`, p3 `107ad55`, p4 `9d6ba7b`, p5 `f99355b`, review fix `1c175cc`, plus handoff and review docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 10: 1.6 and 3.5 `[reviewer] (CI at ship)`; 4.6 `[visual]`; 3.6, 3.7, 3.8, 4.7, 4.8, 4.9, 4.10 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-sources/reviews/impl-review.md` | full review: F1 CRITICAL fixed; F2–F4 WARNING fixed; F5–F7 WARNING deferred; F8–F10 OBSERVATION; suites, breaks, SSRF probe, HARD checklist, `MERGE: CLEAR` |
| `scripts/image-smoke.sh` | readiness regex gains ` sources_channels=disabled` (F1) |
| `src/core/run-add-source.ts` `runAddSource` (+ test) | passes `deps.feedFetch` through, so the default is the guarded fetch; new case for the default guard (F2) |
| `src/core/paths.ts` `resolveSources` (+ test) | `statSync`, falls back only on `ENOENT`/`ENOTDIR` (F3) |
| `src/app/sources/actions.ts` `inputOf` (+ test) | 2048-character cap; longer input becomes `invalid_input` (F4) |
| `src/core/sources/lock.ts` `withSourcesLock` | a stat error other than `ENOENT` reaches the deadline check (F4) |
| `AGENTS.md` | `source_add|source_remove` in the `ssh ad-ops runs` words; add-source exit 2 for busy or an internal failure, printed as `Error:` (F4) |
| `src/app/sources/add-source-form.tsx` | DESIGN-GAP comment: „(no placeholder)” |
| `context/changes/portal-sources/follow-ups/review-fixes.md` | items 7–11 (F5, F6, F7, F8, F9) with `Trigger:` lines |
| `context/changes/portal-sources/plan.md`, `change.md` | rows 1.5, 2.4, 3.4, 4.4, 4.5, 5.3 ticked `— 1c175cc`; status `impl_reviewed` |

## 3. Verification

Contract baseline (main `c538ca8`): Vitest 90 files / 2003 tests, e2e 33.

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check`; `next typegen && tsc --noEmit` | OK on `25fc328` and again after the fixes |
| `vitest run` (sandbox off) | 96 / 2186 on `25fc328` (+6 / +183); 96 / 2189 after the fixes (+6 / +186) |
| `pnpm build`; `portal-local.sh smoke 3100` | OK; `portal-local: ok` (both trees) |
| `pnpm exec playwright test` | 41 passed (33 + 8), both trees |
| shellcheck v0.11.0, all tracked scripts | exit 0; `image-smoke.sh` re-checked after the fix, exit 0 |
| `install-ops.test.sh` in Docker | `ALL PASSED` (includes `ad-ops runs through the forced command`) |
| `docker build` + `image-smoke.sh` | on `25fc328`: smoke FAIL (readiness regex, F1). After the fix: rebuild OK, `ALL PASSED`, 37 PASS lines, including `fetch exits 2 with the YOUTUBE_API_KEY message` and `portal engine root read-only, data writable` |
| `git diff --exit-code c538ca8 -- deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh deploy/ops/ad-backup` | exit 0 |
| Break tdd: drop `requireSession()` in `removeSourceAction` | red („every action checks the session…”: resolved instead of rejecting); restored |
| Break tdd: no guard on redirect hops in `createGuardedFetch` | 4 cases red (`ENOTFOUND internal.test` instead of `BlockedAddressError`); restored |
| Break impl: `bg-blue-500` in `add-source-form.tsx` | `ui-literals.test.ts` red; restored |
| Break e2e: „Usuń” calls `onConfirm` at once | „Anuluj keeps the row…” red, but as a 30 s click timeout. Meta-check: the removal unmounts the dialog, so the spec does catch it, without an assertion message (F6, follow-up #8); restored |
| Breaks of the three review fixes | each new case red, then restored |
| SSRF probe (own local stub, redirect on hop 2) | 13 forms (decimal, octal, hex, `127.1`, `[::ffff:127.0.0.1]`, `[::ffff:7f00:1]`, `[::]`, `localhost.`, NAT64 …): all `BlockedAddressError`; the stub was never reached |
| Ports 3100–3103; Docker containers | free; none of mine running |

## 4. Next command

Visual gate for `portal-sources`: the `[visual]` row 4.6 (`.claude/skills/10x-autonomous-run/references/visual-gate.md`, visual port 3101, E2E-seeded root, light and dark, 1280 and 400 px).

## 5. Open

- `[visual]` 4.6: all states listed in plan row 4.6.
- `[reviewer] (CI at ship)` 1.6 (`ci-local.sh --log <ship sha> image`: `PASS: fetch exits 2 with the YOUTUBE_API_KEY message`, `ALL PASSED`) and 3.5 (`--log <ship sha> ops-check`: `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED`).
- `[human]` checklist:
  - 3.6: decide whether to put the key in `portal.env`.
  - 3.7: if yes, add the key and restart the portal.
  - 3.8: reinstall `deploy/`.
  - 4.7: accept the DESIGN-GAP copy (`change.md` DESIGN-GAP 10), the route `/sources` and the label „Źródła”.
  - 4.8: accept that a removed source's items still go to the digest.
  - 4.9: accept the PRD reading of the one-time switch.
  - 4.10: after the deploy, add and remove one blog in production.
- Deferred, in `follow-ups/review-fixes.md`:
  - #7 stale-lock race in `withSourcesLock`.
  - #8 E2E dialog assertion.
  - #9 extra reserved ranges in `isBlockedAddress`.
  - #10 `invalid_entry` mapping in `addSource`.
  - #11 portal seams: `logEvent` dedup, `not_listed` revalidate, focus, `source-row.tsx` icon import, duplicated list mapping.
  - Items 1–6 as before (#3 collector-side SSRF).

## 6. Autonomous decisions

- **F1 rated CRITICAL** (it would have failed the CI gate at ship) and fixed in the slice, not deferred. Would change: nothing; a red `image` job blocks the merge.
- **F3 fixed rather than deferred**: it is the step's HARD rule (no silent fallback), and the fix is one function. Would change: a server where `data/` is legitimately unreadable to some reader (none is: the portal mounts it read-write, the engine owns it).
- **F5 stale-lock race deferred**: it needs a crashed writer plus two concurrent writers, and there are only the owner's portal and CLI. Would change: a third writer or any lost-edit report.
- **F6 not CRITICAL**: the spec does go red on its break, only as a timeout. Would change: a break the spec survives.
- **F8 `invalid_entry` → refused accepted**: it is the user's entry failing the schema; a broken store stays `failed`. Would change: a refusal for an entry `classifySource` accepted.
- **Row 3.4 ticked** with the CLI echo of the typed input left as the plan's kept line shape (follow-up #6). Would change: the CLI output going to a shared log.
- **`install-ops.test.sh` not re-run after the fixes**: they touch nothing under `deploy/`. Would change: any `deploy/` edit.

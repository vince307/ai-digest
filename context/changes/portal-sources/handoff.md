# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-tdd portal-sources phase 1` step of run `2026-11-15-obsfix4-s04-s06-s05`. Phase 1 (store resolver,
seed-on-write, backup compatibility) is implemented test-first and committed (`5bd3414`); rows 1.1-1.4 ticked. The one
thing the next agent must not get wrong: **`add-source` still writes `data/sources.yaml` through its own inline code;
Phase 2 replaces that body with the shared `addSource`/`removeSource` + lock, and the snapshot name stays `sources.yaml`
(`deploy/home/ai-digest-pull.sh` / `deploy/systemd/ai-digest-run.sh` byte-identical to `c538ca8`, verified).**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | change identity, research, plan, plan review, handoff, `5bd3414` (Phase 1) + this handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 27 (rows 1.5, 1.6 are [reviewer]; Phases 2-5 untouched) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/paths.ts` | `sourcesStorePath`, `sourcesSeedPath`, `resolveSources(root) -> {path, store}` (data wins when it exists, never creates) |
| `src/core/run-fetch.ts`, `src/core/status/dashboard.ts`, `src/core/status/items.ts` | read `resolveSources(root).path` |
| `src/core/run-add-source.ts` | reads effective file, writes `data/sources.yaml` (mkdir on write only), root file never written |
| `src/core/run-backup.ts` | copies effective file as `sources.yaml`, `meta` gains `sources_store=data\|root` |
| tests | `paths.test.ts` (`resolveSources`), `run-add-source.test.ts` (`runAddSource: store`), `run-fetch.test.ts`, `status/dashboard.test.ts`, `status/items.test.ts`, `run-backup.test.ts` (3 cases), `deploy/home/ai-digest-pull.test.ts`, `deploy/systemd/ai-digest-run.test.ts` (use real `runBackup` output) |
| `sources.yaml` | header comment: dev/test list and seed |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubbed `resolveSources` returning the root file) | `AssertionError: expected { …(2) } to deeply equal { …(2) }` (paths, "prefers the data store"); `expected '# root seed\n' to be 'youtube: []\nblogs: []\n# data store\n'` (pull and wrapper cases); `expected 'youtube:\n  - handle: "@someone"…' to be '…"@stored"…'` (backup); `expected '# top comment…' to contain '"@newguy"'` (add-source on a data store); dashboard `expected { state: 'ok' … } to deeply equal { state: 'unavailable' … }` (observed) |
| GREEN | 14 touched files, 383 tests pass (observed) |
| Deliberate break 1: backup copies root file | 4 red: backup data-store content, no-root-file case, pull case, wrapper case. Meta-check: proves the effective copy, not just a file named `sources.yaml` (observed, restored) |
| Deliberate break 2: resolver falls back when the data file does not parse (YAML syntax) | red: dashboard and items "invalid data" cases. The fetch case is schema-invalid, not syntax-invalid, so this variant did not turn it red (reported, not ticked as covering fetch; fetch is covered by the resolver choice itself) (observed, restored) |
| Deliberate break 3: add-source writes the root file | 9 red (store cases and every add success) (observed, restored) |
| `git diff --exit-code c538ca8 -- deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh` | exit 0 (observed) |
| `pnpm lint && pnpm format:check` | OK (one unused `join` import fixed) |
| `pnpm exec next typegen && tsc --noEmit` | OK |
| `vitest run` (sandbox disabled) | baseline + 0 files / + 15 tests: 90 files / 2018 (observed) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` (observed) |
| e2e | skipped: plan says `Full e2e in phase gate: no` |
| Lessons file | absent |

## 4. Next command

`/10x-tdd portal-sources phase 2` (Phase 2, `Driver: tdd`)

## 5. Open

- Phases 2-5 as in the plan (2 tdd e2e no; 3 tdd e2e yes with the split point after §1; 4 impl; 5 e2e).
- Rows 1.5 / 1.6 are [reviewer] (grep for hand-joined `sources.yaml` outside `paths.ts`; image log at ship).
- Remaining hand-joined `"sources.yaml"` in `src`: none in code (`rg -n 'join\(.*"sources.yaml"' src` hits only fixtures/tests); `runAddSource` messages mention the name only as text.
- [human] rows 3.6-3.8, 4.7-4.10 unchanged.

## 6. Autonomous decisions

- **Manual gate, unrelated-dirty-paths and commit-message prompts**: committed the planned set only, took the proposed
  subject (Polish, `test(portal-sources): … (p1)`), stopped after the phase. Would change: none.
- **Script compatibility tests build the snapshot from the real `runBackup`** (importing it into the deploy test files)
  rather than a hand-listed tar, so they follow the engine's real output. Would change: a harness that cannot import `src/core`.
- **Break 2 used a YAML-syntax fallback**; fetch's schema-invalid case stays covered by the no-fallback assertion rather than that break.
- **change.md status set to `implementing`** per the skill setup.

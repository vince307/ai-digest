# Handoff — `video-transcripts` (slice S-03)

Written by the Phase 4 step (`/10x-tdd video-transcripts phase 4`, run `2026-11-10-s03-s04`). Phases 1-4 are committed green; Phase 5 remains. Do not miss: `runTranscripts` is wired in `cli.ts` and `package.json` (`pnpm run transcripts [<video-id>]`); Phase 5 documents it, adds follow-ups, runs the live checks and the seam sweep.

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | Phase 1 `1c1be31`, Phase 2 `eaa201c`, Phase 3 `9515408`, Phase 4 `bc91c10` `feat(video-transcripts): komenda transcripts (p4)`, plus docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | see `grep -c '^- \[ \]' plan.md` (Phase 5 rows plus manual rows 1.5, 2.5, 3.5, 4.5 [reviewer]) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/transcripts/chain.ts` (new) | `runChain` (primary, then fallback when not ok), merge by rank `ok > unavailable = age_restricted > blocked > no_captions > error`, detail `primary: …; fallback: …` via `sanitizeDetail`; a throwing mechanism becomes `error` |
| `src/core/run-transcripts.ts` (new) | `runTranscripts`, `RunTranscriptsDeps`, `defaultRunTranscriptsDeps`; batch and single-id modes, 3-blocked stop, exit 0/1/2 |
| `src/core/fatal.ts` (new) | `fatalLine` (`scrubUserinfo`, no cap) |
| `src/core/cli.ts`, `package.json` | `transcripts` command and script; rejection handler prints `fatalLine(err)` |
| tests | `run-transcripts.test.ts` (chain, batch, single id, entry point under tsx), `fatal.test.ts` |
| `scripts/prod-deploy.test.ts` | flake fix (test only), see §6 |
| `plan.md`, `handoff.md` | rows 4.1-4.4 and 4.6 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| RED (stubs: `runTranscripts` returns 99, `fatalLine` returns "") `vitest run src/core/run-transcripts.test.ts src/core/fatal.test.ts` | 26 failed; first assertions: `AssertionError: expected 99 to be +0`, `expected [] to deeply equal [ { id: 'vid00000001', lang: 'de' } ]`, `expected '' to contain 'http://***@100.64.1.2:8888'` |
| GREEN same command (sandbox disabled, tsx child) | 2 files, 26 tests passed |
| Break (a) `no_captions`/`error` ranks swapped | merge case `error + no_captions` red. Restored |
| Break (b) streak stop disabled | the `stops after 3 blocked` case red. Restored |
| Break (c) single-id refetches an `ok` row | `an ok row is served from the store without calling a mechanism` red (no mechanism call asserted, not just the store guard). Restored |
| Break (d) `cli.ts` prints `err.message` | `fatal.test.ts` stays green; `rg -c fatalLine src/core/cli.ts` drops from 2 to 1 (import only), i.e. the wiring is proven by the grep. Restored (count 2) |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 28 files, 523 tests passed, 5 consecutive full runs green (baseline 24 files / 461 tests: +4 files, +62 tests incl. Phases 1-3 +36 and Phase 4 +26) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no` |
| External identifiers | none committed (test ids `vid0000000N`) |
| Local DB | `data/` never touched (temporary roots only) |

## 4. Next command

`/10x-implement video-transcripts phase 5`

## 5. Open

- `[reviewer]` rows 1.5, 2.5, 3.5, 4.5.
- Phase 5 (docs, follow-ups, live check, seam sweep, `[human]` rows) unchanged.
- Single-id mode: status line to `err`, text to `out`; a video not accepted/unknown prints `<id>: not an accepted video in the database` and exits 2. Zero waiting prints the header then `No videos waiting for a transcript`.
- The proxy `warning` (proxy set without `NODE_USE_ENV_PROXY`) is written to `err` by `transcripts`; its text still says `probe-transcripts:` (reused from `proxyReportFromEnv`).
- No DESIGN-GAP.

## 6. Autonomous decisions

- **Manual confirmation gate, commit message, unrelated dirty paths, next-phase question**: decided in place; planned set only; stop after this phase. Would change: an interactive session.
- **Mixed-phase question**: not triggered; `Driver: tdd` kept, no redirect (no implementation existed).
- **RED shape**: stubs with wrong values first (`runTranscripts` returned 99, `fatalLine` ""; a first `throw` stub was replaced so the quote is an assertion).
- **Fallback language**: base of `audio_language` (lowercased), else primary's `language`, else null (`.*-orig`).
- **Merged non-ok language**: winner's, else the other's. Merged detail is stored for fallback-ok rows too.
- **Batch stop**: prints `stopped: …` then the summary line, exit 1. Mechanism exceptions are caught in `chain.ts` (status `error`).
- **[orchestrator] prod-deploy test flake (row 4.6)**: cause = `run()` gave every case `PROD_DEPLOY_TIMEOUT=2` with `PROD_DEPLOY_POLL=0`; the script deadline counts whole `SECONDS`, so a case that must succeed can time out on a loaded machine before the stub reaches its later answer files (plus vitest's 5 s default per test around a `spawnSync`). Not reproduced in the file alone under 16 busy loops (17/17), so confirmed by reading the script/test, not by a repro. Fix in the test only: default timeout 60, `TIMEOUT_2S` passed only by the three cases that end by timing out (`ignores runs of other shas`, `skipped deploy job`, `no new run appears in time`), `spawnSync` timeout 55 s, `vi.setConfig({ testTimeout: 60_000 })`. `scripts/prod-deploy.sh` untouched. Proof: 5 consecutive full suites green after the fix (28 files, 523 tests).
- **Progress SHAs** recorded in a follow-up docs commit (no amend allowed).

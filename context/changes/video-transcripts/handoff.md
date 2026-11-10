# Handoff — `video-transcripts` (slice S-03)

Written by the Phase 3 step (`/10x-tdd video-transcripts phase 3`, run `2026-11-10-s03-s04`). Phases 1-3 are committed green; Phases 4-5 remain. Do not miss: `fetchPrimary` / `fetchFallback` return `MechanismResult` (`TranscriptAttempt & { ms }`) and never throw; Phase 4 merges them (plan "Chain merge") and calls `scrubUserinfo` (in `types.ts`, no cap) for the CLI error handler.

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | Phase 1 `1c1be31`, Phase 2 `eaa201c`, Phase 3 `9515408` `feat(video-transcripts): fetchery transkryptów na wnętrzu probe (p3)`, plus docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 20 of 32 (`grep -c '^- \[ \]' plan.md`), incl. manual rows 1.5, 2.5, 3.5 [reviewer] |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/transcripts/text.ts` (new) | `formatTimestamp`, `pickTrack`, `parseVtt` (-> `{ start, text }[]`), `renderLines`, `CaptionTrack` |
| `src/core/transcripts/primary.ts` | `Observation` gained `tracks` (InnerTube), `watchTracks` (inline player response), `lastTimedtext`; `classify` returns `TranscriptStatus` (age gate first); `fetchPrimary`; `probePrimary` maps `age_restricted` -> `blocked`, output unchanged |
| `src/core/transcripts/fallback.ts` | shared `ytDlpArgs`, `classifyFailure` (age before bot wall, `signal`), `fetchFallback`; `YtDlpOutcome.signal`; probe unchanged in output |
| `src/core/transcripts/types.ts` | `scrubUserinfo`, `MechanismResult` |
| tests | `text.test.ts` (new), `describe("fetchPrimary")` in `primary.test.ts`, `describe("fetchFallback")` in `fallback.test.ts`; `doc-shaped-samples.ts` gained `ageGatePlayer`, `STDERR_AGE_GATE`, `classicTimedtext`, `rollingVtt` (labelled doc-shaped, unobserved) |
| `plan.md`, `handoff.md` | rows 3.1-3.4 ticked with sha |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests + samples + export stubs returning wrong values) `vitest run src/core/transcripts src/core/run-probe-transcripts.test.ts` | 20 failed; first assertions: `AssertionError: expected 'error' to be 'ok'` (fetchFallback recorded VTT, fetchPrimary recorded pl), `AssertionError: expected 'error' to be 'age_restricted'` (fallback), `expected +0 to be 2` (two-call track choice), `expected undefined to be '[00:01] alfa beta\n…'`; proxy and probe-runner tests passed |
| GREEN same command | 5 files, 66 tests passed; `git diff main` on primary/fallback tests shows only added lines (0 removed) |
| Break (a) all offsets as ms | only the classic `<text start>` case red; srv3 recorded case green (the format decides, not magnitude). Restored |
| Break (b) drop equal-to-previous in `parseVtt` | rolling-VTT cases red (text.test and fetchFallback). Restored |
| Break (c) bot wall tested before the age gate (both mechanisms) | both `age_restricted` cases red; every probe case stayed green (meta-check: the probe mapping hides the new class). Restored |
| Break (d) drop `signal` | the P6 case red. Restored |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 26 files, 497 tests passed (baseline 24 files / 461 tests: +2 files, +36 tests incl. Phases 1-2). First full run showed 1 failed test in 1 file (107 s run, not identified, not reproduced: the second full run was green; same flake as noted after Phase 2, probably a timing case under load) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no` |
| External identifiers | none committed (samples use `sampleVid_1`/`sample`, recorded ids pre-existing) |
| Local DB | `data/` never touched |

## 4. Next command

`/10x-tdd video-transcripts phase 4`

## 5. Open

- `[reviewer]` rows 1.5, 2.5, 3.5 (age-gate sample doc-shaped and unobserved; no recording edited; probe `summary mechanism=` format untouched).
- Phase 4 (`transcripts` command, chain merge, 3-in-a-row `blocked` stop, `scrubUserinfo` in `cli.ts`), Phase 5 (docs, live checks, `[human]` rows) unchanged.
- Recorded VTTs are scrubbed (all lines `[scrubbed]`), so the dedup is proven on the doc-shaped rolling VTT; the manual en recording only checks stamps/cleanliness (identical scrubbed lines collapse by the plan's rule). Real repeated identical captions in manual VTTs would also be dropped: accepted per plan.
- `fetchPrimary` language on `ok` without observed tracks = segments' `lang`, `trackKind` absent.
- Flaky full-suite failure seen twice (Phases 2, 3); identify the file if it recurs.
- No DESIGN-GAP.

## 6. Autonomous decisions

- **Manual confirmation gate, commit message, unrelated dirty paths, next-phase question**: decided in place; planned set only; stop after this phase. Would change: an interactive session.
- **Mixed-phase question**: not triggered; `Driver: tdd` kept. No driver redirect (no implementation existed).
- **RED shape**: export stubs with wrong values added first so the quoted RED is assertion failures. Stubs were replaced by the real code.
- **New imports in the two existing test files added as separate import lines** so `git diff main` shows only additions (plan criterion); duplicates of the module path are accepted by lint.
- **`pickTrack` returns the track object**, `parseVtt` returns `{ start, text }[]` (rendered by `renderLines`), a slight widening of the plan's helper contract.
- **Probe-side `watchTracks` kept separate from `trackLanguages`** so the probe's `languages seen:` detail is byte-identical.
- **Library calls in tests counted by timedtext URLs** (one per call) rather than player POSTs.
- **Progress SHAs** recorded in a follow-up docs commit (no amend allowed).

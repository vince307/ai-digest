# Handoff — `video-transcripts` (slice S-03)

Written by the Phase 2 step (`/10x-tdd video-transcripts phase 2`, run `2026-11-10-s03-s04`). Phases 1-2 are committed green; Phases 3-5 remain. Do not miss: `fetchPrimary` always makes its first library call **without** `lang` and reads tracks from both the player answer and the watch page (plan "Track choice", "Tracks on both library paths"); the probe stays unchanged.

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | Phase 1 `1c1be31`, Phase 2 `eaa201c` `feat(video-transcripts): język audio zapisywany przy zbieraniu (p2)`, plus docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 24 of 32 (`grep -c '^- \[ \]' plan.md`), incl. manual rows 1.5, 2.5 [reviewer] |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/youtube/client.ts` | `lookupLengths` replaced by `lookupVideos` returning `Map<string, VideoFacts>` (`{ length, audioLanguage }`); `videosSchema` reads optional `snippet.defaultAudioLanguage` (blank -> null) |
| `src/core/collect.ts`, `src/core/db/items.ts` | `NewItem.audioLanguage`; `resolvePending(id, durationSec, audioLanguage, status)`; both write `items.audio_language` |
| `src/core/youtube/doc-shaped-samples.ts` | `SampleLength` gained `audioLanguage`, `defaultLanguage` (builder emits only recorded-shape fields) |
| tests | `client.test.ts` (new case: language mapping, `defaultLanguage` not read), `client.recorded.test.ts` (recorded `pl`), `collect.test.ts` (`describe("collect: audio language")`), `db.test.ts` (item store: insert/resolve), `transcripts.test.ts` builder |
| `plan.md`, `handoff.md` | rows 2.1-2.4 ticked |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests only) `vitest run src/core/youtube src/core/collect.test.ts src/core/db` | 13 failed: `AssertionError: expected { nolang: null, ok: null, short: null } to deeply equal { ok: 'de', short: 'en', nolang: null }` (collect); `AssertionError: expected [ …(2) ] to deeply equal [ { id: 'a', …(1) }, …(1) ]` (insertItem language); the rest `TypeError: api.lookupVideos is not a function` (renamed method, no stub: the assertion failures above are the quoted RED) |
| GREEN same command | 6 files, 95 tests passed |
| Break (a) `resolvePending` caller passes `null` | only "pending item resolved later" red; fresh-item case stayed green (meta-check: both write paths proven separately). Restored |
| Break (b) read `defaultLanguage` instead of `defaultAudioLanguage` | client doc-shaped case red (and both collect cases, which use the builder with the same field); recorded case alone cannot tell (both `pl`). Restored |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` | 25 files, 477 tests passed (baseline 24 files / 461 tests: +1 file from Phase 1, +16 tests in total, Phase 2 alone +4). One full run showed 1 unidentified failure (not reproduced: next full run green; probably a timing case under load); watch it |
| `pnpm build` | OK |
| `rg -n lookupLengths src` | nothing |
| E2E | skipped: `Full e2e in phase gate: no` |
| Local DB reset | not needed; `data/` never touched |

## 4. Next command

`/10x-tdd video-transcripts phase 3`

## 5. Open

- `[reviewer]` row 1.5 and row 2.5 (`client.recorded.test.ts` still reads the scrubbed `videos.json`; the recorded case now also asserts `audioLanguage` equals the recording's `pl`).
- Phase 3 (fetchers; cut point in plan `## Known risks`), 4 (`transcripts` command), 5 (docs, live checks, `[human]` rows 5.10-5.12) unchanged.
- `waitingVideos` reads `items.audio_language`, now written by collect.
- Flaky full-suite failure seen once (see §3); if it recurs, identify the file.
- No DESIGN-GAP.

## 6. Autonomous decisions

- **Manual confirmation gate, commit message, unrelated dirty paths, next-phase question**: decided in place; planned set only; stop after this phase. Would change: an interactive session.
- **Mixed-phase question**: not triggered; `Driver: tdd` kept.
- **RED shape**: the rename `lookupLengths` -> `lookupVideos` makes part of RED a `TypeError`; assertion failures quoted from the collect and db cases. No stub added. Would change: a stricter reading of "first run must be an assertion".
- **Builder `doc-shaped-samples.ts` and `transcripts.test.ts` edited**: builder needs the new fields; `NewItem` gained a required field. Rejected: optional `audioLanguage` (plan says `string | null`).
- **Progress SHAs** recorded in a follow-up docs commit (no amend allowed).

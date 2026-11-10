# Handoff — `video-transcripts` (slice S-03)

Written by the plan step (`/10x-plan video-transcripts`, run `2026-11-10-s03-s04`). `plan.md` has 5 phases (tdd ×4, impl ×1), migration `0002_transcripts.sql` in Phase 1, no product code yet. Do not miss: the probe (`probePrimary`, `probeFallback`, `vttText`, its output) must stay unchanged; Phase 3 proves it by leaving the probe test cases unedited.

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | 3 on the branch (`6fd4d33` identity, `9fd3b0c` research, this step `docs(video-transcripts): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 32 of 32 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/video-transcripts/plan.md` | Full plan: 5 phases with `Driver:` lines, Critical Implementation Details, `## Autonomous decisions`, `## Progress` |
| `context/changes/video-transcripts/plan-brief.md` | Two-page brief with the decision table |
| `context/changes/video-transcripts/change.md` | Frontmatter `status: planned`, `updated: 2026-11-10` |
| `context/foundation/roadmap.md` | S-03 `Status: planning` in `## At a glance` and the `### S-03` body |
| `context/changes/video-transcripts/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-transcripts` |
| `grep -c "^Driver: " plan.md` | 5 (one per phase body) |
| Success Criteria ↔ Progress | 1:1 per phase (P1 4+1, P2 4+1, P3 4+1, P4 4+1, P5 5+7) |
| `metadata-guard.mjs mark-planned` | `{"changed":true}` |
| Cited CI lines | `Test Files … 24 passed (24)` in `.ci-local/f7d0d47…/gate.log`; `PASS: probe-transcripts offline: 8 error rows, exit 1` and `ALL PASSED` in `.ci-local/f7d0d47…/image.log` (read in this step) |
| Local gate (lint, typecheck, Vitest, build) | not run: docs-only step, no code changed. Baseline from the contract, unverified here: `f7d0d47` lint OK; typecheck OK; unit 24 files / 461 tests; build OK |

## 4. Next command

`/10x-plan-review video-transcripts`

## 5. Open

- Phases and drivers: 1 schema + store (tdd, migration `0002`, populated-table proof), 2 language at collect (tdd), 3 production fetchers (tdd), 4 `transcripts` command (tdd), 5 docs + follow-ups + live check + seam sweep (impl). `Full e2e in phase gate: no` everywhere (E2E off).
- `[human]` rows (Phase 5): 5.10 YouTube Terms accepted as personal risk, record in PRD via `/10x-prd`; 5.11 SQLite table instead of `data/transcripts/` files and the 48 h `no_captions` retry; 5.12 the author's first real run on `data/`.
- `[reviewer]` live rows 5.6/5.7 need network and Docker (sandbox disabled) and a read-only copy of `data/ai-digest.db` in a temporary `AI_DIGEST_ROOT`; never write `data/`.
- Unverified, carried into follow-ups by Phase 5: age-gate wording (doc-shaped sample in `src/core/transcripts/doc-shaped-samples.ts`), `yt-dlp --sub-langs ".*-orig"` for an unknown language.
- Plan-review may want to look at Phase 3's size (track choice, timestamps, de-dup, age gate, P6 in one phase) — kept whole as pure logic on fixtures.
- No DESIGN-GAP (no UI).

## 6. Autonomous decisions

- **No interview** (the skill's complexity confirmation and question rounds): research answered the codebase questions; every product choice is decided in `plan.md` `## Autonomous decisions` with reversal conditions. Would change: an interactive session.
- **Adopted all research recommendations** (SQLite table, six statuses + `attempts`, 48 h window, `defaultAudioLanguage`, timestamped text, `transcripts` command, ToS non-blocking). Would change: plan-review finding a recommendation unsound.
- **Added beyond research:** `ok` rows never overwritten; single-id on an `ok` row prints stored text without network; 3 consecutive `blocked` stop the batch (test-plan risk #4); `foreign_keys = ON` set explicitly; `lookupLengths` renamed `lookupVideos`; probe keeps `vttText` un-deduplicated and maps `age_restricted` → `blocked`. Would change: plan-review or S-07/S-08 owning run-level stopping.
- **Fallback on every non-`ok` primary** and merge order `ok > unavailable = age_restricted > blocked > no_captions > error`. Would change: live 429s from the extra yt-dlp calls.
- **No decision against the PRD's literal text**; deviations from the working plan (§ 2 storage, § 7 command name) recorded, storage with a `[human]` row; ToS as a `[human]` row per the step prompt.
- **Five phases**, as research proposed; the step prompt allowed 5–6. Would change: plan-review splitting Phase 3.
- **Roadmap `planning` committed with the plan** (contract over the skill's "leave uncommitted").

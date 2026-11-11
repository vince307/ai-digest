# Handoff — `failed-item-retries` (slice S-08)

Written by the `/10x-tdd failed-item-retries phase 4` step of autonomous run `2026-11-11-s05-s08-s06`. All four phases are
done and committed (`dd81c5a`, `a47abc2`, `6252f96`, `bd31a03`); `change.md` status is `implemented`. Next: impl-review.

## 1. State

| | |
|---|---|
| Branch | `feat/failed-item-retries`, cut from `main` at `57c75ca` |
| Commits | phases 1-4 `dd81c5a`, `a47abc2`, `6252f96`, `bd31a03` (plus docs commits for handoff and sha suffixes) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | 8 (`grep -c '^- \[ \]' plan.md`): 2.5, 3.5, 4.9, 4.10 `[reviewer]`; 4.11, 4.12, 4.13 `[human]`; plus 1 earlier reviewer row |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/digests.ts` | `candidates` joins `summary_failures` and selects `t.attempts`/`f.attempts`; `eligible` lists `blocked`/`error` at `>= ATTEMPT_LIMIT` and an `ok` transcript with summary failures `>= ATTEMPT_LIMIT` as ready `no_transcript`; `DigestEntry.summaryFailed` from `weekEntries` |
| `src/core/digest/render.ts` | `SUMMARY_FAILED = " — nie udało się streścić"` appended to the `no_transcript` line when `summaryFailed` |
| `src/core/db/digests.test.ts`, `digest/render.test.ts`, `run-build-digest.test.ts` | new `describe("exhausted failures")` blocks (5 + 1 + 3 cases); fixtures gain `summaryFailed` |
| `AGENTS.md` | transcripts / summarise / build-digest lines and Project Structure (0005, `summary_failures`, `attempts.ts`) |
| `context/archive/*/follow-ups/review-fixes.md` (4 files) | 8 `Closed by failed-item-retries (S-08), phase 4` lines (observability #5, #23; transcripts #1, #10; verdict-summary #4, #8 save half; markdown #3, #4 S-08 half) |
| `follow-ups/review-fixes.md` (this change) | 5 items with `Trigger:` plus carried items with reasons |

## 3. Verification

| Command | Result |
|---|---|
| RED (tests only, sandbox off) | 8 assertion failures in the new cases, e.g. `expected [] to deeply equal [ { id: 't1', …(1) } ]` (digests), `expected 'build-digest: week=2026-W46 file=dige…' to contain 'no_transcript=1'` (build), `expected '# AI Digest — tydzień 46 (5 listopada…' to contain '## ⚠️ Bez transkryptu\n\n- [Tytuł f1]…'` (render) |
| GREEN | the three files: 52 passed |
| Break a: `tAttempts > ATTEMPT_LIMIT` in `eligible` | red, 4 failed (limit-boundary and entries cases); restored |
| Break b: drop the `NOT EXISTS digest_items` guard | red, 16 failed (L1-L3, once-only, entries); restored. Meta-check: "once" rests on membership, not on the predicate |
| Break c: suffix on every `no_transcript` entry | red, 3 failed (render golden, suffix case, transcript-failure line); restored |
| Break d: `summary_failures` renamed in `AGENTS.md` | `rg summary_failures AGENTS.md` printed nothing; restored (2 lines). Meta-check: the `0005\|summary_failures` pattern alone still matches via `0005`, so the table name was checked separately |
| Seam sweep | one `ATTEMPT_LIMIT =` (`src/core/db/attempts.ts`); no `held until S-08`/`retried forever`; `rg -c "Closed by failed-item-retries" context/archive` = 8; new follow-ups 5 `Trigger:` lines; `db.test.ts` `toBe(4)` hits are the legitimate "migrated from v4" setup and `migrate` return value (previous version), not a final `user_version` assertion |
| `validate-rule-files.sh` | PASS (13 files, missing 0) |
| `pnpm lint`; typegen + `tsc --noEmit` | OK; OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | 38 files (baseline 38, +0); 749 tests passed (phase 3 end 739, +10) |
| `pnpm build` | OK |
| E2E | skipped: `Full e2e in phase gate: no`, E2E=off |
| Live check (copy of `data/ai-digest.db`, user_version 3 so 0004+0005 applied; root `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/b4c467a0-db15-4bbb-a9d7-521890d5d0cf/scratchpad/s08-live`) | seeded 9 of 11 never-tried accepted videos `blocked` attempts 3. `transcripts`: `transcripts: 2 videos waiting exhausted=9 proxy=none`, 2 `ok`, summary `… exhausted=9`, exit 0. Seeded `summary_failures` 3 for the 6 `ok` transcripts. `summarise`: `summarise: 0 videos waiting no_transcript=9 exhausted=6`, `No videos waiting for a summary`, exit 0, no call. `summarise tc8GNdrhozA`: 1 real call (verdict skim, cost_usd 0.10), exit 0, failure rows 6 to 5. `build-digest` #1: `added=15 listed=15 watch=0 skim=1 skip=0 no_transcript=14 held=0`; #2: `added=0 listed=15`. „Bez transkryptu” has 14 lines, 5 with „ — nie udało się streścić”, 9 plain. `data/ai-digest.db` mtime 1794351681 before and after; repo `digest/` absent |

## 4. Next command

`/10x-impl-review failed-item-retries`

## 5. Open

- `[reviewer]` rows 2.5, 3.5, 4.9 (live check quotes are in §3), 4.10 (CI at ship). `[human]` rows 4.11 (limit 3), 4.12 (429 stop, never counted), 4.13 (digest wording).
- The temp dir above (`.../scratchpad/s08-live`) is left for the maintainer to delete; `rm -rf` was refused by the permission layer.
- `context/foundation/roadmap.md` not edited (owned by its skill; the orchestrator or ship step marks S-08).
- Risks O1, O2 and follow-ups as in `plan.md` `## Known risks` and the new `follow-ups/review-fixes.md`.
- `save` throwing inside `summariseOne` and the `skipped reason` path record nothing (follow-up 5).

## 6. Autonomous decisions

1. **Mixed phase**: TDD the digest part, docs, follow-ups, sweep and live check inline; driver stays `tdd`.
2. **Manual gate, commit message, dirty paths, next-phase prompts** decided in place: planned set only, proposed message, stop after Phase 4.
3. **`summaryFailed` is a required `DigestEntry` field** (fixtures updated), computed `s.item_id IS NULL AND f.attempts >= ATTEMPT_LIMIT`. Would change: S-06 needing it optional.
4. **Live check on the scratchpad path**, not `/private/tmp/claude-501/s08-live` (the first attempt with `rm -rf` was denied). Real calls: 1 summarise (of ≤ 2), plus 2 real transcript fetches.
5. **Sweep `toBe(4)` hits accepted** as legitimate (see §3). Would change: a reviewer wanting them rewritten.

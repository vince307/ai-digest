# Handoff — `video-transcripts` (slice S-03)

Written by the Phase 5 step (`/10x-implement video-transcripts phase 5`, run `2026-11-10-s03-s04`). All five phases are committed; `change.md` is `implemented`. Do not miss: row 5.2 failed for a reason outside this slice (see §5), and the live check found that `audio_language` NULL yields wrong-language tracks (follow-up 6).

## 1. State

| | |
|---|---|
| Branch | `feat/video-transcripts`, cut from `main` at `f7d0d4753d79bf33daaf26a84e841912da4dc695` |
| Commits | P1 `1c1be31`, P2 `eaa201c`, P3 `9515408`, P4 `bc91c10`, P5 in the commit after `18f20f1` (`git log --oneline -3`), plus docs commits |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implemented` |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`: 1.5, 2.5, 3.5, 4.5, 5.2, 5.6-5.12 |
| Working tree | clean after the phase commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `AGENTS.md` | `pnpm run transcripts [<videoId>]` command and the Project Structure line (`run-transcripts.ts`, `fatal.ts`, fetchers, `db/transcripts.ts`) |
| `context/changes/video-transcripts/follow-ups/review-fixes.md` (new) | 8 follow-ups, each with `Trigger:` |
| `plan.md`, `change.md`, `handoff.md` | rows 5.1, 5.3, 5.4, 5.5 ticked; status `implemented` |

## 3. Verification

| Command | Result |
|---|---|
| Seam sweep | `rg lookupLengths src AGENTS.md`: nothing. `rg -c "pnpm run transcripts" AGENTS.md`: 1. `sanitizeDetail`, `scrubUserinfo`, `defaultRunYtDlp`: one definition each. `spawn("yt-dlp"`: one call (`fallback.ts`). No "probe-only" comment left. 8 `Trigger:` lines |
| `validate-rule-files.sh` | FAIL: `MISSING: context/foundation/test-stack.md (asserted in context/runs/2026-11-10-s03-s04/agent-contract.md)`; only miss (104 paths). Not caused by this slice (the contract's E2E section names the file; E2E is off). Row 5.2 left unticked |
| Scope `git diff main --stat` | only `src/core/**`, `package.json`, `AGENTS.md`, change dir, plus `scripts/prod-deploy.test.ts` (the orchestrator flake fix of row 4.6, outside the plan's list) |
| Break (command renamed `pnpm run transcript` in AGENTS.md, staged copy) | `rg -c "pnpm run transcripts"` printed nothing (0); restored with `git checkout -- AGENTS.md`, count 1. Meta-check: the pattern reads the command text, not just the file |
| `pnpm lint` / typegen + `tsc` / `pnpm build` | OK / OK / OK |
| `vitest run --passWithNoTests` | 28 files, 523 tests passed (baseline 24 files / 461 tests: +4 files, +62 tests; Phase 5 adds none) |
| E2E | skipped: `Full e2e in phase gate: no` |
| Live primary (rows 5.6), `AI_DIGEST_ROOT` = temp copy made with `sqlite3 -readonly .backup`; `data/ai-digest.db` mtime unchanged (1794016131 before and after); network from the Mac, home IP, `proxy=none` | `transcripts: 15 videos waiting`; summary `ok=15 no_captions=0 unavailable=0 age_restricted=0 blocked=0 error=0`; all `mechanism=primary`, `trackKind=asr`, `attempts=1`. Languages: en 9, ar 4 (`qIWB1yMsqRo`, `BlbxhsItZPg`, `YHKuUjicB3M`, `RYIV5E2Xq60`), bn 1 (`1v7ldJiyH-Y`), pl 1 (`ANeMTAvDlxs`, text starts `[00:00] Jeśl`). Text lines start `[mm:ss]` (checked on pl and en) |
| Language finding | The copy has `audio_language` NULL for all rows (collected before S-03). ar/bn are wrong for English-titled videos. After `UPDATE items SET audio_language='en'` on the copy and a rerun of `1v7ldJiyH-Y`: `status=ok lang=en chars=22816`, English text. Cause: `pickTrack` without audio language. Follow-up 6 |
| Live fallback (5.7): `yt-dlp` is absent on the Mac; used the image `ai-digest:local` (built with the AGENTS.md command, no `--platform` on a shared base), one-off `tsx` script calling `fetchFallback` (primary succeeds, so the batch never reaches the fallback) | `ANeMTAvDlxs` lang `pl`: `ok`, `lang=pl`, 23753 chars = primary's 23753 (ratio 1.0, within the ~1.5x target). `TFCDWrEBaFM` with lang null (`.*-orig`): `ok`, `lang=en`, 60191 chars = primary's. `1v7ldJiyH-Y` lang en: `blocked`, `HTTP Error 429` (transient rate limit after the batch; not retried) |
| External identifiers | none committed (ids appear only in handoff and follow-ups, taken from the maintainer's own database) |
| Local DB | `data/` never written; temp root in the scratchpad (`.../scratchpad/live`, not removed: `rm -rf` was denied, remove by hand) |

## 4. Next command

`/10x-impl-review video-transcripts`

## 5. Open

- `[reviewer]` rows 1.5, 2.5, 3.5, 4.5, 5.6, 5.7 (evidence in §3), 5.8, 5.9 (CI at ship).
- Row 5.2: `validate-rule-files.sh` FAIL on `context/foundation/test-stack.md` named by the run contract (ARTIFACT GAP, orchestrator: remove the E2E-section path or add the file; not touched here).
- `[human]` rows 5.10, 5.11, 5.12. Row 5.12 must first fix follow-up 6 (NULL `audio_language` gives wrong-language transcripts on `data/`).
- Follow-ups in `follow-ups/review-fixes.md`.
- No DESIGN-GAP.

## 6. Autonomous decisions

- **Exec mode, commit message, dirty paths, next-phase, epilogue**: implemented in this context; message proposed as is; planned set only; stopped after Phase 5. Would change: an interactive session.
- **Epilogue**: `status: implemented` set although rows 5.2 and the reviewer/human rows are open (step prompt). Would change: a maintainer wanting `implementing` until 5.2 is green.
- **Row 5.2 not ticked**: observed FAIL, cause outside the slice. Chosen over editing the contract. Would change: the orchestrator fixing the contract and re-running the script.
- **Fallback live proof**: through a one-off script inside the image rather than the `transcripts` command, because the chain never reaches the fallback while primary is ok and the command has no fallback-only mode. Rejected: adding a flag (out of scope). Would change: a plan wanting such a mode.
- **Language mismatch**: recorded as follow-up 6, not fixed (Phase 5 is docs and checks). Would change: impl-review treating it as blocking.
- **Commit**: one commit `docs(video-transcripts): dokumentacja, follow-upy i live check (p5)`.

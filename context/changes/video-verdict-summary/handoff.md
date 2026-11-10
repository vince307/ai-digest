# Handoff — `video-verdict-summary` (slice S-04)

Final state written by the ship step (`/10x-archive video-verdict-summary` + ship, run `2026-11-10-s03-s04`) before the push; the impl-review step wrote the rest. All five phases are reviewed. Four fixes landed in `cdd0114`, and `change.md` is `impl_reviewed` with `MERGE: CLEAR`. The PR body's owner section must carry four items from `reviews/impl-review.md` § "PR owner section": the image change, the release-age bypass, the `data/` incident and the leftover temp roots.

## 1. State

| | |
|---|---|
| Branch | `feat/video-verdict-summary`, cut from `main` at `d7feb423fef743a22620754bf9dcdf756c1af5cd` |
| Commits | `eed9e72` … `558cf3d` (phases 1–5 + docs), `cdd0114` (impl-review fixes), `58f9865` (impl review), then the ship step's row-5.6 split + this handoff, and `chore(archive): close video-verdict-summary` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-10-s03-s04/run-log.md |
| `change.md` status | `archived` (set by `/10x-archive` in the ship step) |
| `## Progress` rows remaining | at archive: 8 — 4.6 and 5.7 (`[reviewer]` CI at ship, ticked by the ship step from the `ci-local` logs), 5.8–5.13 (`[human]`, post-run checklist). Row 5.6 was split by the orchestrator's decision: verified part ticked (`58f9865`), the `data/` clause became `[human]` 5.13 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/video-verdict-summary/reviews/impl-review.md` | review report F1–F10, the PR owner section, `MERGE: CLEAR` |
| `src/core/paths.ts`, `paths.test.ts` | `resolveRoot` refuses a set but blank `AI_DIGEST_ROOT` (F1) |
| `src/core/summarise/input.ts`, `input.test.ts` | `neutralise` catches case, whitespace and attribute variants of the fence tag (F4) |
| `src/core/summarise/agent.ts`, `agent.test.ts` | `attempt` scrubs and caps the SDK error text (F6); the docblock moved back onto `createAgentSummariser`; the test deep-equals the schema and pins the exact option keys (F5) |
| `deploy/README.md` | image size line now 1,03 GB (F7) |
| `AGENTS.md` | `fetch` bullet: a blank `AI_DIGEST_ROOT` is refused (exit 2) |
| `context/changes/video-verdict-summary/plan.md` | Progress rows 1.5, 2.5, 3.6, 4.7 ticked; new `[human]` row 5.12 (release-age exclusion) |
| `context/changes/video-verdict-summary/follow-ups/review-fixes.md` | new #7 (remove `minimumReleaseAgeExclude`) and #8 (input/store hardening), both with `Trigger:` lines; 8 in total |
| `context/changes/video-verdict-summary/change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/video-verdict-summary` |
| `pnpm lint` / typegen + `tsc --noEmit` / `pnpm build` | OK / OK / OK, both before the fixes (`558cf3d`) and after them |
| `vitest run --passWithNoTests` | 33 files / 577 tests (baseline 28 / 527: +5 / +50; before the fixes 33 / 574, the review added +3 tests) |
| Break: keep `$schema` in `cliJsonSchema` | `agent.test.ts` red on `not.toHaveProperty("$schema")`, then restored. Re-runs the Phase 5 RED evidence; it proves the key is absent at the `query` boundary, not that the CLI accepts the schema (the live calls proved that) |
| Breaks: old fence regex / no `scrubUserinfo` / blank root allowed | each new case red (1 failed), then restored |
| Migration 0003 on data | backup of the v2 db (350 items, 15 transcripts) into `/tmp/claude-501/ir-s04-mig1`, then `AI_DIGEST_ROOT=<that> pnpm run summarise zzzzzzzzzzz`: exit 2, v2→3, items and transcripts hashes unchanged, `summaries` 0, `foreign_key_check` empty |
| `data/ai-digest.db` mtime | 1794351681, the same at the start and at the end of this step |
| `docker build --platform linux/amd64 -t ai-digest:ir-s04 .` + `scripts/image-smoke.sh ai-digest:ir-s04` | `ALL PASSED`, including `PASS: claude-agent-sdk binary 2.1.322`, `no claude on PATH`, `summarise loads…exit 0`, `summarise refuses ANTHROPIC_API_KEY`; 1.03 GB |
| `validate-rule-files.sh` | PASS (12 files, missing 0) |
| Live `summarise` | not run: Phase 5's `tuning.md` (4 calls) was enough |
| E2E | off (contract) |

## 4. Next command

none — shipped

## 5. Open

- **PR owner section** (from `reviews/impl-review.md`):
  - the production image change (SDK-bundled Claude 2.1.322 only);
  - `pnpm-workspace.yaml` `minimumReleaseAgeExclude` (row 5.12, follow-up #7);
  - the Phase 5 incident: `data/ai-digest.db` was written (migration 0002 plus 4 `transcripts` rows) and is not restored. The maintainer decides;
  - temp roots to delete by hand: `/tmp/claude-501/tune.Yxws`, `/tmp/claude-501/ir-s04-mig1`, and the image tag `ai-digest:ir-s04`.
- `[reviewer] (CI at ship)` rows. 4.6: `scripts/ci-local.sh --log <PR head sha> image` has `^PASS: claude-agent-sdk binary 2\.1\.322` and `ALL PASSED`, and no `npm i -g @anthropic-ai/claude-code`. 5.7: `… gate` has `Test Files .*passed` and no `failed`.
- 5.6 split: verified part ticked; the unmet "data/ untouched" part (F2) is `[human]` row 5.13.
- `[human]` 5.8 verdict quality (`tuning.md`), 5.9 the `CLAUDE_CODE_OAUTH_TOKEN` path (S-07), 5.10 retention, 5.11 the working-plan deviations, 5.12 the release-age exclusion, 5.13 keep or restore `data/ai-digest.db`.
- Carried risks: `apiKeySource` under the token is unobserved; the platform binary chosen at call time is unproven until S-07 (F6 of the plan review).
- Follow-ups: `follow-ups/review-fixes.md` #1–#8.

## 6. Autonomous decisions

- **Blank `AI_DIGEST_ROOT` refused (fixed), not just warned.** This reverses an S-01 test that pinned `"   "` → repo root. Why: fail-closed after a real incident, and the change is cheap. No caller sets it blank: the Dockerfile sets `/srv/ai-digest`, and in `.env` the variable has no effect. Would change: a deploy path that relies on a blank value.
- **Release-age exclusion kept with `[human]` row 5.12.** Rejected: falling back to `0.3.321`, which would re-open the Phase 4 smoke literal and the Phase 5 tuning. Why: the entries are exact-version, the package is first-party, and the bypass ends when the release ages (follow-up #7). Would change: the maintainer rejecting it at 5.12.
- **`MERGE: CLEAR` despite row 5.6.** The unmet part is a process breach: its cause is fixed (F1), and the data decision is the maintainer's (owner section). Would change: the orchestrator treating any unticked `[reviewer]` row as an unmet criterion, which gives BLOCKED.
- **Fixed inline (cheap):** F4, F5, F6, F7. **Deferred:** F8 → follow-up #8. **Accepted:** F9.
- **No live model call.** Why: `tuning.md` is enough evidence. Would change: a prompt edit in review.
- **The migration was proven via the CLI on a guarded copy** (an unknown id, so no model call), using absolute literal paths only. No CLI ran without `AI_DIGEST_ROOT` set to such a path. The blank-root guard was proven by a unit test, not by running the CLI with a blank root.
- **Two review subagents** were run, for plan drift and for safety and patterns, as the skill prescribes. Their findings were folded into F3–F9.
- **Triage was decided in place** (no AskUserQuestion), per the contract.
- **Ship step: archived with open `[human]` rows 5.8–5.13.** Chosen: `Continue archiving` (the archive prompt's recommended path for manual-only pending rows). Why: they are the maintainer's post-run checklist, listed in the PR's owner section, not a blocker; the `(CI at ship)` rows 4.6/5.7 are ticked from the CI logs after the push. Would change: the maintainer asking to hold the slice until a `[human]` row is decided.
- **Ship step: row 5.6 split** per the orchestrator's decision in `run-log.md` (verified part ticked at `58f9865`, the `data/` clause → `[human]` 5.13). Would change: the maintainer treating the incident as blocking (then revert the merge / hold).

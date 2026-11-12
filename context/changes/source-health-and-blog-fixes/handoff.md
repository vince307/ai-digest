# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-tdd phase 2` step of run `2026-11-12-source-health-fixes`: Phase 2 committed as 3409d8b (the
„⚠️ Źródła z błędami” digest section). The next agent must not get wrong: the `build-digest` summary line now ends
` posts=<n> sources_failing=<n>`; `RenderModel.sources` is required.

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes` |
| Commits | plan-review state, `63cc6a6` (Phase 1), `3409d8b` (feat, Phase 2) and the handoff commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` per orchestrator (not touched by this step) |
| `## Progress` rows remaining | 26 (rows 1.1-1.4 and 2.1-2.4 ticked; 2.5 is `[reviewer]`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/db/source-health.ts` | adds `FailingSource` and `failing(prev)` (listing rule, never-ok rule for `prev` null) |
| `src/core/db/digests.ts` | `previousBuiltAt(week)` = `max(built_at)` of weeks before |
| `src/core/digest/render.ts` | `RenderModel.sources`; last section „⚠️ Źródła z błędami” |
| `src/core/run-build-digest.ts` | reads `failing(previousBuiltAt(label))` in the build transaction, ` sources_failing=<n>` |
| tests | `source-health.test.ts` (4 `failing`), `digests.test.ts` (`previousBuiltAt`), `render.test.ts` (3), `run-build-digest.test.ts` (3, two build-line assertions moved), `compose.test.ts` call site only |

Sample: `## ⚠️ Źródła z błędami` then `- IndyDevDan (YouTube) — błąd pobierania od 2026-11-07` and
`- latent.space (blog) — pusty feed od 2026-11-07`.

## 3. Verification

| Command | Result |
|---|---|
| RED (first run, stubs returning `[]`/null/no section) | `AssertionError: expected null to be '2026-11-06T05:00:00.000Z'` (previousBuiltAt); `expected [] to deeply equal [ { …(4) }, { …(4) } ]` (failing); `expected 'build-digest: week=2026-W46 file=dige…' to match / posts=0 sources_failing=1$/` |
| GREEN | `vitest run src/core/db src/core/digest src/core/run-build-digest.test.ts src/core/mail`: 10 files, 245 passed |
| Break 1: `prev` from `latestDigestBuiltAt` | red (2 run-build-digest cases incl. the rebuild test), restored |
| Break 2: section before „Bez transkryptu” | red (`lists failed and empty sources in the last section…`), restored |
| Break 3: `last_ok_at <= prev` condition dropped | red (`does not list a source that was ok after prev…`), restored. Meta: the store test proves the SQL condition directly |
| `pnpm lint` / typecheck | OK / OK |
| `vitest run --passWithNoTests` (sandbox off) | 51 files, 1157 tests passed (baseline 50 / 1133; after Phase 1 1146; Phase 2 delta +11, no new file) |
| `pnpm build` | OK |
| e2e | skipped: `Full e2e in phase gate: no` |

## 4. Next command

`/10x-tdd source-health-and-blog-fixes phase 3`

## 5. Open

- Manual rows: `[reviewer]` 1.5, 2.5 (and 3.5); `[human]` 4.7, 5.11, 5.12; CI-at-ship 4.6, 5.9, 5.10.
- `FailingSource.since` renders through `warsawDate(problem_since)`; `compose.ts` and `SUMMARY_LINE` untouched.
- A source removed from `sources.yaml` disappears from the section at the next `fetch` (prune), not at build time.
- Carried risks as in the earlier handoffs.

## 6. Autonomous decisions

- **Driver stayed `tdd`.** No mixed phase; stubs (empty `failing`, null `previousBuiltAt`, section not rendered) were added so RED is an assertion failure.
- **`RenderModel.sources` is required**; the 14 existing `renderDigest` call sites in tests got `sources: []`.
- **Commit set:** the nine planned paths; subject `feat(...)`, Polish body. Progress ticks and this handoff go in a separate docs commit.
- **No manual gate pause, next-phase question:** stop after this phase per the step prompt.
- Deliberate breaks restored from saved copies, never `git checkout`.

# Handoff — `source-health-and-blog-fixes` (slice fix:source-health-and-blog-fixes)

Written by the `/10x-impl-review source-health-and-blog-fixes` step of run `2026-11-12-source-health-fixes` (full-plan review APPROVED, `MERGE: CLEAR`) and updated by the ship step before the push: the change is archived (`/10x-archive`), then pushed, PR, CI, merge and deploy.
The next agent must not get wrong: the 6 open Progress rows are 3 `[reviewer] (CI at ship)` rows for the ship step and 3 `[human]` rows (reinstall, first daily run, first digest) — none blocks archive.

## 1. State

| | |
|---|---|
| Branch | `feat/source-health-and-blog-fixes`, cut from `main` at `ab76610` |
| Commits | `83f6555`..this review commit; phases `63cc6a6` (P1), `3409d8b` (P2), `3d983bc` (P3), `4e8f1be` (P4), `5d10218` (P5) |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-12-source-health-fixes/run-log.md |
| `change.md` status | `archived` (archive commit `chore(archive): close source-health-and-blog-fixes`) |
| `## Progress` rows remaining | 3 `[reviewer] (CI at ship)` rows ticked by the ship step from the CI logs (`docs(source-health-and-blog-fixes): dowody z CI`); 3 `[human]` rows open (4.7, 5.11, 5.12) |
| Working tree | clean after the review commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/source-health-and-blog-fixes/reviews/impl-review.md` | review report: 0 critical, 1 warning (fixed), 4 observations; ends `MERGE: CLEAR — …` |
| `AGENTS.md` | F1 fix: `post=… incomplete detail=` line prints before its feed line |
| `context/changes/source-health-and-blog-fixes/research.md` | F4: § 13 host-name sentence reworded (`<name>` placeholder) |
| `context/changes/source-health-and-blog-fixes/plan.md` | Progress 1.5, 2.5, 3.5 ticked (`impl-review 2026-11-12`) |
| `context/changes/source-health-and-blog-fixes/change.md` | status `impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint` / typecheck (`next typegen` + `tsc --noEmit`) / `pnpm build` | exit 0 / 0 / 0 |
| `vitest run --passWithNoTests` (sandbox off) | 51 files, 1167 tests (baseline main 50 / 1133, +1 file, +34 tests; per-file `it(` deltas sum to 34) |
| Break A: `postId` scopes every key (`collect-blogs.ts`) | red (2 pinned-id tests), restored from saved copy; pinned literals equal `shasum` of the key (main's formula) |
| Break B: `failingSince` without the `last_ok_at <= @prev` condition | red (`does not list a source that was ok after prev…`), restored |
| Migration 0008 on data (scratchpad `AI_DIGEST_ROOT`, v7 DB from main's 0001–0007 + fill) | `build-digest` → `user_version` 8, all rows kept, `sources_failing=0`; after two simulated checks + same-week rebuild `sources_failing=2`, last section `## ⚠️ Źródła z błędami` with the two expected lines, ok-after-prev source not listed, userinfo scrubbed |
| Real feed `https://www.latent.space/feed` (read-only, in-memory DB) | 20 entries, 6 enclosure, 20/20 URL/URI guids; `twins=2`, `empty=null`, 4 genuine episodes kept |
| `pnpm view fast-xml-parser@5.12.0` | 5.12.0, 2026-11-03T12:15:08.693Z, integrity = lockfile |
| `git grep -nE 'srv[0-9]{5,}'` | empty |
| `validate-rule-files.sh` | PASS (151 paths) |
| e2e | none (E2E=off, CLI phase) |

## 4. Next command

`none — shipped`

## 5. Open

- Ship step: `[reviewer] (CI at ship)` 4.6 (`ops-check` log: `PASS: systemd units installed and verified`, `ALL PASSED`), 5.9 (`gate` log: `Test Files .*51 passed`), 5.10 (`image` log: `PASS: summarise loads in the image: nothing waiting, exit 0`, `ALL PASSED`), each with the 40-hex PR head sha.
- Human checklist: [ ] 4.7 reinstall the wrapper after the deploy (`deploy/README.md` § 15; `deploy/systemd/ai-digest-run.sh` `daily_alerts`); [ ] 5.11 first daily run (`blogs:` ends ` empty=`, ` twins=` per feed, no `fetch-exit2`); [ ] 5.12 first digest with the section, D1/D2 vs #14, D9 accepted.
- Observation F3: `src/core/collect-blogs.ts` `isTwin` containment could over-match a very short article title; accepted, visible via ` twins=`.
- Follow-ups: `context/changes/source-health-and-blog-fixes/follow-ups/review-fixes.md` (unchanged by this step).

## 6. Autonomous decisions

- **Review done in context, no subagents** (skill Step 2 suggests two): the code diff is ~600 lines in 13 source files, readable directly; spawning would only add a summary hop. Would change: a diff too large for one context.
- **Migration proof on a fill script, not on a copy of `data/`**: copying the maintainer's database was refused by the permission system; the fill uses main's own migration files and the real stores. Would change: the maintainer providing a copied database.
- **Real-feed check on an in-memory DB with all non-feed URLs refused** (no page GETs, nothing on disk). Would change: none.
- **F1/F4 fixes in the docs review commit**, not a `fix(...)` commit: no CRITICAL; both are documentation. Would change: a code fix.
- **Archive with open rows** (ship step): `Continue archiving (Recommended)` — the pending rows are 0 automated / 6 manual; the 3 `[reviewer] (CI at ship)` rows are ticked after archive from the CI logs, the 3 `[human]` rows are a post-run checklist (reinstall after the Friday 2026-11-13 09:15 check, first daily run, first digest W47 2026-11-20). Rows 1.5/2.5/3.5 end `impl-review 2026-11-12`, not a sha (soft warning, accepted). Not in the roadmap: no roadmap edit, no Backlog Handoff. Would change: an automated row open.
- **Triage**: no AskUserQuestion; WARNING fixed (cheap), observations recorded as ACCEPTED/FIXED in the report.

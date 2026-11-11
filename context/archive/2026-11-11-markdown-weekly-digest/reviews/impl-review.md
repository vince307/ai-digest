<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Markdown weekly digest (S-05)

- **Plan**: context/changes/markdown-weekly-digest/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-11
- **Verdict**: APPROVED
- **Findings**: 0 critical, 2 warnings, 4 observations

Reviewed in one session by run `2026-11-11-s05-s08-s06` (autonomous; no subagents: 7 production files, 85–140 lines each, read in full; triage decided in place, no AskUserQuestion).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence (observed in this review)

| Check | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox off) | `Test Files 38 passed (38)`, `Tests 711 passed (711)` = baseline 34 files / 652 tests + 4 files (`digests.test.ts`, `week.test.ts`, `render.test.ts`, `run-build-digest.test.ts`) / +59 tests; matches the phases' report |
| `pnpm build` | `Compiled successfully`, exit 0 |
| shellcheck v0.11.0 (AGENTS.md form) | exit 0, no output |
| `docker build --platform linux/amd64 -t ai-digest:s05-review .` + `scripts/image-smoke.sh ai-digest:s05-review` | `PASS: build-digest in the image: Polish header` … `ALL PASSED`, exit 0 |
| Deliberate break (repeated-item boundary): removed `AND NOT EXISTS (SELECT 1 FROM digest_items …)` from `createDigestStore` `candidates` and made `insertClaim` `INSERT OR IGNORE` | 10 red: L1–L4, R1–R4 in `digests.test.ts` (e.g. R1 `expected [ 'v1' ] to deeply equal []`), and in `run-build-digest.test.ts` the same-week rebuild (`to contain 'added=1 listed=2'`) and the second-connection build (`'added=0 listed=1'`); restored, `git diff` clean. Meta-check: the claim filter, not only the `item_id` PRIMARY KEY, is what the tests protect (with `OR IGNORE` the key stops throwing, and the eligibility/`added=` assertions still go red). The cross-week file test stayed green under this break, because the PK still pins the claim to W46 and the file is rendered from `entries(week)` — schema and query are two independent defences |
| Migration 0004 on data | copy of `data/ai-digest.db` (v3; 350 items, 4 transcripts, 0 summaries) via `better-sqlite3` `backup` into `/private/tmp/claude-501/s05-review`; `openDatabase` → `user_version 4`; `items`, `transcripts`, `summaries` row-for-row identical to the pre-migration copy; `digests`/`digest_items` 0 rows; `foreign_key_check` empty, `integrity_check ok`; constraints on the real data (rolled-back transaction, `foreign_keys = ON`): second claim of one item → `SQLITE_CONSTRAINT_PRIMARYKEY`, week `2026-46` and section `x` → `CHECK`, unknown item / unknown week → `FOREIGN KEY` |
| Non-empty live build | `summarise` on the copy for 2 ok-transcript videos (subscription login, no `ANTHROPIC_API_KEY`): `1v7ldJiyH-Y verdict=skim`, `ANeMTAvDlxs verdict=watch`, exit 0 each. `build-digest` #1: `added=2 listed=2 watch=1 skim=1 skip=0 no_transcript=0 held=13 skipped=0`, `held: … no_row=11 … no_summary=2`, exit 0. #2 same day: `added=0 listed=2 …`, exit 0, file byte-identical (`cmp`). Header `# AI Digest — tydzień 46 (2–4 listopada 2026)`, count line `2 nowych · 1 warto obejrzeć · 1 przejrzeć · 0 pomiń` |
| `data/ai-digest.db` untouched, no repo `digest/` | mtime `1794351681` before and after; `ls digest` → no such file |
| Hooks | `.claude/settings.json` (Oct 10) and `.claude/hooks/*` (Nov 6–7) predate the run; no `.claude/` path in `git diff main..HEAD`; no bypass seen |

## Findings

### F1 — AGENTS.md exit 2 omitted the failed-build case

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md (`pnpm run build-digest` command line)
- **Detail**: Plan Desired End State says exit 2 = "nothing written (usage, database cannot open, write failed)", and `runBuildDigest` returns 2 from its outer `catch` for any failure inside the transaction. AGENTS.md said only "2 usage or the database cannot open", so S-07's cron wrapper would read a write failure as undocumented.
- **Fix**: AGENTS.md now reads "2 usage, the database cannot open, or the build failed (nothing written, no claim kept)".
- **Decision**: FIXED — 6037886

### F2 — Third-party text reaches the Markdown with raw HTML intact

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/digest/render.ts `linkText`, `oneLine`
- **Detail**: Titles (YouTube) and summary fields (model output over third-party transcripts) are escaped only for `\`, `[`, `]` and collapsed to one line, as the plan specified. In Markdown on disk that is harmless, but S-06 renders this Markdown with `marked`, which passes inline HTML through, so a title like `<img src=x>` would become live HTML in the e-mail.
- **Fix**: Handle it where HTML is produced (S-06): escape HTML in the renderer or disable raw HTML in the `marked` pass, with an end-to-end test on a hostile title.
  - Strength: The risk materialises only with the HTML path; fixing it there keeps the Markdown readable (no `&lt;` in the file).
  - Tradeoff: S-05's file alone is not safe to feed to any HTML renderer.
  - Confidence: HIGH — `marked` default behaviour; S-06 is the next slice that renders HTML.
  - Blind spot: whether S-06 picks a renderer with HTML disabled by default.
- **Decision**: DEFERRED — follow-ups/review-fixes.md #8, `Trigger: S-06`

### F3 — [human] row 4.14 did not name every departure

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: plan.md Phase 4 Manual Verification, `[human]` "Confirm or reverse the deviations"
- **Detail**: Missing from the list: the unreadable-summary handling (unclaimed + exit 1; claimed-then-invalid shown as `· streszczenie nieczytelne`), the empty-week sentence, and the `., ` join seen in the live build when highlight notes end with a full stop.
- **Fix**: Appended to that bullet's body (Progress step title unchanged).
- **Decision**: FIXED

### F4 — `.gitignore` edit outside the planned file list

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: .gitignore (`digest/` → `/digest/`)
- **Detail**: Needed (the unanchored pattern ignored `src/core/digest/`), recorded in the p2 commit body and handoff decisions, but row 4.7 "Scope: diff lists only the planned files" was ticked although the plan's scope list omits `.gitignore`. Runtime `digest/` stays ignored at the root; `.dockerignore`'s bare `digest` matches only the context root (the image contains `src/core/digest/`, smoke passed).
- **Fix**: None needed; recorded here.
- **Decision**: ACCEPTED

### F5 — Image smoke edited without the observability-fixes #14 fix

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Scope Discipline
- **Location**: scripts/image-smoke.sh
- **Detail**: The new check fired the trigger of `2026-11-11-observability-fixes` #14 (missing binary exits without `FAIL:`); left open by the run rule "audit findings are batched". Already follow-up #7 here.
- **Decision**: ACCEPTED (run rule)

### F6 — Roadmap S-05 still `planning`

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: context/foundation/roadmap.md `### S-05`
- **Detail**: Status was moved to `planning` with the plan; `/10x-archive` owns the move to `done`, so nothing to do now.
- **Decision**: ACCEPTED

## Reviewer rows

- Ticked after performing them: 1.5 (0004 has no `BEGIN`/`COMMIT`/`ALTER`, 0001–0004 without gap, `section` CHECK has `'post'`; `digests.ts` imports `NO_CAPTIONS_WINDOW_MS`; tests use `mkdtempSync(tmpdir())` only), 2.5 (golden vs plan § 5: titles, entry head, `TL;DR`, `**Nowe:**`/`**Dla kogo:**`/`**Fragmenty:**`, `- [Tytuł](url) — kanał · powód`, `- [Tytuł](url)`; `N nowych` excludes no-transcript as in § 5's 12 = 3+5+4; deviations recorded; all reader strings Polish), 3.5 (`runBuildDigest` writes `join(root, "digest/<week>.md")` and opens `join(root, "data", "ai-digest.db")` only; errors printed as `scrubUserinfo(err.message)`, no stack, no env), 4.11 (live build above).
- Left open for ship: 4.10 `[reviewer] (CI at ship)` — job `image`, log line `ALL PASSED` seen in `scripts/ci-local.sh --log 6a6e1f7… image` (plus `PASS: summarise …` lines; the new `PASS: build-digest in the image: Polish header` line was seen locally here). 4.12 `[reviewer] (CI at ship)` — job `gate`, `Test Files  34 passed (34)` seen in `scripts/ci-local.sh --log 6a6e1f7… gate`; expect 38 at the PR head.
- `[human]` 4.13, 4.14 stay open for the maintainer.

MERGE: CLEAR — all local suites green (38 files / 711 tests = 652 + 59), migration 0004 proven on a copy of real data, a non-empty live build repeats nothing, no critical finding; two warnings fixed or deferred to S-06 with a trigger.

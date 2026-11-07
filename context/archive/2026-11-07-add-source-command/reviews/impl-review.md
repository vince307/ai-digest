<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Add Source Command Implementation Plan

- **Plan**: context/changes/add-source-command/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-07
- **Verdict**: APPROVED (after the F1 fix)
- **Findings**: 0 critical, 1 warning (fixed), 5 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (F1 drift fixed in `17883c6`) |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Evidence observed in this review

- Local gate re-run in contract order (Vitest and pnpm with the sandbox disabled): `pnpm lint` OK; `next typegen && tsc --noEmit` OK; Vitest 192 tests in 13 files = contract baseline 113 tests / 9 files + 79 tests / 4 files (78 from phases 1-4, matching the handoff's 191, + 1 added by this review); `pnpm build` OK. Before the fix: 191/13, all green.
- Isolation: repo `sources.yaml` sha1 `e31145da…` and the mtimes of `sources.yaml`, `data/channels.json`, `data/ai-digest.db` equal before and after Vitest and after the live run.
- Deliberate break: `findAlias` comparison `known.channelId === channelId` made always false → 1 red (`refuses an alias of an existing handle (same channel id) naming the existing one`, `expected +0 to be 1`), confirmed by the `related-tests.sh` hook; restored, `git status` clean. Meta-check: the test seeds `@t3dotgg` with id `UCt3` and adds `@theo` resolving to the same id; the two handles share no case-insensitive form, so only the id comparison refuses it. This also re-proves the Phase 4 TDD RED claim (the test fails without the production comparison).
- Hooks: `.claude/settings.json` (mtime 10 Oct) still wires `lint-edited-file.sh`, `related-tests.sh`, `end-of-turn.sh`; hook files last changed 7 Nov 00:45, before the slice's first commit (22:14); no `.claude/` path in `git diff main...HEAD`; no `--no-verify` anywhere. Both hooks fired during this review.
- E2E: off for this project (profile § 11); no E2E suite exists.

### Row 4.9 live run (temporary root `AI_DIGEST_ROOT=/tmp/claude-501/aidigest-live.nKhE`, copies of `sources.yaml` without the latent.space line, `data/channels.json`, `.env`)

Run as `node --import tsx src/core/cli.ts …` (the same entry the `add-source` script calls; the `tsx` CLI binary itself dies with `listen EPERM` on its IPC pipe inside the sandbox, an environment limit). YouTube calls through `allowed_domains: ["www.googleapis.com"]` + `NODE_USE_ENV_PROXY=1`; no youtube.com page fetched; the key was never printed.

| Input | Exit | Output | `sources.yaml` |
|---|---|---|---|
| `https://www.youtube.com/@Fireship` | 0 | `Added @Fireship (channel UCsBjURrPoezykLs9EqgamOA)`; cache entry written | `- handle: "@Fireship"` appended |
| `https://www.youtube.com/channel/UCbfYPyITQ-7l4upoX8nvctg` | 0 | `Added @twominutepapers (channel UCbfYPyITQ-7l4upoX8nvctg)` | stored as `customUrl` |
| `https://www.youtube.com/@theo` | 1 | `Refused: @theo is the same channel as @t3dotgg, already in sources.yaml as @t3dotgg` | byte-identical |
| `https://www.latent.space/feed` (Substack) | 0 | `Added blog https://www.latent.space/feed` — Node's default User-Agent was not refused (plan Known risk did not occur) | appended, **unquoted** → F1 |
| `https://simonwillison.net/` | 1 | `Refused https://simonwillison.net/: not an RSS/Atom feed; give the feed URL` | byte-identical, no `*.tmp` |
| `fetch` on the edited root | 0 | `9/9 channels ok, 0 failed; 450 new (19 accepted)` incl. `@Fireship`, `@twominutepapers` | loaded |

Comments and key order kept; inline-comment padding collapsed to one space (accepted, row 4.10).

External identifier committed by the slice: `src/core/youtube/recordings/channels.json` id `UCb2Y3vMeD6N4WDt5Acw7Arw` re-checked live with `lookupChannel({ id })` → uploads `UUb2Y3vMeD6N4WDt5Acw7Arw`, `customUrl` `@przeprogramowani`, numeric `videoCount`: correct. All other ids/URLs in tests are synthetic (`UCt3`, `@newguy`, `*.example`, `*.test`). The real key value appears in no tracked file; `AIza` hits in tracked files are the fake `AIzaSyFAKE-…` test keys.

## Findings

### F1 — New entries written without the planned double quotes

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/core/config/write-sources.ts `addSourceEntry`
- **Detail**: Plan Phase 1 contract and Critical Implementation Details: "New scalars are set to `QUOTE_DOUBLE` to match the file". The implementation used plain `doc.createNode`, so a blog URL was written as `- url: https://www.latent.space/feed` (seen in the live run) while every hand-written value is quoted; handles came out quoted only because `@` forces quoting. Valid YAML, but drift from the plan and from the file's style. Tests did not assert quoting.
- **Fix**: `quotedNode` helper sets every value scalar of the new node to `Scalar.QUOTE_DOUBLE`; new test `writes new values double-quoted, like the rest of the file` (RED observed: `expected … to contain '  - url: "https://b.example/feed"'`, then green).
- **Decision**: FIXED — `17883c6`

### F2 — Atomic replace does not keep the original file's mode or a symlink

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/fs-atomic.ts `writeFileAtomic`
- **Detail**: The temp file is created with the default mode and renamed over the target, so a `sources.yaml` with custom permissions gets default ones, and a symlinked `sources.yaml` becomes a regular file. Neither applies to this repo today (regular 0644 file).
- **Fix**: Copy `statSync(path).mode` to the temp file if a deployment ever symlinks or restricts `sources.yaml`.
- **Decision**: ACCEPTED — recorded only

### F3 — Two concurrent `add-source` runs can lose one entry

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/run-add-source.ts `runAddSource`
- **Detail**: Read → network check → write without a lock; two parallel runs both write from the same original text. A cron `fetch` reading meanwhile is safe (atomic rename). A single operator adds sources by hand, so not worth a lock now.
- **Fix**: none now.
- **Decision**: ACCEPTED — recorded only

### F4 — A lookup is spent before the schema rejects a bare non-Latin `@handle`

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/source-url.ts `classifySource`, src/core/run-add-source.ts `runAddSource`
- **Detail**: `classifySource` accepts `@[^\s/]+`; the schema regex runs only in `addSourceEntry`, after `lookupChannel` (1 quota unit). Outcome is still exit 1 with the schema message, as planned; cost negligible.
- **Fix**: none now; revisit with the "Non-Latin handles" follow-up.
- **Decision**: ACCEPTED — recorded only

### F5 — Carried risk: unresolvable existing handle is skipped in the alias check

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/core/run-add-source.ts `findAlias`
- **Detail**: As planned (Autonomous decisions), a warn line names it and the add proceeds, so an alias of a broken handle could be added. Covered by the `[human]` row 4.10.
- **Fix**: none; decision belongs to the maintainer (4.10).
- **Decision**: ACCEPTED — planned behaviour

### F6 — Untracked `context/.env` holds the real key (not from this slice)

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: context/.env
- **Detail**: Found while grepping for the key. It predates the slice (mtime 7 Nov 02:47), is ignored by `.gitignore` `.env`, and is in no commit. Not created by this run.
- **Fix**: maintainer may delete it; nothing to commit.
- **Decision**: ACCEPTED — reported to the maintainer

MERGE: CLEAR — no open CRITICAL, all automated criteria and the reviewer live run pass, gate green (192 = 113 + 79); only 4.10 [human] remains, which is a maintainer confirmation, not a merge criterion.

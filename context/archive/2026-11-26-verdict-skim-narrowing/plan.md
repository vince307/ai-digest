# verdict-skim-narrowing Implementation Plan

## Overview

Non-roadmap change `fix:verdict-skim-narrowing` of run `2026-11-26-verdict-skim`, branch `feat/verdict-skim-narrowing`
from `main` at `000ded3`. Source: owner decision H-001 (2026-11-25, `context/foundation/human-ledger.md` § H-001,
REVERSED): in W47 the owner skipped most „👀 Przejrzeć” (`skim`) items — „Pomijałem — kategoria za szeroka”. This plan
narrows `skim` in the two image prompts (`src/core/prompts/summarise.md`, `src/core/prompts/summarise-post.md`) so
items the owner would skip land in `skip` („⏭ Pomiń”), and proves the shift with a before/after verdict comparison on
a frozen 30-item corpus on temporary roots (never `data/`).

Binding rules applied: prompt text stays Polish, tool names English (`CLAUDE.md`); live tuning only on a temporary
`AI_DIGEST_ROOT` under the scratchpad with a copied database (profile § 8, AGENTS.md `summarise`); subscription only,
`ANTHROPIC_API_KEY` unset, never `--bare` (AGENTS.md § Claude Agent SDK); a usage/rate-limit reply stops the loop, never
a retry loop; third-party transcript/post text never enters the repo (profile § 7). `context/foundation/lessons.md`
does not exist (checked 2026-11-26), so no lesson applies.

## Current State Analysis

From `research.md` (commit `eaf7a00`), re-read by symbol on `feat/verdict-skim-narrowing`:

- The verdict **rule** is prompt text only. `summarise.md` `verdict` bullets: `watch` „tylko wtedy, gdy film pokazuje
  workflow lub narzędzie, którego można użyć jeszcze w tym tygodniu”; `skim` „gdy przydatna jest jedna sekcja”; `skip`
  „w pozostałych przypadkach” (sha8 `e3fad1a8`). `summarise-post.md` mirrors it („gdy przydatna jest jedna część
  wpisu”, sha8 `e3536bfd`). `skip` has no positive content and „przydatna” no bar, so any item with one plausibly
  interesting section is `skim` — W47: 17 videos → 2 watch / 14 skim / 1 skip, posts all `skim`
  (`context/archive/2026-11-10-video-verdict-summary/plan.md` row 5.8).
- Everything around the rule is value-driven: enum `VERDICTS` (`src/core/summarise/schema.ts`), the `summaries.verdict`
  CHECK (migration 0003), `src/core/digest/render.ts` `renderDigest` / `POST_VERDICT`, `src/core/mail/compose.ts`
  subject (counts `watch`), portal badge/filter/counts/landing pill. No code, schema, migration or UI change.
- Prompts are read at call time (`src/core/summarise/input.ts` `PROMPT_PATH`, `POST_PROMPT_PATH`) and resolved by
  `src/core/settings/effective.ts` `effectiveSummariseConfig`: a stored active version in `settings.db` wins over the
  image file. Production has none (`portal_settings_db=absent`); a temp root has none either. The `summarise:` header
  prints `prompt=<data|image>/<sha8> post_prompt=<data|image>/<sha8>`.
- Tests: `src/core/summarise/input.test.ts` asserts only that each prompt contains `watch`, `skim`, `skip` and its fence
  (+ `pusta lista` for posts). Hash consumers (`defaults.test.ts`, `effective.test.ts`, `operations.test.ts`,
  `src/app/settings/settings-props.test.ts`) compare with `imagePrompt(kind)` at run time; no test or E2E spec pins
  the wording or a literal sha. `MAX_PROMPT_CHARS = 32_000` (`src/core/settings/operations.ts`) bounds /settings saves.
- Frozen corpus (built by the research step, NOT in the repo):
  `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/22ddbaf4-50f2-499a-853a-9591be2762f8/scratchpad/corpus-2026-11-26/`
  (`data/ai-digest.db` user_version 8 with WAL/SHM, `data/channels.json`, `sources.yaml`, `ids.txt`): 20 videos
  (16 published 2026-11-16..23 + anchors `ANeMTAvDlxs` watch, `RYIV5E2Xq60` skim, `XzjSx7u9mGw` and `1v7ldJiyH-Y` skip
  from the archived `tuning.md`) and 10 posts, 0 summaries. Present on 2026-11-26 (checked by this step).
- A single-id `summarise <id>` does NOT run the batch path (`src/core/run-summarise.ts` `runSummarise`, the
  `ids.length === 1` branch, verified by plan review): it prints no `summarise:` header and never a `stopped:` line.
  On success it prints `video|post=<id> verdict=<v> model=<m> prompt=<sha8> …` on **stderr** and the summary JSON on
  stdout (with `--force` over a stored row also `… verdict <old> → <new> prompt=<sha8>`); on a failure it prints
  `video|post=<id> failed attempts=<n>[ class=item| class=environment] reason="…"` on stderr — a usage/rate limit or
  an auth failure carries **no** `class=` word — and exits 2 for auth, 1 otherwise (limit included). An id with a
  stored summary prints it without a call, so a resumed loop is idempotent.

## Desired End State

- Both image prompts define `skim` by positive criteria (a named, bounded part applicable in the reader's own work this
  week and not already delivered by `tldr`/`whats_new`; `verdict_reason` names that part), give `skip` positive
  examples, and carry the tie-break „W razie wątpliwości między `skim` a `skip` wybierz `skip`.” `watch` wording is
  unchanged.
- `input.test.ts` pins the tie-break and the `skim` → `verdict_reason` requirement in both prompts.
- `context/changes/verdict-skim-narrowing/tuning.md` holds the before and after verdict per corpus id (ids, titles,
  verdicts, abridged reasons, prompt sha8s, call counts and API-price estimate; no transcript or post text), every moved
  item named, and the acceptance verdict (§ Phase 2 criteria) — met on the 20 videos and 10 posts.
- After the deploy, the next `summarise` runs `prompt=image/<new sha8> post_prompt=image/<new sha8>`; the owner judges
  real quality (rows 2.8, 2.9).

### Key Discoveries:

- Rule = prompt text (`src/core/prompts/summarise.md` / `summarise-post.md`, the `verdict` bullets).
- Precedence trap: `src/core/settings/effective.ts` `effectiveSummariseConfig` — a /settings-saved prompt hides the new
  image prompt.
- A video moved to `skip` renders as one line with `verdict_reason` in „⏭ Pomiń” (`src/core/digest/render.ts`
  `renderDigest`), so its TL;DR leaves the digest — what H-001 asks for; the `skip` reason must stay one informative
  sentence.
- Summaries are stored once per item (`summaries.prompt_sha256`); the change affects items summarised after the deploy
  only — W48 (2026-11-27) mixes old and new verdicts, W49 (2026-12-04) is the first mostly-new digest.

## What We're NOT Doing

- No change to the verdict set, schema, migration, renderer, mail subject, portal labels, filters or counts.
- No backfill: stored production verdicts are not re-graded (`--force` in production is a production-only command and
  spends subscription) — `[human-review]` decision 3.
- No edit of `context/foundation/prd.md` or `ai-digest-2-PLAN.md` § 4 (skill-owned / the owner's original plan); the
  wording question is the `[human]` row 2.10.
- No fix of `src/core/digest/render.ts` `verdictOf` (an unreadable summary falls back to `skim`) — recorded as a
  follow-up with a trigger.
- No /settings preview tuning in production (the run cannot use production; it is the owner's row 2.8).
- No `SUMMARY_MODEL` or SDK change.

## Implementation Approach

Measure first, then change: Phase 1 runs the HEAD prompts over the corpus on `root-before` and commits the before table
(the baseline against which the narrowing is judged, including how far the anchors drift by sampling noise). Phase 2
edits both prompts, adds the guard tests, runs the same ids on `root-after`, completes the comparison and closes with
the follow-ups and the seam sweep. Both phases are `impl`: the behaviour is model output, proven by the tuning record,
not by a red-green unit test.

## Critical Implementation Details

**Tuning commands (both phases).** `S=/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/22ddbaf4-50f2-499a-853a-9591be2762f8/scratchpad`
(write it out literally in every command; never a relative path, never `data/`). Run with the sandbox disabled (pnpm,
network, Claude; profile § 8), from the repo root, in daytime Europe/Warsaw outside 04:30–08:00 (production's nightly
`summarise` 05:00 and Friday build/send 06:00/07:30 share the subscription).

1. Corpus check: `test -f $S/corpus-2026-11-26/data/ai-digest.db && sqlite3 -readonly $S/corpus-2026-11-26/data/ai-digest.db "pragma integrity_check; select count(*) from summaries;"`
   → `ok`, `0`. Missing → rebuild per `research.md` § 3 „If the corpus is gone” (copy → `fetch` → `transcripts` on a
   fresh temp root with `filters.max_age_days: 30` in the TEMP `sources.yaml`; the same ids; an id not re-collected is
   dropped and named in `tuning.md`, never replaced).
2. Root: `cp -R $S/corpus-2026-11-26 $S/root-<before|after>` (only when the root does not exist yet; an existing root is
   a resumed run and is reused).
3. Loop, one id at a time, in `ids.txt` order (non-`#` lines):
   `env -u ANTHROPIC_API_KEY AI_DIGEST_ROOT=$S/root-<x> pnpm run summarise <id> >>$S/root-<x>/summarise.log 2>&1`
   (stderr carries the per-item line; capture both streams). Stop rule — single-id mode prints no `stopped:` line, so
   the loop decides itself after every id: stop at once on exit 2 (auth, unusable id, database) or on an exit-1
   `failed` line with no `class=` word (usage/rate limit), and after 3 failing ids in a row; record the line and the
   ids not yet done in `tuning.md`, commit nothing else, return `STATUS: NEEDS_CONTINUATION` (a later agent resumes
   the same root; stored ids cost no call). A single item failure (exit 1 with `class=item` or `class=environment`) is
   recorded and retried once at most. Never a retry or wait on a limit (AGENTS.md § Claude Agent SDK).
4. Prompt check (no `summarise:` header exists in single-id mode): `test ! -e $S/root-<x>/data/settings.db` before
   the loop (no stored prompt, so `effectiveSummariseConfig` runs the image file), and every per-item success line's
   `prompt=<sha8>` plus the read-out's `substr(prompt_sha256,1,8)` equal
   `shasum -a 256 src/core/prompts/summarise.md` (videos) / `summarise-post.md` (posts) `| cut -c1-8`.
5. Read-out: `sqlite3 -readonly $S/root-<x>/data/ai-digest.db "select i.id, i.kind, i.title, s.verdict, substr(s.prompt_sha256,1,8), json_extract(s.json,'$.verdict_reason') from summaries s join items i on i.id = s.item_id order by i.kind, i.id;"`
   and `env -u ANTHROPIC_API_KEY AI_DIGEST_ROOT=$S/root-<x> pnpm run usage` (calls, tokens, API-price estimate).

**Call bound:** 30 calls before (Phase 1, ≤ 3 single-item retries), 30 after (Phase 2), at most one re-tune round of
≤ 30 `--force` calls on `root-after` — hard cap **90** model calls for the change, counted from the `usage:` lines of
both roots. A third prompt version is never run: unmet criteria after the re-tune round end the phase as described in
Phase 2.

**Data guard:** `stat -f %m data/ai-digest.db` before the first and after the last call of each phase must be equal
(the repo database is never opened); `tuning.md` carries ids, titles, verdicts and abridged Polish reasons only.

## Phase 1: Baseline verdicts on the HEAD prompts

Driver: impl
Driver why: an evidence run of the unchanged prompts with a tuning record — no product code, nothing a failing test can lead.
Full e2e in phase gate: no

### Overview

**Engine image affected: no; `deploy/` affected: no.** Runs the 30 corpus ids through the unchanged prompts on
`root-before` and commits the before table — the baseline every Phase 2 criterion compares against.

### Changes Required:

#### 1. Before run

**File**: none in the repo (scratchpad root `root-before`)

**Intent**: Measure today's distribution on the frozen set, including the anchors' sampling noise against the archived
`tuning.md`.

**Contract**: Critical Implementation Details steps 1–5 with `<x>` = `before`; per-item lines and stored rows show
`e3fad1a8` (videos) / `e3536bfd` (posts), no `settings.db` in the root.

#### 2. Tuning record

**File**: `context/changes/verdict-skim-narrowing/tuning.md` (new)

**Intent**: The committed evidence, shaped like `context/archive/2026-11-10-video-verdict-summary/tuning.md`.

**Contract**: sections: method (roots by name, model `SUMMARY_MODEL`, prompt sha8s, date/time, call count, `usage:`
lines, `data/` mtime check); before table per id (kind, title, verdict, abridged `verdict_reason`, trimmed yes/no);
before distribution for videos (watch/skim/skip of 20) and posts (of 10); anchors vs the archived verdicts (a
difference is recorded as a noise measurement); an empty „After” section header for Phase 2. If the before videos
already have `skim` ≤ 8, the record says so and Phase 2's video bound becomes „`skim` count at most half of before”
(research decision 3).

### Success Criteria:

#### Automated Verification:

- Corpus check (step 1) prints `ok` and `0` before the run; after it, `root-before` has 30 `summaries` rows (or the
  `NEEDS_CONTINUATION` record), `summary_failures` empty or each failure named in `tuning.md`
- No `data/settings.db` in `root-before`; every per-item line and stored `prompt_sha256` shows `e3fad1a8` (videos) / `e3536bfd` (posts); `usage:` lines total ≤ 33 calls
- `data/ai-digest.db` mtime equal before and after; `git status --porcelain data/` empty; `grep -c '<transcript>\|<post>' context/changes/verdict-skim-narrowing/tuning.md` = 0
- Deliberate break: `ANTHROPIC_API_KEY=x AI_DIGEST_ROOT=$S/root-before pnpm run summarise TWoS5Nmyoc8` (literal path) → exit 2, the value `x` not printed, `summaries` count of `root-before` unchanged; restored by simply not setting it. Meta-check: proves the subscription-only refusal writes nothing before a call — not the verdict logic
- Gate: lint, typecheck, Vitest = baseline 206 files / 3875 tests + 0 (sandbox disabled), build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] `tuning.md` before table: 30 ids of `ids.txt` (or each missing one named), distribution counts add up, anchors compared with the archived `tuning.md`, no third-party text beyond titles and abridged reasons, call count ≤ 33

**Implementation Note**: phase commit (`tuning.md` only) only on the local gate.

---

## Phase 2: Narrow `skim` in both prompts, prove the shift, sweep

Driver: impl
Driver why: the behaviour is model output proven by the before/after tuning record; the added test is a text guard, not a red-green driver.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/prompts/*.md` ship in the image; no import change, `Dockerfile` untouched);
**`deploy/` affected: no.** No rendered UI or route changes (`/settings` shows the new default text through
`imagePrompt` without a code change).

### Changes Required:

#### 1. Video prompt

**File**: `src/core/prompts/summarise.md` (`verdict` bullets only)

**Intent**: Raise the bar for `skim` and give `skip` positive content, so items the owner skips stop landing in
„Przejrzeć”.

**Contract** (research § 4; Polish, tool names English): `watch` bullet unchanged. `skim` only when all hold: (a) one
bounded part with its `mm:ss` timestamp, (b) shows something the reader can apply in his own work this week (command,
config, technique, workflow step, tool feature with how to use it) or that changes a tooling decision he faces, (c) not
already delivered by `tldr` and `whats_new`; `verdict_reason` for `skim` names that part (timestamp) and what to take
from it. `skip` — still the remaining cases — names typical members: news and commentary on companies, models or
releases; opinions, drama, reactions; model or benchmark impressions without a hands-on workflow; business, career,
market, hiring, interview content; beginner courses; promos and sponsor-led content; anything where knowing that it
exists is the whole value; its `verdict_reason` is one informative sentence (it is the only line the digest shows).
Literal sentence: „W razie wątpliwości między `skim` a `skip` wybierz `skip`.” The words `watch`, `skim`, `skip`,
`<transcript>` stay; the file stays far below `MAX_PROMPT_CHARS` (32 000); no other rule changes.

#### 2. Post prompt

**File**: `src/core/prompts/summarise-post.md` (`verdict` bullets only)

**Intent**: The same narrowing for posts, phrased for reading.

**Contract**: `watch` unchanged; `skim` = one named part (section) worth reading because it is applicable this week and
not covered by `tldr`/`whats_new`, `verdict_reason` names the part; `skip` adds the video examples plus short posts
(release notes, changelogs, link posts, quotes) whose whole content fits the `tldr`; the same literal tie-break
sentence. `watch`, `skim`, `skip`, `pusta lista`, `<post>` stay.

#### 3. Guard tests

**File**: `src/core/summarise/input.test.ts`

**Intent**: A later edit or a /settings reset cannot silently drop the narrowing.

**Contract**: two new `it` rows (one per shipped prompt): the text contains the tie-break sentence verbatim, and the
line of the `skim` bullet mentions `` `verdict_reason` ``. Existing rows unchanged.

#### 4. After run and comparison

**File**: `context/changes/verdict-skim-narrowing/tuning.md`

**Intent**: Prove the shift on the same ids and name every move.

**Contract**: Critical Implementation Details steps 1–5 with `<x>` = `after`, run after the prompt edits are saved
(per-item lines and stored rows show the new sha8s). The record gains: after table, both distributions side by side, a „moved” list (id,
title, before → after, both reasons abridged), the acceptance verdict per criterion below, call count and cost of both
runs. Re-tune (at most once): first write the version-1 after table into `tuning.md` from the step-5 read-out (`--force`
overwrites the rows), then edit the prompts again, `summarise <id> --force` for all 30 ids on `root-after`, record
the second version's sha8s and table. If the criteria are still unmet after it: when the hard guards (no
`watch`→`skip`, anchors, schema, `skim` names its part) hold and the video `skim` count fell to at most half of before,
keep that version and record the shortfall for row 2.8; otherwise revert both prompt files to HEAD, keep the record,
and end the phase `BLOCKED` with a `QUESTION:` line in handoff §5.

#### 5. Follow-ups and seam sweep

**File**: `context/changes/verdict-skim-narrowing/follow-ups/review-fixes.md` (new); `change.md` unchanged beyond status

**Intent**: Nothing stale or untracked after the change.

**Contract**: follow-ups, each with a `Trigger:` line: (1) `src/core/digest/render.ts` `verdictOf` files an unreadable
summary under `skim` — Trigger: an invalid summary in a built digest, or the next edit of `render.ts`; (2) re-grade the
week's stored verdicts with the new prompt — Trigger: the owner asks for it after row 2.8; (3) archived follow-up #6 of
`2026-11-10-video-verdict-summary` (re-run the tuning set on a model bump) now has this corpus procedure — Trigger:
next `SUMMARY_MODEL` or SDK bump. Carried line (plan review F4): `2026-11-10-video-verdict-summary` #8
(prompt-input hardening) — its trigger „the next edit of `src/core/summarise/`” fires on the `input.test.ts` edit,
but the item is `input.ts`/`summaries.ts` hardening, not verdict wording; stays open (as carried in
`2026-11-11-observability-fixes` and `2026-11-17-usage-metering`). Sweep: `grep -rn 'gdy przydatna jest jedna' src` empty; `AGENTS.md` carries no rule
text (its `summarise` entry says „watch/skim/skip verdict” — still true); no duplicated prompt loader or test helper
added; `tuning.md` and the plan agree on the numbers.

### Success Criteria:

#### Automated Verification:

- Guard rows: `node_modules/.bin/vitest run src/core/summarise/input.test.ts` green with +2 tests; the hash consumers `src/core/settings/{defaults,effective,operations}.test.ts` and `src/app/settings/settings-props.test.ts` green unchanged
- Deliberate break: delete the tie-break sentence from `summarise-post.md` → the new post guard row red; restore → green. Meta-check: proves the test pins the text, not that the model obeys it (that is criterion 2.3)
- After run: no `data/settings.db` in `root-after`; every per-item line and stored `prompt_sha256` on `root-after` shows the sha8 of the new `summarise.md` (videos) / `summarise-post.md` (posts); 30 `summaries` rows, 0 unexplained `summary_failures`; `usage:` lines of both roots total ≤ 90 calls; `data/ai-digest.db` mtime unchanged; no `<transcript>`/`<post>` in `tuning.md`
- Acceptance on the 20 videos (from `tuning.md`): `skim` ≤ 8 and `skip` ≥ 8 (or the Phase 1 alternative bound); no `watch`→`skip`; `ANeMTAvDlxs` stays `watch`, `XzjSx7u9mGw` and `1v7ldJiyH-Y` stay `skip`; every `skim` `verdict_reason` carries a `mm:ss` timestamp; on the 10 posts ≥ 3 `skip`, not all `skim`, no `watch`→`skip`
- Seam sweep greps: `grep -rn 'gdy przydatna jest jedna' src` empty; `git diff --stat main -- Dockerfile .dockerignore src/core/summarise/schema.ts src/core/db/migrations` empty
- Gate: lint, typecheck, Vitest = baseline 206 files / 3875 tests + 0 files / +2 tests (sandbox disabled), build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] `tuning.md` complete: before/after per id, every moved item named with both reasons, acceptance verdict per criterion, re-tune round (if any) recorded with its sha8s, call count ≤ 90; the new prompt text is Polish with tool names in English and changes only the `verdict` bullets
- [reviewer] Seam sweep: follow-ups with `Trigger:` lines, no stale rule text in `src/` or `AGENTS.md`, no third-party text in the repo
- [human] After the deploy: on /settings both prompts show the default (image) version active (no stored version hides the new text), and the /settings preview of 2–3 current-week items shows candidate verdicts the owner agrees with; then the W49 digest (2026-12-04) — „👀 Przejrzeć” holds only items worth opening, „⏭ Pomiń” only items to skip; closes H-001
- [human] Owner accepts the `skip` examples and the tie-break (research decision 2: model/benchmark impressions, release notes and quotes covered by the TL;DR go to „Pomiń” with one line) and the consequence that a `skip` video loses its TL;DR in the digest
- [human] PRD wording: the PRD § Business Logic sentence „„skim”, gdy przydatna jest jedna sekcja” (and `ai-digest-2-PLAN.md` § 4) now reads as „one section applicable this week beyond the TL;DR”; owner decides whether to update it through `/10x-prd` (not hand-edited)

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- `src/core/summarise/input.test.ts`: existing verdict-word rows + two guard rows (Phase 2).
- Hash consumers stay green unchanged (they compare with `imagePrompt(kind)` at run time).

### Integration Tests:

- None new. The live before/after runs on temporary roots are the behavioural evidence (`tuning.md`); the full E2E
  suite runs in impl-review and CI (seeded verdicts are fixtures, not model output).

### Manual Testing Steps:

1. Reviewer: read `tuning.md` against the criteria; check the prompt diff touches only the `verdict` bullets.
2. Owner (after deploy): /settings active versions and preview on 2–3 items; W49 digest.

## Performance Considerations

None at run time: the prompts grow by a few hundred characters per call. Tuning cost: ≤ 90 calls, about 0.08 USD
API-price estimate each (`tuning.md` rate), subscription quota.

## Migration Notes

No migration. Rollback of the image restores the old prompts; summaries made with the new prompt keep their verdicts
(`summaries.prompt_sha256` tells which prompt made each).

## References

- Research: `context/changes/verdict-skim-narrowing/research.md`; identity: `change.md`; source H-001 in
  `context/foundation/human-ledger.md`
- Precedent and format: `context/archive/2026-11-10-video-verdict-summary/` (`plan.md` Phase 5, row 5.8, `tuning.md`),
  `context/archive/2026-11-25-portal-error-counting/plan.md`
- Code: `src/core/prompts/summarise.md`, `src/core/prompts/summarise-post.md`, `src/core/summarise/input.ts`
  (`PROMPT_PATH`, `POST_PROMPT_PATH`), `src/core/summarise/input.test.ts`, `src/core/settings/effective.ts`
  (`effectiveSummariseConfig`), `src/core/run-summarise.ts` (`runSummarise`), `src/core/digest/render.ts`
  (`renderDigest`, `verdictOf`), `src/core/settings/operations.ts` (`MAX_PROMPT_CHARS`)

## Open Risks & Assumptions

- Sampling noise: one run per prompt version cannot separate prompt effect from noise on a single item; the criteria are
  a distribution shift with a wide margin plus anchors, and the before anchors measure the noise.
- The corpus is the W47 week's channels, not W47 itself; the owner's W49 read is the real check (row 2.8).
- Over-narrowing: genuinely useful one-section items may fall to `skip`; the hard guard catches only `watch`→`skip`, the
  owner's preview judges the rest.
- A prompt saved on /settings before the deploy keeps winning (`effectiveSummariseConfig`); row 2.8 checks it.
- Phase 2 is the heavy phase (prompt edits, ≤ 30 after calls, ≤ 30 re-tune calls, guard tests, gate, follow-ups);
  at ~300k context its agent writes the handoff after the after-run read-out and returns `NEEDS_CONTINUATION` — the
  roots in the scratchpad make the rest resumable (plan review F6).
- `git status --porcelain data/` is always empty because `data/` is gitignored; the mtime comparison is the real data
  guard (plan review F5).
- The scratchpad can be cleared between phases; Phase 2 re-checks the corpus and rebuilds it per research § 3 (a rebuilt
  corpus changes nothing about the ids but makes the before run stale — then Phase 2 reruns the before loop on the
  rebuilt corpus first, inside the 90-call cap, or records why it cannot).

## Autonomous decisions

- **Two phases as research proposed, both `impl`, `Full e2e in phase gate: no`.** Rejected: one phase (the before table
  would not be committed separately from the edit, blurring the baseline); `tdd` (model output, the guard is not a
  driver); a docs phase (no doc quotes the rule except the PRD and the owner's original plan). Would change it: Phase 2
  needing a re-tune round that does not fit one agent → split the re-tune into a Phase 3.
- **Target definition and tie-break from research § 4.** `[human-review]` — reads the PRD's „przydatna jest jedna
  sekcja” strictly as „applicable this week, beyond the TL;DR”; PRD text unchanged; `[human]` rows 2.9 and 2.10.
  Rejected: rewording `skim` only (keeps `skip` residual); a fourth verdict (not asked, decision A1). Would change it:
  the owner's preview showing good items pushed to `skip`.
- **No backfill of stored verdicts.** `[human-review]` (change.md decision 3). Rejected: `--force` in production (a
  production-only command, spends subscription). Would change it: the owner asking to regrade (follow-up 2).
- **Acceptance bounds from research § 5, with a fallback.** Unmet after one re-tune: keep the version only when the hard
  guards hold and video `skim` at least halved, else revert and block. Rejected: unlimited tuning rounds (cost, noise
  chasing); committing a prompt that moves a `watch` to `skip`. Would change it: the owner setting a target
  distribution.
- **Guard tests pin the tie-break sentence and the `skim` → `verdict_reason` clause only.** Rejected: pinning the whole
  prompt or a sha (every wording tweak would break tests that carry no meaning). Would change it: a later regression
  where another clause was dropped unnoticed.
- **PRD and `ai-digest-2-PLAN.md` not edited.** The PRD is skill-owned (`/10x-prd`); `ai-digest-2-PLAN.md` has never been
  edited since the repo's first commit (the owner's original plan). `[human]` row 2.10. Would change it: the owner asking
  to bring the plan file in line.
- **Gate in Phase 1 although only a record is committed**: the contract requires the local gate before every phase
  commit; it also proves the branch baseline Phase 2's delta is measured against.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Baseline verdicts on the HEAD prompts

#### Automated

- [x] 1.1 Corpus check prints `ok` and `0` before the run; after it, `root-before` has 30 `summaries` rows (or the `NEEDS_CONTINUATION` record), `summary_failures` empty or each failure named in `tuning.md` — 74f190b
- [x] 1.2 No `data/settings.db` in `root-before`; every per-item line and stored `prompt_sha256` shows `e3fad1a8` (videos) / `e3536bfd` (posts); `usage:` lines total ≤ 33 calls — 74f190b
- [x] 1.3 `data/ai-digest.db` mtime equal before and after; `git status --porcelain data/` empty; no `<transcript>`/`<post>` in `tuning.md` — 74f190b
- [x] 1.4 Deliberate break: `ANTHROPIC_API_KEY=x` summarise on `root-before` → exit 2, value not printed, `summaries` count unchanged; meta-check recorded — 74f190b
- [x] 1.5 Gate: lint, typecheck, Vitest = baseline 206 files / 3875 tests + 0, build, smoke 3100; E2E skipped — 74f190b

#### Manual

- [x] 1.6 [reviewer] `tuning.md` before table: 30 ids of `ids.txt` (or each missing one named), distribution counts add up, anchors compared with the archived `tuning.md`, no third-party text beyond titles and abridged reasons, call count ≤ 33 — 7fac098

### Phase 2: Narrow `skim` in both prompts, prove the shift, sweep

#### Automated

- [x] 2.1 Guard rows: `input.test.ts` green with +2 tests; hash consumers green unchanged — 2ead58a
- [x] 2.2 Deliberate break: tie-break sentence deleted from `summarise-post.md` → post guard row red; restored → green; meta-check recorded — 2ead58a
- [x] 2.3 After run: no `settings.db` in `root-after`; per-item lines and stored rows show the new sha8s; 30 `summaries` rows, 0 unexplained `summary_failures`; both roots ≤ 90 calls; `data/ai-digest.db` mtime unchanged; no `<transcript>`/`<post>` in `tuning.md` — 2ead58a
- [x] 2.4 Acceptance on 20 videos and 10 posts met per `tuning.md` (skim ≤ 8, skip ≥ 8 or the Phase 1 alternative bound; no watch→skip; anchors kept; every skim reason has `mm:ss`; posts ≥ 3 skip) ADAPT: also relative bounds — videos skim ≤ 5 (before 9), posts skim < 5, no watch→skip, anchors kept, concept-only skims `TWoS5Nmyoc8`, `k87Iqft91j8`, `r5iPi8RL7A8`, `9KvI-zg4mfo`, `0q0UbO4oqgQ` to skip unless the new verdict names an applicable part (orchestrator, 2026-11-26) — 2ead58a
- [x] 2.5 Seam sweep greps: old rule text gone from `src`; `Dockerfile`, `.dockerignore`, `schema.ts`, migrations unchanged — 2ead58a
- [x] 2.6 Gate: lint, typecheck, Vitest = baseline 206 files / 3875 tests + 0 files / +2 tests, build, smoke 3100; E2E skipped — 2ead58a

#### Manual

- [x] 2.7 [reviewer] `tuning.md` complete: before/after per id, every moved item named with both reasons, acceptance verdict per criterion, re-tune round (if any) recorded with its sha8s, call count ≤ 90; the new prompt text is Polish with tool names in English and changes only the `verdict` bullets — 7fac098 (re-tune round v2 `f2ebb397`/`6d868e99` by impl-review; video `watch` bullet tightened, see reviews/impl-review.md F2)
- [x] 2.8 [human] After the deploy: on /settings both prompts show the default (image) version active (no stored version hides the new text), and the /settings preview of 2–3 current-week items shows candidate verdicts the owner agrees with; then the W49 digest (2026-12-04) — „👀 Przejrzeć” holds only items worth opening, „⏭ Pomiń” only items to skip; closes H-001 — zweryfikowane 2026-12-04: właściciel potwierdził, że w W49 „👀 Przejrzeć” i „⏭ Pomiń” są trafne
- [x] 2.9 [human] Owner accepts the `skip` examples and the tie-break (research decision 2: model/benchmark impressions, release notes and quotes covered by the TL;DR go to „Pomiń” with one line) and the consequence that a `skip` video loses its TL;DR in the digest — decyzja właściciela 2026-11-26: przykłady `skip` i remis → `skip` przyjęte, film w „Pomiń” bez TL;DR; błąd = film, który bym otworzył, w „Pomiń” w W49 (H-052)
- [x] 2.10 [human] PRD wording: the PRD § Business Logic sentence „„skim”, gdy przydatna jest jedna sekcja” (and `ai-digest-2-PLAN.md` § 4) now reads as „one section applicable this week beyond the TL;DR”; owner decides whether to update it through `/10x-prd` (not hand-edited) — decyzja właściciela 2026-11-26: źródłem prawdy jest prompt; zdanie w PRD (i plan § 4) poprawić przez /10x-prd, follow-up 6 (H-053)

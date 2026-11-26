# Handoff — `verdict-skim-narrowing` (slice fix:verdict-skim-narrowing)

Written by the `/10x-research` step: `research.md` settles the tuning set (a frozen 30-item corpus in the scratchpad, ids
fixed), the `skim`/`skip` target, the acceptance criterion and a 2-phase shape. The next agent must not tune against
`data/` or the production portal, and must never run `summarise` without an id on the corpus (it would take every
waiting item): per-id calls only, on copies of the corpus under absolute literal paths.

## 1. State

| | |
|---|---|
| Branch | `feat/verdict-skim-narrowing`, cut from `main` at `000ded3` |
| Commits | 2 on the branch after this step: `2c16390` change identity, then `docs(verdict-skim-narrowing): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/verdict-skim-narrowing/research.md` | findings: rule = prompt text only, PRD reading, tuning corpus + procedure + cost, target definition (§ 4), acceptance (§ 5), consumers (no code change, § 6), tests (§ 7), proposed phases |
| `context/changes/verdict-skim-narrowing/change.md` | frontmatter only: `status: new` → `preparing`, `updated` |
| `context/changes/verdict-skim-narrowing/handoff.md` | this file |
| `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/22ddbaf4-50f2-499a-853a-9591be2762f8/scratchpad/corpus-2026-11-26/` | NOT in the repo: frozen corpus (`data/ai-digest.db` user_version 8, 31 `ok` transcripts, 28 accepted posts with text, 0 summaries; `data/channels.json`, `sources.yaml`, `ids.txt` with the 20 video + 10 post ids). Third-party text: never copy into the repo |
| `…/scratchpad/tune-root/` | NOT in the repo: the probe root the corpus was frozen from (same content plus WAL); disposable, ignore it |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/verdict-skim-narrowing` |
| `AI_DIGEST_ROOT=<abs tune-root> pnpm run fetch` (key from `.env`, not printed; sandbox disabled) | 7/7 channels ok, 39 new (16 accepted); 3/3 feeds ok, 69 new (28 accepted), `incomplete=1 page=1`; only the copy migrated |
| `AI_DIGEST_ROOT=<abs tune-root> pnpm run transcripts` | `ok=27 no_captions=0 unavailable=0 age_restricted=0 blocked=0 error=0` |
| `sqlite3 .backup` → corpus, `pragma integrity_check` | `ok`, `user_version` 8, `summaries` 0, `transcripts ok` 31 |
| `shasum -a 256` of both prompts | `summarise.md` `e3fad1a8` (= `tuning.md`), `summarise-post.md` `e3536bfd` |
| `data/` written? | no (read-only copy; `data/` files untouched) |
| Claude calls in this step | 0 (no `summarise` run) |
| Local gate | not run: docs-only step, no code changed |

## 4. Next command

`/10x-plan verdict-skim-narrowing`

## 5. Open

- Corpus lives in this session's scratchpad (absolute path in § 2). If it is gone, rebuild per `research.md` § 3 („If the
  corpus is gone”: temp `sources.yaml` with `max_age_days: 30`, same ids, never replacements chosen after seeing verdicts).
- Cost bound for implement: 60 Claude calls (30 before on HEAD prompts + 30 after), cap 90 with one re-tune round;
  subscription login only, `ANTHROPIC_API_KEY` unset; run in daytime, stop on a usage/rate-limit `stopped:` line
  (production's 05:00 nightly `summarise` shares the subscription).
- Risk: a prompt saved on /settings before the deploy keeps winning over the new image prompt
  (`src/core/settings/effective.ts` `effectiveSummariseConfig`); after the deploy the `summarise:` header must show
  `prompt=image/<new sha8>`.
- Human check for the plan (`[human]` row): the owner compares candidate vs stored on the /settings preview
  (`src/core/settings/preview.ts` `PreviewEvent` `done`) for 2–3 current items and reads the first digest built mostly
  with the new prompt (W49, 2026-12-04; W48 mixes old and new verdicts).
- Consequence to state in the plan: a video moved to `skip` renders as one line with `verdict_reason` in „⏭ Pomiń”
  (`src/core/digest/render.ts` `renderDigest`), so its TL;DR leaves the digest.
- Side observation, out of scope: `src/core/digest/render.ts` `verdictOf` files an unreadable summary under `skim`.

## 6. Autonomous decisions

1. **Tuning set = frozen local corpus of 20 videos + 10 posts, before/after per id on two root copies.** Rejected: a
   `[human]`-only check via the production /settings preview (the run cannot use production; no measurable
   distribution); the 4 `tuning.md` videos alone (too few to show a distribution); unbounded `summarise` (46 items, no
   fixed set). Why: W47 is unreachable; the same channels' 2026-11-16..23 output is the closest reproducible stand-in,
   anchors carry known verdicts. Would change it: W47 summaries becoming available locally — then compare on those.
2. **Target: `skim` needs a named, applicable-this-week part not covered by the TL;DR; `skip` gets positive examples and
   wins ties.** Rejected: only rewording `skim` (keeps `skip` residual and the bias toward `skim`); a fourth verdict or a
   schema change (not asked; A1 keeps three verdicts). Would change it: the owner's preview judgement showing good items
   pushed to `skip`. `[human-review]` — it reads the PRD's „przydatna jest jedna sekcja” strictly; PRD text unchanged.
3. **Acceptance: on 20 videos `skim` ≤ 8 and `skip` ≥ 8, no `watch`→`skip`, anchors keep `watch`/`skip`, each `skim`
   names its part; posts ≥ 3/10 `skip`.** Rejected: an exact target distribution (sampling noise on single items). Why:
   W47 was 82 % `skim`; halving is visible and leaves room for real one-section items. Would change it: the before run
   already meeting the bound (then tighten to „`skim` share halves from before”).
4. **Two phases, both `Driver: impl`, `Full e2e in phase gate: no`; no docs phase.** Rejected: `tdd` (behaviour is model
   output; the guard assertion in `input.test.ts` is not a red-green driver); a docs phase (`AGENTS.md` holds no rule
   text; foundation docs are skill-owned). Would change it: the plan finding a doc that quotes the verdict rule.
5. **Feasibility probe ran `fetch` + `transcripts` (no Claude call) on a temp root.** Within the step prompt's allowance;
   `YOUTUBE_API_KEY` passed through the process environment, never printed or written.

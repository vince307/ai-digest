# Handoff — `verdict-skim-narrowing` (slice fix:verdict-skim-narrowing)

Written by the `/10x-new` step: the change folder and `change.md` (source H-001, claim table, follow-ups, decisions)
exist; nothing else. The next agent must not tune against `data/` or the production portal: any live `summarise` runs on
a temporary `AI_DIGEST_ROOT` under the scratchpad with a COPIED database (profile § 8).

## 1. State

| | |
|---|---|
| Branch | `feat/verdict-skim-narrowing`, cut from `main` at `000ded3` |
| Commits | 1 on the branch after this step: `docs(verdict-skim-narrowing): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| Progress rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/verdict-skim-narrowing/change.md` | identity; `## Source` (H-001 verbatim, row 5.8 reversed), claim/repo/correction table, follow-up triage, `## Autonomous decisions` |
| `context/changes/verdict-skim-narrowing/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/verdict-skim-narrowing` |
| read-only copy of `data/ai-digest.db` to the scratchpad, `sqlite3` queries | `user_version` 3, `summaries` 0 rows, `transcripts` 4 `ok`, no `post_texts`; `data/` not written |
| grep of tests for prompt text / hashes | only `src/core/summarise/input.test.ts` (verdict words present); hashes compared to `imagePrompt()` at run time |
| Local gate | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research verdict-skim-narrowing`

## 5. Open

- ARTIFACT GAP (soft): no stored W47 summaries or blog post texts are reachable locally (`data/ai-digest.db` is at
  `user_version` 3 with 4 tuning transcripts; production data only via the owner). Research must decide the tuning
  corpus: the 4 `tuning.md` videos (`context/archive/2026-11-10-video-verdict-summary/tuning.md`) plus a fresh fetch on a
  temporary root (needs `YOUTUBE_API_KEY`, network, subscription login), or a `[human]` verdict check.
- Risk: a prompt saved on /settings before the deploy stays active and hides the new image prompt
  (`src/core/settings/effective.ts` `promptOf`); the `summarise:` header `prompt=<data|image>/<sha8>` reveals it.
- Side observation: `src/core/digest/render.ts` `verdictOf` puts an unreadable summary under `skim`; not in scope.
- Follow-ups triaged in `change.md` § Open follow-ups (none in scope; video-verdict #6 procedure reused).

## 6. Autonomous decisions

See `change.md` § Autonomous decisions: (1) next step research, not plan/frame; (2) scope = both image prompts, no
code, no migration, no UI; (3) no backfill of stored verdicts `[human-review]`; (4) tuning corpus left to research.
Each names what would change it.

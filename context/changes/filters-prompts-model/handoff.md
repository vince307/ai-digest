# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-new` step: the change folder exists with `change.md` (status `new`), claims checked against the
repo at `31add89`, store default, owner decisions with defaults and follow-up triage. The next agent must not get
wrong: the old `Trigger: S-07` follow-ups in archives dated ≤ 2026-11-11 name the **phase-1** S-07
(`automatic-friday-run`), not this slice; and `src/core/summarise/input.ts` reads prompt files through
`import.meta.url`, so it must never enter a module the item page bundles.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model`, cut from `main` at `31add89` |
| Commits | 1 on top of `31add89`: `docs(filters-prompts-model): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit (no other file touched) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/filters-prompts-model/change.md` | identity; claim/repo/correction table; where filters, prompts and the model live today; migration and `deploy/` expectations; owner decisions with defaults (`[human]` candidates); design and copy sources with DESIGN-GAPs; triggered follow-ups; suggested phase cut; `## Autonomous decisions` 1–9 |
| `context/changes/filters-prompts-model/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/filters-prompts-model` |
| kebab-case + uniqueness of `filters-prompts-model` (`context/changes/`, `context/archive/`) | pass: no prior folder |
| `grep -n 'Trigger:' context/archive/*/follow-ups/review-fixes.md` filtered on S-07/prompt/model/filter | 40 lines read; triage in `change.md` § Open follow-ups |
| `git show e15980e:context/foundation/roadmap.md` § S-07 | phase-1 S-07 = „Automatyczny piątkowy run” (`automatic-friday-run`) — confirms the ID collision |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline on main after audit-fixes-ob158 `31add89` inherited, unverified here) |

No deliberate break: nothing executable was written.

## 4. Next command

`/10x-research filters-prompts-model`

## 5. Open

- **Research questions** (from `change.md`): (a) store for prompt versions + model — `data/settings.db` own track
  (default, decision 4) vs files under `data/prompts/`; confirm the engine container can read a portal-created file
  under the server mounts/uids (`deploy/systemd/ai-digest-run.sh` mounts, runbook § 16); (b) exact allow-listed model
  ids from `node_modules/@anthropic-ai/claude-agent-sdk/*.d.ts` and the Claude API reference (never guessed);
  (c) how a portal preview builds the user message without importing `src/core/summarise/input.ts` into a page bundle
  (sibling of `src/core/chat/share.ts` `runShareGeneration`, which reads `share.md` the same way); (d)
  `next.config.ts` `outputFileTracingIncludes` must add `summarise.md`, `summarise-post.md` and the new migration dir;
  (e) the `setFilters` operation beside `src/core/sources/operations.ts` `addSource`/`removeSource` under
  `withSourcesLock`; (f) backup: `src/core/run-backup.ts` snapshot of the new store plus the allow-lists
  `SNAP_FILE_RE`/`SUMS_LINE_RE` in `deploy/systemd/ai-digest-run.sh` and `SUMS_LINE_RE` in
  `deploy/home/ai-digest-pull.sh`.
- **Carried risk**: a rollback to the previous image silently reverts the summarise prompt and model to the image
  defaults (the previous image never opens the new store); filters survive in `data/sources.yaml`. The plan must name
  it and never add keys to `sources.yaml` (`z.strictObject` in `src/core/config/sources.ts` `parseSources`).
- **`[human]` candidates** (`change.md` § Owner decisions): models offered, history depth (20), apply-at-once, preview
  budget, filter bounds, prompt cap, DESIGN-GAP acceptance, installer re-run + home pull script update.
- **DESIGN-GAPs** to place in code later: settings page layout on the board; filters, model, preview, version list and
  restore controls and copy (`designs/DESIGN.md` § Settings has only the section index and a prompt editor);
  nav label „Ustawienia” for `src/components/reading-desk/nav.ts`.
- **Follow-ups**: `2026-11-10-video-verdict-summary` #6 (model bump → preview, design input), #3 (verdict comparison,
  partly via preview), #8 (`buildUserMessage` header whitespace — plan candidate); `2026-11-16-portal-sources` #4 out.

## 6. Autonomous decisions

Recorded in full (chosen, rejected, why, what would change the answer) in `change.md` § Autonomous decisions 1–9.
Summary:

1. Next step `/10x-research` (fixed by the step prompt) over the skill's default `/10x-plan`; would change: nothing.
2. PRD = `prd-v2.md`; would change: a PRD merge.
3. Prompts in scope: `summarise.md`, `summarise-post.md`; `share.md`/`chat.md` out; would change: owner asks.
4. Store: filters in `data/sources.yaml`, prompts + model in new `data/settings.db`; would change: research finds the
   engine cannot read it under server mounts, or files are materially simpler.
5. Model: closed allow-list, summarise only; would change: owner wants chat on the selector.
6. CLI `settings` entry for FR-015 (plan may trim to `show` + `restore`); would change: owner says a file edit suffices.
7. Preview never writes, counts against `CHAT_DAILY_TURNS`, refused like chat; would change: owner wants a free budget.
8. No new readiness/Friday alarm; `deploy/` change limited to backup allow-lists; would change: engine fails hard on an
   unreadable store.
9. No roadmap status edit in `/10x-new` (skill does not own it).

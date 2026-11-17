# filters-prompts-model — Plan Brief

> Full plan: `context/changes/filters-prompts-model/plan.md`
> Research: `context/changes/filters-prompts-model/research.md`

## What & Why

Roadmap S-07 (FR-011): the owner changes the filters, the two summarise prompts and the summarise model in the portal,
previews a candidate prompt on a chosen item before saving, and restores an earlier version — instead of editing the repo
and deploying. The engine keeps reading the settings on every run without the portal (FR-014), and the CLI stays an
emergency entry to the same operations (FR-015).

## Starting Point

Prompts are files baked into the image (`src/core/prompts/summarise.md`, `summarise-post.md`), the model is a code
constant (`SUMMARY_MODEL = claude-sonnet-5-5`), and the filters already live outside the image in `data/sources.yaml`
but nothing edits them. S-05 left a proven pattern for a portal-written optional SQLite file (`share.db`) and for a
guarded, budgeted model call reached only from an SSE route.

## Desired End State

`/settings` „Ustawienia” with Filtry, Model and Prompty (editor, 20-version history, restore, default, preview beside the
stored summary). The nightly `summarise` uses the active prompts and model and names their source in its header; a
missing or broken store falls back to the image defaults without stopping the run. Backups carry the new file when it
exists.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Store | `data/settings.db`, own track; filters stay in `sources.yaml` | Previous image never opens it; no new key the old strict schema would refuse | Research R1 |
| Engine read | once per `summarise` process; fault → image defaults + `settings=<word>` | A settings fault must not stop nightly summaries | Research R2/R3 |
| Alarm | header word only; no readiness line, no Friday word | Fallback keeps the run whole; page shows „niedostępne” | Research R4 |
| Models | closed list `claude-sonnet-5-5` (default), `claude-opus-5-5`; chat keeps own constant | A typo cannot stop the run; Opus access is a `[human]` check | Research R5/R6 |
| Preview | SSE route, new single-attempt adapter, chat guards, counted in `CHAT_DAILY_TURNS`, no summary write | Summariser retries and ignores limit events; one shared budget protects the night | Research R7 + Plan |
| History | prompts only, 20 per kind, restore copies forward; model/filters current values | „Previous version” is about prompts; avoids two stores per field | Plan |
| Filter bounds | operation refusals: `min_duration_sec` 1–3600, `max_age_days` 1–60 | Schema unchanged for rollback | Research R9 |
| Rollout window | backup includes `settings.db` only when present; owner reinstalls `deploy/` + copies pull script before the first save | Old installed scripts refuse an unknown file | Plan |
| CLI | `settings show|set-filters|set-model|restore|default` | Emergency path is going back, not authoring | Plan |

## Scope

**In scope:** settings track/store/operations, `setFilters`, CLI, engine read + header, backup + both `deploy/` regexes,
`ad-ops-root` journal words, preview adapter/operation/route, `/settings` page and nav, E2E fake structured branch, docs,
E2E specs, visual gate.

**Out of scope:** `share.md`/`chat.md` editing; model or filters history; re-summarising on save; readiness/Friday alarm;
engine-track migration; file-based prompt save on the CLI; persistent summary history.

## Architecture / Approach

`src/core/settings/` (defaults, models, operations, effective, preview-agent, preview) over `src/core/db/settings.ts`.
Engine: `defaultRunSummariseDeps` → `effectiveSummariseConfig` → `createAgentSummariser({prompt, model})`. Portal: page
and Server Actions import only bundle-safe modules; `POST /api/settings/preview` alone reaches `preview.ts` (which imports
`summarise/input.ts`), guarded by a module-graph test.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Store, operations, filters, CLI (tdd) | `settings.db`, save/restore/default/model, `setFilters`, `pnpm run settings` | a reader creating the file |
| 2. Engine read, backup, `deploy/`, packaging (tdd) | nightly uses active settings; backup + regexes; image smoke | silent change when the store is absent |
| 3. Preview (tdd, full E2E) | guard split, shared budget, adapter, route, fake branch, journal words | preview writing before refusals or retrying |
| 4. `/settings` page (impl, full E2E) | forms, editor, versions, preview pane, nav, tokens | bundle trap through `input.ts` |
| 5. Seam sweep + docs (impl) | AGENTS.md, runbook §§ 13, 15–17, seed, follow-ups | stale docs |
| 6. E2E + visual (e2e, full E2E) | S07-E1…E4, screenshots both themes/widths | — |

**Prerequisites:** S-06 and S-03 done; `main` at `31add89`.
**Estimated effort:** ~6 agent sessions, one per phase.

## Open Risks & Assumptions

- Rollout window: if the owner saves before reinstalling, nightly backups fail with an alert mail and a Friday
  `backup-stamp` alarm after 48 h; no data loss; the reinstall ends it.
- Rollback to `31add89`: image prompts + `claude-sonnet-5-5`, no `/settings`, filters kept; `settings.db` untouched for
  a roll-forward.
- `claude-opus-5-5` on the subscription is unverified until the owner's live preview.
- Layout and copy are DESIGN-GAPs (the board has no settings screen).

## Success Criteria (Summary)

- The owner edits a prompt, previews it on an item beside the stored summary, saves it, and the next night's summaries
  carry its hash; restore and default work.
- No `settings.db` → engine output unchanged except `settings=absent` in the header.
- Backups and pulls carry `settings.db` after the reinstall; no Claude call in any test.

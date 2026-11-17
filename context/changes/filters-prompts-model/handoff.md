# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-research` step: `research.md` answers (a)–(h) with anchors and decisions R1–R9; `change.md` is now
`preparing`. The next agent must not get wrong: `settings.db` is read by the **engine** (unlike chat.db/share.db), so a
bad store must fall back to the image prompt/model with a visible `settings=<word>` header word (R3), and the preview
module that imports `src/core/summarise/input.ts` must be reachable only from the API route, never from the settings
page or its Server Actions.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model`, cut from `main` at `31add89` |
| Commits | 2 on top of `31add89`: change identity; `docs(filters-prompts-model): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a — no `plan.md` yet |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/filters-prompts-model/research.md` | research (a)–(h): store design + rollback, engine seam, filters write path, model ids, preview path, portal shape, `deploy/` changes, six phases with drivers; `## Autonomous decisions` R1–R9 |
| `context/changes/filters-prompts-model/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/filters-prompts-model/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/filters-prompts-model` |
| spot-check of worker anchors (`grep` of `SNAP_FILE_RE`/`SUMS_LINE_RE`, `CHAT_MODEL`, `chatAvailability` `no_context`, `CHAT_DAILY_TURNS`, `outputFileTracingIncludes`, `NavLink.href`, `ad-ops-root` journal regex, `PROMPT_PATH`, `check_fail share-db`) | all matched the reported symbols |
| `git grep 'settings\.db\|settings-migrations' main` | only archived docs (`2026-11-16-portal-sources`) — the previous image's code never opens the file |
| SDK version / model typing (`sdk.d.ts` `Options.model`, `ModelInfo`, `supportedModels`) | 0.3.322; `model?: string`; ids named only in doc examples |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline on main after audit-fixes-ob158 `31add89` inherited, unverified here) |

No deliberate break: nothing executable was written.

## 4. Next command

`/10x-plan filters-prompts-model`

## 5. Open

- **Carried risk (rollback)**: the previous image never opens `settings.db`; during a rollback nightly summaries use the
  image `summarise.md`/`summarise-post.md` and `claude-sonnet-5-5`, the portal has no settings page, filters stay as
  saved (`data/sources.yaml`), snapshots lack `settings.db`. Plan must state it (research § (a)).
- **Bundle trap**: the plan must prove with `pnpm build` + smoke that `src/app/settings/**` does not import
  `src/core/summarise/input.ts` (`PROMPT_PATH`), and decide where the editor's default prompt text is read.
- **Guard split**: `src/core/chat/guards.ts` `chatAvailability` refuses `no_context` without a stored summary; the
  preview needs the run/window/pause/budget part without it, plus `countPreviewsSince` in the budget sum.
- **E2E fake**: `src/core/chat/e2e-query.ts` has no `structured_output` branch; the preview needs one.
- **Seed**: `tests/e2e/support/engine-seed.ts` `seedEngineRoot` must also delete `data/settings.db`.
- **Follow-up watch**: `context/archive/2026-11-16-team-summary-share/follow-ups/review-fixes.md` „`runBackup` fails the
  whole snapshot on a newer optional database” — fires at a first `settings-migrations/0002`, not here.
- **`[human]` rows** (carry into `plan.md` Progress): model allow-list (`claude-opus-5-5` subscription access
  unverified), history depth 20, preview budget, filter bounds (`min_duration_sec` lower bound 1, not 0 — schema
  `positive()`), prompt cap 32 000, DESIGN-GAP acceptance from screenshots, re-run installer (`deploy/` regexes and
  `ad-ops-root` journal words) and update the home pull script before the first `settings.db` exists on the server.
- **DESIGN-GAPs**: settings layout on the board, filters/model/preview/version list/restore controls and copy; nav label
  „Ustawienia” (kit) in `src/components/reading-desk/nav.ts` `NAV_LINKS`; `designs/DESIGN.md` § Settings sizes need
  tokens (`scripts/ui-literals.test.ts`).

## 6. Autonomous decisions

Full text (chosen, rejected, why, what would change the answer) in `research.md` § Autonomous decisions. Summary:

1. **R1** store `data/settings.db` (own track), not files under `data/prompts/`; would change: a server-side shell-edit
   need.
2. **R2** engine reads via the store's exists-check + `openDatabase` (migrates older, never creates), not the read-only
   opener; would change: a rule forbidding the engine to migrate a portal file.
3. **R3** unreadable/newer store → fallback to image defaults + `settings=<word>`, exit unchanged; would change: owner
   prefers a hard stop.
4. **R4** no `settings_db=` readiness line, no Friday alarm; would change: R3 flipped.
5. **R5** `CHAT_MODEL` own literal; model setting summarise-only; would change: owner wants chat on the selector.
6. **R6** allow-list `claude-sonnet-5-5` + `claude-opus-5-5` (SDK-named ids only); would change: `[human]` row or
   `supportedModels()` result.
7. **R7** preview = SSE route `POST /api/settings/preview` + `previews` row counted against `CHAT_DAILY_TURNS`, no
   summary write; would change: owner wants a free preview budget.
8. **R8** preview picker = recent items with usable text, stored summary beside the candidate; would change: design
   input putting it on the item page.
9. **R9** filter bounds as operation refusals, schema unchanged; would change: owner bounds row.
10. Research delegated to three read-only workers (store/deploy, engine/preview, filters/portal); key anchors re-checked
    locally (§ 3). Would change: nothing.

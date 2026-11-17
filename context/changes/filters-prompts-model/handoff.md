# Handoff — `filters-prompts-model` (slice S-07)

Written by the `/10x-plan` step: `plan.md` (6 phases, 31 Progress rows) and `plan-brief.md` exist, `change.md` is
`planned`, the roadmap row S-07 is `planning`. The next agent must not get wrong: the preview gets its **own**
single-attempt adapter (`src/core/settings/preview-agent.ts`), not `createAgentSummariser` (which retries and ignores
`rate_limit_event`), and `settings.db` must be created only by a write operation after every refusal — never by a reader.

## 1. State

| | |
|---|---|
| Branch | `feat/filters-prompts-model`, cut from `main` at `31add89` |
| Commits | 4 on top of `31add89`: change identity; research; `docs(filters-prompts-model): plan`; handoff row-count fix |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/filters-prompts-model/plan.md` | full plan: 6 phases with `Driver:` / `Full e2e in phase gate:`, deliberate breaks, rollout window and rollback in § Critical Implementation Details, `## Autonomous decisions`, `## Progress` |
| `context/changes/filters-prompts-model/plan-brief.md` | two-page brief |
| `context/changes/filters-prompts-model/change.md` | frontmatter `status: planned` |
| `context/foundation/roadmap.md` | S-07 status `proposed → planning` (table row and body), `updated: 2026-11-17` |
| `context/changes/filters-prompts-model/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/filters-prompts-model` |
| Success Criteria ↔ Progress count per phase (awk over `plan.md`) | 1:3A/1M, 2:4A/3M, 3:4A/2M, 4:3A/1M, 5:3A/1M, 6:2A/4M — identical in both |
| `grep -c '^Driver:'` / `'^Full e2e in phase gate:'` | 6 / 6 |
| Anchors re-checked for the plan | `publish_backup` → `publish_fail` → `die` (exit 3) and `OnFailure=ai-digest-alert@%n.service` in `ai-digest-backup.service`; `runBackup` clears `backup-staging` each run; pull script exit 1 without ack; `createAgentSummariser` `MAX_ATTEMPTS` 2, no `rate_limit_event`; `chatAvailability` order; `createE2eQuery` keys on `params.prompt` only; `outputFileTracingIncludes` lacks the summarise prompts |
| lint / typecheck / unit / build / smoke / e2e | not run: docs-only step, no code changed (baseline on main after audit-fixes-ob158 `31add89` inherited, unverified here) |

No deliberate break: nothing executable was written.

## 4. Next command

`/10x-plan-review filters-prompts-model`

## 5. Open

- **Rollout window** (plan § Critical Implementation Details): owner must reinstall `deploy/` and copy the pull script
  before the first save in `/settings`; otherwise nightly backup refused (`publish refused: unexpected staged file`, alert
  mail, Friday `backup-stamp` after 48 h; no data loss). Row 2.7 `[human]`.
- **Rollback** to `31add89`: image prompts + `claude-sonnet-5-5`, no `/settings`, filters kept, `settings.db` untouched.
- **Bundle trap**: `src/app/settings/**` must not reach `src/core/summarise/input.ts` or `src/core/settings/preview.ts`;
  guarded by `src/app/settings/settings-imports.test.ts` (Phase 4). Fallback if the bundle-safe default path fails: a
  route-only `GET /api/settings/default/<kind>` (decision 10).
- **`[human]` rows**: 2.7 reinstall + pull script; 3.6 preview budget/refusals and model list, live `claude-opus-5-5`
  check after the token; 6.5 DESIGN-GAP layout/copy, nav label, history depth 20, filter bounds, prompt cap 32 000; 6.6
  post-reinstall save → journal → header → backup meta → pull ack.
- **`[visual]`**: row 6.4 (eleven states, light + dark, 1280 + 400 px).
- **DESIGN-GAPs** (recorded in `change.md` in Phase 4): settings layout, filters/model/preview/version list/restore
  controls and copy, model labels.
- **Follow-ups** to create in Phase 5 (`follow-ups/review-fixes.md`): `supportedModels()` check, model/filters history,
  persistent summary history, the `runBackup` newer-optional-db follow-up re-armed for `settings-migrations/0002`.

## 6. Autonomous decisions

Full text in `plan.md` § Autonomous decisions. Summary:

1. Preview adapter new, not the summariser with a runtime option — the summariser retries and misses limit events.
   Would change: the summariser gaining abort/single-attempt/limit-event handling.
2. History for prompts only; model and filters are current values. Would change: owner asks for their undo.
3. Rollout window: backup includes `settings.db` only when present + owner order „reinstall before first save”; failure
   mode stated. Rejected: a portal gate or a flag. Would change: owner unable to reinstall first → `portal.env` flag.
4. `settings=<word>` header only, no readiness/Friday alarm (R4). Would change: owner wants a mail on a store fault.
5. CLI `show|set-filters|set-model|restore|default`, no file save. Would change: owner authoring prompts on the server.
6. Preview picker per kind, 20 newest with usable text (R8). Would change: design puts preview on the item page.
7. `CHAT_MODEL` own literal; allow-list Sonnet 5.5 + Opus 5.5 (R5/R6). Would change: live preview not reporting Opus.
8. Seam sweep (Phase 5) before the E2E phase (6) — step prompt rule. Would change: nothing.
9. Phase 3 runs full E2E (it adds a route). Would change: nothing.
10. Default prompt text via `settings/defaults.ts` with the `db/share.ts` path form. Would change: build cannot resolve
    it → route-only read.
11. Skill checkpoints (complexity, questions, phase approval) decided in place from research; no `AskUserQuestion`.
    Would change: nothing — the run contract forbids asking.

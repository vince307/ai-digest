# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-research portal-sources` step of run `2026-11-15-obsfix4-s04-s06-s05`. Research is complete
(`research.md`, `status: complete`); no code yet. The one thing the next agent must not get wrong: **keep the snapshot
file name `sources.yaml` (content = the effective store) — a new file name in the backup set breaks the installed
wrapper's `publish_backup` and the home `ai-digest-pull.sh` until [human] reinstall/copy.** The store is
`<root>/data/sources.yaml`, created on the first add/remove, read through one resolver that falls back to
`<root>/sources.yaml`.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | 2 on the branch: `docs(portal-sources): change identity (autonomous run)`, `docs(portal-sources): research` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the three files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-sources/research.md` | source-backed answers to unknowns a–g, recommendations, rejected options, coarse phase table, open questions |
| `context/changes/portal-sources/change.md` | frontmatter only: `status: new → preparing`, `updated` (metadata guard) |
| `context/changes/portal-sources/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-sources` (observed) |
| `grep -n "SNAP_FILE_RE=\|SUMS_LINE_RE=" deploy/systemd/ai-digest-run.sh deploy/home/ai-digest-pull.sh` | both accept exactly `data/(ai-digest\|chat).db`, `sources.yaml`, `meta`, `digest/…` (observed) |
| `grep -n meta deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh` | `meta` checked by name only, content never parsed (observed) |
| `src/core/run-backup.ts` `runBackup`, `src/core/fs-atomic.ts` `writeFileAtomic`, `src/core/config/sources.ts` `schema` (`.min(1)`), `src/core/run-add-source.ts` `findAlias` | read in this step; AS-4 warn+continue confirmed |
| Three read-only research sub-agents (engine store; deploy/backup chain; UI/SSRF/PRD) | all completed; decisive anchors spot-checked above |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |
| Lessons file | absent in the foundation folder; nothing to apply |

## 4. Next command

`/10x-plan portal-sources`

## 5. Open

- **Owner decision / [human]:** `YOUTUBE_API_KEY` in `/opt/ai-digest/portal.env` for channel adds from the portal
  (runbook § 7 and § 16 step 5 say today the portal never sees it). Until then channels are refused in the portal
  with a visible reason; blogs work. Readiness: an informational line only (shell parsers in `ai-digest-run.sh`
  `portal_ready` and `deploy/ops/ad-ops-root` ignore unknown lines).
- **Owner / PRD silent:** a removed source's already-accepted items still go through summarise and the next digest
  (`src/core/db/digests.ts` selects by `filter_status`). Recommended: accept, say it in the runbook/copy.
- **Plan decisions:** SSRF guard depth (DNS pre-check per redirect hop vs adding `undici` for a connect-time hook);
  E2E for a successful blog add (Vitest with a fake `fetchImpl` recommended; the guard refuses loopback fixtures);
  lock file `data/sources.yaml.lock` stale timeout.
- **Runbook edits required** (no script change): § 17 restore must write the snapshot `sources.yaml` to
  `root/data/sources.yaml` (or delete it) so a stale data copy does not shadow the restored list; rollback note: during
  a rollback add sources only after roll-forward (previous-image `add-source` writes `<root>/sources.yaml`, shadowed
  later). New `portal: source_add|source_remove` events need `deploy/ops/ad-ops-root` `runs` filter + `AGENTS.md`;
  the installed copy drops them until reinstall (invisible, not breaking).
- **Follow-ups:** observability-fixes 7 (AS-4, AS-10) and 8 (AS-5) in scope, confirmed in `src/core/run-add-source.ts`.
  db-offsite-backup #1 stays **out** (the backup set does not change under the recommendation).
- **DESIGN-GAPs expected** (none written yet): route/nav label `/sources` „Źródła”, add form copy, all result
  messages, both themes and 400 px; `ConfirmDelete` copy verbatim from `designs/src/components/reading-desk/primitives.tsx`.
- **Unverified:** whether item-chat's [human] reinstall + pull-script copy happened (irrelevant if the snapshot name is
  kept); portal uid write access under `root/data` on the server (chat.db precedent says yes).

## 6. Autonomous decisions

- **Store = YAML at `<root>/data/sources.yaml`, seed-on-write, resolver with fallback to `<root>/sources.yaml`**
  (chosen). Rejected: `settings.db` track (fourth track, new snapshot name → [human] ordering, same rollback
  divergence), `ai-digest.db` 0009 (portal must not write the engine DB), `portal.db` (not backed up), rw mount of
  `root` (wrapper reinstall; rename onto a bind-mounted file fails), seeding in `fetch` (useless write per run). Would
  change: S-07 requiring prompt history/versioning in this slice, or the owner wanting sources out of files.
- **Backup keeps the name `sources.yaml` with the effective content** (chosen) over adding `data/sources.yaml` to the
  regexes (needs reinstall + home copy first, `chat.db` precedent). Would change: a need to back up both files
  separately (e.g. to diff root vs data after a rollback).
- **Edits allowed during a scheduled run** (fetch reads once; next run picks them up); rejected: refusing on
  `run-active`. Would change: the owner asking for it, or a fetch that re-reads sources mid-run.
- **Lost-update guard = short `O_EXCL` lock file + re-read + re-apply edit** (network checks outside it); rejected:
  content-hash CAS alone (narrow but real race between check and rename). Would change: moving the store to SQLite.
- **`/sources` „Źródła” page** over `/settings` „Ustawienia” (kit nav) — matches the dashboard card; S-07 owns
  settings. Would change: the owner choosing one settings page for everything.
- **SSRF guard applies to the add check in both CLI and portal** (one operation, FR-015). Would change: the plan
  finding the CLI must reach intranet feeds (none in `sources.yaml` today).
- Skill's interactive scope questions skipped (unattended run); scope derived from `change.md`.

# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-new portal-sources` step of run `2026-11-15-obsfix4-s04-s06-s05`. The slice has its identity
(`change.md`: roadmap corrections, design sources, migration stance, triggered follow-ups, production risks); no code
yet. The one thing the next agent must not get wrong: **the portal mounts the engine root read-only
(`/srv/engine`, only `root/data` read-write), so it cannot write `<root>/sources.yaml` today** — the store choice drives
the backup chain, rollback behaviour and any [human] server step.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | 1 on the branch: `docs(portal-sources): change identity (autonomous run)` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (only the two files below were staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-sources/change.md` | change identity: roadmap claim → repo now → correction table, design sources + expected DESIGN-GAPs, migration stance, triggered follow-ups with scope, seven production risks, `## Autonomous decisions` |
| `context/changes/portal-sources/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-sources` (observed) |
| `grep -n -i "Trigger:.*\(S-06\|portal-sources\|sources\|źródł\)" context/archive/*/follow-ups/review-fixes.md` | 9 hits; scoped in `change.md` (observability-fixes 7, 8 in; db-offsite-backup 1 conditional; failed-item-retries 7 out as a phase-1 name collision; markdown-weekly-digest 1, 2, 8 already closed) |
| Repo checks behind the corrections | `deploy/systemd/ai-digest-run.sh` `mode_portal` (`-v "$APP_DIR/root:/srv/engine:ro"`, `root/data` rw), `PORTAL_FLAGS`; `src/core/status/engine-root.ts`; `src/core/run-backup.ts` (requires `sources.yaml`); `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`; `deploy/README.md` § 7 (`sources.yaml` copied once by hand, `portal.env` has no `YOUTUBE_API_KEY`); `src/core/run-add-source.ts` (no remove command exists) |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |
| Lessons file | absent in the foundation folder; nothing to apply |

## 4. Next command

`/10x-research portal-sources`

## 5. Open

- **Store choice** (research): (A) YAML under `root/data`, seeded once by the engine from `root/sources.yaml` — the
  leaning; (B) a new `settings.db` track under `root/data`. Rejected: `ai-digest.db` 0009, `portal.db`, a rw mount of
  `root`. Must be read by `src/core/run-fetch.ts`, `src/core/status/dashboard.ts`, `src/core/run-backup.ts`,
  `src/core/run-add-source.ts`.
- **FR-015:** a `remove-source` engine operation + CLI command is needed; `runAddSource` must become a reusable
  operation with a structured result (portal Server Action and CLI share it).
- **Backup chain:** a new file under `root/data` must join `run-backup.ts`, `ai-digest-run.sh` `publish_backup` and
  `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` — [human]: copy the new pull script to the home device before the
  first snapshot carries the file (runbook § 17, `chat.db` precedent).
- **[human] / owner decision:** `YOUTUBE_API_KEY` in `/opt/ai-digest/portal.env` for channel adds from the portal;
  without it channels are gated, blogs work.
- **Rollback divergence:** the previous image reads `root/sources.yaml` only; portal edits vanish to the engine until
  roll-forward.
- **Lost update:** two writers (portal, server CLI) — follow-up observability-fixes 8 in scope.
- **DESIGN-GAPs expected** (none added yet): route/nav label, add form, refusal/temporary/key-missing/success copy,
  both themes and 400 px. `ConfirmDelete` copy from the kit `designs/src/components/reading-desk/primitives.tsx`.
- Follow-ups: see `change.md` § „Follow-ups whose `Trigger:` names this slice”; none written to a
  `follow-ups/review-fixes.md` yet.

## 6. Autonomous decisions

- **Next step `/10x-research`** over the skill's default `/10x-plan` — fixed by the step prompt; store, mount, backup
  and key questions need code reading. Would change: nothing (prompt-fixed).
- **Store leaning A (YAML under `root/data`)** as the research hypothesis — keeps the parser/writer, the
  human-editable emergency path and avoids a new track the previous image must tolerate; no mount change. Rejected:
  engine migration 0009, `portal.db`, rw mount. Would change: research showing a DB store is clearly simpler for the
  lost-update guard or for S-07's prompt history (then B).
- **`remove-source` CLI in scope** (FR-015). Would change: the owner accepting portal-only removal.
- **Channel adds gated on the key in `portal.env`** rather than unchecked adds or `secrets.env` in the portal. Would
  change: the owner refusing the key (channels stay CLI-only; outcome narrowed in roadmap/PRD).
- **Follow-up scope** as in `change.md` (7, 8 in; F-02 #1 only if the backup set changes; failed-item-retries 7 out
  as a phase-1 S-06 name collision). Would change: the plan not touching `run-add-source.ts` / the backup set.
- **Enable/disable toggle out of scope** (not in FR-010). Would change: the owner asking for it.
- **Skill's clipboard/next-step display** skipped (unattended run); the skill's STOP-and-wait points were decided
  here.

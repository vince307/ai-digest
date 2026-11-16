# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-plan portal-sources` step of run `2026-11-15-obsfix4-s04-s06-s05`. `plan.md` (5 phases, all
`[ ]`) and `plan-brief.md` exist; no code yet. The one thing the next agent must not get wrong: **the snapshot keeps
the file name `sources.yaml` (content = the effective store) and `deploy/home/ai-digest-pull.sh` /
`deploy/systemd/ai-digest-run.sh` stay byte-identical to `c538ca8` — the installed copies reject any new name; and a
broken `data/sources.yaml` is an error, never a fallback to the root file.**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | 3 on the branch: change identity, research, `docs(portal-sources): plan` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (only the five files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-sources/plan.md` | full plan: 5 phases with Driver lines, success criteria, `## Autonomous decisions`, `## Progress` (31 rows) |
| `context/changes/portal-sources/plan-brief.md` | two-page brief |
| `context/changes/portal-sources/change.md` | frontmatter `status: preparing → planned` |
| `context/foundation/roadmap.md` | S-06 `proposed → planning` (At a glance row and item `Status`) |
| `context/changes/portal-sources/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-sources` (observed) |
| `grep -c '^## Phase' / '^Driver: ' / '^Full e2e in phase gate:' plan.md` | 5 / 5 / 5 (observed) |
| Progress tags | `[human]` 7, `[reviewer]` 8, `[visual]` 1; each phase's success bullets map 1:1 to its Progress rows (checked) |
| `scripts/ci-local.sh --log c538ca8… ` (sandbox disabled) | `reused dbf7698… same tree` → `reused 8b4679d1690aa1fdb2cb8f34a8f92f418b09d522 only context/ changed`; jobs gate/ops-check/image success |
| `--log 8b4679d… image` | lines seen: `PASS: fetch exits 2 with the YOUTUBE_API_KEY message`, `PASS: portal engine root read-only, data writable`, `ALL PASSED` (cited by rows 1.6) |
| `--log 8b4679d… ops-check` | lines seen: `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED` (cited by row 3.5) |
| `vitest.config.ts` `include` | already collects `src/app/**/*.test.ts` (item-chat CRITICAL fixed on main) |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline from contract (inherited, unverified): Vitest 90 files / 2003, e2e 33 |
| Lessons file | absent in the foundation folder; nothing to apply |

## 4. Next command

`/10x-plan-review portal-sources`

## 5. Open

- **Phases:** 1 store resolver + backup compat (tdd, e2e no); 2 operations + lock + CLI `remove-source` (tdd, e2e no);
  3 server surface: guarded fetch, Server Actions, `sources_channels=` readiness line, `portal: source_*` events,
  `portal-local.sh` unsets `YOUTUBE_API_KEY` (tdd, e2e yes); 4 `/sources` page + nav + `ConfirmDelete` + seam sweep
  (impl, e2e yes); 5 E2E `portal-sources` specs (e2e).
- **[human] checklist (plan Progress):** 3.6 owner decision on `YOUTUBE_API_KEY` in `portal.env`; 3.7 add key +
  restart if allowed; 3.8 reinstall `deploy/` for the `ad-ops-root` `runs` filter; 4.7 DESIGN-GAP copy, route
  `/sources`, nav „Źródła”; 4.8 removed source's accepted items reach the next digest; 4.9 PRD reading of the one-time
  switch; 4.10 first production add/remove, next fetch/backup/pull ok.
- **Compatibility tests named in the plan:** `run-backup.test.ts` „data store: snapshot sources.yaml carries the data
  file under the same name”, `ai-digest-pull.test.ts` „pulls a snapshot whose sources.yaml came from the data store (no
  new file name)”, `ai-digest-run.test.ts` „publishes a snapshot made from a data-store root”; readiness fixture rows in
  `deploy/readiness-fixtures.ts` for `sources_channels=`.
- **DESIGN-GAPs expected (Phase 4):** route/nav label, form copy, every result message, channels-unavailable note,
  removed-items note in the dialog; kit `ConfirmDelete` copy verbatim.
- **Follow-ups to write in Phase 4** (`follow-ups/review-fixes.md`): `channels.json` pruning (add-source-command
  trigger „a remove request” met, deferred), feed autodiscovery (blog-post-summaries #2 trigger met, re-deferred),
  collector-side SSRF, enable toggle. observability-fixes 7 and 8 close in Phase 2.
- **Unverified:** portal uid write access to the server's `root/data` (image smoke proves it under the flags; row 4.10).

## 6. Autonomous decisions

- **5 coarse phases** (chosen) over research's 6: add and remove share one page and one actions file; actions move to
  the `tdd` server-surface phase (item-chat pattern). Would change: plan-review finding Phase 4 too large to stay green.
- **SSRF guard on `node:http(s)` with a connect-time `lookup` hook** (chosen) over a DNS pre-check (rebinding window)
  and an `undici` dependency. Would change: a need for proxies/HTTP/2 in the add check, or a supported fetch dispatcher
  hook in Node.
- **Invalid `data/sources.yaml` is an error, no fallback** (chosen): a fallback would resurrect removed sources. Would
  change: an owner request for a last-good copy.
- **E2E success add stays in Vitest** (chosen; research recommendation) over a test-only guard bypass. Would change: a
  browser-only bug in the success path.
- **AS-4 → add with a visible warning** over refusing. Would change: a duplicate channel seen in production.
- **Decided against the PRD's literal text** (each a `[human]` row): channel adds from the portal wait for the key
  (FR-010, row 3.6); the one-time switch is the first portal/CLI write seeding from the server's root file, repo file
  stays dev/test (Constraints, row 4.9).
- **Out:** `channels.json` pruning, feed autodiscovery, collector SSRF, enable toggle, backup script changes,
  db-offsite-backup #1 (backup set unchanged), failed-item-retries #7 (name collision). Would change: owner request or
  their own triggers.
- Skill's interactive steps (complexity confirmation, question rounds, phase approval, clipboard) skipped: unattended
  run; answers from research and the step prompt.

# Handoff — `portal-sources` (slice S-06)

Written by the `/10x-plan-review portal-sources` step of run `2026-11-15-obsfix4-s04-s06-s05`. Verdict PROCEED; plan.md
fixed in place (no critical findings, 3 warnings + 3 observations, all FIXED); no code yet. The one thing the next agent
must not get wrong: **the snapshot keeps the file name `sources.yaml` and `deploy/home/ai-digest-pull.sh` /
`deploy/systemd/ai-digest-run.sh` stay byte-identical to `c538ca8`; a broken `data/sources.yaml` is an error, never a
fallback to the root file.**

## 1. State

| | |
|---|---|
| Branch | `feat/portal-sources`, cut from `main` at `c538ca8` |
| Commits | 4 on the branch: change identity, research, plan, `docs(portal-sources): plan review` (this step) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 31 (`grep -c '^- \[ \]' plan.md`), none checked |
| Working tree | clean after the commit (only the four files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-sources/reviews/plan-review.md` | review report: hard-safety table, follow-up triggers, F1–F6, `VERDICT: PROCEED` |
| `context/changes/portal-sources/plan.md` | fixes: Phase 3 §1 guard contract (F1 `checkFeed` passes `BlockedAddressError` through; F4 hex-form mapped IPv6, brackets, NAT64/6to4, `options.all`, per-request agents) + success bullet; Phase 2 §3 contract wording (F5 `channels.json`); Phase 5 §1 seed cleanup + `beforeAll` `sources_channels=disabled` (F2); Migration Notes rollback consequences + Phase 4 §4 § 13/§ 7 text (F3); `Open Risks` Phase 3 split point (F6). Progress rows unchanged (31) |
| `context/changes/portal-sources/change.md` | `status: planned → plan_reviewed` |
| `context/changes/portal-sources/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-sources` (observed) |
| `rg -n 'sources\.yaml' src deploy scripts tests` | hand-joined readers: `runFetch`, `runAddSource`, `readEngineStatus`, `yamlSources`, `runBackup` — all in Phase 1; wrapper only checks the snapshot name; image smoke mounts the root file (observed) |
| `grep meta deploy/home/ai-digest-pull.sh deploy/systemd/ai-digest-run.sh` | `meta` checked by name only → `sources_store=` line inert for installed scripts (observed) |
| `scripts/ci-local.sh --log 8b4679d1690aa1fdb2cb8f34a8f92f418b09d522 image` / `ops-check` (sandbox disabled) | `PASS: fetch exits 2 with the YOUTUBE_API_KEY message`, `PASS: portal engine root read-only, data writable`, `ALL PASSED`; `PASS: ad-ops runs through the forced command: timers unknown without systemd, arguments rejected`, `ALL PASSED` — rows 1.6 and 3.5 cite real lines (observed) |
| Phase lines | 5 × `Driver:` and `Full e2e in phase gate:`, all judged right (P1 tdd/no, P2 tdd/no, P3 tdd/yes, P4 impl/yes, P5 e2e/yes) |
| Progress ↔ phases | 1:1 (4+2, 3+1, 3+5, 3+7, 2+1) |
| Gates (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step. Baseline (inherited, unverified): Vitest 90 files / 2003, e2e 33 |
| Lessons file | absent; nothing to apply |

## 4. Next command

`/10x-tdd portal-sources` (Phase 1, `Driver: tdd`)

## 5. Open

- **Phases:** 1 store resolver + backup compat (tdd, e2e no); 2 operations + lock + CLI `remove-source` (tdd, e2e no);
  3 server surface: guarded fetch (+ `checkFeed` pass-through), Server Actions, `sources_channels=`, `portal: source_*`,
  `portal-local.sh` unsets `YOUTUBE_API_KEY` (tdd, e2e yes; split point after §1 in `Open Risks`); 4 `/sources` page +
  nav + `ConfirmDelete` + seam sweep (impl, e2e yes); 5 E2E specs (e2e; seed cleans `data/sources.yaml`, `beforeAll`
  requires `sources_channels=disabled`).
- **[human] checklist (plan Progress):** 3.6 owner decision on `YOUTUBE_API_KEY` in `portal.env`; 3.7 add key + restart
  if allowed; 3.8 reinstall `deploy/` for the `ad-ops-root` `cmd_runs` filter; 4.7 DESIGN-GAP copy, route `/sources`,
  nav „Źródła”; 4.8 removed source's accepted items reach the next digest; 4.9 PRD reading of the one-time switch;
  4.10 first production add/remove, next fetch/backup/pull ok.
- **Rollback note (F3):** previous-image snapshots carry the pre-switch list; runbook § 13/§ 17 text in Phase 4.
- **Follow-ups to write in Phase 4** (`follow-ups/review-fixes.md`): `channels.json` pruning, feed autodiscovery,
  collector-side SSRF, enable toggle. db-offsite-backup #1 stays open (backup set unchanged). observability-fixes 7 and
  8 close in Phase 2.
- **Unverified:** portal uid write access to the server's `root/data` (row 4.10); IPv6 reachability of the portal
  container (guard covers it regardless).

## 6. Autonomous decisions

- **Verdict PROCEED, fixes applied in plan.md** (chosen) over RETHINK: the approach (one resolver, unchanged snapshot
  name, `data/` store, connect-time guard, shared operations) holds against the code; all findings were contract-level.
  Would change: a reader of `sources.yaml` outside the five found, or an installed script parsing `meta` content.
- **F4 treated as a fix in place despite OBSERVATION severity**: it is a hard-safety item (SSRF) and the fixes are table
  rows. Would change: none.
- **Phase 3 kept whole with a named split point** (F6) over moving the guard into Phase 2 (shifts load, no Docker loop
  here). Would change: Phase 3 agent returning `NEEDS_CONTINUATION`.
- **Product decisions not overturned** (channel adds gated on the key, first add/remove as the switch, removed items kept):
  each already has a `[human]` row (3.6, 4.9, 4.8). Would change: owner answers on those rows.
- **db-offsite-backup #1 deferral accepted**: backup set unchanged. Would change: the plan adding a snapshot file.
- Skill's interactive triage (AskUserQuestion) replaced by in-place triage per the step prompt.

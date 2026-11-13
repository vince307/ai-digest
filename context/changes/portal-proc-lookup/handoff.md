# Handoff — `portal-proc-lookup` (slice fix:portal-proc-lookup)

Written by the `/10x-plan` step of run `2026-11-13-obsfix-s01`: `plan.md` (2 phases: tdd, impl) and `plan-brief.md` are written, nothing is implemented. The next agent must keep the lookup free of any cmdline/comm/exe read (only `/proc/<pid>/stat` ppid after the LAST `)`), keep `health_js` byte-identical between wrapper and smoke, and make the fixture tests unable to read the real `/proc` (Linux CI has one).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-proc-lookup`, cut from `main` at `0daa4b2` |
| Commits | 3 on top of `0daa4b2` (`e806a02` identity, `d564de9` research, this plan commit) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `planned` (set by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 16 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-proc-lookup/plan.md` | full plan: Phase 1 (tdd) ppid predicate + executable fixture tests; Phase 2 (impl) native arm64 and Rosetta container proofs, runbook § 16, seam sweep; `## Autonomous decisions`; `## Progress` |
| `context/changes/portal-proc-lookup/plan-brief.md` | two-page brief |
| `context/changes/portal-proc-lookup/change.md` | frontmatter `status: planned`, `updated: 2026-11-13` |
| `context/changes/portal-proc-lookup/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) on `d564de9` | `Test Files 58 passed (58)`, `Tests 1354 passed (1354)` — the plan's baseline |
| `scripts/ci-local.sh --log 11ab01ace1cc82efef255128d9300f0bb9750bdd image` | contains `PASS: portal health kills a hung server (exit 137)` and `ALL PASSED` (cited by rows 2.7, 2.10) |
| `.ci-local/11ab01a…/ops-check.log`, `gate.log` | `PASS: systemd units installed and verified`, `ALL PASSED`; `Test Files 58 passed (58)` (rows 2.8, 2.9) |
| `gh run view 43416931216` jobs and `--log` | job `build` step `Smoke` failure, `Push` skipped, job `deploy` skipped; Smoke log `PASS: portal healthy under the server flags` then `FAIL: cannot stop the portal server process (no /proc entry ending in server.js)` (row 2.10) |
| `metadata-guard.mjs mark-planned` | `{"changed":true}` |
| roadmap sync | `context/foundation/roadmap.md` has no `portal-proc-lookup` (non-roadmap fix), untouched |
| Success Criteria ↔ Progress | Phase 1: 6 ↔ 6, Phase 2: 10 ↔ 10 |

Docs-only step: lint, typecheck, build, smoke not run (no code changed).

## 4. Next command

`/10x-plan-review portal-proc-lookup`

## 5. Open

- Native amd64 is proved only after the merge: row 2.10 `[reviewer] (Deploy at ship)` — `scripts/prod-deploy.sh wait <merge sha>` exit 0 plus `gh run view <run> --log` of job `build`, step `Smoke`. `main` stays undeployable until then; production on `d2e4ab3` (inherited, not observed).
- CI-at-ship rows 2.7–2.9 (ci-local `image`, `ops-check`, `gate` on the PR head).
- Residual risk: an orphan reparented to docker-init also has ppid 1 (`health_js` kills it too; `stop_js` fails with `matched=…`).
- Human: the hung-server drill after runbook § 16 stays row 4.11 of the archived `portal-backup-watch` plan; Phase 2 changes its runbook text in `deploy/README.md` § 16 "Nadzór portalu".
- Archived `portal-backup-watch` impl-review F1 ("natively the cmdline is `node server.js`") is wrong; corrected in `change.md`, archive not edited.

## 6. Autonomous decisions

- Complexity LOW, 0 questions, two phases as research proposed. Rejected: one merged phase. Why: the container proofs need the committed bytes and are slow; separating them keeps Phase 1's gate fast. Would change: plan review asking to fold Phase 2 in.
- `stop_js` strict (exactly one match), `health_js` kills every match. Why: the smoke must prove what it stopped; the health command must never be blocked by a stray match. Would change: an observed orphaned probe.
- Pre-merge amd64 proof via `docker buildx build --platform linux/amd64 -t ad-pplookup-amd64:local --load .` + `scripts/image-smoke.sh`, not `scripts/ci-local.sh --no-status` (it refuses a commit unknown to GitHub; the branch is unpushed) and not `ai-digest:local` (maintainer's tag). Would change: the branch being pushed before implement.
- No portal-only native smoke mode and no native ci-local job (would fire the `gated-server-deploy` "Reduced-env smoke" follow-up; the `Deploy` smoke is native). Would change: the fix failing in `Deploy` again.
- No PRD text contradicted, so no `[human]` decision row; no profile change (the ci-local emulation-limit note is the orchestrator's).

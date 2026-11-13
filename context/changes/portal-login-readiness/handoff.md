# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-impl-review` step of run `2026-11-13-obsfix2` (verdict APPROVED, `MERGE: CLEAR`; one WARNING fixed in `5859c43`), final pre-merge state written by the archive + ship step. The one thing the next agent must not get wrong: `prod-verify` can now exit **3** (external readiness fault, no rollback) and profile § 5 still lists 0/1/4 — that is a `[human]` item (maintainer `--setup`), never edited by the run.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | Phases `526ede3`, `c195dd8`, `ebdd92f`, `062567c`; epilogue `42377de`; review fix `5859c43`; review `42ac2f6`; then the ship step's handoff, `chore(archive): close portal-login-readiness` and the CI evidence commit |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-13-obsfix2/run-log.md |
| `change.md` status | `archived` (folder `context/archive/2026-11-13-portal-login-readiness/`) |
| `## Progress` rows remaining | `[reviewer] (CI at ship)` 3.9, 3.10, 4.7, 4.8 are ticked by the ship step from ci-local logs (see the plan); `[human]` 3.11, 4.9, 4.10, 4.11, 4.12 stay open as the post-run checklist |
| Working tree | clean after the review commit |
| Roadmap | none: non-roadmap fix change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-login-readiness/reviews/impl-review.md` | full-plan review (phases 1–4), APPROVED, ends `MERGE: CLEAR` |
| `deploy/systemd/ai-digest-run.sh` (`mode_portal_stopped`) | F1 fix: `timeout 5 docker inspect`, `timeout 10 docker rm -f` (commit `5859c43`) |
| `deploy/systemd/ai-digest-run.test.ts` | "prints the fixed line from ONE inspect" asserts both `TIMEOUT` lines |
| `context/changes/portal-login-readiness/follow-ups/review-fixes.md` | + impl-review F2 (readiness-unaware image reads `unknown`), F3 (dedup map never evicts), each with `Trigger:` |
| `context/changes/portal-login-readiness/plan.md` | rows 1.5, 1.6, 2.7, 2.8, 3.8 ticked — `5859c43` |
| `context/changes/portal-login-readiness/change.md` | `status: impl_reviewed` |

## 3. Verification

Baseline on main at 72a0e4b: lint OK; typecheck OK; unit 62 files / 1442 tests; build OK; smoke OK; e2e 5 passed.

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| `pnpm lint && pnpm format:check` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `vitest run --passWithNoTests` (sandbox off), before and after `5859c43` | 65 files / 1511 tests = baseline 62 + 3 files, 1442 + 69 tests |
| `pnpm build` | OK; `ƒ /api/health/ready`; no `ready.body`; prerender-manifest 0 hits |
| `scripts/portal-local.sh smoke 3100` | OK incl. `PASS: /api/health/ready answers`; 3100 free |
| `pnpm exec playwright test` (full, cold; 3102/3103 free before and after) | 7 passed = baseline 5 + 2 |
| install-ops container test / shellcheck v0.11.0 / actionlint 1.7.7 | `ALL PASSED` / exit 0 / exit 0 |
| `docker build --platform linux/amd64` + `scripts/image-smoke.sh ai-digest:local` | `ALL PASSED` with `PASS: portal readiness answers 503 …`, `PASS: portal health kills a hung server (exit 137)`, `PASS: portal health kill leaves a health-kill line in the container log` (passes under Rosetta too: the lookup reads stat ppid, not cmdline) |
| Probe on 3100 | `/icon.svg`, `/reading-desk-mark.svg` 200; `/api/health/ready` 503 `no-store`, names only; `/api/health/readyx` 401; `/icon.svgx` 307 |
| Break 1: `/api/health/ready` removed from `OPEN_PATHS` | readiness spec 2 failed (`Expected: 200 / Received: 401`); restored (diff empty), re-run 3 passed. Meta-check: proves the proxy gate, not the route (route exists either way) |
| Break 2: `timeout 5` dropped from `mode_portal_stopped` | ONE-inspect case red (`to contain 'TIMEOUT 5 docker inspect -f'`); restored, green |
| Native arm64 (`aarch64`, `node:22-bookworm`, wrapper's `health_js`, `--init --user 1000 --read-only --cap-drop ALL`) | exit 137, logs `portal: health-kill pid=7 failures=3`; `docker run --name` on the stopped container → Conflict; real `ai-digest-run portal-stopped` (dry-run, real docker) → `portal: stopped exit=137 oom=false health_streak=3 result=exit-code`, removed; `docker stop` → `exit=143 … result=success`, removed; break (write removed) → exit 137, 0 lines; no container left |
| Rollback safety | no migration file in the diff (engine `user_version` 8, portal track unchanged); pre-run `docker rm -f` + `portal-stopped` rm guard `--name` |
| Hook bypass | none: no `.claude/` path in the diff, no `--no-verify` used |
| Real sources | none contacted (SMTP only the local sink; no `ssh ad-ops`, no `prod-*.sh`); the real-source run is the maintainer's after deploy (runbook § 16) |

## 4. Next command

`none — shipped`

## 5. Open

- `[reviewer] (CI at ship)` rows for the ship step: 3.9 `scripts/ci-local.sh --log <40-hex PR head sha> image` (`PASS: portal healthy under the server flags`, `PASS: portal health kills a hung server (exit 137)`, `^PASS: portal readiness answers 503`, `^PASS: portal health kill leaves a health-kill line`, `ALL PASSED`); 3.10 and 4.7 `… ops-check` (`PASS: systemd units installed and verified`, `PASS: status works; …`, `PASS: ad-ops runs through the forced command: …`, `ALL PASSED`); 4.8 `… gate` (`Test Files  65 passed (65)`).
- `[human]`: 3.11 Deploy build smoke health-kill PASS on native amd64; 4.9 reinstall `deploy/` after the verified deploy; 4.10 readiness after § 16; 4.11 drills; 4.12 confirm D2/D4/D5 and refresh profile § 5 `PROD_VERIFY_CMD`/`DEPLOY_CMD` with exit 3 at `--setup`.
- Follow-ups in `follow-ups/review-fixes.md`: impl-review F2 (`ad-ops-root` `portal_ready` / `prod-verify.sh` on a pre-readiness image), F3 (`log.ts` `seen`), the two-parsers note, the audit's deferred OB items.
- Plan Open Risks F6–F8 stand (`unknown` → exit 1 on a slow exec; readiness not strictly read-only for `portal.db`; one extra `node` per read).

## 6. Autonomous decisions

- **Triage without asking**: F1 (WARNING, cheap) fixed in place; F2, F3 deferred to follow-ups with triggers; F4–F7 recorded. Would change: an owner wanting F2 handled before the portal is enabled.
- **Reviewer rows ticked with the reviewed head `5859c43`** (rows checked against that tree). Would change: a convention requiring the phase sha.
- **Native proof with shortened health interval (2 s)** and a stand-in server, on `node:22-bookworm` (the product image is amd64-only locally); the logic under test is `health_js` and the wrapper's `portal-stopped`, both taken verbatim from the repo. Would change: an arm64 build of the product image.
- **`timeout` stand-in** (perl, scratchpad) on PATH for the host-side `portal-stopped` run, because macOS has no GNU `timeout`. Would change: nothing for the server (Ubuntu ships `timeout`).
- **Profile § 5 not edited** (step prompt; foundation doc owned by `--setup`).
- **Archived with 9 open manual rows** (0 automated): the four `(CI at ship)` rows are closed by the ship step from ci-local logs; the five `[human]` rows are the maintainer's post-run checklist (deploy reinstall, § 16, drills, decision confirmation incl. the profile § 5 exit-3 refresh), not a blocker. Would change: an automated row left open.
- **No roadmap edit**: non-roadmap fix change; the archive skill found no `Change ID` match. `## Backlog Handoff` needs no change (no roadmap item, no new backlog entry; deferred OB items live in `follow-ups/review-fixes.md` with triggers). Would change: the maintainer adding a roadmap row for the deferred OB items.
- **No SHA repointing**: the phase SHAs are not on `main` yet; a `--merge` merge keeps them in `main`'s history. Would change: a squash merge.
- **Triggers restated** (§5): impl-review F2 fires on a rollback below this merge while `portal=enabled`; F3 on S-02; the two readiness parsers on any change to the readiness body format.

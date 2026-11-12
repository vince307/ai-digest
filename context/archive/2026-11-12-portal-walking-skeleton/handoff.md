# Handoff — `portal-walking-skeleton` (slice F-01)

Written by the `/10x-impl-review` step, final pre-merge state set by the ship step: full-plan review done, two CRITICALs (portal alert refused, exit 143 on every stop) fixed in `d703fed`, report ends `MERGE: CLEAR`; `change.md` is `impl_reviewed`. The thing the next agent must not get wrong: the public domain value is still not in the repo (placeholder `AI_DIGEST_PORTAL_DOMAIN`), and rows 6.9-6.17 (plus 2.6) are the maintainer's.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-walking-skeleton`, cut from `main` at `89a02d1` |
| Commits | planning, phases 1-6 (+handoffs), `d703fed fix(portal-walking-skeleton): poprawki z impl-review`, this `docs(portal-walking-skeleton): impl review` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-12-f01-f02/run-log.md (ship step: archive, push, PR, `ci-local`, merge, deploy wait, verify) |
| `change.md` status | `archived` (by `/10x-archive` in the ship step; folder moved to `context/archive/2026-11-12-portal-walking-skeleton/`) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md` = 14: 1.8, 3.6, 4.7, 5.6 `[reviewer] (CI at ship)`; 2.6 `[visual]`; 6.9-6.17 `[human]` |
| Working tree | clean after the impl-review commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-walking-skeleton/reviews/impl-review.md` | full review: suites, breaks, F1-F12, triage, `MERGE: CLEAR` |
| `deploy/systemd/ai-digest-run.sh` | `mode_alert` and `usage` accept `ai-digest-portal.service` (F1) |
| `deploy/systemd/ai-digest-portal.service` | `SuccessExitStatus=130 143` (F2) |
| `deploy/systemd/ai-digest-run.test.ts` | tests: portal alert mails; `PORTAL_FLAGS`/`health_js`/health flags equal the image smoke's exactly (F4) |
| `deploy/systemd/units.test.ts` | pins `SuccessExitStatus` |
| `deploy/README.md` § 16 | step 3 Zapora before step 4 Caddy, `systemctl stop caddy` after install, `--exclude '*.test.ts'`, Docker bypasses UFW, note for a `failed` portal (F3, F5) |
| `deploy/ops/ad-ops-root` | `usage`: status lists the portal lines (F7) |
| `AGENTS.md` | `portal-local.sh` smoke reuse described (F6) |
| `context/changes/portal-walking-skeleton/follow-ups/review-fixes.md` | items 6-10 added, each with `Trigger:` |
| `plan.md`, `change.md` | rows 1.9, 2.7, 3.7, 4.8, 5.7 ticked (`— impl-review`); status `impl_reviewed` |

## 3. Verification

All observed in this step; baseline main 89a02d1 = 51 files / 1167 tests.

| Command | Result |
|---|---|
| `pnpm lint`, `pnpm format:check`, typegen + `tsc` | exit 0 (before and after `d703fed`) |
| `vitest run` at `bdb53f1` / after `d703fed` | 54 / 1220 → 54 / 1222 passed (baseline +3 files, +55 tests) |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | exit 0, `portal-local: ok`, port 3100 free afterwards |
| image build + `scripts/image-smoke.sh ai-digest:local` | four `PASS: portal …` lines, `ALL PASSED`; `d703fed` changes no file the image copies |
| `install-ops.test.sh` (Docker, twice) | `PASS: status works…`, `PASS: systemd units installed and verified`, `ALL PASSED` |
| shellcheck v0.11.0, actionlint 1.7.7, `caddy validate` (`caddy:2.10.2`), `validate-rule-files.sh` | exit 0 / exit 0 / `Valid configuration` / PASS |
| `scripts/prod-verify.sh 89a02d1538684d5ab9bd0625783bd953e1a890bf` (production, read-only) | `prod-verify: portal not enabled (portal=missing)`, `prod-verify: ok 89a02d1…`, exit 0 |
| Break: wordmark changed | smoke `FAIL: GET / does not render >AI Digest<`; restored, ok |
| Break: verify treats missing `portal=` as enabled | 3 red in `prod-verify.test.ts`; restored 23/23 (the case production runs today) |
| Break: `--privileged` appended to `PORTAL_FLAGS`; `--health-retries 9` | old "contains" test passed, new equality test red on both; restored |
| RED-first of the fixes | alert test `expected 2 to be +0`; unit test `expected [] to deeply equal [ '130 143' ]` |
| `docker run` of the portal killed with SIGTERM | exit 143 (basis of F2) |
| Hooks | untouched; fired on this step's edits |
| Servers / containers | none left (3100 free, review container `--rm` gone); no sleep/watcher |

## 4. Next command

`none — shipped`. (Archive + ship ran after the impl-review; the `[reviewer] (CI at ship)` rows 1.8, 3.6, 4.7, 5.6 are ticked in the archived plan from the PR head's `ci-local` logs. Open `[human]` rows 6.9-6.17 are the maintainer's post-run checklist, runbook `deploy/README.md` § 16.)

## 5. Open

- `[reviewer] (CI at ship)` rows 1.8, 3.6, 4.7, 5.6: read `scripts/ci-local.sh --log <40-hex PR head sha> gate|image|ops-check` for the lines each row names.
- `[visual]` row 2.6 moves to the maintainer: covered by `[human]` row 6.14 (public page shows the mark and „AI Digest”).
- Human checklist 6.9-6.17: deviations D1/D4/D6/D7, server pre-checks (also Docker ≥ 28, follow-up #9), DNS, firewall then Caddy (new § 16 order), reinstall + enable in the § 15 window, proofs, next deploy restarts the portal, `--setup` refresh, roadmap close-out. Exact steps: `deploy/README.md` § 16.
- Follow-ups 1-10 in `follow-ups/review-fixes.md`; new: `ad-deploy-root` `portal_restart` on a failed portal (#6), `portal-local.sh` stale-build reuse (#7), `next.config.ts` image optimiser (#8), Docker ≥ 28 (#9), `caddy validate` in `ops-check` (#10).
- DESIGN-GAP: no kit view for the empty root page (`src/app/page.tsx` `Home`, `change.md`).

## 6. Autonomous decisions

1. **F1 and F2 fixed in place** (CRITICAL → fix): both one-line, test-pinned. Would change: nothing; a fix needing a contract change would have gone to the plan.
2. **F5 deferred** (follow-up #6 + runbook note) rather than making `portal_restart` restart a `failed` enabled portal: it changes the Phase 5 contract and is unreachable until row 6.13. Would change: the portal enabled on the server, or a verify failing on `portal_active=failed`.
3. **F6 docs-only now**: the smoke reuse stays (the baseline needs it); stale-build guard deferred (#7). Would change: a smoke PASS contradicted by the build.
4. **`SuccessExitStatus=130 143`** rather than `NEXT_MANUAL_SIG_HANDLE` or `--init`: smallest change, keeps Next's graceful shutdown. Would change: systemd on the server still reporting `failed` after a stop.
5. **Image not rebuilt after `d703fed`**: the commit touches `deploy/`, tests and docs only, none copied into the image (Dockerfile `COPY` list, `.dockerignore` excludes `deploy`). Would change: any later edit under `src/`, `public/`, `Dockerfile` or the manifests.
6. **Row 2.6 `[visual]` → maintainer** (row 6.14) per the step prompt; title left unchanged (Progress convention). Would change: a run with a visual gate before ship.
7. **Report verdict `MERGE: CLEAR`**: no open CRITICAL, no unmet automated criterion, no red suite; open manual rows are `[human]`/ship-time by design. Would change: a red `ci-local` on the PR head.

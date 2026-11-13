# Handoff — `portal-readiness-classify` (slice fix:portal-readiness-classify)

Written by the `/10x-impl-review` step of run `2026-11-13-obsfix3-s02`; final pre-merge state written by the
archive + ship step (archived to `context/archive/2026-11-13-portal-readiness-classify/`). Verdict APPROVED, `MERGE: CLEAR`; one warning
(stale AGENTS.md vocabulary) fixed in `d90cec7`; `change.md` status `impl_reviewed`. The ship must not treat a verify
exit 5 as a rollback trigger (BLOCKED, no rollback; profile § 5 does not list 5 yet, `[human]` row 2.11).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-readiness-classify`, cut from `main` at `673076f` |
| Commits | `4b94a9d`…`9f8e097` (12, incl. fix `d90cec7` and the impl-review commit), this handoff commit and `chore(archive): close portal-readiness-classify` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in `context/runs/2026-11-13-obsfix3-s02/run-log.md` |
| `change.md` status | `archived` (folder `context/archive/2026-11-13-portal-readiness-classify/`) |
| `## Progress` rows remaining | 1.9, 2.8, 2.9 `[reviewer] (CI at ship)` — ticked by the ship step from the ci-local logs; 2.10–2.12 `[human]` (post-run checklist) |
| Working tree | clean |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-readiness-classify/reviews/impl-review.md` | review report (APPROVED, `MERGE: CLEAR`), ship-sequence analysis, seam list |
| `AGENTS.md` | fix `d90cec7`: `ready=`/`portal_ready=` enumerations include `unsupported`; alarm = anything but `yes`/`unsupported` |
| `context/changes/portal-readiness-classify/plan.md` | rows 1.7, 1.8, 2.7 ticked `— d90cec7`; 2.1, 2.3 got `— 2a5ef1f` |
| `context/changes/portal-readiness-classify/change.md` | status `impl_reviewed` |
| `context/changes/portal-readiness-classify/follow-ups/review-fixes.md` | + 2 follow-ups with `Trigger:` (transaction statements in a migration vs the probe; rare codes default to image) |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint`, `pnpm format:check`, typegen + `tsc --noEmit` | exit 0 each |
| `vitest run --passWithNoTests` | 66 files / 1609 tests passed (contract baseline 65 / 1511: +1 file, +98 tests = P1 +26, P2 +72) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok` |
| `pnpm exec playwright test` (full, cold) | 7 passed (baseline 7); ports 3100/3102/3103 free after |
| install-ops container test, shellcheck, actionlint | `ALL PASSED`, exit 0, exit 0 |
| amd64 image build + `scripts/image-smoke.sh ai-digest:local` | build exit 0; image-smoke `ALL PASSED` incl. `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)` on the pinned `db=ok version=0/1` regex and `PASS: portal opens portal.db in the image (user_version 1)` (Rosetta) |
| `validate-rule-files.sh` after the AGENTS.md fix | PASS, missing 0 |
| Break: drop the rolled-back `user_version` write in `probeDatabase` | red `a 0444 file reads SQLITE_READONLY …` (1 failed / 16); restored (`cmp`); meta-check: only the non-root case proves the write, CI (root) skips it |
| Real fetch `js` of both parsers vs a local server | `http=401\n`, `http=200\nready=yes…`, `http=503\nready=no\n` |
| `db=` vocabulary (38 words from `src/` codes) through parser filter + `prod-verify` allowlist | every word passes the filter and has exactly one class |

## 4. Next command

`none — shipped`

## 5. Open

- [ ] 1.9 `[reviewer] (CI at ship)`: `scripts/ci-local.sh --log <PR head sha> image` → `PASS: portal readiness answers 503 ready=no with names only (config=invalid, db=ok)`, `ALL PASSED`.
- [ ] 2.8 `[reviewer] (CI at ship)`: `ops-check` → `PASS: status works; …`, `PASS: systemd units installed and verified`, `ALL PASSED`.
- [ ] 2.9 `[reviewer] (CI at ship)`: `gate` → `Test Files  66 passed (66)`.
- [ ] 2.10–2.12 `[human]`: native amd64 Deploy smoke; reinstall `deploy/` (`ad-ops-root`, `ai-digest-run`); confirm D1/D2/D4/D5/D6 and add verify exit 5 to profile § 5 (`PROD_VERIFY_CMD`, `DEPLOY_CMD`) via `--setup`.
- Ship expectation (reasoned, server not contacted): `scripts/prod-verify.sh <merge sha>` on the current server → exit 0 (no `portal=` key → not-enabled branch; exit 5 unreachable); rollback to `673076f` or `72a0e4b` with a healthy enabled portal → exit 0 (`72a0e4b` lacks the route → notice).
- Follow-ups: `follow-ups/review-fixes.md` (`probeDatabase`/`applyMigrationFile` vs `COMMIT`/`VACUUM` in a migration; `dbWord` rare codes → image).
- Triggers restated for the next slice (S-02 `run-and-source-status`, grep `Trigger: S-02` in
  `context/archive/2026-11-13-portal-readiness-classify/follow-ups/review-fixes.md`): F3 `portalLog` dedup map;
  owner-login-link #2 (newer-database tolerance under the previous image) and #6 (one `portal.db` handle per process).
  Next portal-supervision fix slice: OB-67 (`portal_restart` skips a `failed` portal), OB-74 beyond `unsupported`.
  First portal migration 0002: guard transaction-control statements against the probe's ROLLBACK.

## 6. Autonomous decisions

- Triage in place (no AskUserQuestion): F1 fixed (cheap, docs only); O1, O2 deferred to follow-ups with triggers; O3 accepted (known in the plan). Would change: a maintainer asking for the migration-statement guard now.
- Ticked reviewer rows with the fix sha `d90cec7` (the tree reviewed including the fix). Would change: a convention requiring the reviewed code sha.
- Added the missing `— 2a5ef1f` to rows 2.1/2.3 (P2 commit, per handoff p2). Would change: evidence they landed elsewhere.
- E2E run in full despite P2 `Full e2e in phase gate: no`, as the step prompt orders.
- Archive (no AskUserQuestion): warnings were 6 pending rows (0 automated, 6 manual: 1.9, 2.8, 2.9 CI-at-ship,
  2.10–2.12 `[human]`), so `Continue archiving (Recommended)`. The CI-at-ship rows are ticked after archiving from the
  ci-local logs (the step prompt orders it); `[human]` rows are a post-run checklist, not a blocker. Would change: an
  automated row still pending.
- Archive without SHA repointing: every Progress sha (`4684901`, `2a5ef1f`, `d90cec7`) is in the branch history and
  the PR merges with `--merge` (no squash), so they land in `main` unchanged; no implementation PR existed yet to map.
  Would change: a squash merge.
- Roadmap: non-roadmap change; no item has Change ID `portal-readiness-classify`, and `## Backlog Handoff` needs no
  change (no row names this change; S-02's row stays `yes`). Would change: a roadmap row for this fix.

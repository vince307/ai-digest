# Handoff — `portal-audit-fixes` (slice fix:portal-audit-fixes)

Written by the `/10x-impl-review portal-audit-fixes` step of run `2026-11-15-obsfix4-s04-s06-s05`. Review verdict
APPROVED, `MERGE: CLEAR`; two WARNINGs fixed in `d4be8d7`, `change.md` is `impl_reviewed`. The next agent must not tick
the `[visual]` rows without real screenshots of both themes and both widths.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-audit-fixes`, cut from `main` at `682c8ce` |
| Commits | `b30d9a8` (p1) … `4908025` (p6), `00cadae` (docs), `d4be8d7` (impl-review fixes), then the docs commit with this handoff |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 9: `[reviewer] (CI at ship)` 2.6, 3.8, 5.6; `[visual]` 1.7, 4.6; `[human]` 3.9, 3.10, 4.7, 5.8 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/portal-audit-fixes/reviews/impl-review.md` | review report (6 phases, 0 critical, 2 warnings fixed, 3 observations), deploy-safety reasoning, ends `MERGE: CLEAR — …` |
| `context/changes/portal-audit-fixes/follow-ups/review-fixes.md` | F3 (per-mode record container name), F4 (`docker:` head), each with `Trigger:` |
| `deploy/ops/ad-deploy-root` | `write_env` survives a failed `record_history` (warning + audit `history_failed`); `record_history` returns explicitly at each write |
| `deploy/ops/ad-deploy.test.ts` | new case "a history that cannot be written never aborts the deploy and keeps the old file" |
| `src/core/config/sources.ts` | new `sourcesFailureWord` (one copy of the risk-#7 rule) |
| `src/core/status/dashboard.ts`, `src/core/status/items.ts` | `sourcesReason` / `yamlSources` use `sourcesFailureWord` |
| `context/changes/portal-audit-fixes/plan.md` | `[reviewer]` 1.5, 1.6, 2.5, 3.7, 4.5, 5.7, 6.4 ticked |
| `context/changes/portal-audit-fixes/change.md` | status `impl_reviewed` |

## 3. Verification

| command | result |
|---|---|
| `node_modules/.bin/vitest run --passWithNoTests` (before fixes) | 81 files / 1810 tests (baseline 80 / 1743: +1 file `request-error.test.ts`, +67 tests) |
| same, after fixes | 81 / 1811 (+1: the F1 case) |
| `pnpm exec playwright test` | 26 passed (baseline 25, +1 `dashboard-matches-engine (#1)`), before and after the fixes; ports 3102/3103 free after |
| `pnpm lint && pnpm format:check`, `next typegen && tsc --noEmit` | OK, OK |
| `pnpm build` + `scripts/portal-local.sh smoke 3100` | OK, `portal-local: ok`; port 3100 free after |
| shellcheck (AGENTS.md command), actionlint, installer container test | exit 0, exit 0, `ALL PASSED` (incl. `deploy-history seeded once: PREV_TAG then APP_TAG`); shellcheck re-run on `ad-deploy-root` after F1: exit 0 |
| `docker build … ai-digest:local` + `scripts/image-smoke.sh` | `ALL PASSED`, incl. the readiness PASS line (pinned `engine_db=ok version=8/8 runs_db=ok version=1/1`); built before F1/F2, which touch no readiness path |
| Deliberate break 1 | `isClassifiable` true for every error → `read-only.test.ts` rethrow case red (`expected function to throw an error, but it didn't`); restored. Meta: proves the predicate, not only a log line |
| Deliberate break 2 (handoff's E2E break) | `isStale` false → `dashboard-matches-engine (#1)` red (`Expected substring: "Brak nowszego przebiegu"`, `Received string: "PiątkowyZakończono6 lis, 23:06e2e0e2e"`), the spec's other tests green; restored. The spec does not survive the break |
| F1 red/green | new ad-deploy case run against the pre-fix `ad-deploy-root` (stashed): red `expected 1 to be +0`; green with the fix |
| CI-at-ship rows | `scripts/ci-local.sh --log 682c8ce32680b7497a77b9901e5f2c2fc5fcf231` summary `ops-check success 23`; `image` log has the readiness PASS line and `ALL PASSED`; `ops-check` log has `systemd units installed and verified`, `second run: no changes`, `ALL PASSED` |
| Hooks | no bypass; `settings.json` untouched; a PostToolUse related-tests failure fired mid-refactor (import not yet added) and went green on the next edit |

## 4. Next command

`visual gate`

## 5. Open

**Visual gate (next step)**: `[visual]` 1.7 — error page from a temporary, uncommitted throw: `error.tsx` signed-in on
`/` (throw in `src/app/page.tsx`), `error.tsx` on `/login` (no nav), `global-error.tsx` (throw in `src/app/layout.tsx`);
4.6 — dashboard „Ostatnie przebiegi” with a stale Piątkowy line (temp `AI_DIGEST_ROOT`, `record-run --ended` 9 days ago)
and without; both light and dark, 1280 and 400 px, visual port 3101; the throw reverted and the tree clean after.

**Ship**: `[reviewer] (CI at ship)` 2.6 (`image`), 3.8 (`ops-check`), 5.6 (summary) on the PR head sha.

**Human checklist**: 3.9 confirm "newest sha deployed here" instead of the head of `main`; 3.10 reinstall after the
verified deploy, `/opt/ai-digest/deploy-history` holds `PREV_TAG` then the prod sha, next check `deploy=current`; 4.7
`record=ok` lines and a recorded lock-busy run; 5.8 first Deploy after the merge: `portal` job green, `prod-deploy.sh
wait` verifies, `ad-ops runs` shows the per-mode tails.

**Follow-ups** (`follow-ups/review-fixes.md`): F3 `record_run` fixed container name vs lock-busy records; F4 `cmd_runs`
`docker:` head. Recorded only: F5 an older checkout's `prod-deploy.sh` reads a red `portal` job as "did not deploy".

**Carried risks**: as before (Deploy run red when the portal restarts unhealthy; server needs the installer re-run);
`prettier --check tests/e2e` pre-existing warnings outside `format:check`.

## 6. Autonomous decisions

- **Triage without a human.** F1 and F2 WARNING, cheap → fixed (contract triage rule). F3 WARNING-worthy race but rare
  and loud → OBSERVATION + follow-up (fix needs a wrapper test of container names; would change: a real
  `record=failed` next to `lock-busy`). F4, F5 recorded. Would change: owner asking for F3 now.
- **F1 severity WARNING, not CRITICAL.** A failed history write never rolled back a healthy production nor hid a dead
  portal; it left a half deploy and a BLOCKED run (visible). Fixed anyway because it is on the deploy path.
- **F1 behaviour: deploy succeeds, Friday check then says `deploy=older`.** Rejected: failing the deploy (half-done
  state). An alarm that over-reports is preferred over a deploy that stops between `deploy.env` and the portal restart.
- **`sourcesFailureWord` placed in `src/core/config/sources.ts`** beside `loadSources` (the error's source), not in
  `status/`. Would change: a third caller outside the config module's audience.
- **[reviewer] 2.5 ticked although `ad-ops-root` is in the slice diff**: the row protects the server's readiness parser;
  `portal_ready` is unchanged and the file changes only in `cmd_runs` (Phase 5, planned).
- **Skill's "how to proceed" prompt** → report saved, stop after this step (contract rule 1).

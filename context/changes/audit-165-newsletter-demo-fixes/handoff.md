# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-research` step of run `2026-12-06-audit-165-fixes`: `research.md` holds a design per finding, no
migration, and a 5-phase shape. Next agent: OB-433 is option (a), `sent_at` = confirm time. It reverses decision 4 of
`audit-batch-2026-12`, so it is `[human-review]`. Do not keep the frozen demo fixture row as `checkReasons: []`: fixtures
run against the current parsers (research § 3).

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes`, cut from `main` at `cd5de9d` (prod `f185e03` + AGENTS doc-path fix) |
| Commits | 2 on top of `cd5de9d` (`change identity`, then this step's `docs(audit-165-newsletter-demo-fixes): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-165-newsletter-demo-fixes/research.md` | research. Covers who reads `sent_at` (OB-433), the per-subscriber partial check (OB-434), the `demo_db` surface map with the enumerating test (OB-436), the `doorFailed`/`fault` EREs (OB-437 + demo-account #7), the copies and seams, and the proposed phases |
| `context/changes/audit-165-newsletter-demo-fixes/change.md` | frontmatter only: `status: preparing` |
| `context/changes/audit-165-newsletter-demo-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-165-newsletter-demo-fixes` |
| `grep -rln "sentAt\|sent_at" src deploy scripts` + reads at each symbol | readers listed in research § 1. `since` uses `built_at`, not `sent_at`. A normal send writes `sent_at = deps.now()` |
| Subagent surface map (OB-436/437) | spot-checked: wrapper check echo, `portal_lost_store`, `prod-verify.sh` `mkeys`, `doorFailed` fixture, the literal-`check_fail` CHECK_SENTENCE test. All confirmed |
| Gate suites | not run: research only, no code changed |

## 4. Next command

`/10x-plan audit-165-newsletter-demo-fixes`

## 5. Open

- Decisions the owner must review. The plan turns each into a `[human]` row:
  - OB-433: `sent_at` = confirm time in `src/core/run-send.ts` `runConfirm`. This reverses audit-batch decision 4, whose row 2.6 is still unticked.
  - New check reasons `newsletter-partial`, `demo-db` and `demo-lost`.
- DESIGN-GAP sentences (owner accepts in `[human]` rows), all in `src/core/run-notify-failure.ts`:
  - `FRIDAY_SENTENCE["edition-uncertain"]`
  - `INTRO["ai-digest-newsletter.service"]`
  - `CHECK_SENTENCE["newsletter-partial"]` and `["demo-db"]`. A `demo-lost` key would fail the literal-`check_fail` test, because the word is built as `"$1-lost"`.
  - `DOOR_FAILED_CLAUSE`
- Copies and seams the plan must keep in step:
  - `NEWSLETTER_CHECK_ERE` and `PORTAL_ERROR_EREs` (`doorFailed`, `fault`) in `deploy/engine-line-fixtures.ts` must match the wrapper copies, as `ai-digest-run.test.ts` `toContain` requires.
  - `deploy/readiness-fixtures.ts` feeds both `portal_ready` parsers (wrapper and `ad-ops-root`).
  - `ad-ops.test.ts` asserts the key order (`portal_landing` after `portal_editions_db`).
  - `journal-seam.test.ts` has the `doorFailed` rows.
  - `journal-emitters-scan.test.ts` needs a `TEMPLATES` row for `demo_db=${state}`.
  - The four-field check line is pinned by a test. Put demo on its own line.
- Reinstall: phases 2–4 change `deploy/`. The ship step runs deploy plus `prod-reinstall-local.sh` in one sitting, outside Tuesday 2026-12-08 05:00–09:15 and Friday windows, before the owner sets `PORTAL_DEMO=1`.
- Follow-ups:
  - Closed by evidence in the plan: `2026-11-17-audit-fixes-ob158` and verdict-skew #4.
  - Not fired: demo-account #8, if the logging lands in the props.
- Out of scope, as change.md records: OB-435, OB-439, OB-442, OB-449.

## 6. Autonomous decisions

1. **OB-433 → (a), no migration.**
   - Chosen: `sent_at` = confirm time, plus a `run-active` refusal and a list hint line.
   - Rejected:
     - (c) `newsletter send <label>` override: the check would still print a silent `stale`.
     - (b) another anchor: needs a marker that does not exist.
     - a column: `DB_TOO_NEW` rollback hazard.
   - Why: this gives `sent_at` the meaning a normal send already has. The 09:15 check then catches a forgotten list. No reader is harmed (research § 1).
   - Would change: the owner preferring a silent skip over late delivery. `[human-review]`
2. **OB-434: per-subscriber hashed-key comparison, new word `partial`.**
   - Rejected: comparing totals, which gives false alarms after unsubscribes.
   - Would change: the owner not wanting an alarm for uncertain `started` rows. Then alarm on `left` only. `[human-review]`
3. **OB-436: separate check line and separate `prod-verify` group.**
   - Why: this keeps old lines byte-identical, and a missing key does not mute the M-3 group.
   - The enumerating test is included because it is cheap.
   - Owner-side logging goes in the props builders, not in `operations.ts`.
   - Would change: the plan-review preferring one combined line.
4. **demo-account #7 goes to `fault`, not `door_failed`.** The visitor saw the refusal.
   - Would change: the owner wanting a threshold of 1.
5. **Five phases, all tdd except docs (impl).** Phase 3 is `Full e2e: yes`, because it touches the `/` and `/guests` props. No rendered UI change.

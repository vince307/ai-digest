# Handoff — `audit-165-newsletter-demo-fixes` (slice fix:audit-165-newsletter-demo-fixes)

Written by the `/10x-plan` step of run `2026-12-06-audit-165-fixes`: `plan.md` has four `tdd` phases (research's phases 4
and 5 merged) and a 45-row `## Progress`; only phase 3 runs the full E2E. Next agent: the confirm writes the confirm
TIME (`deps.now()`), never `send_started_at` — that reverses audit-batch decision 4 on purpose (`[human-review]`); and the
frozen `demo_db=SQLITE_CORRUPT` readiness fixture must flip to `checkReasons: ["demo-db"]`, with a new no-line row as the
rollback proof.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-165-newsletter-demo-fixes`, cut from `main` at `cd5de9d` (prod `f185e03` + AGENTS doc-path fix) |
| Commits | 3 on top of `cd5de9d` (`change identity`, `research`, this step's `docs(audit-165-newsletter-demo-fixes): plan`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (by `metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 45 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-165-newsletter-demo-fixes/plan.md` | the plan: 4 phases (Driver/Driver why/Full e2e lines under each `## Phase N:`), `## Autonomous decisions` 1–8, `## Progress` |
| `context/changes/audit-165-newsletter-demo-fixes/plan-brief.md` | two-page brief |
| `context/changes/audit-165-newsletter-demo-fixes/change.md` | frontmatter `status: planned`, `updated: 2026-12-06` |
| `context/changes/audit-165-newsletter-demo-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-165-newsletter-demo-fixes` |
| Anchors re-read at their symbols | `run-send.ts` `runConfirm` (`at = ed.sendStartedAt ?? …`, `new Date(at)` in three writes); `check.ts` `runCheck` (`rows === 0` only); `newsletter-sends.ts` `withNewsletterSendsRead` head `newsletter_sends_db=error`; `run-active.ts` `runActiveMarker` (logs only a stale marker); wrapper `NEWSLETTER_CHECK_ERE`, `portal_ready` case, three `PORTAL_EDITIONS_DB` resets, four-field M-3 line, `portal_lost_store guests|newsletter`; `ad-ops-root` `portal_state` ends `portal_editions_db=` then `portal_landing=`; `prod-verify.sh` `keys`/`skeys`/`mkeys`; `readiness.ts` nine `line("…_db"` calls; `sample.ts` reasons `session|config|file|compose` (refused), `contact|global` (capped). All as research says |
| Plan ↔ Progress mapping (script over `plan.md`) | phase 1: 9/9, phase 2: 10/10, phase 3: 12/12, phase 4: 14/14 criteria = Progress rows, identical text; 4 `Full e2e in phase gate:` lines |
| CI evidence for `(CI at ship)` rows | `.ci-local/f185e03…/summary` → reused `e237a0e…` → reused `6ad6debfc86e6fe305f5b50fabea1f472a2b89db`; its logs: gate `Test Files  267 passed (267)`, ops-check `ALL PASSED`, e2e `153 passed (3.4m)`, no `flaky` |
| Roadmap sync | `roadmap.md` has no item with this Change ID; untouched |
| Gate suites | not run: plan only, no code changed |

## 4. Next command

`/10x-plan-review audit-165-newsletter-demo-fixes`

## 5. Open

- `[human]` rows (owner, Step 6), all `— blocks: none`:
  - 1.7 decision 1 `[human-review]`: `sent_at` = confirm time, reverses `audit-batch-2026-12` decision 4 and supersedes its unticked row 2.6 (`src/core/run-send.ts` `runConfirm`).
  - 2.9 decision 2 `[human-review]`: new check reason `newsletter-partial` on `reason=left|started` (`deploy/systemd/ai-digest-run.sh` `mode_check`).
  - 3.10 decision 3 `[human-review]`: new check reasons `demo-db`, `demo-lost` (`mode_check`, `portal_lost_store`).
  - DESIGN-GAP sentences in `src/core/run-notify-failure.ts`: 1.8 `FRIDAY_SENTENCE["edition-uncertain"]`; 2.10 `CHECK_SENTENCE["newsletter-partial"]` + `INTRO["ai-digest-newsletter.service"]`; 3.11 `CHECK_SENTENCE["demo-db"]`; 4.7 `DOOR_FAILED_CLAUSE`.
  - 4.12–4.14 post-ship: deploy + reinstall in one sitting outside Tuesday 2026-12-08 05:00–09:15 / Friday windows; first check shows `demo_db=absent`; `PORTAL_DEMO=1` only after the reinstall.
- Carried risks: `reason=started` may alarm up to twice after an uncertain delivery that arrived; a list run in progress at 09:15 can read `partial reason=started` once; `demo-lost` needs the owner to remove `/opt/ai-digest/demo-configured` after a deliberate reset.
- Follow-ups: phase 4 writes `follow-ups/review-fixes.md` with the closures (audit-batch #2 demo part, #7, #8 parts 1 and 3; demo-account #7; `2026-11-17-audit-fixes-ob158` and verdict-skew #4 already met) and the out-of-scope #165 findings with triggers.
- `ARTIFACT GAP`: none.

## 6. Autonomous decisions

1. **Complexity MEDIUM, zero interview questions; phase structure approved in place** (contract rule 1). Why: change.md, research and the step prompt settle every choice. Would change: plan review finding an open product question.
2. **Four phases, not research's five** — OB-437 and the docs/closures merged into the last phase with the seam sweep. Why: each phase pays a full gate; OB-437 is a few ERE alternatives. Would change: phase 3 too large for one agent → split shell from props, both before phase 4.
3. **All four phases `tdd`**; phase 4's docs ride with its ERE red-first rows. Only phase 3 `Full e2e in phase gate: yes` (owner props of `/` and `/guests`). Would change: phase 4 finding its seam rows already present → `tdd → impl`.
4. **Run-active refusal exits 1, checked before the database opens, via an optional `RunSendDeps.runActive` seam**. Why: a refusal the owner retries, like `not uncertain`. Would change: a parser wanting exit 2.
5. **`newsletter_sends_db=error` → `STATE_WORDS`/`TEMPLATES` row, no ERE** (follow-up #8 part 1). Why: only the engine CLI reaches it; the check word is its visible form. Would change: a portal reader of `newsletter-sends.db`.
6. **`partial` carries a reason word only, no counts** (research open question). Why: fits the current ERE tail; `rows=`/`confirmed=` already give the size. Would change: plan review asking for counts.
7. **`(CI at ship)` rows cite `6ad6debfc86e6fe305f5b50fabea1f472a2b89db`**, the sha whose logs exist (`f185e03` and `e237a0e` reused it). Would change: none.

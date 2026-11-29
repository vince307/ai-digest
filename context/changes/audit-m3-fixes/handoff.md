# Handoff — `audit-m3-fixes` (slice fix:audit-m3-fixes)

Written by the `/10x-plan-review` step of run `2026-11-29-audit-fixes`. Verdict PROCEED: no critical finding, six
warnings fixed in `plan.md`, which now has **six** `tdd` phases (the store-words phase was split into portal (2) and
parsers (3)); 49 Progress rows open. The next agent must not change the two byte-identical lines (`run: mode=daily
portal_errors=unknown` and `run: mode=check engine_db=… usage_db=…`): the new words go into a new last field and a
new check line, and the same-phase ERE rule (phase 2 adds `plan|guests|editions` to both `fault` copies) still binds.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-m3-fixes`, cut from `main` at `a6743ad` |
| Commits | 4 on top of `a6743ad`: change identity, research, plan, `docs(audit-m3-fixes): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| Progress rows remaining | 49 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `context/changes/audit-m3-fixes/reviews/plan-review.md` | the review: 0 critical, 6 warnings (fixed), 3 observations (2 fixed, 1 accepted), `VERDICT: PROCEED` |
| `context/changes/audit-m3-fixes/plan.md` | revised: six phases, new sections „Triggered follow-ups (plan review)” and „Known risks”, phase 1/3/5/6 contract fixes, renumbered Progress |
| `context/changes/audit-m3-fixes/plan-brief.md` | phase table and decision rows synced to six phases and the narrowed Friday claim |
| `context/changes/audit-m3-fixes/change.md` | `status: plan_reviewed` |
| `context/changes/audit-m3-fixes/handoff.md` | this file |

## 3. Verification

| command | result |
|---|---|
| `git branch --show-current` | `feat/audit-m3-fixes` |
| `ls -l` of 27 plan paths | all exist |
| greps: `withReadPass` (+ 4 M-3 callers), `AUTH_ERRORS`, `assistantError`, `PLACEHOLDER`, `startSink`, `FRIDAY_SENTENCE`, wrapper `friday_alerts`/`mode_friday`/`portal_errors_line`/`portal_ready`/`mode_check`/`stamp_failed`, `ad-ops-root` `portal_ready`/`portal_state`/`cmd_runs`, `prod-verify.sh` `skeys`, `run-send.ts` line words | match the revised plan (details in plan-review.md „Grounding”) |
| `grep 'portal_errors=unknown' deploy/systemd/ai-digest-run.test.ts` | two whole-line assertions → F2 |
| `grep 'mode=check engine_db' deploy/systemd/ai-digest-run.test.ts` | whole-line assertions with `\n` → F3 |
| Progress↔Phase script (criteria bullets vs rows per phase) | 6/6 phases match: 5+3, 7+0, 4+2, 5+2, 7+2, 7+5 |
| `grep -c '^Driver: tdd' plan.md` / `^Full e2e in phase gate:` | 6 / 6 (yes: 1, 2, 5; no: 3, 4, 6) |
| Gate suites | not run: docs-only step, no code changed |

## 4. Next command

`/10x-tdd audit-m3-fixes phase 1`

## 5. Open

- `[human]` rows (Step 6): 1.7 threshold 1 for `door_failed=`; 1.8 SMTP classification by `err.command`; 6.12 the five
  DESIGN-GAP `FRIDAY_SENTENCE` proposals (`src/core/run-notify-failure.ts` `FRIDAY_SENTENCE`).
- `[visual]` row 5.8 (plan tiles in four store states) needs the visual gate in impl-review.
- Unproven at runtime: whether the CLI ends a `max_output_tokens` chat turn as success + `stop_reason` or `is_error`,
  and whether an assistant `error` can precede a recovered full answer (`src/core/chat/agent.ts` `createChatAgent`);
  phase 5 covers both with fake-`query` rows.
- Re-armed follow-ups to write in phase 6's `follow-ups/review-fixes.md`: guest-access #6, wrapper-alarm-gaps
  (`BUSY_RETRIES`, `mv -fT`), landing-gates F10, plan-usage-meter #11, chat-share-obs-fixes (oom, usage API) — plan
  „Triggered follow-ups”.
- PR #142 (owner decisions, `lessons.md`) still unmerged; its retry-only lesson binds implement and impl-review.
- Carried risk: a short uncounted window for `guests_db=error` between the image deploy and the reinstall (plan table).

## 6. Autonomous decisions

- **Split the store-words phase** (F1). Chosen: Phase 2 portal / Phase 3 parsers, later phases renumbered. Rejected:
  keep five phases with a „continue mid-phase” note (would leave uncommitted work across a hand-off). Why: the old
  phase spanned three parsers in bash plus the portal in TS; the split is green alone because the old `portal_ready`
  loops ignore unknown lines (checked). Would change: an implementer finding phase 3 cannot pass without a portal edit.
- **New check line instead of four appended fields** (F3); **failed-read daily line unchanged** (F2). Why: exact-line
  tests and the `cmd_runs` 330-character cut. Would change: the owner wanting one long check line.
- **Friday equality test textual, `stamp-failed` excluded** (F4). Would change: a decision to give every check reason a
  sentence.
- **End state narrowed to editions-era exits; OB-337 stays out** (F5). Would change: the owner pulling OB-337 into this
  change.
- **Fired follow-up `AUTH_ERRORS` pulled into phase 5; chat success rule uses only the last assistant `error`, routed
  through the `is_error` classification** (F6). Would change: SDK evidence that an assistant `error` never precedes a
  full answer (then the simpler rule is equivalent).
- **Review report decided in place**: „Save report” + autonomous triage (no AskUserQuestion); no RETHINK, so plan.md
  was edited.

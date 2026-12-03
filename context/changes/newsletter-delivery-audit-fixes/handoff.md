# Handoff — `newsletter-delivery-audit-fixes` (slice fix:newsletter-delivery-audit-fixes)

Written by the `/10x-plan` step. The plan has three `tdd` phases (wrapper; delivery + door + #155 wait; list mail strip +
docs + seam sweep), 29 unchecked Progress rows, no migration. The next agent must not let any phase change the field
sequence of the `newsletter: send edition=…` counts line: the old wrapper's anchored `NEWSLETTER_SEND_ERE` would stop
matching; the `held` split goes on its own line.

## 1. State

| | |
|---|---|
| Branch | `feat/newsletter-delivery-audit-fixes`, cut from `main` at `efd5874` |
| Commits | 3 on top of `efd5874`: change identity, research, `docs(newsletter-delivery-audit-fixes): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 29 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/newsletter-delivery-audit-fixes/plan.md` | Plan: 3 phases with Driver lines, rollout matrix, 11 autonomous decisions, `## Progress` (29 rows) |
| `context/changes/newsletter-delivery-audit-fixes/plan-brief.md` | Two-page brief |
| `context/changes/newsletter-delivery-audit-fixes/follow-ups/review-fixes.md` | #1 OB-424 deferred with `Trigger:`; #2 the follow-ups this change closes |
| `context/changes/newsletter-delivery-audit-fixes/change.md` | Frontmatter `status: preparing → planned` |
| `context/changes/newsletter-delivery-audit-fixes/handoff.md` | This file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/newsletter-delivery-audit-fixes` |
| `scripts/ci-local.sh --log 38dac1bb0a935bd93badfa4db8e005237053e5e2 gate\|ops-check\|e2e\|image` | `Test Files  250 passed (250)`, `ALL PASSED`, `142 passed (3.0m)`, `PASS: newsletter-sends track in the image` — the lines cited by the `(CI at ship)` rows |
| Code anchors re-read in this step | `mode_friday` start block after the alert echo, `mode_newsletter`, `step` newsletter branch, `NEWSLETTER_SEND_ERE`; `deliverEdition` (`Error("read")`, empty `forget` catch, `held++`); `begin` → `"begun" \| "exists"`; `withNewsletterRead` drops `code`; `handleDoor` `answer(200)` for one-click; `render.ts` `section` = `## <title>`; `FRIDAY_SENTENCE` key test name — all as research says |
| Plan mechanics | each phase body opens with `Driver:`, `Driver why:`, `Full e2e in phase gate:`; Success Criteria ↔ Progress one-to-one (9 + 10 + 10 = 29) |
| `grep -c newsletter-delivery-audit-fixes context/foundation/roadmap.md` | 0 — no roadmap edit (non-roadmap fix) |
| Unit / lint / typecheck / build / e2e | not run: docs-only step, no code changed (baseline on main per contract: unit 250 files / 5013 tests, e2e 142) |

## 4. Next command

`/10x-plan-review newsletter-delivery-audit-fixes`

## 5. Open

- `[human]` rows (owner checklist): 1.8 accept the DESIGN-GAP sentence `src/core/run-notify-failure.ts`
  `FRIDAY_SENTENCE["newsletter-start"]` and decision 1 `[human-review]`; 3.9 post-ship reinstall outside the
  Friday/Tuesday window; 3.10 first Friday/Tuesday journal lines after the reinstall — all `blocks: none`.
- `[human-review]`: plan decision 1 — a failed list start now raises the Friday/Tuesday exit and mails, reversing the
  S-08 rule „the list outcome never touches the alert” (H-335 read as consent).
- DESIGN-GAP: `FRIDAY_SENTENCE["newsletter-start"]` (text in plan Phase 1 § 3). No other new copy (decision 6).
- Follow-ups: `follow-ups/review-fixes.md` #1 OB-424 (Trigger: first `rejected=` above 0 in a `run: mode=newsletter`
  line, or the owner's answer); #2 lists `2026-12-02-newsletter-delivery` #3/#5 and `2026-11-30-tester-request-form` #2
  as closed by this change (phase 3 fills the shas).
- Timing: Friday 2026-12-04 05:00–09:15 refuses deploy and reinstall; at 0 subscribers every wrapper × image mix is
  harmless (plan rollout matrix).
- `Refs: #155` goes in the phase 2 commit body (the `action-skew.spec.ts` edit).
- Gap (not blocking): provider behaviour on a one-click 503 is unverified (plan Known risks).

## 6. Autonomous decisions

1. **Skill interview decided in place**: complexity LOW–MEDIUM, zero questions (H-328/H-334/H-335, change.md and research
   settle every choice); phase structure approved by the agent. Would change: plan-review finding an unsettled product
   choice.
2. **Three phases, not four**: research's phases 2 (delivery) and 3 (door) merged; the #155 wait moved into that phase
   because it runs the full E2E, so the gate does not meet the known flaky. Rejected: a separate `e2e` phase (no new
   browser risk; a busy store cannot be produced from the browser). Would change: a phase gate too large for one agent.
3. **`result=none` only when the step exited 0** (plan decision 3). Would change: a reader needing the word on failed runs.
4. **No new copy beyond `FRIDAY_SENTENCE["newsletter-start"]`** (research recommendation). Would change: the owner asking
   for an INTRO clause or a door clause.
5. **OB-424 deferred** with a `Trigger:` (change.md decision 3). Would change: the owner asking for automatic removal now.
6. **`[human-review]` carried**: the reversal of the S-08 alert rule (plan decision 1, row 1.8). Would change: the owner
   rejecting the alarm (fallback: a 09:15 check question).

# Handoff — `digest-recipients-test-mail` (slice S-09)

Written by the `/10x-plan` step of run `2026-11-18-silent-fallbacks-s09`. `plan.md` has five coarse phases (tdd, tdd,
impl, tdd, e2e) with `## Progress` (34 rows, none done); `change.md` is `planned`, the roadmap row is `planning`. The
next agent must not get wrong: the portal's test mail never falls back to `MAIL_TO` (`fallback: "none"`; the E2E env sets
`MAIL_TO`, production `portal.env` does not), `MAIL_TO` stays required and stays the alert address, and no address may
appear in any log line, journal word or wrapper record.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-recipients-test-mail`, cut from `main` at `eb72da0` |
| Commits | 3 on the branch: change identity, research, `docs(digest-recipients-test-mail): plan` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `planned` (`metadata-guard.mjs mark-planned`) |
| `## Progress` rows remaining | 34 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-recipients-test-mail/plan.md` | full plan: 5 phases, Driver lines, autonomous decisions, Progress |
| `context/changes/digest-recipients-test-mail/plan-brief.md` | two-page brief with the key-decisions table |
| `context/changes/digest-recipients-test-mail/change.md` | status `planned`; DESIGN-GAP G1–G3 copy note |
| `context/foundation/roadmap.md` | S-09 `proposed` → `planning` (table row and item body), `updated` |
| `context/changes/digest-recipients-test-mail/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-recipients-test-mail` |
| `grep -n '^Driver\|^Full e2e' plan.md` | 5 phases, each with `Driver:`, `Driver why:`, `Full e2e in phase gate:` (yes for 3 and 5) |
| Success Criteria ↔ Progress | checked one-to-one per phase (P1 4+1, P2 4+1, P3 4+4, P4 6+5, P5 4+1) |
| Anchors | `requestLoginLink`, `run-settings.test.ts`, `run-notify-failure.test.ts`, `warsawDayStart`, `smtpWord`, `mode_friday`, `step`/`$OUT_FILE`, `ad-ops-root` word list confirmed in the tree |
| gate suites | not run: docs-only step, no code changed (baseline in the contract: unit 158 files, e2e 75 after silent-fallback-alarms) |

## 4. Next command

`/10x-plan-review digest-recipients-test-mail`

## 5. Open

- Human checklist (Progress): 3.5 owner confirms product defaults (cap 5/day, `To`, store-fault alert, partial alert,
  G1–G3 copy); 3.6 owner confirms the PRD reading (portal test via portal SMTP copy, needs a saved list); 3.7 visual gate
  of every card state; 4.9 reinstall `deploy/` after deploy; 4.10 first Friday send to the stored list; 4.11 one live
  test mail; 4.8 `[reviewer] (CI at ship)` ops-check log.
- DESIGN-GAPs G1 (card), G2 (test button states, transport note), G3 (test mail subject/body): copy in `plan.md` Phase 2
  § 2 and Phase 3 § 3, noted in `change.md`.
- Follow-ups folded in: filters-prompts-model 11 (`commitPromptVersion`, Phase 1) and 13 (`settings-props.ts`
  `filtersView`/`promptView` words, Phase 3); 14 not triggered, the new form keeps typed text.
- Risk for review: Phase 3 states „failed”, „SMTP not configured”, „store unavailable” are not reachable in the normal
  E2E env; the visual gate must start a portal with the matching env/file state (never `data/`).
- Roadmap header still cites `prd-v2.md` (FR-013/014 identical in v3); not edited.

## 6. Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill's interactive steps (complexity, questions, phase approval, clipboard) | skipped | AskUserQuestion | contract rule 1 | none |
| 2 | Portal test-mail fallback | `fallback: "none"` (needs a saved list); CLI `"env"` | one fallback for both | portal never sees `MAIL_TO`; E2E sets it, prod does not | `MAIL_TO` added to `portal.env` |
| 3 | PRD literal FR-013 | test mail available in the portal only after a list is saved, via portal SMTP | engine-path test | research § 5; `[human]` 3.6 names it | owner wants the Friday path tested from the portal |
| 4 | Test-mail cap | 5 per Warsaw day, counted before send, refusals not counted | 10; no cap | bounds abuse without a migration | owner value |
| 5 | Partial Friday rejection | marked sent, ` rejected=<n>`, exit 1, reason `recipients-rejected` | failure/resend; exit code only | no duplicate mail; record says why | owner wants no alert |
| 6 | Phase cut | 5: tdd, tdd, impl, tdd, e2e; wrapper/docs (seam sweep) before E2E | research order (E2E before wrapper); a docs phase | step prompt ordering rule | plan review asking a split |
| 7 | Phase 3 driver | impl with full e2e | tdd | rendered client form; behaviour proven by Phase 5 and the visual gate | none |
| 8 | Follow-ups 11 and 13 | folded in | re-defer | same files, triggers met | plan review finds them large |
| 9 | Plan brief | written | skipped | skill Step 4.5 | none |

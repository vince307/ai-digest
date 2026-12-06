# Poprawki audytu #165 — Plan Brief

> Full plan: `context/changes/audit-165-newsletter-demo-fixes/plan.md`
> Research: `context/changes/audit-165-newsletter-demo-fixes/research.md`

## What & Why

Four findings of the closing audit of run 2026-12-04 (PR #165) that the owner wants fixed before opening the demo door
(`PORTAL_DEMO=1`): a confirmed uncertain send can silently skip the subscriber list (OB-433, high), a partly delivered
list reads `ok` (OB-434), the demo store is invisible to the 09:15 check, `ssh ad-ops status` and `prod-verify.sh`
(OB-436), and a lost demo link is not counted as a lost visitor request (OB-437).

## Starting Point

`send --confirm` writes `sent_at = send_started_at`, so a confirm after 36 h makes the list and its check read `stale`.
`newsletter check` only tests „zero rows”. Readiness already prints `demo_db=`, but the wrapper, `ad-ops-root`,
`prod-verify.sh` and the owner's props ignore it; `door_failed=` names only unsubscribe and tester.

## Desired End State

A confirmed edition counts from the confirm (the check names a forgotten list for 36 h); `newsletter check` says
`partial reason=left|started` and the check alarms; the check, status and verify show and alarm on `demo_db`, the owner
views log degraded reads, and a test fails if a readiness store misses any surface; `door_failed=` counts a lost demo
link and `faults=` an owner-side sample refusal.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| OB-433 anchor | `sent_at` = confirm time, no migration `[human-review]` | Same meaning as a normal send; reverses audit-batch decision 4 | Research |
| Confirm during a run | refuse on a live `data/run-active`, exit 1 | Closes follow-up audit-batch #7 in the same function | Research / Plan |
| OB-434 | per-subscriber hashed-key comparison, `partial reason=left\|started`, both alarm `[human-review]` | Totals give false alarms after unsubscribes | Research |
| OB-436 shape | own check line, own `prod-verify.sh` group, enumerating test, props logging `[human-review]` | Keeps pinned lines byte-identical; an old `ad-ops-root` does not mute M-3 keys | Research |
| demo-account #7 | `fault`, not `door_failed` | The visitor saw the refusal | Research |
| `newsletter_sends_db=error` | `STATE_WORDS` entry, no ERE | Only the CLI reaches it; its visible form is the check word | Plan |
| Phases | 4 (research's 4 and 5 merged) | Each phase pays a full gate; docs belong to the sweep | Plan |

## Scope

**In scope:** OB-433, OB-443 (free), OB-434, OB-436, OB-437; follow-ups audit-batch #7, #8 (parts 1, 3), #2 (demo part),
demo-account #7; DESIGN-GAP sentences; runbook §§ 7, 15, 16; `AGENTS.md`.

**Out of scope:** OB-435/442/448 („since” stamps), OB-439/449, OB-440/446 and the rest of #165; any migration; the
`newsletter send <label>` override; demo.db backup; any rendered UI change.

## Architecture / Approach

Engine changes in `run-send.ts` and `newsletter/check.ts` (+ two read helpers); shell changes in the wrapper,
`ad-ops-root` and `prod-verify.sh`, bound by `deploy/readiness-fixtures.ts`, `deploy/engine-line-fixtures.ts` and a new
`deploy/readiness-names.test.ts`; owner props log through `portalLog`. Ship = deploy plus reinstall in one sitting.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Confirm time (tdd) | `sent_at` = confirm, run-active refusal, list hint, sentence, runbook § 7 | reversing an earlier owner decision |
| 2. Partial list (tdd) | `partial` word, `newsletter-partial`, INTRO, sends head word | `started` rows alarming after a delivered-but-uncertain mail |
| 3. `demo_db` triple (tdd, full E2E) | check line + reasons, status key, verify group, enumerating test, props lines | key order and old-`deploy/` compatibility |
| 4. Door counters + docs (tdd) | `door_failed=`/`faults=` demo words, clause, AGENTS, follow-ups, sweep | ERE copies out of step |

**Prerequisites:** branch `feat/audit-165-newsletter-demo-fixes`; Docker for the installer test.
**Estimated effort:** 4 phase sessions plus review and ship.

## Open Risks & Assumptions

- The owner may reject decision 1 (prefers a silent skip) — then phase 1 reverts to a hint-only change.
- `reason=started` can alarm up to twice after an uncertain delivery that arrived.
- Ship window: not Tuesday 2026-12-08 05:00–09:15 or Friday; before `PORTAL_DEMO=1`.

## Success Criteria (Summary)

- A confirm after 36 h leads to the list (or an alarm), never a silent skip; a partial list alarms.
- After the reinstall `ssh ad-ops runs` shows `run: mode=check demo_db=absent` and `ssh ad-ops status` `portal_demo_db=`.
- A lost demo link raises `door_failed=` in the daily mail.

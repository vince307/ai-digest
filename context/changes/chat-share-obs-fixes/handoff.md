# Handoff — `chat-share-obs-fixes` (slice fix:chat-share-obs-fixes)

Written by the `/10x-plan-review` step of run `2026-11-16-chat-share-fixes`. The plan is reviewed (VERDICT: PROCEED) and
patched in place; nothing is implemented. The next agent must not let any new readiness fact reach `ready=` or
`problems=` (`scripts/prod-verify.sh` would roll back the deploy that introduces it), must never log free text, and now
runs the FULL E2E suite in every phase gate (Phases 1 and 3 were corrected from `no`).

## 1. State

| | |
|---|---|
| Branch | `feat/chat-share-obs-fixes`, cut from `main` at `8603f6f` |
| Commits | 4 on the branch after this step: change identity, research, plan, `docs(chat-share-obs-fixes): plan review` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the commit (only the files below staged) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/chat-share-obs-fixes/reviews/plan-review.md` | review report: 2 CRITICAL, 4 WARNING, 3 OBSERVATION, rollback-safety and follow-up checks, VERDICT line |
| `context/changes/chat-share-obs-fixes/plan.md` | patched: Phase 1/3 `Full e2e in phase gate: yes` + `Full e2e why:` lines and gate criteria/rows 1.3, 3.3; Phase 2 §4 request lines under existing heads (`chat_turn=refused reason=bad_request cause=…`); Phase 4 file lists (+ `share-props.ts`, `chat/actions.ts`, two E2E specs), probe via uncached `openReadOnly`; Phase 5 seam sweep + visual row 5.6 additions; Phase 6 case ordering; new `## Known risks` |
| `context/changes/chat-share-obs-fixes/plan-brief.md` | phase table: Phases 1 and 3 marked „e2e in gate” |
| `context/changes/chat-share-obs-fixes/change.md` | `status: plan_reviewed` |
| `context/changes/chat-share-obs-fixes/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/chat-share-obs-fixes` |
| `ls -l` of 13 plan paths; `git grep -l` of 10 plan symbols | all present |
| `deploy/systemd/ai-digest-run.sh` `portal_ready`, `deploy/ops/ad-ops-root` `portal_ready` | whole-line `case` arms (`db=*)`), so `chat_db=`/`share_db=` cannot become `db=` problems; `chat=` parsed by neither → rollback safe both ways |
| `src/core/portal/readiness.ts` `checkReadiness` | `ready = configOk && db.ok && smtp.ok`; plan adds nothing to it |
| `deploy/ops/ad-ops-root` `cmd_runs` sed head list | has no `chat_request=`/`share_request=` → finding F3 |
| `git grep "chat=fake"` | `tests/e2e/item-chat.spec.ts`, `team-summary-share.spec.ts` assert `/^chat=fake$/m` → F4 |
| `git grep "chatMode(\|chatAvailability"` | extra callers `src/app/items/[id]/chat/actions.ts`, `share-props.ts` → F4 |
| `src/core/db/read-only.ts` `readOnlyHandle` | caches per path (`handles` map) → F5 |
| `grep '^- \[ \]' plan.md` / Progress↔Phase | 37 rows, 6/6 phases, criteria one-to-one |
| lint / typecheck / unit / build / smoke / e2e | **not run** — docs-only step; baseline (unit 110 files / 2320 tests, e2e 47 at `8603f6f`) inherited, unverified |

No deliberate break: nothing testable was written.

## 4. Next command

`/10x-tdd chat-share-obs-fixes phase 1`

## 5. Open

- **Phases:** 1 CRITICAL pair (tdd, full e2e); 2 cause words + store errors + one-shot lines (tdd, full e2e); 3 share
  transitions + share actions + sources journal (tdd, full e2e); 4 readiness + Friday check + `deploy/` (impl, full e2e,
  own docker build + `image-smoke.sh` + installer test); 5 client states + E2E fakes + seam sweep (impl, full e2e,
  visual); 6 E2E specs (e2e; new chat cases before the existing limit case in the serial `item-chat.spec.ts`).
- **Known risks** (plan `## Known risks`): wide Phases 2/3/5 — hand off at a sub-change boundary; `absent` vs
  `runs_db=missing`; fired-but-deferred follow-ups (Markdown answers, share visual observations).
- **Human checklist (after the merge, in this order):** 1.6 PRD v2 amend via `/10x-prd` (`allowed_warning` never
  pauses); 4.8 reinstall `deploy/` after `prod-verify <merge sha>` exits 0 and before the token; 4.9 token into
  `portal.env` (runbook § 16), restart, `portal_ready=yes`; 5.7 owner accepts G2/G3/G5/G7 wording; 5.8 first live chat
  turn, partial send never checked live.
- **DESIGN-GAPs** G2, G3, G5, G7 (research § E wording); G1, G4, G6 reuse existing copy.
- **Follow-ups to write in Phase 5** (`follow-ups/review-fixes.md`): auth escalation, cgroup OOM read, rejected-list
  persistence, deferred MEDIUM/LOW, note that item-chat „Revisit the usage API” is stale.
- **No migration:** any phase finding one necessary stops with `BLOCKED`.

## 6. Autonomous decisions

- **Interactive triage replaced by in-place fixes** (contract: never ask). CRITICAL and obvious WARNINGs fixed in
  plan.md; F7/F9 accepted into `## Known risks`. Would change: a maintainer reading the report and disagreeing.
- **F3: existing journal heads instead of editing `ad-ops-root`.** Rejected: adding `chat_request=|share_request=` to
  `cmd_runs` (would fire the conditional OB-119 / portal-audit F4 ride-alongs and break the plan's „`ad-ops-root`
  unchanged”). Would change: the maintainer wanting a separate request head.
- **F5: uncached `openReadOnly` per readiness call.** Rejected: the cached `readOnlyHandle`. Why: optional stores
  already hold their read-write handle; no second long-lived handle. Would change: readiness call volume making the
  open cost visible.
- **`Full e2e why:` as a separate line** so the `Full e2e in phase gate: yes` line stays machine-exact.
- **OB-111 owner decision not overturned**; `[human]` row 1.6 already names the PRD amend.
- **Phase count kept at 6**; no merge/split (Phase 6 is thin but is the required separate `e2e` driver after the seam
  sweep). Would change: Phase 3 proving too large (fallback in plan).

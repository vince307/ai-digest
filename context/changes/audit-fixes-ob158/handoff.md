# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-plan-review` step: verdict PROCEED, three warnings fixed in `plan.md`, `change.md` is
`plan_reviewed`. The next agent must not get wrong: the Phase 1 TLS row comes from a level-0 `CERT_HAS_EXPIRED` error
(not `https://` to a plain-HTTP socket, which gives `EPROTO` → `other`), and the guarded-path timeout now reads
`AbortError ABORT_ERR` (cause still `timeout`) while every `fetch` collector line stays byte-identical.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | 4 on the branch after this step: change identity, research, plan, `docs(audit-fixes-ob158): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 26 (`grep -c '^- \[ \]' plan.md`): 18 automated, 6 `[reviewer]` (2 `(CI at ship)`), 2 `[human]` |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-ob158/reviews/plan-review.md` | the review: 0 critical, 3 warnings (fixed), 3 observations; focus checks; `VERDICT: PROCEED` |
| `context/changes/audit-fixes-ob158/plan.md` | edited: Key Discoveries (guarded-path shapes), Desired End State (TLS wording), Phase 1 test contract (TLS via `CERT_HAS_EXPIRED`, timeout row) and success bullet 2, Phase 4 per-key word lists and row 4.9 expected values, new `## Known risks` |
| `context/changes/audit-fixes-ob158/plan-brief.md` | one risk line aligned with the TLS row |
| `context/changes/audit-fixes-ob158/change.md` | `status: plan_reviewed` |
| `context/changes/audit-fixes-ob158/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-ob158` |
| Node 22.22 probe (scratchpad script, local sockets only) | `node:http` refused `Error ECONNREFUSED connect`; reset `Error ECONNRESET read`; `https` to plain HTTP `Error EPROTO write`; `http.request` signal timeout `AbortError` code `"ABORT_ERR"` (string), cause `TimeoutError` (numeric code); `fetch` timeout `TimeoutError` numeric code |
| `ssh ad-ops runs` (read-only, allowlisted) | portal journal shows `chat_turn=complete`, `share_generate=draft` (token set) and an earlier `cause=msg_native_cli_binary_for` (binary-less image) |
| Code reads | `transportTags`/`causeChain`/`describeError`, `sourceCause`, `checkFeed`, `createGuardedFetch` `hop`; `turn.ts`/`share.ts` `execute`; `active-turn.ts` `endTurn`/`stopTurn`; `use-chat-stream.ts`/`use-share-stream.ts` (Stop awaits `stopTurnAction` before the abort); `ad-ops-root` `portal_state`/`portal_ready`/`cmd_status`/`cmd_runs` filter; wrapper `portal_ready`; `readiness.ts` `chatLine`/`optionalStoreLines`/`dbWord`; `guards.ts` `chatMode`; `prod-verify.sh`; `prod-deploy-local.sh` exits; `install-ops.test.sh` key loop |
| Plan structure | `Driver:` 4× `tdd`, `Full e2e in phase gate:` 4× `no` (all right); Progress 1:1 with success criteria |
| Gate suites | not run: docs-only step, no code changed |

No deliberate break: nothing implemented. Lessons: `context/foundation/lessons.md` absent.

## 4. Next command

`/10x-tdd audit-fixes-ob158 phase 1`

## 5. Open

- `[human]` row 4.8: after the verified deploy, reinstall `deploy/` (runbook `deploy/README.md` § 15). Order: merge →
  deploy → `scripts/prod-verify.sh` (notice „portal_chat keys missing” expected) → reinstall.
- `[human]` row 4.9: after the reinstall `ssh ad-ops status` shows the five `portal_chat*` keys (expected `enabled none
  found ok ok`) and `scripts/prod-verify.sh <deployed sha>` exits 0 without the notice.
- `[reviewer] (CI at ship)` rows 3.7, 4.7.
- `plan.md` `## Known risks`: `EPROTO` stays `cause=other` (`sourceCause` `tls` regex); `add-source` timeout detail
  `AbortError ABORT_ERR`; `portal_chat_db=busy` → exit 3; `DB_TOO_NEW` notice vs Friday alarm.
- Follow-ups: Phase 4 writes `follow-ups/review-fixes.md` (db-offsite-backup #4 for `ad-ops-root` `cmd_status`; the
  `turn.ts`/`share.ts` `execute` duplication), each with a new `Trigger:`.

## 6. Autonomous decisions

1. **Skill's interactive triage replaced by in-place triage** (step prompt): CRITICAL → fix, WARNING → fix if obvious,
   else Known risks; OBSERVATION → record. Would change: a human in the loop.
2. **F1 TLS row from a modelled level-0 `CERT_HAS_EXPIRED` error, not a real TLS socket.** Rejected: committing a test
   cert/key fixture (none exists; key material in the repo); widening `sourceCause` with `EPROTO` (classification change,
   against reviewer row 1.5 „regexes unchanged”, like OB-129). Would change: the owner wanting `EPROTO` classified `tls`.
3. **F1 timeout detail change accepted** (`feed request failed (AbortError ABORT_ERR)`): no reader parses the detail and
   `cause=timeout` holds. Rejected: filtering `ABORT_ERR` in `transportTags` (special case for one code). Would change: a
   reader that matches the old detail text.
4. **Phases kept at four** (F6). Rejected: merging 3 and 4. Why: two separate review surfaces; merged Phase 4 would be
   too wide for one agent. Would change: none expected.
5. **Verdict PROCEED** (not RETHINK): the approach holds in code; all fixes are local edits to the plan.

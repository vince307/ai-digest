# Handoff — `audit-fixes-ob158` (slice fix:audit-fixes-ob158)

Written by the `/10x-research` step. `research.md` answers (a)–(d) with file:line evidence; OB-158 was re-probed offline
(raw `node:http` errors keep `code` on level 0, `transportTags` drops it). The next agent must keep the collector's
`request failed (<tags>)` lines byte-identical and must not change `reason=` or any stored chat/share value.

## 1. State

| | |
|---|---|
| Branch | `feat/audit-fixes-ob158`, cut from `main` at `6b052c5` |
| Commits | 2 on the branch after this step: `docs(audit-fixes-ob158): change identity (autonomous run)`, `docs(audit-fixes-ob158): research` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `preparing` (set by `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit (three files below changed) |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/audit-fixes-ob158/research.md` | findings (a) OB-158, (b) OB-147, (c) OB-149, (d) phasing; recommended fix seams, verify exit table, open questions |
| `context/changes/audit-fixes-ob158/change.md` | frontmatter only: `status: preparing`, `updated` |
| `context/changes/audit-fixes-ob158/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/audit-fixes-ob158` |
| Offline probe (scratchpad `probe.mts`, tsx, sandbox disabled for tsx IPC; real `createGuardedFetch` with a stub `lookup` and a closed local port) | `ENOTFOUND`/`EAI_AGAIN` → chain `[{Error, <code>, getaddrinfo}]`, `transportTags` = `Error`; refused → `[{Error, ECONNREFUSED, connect}]`, `Error`; undici `fetch` refused → `TypeError` with no level-0 code |
| grep of callers (`transportTags`, `sourceCause`, `getBounded`, `causeChain`; readers of `cause=`, `chat_turn`, `portal_ready`) | complete lists in `research.md` |
| Gate suites (lint, typecheck, unit, build, smoke, e2e) | not run: docs-only step, no code changed |

No deliberate break: nothing was implemented.

## 4. Next command

`/10x-plan audit-fixes-ob158`

## 5. Open

- `[human]` after the verified deploy, reinstall `deploy/` (runbook § 15 block „Reinstalacja po zmianie w `deploy/`”:
  `rsync -rlpt --delete deploy/ …:/root/ai-digest-deploy/`, then `bash /root/ai-digest-deploy/ops/install-ops.sh`), so
  `ssh ad-ops status` prints the new `portal_chat*` keys (`deploy/ops/ad-ops-root` `portal_state`). Until then
  `scripts/prod-verify.sh` must treat missing keys as a notice. Order: merge → deploy → verify → reinstall.
- `[human]` post-token check (runbook § 16 chat paragraph) moves from `portal_ready=yes` to `portal_chat=enabled`,
  `portal_chat_bin=found`.
- Plan decisions left open (research recommends): `DB_TOO_NEW` of `chat_db`/`share_db` in verify = notice (not exit 1);
  `portal_chat_reason=error` = notice; key layout = five single-word keys.
- Follow-ups to re-defer at archive (table in `change.md`): db-offsite-backup #4 (trigger does not fire: `cmd_status`
  not edited), `turn.ts`/`share.ts` duplicate execute shape. OB-148, OB-129/OB-130, OB-119, OB-150, OB-152, OB-159,
  OB-163 stay for the periodic batch.

## 6. Autonomous decisions

1. **OB-158 fix point: `transportTags` reads level 0's `code`/`syscall`** (not `checkFeed` `{ cause }`). Why: one
   loss point, CLI detail becomes informative, matches `describeError`; undici level 0 carries no string code so the
   collector lines stay. Would change: a caller found whose level-0 error has a string `code` that must stay hidden.
2. **OB-147 words `timeout`, `run_active`, `disconnected`, `stopped`, keep `deadline`**, set in the `turn.end` branch
   of `execute` (both files), not via a new `Active.end.cause`. Why: `turn.end.reason` already identifies the end
   exactly; no reader parses chat/share `cause=`. Would change: a real agent failure racing our abort with a more useful
   cause (then keep any non-`none` outcome cause).
3. **OB-149: five single-word keys** (`portal_chat`, `portal_chat_reason`, `portal_chat_bin`, `portal_chat_db`,
   `portal_share_db`) rejected the audit's composite `portal_chat=<mode> reason= bin=`. Why: `prod-verify.sh` and
   `install-ops.test.sh` read one value per key. Would change: the owner preferring the composite line for reading.
4. **Verify exit policy** (refines change.md decision 4): missing/`unknown` notice; dark chat (`no_token`) exit 0;
   `bin=missing` and image store words exit 1; `api_key`, `fake`, external store words exit 3; `DB_TOO_NEW` and
   `reason=error` notice. Why: classify by who can fix it, never request a rollback a rollback cannot satisfy. Would
   change: the owner wanting chat out of verify entirely (keys only).
5. **Four phases, all `tdd`, no full E2E**: no rendered UI or route changes. Would change: the plan touching the
   `/sources` copy or an SSE frame.

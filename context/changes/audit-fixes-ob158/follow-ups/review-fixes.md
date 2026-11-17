# Follow-ups — audit-fixes-ob158

## db-offsite-backup #4: backup keys in `ssh ad-ops status`

`cmd_status` of `deploy/ops/ad-ops-root` still prints no backup keys (the chat keys landed in `portal_state` only).

Trigger: the periodic audit batch, or the next cmd_status edit after audit-fixes-ob158

## `turn.ts` / `share.ts` duplicate the execute/log shape

Both `execute` branches build the same journal words and end handling; a shared helper was left out of this slice.

Trigger: the next feature slice that edits either execute

## impl-review F2: AGENTS.md mode list for `portal_chat=`

AGENTS.md lists `portal_chat=<enabled|disabled|fake|other|unknown>`; `ad-ops-root` keeps any plain word, so a new readiness mode would pass through as itself (and `prod-verify.sh` would give it a notice).

Trigger: a change to the `chat=` mode vocabulary in `src/core/portal/readiness.ts` `chatLine`

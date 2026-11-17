# audit-fixes-ob158 — Plan Brief

> Full plan: `context/changes/audit-fixes-ob158/plan.md`
> Research: `context/changes/audit-fixes-ob158/research.md`

## What & Why

Three findings of the 2026-11-16 observability audit, scope fixed by the owner: OB-158 (a blog feed failing on DNS,
refused, reset or TLS logs `cause=other`), OB-147 (chat/share ends we decide log `cause=none`), OB-149 (`ssh ad-ops
status` and `prod-verify.sh` do not see the chat state, and the runbook's post-token check does not depend on chat).

## Starting Point

`transportTags` skips the top-level error's `code`; both `execute` functions keep the adapter's `cause=none` after our
abort; `ad-ops-root` parses only `ready=`/`config=`/`db=` while the Friday wrapper already parses the chat lines.

## Desired End State

`source_add … cause=dns|refused|reset|tls`; chat/share lines say `cause=timeout|run_active|disconnected|stopped`
(`deadline` kept); `ssh ad-ops status` prints five `portal_chat*` keys and `prod-verify.sh` classifies them, tolerating an
old server and an old image; the owner checks `portal_chat=enabled`, `portal_chat_bin=found` after adding the token.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| OB-158 fix point | `transportTags` reads level 0 | one loss point; CLI detail becomes informative; matches `describeError` | Research |
| Collector lines | byte-identical, pinned by tests | undici level 0 has no string `code` | Research |
| OB-147 words | `timeout`, `run_active`, `disconnected`, `stopped`; `deadline` wins | `turn.end.reason` identifies the end exactly | Research |
| Stored values / `reason=` | unchanged, pinned | read by `chat.db`/`share.db` and the UI copy | Change |
| Key layout | five single-word keys | `prod-verify.sh` and the installer test read one value per key | Research |
| Missing / `unknown` keys | notice, exit unchanged | deploy precedes the reinstall; old images must verify | Change |
| `DB_TOO_NEW` (chat/share db) | notice | a second rollback cannot fix it | Plan |
| `reason=error` | notice | `chatMode` throw: neither side known at fault | Plan |
| `bin=missing` / `no_binary` | exit 1 | the binary ships in the image | Research |
| `api_key`, `fake`, external store word | exit 3 `EXTERNAL` | a rollback cannot fix it | Research |
| Precedence | image 1 > external 3 > notice/0, across readiness and chat | the existing token-loop rule | Plan |

## Scope

**In scope:** `http.ts` `transportTags`; `turn.ts`/`share.ts` `execute` branch; `ad-ops-root` `portal_state`/`portal_ready`;
`readiness-fixtures.ts` and both parser tests; `install-ops.test.sh` key loop; `prod-verify.sh` + tests; runbook § 13/§ 16;
AGENTS.md; follow-ups file.

**Out of scope:** OB-148, OB-129/OB-130, `cmd_status` backup keys, `ai-digest-run.sh`, `readiness.ts`, any `reason=`/stored
value/SSE/UI change, a shared `execute` helper, migrations, E2E.

## Architecture / Approach

Engine fixes are local (one pure function, one branch in two files). The server parser follows the wrapper's rules and is
bound to it by the shared fixture list; the local verify script merges chat keys into its existing who-can-fix-it
classification. Order after merge: deploy → verify (missing-keys notice) → `[human]` reinstall → status + verify.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. OB-158 transport cause (tdd) | causes dns, refused, reset, tls through the real guarded transport | moving the `fetch` collector lines |
| 2. OB-147 end cause (tdd) | cause words for the four ends, both files | touching stored `reason`/status |
| 3. OB-149 ad-ops keys (tdd) | five keys in `ssh ad-ops status`, fixture-bound | parsers drifting apart; planted text leaking |
| 4. OB-149 verify + runbook (tdd) | exit table in `prod-verify.sh`, docs, follow-ups | a false rollback before the reinstall |

**Prerequisites:** branch `feat/audit-fixes-ob158`; Docker for local shellcheck; no network for tests.
**Estimated effort:** ~4 agent sessions, one per phase; no full E2E in any gate.

## Open Risks & Assumptions

- A Node/undici upgrade adding a level-0 `code` would change the collector lines (the byte-identity row shows it).
- TLS codes are version-dependent; tests assert `tls` only, from a level-0 `CERT_HAS_EXPIRED` error (a TLS-to-plain-HTTP socket gives `EPROTO` → `other`; plan `## Known risks`).
- Production shows the missing-keys notice until the `[human]` reinstall.

## Success Criteria (Summary)

- A failing feed add names its transport cause in the portal log and the CLI.
- `ssh ad-ops runs` tells a timeout from a Stop for chat and share.
- After the reinstall, `ssh ad-ops status` shows the chat state and `prod-verify.sh` rolls back only what an image can fix.

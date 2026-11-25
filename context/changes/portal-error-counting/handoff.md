# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-new portal-error-counting` (first step of the change, run `2026-11-24-audit-fixes-3`). The change folder
holds only `change.md`: identity, the finding-vs-repo table, follow-ups and decisions. The next agent must not get wrong:
the owner-accepted policy is fixed (advisory `portal-errors`, thresholds 3/5/3/1 for the four existing counters, anon
`client_error` never counted) — every NEW counter, reason, threshold or mail sentence is a `[human]` proposal, and
OB-258's readiness half is already shipped by `daily-guardian` (only its counting half is here).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, cut from `main` at `02bd102` |
| Commits | 1 (`docs(portal-error-counting): change identity (autonomous run)`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-counting/change.md` | identity; sources (audits 11-24 and 11-18, daily-guardian carried follow-ups); finding / repo now / correction table (8 still open, 3 partly fixed, 0 dropped); UI none; migration none; `deploy/` yes; image affected; `[human]` proposals; triggered follow-ups; autonomous decisions |
| `context/changes/portal-error-counting/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-error-counting` |
| Symbol re-reads at `02bd102` | `ai-digest-run.sh` `portal_errors_line` (5 EREs, request/client only), `mode_portal_stopped`, `ai-digest-portal.service` (`Restart=on-failure`, `StartLimitBurst=5`, `SyslogIdentifier=ai-digest-portal`); `engine-line-fixtures.ts` `PORTAL_ERROR_EREs`; `src/instrumentation.ts` (no process handlers); `core/portal/log.ts` `portalLog` (`suppressed` on repeat only, `SEEN_MAX` 256); `client-error.ts` `rollWindow`/`refuseClientError`/`acceptClientError`; `request-error.ts` (no caller); `client-error/route.ts` (caller from `hasSession`); `chat/route.ts` `.catch` → `chat_turn=error`; `usage/record.ts` `bindUsage`; `chat/guards.ts` pool `fault`; `readiness.ts` `optionalStoreLines` (no `settings_db`, `version/version`) |
| Gate suites (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step, no code changed. Baseline inherited, unverified: contract line at `02bd102` (unit 202 files / 3751 tests; e2e 113 passed) |
| Deliberate break | none (no test written in this step) |

## 4. Next command

`/10x-research portal-error-counting`

## 5. Open

- Research must settle (`change.md` § Autonomous decisions): the local probe whether a malformed Server Action reaches
  `src/instrumentation.ts` `onRequestError` (OB-262, audit § 7); whether systemd `Restart=on-failure` fires `OnFailure=`
  per restart or only at the start limit (OB-259); how `portalLog` can flush `suppressed=` at window expiry without a
  timer leak (OB-261); the readiness parser seams (`ai-digest-run.sh` `portal_ready`, `ad-ops-root` `portal_state`,
  `scripts/prod-verify.sh` `chat_class`, `deploy/readiness-fixtures.ts`) for a `settings_db=` line (OB-177); where a
  write-fault counter lives so `chat/guards.ts` closes the pool (OB-178).
- Scope risk: 11 items; if research sizes it above ~5 phases, split the usage/settings readiness half (OB-177/178/187) out.
- `[human]` proposals listed in `change.md` § New counters / reasons / sentences (none decided).
- Conditional follow-ups (`change.md` table): `portal-error-alarms` F9 (`.dockerignore`), `portal-client-errors` #5
  (`withUsageRead`), `chat-share-obs-fixes` `share/actions.ts` label, readiness „two parsers”.
- No DESIGN-GAP added (no UI).

## 6. Autonomous decisions

- **Nothing dropped; 8 open, 3 partly fixed.** Every finding re-read by symbol; only OB-258's readiness half was fixed by
  `daily-guardian`. Would change: a symbol found already counting a fault word → drop that row.
- **Separate `portal_faults=` count under the existing advisory reason**, not a widened `portal_errors=` (would alter an
  owner-accepted threshold). Would change: the owner asking for a distinct reason token.
- **Cookie-presence caller class, no `caller=unknown`.** Would change: evidence that scanners send session cookies.
- **Next step `/10x-research`, not the skill's default `/10x-plan`**: two unverified runtime facts (OB-262 probe, OB-259
  systemd semantics) and four seams must be measured first. Would change: none of those facts mattering to the plan.
- **The skill's clipboard copy of the next command was skipped** (headless run; the orchestrator reads §4).

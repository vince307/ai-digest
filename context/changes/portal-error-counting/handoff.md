# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-research portal-error-counting` (run `2026-11-24-audit-fixes-3`). The slice has `research.md`
(status complete) and no plan yet. The next agent must not get wrong: the audit's OB-259 premise is **contradicted** —
`OnFailure=` already mails per failed portal run on systemd 255; only exit-143 restarts are silent. And unknown Server
Action ids never reach `onRequestError` (only a valid id with a bad/oversize body does). The owner policy (advisory
`portal-errors`, 3/5/3/1, anon never counted) is fixed; every new count/threshold is a `[human]` row.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, cut from `main` at `02bd102` |
| Commits | 2 (`89601c0` change identity; this step's `docs(portal-error-counting): research`) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `preparing` (via `metadata-guard.mjs mark-researched`) |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/portal-error-counting/research.md` | answers to OB-262 and OB-259 unknowns with Next 16.4.6 / systemd evidence; fault-word allow-list (OB-257/258); OB-261 timer-free flush design; OB-260 Next listeners; OB-178 counter location and copy reuse; OB-177/187 parser seams; 5-phase proposal; split recommendation; `[human]` open questions |
| `context/changes/portal-error-counting/change.md` | frontmatter only: `status: new → preparing`, `updated` |
| `context/changes/portal-error-counting/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-error-counting` |
| Source reads (Next 16.4.6 `node_modules/next/dist`) | `action-handler.js` `handleAction`/`handleUnrecognizedAction` (unknown id → warn + 400/409, no hook); `app-render.js` `generateDynamicFlightRenderResult` → `onInstrumentationRequestError` (bad body, valid id); `router-server.js` and `process-error-handlers.js` (Next's own process listeners) |
| Recorded measurements reused | `context/archive/2026-11-13-portal-backup-watch/research.md` (systemd 255 `OnFailure=` per failed run) and `deploy/README.md` § 16 trial 2026-11-14 (one mail per health-kill restart; exit 143 silent) |
| `metadata-guard.mjs inspect` / `mark-researched` | `changed: true` |
| Gate suites (lint, typecheck, Vitest, build, smoke, e2e) | not run: docs-only step. Baseline inherited, unverified: `02bd102` unit 202 files / 3751 tests, e2e 113 passed |
| Runtime probe of a malformed Server Action | not run: source evidence settles it (research § 1); React `onError` on the rejected Flight promise is inference |
| Deliberate break | none (no test written) |

## 4. Next command

`/10x-plan portal-error-counting`

## 5. Open

- `[human]` rows for the plan (`research.md` § Open Questions): thresholds/class of `portal_faults=`, `restarts=`/`oom=`,
  anon `request_error` count, owner `refused=`; `suppressed=`/`dropped=` folded into existing counts or standalone; N and
  recovery rule of the usage write-fault close (`src/core/usage/record.ts` `bindUsage`, `src/core/chat/guards.ts`
  `restRefusal`); reuse of `availability-copy.ts` `stateBlock` `"unavailable"` copy for a write fault (else DESIGN-GAP).
- Unproven, carried: merge of several `OnFailure=` triggers into one running `ai-digest-alert@` instance.
- `scripts/prod-verify.sh` `keys` array: new readiness keys must be optional (missing key skips all chat checks today).
- Follow-ups firing: `portal-login-readiness` "two readiness parsers" (phase 5); `portal-login-readiness` F3 already met by
  `log.ts` `SEEN_MAX` → close in this change; `portal-error-alarms` F9 only if a phase edits the `Dockerfile`.
  `portal-client-errors` #5 (`withUsageRead`) does not fire.
- Side observation (not in scope): Next's `handleUnrecognizedAction` `console.warn` writes the raw action id to the journal
  (not a `portal:` line; `ad-ops-root` `cmd_runs` drops it).
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **Five phases, no split** (log/limiter totals; process + request caller words; wrapper counting; usage write-fault pool
  close; readiness store lines through all parsers). Rejected: splitting OB-177/178/187 out now — the whole scope fits 5
  phases and phases 4–5 are self-contained. Would change: plan or plan-review sizing phase 5 above one phase, or OB-178
  needing a persisted counter (migration) → move phases 4–5 to a follow-up `usage-settings-readiness`.
- **OB-262 caller from cookie presence in the hook's `request.headers`**, owner lines into the accepted threshold 3, anon
  `request_error` as its own count. Rejected: dropping anon `request_error` (a broken `/login` render would vanish).
  Would change: evidence that scanners send a session-named cookie.
- **OB-259: count `restarts=` (exit ∉ {0,130,143}), `oom=`, informational `starts=`; leave the unit comment as is** (it is
  correct; the audit was wrong). Would change: a measurement showing systemd ≠ 255 or a policy wanting exit-143 restarts
  separated (needs a new word from the deploy path).
- **OB-261 without a timer** (lazy sweep in `portalLog` + `process.on("exit")` flush in `register()`). Rejected:
  `setInterval().unref()` (two module graphs, fake-time tests). Would change: a lazy flush proven insufficient in tests.
- **No runtime probe** for OB-262: installed-source trace settles both no-hook (unknown id) and hook (bad body) paths;
  running a server was not needed. Would change: plan-review demanding a measured line — then a probe on gate port 3100.
- **Line anchors omitted** in `research.md` (run contract: symbols only), overriding the skill template's `file:line`.

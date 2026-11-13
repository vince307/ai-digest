# Portal login readiness — Plan Brief

> Full plan: `context/changes/portal-login-readiness/plan.md`
> Research: `context/changes/portal-login-readiness/research.md`

## What & Why

The owner's login can be dead — bad `portal.env`, unwritable or too-new `portal.db`, rejected SMTP copy — while
liveness, the Friday check, `ad-ops` and `prod-verify` all stay green (audit OB-39, critical). Login-path errors are
swallowed or lose their code, and a portal kill/stop leaves no cause in the log or the mail. This fix (audit points 1–3)
makes a dead login visible by variable names and fixed words only, and puts the cause into the journal and the alert mail.

## Starting Point

`/api/health` is a prerendered constant `ok`; `proxy` 401s any other `/api/*` path without a session; `login.ts` has bare
`catch {}` blocks; `migrate` throws code-less errors; `mode_portal` runs `docker run --rm`, so the exit state is gone
before `ExecStopPost`; `ad-ops runs` never reads the portal's journal tag. The portal is installed but not enabled.

## Desired End State

A loopback `/api/health/ready` (dynamic, 200 `ready=yes` / 503 `ready=no`, lines `config=`, `db=`, `smtp=`) is read by
the Friday check (with an SMTP verify of the portal's copy), `ad-ops status` (`portal_ready=`, `portal_problems=`) and
`prod-verify`. Every login-path failure logs `<name> <code>` once per minute at most; the server logs its config state at
start; a health kill, the container's stop state and the unit's end state reach the journal, `ad-ops runs` and the mail.

## Key Decisions Made

| Decision | Choice | Why (1 sentence) | Source |
| --- | --- | --- | --- |
| Make the route dynamic | `await connection()` first; proven on the real Turbopack build | `export const dynamic` is refused under `cacheComponents` | Research / Plan |
| Liveness vs readiness | `health_js` stays on `/api/health`; readiness only reported | A config fault must not kill-loop into the start limit | Research |
| `db=busy` | `ready=no` | A stuck lock is a dead login | Research / Plan |
| Portal SMTP copy (OB-45) | `?smtp=1` from the Friday check, cached 10 min | Checks what the container loaded; no daily coupling (against the audit's daily example → human row) | Plan |
| Startup validation | Log once, never exit | Exit loops into 5 mails/h for a deterministic fault | Research |
| `prod-verify` | Enabled portal not ready: exit 1 (rollback) for image faults (`unknown`, migration codes, `DB_TOO_NEW`), exit 3 (external, no rollback) for config/state-dir faults; missing key = notice | A rollback must not undo a good release for a fault it cannot fix | Plan review F1 |
| SMTP in `ad-ops status` | Never | A transient SMTP outage must not roll back a release | Research |
| Stop cause | Drop `--rm`; `ExecStopPost` → `ai-digest-run portal-stopped` | Proven state survival, keeps `exec` signal handling | Research |
| Journal-count alarm (audit OB-39) | Not built | Readiness checks state directly → human row | Plan |
| Migration codes | `code` on plain `Error` | Engine exit codes unchanged, output gains ` \| CODE` | Research |

## Scope

**In scope:** readiness core + route + proxy entry; deduped `portal:` logger and every login catch; migration codes;
`instrumentation.ts` start line; `health-kill` line; `portal-stopped` mode; `mode_alert` state line; Friday readiness;
`ad-ops status`/`runs`; `prod-verify`; runbook § 16; follow-ups owner-login-link #7, portal-proc-lookup #1,
portal-backup-watch #4.

**Out of scope:** audit points 4–7 (follow-ups with triggers); UI copy; `onRequestError`; migrations; Caddy;
`notify-failure`; `ci-local.sh`; `ad-ops status` backup keys; any server step (human rows).

## Architecture / Approach

`src/core/portal/readiness.ts` (`checkReadiness`, injected deps) is the one engine operation; the Next route only calls
it after `connection()`. Shell readers (`portal_line`, `portal_state`) reach it with `docker exec … node -e fetch` inside
the container and re-filter every value. The wrapper owns the stop cause (`portal-stopped`) and the mail's first line.

## Phases at a Glance

| Phase | What it delivers | Key risk |
| --- | --- | --- |
| 1. Core (tdd, e2e no) | Logger, login catches, migration codes, `checkReadiness` | A value leaking into a line (never-values test) |
| 2. Route (tdd, e2e yes) | `/api/health/ready`, `OPEN_PATHS`, startup line, matcher anchoring, E2E spec | Turbopack prerendering the route |
| 3. Wrapper (tdd, e2e no) | health-kill line, `portal-stopped`, Friday readiness, alert state line, smoke | `/proc` behaviour unproven by Rosetta ci-local (native proofs) |
| 4. Readers (tdd, e2e no) | `ad-ops` keys and runs, `prod-verify`, runbook, follow-ups, seam sweep, owner rows | Fault classified into the wrong verify exit (1 vs 3) |

**Prerequisites:** branch `feat/portal-login-readiness` from `main` `72a0e4b`; Docker for the container tests.
**Estimated effort:** 4 implementation sessions, one per phase.

## Open Risks & Assumptions

- `OnFailure=` merge into a running alert instance unproven; the state line covers the first mail.
- The server's Docker log driver relays the attached stream (proved only by the § 16 drill).
- Everything under `deploy/` is inert until the maintainer reinstalls after the verified deploy.

## Success Criteria (Summary)

- A broken `portal.env` or `portal.db` turns `ad-ops status` to `portal_ready=no` with the names, the Friday check red, and `prod-verify` exit 3 (config/state dir) or 1 (image fault) for an enabled portal.
- A health kill or stop leaves `portal: health-kill` / `portal: stopped exit=…` lines and the unit state in the mail.
- No readiness body, log line or `ad-ops` key ever carries a value (automated never-values tests).

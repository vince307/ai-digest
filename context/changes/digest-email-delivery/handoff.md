# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-tdd digest-email-delivery phase 3` step of autonomous run `2026-11-11-s05-s08-s06`. Phase 3 is
committed (sha in `git log`, subject `feat(digest-email-delivery): ... (p3)`): the `send [<week>]` command, SMTP module and
runner, test-first. The next agent must not get wrong: Phase 4 touches no engine code; the failure line prints
`marker=none` for a `verify()` failure (no marker exists yet), `cleared|kept` for later stages; `send` reads the six
variables from `process.env` (the CLI loads `.env` first), tests never set them in the real environment.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | Phase 1 `445b3b5`, Phase 2 `3c7ded5`, Phase 3 see `git log` (subject ends `(p3)`), plus docs commits carrying handoffs |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (orchestrator owns status) |
| `## Progress` rows remaining | `grep -c '^- \[ \]' plan.md`; rows 3.1-3.5 ticked, 3.6 `[reviewer]`, 2.5, 1.6 `[reviewer]` left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/mail/smtp.ts` | `readMailConfig`, `createTransport(config, {tls, socketTimeout})`, `isCertainlyUndelivered`, `redactor`, types `MailConfig`, `MailTransport` |
| `src/core/run-send.ts` | `runSend(deps, args)`, `defaultRunSendDeps(root)`, `RunSendDeps` |
| `src/core/cli.ts`, `package.json` | `send` command (lazy import), usage string, script `"send"` |
| `src/core/mail/smtp.test.ts` | `readMailConfig`, `isCertainlyUndelivered`, `redactor` (50 tests) |
| `src/core/run-send.test.ts` | in-process `smtp-server` on 127.0.0.1:0: `automatic path`, `interruption (test-plan #6)`, `failure stages`, `concurrent build (plan-review F2)`, `secrets (risk #7)`, `fail closed`, `real entry point under tsx` (26 tests) |

## 3. Verification

| Command | Result |
|---|---|
| RED (stub `readMailConfig`/`runSend` with wrong values; sandbox disabled) | smtp: 36 failed, first `AssertionError: expected { ok: false, problems: [] } to deeply equal { ok: true, config: { ...(8) } }`; run-send: 24 failed, `AssertionError: expected 99 to be +0` |
| GREEN | smtp + run-send: 76 passed |
| Break (a) `markSent` before `sendMail` | red: 4 tests (interruption, sendMail-stage AUTH, lost reply, explicit certain failure); restored |
| Break (b) failure line without `redact` | red: both `secrets (risk #7)` tests; restored |
| Break (c) `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` certain | red: lost-reply case (real nodemailer ETIMEDOUT/CONN) and 4 classifier rows; restored |
| Break (d) `requireTLS: false` | first stayed GREEN: nodemailer upgrades opportunistically, so `session.secure` at AUTH is true anyway. Strengthened with a server that offers no STARTTLS (`a server that offers no STARTTLS never sees AUTH...`): now red, restored |
| Break (e) compose only outside the transaction | red: `concurrent build (plan-review F2)`; restored |
| Meta-check | (a) reads table + server message count; (b) asserts values (user, password, addresses, host); (c) the error is nodemailer's own; (d) the plan's `session.secure` assertion alone does not prove the break, the no-STARTTLS server does |
| `rg "listen\("`; `rg "logger:\s*true|debug:\s*true"` | only `127.0.0.1` binds (test file); nothing for logger/debug |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 41 files / 849 tests passed (baseline 38 / 749; Phase 1-2 +1 file +24; Phase 3 +2 files +76) |
| `pnpm build` | OK |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |

## 4. Next command

`/10x-implement digest-email-delivery phase 4`

## 5. Open

- Rows 1.6, 2.5, 3.6 `[reviewer]`: not mine.
- Phase 4 `[human]` rows 4.12-4.15 as in the plan; follow-ups the plan closes in Phase 4 as before.
- Phase 4 docs: AGENTS.md needs `send`, `SMTP_*`/`MAIL_*` names, 0006, `send.ts` files; `.env.example` six names; `deploy/README.md` § 7 "tylko dwa sekrety".
- `isCertainlyUndelivered` and the error-shape tests are pinned to nodemailer 10.3.1.
- Vitest must run with the sandbox disabled (tsx and local sockets).
- No `DESIGN-GAP`; no `lessons.md`.

## 6. Autonomous decisions

1. **Manual-gate / commit-message / dirty-path prompts, mixed phase**: cli wiring and package.json script inline, phase keeps
   `Driver: tdd`; manual gate skipped (only a `[reviewer]` row); proposed message accepted; planned set only staged;
   stopped after this phase. Would change: an unrelated dirty path.
2. **Failure line for a `verify()` failure prints `marker=none`** (plan said `cleared|kept`): no marker exists at that
   stage, `cleared` would be misleading. Would change: a consumer (S-07) parsing only the two values.
3. **Unsent-older lines are printed in the automatic mode only**, before the row checks (so they appear also on
   `not built`/`already sent`). Would change: wanting them in explicit mode too.
4. **Compose happens three times in the happy path** (fail-fast, inside the transaction; the third is none: the sent
   message is the in-transaction one). Config values are not trimmed; blank means whitespace-only.
5. **Break (d) strengthened** with a no-STARTTLS fake server (see §3).
6. **`change.md` status not touched** (orchestrator owns it).

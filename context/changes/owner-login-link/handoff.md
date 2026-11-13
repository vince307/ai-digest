# Handoff — `owner-login-link` (slice S-01)

Written by the `/10x-tdd owner-login-link phase 2` step of run 2026-11-13-obsfix-s01: phase 2 (login mail, portal config, login
operations) is committed test-first (`b82d1e3`). What the next agent must not get wrong: `src/core/portal/login.ts` is the single
implementation the proxy and Server Actions call (no Next imports); it never throws, logs only `portal: login_link|login_confirm
result=…` plus `portal: db=unavailable | <name> <code>` and a redacted send cause on stderr; `hasSession`/`endSession`/`confirmLoginLink`
need only `AI_DIGEST_ROOT` + `PORTAL_PUBLIC_URL` (`readSessionConfig`).

## 1. State

| | |
|---|---|
| Branch | `feat/owner-login-link`, cut from `main` at `bd96735` |
| Commits | phase 1 `88a82ad`, handoff p1, phase 2 `b82d1e3`, handoff p2 |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`) |
| Working tree | clean after the handoff commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/mail/smtp.ts` | `TransportConfig`, `readTransportConfig` (five names), `isSingleAddress`; `readMailConfig` = transport + `MAIL_TO` (unchanged output); `createTransport`/`redactor` take `TransportConfig` |
| `src/core/mail/compose.ts` | + exported `htmlShell(bodyHtml)` (the 640 px shell, reused by the login mail) |
| `src/core/mail/login-mail.ts` | `composeLoginMail` with the `DESIGN-GAP 5` comment |
| `src/core/portal/config.ts` | `readPortalConfig`, `readSessionConfig`, `sessionCookieName` |
| `src/core/portal/login.ts` | `requestLoginLink`, `confirmLoginLink`, `hasSession`, `endSession`, `safeNextPath`, `LoginDeps` |
| tests | `src/core/portal/login.test.ts` (24), `config.test.ts`, `src/core/mail/login-mail.test.ts` (3), `smtp.test.ts` + `readTransportConfig` describe |
| `plan.md` | rows 2.1-2.4 ticked with `b82d1e3`; 2.5 left (reviewer) |

## 3. Verification

First RED (stubs, then one wrong-value stub for the mail): `login-mail.test.ts > composeLoginMail > has the Polish subject and the chosen copy in the text part` failed with `AssertionError: expected '' to be 'AI Digest — link logowania'`; the portal/config/transport stubs threw `not implemented` (48 failed, other files passed).

| Command | Result |
|---|---|
| `vitest run src/core/mail src/core/portal` | 5 files, 114 tests passed |
| `pnpm lint && pnpm format:check` | OK (one unused-var warning fixed) |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 62 files / 1431 tests passed (phase 1 end 59 / 1380: +3 files, +51 tests; baseline on main 58 / 1364) |
| `pnpm build` | exit 0; `data/` listing unchanged |
| `scripts/portal-local.sh smoke 3100` | PASS x3, `portal-local: ok`, port free |
| `playwright` | skipped: phase says `Full e2e in phase gate: no` |

Deliberate breaks (each restored, `cmp` against the backup):
- B1 link base = SMTP host instead of `PORTAL_PUBLIC_URL`: 6 red (base-URL case, next case, confirm cases, risk #7).
- B2 token appended to the `portal: login_link` stdout line: 1 red (risk #7 case only).
- B3 `safeNextPath` accepting `//`: 2 red (`"//evil" -> "/"` and the open-redirect link case).
Meta-check: B2 is caught only because the risk #7 test searches for the actual token, link and session values taken from the received mail and the confirm result, not variable names; the B1 break also breaks the cases that parse the link, so the base-URL assertion is not the only one proving it.

## 4. Next command

`/10x-implement owner-login-link phase 3`

## 5. Open

- Row 2.5 `[reviewer]`: `DESIGN-GAP 5` comment present; no `MAIL_TO` on the login path (`readPortalConfig` uses `readTransportConfig` + `PORTAL_LOGIN_EMAIL`); `login.ts` has no Next imports.
- Later manual rows unchanged (3.7, 3.8, 5.12-5.15; CI-at-ship 5.10, 5.11).
- For phase 3: `hasSession` opens the db per call (proxy cost accepted, plan decision 4); `confirmLoginLink` returns `busy` also for an unavailable db (plan F6); `requestLoginLink` returns `not_configured` when `AI_DIGEST_ROOT` is blank or any of the seven names is missing/invalid; the `busy` test takes about 5 s (busy_timeout).

## 6. Autonomous decisions

1. Mixed-phase and commit prompts: TDD the whole phase, commit the planned set only, message `feat(...)` (production code dominates), stop after phase 2.
2. `readSessionConfig` checks `AI_DIGEST_ROOT` and `PORTAL_PUBLIC_URL` (plan text); `readPortalConfig` does not check the root (the store returns not_configured through `portalDbPath`).
3. `LoginDeps` = `{ now, createTransport, log, logError }`; default loggers are `console.log`/`console.error`.
4. `htmlShell` extracted from `composeDigestMail` (output byte-identical, existing compose tests green) so the login mail reuses the shell.
5. `redactor` now takes `TransportConfig & { to?: string }`; the login path passes `to: loginEmail`.
6. The send cause on stderr is `Name: message` cut to 200 characters and redacted; a refused send still counts toward the throttle (token already issued, older tokens already invalidated).
Would change: a string clock instead of `Date` for deps.

# Handoff — `portal-login-readiness` (slice fix:portal-login-readiness)

Written by the `/10x-tdd` step, Phase 1, of run `2026-11-13-obsfix2`. Phase 1 is committed (526ede3); Phase 2 is next. The
one thing the next agent must not get wrong: readiness is **reported, never wired to `health_js`**, and `prod-verify`
(Phase 4) exits **1 only for image-attributable faults** and **3 for config/state-dir faults** (plan review F1, D5 revised).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-login-readiness`, cut from `main` at `72a0e4b` |
| Commits | 5 on top of `72a0e4b`: identity, research, plan, plan review, Phase 1 `526ede3` (+ this handoff commit) |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is NOT yet set (file untouched; `plan_reviewed`) |
| `## Progress` rows remaining | 33: 19 automated, 14 manual (rows 1.1-1.4 ticked; 1.5, 1.6 are `[reviewer]`) |
| Working tree | clean after the handoff commit |
| Roadmap | none: non-roadmap fix change |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/log.ts` + `log.test.ts` | `portalLog` (60 s dedup), `describeDbError`, `logConfigProblems`, `resetPortalLog`; option `tail` added beside the planned `detail`/`error`/`dedupKey` |
| `src/core/portal/readiness.ts` + `readiness.test.ts` | `checkReadiness(env, {smtp}, deps)` -> `{ready, lines}`, `resetReadinessCache`; injected `openPortalDb`, `migrationCount`, `createTransport`, `now`; smtp cached 10 min, in-flight shared |
| `src/core/portal/login.ts` + `login.test.ts` | every catch logs through `portalLog`; send failure line `code= response= command= \| <redacted text>`; `login_confirm result=unavailable` (log only); config-problems line on not_configured and bad session config |
| `src/core/db/open.ts` + `db.test.ts` | codes `MIGRATION_NAME`, `MIGRATION_GAP`, `DB_TOO_NEW`, `MIGRATIONS_MISSING` (ENOENT of the dir, with `cause`) |
| `src/core/mail/smtp.ts` | `createTransport` extra gains `connectionTimeout`/`greetingTimeout`; `MailTransport.close?()` optional |
| `plan.md` | rows 1.1-1.4 ticked with `526ede3` |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/portal-login-readiness` |
| RED (first run, with stub `log.ts`/`readiness.ts` exporting wrong values) | assertions failed, e.g. `AssertionError: expected error to match asymmetric matcher` (db.test.ts, 4 cases: no `code` on the errors); login.test.ts `expected 'portal: login_link send failed \| Erro…' to match /portal: login_link send failed code=EENVELOPE response=550 command=RCPT \| /`; `expected 'portal: login_confirm result=busy' to contain 'portal: login_confirm db error \| Sqli…'`; log.test.ts/readiness.test.ts failed on the stubs (`Error: not implemented`, empty lines). 29 failed |
| GREEN | `vitest run src/core/portal src/core/db/db.test.ts`: 5 files, 105 passed |
| Deliberate breaks (each restored, then suite green) | `DB_TOO_NEW` code dropped -> `throws on a database newer than the code` red; SMTP message appended to the `smtp=failed` line -> `smtp failure carries a code…` and `never prints a planted value on any branch` red (meta-check: the planted password is in the error message, so the test searches values, not line shape); dedup window 0 -> `suppresses the same key within 60 s…` and `prints sorted names only and is deduped` red; busy treated as ready -> `db=busy is not ready` red |
| `pnpm lint && pnpm format:check` | OK |
| `next typegen && tsc --noEmit` | OK |
| `vitest run --passWithNoTests` | 64 files, 1469 tests passed = baseline 62/1442 + 2 files / + 27 tests |
| `pnpm build` | OK |
| `scripts/portal-local.sh smoke 3100` | OK (4 PASS lines); port 3100 free after |
| e2e | skipped: plan says `Full e2e in phase gate: no` |
| `data/` | mtime and listing hash identical before and after build/smoke |

## 4. Next command

`/10x-tdd portal-login-readiness phase 2`

## 5. Open

- Manual rows: 3.11, 4.9, 4.10, 4.11, 4.12 (see plan); `[reviewer]` rows 1.5, 1.6, 2.7, 2.8, 3.8; CI at ship 3.9, 3.10, 4.7, 4.8.
- Profile § 5 `PROD_VERIFY_CMD` lists exits 0/1/4 only; verify can exit 3 after this slice (maintainer `--setup` refresh).
- Carried unproven: Turbopack prerender of `connection()` (rows 2.2/2.3); `OnFailure=` merge into a running alert; server Docker log driver relaying the health-kill line (4.11).
- Plan Open Risks F6-F8 stand (`unknown` -> exit 1 on a slow exec; readiness may create/migrate `portal.db`; extra `node` per read).
- `readiness.ts` `config=invalid` lists variable names only; `db=not_configured` when `AI_DIGEST_ROOT` is unset. Phase 2 route must call `await connection()` first.
- `change.md` status was not touched by this step (still `plan_reviewed`).

## 6. Autonomous decisions

- **TDD gate / mixed phase.** Implementation absent (no `log.ts`, `readiness.ts`, codes); the phase is TDD-able; `Driver: tdd` kept. The `smtp.ts` timeout extras and the optional `close` were done inline (thin glue, covered by the readiness test through the injected transport).
- **Manual-confirmation gate, next-phase, commit-message prompts** decided: commit planned set only, proposed message, stop after the phase.
- **`tail` option added to `portalLog`.** Chosen: separate `tail` for the redacted send-failure text so `error` stays `<name> <code>`. Rejected: overloading `detail`. Would change: a reviewer wanting the planned contract exactly.
- **Dedup uses the injected `deps.now`** (the login clock) so tests control the window. Would change: nothing.
- **Break-run mishap.** The first multi-break loop failed to restore (a `$TMPDIR/bk` directory existed), stacking the breaks; I restored by reverse edits, re-verified the suite green, and re-ran the SMTP-message and busy breaks in isolation (both red). The restored files match the committed ones (commit made after, suite green).
- **No `lessons.md`** exists; none applied.

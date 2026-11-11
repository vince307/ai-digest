# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-plan-review digest-email-delivery` step of autonomous run `2026-11-11-s05-s08-s06`. Verdict
PROCEED; plan.md fixed in place (1 CRITICAL, 3 WARNING, 3 one-line OBSERVATIONS); `change.md` is `plan_reviewed`; no
code yet. The next agent must not get wrong: the send path calls `transport.verify()` before writing
`send_started_at`, composes the mail inside the same immediate transaction that writes the marker, and
`isCertainlyUndelivered` must return **false** for any `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` without a 4xx/5xx
`responseCode` — nodemailer 10.3.1 tags post-`DATA` socket errors `command: 'CONN'` (plan-review F1).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | 4 on top of `6efc7c5`: change identity, research, plan, `docs(digest-email-delivery): plan review` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` |
| `## Progress` rows remaining | 32 (`grep -c '^- \[ \]' plan.md`; no row added or removed, two titles reworded: 3.4, 4.2) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-email-delivery/reviews/plan-review.md` | review report (F1–F8, follow-up table, verdict line) |
| `context/changes/digest-email-delivery/plan.md` | fixes: Desired End State send order; Critical Implementation Details (sequencing with `verify()` + in-transaction compose, clear rule without the `CONN` clause, case-insensitive redactor); Phase 3 test cases, `RunSendDeps.transport.verify`, deliberate breaks (c)/(e); Phase 4 smoke (`--network none`, observability #25), bookkeeping, seam count ≥ 6, `[human]` 4.12 (`SHA` from `deploy.env`, app password, SMTP port block) and 4.14 text; Known risks (+3); Autonomous decisions (clear rule revised) |
| `context/changes/digest-email-delivery/plan-brief.md` | key-decision row and architecture line aligned with F1/F2 |
| `context/changes/digest-email-delivery/change.md` | `status: plan_reviewed` |
| `context/changes/digest-email-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-email-delivery` |
| npm registry metadata (curl, `registry.npmjs.org`) | `nodemailer@10.3.1` 2026-10-29 (latest 10.5.0 is 1 day old), `markdown-it@15.0.3` 2026-10-16, `smtp-server@3.21.3` 2026-10-29 depends on `nodemailer` `10.3.1` exactly; all ship types |
| `nodemailer-10.3.1.tgz` `dist/cjs/smtp-connection/index.js` read | `_onSocketError`, `_onTimeout`, `_onClose` tag errors `'CONN'` at any stage (basis of F1); `EENVELOPE` only at `MAIL FROM`/`RCPT TO`/`DATA` command/`API` |
| `scripts/ci-local.sh --log 9f1624dd7dab90ec379af155bc01448852b564ce gate` / `image` (sandbox disabled) | `Test Files  38 passed (38)`, `Tests  749 passed (749)` (ANSI-coloured; row 4.11's regex matches); `PASS: build-digest in the image: Polish header`, `ALL PASSED` |
| `grep -c '^- \[ \]' plan.md`; checkboxes outside `## Progress`; `## Progress` count | 32; 0; 1 |
| `grep -n '^Driver:\|Full e2e' plan.md` | P1 tdd, P2 tdd, P3 tdd, P4 impl; all `Full e2e in phase gate: no` |
| `validate-rule-files.sh` | PASS (13 files, 110 paths) |
| lint / typecheck / Vitest / build | not run: docs-only step, no product code changed |

No deliberate break: review step, no test written.

## 4. Next command

`/10x-tdd digest-email-delivery phase 1`

## 5. Open

- `[human]` rows in `plan.md` Phase 4: 4.12 activate sending (six variables in `/opt/ai-digest/secrets.env`, no
  quotes, `root:root` 600, `SHA` from `/opt/ai-digest/deploy.env` `APP_TAG`, `build-digest` then `send <week>`);
  4.13 inbox vs spam; 4.14 product decisions (now including the revised clear rule); 4.15 markdown-it instead of
  `marked`.
- Follow-ups the plan closes in Phase 4: markdown-weekly-digest #1, #2, #7, #8; observability-fixes #14, #25 (added
  by this review). Carried: failed-item-retries #7 (`createDigestStore` `weekEntries`; trigger is conditional on
  editing `render.ts`, which the plan does not).
- Phase 3 is the largest phase (config, transport, classifier, redactor, runner, CLI, two test files incl. the
  real lost-reply and concurrent-build cases); if its agent nears the context limit, split after `smtp.ts` +
  `smtp.test.ts`.
- Expected test delta unchanged: baseline 38 files / 749 tests → + 3 files, + new tests in `db.test.ts`,
  `digests.test.ts`, `run-build-digest.test.ts`.
- No `DESIGN-GAP`; no `lessons.md`.

## 6. Autonomous decisions

1. **F1 fixed with `verify()` before the marker and no `CONN` clause** (Fix A). Rejected: parsing nodemailer's inner
   cause (`syscall: "connect"`, `CONNECTION_TIMEOUT`) — undocumented shapes. Would change: a provider limiting logins.
2. **F2 fixed by composing again inside the marker transaction** (synchronous `readFile`). Rejected: documenting
   the race (S-07 is sequential) — the fix is a few lines and closes the S-05 "lost item" risk. Would change:
   compose becoming async.
3. **Observability #25 included** rather than deferred: its trigger ("next edit of `scripts/image-smoke.sh`, with
   item 14") fires in Phase 4. Would change: the real row text not carrying `Proxy response (403)` (the plan tells
   the implementer to confirm on the smoke run).
4. **Product decisions kept** (exit 1 without a row, empty week sent, one `MAIL_TO`, subject, markdown-it, clause
   (a) clearing on a 4xx/5xx at the end of `DATA` per RFC 5321); none clearly wrong, all in `[human]` 4.14/4.15.
   Would change: the owner's answer in those rows.
5. **Codebase verification inline, no sub-agent** (skill Step 3 suggests one); the riskiest claims were few and
   targeted. Would change: claims spread across many modules.
6. **Drivers unchanged** (tdd, tdd, tdd, impl): no implementation exists for Phases 1–3. Would change: code
   appearing on the branch before the phase runs.

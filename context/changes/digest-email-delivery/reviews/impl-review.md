<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Digest e-mail delivery and explicit re-send (S-06)

- **Plan**: context/changes/digest-email-delivery/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-11-11
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning (fixed), 4 observations

Reviewed by the impl-review step of autonomous run `2026-11-11-s05-s08-s06`. The diff is small (production code:
`compose.ts`, `smtp.ts`, `run-send.ts`, the `digests.ts`/`run-build-digest.ts`/`cli.ts` edits, migration 0006), so the
reviewer read it directly instead of fanning out two subagents (decision recorded in the handoff).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS |
| Scope Discipline | PASS |
| Safety & Quality | PASS |
| Architecture | PASS |
| Pattern Consistency | PASS (1 observation) |
| Success Criteria | PASS |

## Evidence (observed in this step)

| Check | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | `Test Files 41 passed (41)`, `Tests 849 passed (849)` = baseline 38 / 749 + 3 files / + 100 tests |
| `pnpm build` | exit 0 |
| `docker build --platform linux/amd64 -t ai-digest:s06-ir .` + `scripts/image-smoke.sh ai-digest:s06-ir` | exit 0, 17 `PASS` lines incl. `PASS: send fails closed without SMTP configuration`, `PASS: smtp-server not in the image`, `ALL PASSED` (image removed afterwards) |
| shellcheck v0.11.0 on the repo shell scripts | exit 0 |
| `validate-rule-files.sh` (after the AGENTS.md fix) | PASS, 13 files, 110 paths, missing 0 |
| Break 1 (Phase 3 break b): `failureLine` prints `describeError(err)` without `redact` | red: 2 failed / 24 in `run-send.test.ts` (`secrets (risk #7)` both cases); restored, `git status` clean. Meta-check: the tests assert the configured values, not names |
| Break 2 (Phase 3 break c): `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` added to `CERTAIN_CODES` | red: 5 failed / 76 incl. `lost reply after DATA (real nodemailer timeout): marker kept, next automatic run says uncertain`; restored. Meta-check: that case uses nodemailer's own timeout error against a real `smtp-server`, not a stub |
| Migration 0006 on data | see below |
| Live check (fake SMTP, cert checks on) | see below |

### Migration 0006 applied onto data

`data/ai-digest.db` (the maintainer's) is at **user_version 3**, not 5. A copy went to the absolute temp root
`/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/b4c467a0-db15-4bbb-a9d7-521890d5d0cf/scratchpad/s06-ir`; `main`'s
own CLI (`git archive main` at `6efc7c5`) ran `build-digest` there → user_version 5, one `digests` row
`2026-W46` (`added=0`). Fixture data then added to the copy only: 4 summaries (`model = review-fixture`, one `tldr`
holding `<script>`/`<img onerror>`, one `verdict_reason` holding `[t](javascript:alert(1))`) and a sent row
`2026-W45`. The branch's CLI `build-digest` then migrated it: `user_version 6`, both rows present,
`send_started_at: null` on both, W45 `sent_at "2026-11-06T11:00:00.000Z"` preserved, W46 `created_at` unchanged.

### Live check (local fake SMTP on 127.0.0.1, self-signed cert via `NODE_EXTRA_CA_CERTS`, cert checks on)

- `build-digest: week=2026-W46 file=digest/2026-W46.md added=4 listed=4 watch=2 skim=1 skip=1 no_transcript=0 held=11 skipped=0`, exit 0
- `send: week=2026-W46 sent`, exit 0, inbox 1
- `send: week=2026-W46 already sent at 2026-11-11T13:25:16.567Z; nothing sent`, exit 0, inbox 1
- `build-digest: week=2026-W46 already sent; nothing added`, exit 0
- `send 2026-W46` → `send: week=2026-W46 sent`, exit 0, inbox 2
- `SMTP_PASS` unset → `send: mail configuration missing or invalid: SMTP_PASS`, exit 2
- wrong password → `send: week=2026-W46 failed stage=AUTH PLAIN code=EAUTH marker=none | Error: Invalid login: 535 bad auth | EAUTH`, exit 1
- without `NODE_EXTRA_CA_CERTS` → `send: week=2026-W46 failed stage=CONN code=ESOCKET marker=none | Error: self-signed certificate | ESOCKET`, exit 1, inbox still 2 (certificate verification is on in production code)
- message 1 decoded: subject `AI Digest W46 — 2 warto obejrzeć`, `multipart/alternative`, `text/plain` byte-identical to `digest/2026-W46.md`, HTML has no `<script`, no `<img`, no `href="javascript:`, has `&lt;script&gt;` and `&lt;img`
- both random passwords appear 0 times in the output; `data/ai-digest.db` mtime 1794351681 before and after; no repo `digest/`; fake server stopped

A real SMTP send was not run (not allowed: the mailbox credentials are a secret the run never holds) — this is the
`[human]` row 4.12/4.13, not a skip.

### Security review (secret handling)

- Secrets never printed: every SMTP error line goes through `failureLine` → `describeError(err, redact)`;
  `describeError` applies `redact` and `scrubUserinfo` to the joined message and the deepest cause. `stage`/`code` are
  nodemailer labels (`AUTH PLAIN`, never the base64 payload: `_formatError` in nodemailer 10.3.1 receives the label
  only). Config errors print names only (`readMailConfig` `problems`). `logger`/`debug` unset (`createTransport`).
- No secret in the repo: `.env.example` has six empty values; the diff holds only placeholders (`SMTP_PASS=<hasło …>`
  in `deploy/README.md`); no `.env` and no `.claude/` in the diff.
- TLS: 465 → `secure: true`, else `requireTLS: true`; `rejectUnauthorized` appears only in `run-send.test.ts`.
- HTML: `composeDigestMail` builds HTML only from `md.render` (markdown-it `html: false`, set explicitly) inside a
  constant wrapper; `render.ts` unchanged.
- One recipient: `readMailConfig` refuses `,`, `;`, whitespace, and anything without exactly one `@`.
- Fail-closed: missing/invalid variable → exit 2 before the database is opened.
- Marker: the automatic path refuses a week with `sent_at` or `send_started_at` before any connection; the marker is
  committed (inside the immediate transaction with the second composition) before `sendMail`; only `send <week>`
  sends a sent or uncertain week.

### Seams

- S-05 boundary: the sent-week guard in `runBuildDigest` returns before `store.eligible`/`saveDigest`/`claim`, so
  eligible items stay unclaimed and the next week's build claims them (tested in `run-build-digest.test.ts`; nothing
  lost, nothing repeated; claims stay the membership).
- S-08 attempt limits untouched: `attempts.ts`, `summaries.ts`, `transcripts.ts`, `run-summarise.ts`,
  `run-transcripts.ts` not in the diff.
- No hook bypass: no `settings.json` or hook change, no `--no-verify` in the log.

## Findings

### F1 — AGENTS.md omitted one exit-2 case of `send`

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md, `pnpm run send` entry
- **Detail**: `runSend` returns 2 when the digest file is missing or has no summary line (`cannot compose the mail`),
  as the plan's exit contract says; AGENTS.md listed exit 2 without that case. S-07 will map exit codes from this text.
- **Fix**: add "a digest file missing or without its summary line (nothing sent, no marker)" to the exit-2 list.
- **Decision**: FIXED in 2c02198

### F2 — Two week-label regexes instead of one shared one

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/core/run-send.ts `WEEK`; src/core/mail/compose.ts `WEEK_LABEL`
- **Detail**: the plan's seam sweep asked for one exported `WEEK_LABEL_RE` if `week.ts` offered none. Two regexes
  with different jobs (validate an argument vs capture the two digits) exist; both agree with the `GLOB` in 0004.
- **Fix**: export one regex from `src/core/digest/week.ts` when the file is next edited.
- **Decision**: RECORDED (not fixed: no behaviour difference)

### F3 — Redaction relies on nodemailer never echoing the AUTH payload

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/mail/smtp.ts `redactor`
- **Detail**: the redactor replaces plaintext values; a base64 `AUTH PLAIN` payload would pass. nodemailer 10.3.1 never
  puts it into an error (`_formatError` gets the label `AUTH PLAIN`; the log variant writes `/* secret */`). Pinned
  version; the plan's "re-run real-shape failure tests on upgrade" risk covers it.
- **Fix**: none now; re-check on a nodemailer upgrade.
- **Decision**: RECORDED

### F4 — Very short configured values over-redact output

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/mail/smtp.ts `redactor`
- **Detail**: matching is case-insensitive and substring-wide, so a one- or two-character value would mask unrelated
  text. Cosmetic; errs on the safe side.
- **Fix**: none.
- **Decision**: RECORDED

### F5 — The maintainer's local database is at user_version 3

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: data/ai-digest.db (not in the repo)
- **Detail**: the step prompt assumed main's migrations were applied there; they are not (0004 and 0005 never ran on
  it). The first branch command will apply 0004–0006 in one open. Proven on a copy: main → v5, then the branch → v6 with
  rows kept. Nothing to fix in code.
- **Fix**: none.
- **Decision**: RECORDED

## Manual rows

- 1.6 [reviewer] ticked: HTML only from `md.render` with `html: false` set explicitly; the wrapper concatenates only the
  constant `STYLE`; `render.ts` has no diff.
- 2.5 [reviewer] ticked: `0006_send_started.sql` is one `ALTER TABLE digests ADD COLUMN send_started_at TEXT;`, no
  `BEGIN`/`COMMIT`, follows 0005; proof `applies 0006 to a populated v5 database …` sets `foreign_keys = ON` and asserts
  it; tests use temporary dirs only; plus the on-data proof above.
- 3.6 [reviewer] ticked: at-most-once (marker before `sendMail`; `verify()` before the marker sends no message), no
  address or secret printed (live and tested), only `127.0.0.1` binds in tests.
- 4.10 [reviewer] ticked: live check above.
- 4.11 [reviewer] (CI at ship) left open: `scripts/ci-local.sh --log <PR head sha> gate` must show `Test Files  41 passed (41)`
  and no `failed`; `scripts/ci-local.sh --log <sha> image` must show `PASS: build-digest in the image: Polish header` and
  `PASS: send fails closed without SMTP configuration`.
- 4.12–4.15 [human] open.

MERGE: CLEAR — no CRITICAL, every automated criterion re-run green (41/849, image smoke, shellcheck), live check and migration-on-data proven, the one WARNING fixed in 2c02198

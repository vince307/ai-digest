# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-impl-review digest-email-delivery` step of autonomous run `2026-11-11-s05-s08-s06`; final pre-merge state written by the ship step (archive + PR). Verdict APPROVED, `MERGE: CLEAR`; `change.md` is `impl_reviewed`. The next agent must not get wrong: row 4.11 `[reviewer] (CI at ship)` stays open for the ship step, and sending in production stays inactive until the owner does the `[human]` rows 4.12–4.13 (`deploy/README.md` § 7).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | Phase 1 `445b3b5`, Phase 2 `3c7ded5`, Phase 3 `fe49365`, Phase 4 `93f2143`, docs commits, review fix `2c02198`, this step's `docs(digest-email-delivery): impl-review` |
| Pushed / PR / merged | PR/CI/merge/deploy recorded in context/runs/2026-11-11-s05-s08-s06/run-log.md |
| `change.md` status | `archived` (`/10x-archive`, ship step) |
| `## Progress` rows remaining | 5 (`grep -c '^- \[ \]' plan.md`): 4.11 `[reviewer] (CI at ship)`; 4.12–4.15 `[human]` |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-email-delivery/reviews/impl-review.md` | review report: 0 critical, 1 warning (fixed), 4 observations; evidence; ends `MERGE: CLEAR — …` |
| `AGENTS.md` | `pnpm run send` entry: exit 2 now also lists "a digest file missing or without its summary line" (fix `2c02198`) |
| `context/changes/digest-email-delivery/plan.md` | Progress 1.6, 2.5, 3.6, 4.10 ticked with `impl-review 2c02198` |
| `context/changes/digest-email-delivery/change.md` | status `impl_reviewed` |
| `context/changes/digest-email-delivery/handoff.md` | this file |

## 3. Verification

All observed in this step; baseline on main 38 files / 749 tests (contract).

| Command | Result |
|---|---|
| `pnpm lint` | exit 0 |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | exit 0 |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 41 files / 849 tests passed = baseline 38 / 749 + 3 files / + 100 tests |
| `pnpm build` | exit 0 |
| `docker build --platform linux/amd64 -t ai-digest:s06-ir .`; `scripts/image-smoke.sh ai-digest:s06-ir` | exit 0, 17 PASS incl. `PASS: send fails closed without SMTP configuration`, `PASS: smtp-server not in the image`, `ALL PASSED`; image removed |
| shellcheck v0.11.0 on repo shell scripts | exit 0 |
| `validate-rule-files.sh` after the AGENTS.md fix | PASS (13 files, 110 paths, missing 0) |
| Break: `failureLine` without `redact` | 2 red in `run-send.test.ts` `secrets (risk #7)`; restored. Meta: asserts values, not names |
| Break: `ECONNECTION`/`ESOCKET`/`ETIMEDOUT` in `CERTAIN_CODES` | 5 red incl. the real nodemailer lost-reply case; restored. Meta: real `smtp-server` + nodemailer's own timeout, not a stub |
| Migration 0006 on data (copy) | `data/ai-digest.db` is at user_version 3; copy → main's CLI `build-digest` → v5 (row W46) + fixture sent row W45 → branch CLI → `user_version 6`, both rows kept, `send_started_at` NULL on both, W45 `sent_at` preserved |
| Live check, fake SMTP 127.0.0.1, cert checks on | `added=4 listed=4 watch=2 …`; `send: week=2026-W46 sent` (inbox 1); `already sent at …; nothing sent` (inbox 1); `build-digest: week=2026-W46 already sent; nothing added`; `send 2026-W46` sent (inbox 2); no `SMTP_PASS` → exit 2 naming it; wrong password → `failed stage=AUTH PLAIN code=EAUTH marker=none`, exit 1; no CA → `code=ESOCKET … self-signed certificate`, exit 1; subject `AI Digest W46 — 2 warto obejrzeć`; text part = file bytes; HTML without `<script`/`<img`/`href="javascript:`; passwords 0 times in output; `data/ai-digest.db` mtime unchanged; no repo `digest/` |
| Real SMTP send | not run: not allowed in this run (the maintainer's mailbox secret) → `[human]` 4.12/4.13 |
| E2E | none (E2E=off) |

## 4. Next command

`none — shipped`

## 5. Open

- `[reviewer] (CI at ship)` 4.11: `scripts/ci-local.sh --log <PR head sha> gate` shows `Test Files  41 passed (41)`, no `failed`; `--log <sha> image` shows `PASS: build-digest in the image: Polish header` and `PASS: send fails closed without SMTP configuration`.
- `[human]` checklist: 4.12 activate sending (six variables in `/opt/ai-digest/secrets.env`, then `build-digest` + `send <week>`); 4.13 first real mail in the inbox, not spam; 4.14 product decisions; 4.15 markdown-it instead of `marked`.
- Observations recorded, not fixed (`reviews/impl-review.md` F2–F5): two week-label regexes (`run-send.ts` `WEEK`, `compose.ts` `WEEK_LABEL`); `redactor` relies on nodemailer 10.3.1 never echoing the AUTH payload; short values over-redact; the maintainer's `data/ai-digest.db` is at user_version 3 (0004–0006 apply together at the next command).
- Follow-ups unchanged: `follow-ups/review-fixes.md` (4 items with `Trigger:`). Restated triggers: #1 next edit of `src/core/digest/render.ts` or `createDigestStore` `weekEntries` (carried from failed-item-retries #7); #2 first real send (`[human]` 4.12/4.13); #3 S-07 chains `build-digest` → `send` and maps `send` exit 1; #4 S-07 first server run (older weeks without a marker).
- Temp dirs/files created by this step (for the maintainer to delete): `/private/tmp/claude-501/-Users-kamilp-Dev-ai-digest/b4c467a0-db15-4bbb-a9d7-521890d5d0cf/scratchpad/s06-ir` (copied DB, key, cert, inbox, live.out), `.../scratchpad/ir-main-tree` (main's tree, `node_modules` symlink), `.../scratchpad/ir-fake-smtp.cjs`, `ir-inspect.cjs`, `ir-seed.cjs`, `ir-lint.log`, `ir-tsc.log`, `ir-build.log`, `ir-image.log`, `ir-image.log.smoke`. Fake SMTP server stopped; image `ai-digest:s06-ir` removed. Phase 4's image `ai-digest:s06-p4` may still exist.

## 6. Autonomous decisions

1. **No subagents for the review**: the production diff is ~400 lines in 6 files; read directly. Rejected: the skill's two parallel agents. Would change: a larger diff.
2. **AGENTS.md exit-2 gap = WARNING, fixed** (`2c02198`), since S-07 maps exit codes from that text. Would change: nothing.
3. **Week-regex duplication = OBSERVATION, not fixed**: no behaviour difference; a code change would need another full gate. Would change: a third copy appearing.
4. **Migration-on-data proof via main → v5 first**: the maintainer's DB is at v3, so a direct copy would not test "0006 onto a populated v5". Main's own CLI produced the v5 state; fixture summaries and a sent W45 row were written to the copy only. Would change: a v5 database on disk.
5. **Triage without asking**: report saved, findings decided in place (contract rule 1).
6. **Row 3.6 wording** "marker committed before any SMTP traffic" read as "before any message traffic": `verify()` (login, no message) precedes the marker by plan design. Would change: the maintainer wanting no login before the marker.
7. **Ship step — archived despite 5 open manual rows** (`/10x-archive` warning `0 automated, 5 manual`; "Continue archiving" was the Recommended option): 4.11 is the CI-at-ship row ticked from the `ci-local` logs after the push; 4.12–4.15 are `[human]` rows, a post-run checklist, not a blocker (production sending is inactive until the owner adds the SMTP variables). The archive's soft "missing SHA suffix" warning on 1.6/2.5/3.6/4.10 is the `— impl-review 2c02198` format; the sha is present, no repoint needed. Would change: an automated row still open.

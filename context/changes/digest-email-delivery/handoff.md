# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-tdd digest-email-delivery phase 1` step of autonomous run `2026-11-11-s05-s08-s06`. Phase 1 is
committed (`445b3b5`): dependencies pinned and `composeDigestMail` built test-first. The next agent must not get
wrong: Phase 3's send path calls `transport.verify()` before writing `send_started_at`, composes again inside the same
immediate transaction, and `isCertainlyUndelivered` returns **false** for any `ECONNECTION`/`ESOCKET`/`ETIMEDOUT`
without a 4xx/5xx `responseCode` (plan-review F1).

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | 5 on top of `6efc7c5`: identity, research, plan, plan review, `feat(digest-email-delivery): Dependencies and mail composition, test-first (p1)` (`445b3b5`), plus this handoff/SHA-suffix docs commit |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (the skill's `implementing` flip was not made: change.md is not in this phase's commit set; the orchestrator owns status) |
| `## Progress` rows remaining | 27 (`grep -c '^- \[ \]' plan.md`); Phase 1 rows 1.1–1.5 ticked with `445b3b5`, 1.6 `[reviewer]` left |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `package.json`, `pnpm-lock.yaml` | `nodemailer` 10.3.1, `markdown-it` 15.0.3 (dependencies), `smtp-server` 3.21.3 (devDependencies), exact pins |
| `src/core/mail/compose.ts` | `composeDigestMail`, `ComposeError`; markdown-it `{ html: false, linkify: false, typographer: false }` |
| `src/core/mail/compose.test.ts` | 11 tests (subject, round trip with `renderDigest`, text byte-identical, HTML document, escaping, empty week) |
| `context/changes/digest-email-delivery/plan.md` | Progress rows 1.1–1.5 ticked |
| `context/changes/digest-email-delivery/handoff.md` | this file |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm add --save-exact nodemailer@10.3.1 markdown-it@15.0.3`, `pnpm add --save-exact -D smtp-server@3.21.3` (sandbox disabled) | installed; no release-age complaint |
| `git diff --exit-code pnpm-workspace.yaml` | exit 0 (unchanged) |
| `grep -oE "^  nodemailer@[0-9][0-9.]*" pnpm-lock.yaml \| sort -u` | one line: `nodemailer@10.3.1` |
| RED (stub `composeDigestMail` returning empty strings) | 11 failed; first: `AssertionError: expected '' to be 'AI Digest W45 — 3 warto obejrzeć'` |
| GREEN | `compose.test.ts` 11 passed |
| Break (a) `html: true` | red: `escapes third-party HTML and refuses javascript: links end to end` (1 failed); restored |
| Break (b) count from the `przejrzeć` number | red: 3 failed (`names the week and the watch count`, round-trip counts 1 and 5); restored. Count 0 stays green: skim count is 0 in those weeks, so the break is detected by the counts 1/5 and the 3-watch case |
| Break (c) text through markdown-it | red: `sends the stored Markdown byte for byte as the text part` (1 failed); restored |
| Meta-check | the escaping test feeds text through the real `renderDigest`, so (a) proves the real file path; the round-trip cases take counts from `renderDigest`'s own `counts.watch`, so a format change in `render.ts` also turns them red |
| `pnpm lint` | OK |
| `pnpm exec next typegen && pnpm exec tsc --noEmit --pretty false` | OK |
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | 39 files / 760 tests passed (baseline 38 / 749, +1 file, +11 tests) |
| `pnpm build` | OK |
| E2E | skipped (`Full e2e in phase gate: no`, E2E=off) |

## 4. Next command

`/10x-tdd digest-email-delivery phase 2`

## 5. Open

- Row 1.6 `[reviewer]`: HTML only from markdown-it with `html: false`; `render.ts` unchanged (it is: not edited).
- Phase 4 `[human]` rows 4.12–4.15 as in the plan (activate sending, inbox vs spam, product decisions, markdown-it vs `marked`).
- Follow-ups the plan closes in Phase 4: markdown-weekly-digest #1, #2, #7, #8; observability-fixes #14, #25.
  Carried: failed-item-retries #7.
- Phase 3 is the largest; split after `smtp.ts` + `smtp.test.ts` if the agent nears its context limit.
- No `DESIGN-GAP`; no `lessons.md`.

## 6. Autonomous decisions

1. **Mixed-phase / manual-gate / commit-message / dirty-path prompts**: no mixed phase (dependency install done
   inline, phase keeps `Driver: tdd`); manual gate skipped (only a `[reviewer]` row, not mine); proposed commit message
   accepted; planned set only staged; stopped after this phase. Would change: an unrelated dirty path appearing.
2. **`change.md` status not touched** (skill step would set `implementing`): contract says the orchestrator owns
   branch/status bookkeeping and the commit set is the planned files only. Would change: the orchestrator expecting it.
3. **Subject parse regex** `^\d+ nowych · (\d+) warto obejrzeć · ` (multiline) anchored on `renderDigest`'s summary
   line; week label must end `-Wdd`, otherwise `ComposeError`. Would change: the summary-line format changing (the
   round-trip tests fail first).
4. **HTML wrapper** adds a viewport meta and a small inline style beyond the minimum; harmless, no external resources.

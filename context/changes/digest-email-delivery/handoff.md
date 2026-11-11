# Handoff — `digest-email-delivery` (slice S-06)

Written by the `/10x-new digest-email-delivery` step of autonomous run `2026-11-11-s05-s08-s06`. The change folder
and `change.md` (status `new`) exist; no research, plan or code yet. The next agent must not get wrong: sending is
proved only against a fake SMTP server, the run never writes mailbox credentials anywhere, and a sent week
(`digests.sent_at`) must neither grow on rebuild nor be re-sent except by an explicit command.

## 1. State

| | |
|---|---|
| Branch | `feat/digest-email-delivery`, cut from `main` at `6efc7c5` |
| Commits | 1 on top of `6efc7c5`: `docs(digest-email-delivery): change identity (autonomous run)` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `new` |
| `## Progress` rows remaining | n/a (no `plan.md` yet) |
| Working tree | clean after the commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `context/changes/digest-email-delivery/change.md` | identity; binding sources (FR-010, FR-011, US-01, plan § 2/§ 5/§ 6, test-plan risks #6/#7); design-source note (no UI, no kit); migration verdict; roadmap claim/repo/correction table; triggered follow-ups with scope; run rules for S-06; dependency candidates; `## Autonomous decisions` |
| `context/changes/digest-email-delivery/handoff.md` | this file |

The roadmap was not edited.

## 3. Verification

| Command | Result |
|---|---|
| `git branch --show-current` | `feat/digest-email-delivery` |
| Uniqueness: `context/changes/digest-email-delivery`, `context/archive/*digest-email*` | neither existed before this step |
| `grep -rn 'Trigger: S-06\|Trigger:.*digest-email' context/` (excl. runs) | 4 follow-ups: markdown-weekly-digest #1, #2, #8; failed-item-retries #7 |
| lint / typecheck / Vitest / build | not run: docs-only step, no code changed |

## 4. Next command

`/10x-research digest-email-delivery`

## 5. Open

- Research questions (from `change.md`): how `createDigestStore` `saveDigest`/`claim` re-claim items into an existing
  week (follow-up #1, and what happens to an unsent older week when a new one is built); where the subject's watch
  count comes from at send time (`renderDigest` `counts` is not stored); how env reaches the engine locally
  (`process.loadEnvFile` in `src/core/cli.ts` `main`) and on the server (`--env-file /opt/ai-digest/secrets.env`,
  `deploy/README.md` § 7); send-vs-`sent_at` order under interruption (test-plan risk #6); what SMTP client errors
  can carry (test-plan risk #7, `scrubUserinfo` covers URL userinfo only); `marked` raw-HTML behaviour (follow-up #8);
  the effective pnpm 12 release-age window (`pnpm-workspace.yaml` has only `minimumReleaseAgeExclude`).
- Follow-ups in scope: `context/archive/2026-11-11-markdown-weekly-digest/follow-ups/review-fixes.md` #1, #2, #8;
  conditional: `context/archive/2026-11-11-failed-item-retries/follow-ups/review-fixes.md` #7 (if `weekEntries` or
  `src/core/digest/render.ts` is edited).
- Plan must carry `[human]` rows: (a) add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `MAIL_TO`
  (final names per plan) to `/opt/ai-digest/secrets.env` on the server and verify with one send of a built week;
  (b) inbox vs spam (roadmap Unknown, Block: no). Production sending stays inactive until (a).
- No `DESIGN-GAP` (phase 1 has no UI).

## 6. Autonomous decisions

Recorded in full (chosen, rejected, why, what would change the answer) in
`context/changes/digest-email-delivery/change.md` `## Autonomous decisions`. In short:

1. Next step `/10x-research` (fixed by the step prompt) instead of the skill default `/10x-plan`; would change: research already on disk.
2. Polish title; would change: a convention for English titles.
3. Migration not expected (`digests.sent_at` exists since 0004); would change: research needing a "sending" state or send log → `0006`.
4. Production inactive by missing configuration, failing closed (names only, no `sent_at`, non-zero exit), no `MAIL_ENABLED` flag; would change: S-07 needing another exit contract.
5. Fake SMTP in-process on `127.0.0.1` only; would change: the owner providing a test mailbox.
6. Re-send only by an explicit command with an explicit week; would change: FR-011 changing.
7. Follow-up scope: #1, #2, #8 in; #7 conditional; would change: the plan not touching `render.ts`/`weekEntries`.
8. Inbox vs spam is the author's `[human]` check; nothing the run can change.
9. The skill's "copy next command to clipboard" was skipped (no human at the terminal); no AskUserQuestion was used.

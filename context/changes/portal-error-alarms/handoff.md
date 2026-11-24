# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

The `/10x-impl-review` step of run `2026-11-23-audit-fixes-2` wrote this handoff. It reviewed all six phases. Verdict: `MERGE: CLEAR`. There were no CRITICAL findings, and the three WARNINGs were fixed in `7f8cfd5`. `change.md` is `impl_reviewed`.

Two things the next agent must not get wrong:
- `deploy/` changed, so reinstall it after the verified deploy (runbook § 15). Never do it in the Friday 05:00–09:15 Warsaw window.
- Row 5.12 is checked at ship, from the ci-local `image` and `ops-check` logs.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | Phases 1–6: `d77d3ca`, `b186896`, `46507c4`, `8be908a`, `49d4dde`, `773d9f7`. Review fix: `7f8cfd5`. Plus docs commits, the last one being `docs(portal-error-alarms): przegląd implementacji` |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 10: `[visual]` 4.6–4.8; `[human]` 4.5, 5.9, 5.10, 5.13–5.15; `[reviewer] (CI at ship)` 5.12 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/items/[id]/chat/stop-turn.ts` `performStop` | F1: `abort.abort()` now runs in a `finally`, so a Next control-flow rethrow from the report still aborts the stream |
| `src/app/items/[id]/chat/stop-turn.test.ts` | new row „still aborts when the report rethrows Next control flow”, seen red first |
| `deploy/README.md` § 15 | F2: `portal-errors` added to the advisory reasons and to the `last-daily-ok` stamp bullet |
| `AGENTS.md` (the Client errors bullet) | F3: `network`/`cut`, the Stop window and `kind=poll` |
| `src/app/items/[id]/chat/run-stream.ts` header, `deploy/systemd/ai-digest-run.sh` `portal_errors_line` comment | F6: stale comments updated |
| `context/changes/portal-error-alarms/reviews/impl-review.md` | the review report (F1–F10, evidence, MERGE line) |
| `context/changes/portal-error-alarms/follow-ups/review-fixes.md` | F4/F5 and F9 added, each with a `Trigger:` line |
| `context/changes/portal-error-alarms/plan.md`, `change.md` | `[reviewer]` rows 1.7, 2.7, 3.6, 5.11, 6.4 ticked; status `impl_reviewed` |

## 3. Verification

| Command / check | Result |
|---|---|
| `pnpm lint && pnpm format:check`, typegen, `tsc --noEmit` | clean, before and after the fix |
| Vitest (sandbox disabled) | Before the fix: 191 files / 3557 tests (baseline 183/3451 + 8 files/+106). After the fix: 191/3558 (+8/+107) |
| `pnpm exec playwright test` | 112 passed (baseline 109 + 3). Ports 3100–3103 free afterwards |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | `portal-local: ok` (after the fix) |
| `docker build --platform linux/amd64 -t ai-digest:local .` (no arg), then `image-smoke.sh` | `ALL PASSED`, including `PASS: portal bundle carries the client error reporter`, `PASS: build id none in env and start line`, `PASS: client bundle build id none (image built without AI_DIGEST_BUILD_SHA)` |
| Same build with `--build-arg AI_DIGEST_BUILD_SHA=7f8cfd5e13cf9959a0923a73b162103d13a46c36`, then `image-smoke.sh` | `ALL PASSED`, including the reporter PASS, `PASS: build id 7f8cfd5e13cf in env and start line`, `PASS: client bundle carries the build id` |
| Break for row 1.7: image of the `aa58b2d` tree under the current smoke | `FAIL: the portal client bundle lacks the client error reporter …`, exit 1 |
| shellcheck (AGENTS.md file set), actionlint (3 workflows), `install-ops.test.sh` in Docker | exit 0 / exit 0 / `ALL PASSED` |
| tdd break: `sent.add(k)` placed before the first attempt in `reportClientError` | `report-client-error.test.ts` 2 failed (two lost sends leave the key unmarked; attempts toward the cap). Restored, 9/9 |
| e2e break: `StalePageNotice` render disabled in `share-composer.tsx` | `team-summary-share.spec.ts` „a skewed share action…” red (`toBeVisible`, element not found). Restored from a byte-identical copy |
| Meta-check | Both breaks revert product lines, not fixtures. The image break proves that the smoke script catches the missing `instrumentation-client.ts` in a real image |
| Cleanup | the images `ai-digest:local`, `:review-sha` and `:review-old` were removed; no review container left; ports 3100–3103 free |

## 4. Next command

`visual gate (orchestrator), then /10x-archive portal-error-alarms`

## 5. Open

- `[visual]` (orchestrator):
  - 4.6: landing boundary `src/app/landing/error.tsx`, reached through a local uncommitted throw in `landing/page.tsx` that is reverted afterwards.
  - 4.7: share skew notice `share-composer.tsx` `StalePageNotice`.
  - 4.8: removal `unavailable` in `remove-source.tsx` `confirmFailureMessage`, reached through a local uncommitted stub that is reverted afterwards.
- `[human]`:
  - 4.5: landing DESIGN-GAP sentence.
  - 5.9: `ADVISORY_SENTENCE["portal-errors"]`.
  - 5.10: thresholds 3 / 5 / 3 / 1.
  - 5.13: reinstall `deploy/` after the deploy, outside Friday 05:00–09:15 Warsaw.
  - 5.14 and 5.15: post-ship journal proofs.
- `[reviewer] (CI at ship)` 5.12: ci-local `image` job (built with the arg, PASS lines reporter / build id / client bundle build id / usage track) and `ops-check` ending `ALL PASSED`. Check with `scripts/ci-local.sh --log <40-hex sha> image|ops-check`.
- Follow-ups in `follow-ups/review-fixes.md`:
  - F4/F5: refusal lines are not counted. Symbols: `route.ts` `POST`, `refuseClientError`, `portal_errors_line`.
  - F9: `.dockerignore` `**/node_modules`.
  - The earlier entries (OB-46, F7, F6 noise) stand.
- Known risks F6, F7 and F9 of `plan.md` stand.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | 413/415 refusal lines log `caller=anon` (orchestrator note) | accept as is; record F4 and a follow-up | reading the session before the cheap refusals; a cookie-presence `caller=unknown` now | The session read opens `portal.db` for an unbounded public caller. Our own reporter always sends `application/json` and about 200 bytes, so an owner 413/415 can only come from a client bug or a proxy. The anon bucket keeps the journal bounded | a `client_error=refused` line seen while only the owner uses the portal, or the next edit of `refuseClientError`/`portal_errors_line` |
| 2 | Triage of the WARNINGs | fixed all three in place (`7f8cfd5`) | deferring them | each is a few lines; F1 is a behaviour regression of Stop | — |
| 3 | `[reviewer]` rows | ticked 1.7, 2.7, 3.6, 5.11, 6.4 after performing them; 5.12 left for ship | ticking 5.12 | 5.12 needs the ci-local log of the PR head | — |
| 4 | Break against an old image | built the `aa58b2d` tree from `git archive` in the scratchpad (the first attempt, with `rm -rf`, was denied by permissions; the retry did no deletion) | skipping the row-1.7 break | the row asks for it, and it proves the smoke line against a real image | — |
| 5 | Exec mode | no AskUserQuestion; the skill's „Triage now/later/Done” prompt was decided as triage now | asking | run contract rule 1 | — |

# Handoff — `portal-client-errors` (slice fix:portal-client-errors, non-roadmap)

Written by the `/10x-impl-review` step (full plan, phases 1–6) of run `2026-11-23-audit-fixes`; verdict `MERGE: CLEAR`
after one fix commit (`4584b7f`); next is the visual gate. The next agent must not get wrong: the `[visual]` rows 2.6, 3.5
and 5.5 are the visual gate's; the `[human]` rows and 1.6 `(CI at ship)` stay open for the owner and the ship step.

## 1. State

| | |
|---|---|
| Branch | `feat/portal-client-errors`, cut from `main` at `4d3af82` |
| Commits | identity … `ad16db9` (p6 handoff), `4584b7f` fix (review), then the docs commit `docs(portal-client-errors): przegląd implementacji` |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `impl_reviewed` |
| `## Progress` rows remaining | 9: 1.6 `(CI at ship)`; `[visual]` 2.6, 3.5, 5.5; `[human]` 2.7, 3.6, 5.6, 6.5, 6.6 |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/app/api/client-error/route.ts` | `readBoundedBody` (streamed count, cancel past 1 KiB) replaces `request.text()` (F1) |
| `src/app/api/client-error/route.test.ts` | row „413 for a streamed body without content-length, stopped at the cap…” |
| `AGENTS.md` | `ssh ad-ops runs` word list gains `client_error`, `test_mail=`, `prompt_image=` (F2) |
| `src/app/settings/nav.test.ts` | test title says „neutral sentence” (F8) |
| `reviews/impl-review.md` | the review report (F1–F8, evidence, `MERGE: CLEAR`) |
| `follow-ups/review-fixes.md` | items 6–10 (F3–F7), each with `Trigger:` |
| `plan.md` | rows 1.5, 2.5, 3.7, 4.5, 5.7, 6.4 ticked `— impl-review` |
| `change.md` | `status: impl_reviewed` |

## 3. Verification

| Command | Result |
|---|---|
| `pnpm lint && pnpm format:check`; typegen + `tsc --noEmit` | OK (head and after the fix) |
| Vitest at `ad16db9` | 183 files / 3330 tests (baseline 172 / 3226, +11 / +104) |
| Vitest after `4584b7f` | 183 / 3331 (+1 row) |
| `pnpm build`; `smoke 3100` | OK; `portal-local: ok` (both runs) |
| `pnpm exec playwright test` | 109 passed (baseline 101, +8), both runs, no flake; ports 3100–3103 free after |
| Shellcheck (Docker, AGENTS.md command) | 21 files, exit 0 |
| F1 row before the fix | red: `expected 101 to be less than 10` (whole stream read) → green after |
| Re-executed break: `clientErrorOpen` lets GET through | red `gate.test.ts` „keeps the gate for /api/client-error GET”; restored 23/23 |
| Re-executed E2E break (p6 a): `ErrorView` not calling `reportClientError` | red: both `client-errors.spec.ts` rows (`waitForResponse` timeout); restored. Meta-check: the wait is on the real 204 of the route, so the spec proves the report, not the copy |
| Auth/validation/privacy | see `reviews/impl-review.md` § Evidence: exact path+POST only, anchored regexes refuse `a@b.cz`/CR/LF/`|`, cookie-less caller never reaches `hasSession`, `AI_DIGEST_E2E_CRASH` absent from `deploy/` scripts, `Dockerfile`, `.env.example`, `scripts/`; no address or host added |

## 4. Next command

`visual gate (portal-client-errors)`

## 5. Open

- `[visual]` 2.6 error pages (server with „Kod błędu”, client with „Zgłoszenie trafiło…”, logged-out on `/login` via the crash header `x-ai-digest-e2e-crash`, only with the E2E env); 3.5 refresh prompt in `/settings` prompt editor (with draft) and the „Usuń” dialog; 5.5 Przegląd with the unreadable-summaries sentence, plus „Wyloguj” in the 400 px top bar (follow-up item 2).
- `[human]` 2.7, 3.6, 5.6 wording; 6.5 reinstall `deploy/` after the deploy (runbook § 15); 6.6 production `client_error` line.
- 1.6 `(CI at ship)`: CI job `ops-check`, log lines `::: shellcheck (21 files)` and `ALL PASSED`.
- Follow-ups 6–10 in `follow-ups/review-fixes.md`: `runStream` Stop window (F3), `cmd_runs` crowding by anon lines (F4, trigger `fix:engine-store-faults`), `SETTINGS_REFUSALS`/`TEST_MAIL_CODES` not tied to types (F5), duplicated skew sentence and `FIXED` set (F6), `E2eCrashProbe` `headers()` cost (F7).
- Earlier opens hold: in-memory caps, share clipboard flake, tell `fix:engine-store-faults` that OB-216 (2026-11-18) is done here.

## 6. Autonomous decisions

- Triage without asking (contract rule 1): F1, F2, F8 fixed (cheap); F3, F4 deferred as warnings with triggers. Would change: F3 judged likely in practice (a `reason=client` line after Stop in production) → fix before merge.
- F4 deferred rather than fixed: it is a `deploy/` change needing a reinstall, and `fix:engine-store-faults` edits `deploy/` next. Would change: that change dropping its `deploy/` part.
- Reviewer rows ticked with `— impl-review` instead of a sha (no code behind them). Would change: the orchestrator requiring a sha.
- F1's fix copies the share route's `readBoundedBody` rather than extracting it (the plan's „no extraction” line). Would change: a fourth copy.

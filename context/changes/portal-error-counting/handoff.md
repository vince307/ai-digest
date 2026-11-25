# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-tdd portal-error-counting phase 2` (run `2026-11-24-audit-fixes-3`). Phase 2 is implemented test-first and
committed (`fd4bd8f`). The next agent must not get wrong: the listener install lives in `src/core/portal/process-handlers.ts`
(`installProcessHandlers`, called by `register()`), because Vitest does not include `src/*.test.ts`; `request_error` gets
`caller=` only when a caller is passed (instrumentation always passes it; the line without `caller=` stays valid for the wrapper).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, from `main` at `02bd102` |
| Commits | phase 1 `d8c01d9`, phase 2 `fd4bd8f`; this handoff in a follow-up docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | untouched (orchestrator owns it) |
| `## Progress` rows remaining | 33 (`grep -c '^- \[ \]' plan.md`); rows 2.1–2.4 ticked, 2.5 `[human]` open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/request-error.ts` (+ test) | `caller` 4th arg (` caller=owner|anon` after `tag=`), `ROUTE_TYPES` + `process`, `logProcessError` |
| `src/core/portal/process-handlers.ts` (+ test) | `installProcessHandlers(proc = process)`: guard `Symbol.for("ai-digest.process-handlers")`, one `uncaughtException`/`unhandledRejection`/`exit` listener; exit flushes log and client-error drops; never exits |
| `src/core/portal/instrumentation.test.ts` | imports `src/instrumentation.ts`: `onRequestError` caller + privacy, `register()` twice installs one of each |
| `src/instrumentation.ts` | `register()` installs handlers; `onRequestError` passes `callerFromCookieHeader(request.headers.cookie)` |
| `plan.md` | rows 2.1–2.4 ticked with `fd4bd8f`; Phase 2 driver stays `tdd` |

## 3. Verification

| Command | Result |
|---|---|
| First RED (stubs, no-op) | `AssertionError: expected +0 to be 1` (listener count); `expected [] to have a length of 2 but got +0` (rejection/uncaught lines); `expected [] to deeply equal [ …(2) ]` (logProcessError); `expected [ …(2) ] to deeply equal [ …(2) ]` (caller=); 6 failed / 8 passed |
| GREEN | `src/core/portal` 14 files / 251 tests passed (before the instrumentation test) |
| Break (a) install guard removed | red: `expected [ 2, 2, 2 ] to deeply equal [ 1, 1, 1 ]` and `expected 2 to be 1`; restored |
| Break (b) message leaked into the `caller=` slot | red: `expected [ 'ownerxMESSAGE', …(2) ] to deeply equal [ 'owner', 'anon', 'anon' ]`; restored |
| Meta-check | (a) spies the real `process` listeners through the real `register()`, so it proves the guard. (b) leaks the error message, not the cookie value: the row asserts no `marker` string and the exact caller words, so any extra field fails; a direct cookie-value break was not run (the helper never returns the value, so it cannot reach the line without changing the signature) |
| lint, format:check, `next typegen` + `tsc` | ok |
| Vitest (sandbox off) | baseline 203 files / 3762 tests (phase 1) → 205 files / 3771 tests (+2 files, +9 tests; main baseline 202 / 3751) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| Full E2E (`CI=true pnpm exec playwright test`) | 113 passed (= baseline) |
| Import guard | no `src/lib`/`deploy/` import added; `git diff main -- Dockerfile .dockerignore` empty |
| Lessons | `lessons.md` absent; contract image lesson applied |
| Background processes | none left (checked with `ps`) |

## 4. Next command

`/10x-tdd portal-error-counting phase 3`

## 5. Open

- `[human]` rows: 1.7, 2.5 (owner accepts new `portal_errors=` contents; anon `request_error` moves to `anon_errors=` in
  Phase 3), 3.5–3.10, 4.6, 4.7, 5.6, 5.7. `[reviewer]`: 4.5, 5.5, 6.4–6.7.
- Phase 3 wrapper must count `route=process` lines with the owner class and `caller=anon` into `anon_errors=`; lines
  without `caller=` (older image) count as before.
- Assumption still unproven in production: `process.on("exit")` fires on the container's SIGTERM path (Next handles
  SIGTERM and exits through `process.exit`, which fires `exit`).
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit the planned set only, message `feat(portal-error-counting): słuchacze procesu i
  słowo caller w request_error (p2)`, stop after Phase 2, manual gate not waited for (row 2.5 left open).
- **Gate: implementation absent** (`logProcessError`, `caller=`, listeners not present): no `tdd → impl` redirect.
- **Deviation from the plan text**: the install logic is a separate module `process-handlers.ts` and the instrumentation
  tests sit in `src/core/portal/instrumentation.test.ts`, because `vitest.config.ts` does not include `src/*.test.ts`
  (editing it is out of scope). Behaviour and rows unchanged. Would change: owner wanting the logic inline in `register()`.
- **`caller` is optional** in `logRequestError` so existing callers and tests keep the old line; only `onRequestError` passes it.
- **Stub-first RED**: stubs so the first red is an assertion, not a missing import.

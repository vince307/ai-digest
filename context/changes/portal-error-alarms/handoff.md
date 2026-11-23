# Handoff — `portal-error-alarms` (slice fix:portal-error-alarms, non-roadmap)

Written by the `/10x-tdd` Phase 2 step of run `2026-11-23-audit-fixes-2`. Phases 1 (`d77d3ca`) and 2 (`b186896`) are committed. Phase 3 (client reporter and streams) must not get wrong: the client sends `build` (the inlined `NEXT_PUBLIC_AI_DIGEST_BUILD`) and the new reasons; the server already accepts `build`, `network`, `cut` and kind `poll` (`POLL_REASON`), and `reportClientError` still checks reasons with `STREAM_REASON` only (a poll reason must use `POLL_REASON` there).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-alarms`, cut from `main` at `aa58b2d` |
| Commits | Phase 1 `d77d3ca`, Phase 2 `b186896`, plus docs commits |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `plan_reviewed` (unchanged) |
| `## Progress` rows remaining | Phase 1: 1.7 `[reviewer]`; Phase 2: 2.7 `[reviewer]`; Phases 3-6 untouched |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/log.ts` | `portalLog` counts swallowed repeats (`suppressed` map) and prints ` suppressed=<n>` before the first ` | ` or at the end; `LogDeps.env` |
| `src/core/portal/client-error.ts` | `refuseClientError(cause, caller)` (413/415 lines, same window bucket), `rollWindow` + `portal: client_error=dropped caller= dropped=<n>` (lazy, `dedup: false`), `build` validated through `buildWord`, `tag=`/`build=` at the end of the line, kind `poll` uses `POLL_REASON` |
| `src/core/portal/request-error.ts` | `tag=<word>` before the tail |
| `src/app/api/client-error/route.ts` | calls `refuseClientError("bad_type"|"too_large", "anon")` before the session read (caller unknown there) |
| `src/lib/client-error.ts` | kind `poll`, `STREAM_REASON` + `network|cut`, `POLL_REASON` |
| `src/app/settings/settings-props.ts` | `settings_db=dangling_active kind=<k>` in `promptView` |
| tests | `client-error.test.ts`, `log.test.ts`, `request-error.test.ts` (core/portal), `route.test.ts`, `settings-props.test.ts`, `src/lib/client-error.test.ts` |

## 3. Verification

| Command / check | Result |
|---|---|
| RED (observed against stubs/old code) | `AssertionError: expected [ Array(1) ] to deeply equal [ Array(1) ]` (client_error line without tag/build), `expected 204 to be 400` (non-string build), `expected [] to deeply equal [ …(2) ]` (refusal lines), `expected [] to deeply equal [ Array(1) ]` (dropped=, dangling_active), `expected 400 to be 204` (network/cut/poll), `expected false to be true` (reason words) |
| GREEN / full Vitest (sandbox disabled) | 185 files / 3512 tests = Phase 1 185 / 3478 + 0 files / +34 tests (baseline 183 / 3451 + 2 / +61) |
| Deliberate breaks | (a) ` suppressed=` after the tail: 3 rows red (`expected 'portal: request_error route=render pa…' to contain ' suppressed=1 | '`); (b) 413 refusal call dropped from the route: `expected "error" to be called with arguments`; (c) raw `build` through: `expected 'portal: client_error kind=boundary ro…' to match / build=other$/`. Restored, green. Meta-check: (b) and (c) go through `route.POST` with a real `Request`, so they prove the route-to-line path; (a) is the only row on placement |
| lint, format:check, typegen, tsc | clean (prettier fixed 3 files) |
| Import guard | `src/core/manual/status.ts` only |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok / `portal-local: ok` |
| Playwright (full, `Full e2e in phase gate: yes`) | 109 passed = baseline 109 + 0; ports 3100-3103 free after |

## 4. Next command

`/10x-tdd portal-error-alarms phase 3`

## 5. Open

- Manual: 1.7, 2.7 `[reviewer]`; 3.6, 5.11, 5.12, 6.4 `[reviewer]`; 4.6-4.8 `[visual]`; 4.5, 5.9, 5.10, 5.13-5.15 `[human]`.
- The `dropped=` line is lazy: it prints only when a later report arrives after a window with drops closed (runbook note due in Phase 5). 413/415 refusals are logged `caller=anon` because they are decided before the session read.
- Phase 3 must update `reportClientError`'s reason check for kind `poll` (`POLL_REASON`) and send `build`; both key-list specs change there.
- Known risks F6, F7, F9 of `plan.md` stand.

## 6. Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Skill gates | commit the planned set of Phase 2 by path, stop after the phase | AskUserQuestion | contract rule 1 | - |
| 2 | Driver | stays `tdd` | `tdd → impl` | tag/build fields, refusal and drop lines, new words and the dangling line were absent and went red first | - |
| 3 | RED method | stubs (`refuseClientError` no-op, `POLL_REASON`/`poll` placeholders) so rows fail on assertions | missing-export red | contract | - |
| 4 | Caller of 413/415 refusals | `anon` | read the session first | plan order: cheap refusals before any session read; same as the unparseable body | a decision to read the cookie before the size check |
| 5 | `build` of wrong type | 400 bad body | ignore the field | fixed-shape body, like the other fields | - |

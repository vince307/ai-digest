# Handoff — `portal-error-counting` (slice fix:portal-error-counting)

Written by `/10x-tdd portal-error-counting phase 1` (run `2026-11-24-audit-fixes-3`). Phase 1 is implemented test-first
and committed (`d8c01d9`). The next agent must not get wrong: `log.ts` pending counts now hold `{count, head, tail}` and
live on the `globalThis` slot `ai-digest.portal.log`; `client-error.ts` windows on `ai-digest.portal.client-error`;
`flushPortalLog` / `flushClientErrorDrops` are exported but nothing calls them yet (Phase 2 installs the `exit` listener).

## 1. State

| | |
|---|---|
| Branch | `feat/portal-error-counting`, from `main` at `02bd102` |
| Commits | phase 1 `d8c01d9` on top of `4702cb7` (plan review); this handoff in a follow-up docs commit |
| Pushed / PR / merged | no / none / no |
| `change.md` status | `implementing` is not set by this step (left as `plan_reviewed`; the orchestrator owns it) |
| `## Progress` rows remaining | 37 (`grep -c '^- \[ \]' plan.md`); Phase 1 rows 1.1–1.6 ticked, 1.7 `[human]` open |
| Working tree | clean after the docs commit |

## 2. Artifacts

| Path | What it is |
|---|---|
| `src/core/portal/log.ts` (+ `log.test.ts`) | `repeats=<n>` flush on expiry (current key skipped) and eviction, `flushPortalLog`, globalThis state |
| `src/core/portal/client-error.ts` (+ test) | `flushClientErrorDrops`, `bad_body` after `rollWindow` and capped, globalThis windows |
| `src/core/portal/caller.ts` (+ `caller.test.ts`) | `callerFromCookieHeader` (cookie presence, either cookie name) |
| `src/app/api/client-error/route.ts` (+ `route.test.ts`) | caller from the `cookie` header on every path, `hasSession` and `readSessionCookie` gone |
| `plan.md` | rows 1.1–1.6 ticked with `d8c01d9`; Phase 1 driver stays `tdd` (no redirect) |

## 3. Verification

| Command | Result |
|---|---|
| First RED (stubs `caller.ts` returning `anon`, no-op flushes) | `AssertionError: expected 'anon' to be 'owner'` (caller.test); `expected [] to deeply equal [ Array(1) ]` (flushClientErrorDrops, flushPortalLog, shared-instance rows); `expected [ 'portal: a-event', …(256) ] to include 'portal: a-event repeats=1'` (eviction); 9 failed / 48 passed |
| GREEN | `src/core/portal` + route: 14 files / 251 tests passed |
| Break (a) eviction drops the count | red: `an evicted key with a pending count prints its repeats= line`; restored |
| Break (b) `bad_body` before `rollWindow` | red: `25 bad bodies in one window give 20 refusal lines and 5 drops`; restored |
| Break (c) helper reads only the secure name | red: `is owner for the plain session cookie name`; restored |
| Meta-check | (a) fills 257 distinct real `portalLog` keys with all lines inside the window, so the sweep cannot be what flushes; it proves the eviction path. (b) the row asserts the drops count via the real limiter. Note: identical `bad_body` lines are deduped by `portalLog`, so the row counts drops (5), not the 20 printed lines; the cap itself is proven by those drops |
| `pnpm lint && pnpm format:check` | ok (Prettier fixed on `route.test.ts`) |
| `next typegen && tsc --noEmit` | ok |
| Vitest (sandbox off) | baseline 202 files / 3751 tests → 203 files / 3762 tests (+1 file, +11 tests) |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | ok |
| Full E2E (`CI=true pnpm exec playwright test`) | 113 passed (= baseline) |
| Import guard | `engine-line-fixtures`, `manual-fixtures` only; `git diff main -- Dockerfile .dockerignore` empty |
| Lessons | `context/foundation/lessons.md` absent; contract image lesson applied (no new `src/lib`/`deploy/` import) |
| Background processes | none left (checked with `ps`) |

## 4. Next command

`/10x-tdd portal-error-counting phase 2`

## 5. Open

- `[human]` rows: 1.7 cookie-presence caller (forged cookie counts as owner, cap 60); 2.5, 3.5–3.10, 4.6, 4.7, 5.6, 5.7
  as in the plan.
- `[reviewer]` rows: 4.5, 5.5, 6.4–6.7.
- Phase 2 must call `flushPortalLog()` and `flushClientErrorDrops()` from the `exit` listener; assumption to check there:
  `process.on("exit")` fires on the container's SIGTERM path.
- Route 413/415 tests no longer mock `@/app/session` or `@/core/portal/login`; if a later phase reintroduces a session
  read in the route, restore them.
- No DESIGN-GAP added.

## 6. Autonomous decisions

- **Skill prompts decided in place**: commit only the planned set (no unrelated dirty paths), message
  `feat(portal-error-counting): sumy logu i limitera, kto wysyła raport z cookie (p1)` (production code dominates), stop
  after Phase 1, manual gate not waited for (rows 1.7 left open). Would change: owner wanting `test(...)` prefix.
- **Gate: implementation absent** (grep found no `repeats=`, `caller.ts`, `flush*`), so no `tdd → impl` redirect; phase
  keeps `Driver: tdd`. No inline scaffolding part.
- **Stub-first RED**: stubs for `callerFromCookieHeader`, `flushPortalLog`, `flushClientErrorDrops` were written so the
  first red is an assertion, not a missing import.
- **Pending record carries `head`/`tail`** so a pure `repeats=` line can be rebuilt after the original occurrence.
  Rejected: re-deriving from the key string (the tail separator is ambiguous with detail text).
- **`change.md` status not touched** (already handled by the orchestrator per run profile). Would change: orchestrator
  asking for `implementing`.

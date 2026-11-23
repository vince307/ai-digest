<!-- PLAN-REVIEW-REPORT -->
# Plan Review: portal-client-errors Implementation Plan

- **Plan**: context/changes/portal-client-errors/plan.md
- **Mode**: Deep (claims checked inline against the code and `node_modules/next` 16.4.6; no sub-agent needed)
- **Date**: 2026-11-23
- **Verdict**: REVISE before triage → SOUND after the fixes applied to plan.md in this step
- **Findings**: 1 critical, 5 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING (F1, F5) |
| Blind Spots | FAIL → fixed (F2, F3, F5) |
| Plan Completeness | WARNING (F4, F6) |

## Grounding

Paths 17/17 ✓ (`src/app/error.tsx`, `global-error.tsx`, `src/proxy.ts`, `src/core/portal/{gate,log,request-error}.ts`,
`src/core/chat/query-source.ts`, `src/app/items/[id]/chat/sse-frames.ts`, `src/app/dashboard/queue-sentences.tsx`,
`src/app/settings/{settings-props,copy}.ts`, `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts`,
`src/lib/usage-format.ts`, `playwright.config.ts`, `src/app/login/page.tsx`, `src/app/page.tsx`; new files absent as
expected: `src/instrumentation-client.ts`, `src/app/api/client-error/`). Symbols ✓: `unstable_isUnrecognizedActionError`
and `unstable_rethrow` exported by `next/navigation` (`dist/client/components/navigation.d.ts`); `UnrecognizedActionError`
thrown on `x-nextjs-action-not-found: 1` (`server-action-reducer.js` `fetchServerAction`); Next wires
`onCaughtError`/`onUncaughtError`/`onRecoverableError` in `client/app-index.js`; `instrumentation-client.ts` allowed in
`src/` (docs `03-file-conventions/instrumentation-client.md`); `hasSession` returns before `open()` on an empty token;
`fakeAccepted` shape as described; `plPlural` exists; 11 `useActionState` calls in the 9 named files; `cmd_runs` head
alternation lacks `client_error` and already has `run_active=`; `AI_DIGEST_E2E_DIR` is set by `playwright.config.ts`.
brief↔plan ✓ (6 phases, same drivers and e2e lines).

Driver / e2e lines: all six present and right — Phase 1 `tdd` (all absent pure code + route), Phase 2 `impl` (copy and
effects, pure parts get rows), Phases 3–5 `tdd`, Phase 6 `e2e` after Phases 1–4 and after the Phase 5 seam sweep;
`Full e2e in phase gate: yes` everywhere is right (each phase touches the proxy, rendered UI or a client transport).
Progress↔Phase consistent: 6 phase headings, 38 rows, no checkboxes inside phase bodies. Phase sizes: Phase 3 is the
largest (wrapper, notice, 11 call sites, 4 direct sites) but mechanical; no split needed.

## Findings

### F2 — No automated proof that the crash header is inert without the env

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §3 E2E crash probe; Progress 2.1, 2.3
- **Detail**: The plan tested `crashAccepted` but left „the probe renders nothing when not accepted” and „the env name is
  absent from `deploy/`, the image, `.env.example`” to a `[reviewer]` row. A production crash switch reachable by a
  request header is the highest-risk new surface; it needs a red-able test that the header alone does nothing.
- **Fix**: one pure `crashMode(env, header)` the component switches on, with rows proving null for every env without
  `crashAccepted` and both header values; a scan row that `AI_DIGEST_E2E_CRASH` is absent from `deploy/`, `Dockerfile`,
  `.env.example`, `scripts/image-smoke.sh`, plus the existing portal-flags assertion in
  `deploy/systemd/ai-digest-run.test.ts` gaining the name; deliberate break (c).
- **Decision**: FIXED (Critical Implementation Details, Phase 2 criteria, rows 2.1 and 2.3)

### F1 — `guardAction` rethrow check left to a private guess; login confirm depends on it

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Critical Implementation Details; Phase 3 §1; Open Risks
- **Detail**: The plan said „`isRedirectError`/`isNotFoundError` or the digest prefix”. The installed Next has the public
  `unstable_rethrow` (`next/navigation`, browser build checks `isNextRouterError` and CSR bailout, recursing into
  `cause`). It is load-bearing: `src/app/login/actions.ts` `confirmLogin` calls `redirect()`, and the client rejects the
  action promise with the redirect error (`server-action-reducer.js` comment „the action promise will be rejected with a
  redirect”), so a wrapper that swallowed it would break login confirm.
- **Fix**: name `unstable_rethrow` first in every catch; row for a redirect error rethrown also when wrapped as `cause`.
- **Decision**: FIXED

### F3 — Probe placement on `/login` under Cache Components unspecified

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (probe); Phase 2 §3
- **Detail**: The plan said the probe „renders after the page's existing dynamic read (`connection()` / `requireSession`)”;
  `src/app/login/page.tsx` has neither (its only dynamic part is `NextField` inside a Suspense), so a `headers()` read in
  the page body would make the build fail or change the login page's prerendered shell.
- **Fix**: the probe is its own async server component reading `headers()` inside its own `<Suspense fallback={null}>`
  in both pages.
- **Decision**: FIXED

### F4 — The `useActionState` scan as written misses 10 of 11 calls

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 Automated Verification; row 3.2
- **Detail**: Every settings and login site uses the generic form `useActionState<State, FormData>(…)`; a scan on the
  literal `useActionState(` would pass with all of them unwrapped. `add-source-form.tsx` already passes an inline async
  wrapper.
- **Fix**: the scan matches the generic form too and requires `guardAction(` as the first argument.
- **Decision**: FIXED

### F5 — Skew in `share-composer.tsx` and the logout form stays silent / unaddressed

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 §3, row 3.7
- **Detail**: The plan exempted `share-composer.tsx` („already mapped to `lostAction`”). Its preview, autosave and send
  catches swallow every throw: a stale share tab shows „Szkic nie zapisany” forever and nothing reaches the journal —
  exactly OB-211's invisibility. `app-shell.tsx` `<form action={logout}>` is not a `useActionState` site either and falls
  into `error.tsx`.
- **Fix**: share-composer's three catches keep their copy and call `reportActionFailure(e)` (exported by
  `guard-action.ts`); the logout case is a recorded risk (boundary reports it as `kind=boundary
  name=UnrecognizedActionError`, a reload fixes it).
  - Strength: closes the silent arm with one call per catch, no copy change, no E2E selector risk.
  - Tradeoff: share still shows its own sentence, not the refresh prompt.
  - Confidence: HIGH — the catches exist and are the only place the throw is seen.
  - Blind spot: none significant.
- **Decision**: FIXED (share-composer in Phase 3; logout in Open Risks)

### F6 — Triggered follow-ups not dispositioned in the plan

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: What We're NOT Doing; Phase 5 §2; row 5.5
- **Detail**: `change.md` listed fired or candidate follow-ups; the plan carried only two. Missing: the „`logEvent` dedup”
  half of `2026-11-22-signal-portal-settings` item 2 (fires: Phase 5 edits `actions.ts`), `2026-11-13-item-browse-and-page`
  9 („Wyloguj” narrow), and the `2026-11-16-chat-share-obs-fixes` deferred table, whose OB-145 (2026-11-16) is the same
  defect as OB-210 and whose OB-119 is conditional on editing `cmd_runs` (checked: `run_active=` is already in the head
  list, so met).
- **Fix**: a dispositions bullet in What We're NOT Doing; Phase 5 writes them into this change's
  `follow-ups/review-fixes.md` with `Trigger:` lines; `logEvent` keeps `dedup: false` by decision; row 5.5 checks
  „Wyloguj” at 400 px.
- **Decision**: FIXED

### F7 — Browser noise through the window `error` listener

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §2
- **Detail**: ResizeObserver loop notices and cross-origin „Script error.” arrive as `error` events with `error === null`;
  each would be a `name=NonError` report and spend the anon cap on the landing.
- **Fix**: the hook skips an `error` event whose `error` is null (recorded in Open Risks with its reversal).
- **Decision**: FIXED

### F8 — Route reads the session before the cheap refusals

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 1 §3
- **Detail**: Security check: the proxy already runs `hasSession` (a `portal.db` open) for every request that carries a
  cookie, so the new public POST adds no new DB exposure for anon callers; a cookie-less caller opens nothing (verified in
  `login.ts` `hasSession`). Ordering method/content-type/size/JSON before the session read still avoids a second open per
  junk request. Log injection: every field is matched against a fixed list or pattern before it reaches `portalLog`, the
  route body is capped at 1 KiB, dedup stays on, caps are per caller class (no per-IP map that could grow) — sound.
- **Fix**: order the four checks before the session read.
- **Decision**: FIXED

### F9 — Who classifies the „Usuń” throw was ambiguous

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 3 §3
- **Detail**: `ConfirmDelete` was to show the skew prompt on a throw while `RemoveSource` „returns sentences instead of
  throwing”; it was unclear whether `RemoveSource` also catches (then `ConfirmDelete` never sees the skew).
- **Fix**: `ConfirmDelete` runs `callGuarded(onConfirm)`; `RemoveSource` does not catch.
- **Decision**: FIXED

## Checked and sound (no finding)

- Proxy gate change: `clientErrorOpen` is exact path + `POST` only, placed before the `/api*` 401; signed-in requests
  already pass; `/landing`, `OPEN_PATHS` and every other path keep today's answers; a row proves GET stays 401.
- Landing: `src/instrumentation-client.ts` is injected by Next, not imported by `src/app/landing/**`, so
  `landing-imports.test.ts` stays unedited; the landing reaches the route rate-limited and cookie-less (no DB).
- Privacy: fixed words only (kind, route pattern, name, digest, caller, stream reason); planted message/url/stack/e-mail
  rows in Phase 1.
- Rollback: image-only plus one `cmd_runs` word; previous image answers 404/401 and the reporter swallows it.
- E2E skew trick: fulfilling 409 + `x-nextjs-action-not-found: 1` makes the real client throw `UnrecognizedActionError`
  (`fetchServerAction` checks the header before the content type), so Phase 6 (b) proves the detector.

VERDICT: PROCEED — approach is sound and grounded in the installed Next 16.4.6; one critical (probe inertness proof) and five warnings were fixed in plan.md, no rethink needed.

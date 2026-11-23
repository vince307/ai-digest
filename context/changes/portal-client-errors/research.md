---
date: 2026-11-23T15:33:10+01:00
researcher: Claude (autonomous run 2026-11-23-audit-fixes, /10x-research step)
git_commit: d25a9565a4afd9c9f3847120dd8e44ad7d305128
branch: feat/portal-client-errors
repository: ai-digest
topic: "portal-client-errors: client error channel, truthful error page, Server Action version skew, client catches, stream reasons, local portal fixes (audit 2026-11-23)"
tags: [research, portal, observability, nextjs-16, error-boundary, server-actions, sse, proxy, deploy-ops]
status: complete
last_updated: 2026-11-23
last_updated_by: Claude (autonomous run 2026-11-23-audit-fixes)
---

# Research: portal-client-errors

**Date**: 2026-11-23T15:33:10+01:00
**Researcher**: Claude (autonomous run, one step)
**Git Commit**: d25a9565a4afd9c9f3847120dd8e44ad7d305128
**Branch**: feat/portal-client-errors
**Repository**: ai-digest

## Research Question

From `change.md` § Target and § Open: how to build, in the installed Next.js 16.4.6, (1) a client error channel
`POST /api/client-error` with fixed words only, reachable from the public landing without a session and without a
database, rate-limited and deduplicated; (2) a truthful error page that shows the digest; (3) detection of Server Action
version skew with the form draft kept; (4) the client catches and stream reasons of OB-221, OB-222, OB-223, OB-227; (5) the
local fixes OB-225, OB-228, OB-229 (+ OB-216 2026-11-18), OB-231; plus the `deploy/ops/ad-ops-root` `cmd_runs` word, the
proxy change, the `landing-imports.test.ts` impact and the phase cut. Audit ids below are from the 2026-11-23 report unless
dated otherwise. `context/foundation/lessons.md` does not exist (checked), so no lesson applies.

## Summary

- **Next 16.4.6 facts (installed source, not memory).**
  - `src/instrumentation-client.ts` is a file convention that runs after the HTML loads and before hydration; it needs
    no export, and the docs' own error-tracking example is `window.addEventListener('error', …)`
    (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation-client.md`).
  - React's `onCaughtError` / `onUncaughtError` / `onRecoverableError` are hard-wired by Next in
    `node_modules/next/dist/client/app-index.js` `reactRootOptions`; the app cannot set them. In production: an error
    caught by our own `error.tsx` / `global-error.tsx` goes only to `console.error`
    (`react-client-callbacks/error-boundary-callbacks.js` `onCaughtError`); uncaught errors and recoverable (hydration)
    errors go to `reportGlobalError` = `window.reportError` (`report-global-error.js`), which fires the window `error`
    event. So: **the boundaries must report themselves; `instrumentation-client.ts` catches the rest.** No double report.
  - `error.tsx` props in 16.4.6: `{ error: unknown, retry: () => void }` (and `reset`); `retry` stable since v16.3.0,
    `unstable_retry` was v16.2.0 only (`docs/.../error.md` § Version History). `error.digest` exists on errors forwarded
    from Server Components; a client-thrown value is passed as-is and may not be an `Error` (same doc, § `error`).
  - `unstable_isUnrecognizedActionError` exists and is exported from **`next/navigation`**
    (`node_modules/next/navigation.d.ts` re-exports `dist/client/components/navigation`, whose `.d.ts` re-exports it from
    `./unrecognized-action-error`). The client throws `UnrecognizedActionError` (name `UnrecognizedActionError`) when the
    action response carries header `x-nextjs-action-not-found: 1`
    (`client/components/router-reducer/reducers/server-action-reducer.js` `fetchServerAction`); the server sets it in
    `server/app-render/action-handler.js` `handleUnrecognizedAction` with status 409 (`getUnrecognizedActionStatusCode`,
    400 for an id that cannot be a server reference), body `Server Action unavailable.`, after only `console.warn(err)`.
  - A non-RSC response to an action (a 502 from Caddy) throws a plain `Error` (`server-action-reducer.js`: „An unexpected
    response was received from the server.” or the text/plain body); a network failure rethrows the fetch `TypeError`.
- **Channel design (recommended).** Route `src/app/api/client-error/route.ts` (`POST` only) over a new core module
  `src/core/portal/client-error.ts` and a client-safe reporter `src/lib/client-error.ts`; line
  `portal: client_error kind=<k> route=<pattern> name=<Name> digest=<d|none> caller=<owner|anon>[ reason=<r>]` through
  `portalLog` (default 60 s line dedup), an in-process fixed-window cap per caller class, a 1 KiB body cap and a JSON
  content type (415 otherwise). The proxy opens `POST /api/client-error` only. A logged-out caller without a cookie makes
  no database open on the whole path (`src/core/portal/login.ts` `hasSession` returns before `open()` on an empty token).
- **`landing-imports.test.ts` stays green without an edit**: the landing does not import the reporter; the landing is
  covered by the root `src/app/error.tsx` (which already wraps `/landing`) and by `src/instrumentation-client.ts`, and
  neither file is in the landing module graph that the test walks.
- **Skew:** one client wrapper `guardAction` in `src/lib/` turns a thrown action into a returned state
  (`skew` → refresh prompt; anything else → `action_reject`), so `useActionState` never rethrows into `error.tsx` and the
  controlled `PromptEditor` draft stays mounted.
- **Streams:** the three hooks are copies of one skeleton over the shared `takeFrames`; one helper covers all three
  (OB-222, and OB-174 2026-11-18 for preview at no extra cost).
- **Local fixes:** all four hold today; OB-231's coverage is complete for current words, the defect is the fallback tone
  and the empty `partial` list. OB-216 (2026-11-18) asks `settings_db=recipients`, OB-229 asks `settings_db=error`; chosen
  alignment below.
- **Phases:** 5 coarse phases (below); 4 of them touch rendered UI or routes.

## Detailed Findings

### 1. Next.js 16.4.6 client error surfaces

- Version: `node_modules/next/package.json` `"version": "16.4.6"`.
- `instrumentation-client.ts`: placed in `src/` (docs: „root of your application or inside a `src` folder”). Only
  synchronous top-level code is guaranteed to run before hydration; async work is fire-and-forget (docs § Execution
  timing). Loaded by `client/app-next.js` (`require('../lib/require-instrumentation-client')`) for every App Router page,
  so it runs on the landing too. Hook errors are isolated from navigation (docs § Router navigation tracking).
  `onRouterTransitionStart`'s `event.fromRoutes` (route patterns) needs `experimental.instrumentationClientRouterTransitionEvents`;
  not needed: the reporter maps `location.pathname` to a fixed pattern list itself (below).
- Error flow in production (inspected path `client/react-client-callbacks/error-boundary-callbacks.js`):
  - `onCaughtError`: when the boundary is the built-in global error (implicit) → `reportUncaughtError`; for our custom
    `error.tsx` / `global-error.tsx` → `originConsoleError(thrownValue)` only. Next router errors (`notFound`, `redirect`)
    and bailout-to-CSR are skipped.
  - `onUncaughtError` → `reportGlobalError(thrownValue)` = `window.reportError` when defined.
  - `on-recoverable-error.js` `onRecoverableError` (hydration mismatches, React #418/#419) → `reportGlobalError(cause)`.
  - Consequence: window `error` sees uncaught and recoverable errors; it does not see errors our boundaries catch. Event
    handler throws and async rejections outside a transition reach window `error` / `unhandledrejection` directly
    (browser behaviour, inferred). An async function passed to `startTransition` that throws re-throws into the nearest
    error boundary (React 19 action semantics; this is what OB-221 describes; inferred from React, not run).
- `error.md` § Props: `error.message` of a Server Component error is a generic message with an identifier; `error.digest`
  „can be used to match the corresponding server-side logs”. `src/core/portal/request-error.ts` `logRequestError` logs
  `digest=` with `DIGEST = /^[A-Za-z0-9]{1,32}$/` and skips `NEXT_` digests; the error page must use the same rule so
  the page's „Kod błędu” equals the log's `digest=`.
- `global-error.md` note: `global-error` renders its own document; the current `src/app/global-error.tsx` `GlobalError`
  already imports `./globals.css`, `ThemeScript`, `useStoredTheme` (OK as is).

### 2. Current error pages (OB-210, OB-220)

- `src/app/error.tsx` `ErrorPage({ retry })`: `Card` + `EmptyState`, title „Coś poszło nie tak”, description „Portal nie
  mógł wyświetlić tej strony. Błąd został zapisany w dzienniku serwera.”, `Button` „Spróbuj ponownie” → `retry()`,
  `next/link` „Przegląd” → `/`. Header comment: DESIGN-GAP 8, „The message and digest are never rendered”. `error` unused.
- `src/app/global-error.tsx` `GlobalError`: same copy; plain `<a href="/">`.
- No nested `error.tsx` under `src/app` (agent sweep); `/landing` is therefore covered by the root `error.tsx` (OB-212
  stays deferred: the new copy does not fix the „Przegląd” → landing loop, but adding `landing/error.tsx` later only
  needs to reuse the same reporter call and copy, so OB-212 becomes cheaper).
- No E2E spec asserts either page (agent sweep of `tests/e2e/`; the only error UI asserted is the 404 in
  `item-page.spec.ts`).

### 3. Proxy and session (`src/proxy.ts` `proxy`)

- Order: `readSessionConfig` → token from cookie → `signedIn = token !== "" && hasSession(...)` → `/login` → signed-in
  pass (item 404 rewrite) → `landingRewrite` (logged-out GET/HEAD `/` → `/landing`, `LANDING_HEADER`, `Cache-Control:
  private, no-store`) → marked `/landing` → `OPEN_PATHS` (`/login`, `/login/verify`, `/api/health`, `/api/health/ready`)
  → `/api*` empty 401 → redirect to `/login?next=`.
- `src/core/portal/login.ts` `hasSession` returns before `open()` when the token is empty: a logged-out request with no
  cookie opens no `portal.db`. A forged or stale cookie does open it (one shared handle per process) — same as every gated
  path today, not new exposure.
- **Change needed:** let `POST /api/client-error` through when not signed in (e.g. `if (pathname === CLIENT_ERROR_PATH &&
  request.method === "POST") return pass(request);` before the `/api` 401). Other methods keep the 401 for logged-out
  callers; a signed-in caller already passes and the route exports only `POST` (405 for the rest). Update the proxy header
  comment, the AGENTS.md sentence „every path except …”, and add a case to `tests/e2e/portal-boundary.anon.spec.ts`
  (which today asserts API 401). There is no unit test of `src/proxy.ts` (checked: no `src/proxy*.test.ts`; the
  `proxy` hits in `src/**/*.test.ts` are the HTTP-proxy tests of the transcript fetchers), so the decision belongs in a
  pure function beside `landingRewrite` in `src/core/portal/gate.ts` (e.g. `clientErrorOpen(pathname, method)`) with a
  Vitest case, and the proxy only calls it.
- Caller class inside the route: mirror `src/app/api/manual-run/route.ts` (`readSessionCookie()` from `src/app/session.ts`
  + `hasSession(process.env, value)`): no cookie → `anon` with no database open; valid cookie → `owner`. Rejected: a
  proxy-set trusted header (a second trust channel to strip; more surface for the same answer).

### 4. Logging primitives to reuse

- `src/core/portal/log.ts` `portalLog(event, { detail, tail, error, dedup }, deps)`: the whole line is the dedup key,
  `WINDOW_MS = 60_000`, `SEEN_MAX = 256` oldest-first; `dedup: false` logs every call. `NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/`
  validates error names in `describeDbError`.
- There is no in-memory rate limiter in `src/` (agent sweep for `rate`/`throttle`); the login link throttle is stored in
  `portal.db` (`src/core/db/portal-auth.ts` `recordLinkRequest`, `LINK_LIMITS`). The new limiter is new code, shaped
  like `portalLog`'s bounded map (counters per window, injected `now`, a `reset…` for tests).
- Follow-up `2026-11-16-chat-share-obs-fixes` („refused-request lines use `dedup: false`”): the new route keeps the
  default dedup on every line, refusals included.
- Precedent for `src/core` importing client-safe `src/lib`: `src/core/status/format.ts` (`../../lib/warsaw-clock`),
  `src/core/mail/share-mail.ts` (`../../lib/share-text`). So the fixed word lists (kinds, route patterns, reason words)
  can live once in `src/lib/client-error.ts` and be imported by the core validator.
- Body reading: `readBoundedBody` is a private function copied in three routes (`src/app/api/items/[id]/chat/route.ts`,
  `.../share/route.ts`, `src/app/api/settings/preview/route.ts`), each checking `content-length` then counting bytes; the
  JSON content-type check (415) is justified there as the CSRF guard. The new route copies the pattern (or the plan
  extracts it; extraction would touch three routes, not required).

### 5. Recommended channel contract (OB-210)

- **Line:** `portal: client_error kind=<k> route=<pattern> name=<Name> digest=<d|none> caller=<owner|anon>[ reason=<r>]`.
  - `kind` ∈ `boundary` (`error.tsx`), `global` (`global-error.tsx`), `window_error`, `unhandled_rejection`
    (`instrumentation-client.ts`), `action_skew`, `action_reject` (`guardAction`), `stream` (stream helper); else the
    report is refused (400, `reason=bad_request cause=bad_body` like the chat routes).
  - `route` ∈ a fixed list built from the `src/app` tree: `/`, `/login`, `/login/verify`, `/items`, `/items/[id]`,
    `/items/[id]/share`, `/sources`, `/settings`; anything else `other`. The client maps `location.pathname` (never the
    query) with a pure `routePattern()`; the server re-validates against the same list. `/` with `caller=anon` is the
    landing (the proxy rewrite keeps the URL `/`).
  - `name`: `NAME` regex on `error.name`, `NonError` for a thrown non-`Error`, else `Error`.
  - `digest`: the `DIGEST` regex of `request-error.ts` and not `NEXT_`; else `none`.
  - `reason` (stream only): `http_<3 digits>`, `bad_frame`, `client`.
  - Never a message, URL, query, address or user text (run privacy rule): the body carries only these fields; unknown
    fields are ignored.
- **Response:** 204 when logged or deduped; 400/413/415 refusals; 429 when the window cap is spent (one
  `portal: client_error=capped caller=<c>` line per window through the default dedup). Proposed caps: `anon` 20 and
  `owner` 60 per 10 min per process (plan may tune; memory only, reset by a restart — acceptable, no migration).
- **Client reporter** `src/lib/client-error.ts` `reportClientError({ kind, error, reason? })`: builds the fixed fields,
  dedups per page load (same kind/name/digest once; at most ~10 sends per load to stop a render loop),
  `fetch("/api/client-error", { method: "POST", keepalive: true, headers: { "content-type": "application/json" } })`,
  never throws, resolves to `accepted: boolean` (2xx). No `src/core` import (client-safe; `usage-imports`,
  `manual-imports`, `settings-imports` tests accept `src/lib` imports per the agent sweep).
- **Error page:** reports once in `useEffect` (`kind=boundary|global`), shows „Kod błędu: <digest>” when the digest is
  valid, and „Zgłoszenie trafiło do dziennika serwera.” only after `accepted` — cheap (one `useState`), and it keeps the
  page truthful for a 401/429/404 answer (rollback image). Recommended: include it.

### 6. Server Action call sites and the skew wrapper (OB-211, OB-221, OB-227)

- `useActionState` sites (agent sweep): `settings/filters-form.tsx` (`saveFiltersAction`), `model-form.tsx`
  (`setModelAction`), `pool-form.tsx` (`savePoolAction`), `prompt-editor.tsx` (`savePromptAction`, `resetPromptAction`),
  `version-list.tsx` (`restorePromptAction`), `recipients-form.tsx` (save, reset, `sendTestMailAction`),
  `sources/add-source-form.tsx` (`addSourceAction`), `login/login-form.tsx` (`requestLink`),
  `login/verify/confirm-form.tsx` (`confirmLogin`).
- Direct awaits: `items/[id]/chat/thread-picker.tsx` `run` (create, rename, pin; no try), `dashboard/manual-run.tsx`
  `start` (no try; `poll` has a silent catch), `sources/remove-source.tsx` `onConfirm` (through `ConfirmDelete`),
  `share/share-composer.tsx` (already catches → `lostAction`), the three stream hooks' `stopTurnAction` (already in a try).
- No shared wrapper exists (no `safeAction`/`withAction` in `src`).
- `PromptEditor` holds the draft in controlled state (`useState(view.text)`); recipients and filters are controlled too;
  pool and model use `defaultValue`. A rethrow from `useActionState` unmounts the segment into `error.tsx`, losing the
  draft (inferred from React; not run).
- **Recommended `guardAction`** (`src/lib/guard-action.ts`, client-safe): `guardAction(action, onFail)` returns an async
  function with the same signature; on throw it calls `reportClientError` with `kind=action_skew` when
  `unstable_isUnrecognizedActionError(e)` (import from `next/navigation`), else `kind=action_reject`, and returns
  `onFail("skew" | "failed")` as the next state. The forms render „Portal został zaktualizowany. Odśwież stronę, żeby
  kontynuować.” + `Button` „Odśwież” (`window.location.reload()`) for `skew` (DESIGN-GAP copy from `change.md`). The draft
  stays visible until the owner reloads (a reload still loses it; a `sessionStorage` stash is out of scope, noted).
  Trade-off: passing a client function to `useActionState` drops the pre-hydration (no-JS) form submit; the portal's
  forms already depend on client state (controlled inputs), so the loss is nil in practice.
- Login forms: skew after a deploy is possible there too; recommended in scope for the wrapper only if the plan keeps
  their E2E texts (they are public, so reports go `caller=anon`); otherwise a follow-up. Plan decides; default: include,
  it is the same three lines.
- `ThreadPicker.run`: `ERRORS` has `invalid_title`, `not_found`, `invalid`, `unavailable` (subscription wording); none
  fits a transport failure → one DESIGN-GAP sentence (e.g. „Nie udało się zapisać zmiany. Spróbuj ponownie.”) or the skew
  prompt. `ManualRun.start`: map a throw to `REQUEST_REFUSAL_COPY.io` („Nie udało się zapisać żądania.”) in the existing
  `refusal` state, skew to the prompt.
- `ConfirmDelete` (`src/components/reading-desk/confirm-delete.tsx` `onClick` catch shows `e.message`): its only caller is
  `RemoveSource` (follow-up 6 of `2026-11-22-signal-portal-settings` not fired). Recommended contract change:
  `onConfirm(): Promise<string | null>` (null = done, string = a sentence built on purpose by the caller); the catch then
  shows only the fixed „Nie udało się usunąć. Spróbuj ponownie.” and reports through `guardAction`/`reportClientError`.
  `RemoveSource` maps codes through `src/app/sources/messages.ts` `CODE` (as now).

### 7. Stream hooks (OB-222, OB-223)

- `use-chat-stream.ts` `start`, `use-share-stream.ts` `start`, `use-preview-stream.ts` `start` share: one JSON `fetch`
  with an abort signal, 401 → `loginRedirectUrl`, `!res.ok || !res.body` → `end = "error"` with `reason` null (status
  never read), bare `catch` → `stopped`/`interrupted`, `end ??= "interrupted"`, `takeFrames` from
  `src/app/items/[id]/chat/sse-frames.ts` (malformed JSON skipped silently), unknown events ignored, identical `stop`.
  Differences: chat `onThread`/`question`, share `hasRow`, preview `result` from `done` and no `onEnd`.
- Routes answer 4xx as `{ error: <word> }` (`unauthorized` 401, `unsupported_media_type` 415, `not_found` 404 chat/share,
  `too_large` 413, `invalid` 400); business refusals are SSE frames with `reason`.
- No tests exist for the three hooks or `sse-frames.ts`; route and copy tests exist (`chat/status-copy.test.ts`,
  `share/status-copy.test.ts`, the three `route.test.ts`).
- Copy: chat `errorText` maps `auth`/`busy`, else „Nie udało się dokończyć odpowiedzi.”; share `endText` falls to „Nie
  udało się przygotować notatki.”; preview `previewEndText` falls to `errorText`. So `http_<n>`/`bad_frame` need no new
  copy: the visible sentence stays, the reason goes to the `client_error` report.
- **Recommended:** `takeFrames` also returns a `bad` count; one helper (e.g. `src/app/items/[id]/chat/run-stream.ts`
  `runStream(url, body, onFrame, signal) → { end, reason, until, expired }`) used by all three hooks; non-ok non-401 →
  `reason = http_<status>`; `bad > 0` → reported `reason=bad_frame`; a non-abort exception inside the loop → reported
  `reason=client` (end stays `interrupted`). Pure helper → Vitest with a fake `fetch`/`ReadableStream`.
- Follow-up `2026-11-16-chat-share-obs-fixes` E2E flake (`team-summary-share.spec.ts` clipboard test) **fires** because
  `use-share-stream.ts` is edited: the plan notes it (rerun once), fixing it stays out of scope.

### 8. Local fixes

- **OB-225:** `src/core/status/dashboard.ts` `readEngineStatus` sets `counts.invalid`; nothing in `src/app` renders it.
  `src/app/dashboard/queue-sentences.tsx` `QueueSentences` uses fixed forms; the client-safe tested `plPlural(n, one, few,
  many)` lives in `src/lib/usage-format.ts`. Proposal: `invalid > 0` → „<n> <streszczenie|streszczenia|streszczeń> nie da
  się odczytać” (DESIGN-GAP wording from `change.md`, grammar via `plPlural`).
- **OB-228:** `src/app/sources/actions.ts` `removeSourceAction` logs `source_remove result=failed` for a missing root and
  returns `code: "unavailable"`; `addSourceAction` logs `result=unavailable kind=unknown`. Fix: `result=unavailable` in
  remove. `logEvent` already uses `dedup: false`, so follow-up item 2's „logEvent dedup” part is moot as written; its
  `not_listed` revalidate part still holds (`revalidateSources()` only for `removed`) and sits in the edited function →
  fold in. The `src/core/status/sources.ts` YAML mapping part stays out (as `change.md` says).
- **OB-229 (+ OB-216 2026-11-18):** `src/app/settings/settings-props.ts`: `recipientsView` bare `catch` around
  `readRecipientsRow`; `poolView` (no `log` parameter) bare `catch` around `readPoolSizes`, plus the `today` usage read
  (`withUsageRead` not ok and not `none` → `today = null` silently; bare catch → `today = null`). Words: OB-216 (2026-11-18)
  asks `settings_db=recipients` with the error, OB-229 asks `settings_db=error`. **Chosen:** recipients throw →
  `portalLog("settings_db=recipients", { error: e }, log)` (the recipients word already exists; the tail distinguishes it
  from the unparsable-row line, satisfies both audits); pool throw → `settings_db=error` with the error; usage `today`
  fault → `usage_db=error` with the error, the precedent of `src/app/items/[id]/chat-props.ts` (`faultWord(e,
  "usage_db=error")`). All words already pass `cmd_runs` (`settings_db=`, `usage_db=` prefixes).
- **OB-231:** `src/app/settings/copy.ts`: every current core word has a sentence (agent sweep of `SettingsResult`
  reasons, `setFilters`, recipients parser, `TestMailResult`), but `formText` and `testMailText` fall back to the
  `failed` sentence (warning tone) for an unknown word, and `testMailText("partial", [])` yields „…adresów: .”. Fix: a
  neutral fallback per tone, the `partial` sentence without „: .” when the list is empty, and a test that enumerates the
  core result words and asserts each has its own sentence.

### 9. `deploy/ops/ad-ops-root` `cmd_runs` (journal view)

- The portal allow-list is one `sed -nE` prefix alternation
  `/^(portal: (start|stopped|…|usage_db=|request_error|session_check|logout)|run: mode=portal )/`; the tail rule keeps
  ` | Name` or ` | Name CODE` only; output is `tr -cd` printable, `cut -c1-300`, `tail -n 20`.
- Change: add `client_error` (covers `client_error kind=…` and `client_error=capped`).
- Test: `deploy/ops/ad-ops.test.ts` pattern — `stub("journalctl", …)` echoing lines for tag `ai-digest-portal`, then
  `root(["runs"])` and `toContain` / `toEqual`; add one allowed `client_error` line and one with free text after ` | `
  that must be cut (as the `usage_db=` case does).
- Docs: `deploy/README.md` § 16 portal word list (already incomplete; later words were added as § 15 notes) and the
  AGENTS.md `ssh ad-ops runs` bullet (also lacks `test_mail=`, `prompt_image=`); add `client_error` to both. Reinstall of
  `deploy/` after the verified deploy (runbook § 15, standing owner rule); until then the old `ad-ops-root` drops the
  line from `ssh ad-ops runs` only (journald keeps it).

### 10. E2E coverage and new browser risks

- Specs covering touched views (agent sweep): `settings.spec.ts`, `signal-portal-settings.spec.ts` (prompt editor
  „Cofnij zmiany”, delete dialog), `portal-sources.spec.ts` (confirmed removal), `item-chat.spec.ts`,
  `team-summary-share.spec.ts`, `manual-run.spec.ts`, `run-and-source-status.spec.ts` (dashboard),
  `portal-boundary.anon.spec.ts` (API 401), `portal-landing.anon.spec.ts`, `signal-landing.anon.spec.ts`. No spec for
  thread rename or the error pages.
- No spec reads server logs (the webServer has no stdout/stderr capture). Browser specs can instead assert the
  `/api/client-error` request (fields) and its 204 through `page.waitForRequest`/`waitForResponse`, and the page copy;
  the journal line itself is proved in Vitest.
- **Skew risk (worth a browser test):** `page.route` on the action POST (request header `next-action`) fulfilled with
  status 409, header `x-nextjs-action-not-found: 1`, `content-type: text/plain` (the exact server shape from
  `action-handler.js`) → the refresh prompt shows, the typed prompt draft is still in the editor, a `client_error`
  request with `kind=action_skew` was sent. Header name from
  `node_modules/next/dist/client/components/app-router-headers.js` `NEXT_ACTION_NOT_FOUND_HEADER`.
- **Forced client crash risk:** no switch exists to crash a client component (only `AI_DIGEST_CHAT_FAKE` for chat).
  Options for the plan: (a) `page.addInitScript` that sabotages a browser API a client leaf calls during render (no
  product code; brittle, needs a verified target); (b) an E2E-only crash trigger gated like `fakeAccepted` (env
  `AI_DIGEST_E2E_DIR` + a flag never in `portal.env`/image). Assertion: the truthful page, no „Kod błędu” line for a
  client error, a `kind=boundary digest=none` report answered 204, then „Zgłoszenie trafiło do dziennika serwera.”.
  `page.evaluate(() => setTimeout(() => { throw new TypeError() }))` proves the `window_error` path without product code.
- Optional stream risk: `page.route` on `/api/items/<id>/chat` → 502 → the existing sentence plus a
  `kind=stream reason=http_502` report.

## Code References

- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation-client.md` — file convention, timing, error example
- `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md` — props `error: unknown`, `retry`, `reset`, `digest`, version history
- `node_modules/next/dist/client/app-index.js` `reactRootOptions` — `onCaughtError`/`onUncaughtError`/`onRecoverableError` fixed by Next
- `node_modules/next/dist/client/react-client-callbacks/error-boundary-callbacks.js` `onCaughtError`, `reportUncaughtError`
- `node_modules/next/dist/client/react-client-callbacks/on-recoverable-error.js` `onRecoverableError`
- `node_modules/next/dist/client/components/unrecognized-action-error.js` `UnrecognizedActionError`, `unstable_isUnrecognizedActionError`
- `node_modules/next/navigation.d.ts` → `dist/client/components/navigation.d.ts` re-export of `unstable_isUnrecognizedActionError`
- `node_modules/next/dist/client/components/router-reducer/reducers/server-action-reducer.js` `fetchServerAction` — skew header, non-RSC response error
- `node_modules/next/dist/server/app-render/action-handler.js` `handleUnrecognizedAction`, `getUnrecognizedActionStatusCode`, `getUnrecognizedActionResponseBody`
- `src/app/error.tsx` `ErrorPage`, `src/app/global-error.tsx` `GlobalError`
- `src/instrumentation.ts` `onRequestError`; `src/core/portal/request-error.ts` `logRequestError` (`DIGEST`, `ROUTE_PATH`)
- `src/core/portal/log.ts` `portalLog`, `describeDbError`, `NAME`, `WINDOW_MS`, `SEEN_MAX`
- `src/proxy.ts` `proxy`, `OPEN_PATHS`, `pass`; `src/core/portal/login.ts` `hasSession`; `src/core/portal/gate.ts` `landingRewrite`, `LANDING_HEADER`
- `src/app/api/manual-run/route.ts` (route session pattern); `src/app/session.ts` `readSessionCookie`
- `src/app/api/items/[id]/chat/route.ts`, `.../share/route.ts`, `src/app/api/settings/preview/route.ts` `readBoundedBody`, `json`
- `src/app/landing/landing-imports.test.ts` (`ALLOWED`, BFS over landing imports)
- `src/app/items/[id]/chat/use-chat-stream.ts`, `src/app/items/[id]/share/use-share-stream.ts`, `src/app/settings/use-preview-stream.ts` `start`, `stop`; `src/app/items/[id]/chat/sse-frames.ts` `takeFrames`
- `src/app/items/[id]/chat/status-copy.ts` `errorText`; `src/app/items/[id]/share/status-copy.ts` `endText`; `src/app/settings/copy.ts` `previewEndText`, `formText`, `testMailText`, `recipientsText`
- `src/app/items/[id]/chat/thread-picker.tsx` `run`, `ERRORS`; `src/app/dashboard/manual-run.tsx` `start`, `poll`; `src/app/dashboard/manual-copy.ts` `REQUEST_REFUSAL_COPY`
- `src/components/reading-desk/confirm-delete.tsx` `ConfirmDelete`; `src/app/sources/remove-source.tsx` `RemoveSource`; `src/app/sources/messages.ts` `CODE`
- `src/app/settings/prompt-editor.tsx` `PromptEditor` (controlled draft)
- `src/app/sources/actions.ts` `removeSourceAction`, `addSourceAction`, `logEvent`, `revalidateSources`
- `src/app/settings/settings-props.ts` `settingsProps`, `recipientsView`, `poolView`; `src/app/items/[id]/chat-props.ts` (`usage_db=error` precedent)
- `src/core/status/dashboard.ts` `readEngineStatus`; `src/app/dashboard/queue-sentences.tsx` `QueueSentences`; `src/lib/usage-format.ts` `plPlural`
- `deploy/ops/ad-ops-root` `cmd_runs`; `deploy/ops/ad-ops.test.ts` (runs cases); `deploy/README.md` § 15, § 16
- `tests/e2e/portal-boundary.anon.spec.ts`, `tests/e2e/support/test.ts`, `playwright.config.ts` webServer env

## Architecture Insights

- The portal's observability is one stderr journal with fixed words; the client channel is just another `portal:` head,
  so it inherits `portalLog` dedup and `cmd_runs` filtering instead of adding a tracker.
- Trust is decided at the edge already (proxy + route session check); the landing's privacy rule is met by the route
  never opening a store for a cookie-less caller, not by import rules — the import test protects the landing page's own
  graph, which the design leaves untouched.
- Client-safe pure code goes to `src/lib/` (tested in Vitest, importable by both client leaves and `src/core`), which is
  where the word lists, `routePattern`, the reporter and `guardAction` belong.
- Server Action results are values by design (FR-015 operations return result objects); this change extends the same
  rule to transport failures: `guardAction` turns a throw into a value at the client edge.

## Historical Context (from prior changes)

- `context/archive/2026-11-15-portal-audit-fixes/follow-ups/review-fixes.md` F5 (`cmd_runs` heads) — closed earlier;
  F6 (`onRequestError` once per digest) — still a record only; the client channel uses the 60 s line dedup, so a recurring
  crash keeps leaving one line per minute (does not hide it). Supported as described in `change.md`.
- `context/archive/2026-11-16-chat-share-obs-fixes/` — refused-request `dedup: false` follow-up (not repeated here);
  share E2E flake follow-up fires (see § 7).
- `context/archive/2026-11-22-signal-portal-settings/follow-ups/review-fixes.md` item 2 — fires; „logEvent dedup” part
  contradicted by the code now (`logEvent` already `dedup: false`), `not_listed` revalidate part supported; item 6 not
  fired.
- `context/archive/2026-11-13-item-browse-and-page` follow-up 9 („Wyloguj” on narrow screens) — superseded by the Signal
  shell per `AGENTS.md` (below 800 px a top bar); not re-verified visually in this step (no server allowed); plan records
  it closed by reference or carries it.
- Audit 2026-11-18 OB-174 (preview stream flattening) — covered by the shared stream helper.

## Related Research

- Audit report `context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md` (§ 5, § 6).
- Audit report `context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md` (OB-216).

## Proposed phase cut (for `/10x-plan`)

| # | Phase | Driver | Touches UI / routes | E2E |
|---|---|---|---|---|
| 1 | Client error channel: `src/lib/client-error.ts` (words, `routePattern`, reporter), `src/core/portal/client-error.ts` (validate, limiter, line), `src/app/api/client-error/route.ts`, proxy `POST` opening, `deploy/ops/ad-ops-root` `cmd_runs` word + `ad-ops.test.ts`, runbook § 16 / AGENTS.md words | `tdd` | route + proxy: yes | `portal-boundary.anon.spec.ts` (+ a case: logged-out `POST /api/client-error` 204, GET 401) — Full e2e yes |
| 2 | Truthful error pages + `src/instrumentation-client.ts`: copy, „Kod błędu”, report call, accepted sentence | `impl` then `e2e` (forced client crash, window error) | yes | new spec; Full e2e yes |
| 3 | `guardAction` + skew prompt in the `useActionState` forms, `ThreadPicker.run`, `ManualRun.start`, `ConfirmDelete`/`RemoveSource` contract | `tdd` (wrapper, mapping) then `e2e` (stale action id keeps the prompt draft) | yes | `settings`, `signal-portal-settings`, `portal-sources`, `manual-run`; new skew spec; Full e2e yes |
| 4 | Stream helper: `takeFrames` bad count, `runStream` for chat/share/preview, `http_<n>`/`bad_frame`/`client` reasons reported | `tdd` | yes (chat, share, preview panes) | `item-chat`, `team-summary-share` (flake note), `settings`; Full e2e yes |
| 5 | Local fixes OB-225, OB-228 (+ follow-up 2 revalidate), OB-229 (+ OB-216 2026-11-18), OB-231 | `tdd` | yes (dashboard sentence, settings copy) | `run-and-source-status`, `settings`, `portal-sources`; Full e2e yes |

## Open Questions

- Forced-crash mechanism for the E2E (init-script sabotage vs. an E2E-gated trigger): plan picks; the gating rule of
  `fakeAccepted` is the precedent if product code is added.
- Login forms under `guardAction`: default include; plan confirms against `portal-boundary.anon.spec.ts` texts.
- Cap numbers (20/60 per 10 min) are a proposal, not derived from data.
- `[human]` row: the DESIGN-GAP copy (error page sentence, „Kod błędu”, accepted sentence, skew prompt, ThreadPicker
  transport sentence, dashboard invalid count).

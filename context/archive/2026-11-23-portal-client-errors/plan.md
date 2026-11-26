# portal-client-errors Implementation Plan

## Overview

Close the client-side blind spot of the portal found by the 2026-11-23 observability audit (PR #106, run
`2026-11-22-signal`), scope fixed by the run contract of `2026-11-23-audit-fixes` (owner request 2026-11-23 „jedź z
poprawkami audytu”). Audit ids below are from the 2026-11-23 report unless dated otherwise.

- **OB-210 (critical)** — the browser has no error channel, and the error pages claim „Błąd został zapisany w dzienniku
  serwera” although nothing was written for a client crash.
- **OB-220** — the error pages hide the server `digest` that the `request_error` line carries.
- **OB-211 (high)** — a Server Action from a tab opened before an automatic deploy fails invisibly (Next only
  `console.warn`s), the form falls into `error.tsx` and the prompt draft is lost; „Usuń” shows English Next text.
- **OB-221, OB-222, OB-223, OB-227** — unguarded `ThreadPicker` `run` / `ManualRun` `start`, stream hooks that flatten
  every HTTP status to `error` and skip malformed frames silently, `ConfirmDelete` showing a raw `e.message`.
- **OB-225, OB-228, OB-229 (+ OB-216 2026-11-18), OB-231** — local portal fixes: the unread `counts.invalid`, the wrong
  `source_remove` word, the bare settings catches, the warning-tone fallback and „…adresów: .”.

Binding privacy rule: a client report carries fixed words only (kind, route pattern, error name, digest, caller, stream
reason), never a message, URL, query string, address or user text; the public landing may reach the channel only
rate-limited and the route opens no database for a cookie-less caller; `src/app/landing/landing-imports.test.ts` stays
green without an edit.

## Current State Analysis

All claims come from `research.md` (installed Next 16.4.6 source) and were spot-checked in this step.

- `src/app/error.tsx` `ErrorPage({ retry })` and `src/app/global-error.tsx` `GlobalError` render „Portal nie mógł
  wyświetlić tej strony. Błąd został zapisany w dzienniku serwera.”; `error` is unused; the header comment says „The
  message and digest are never rendered” (DESIGN-GAP 8). No nested `error.tsx` exists, so `/landing` is under the root
  boundary.
- Next hard-wires React's root callbacks (`client/app-index.js` `reactRootOptions`): errors caught by OUR boundaries go
  only to `console.error` (`error-boundary-callbacks.js` `onCaughtError`); uncaught and recoverable errors go to
  `window.reportError`. So the boundaries must report themselves and `src/instrumentation-client.ts` (file convention,
  runs before hydration on every App Router page, landing included) catches the rest — no double report.
- `unstable_isUnrecognizedActionError` is exported from `next/navigation`; the server answers an unknown action id with
  409 + `x-nextjs-action-not-found: 1` (`action-handler.js` `handleUnrecognizedAction`), the client throws
  `UnrecognizedActionError`.
- `src/proxy.ts` `proxy`: a logged-out `/api*` request gets an empty 401; `OPEN_PATHS` lists the login pair and the two
  health paths; there is no unit test of the proxy, decisions live in `src/core/portal/gate.ts` (`landingRewrite`).
  `src/core/portal/login.ts` `hasSession` returns before `open()` on an empty token.
- `src/core/portal/log.ts` `portalLog` dedups on the whole line for `WINDOW_MS` 60 s (`SEEN_MAX` 256); `NAME` is the
  error-name pattern; `src/core/portal/request-error.ts` `DIGEST` (`^[A-Za-z0-9]{1,32}$`, `NEXT_` skipped) is the digest
  rule. No in-memory rate limiter exists.
- `useActionState` sites: `settings/filters-form.tsx`, `model-form.tsx`, `pool-form.tsx`, `prompt-editor.tsx`,
  `version-list.tsx`, `recipients-form.tsx`, `sources/add-source-form.tsx`, `login/login-form.tsx`,
  `login/verify/confirm-form.tsx`. Direct awaits without a catch: `items/[id]/chat/thread-picker.tsx` `run`,
  `dashboard/manual-run.tsx` `start`. `src/components/reading-desk/confirm-delete.tsx` `onClick` shows `e.message`; its
  only caller `src/app/sources/remove-source.tsx` throws `new Error("")`.
- The three stream hooks (`items/[id]/chat/use-chat-stream.ts`, `items/[id]/share/use-share-stream.ts`,
  `settings/use-preview-stream.ts`) are one skeleton over `items/[id]/chat/sse-frames.ts` `takeFrames` (which skips a
  malformed frame silently); `!res.ok || !res.body` → `end = "error"` with `reason` null; bare `catch` → `interrupted`.
  No tests exist for the hooks or `takeFrames`.
- `src/core/status/dashboard.ts` `readEngineStatus` sets `counts.invalid`, nothing renders it;
  `src/app/sources/actions.ts` `removeSourceAction` logs `result=failed` where `addSourceAction` logs `unavailable`;
  `src/app/settings/settings-props.ts` `recipientsView` and `poolView` have bare catches; `src/app/settings/copy.ts`
  `formText` / `testMailText` fall back to the `failed` sentence and join an empty `rejected` list.
- `deploy/ops/ad-ops-root` `cmd_runs` keeps only listed `portal:` heads; `client_error` is not one.

## Desired End State

- A render crash anywhere in the portal shows „Coś poszło nie tak” with the description „Portal nie mógł wyświetlić tej
  strony. Spróbuj ponownie albo odśwież stronę.”, a „Kod błędu: <digest>” line for a server error (the same value as the
  log's `digest=`), no code line for a client error, and „Zgłoszenie trafiło do dziennika serwera.” only after
  `/api/client-error` answered 2xx.
- The journal gets `portal: client_error kind=<k> route=<pattern> name=<Name> digest=<d|none> caller=<owner|anon>[
  reason=<r>]` for boundary, global, window, rejection, action and stream failures; `portal: client_error=capped
  caller=<c>` once per window when a cap is spent; `ssh ad-ops runs` shows both after the reinstall of `deploy/`.
- A stale Server Action shows „Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.” with „Odśwież”, the form
  (and the typed prompt draft) stays on screen, and a `kind=action_skew` report is sent; any other action throw is a
  value (`kind=action_reject`), never a jump into `error.tsx`.
- `ThreadPicker` and „Ręczny przebieg” show a fixed sentence on a failed action; `ConfirmDelete` shows only sentences its
  caller built on purpose; the stream hooks report `reason=http_<n>`, `bad_frame` or `client` while keeping the existing
  visible copy.
- Przegląd says „<n> streszczeń nie da się odczytać” (Polish plural) when `counts.invalid > 0`; removing a source with no
  engine root logs `result=unavailable`; both settings catches log a line with ` | <Name CODE>`; every core result word
  has its own settings sentence and an unknown word gets a neutral one.

### Key Discoveries:

- Caught-by-our-boundary errors never reach `window` in production → `useErrorReport` in the pages, not a global hook.
- `hasSession` makes no database open for an empty token, so a cookie-less landing report opens nothing.
- `src/core` already imports client-safe `src/lib` (`status/format.ts` → `lib/warsaw-clock`), so the fixed word lists
  live once in `src/lib/client-error.ts` and the core validator imports them.
- Passing a client wrapper to `useActionState` drops only the no-JS submit, which the controlled forms never had.
- Earlier CI log (`scripts/ci-local.sh --log 4d3af82bc7a6ec9e2aa89d042b4f5db465f1f5c2 ops-check`) prints
  `::: shellcheck (21 files)` and ends `ALL PASSED` — the lines the `(CI at ship)` row looks for.

## What We're NOT Doing

- Deferred by the run contract (recorded in `change.md`): OB-212..OB-219 (landing gates, incl. a `landing/error.tsx`),
  OB-224, OB-226, OB-230. The new error copy keeps the „Przegląd” link as is (OB-212 loop stays).
- No change to the landing's module graph: no reporter import in `src/app/landing/**`; the landing is covered by the root
  `error.tsx` and `src/instrumentation-client.ts` only.
- No persisted rate limit, no migration on any track, no new store file; caps are process memory, reset by a restart.
- No message, stack, URL, query, user agent or address in any report or line; no `sessionStorage` stash of a draft (a
  reload after the skew prompt still loses an unsaved draft — the prompt keeps it until then).
- No fix of the known `team-summary-share.spec.ts` clipboard flake (follow-up `2026-11-16-chat-share-obs-fixes` fires
  because Phase 4 edits `use-share-stream.ts`: rerun once, not fixed).
- No extraction of the three routes' `readBoundedBody`; the new route copies the pattern.
- No `src/core/status/sources.ts` YAML mapping cleanup (follow-up `2026-11-22-signal-portal-settings` item 2, that part).
- No E2E of `global-error.tsx` (it needs a root-layout crash); it shares the reporting component with `error.tsx`.
- Follow-up dispositions (plan review F6), written by Phase 5 into `follow-ups/review-fixes.md` of this change:
  `2026-11-22-signal-portal-settings` item 2 — `not_listed` revalidate done here; the „`logEvent` dedup” part is closed
  as intended (`dedup: false` keeps one line per owner click, the same rule as the other action lines); the
  `src/core/status/sources.ts` YAML mapping part re-armed with its trigger. `2026-11-13-item-browse-and-page` 9
  („Wyloguj” on narrow screens) — checked by the ~400 px Przegląd screenshot of row 5.5 (top bar), closed there or
  re-armed. `2026-11-16-chat-share-obs-fixes` deferred table — OB-145 (2026-11-16, „zapisany w dzienniku”) is the same
  defect as OB-210 and closes here; OB-119 (2026-11-16) is already met (`run_active=` is in `cmd_runs`); OB-142
  (2026-11-16) `previewAction` `.catch` exists and only gains the report (F5); the rest stay deferred.
  `2026-11-15-portal-audit-fixes` F6 stays a record. `2026-11-17-audit-fixes-ob158` #4 belongs to
  `fix:engine-store-faults`.

## Implementation Approach

Six phases, each green on its own. Phase 1 builds the channel end to end (words, validator, limiter, route, proxy
opening, the `cmd_runs` word) so every later phase has somewhere to report. Phase 2 makes the error pages truthful and
adds the window hook plus an E2E-only crash probe that later specs drive. Phase 3 turns action throws into values
(`guardAction`) and fixes the client catches. Phase 4 is the one stream helper. Phase 5 is the local fixes plus the seam
sweep. Phase 6 is the browser proof of the new journeys, built on Phases 1–4.

Rollback safety: image-only except the `cmd_runs` word. The previous image has no `/api/client-error`; a stale client
posting there gets 404/401 and the reporter swallows it (the accepted sentence then stays hidden — truthful). The old
`ad-ops-root` drops `client_error` lines from `ssh ad-ops runs` only (journald keeps them) until the reinstall.

## Critical Implementation Details

- **One source of fixed words.** `src/lib/client-error.ts` exports `CLIENT_ERROR_KINDS`, `ROUTE_PATTERNS`,
  `STREAM_REASONS`, `routePattern(pathname)`, `errorName(value)` and `errorDigest(value)`; the core validator re-checks
  every field against the same lists and patterns (`NAME` of `portal/log.ts`, `DIGEST` of `request-error.ts` — move
  `DIGEST`/`NAME` into the lib module and import them back, or import them into the lib; one definition each). The
  error page's „Kod błędu” uses `errorDigest`, so the page shows exactly what `logRequestError` logs.
- **Caller class in the route, not the proxy.** `readSessionCookie()` + `hasSession(process.env, value)` as
  `src/app/api/manual-run/route.ts`; no cookie → `anon` and no store open. The proxy only lets `POST
  /api/client-error` through for a logged-out caller (`clientErrorOpen(pathname, method)` in `gate.ts`); every other
  method keeps the 401.
- **Two dedup layers that must not hide a recurring crash completely.** Client: per page load, same
  `kind|name|digest|route|reason` once, at most 10 sends per load. Server: `portalLog` default dedup (one identical line
  per 60 s). Caps: `anon` 20 and `owner` 60 accepted reports per fixed 10-minute window per process; past the cap 429
  and one `client_error=capped caller=<c>` line per window (default dedup, never `dedup: false`).
- **E2E crash probe is inert in production.** `crashAccepted(env)` in `src/core/portal/e2e-crash.ts` follows
  `fakeAccepted` (`src/core/chat/query-source.ts`) exactly, with its own flag: `AI_DIGEST_E2E_CRASH=1`,
  `AI_DIGEST_E2E_DIR` set, engine root strictly inside it (factor the shared directory rule into one helper rather than
  copying it). Only then a request header `x-ai-digest-e2e-crash: server|client` matters: `server` throws in the
  server component (a digest), `client` mounts a client leaf that throws during render after mount (no digest). The flag
  is set only in `playwright.config.ts` webServer env, never in `portal.env`, the image or `.env.example`. The probe is
  its own async server component that reads `headers()` and sits inside its own `<Suspense fallback={null}>` in both
  pages (plan review F3): `src/app/login/page.tsx` has no `connection()`/`requireSession` and its shell is
  prerendered, so a bare `headers()` there would break the Cache Components build; on the dashboard it sits after
  `requireSession` in the owner branch. The decision is one pure function `crashMode(env, headerValue): "server" |
  "client" | null` that returns null unless `crashAccepted(env)` holds — the component only switches on its result.
- **`guardAction` rethrows Next's control flow with the public `unstable_rethrow`** (`next/navigation`; browser build
  `next/dist/client/components/unstable-rethrow.browser.js`: `isNextRouterError` or a CSR bailout, also through
  `cause`), called first in every catch (plan review F1). It matters: `confirmLogin` ends in `redirect()`, and the
  client rejects the action promise with that redirect error (`server-action-reducer.js`: „the action promise will be
  rejected with a redirect”), so swallowing it would break the login confirm.
- **`guardAction` keeps the state type.** `guardAction(action, onFail)` returns `(prev, formData) => Promise<State>`;
  `onFail("skew" | "failed")` returns a value of the form's own state type, so every `useActionState` call keeps its
  generic and existing success/refusal rendering.

## Phase 1: Client error channel (OB-210 server side)

Driver: tdd
Driver why: the word builder, validator, limiter, route and gate decision are absent and each has a failing Vitest row first.
Full e2e in phase gate: yes

### Overview

The fixed-word contract, the in-process limiter, `POST /api/client-error`, the proxy opening and the `cmd_runs` word.

### Changes Required:

#### 1. Client-safe word module and reporter

**File**: `src/lib/client-error.ts` (+ `src/lib/client-error.test.ts`)

**Intent**: One definition of the words a report may carry and one client sender that never throws.

**Contract**: kinds `boundary | global | window_error | unhandled_rejection | action_skew | action_reject | stream`;
route patterns `/`, `/login`, `/login/verify`, `/items`, `/items/[id]`, `/items/[id]/share`, `/sources`, `/settings`,
else `other` (`routePattern(location.pathname)`, never the query); stream reasons `http_<3 digits>`, `bad_frame`,
`client`; `errorName` → `NAME` match, `NonError` for a non-`Error`, else `Error`; `errorDigest` → `DIGEST` match and not
`NEXT_`, else `none`. `reportClientError({ kind, error?, reason?, digest? }): Promise<boolean>` posts JSON
`{ kind, route, name, digest, reason? }` with `keepalive: true`, per-load dedup and the 10-send cap, resolves `true` on
2xx only, never rejects. No `src/core` import.

#### 2. Core validator, limiter and line

**File**: `src/core/portal/client-error.ts` (+ test)

**Intent**: Turn an untrusted body into one fixed-word line or a refusal.

**Contract**: `acceptClientError(body: unknown, caller: "owner" | "anon", deps?: { now, log })` →
`{ status: 204 | 400 | 429 }`; unknown fields ignored; any field outside its list/pattern → 400 with one
`client_error=refused reason=bad_request cause=bad_body caller=<c>` line; accepted → `portalLog("client_error kind=…
route=… name=… digest=… caller=…[ reason=…]")`; limiter: fixed 10-minute windows, `anon` 20 / `owner` 60, injected
`now`, `resetClientErrorLimits()` for tests; 429 logs `client_error=capped caller=<c>`.

#### 3. Route

**File**: `src/app/api/client-error/route.ts` (+ `route.test.ts`)

**Intent**: The HTTP edge of the channel.

**Contract**: `POST` only; JSON content type or 415; body cap 1 KiB (`content-length` then counted bytes) or 413;
invalid JSON → 400 — all four checks before the session read (plan review F8); caller from `readSessionCookie` +
`hasSession`; response bodies empty; `Cache-Control: no-store`.
A cookie-less request makes no database open (test with an injected opener that throws if called).

#### 4. Proxy opening

**File**: `src/core/portal/gate.ts` (`clientErrorOpen`, + test), `src/proxy.ts` (header comment and one call)

**Intent**: A logged-out page (landing, login) can report; nothing else opens.

**Contract**: `clientErrorOpen(pathname, method)` is true only for exactly `/api/client-error` and `POST`; the proxy
passes such a request before the `/api*` 401; GET/HEAD and any other path keep today's answers.

#### 5. Journal view word

**File**: `deploy/ops/ad-ops-root` `cmd_runs`, `deploy/ops/ad-ops.test.ts`

**Intent**: `ssh ad-ops runs` shows the new lines after the reinstall.

**Contract**: `client_error` joins the `portal: (…)` head alternation (covers `client_error kind=` and
`client_error=capped|refused`); the existing tail rule still cuts anything after ` | ` but `Name[ CODE]`. Test: one
allowed line kept verbatim, one with free text after ` | ` cut.

### Success Criteria:

#### Automated Verification:

- New rows (word lists, routePattern drops the query, errorName/errorDigest, validator refusals, caps 20/60 per window with a window roll, capped line once, route 204/400/413/415/405, cookie-less no store open, clientErrorOpen, cmd_runs keep and cut) written first, seen red, green after
- Privacy rows: a body with `message`, `url`, `stack` or an e-mail-shaped `name` never puts that text in a line (planted strings absent from every logged line)
- Deliberate breaks, each red then restored: (a) accept any `route` string → the planted-path row red; (b) drop the anon cap → the 21st-report row red; (c) let GET through in `clientErrorOpen` → its row red; (d) remove `client_error` from `cmd_runs` → the keep row red. Meta-check: (a) runs the real validator over the real lists, so it proves the lists bind, not a stub; (d) runs the real script through the stubbed `journalctl`, so it proves the filter, not the stub
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E (proxy changed) = baseline green; ports 3100/3102/3103 free after

#### Manual Verification:

- [reviewer] No field of the body reaches a line unless it matched a fixed list or pattern; the route opens no store for a cookie-less caller; dedup is never switched off
- [reviewer] (CI at ship) ci-local ops-check log shows `::: shellcheck (21 files)` with no SC finding for `deploy/ops/ad-ops-root` and ends `ALL PASSED`

**Implementation Note**: phase commit only on the local gate (contract § Verification). Rollback: an old image answers
404/401 to the route; an old `ad-ops-root` drops the line from the view only.

---

## Phase 2: Truthful error pages, window hook and the E2E crash probe (OB-210 client side, OB-220)

Driver: impl
Driver why: page copy and a reporting effect whose proof is rendered UI; the only pure parts (`errorDigest`, `crashAccepted`) get rows, the journey is Phase 6.
Full e2e in phase gate: yes

### Overview

Both boundaries report themselves and tell the truth; `instrumentation-client.ts` reports window errors and
rejections; an inert-by-default probe lets the E2E force a server and a client crash.

### Changes Required:

#### 1. Shared error view

**File**: `src/components/reading-desk/error-view.tsx` (new client component), `src/app/error.tsx`,
`src/app/global-error.tsx`

**Intent**: One truthful card for both boundaries.

**Contract**: `ErrorView({ error, kind: "boundary" | "global", retry, homeLink })`: reports once in `useEffect`
(`reportClientError({ kind, error, digest: errorDigest(error) })`), keeps the title „Coś poszło nie tak” and both
buttons, description „Portal nie mógł wyświetlić tej strony. Spróbuj ponownie albo odśwież stronę.”, line „Kod błędu:
<digest>” only when `errorDigest(error) !== "none"`, line „Zgłoszenie trafiło do dziennika serwera.” only after the
report resolved `true`. `error.tsx` passes `next/link` „Przegląd”, `global-error.tsx` keeps its plain `<a href="/">`.
Header comments: DESIGN-GAP 8 extended with the new sentences (`DESIGN-GAP` beside each); the false „never rendered”
sentence removed. Tokens only (`ui-literals` holds).

#### 2. Window hook

**File**: `src/instrumentation-client.ts` (new)

**Intent**: Uncaught and recoverable errors, event-handler throws and unhandled rejections reach the channel.

**Contract**: synchronous top-level `addEventListener("error")` → `kind=window_error`, `("unhandledrejection")` →
`kind=unhandled_rejection`, both through `reportClientError` with the event's error/reason (name only); an `error`
event whose `error` is null (ResizeObserver notice, cross-origin „Script error.”) is skipped (plan review F7); no import of
`src/core` and nothing that slows hydration.

#### 3. E2E crash probe

**File**: `src/core/portal/e2e-crash.ts` (`crashAccepted`, + test), `src/components/reading-desk/e2e-crash.tsx`
(server `E2eCrashProbe` + client leaf), mounted in the signed-in dashboard page (`src/app/page.tsx`, owner branch) and
`src/app/login/page.tsx`; `playwright.config.ts` webServer env gains `AI_DIGEST_E2E_CRASH: "1"`; the shared directory
rule factored out of `src/core/chat/query-source.ts` `fakeAccepted`

**Intent**: Specs can force both error kinds without shipping a crash switch.

**Contract**: see Critical Implementation Details. `crashAccepted` false whenever the flag is absent, `AI_DIGEST_E2E_DIR`
is empty or relative, or the engine root is outside it; `fakeAccepted` behaviour byte-identical (existing rows
untouched). The probe renders nothing when not accepted or when the header is absent/unknown.

### Success Criteria:

#### Automated Verification:

- New rows for `crashAccepted` (flag absent, dir empty/relative, root outside, root inside) and for the shared directory rule; existing `fakeAccepted` rows green unchanged
- Inertness rows (plan review F2): `crashMode(env, "server")` and `crashMode(env, "client")` are null for each env without `crashAccepted` (flag absent, flag `0`, dir missing, root outside) — the header alone does nothing; and a scan row: `AI_DIGEST_E2E_CRASH` appears in no file under `deploy/`, nor in `Dockerfile`, `.env.example`, `scripts/image-smoke.sh` (the portal-flags assertion in `deploy/systemd/ai-digest-run.test.ts` that already excludes `AI_DIGEST_CHAT_FAKE|AI_DIGEST_E2E_DIR` gains the new name)
- `grep -rn "zapisany w dzienniku" src/` finds nothing; `landing-imports.test.ts` and `ui-literals.test.ts` green without an edit
- Deliberate breaks, each red then restored: (a) `crashAccepted` ignores the directory rule → the root-outside row red; (b) show the code line for `digest=none` → the `errorDigest` none row red; (c) `crashMode` honours the header without `crashAccepted` → an inertness row red. Meta-check: (a) exercises the shared helper both guards call, so it proves the factored rule, not a copy
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E = baseline green; ports free after

#### Manual Verification:

- [reviewer] The probe is reachable only through `crashAccepted`; `AI_DIGEST_E2E_CRASH` appears in `playwright.config.ts` and tests only (not `deploy/`, `Dockerfile`, `.env.example`, `portal.env` docs)
- [visual] Screenshots desktop 1280 and ~400 px, light and dark: the error page for a server error (with „Kod błędu”), for a client error (no code line, with „Zgłoszenie trafiło do dziennika serwera.”), and the error page reached logged out on `/login` (the landing's boundary state)
- [human] Owner accepts the DESIGN-GAP wording: „Portal nie mógł wyświetlić tej strony. Spróbuj ponownie albo odśwież stronę.”, „Kod błędu: <kod>”, „Zgłoszenie trafiło do dziennika serwera.”

**Implementation Note**: phase commit only on the local gate. Rollback: image-only.

---

## Phase 3: Action guard, version skew and client catches (OB-211, OB-221, OB-227)

Driver: tdd
Driver why: `guardAction` and the `ConfirmDelete` contract are absent and their mapping (skew vs reject, fixed sentence) leads with failing rows.
Full e2e in phase gate: yes

### Overview

Every Server Action call on the client turns a throw into a value and a report; the skew prompt keeps the form.

### Changes Required:

#### 1. `guardAction`

**File**: `src/lib/guard-action.ts` (+ test), `src/components/ui/stale-page-notice.tsx` (new, the prompt)

**Intent**: One wrapper for every action call site.

**Contract**: see Critical Implementation Details; `unstable_isUnrecognizedActionError(e)` (from `next/navigation`) →
report `kind=action_skew`, `onFail("skew")`; any other throw → `kind=action_reject`, `onFail("failed")`; a redirect or
notFound thrown by Next is rethrown untouched through `unstable_rethrow` (see Critical Implementation Details). Also `callGuarded(fn)` for direct awaits →
`{ ok: true, value } | { ok: false, kind: "skew" | "failed" }`. `StalePageNotice`: „Portal został zaktualizowany.
Odśwież stronę, żeby kontynuować.” + `Button` „Odśwież” (`window.location.reload()`), `role="alert"`, DESIGN-GAP comment.

#### 2. Forms

**File**: `src/app/settings/{filters-form,model-form,pool-form,prompt-editor,version-list,recipients-form}.tsx`,
`src/app/sources/add-source-form.tsx`, `src/app/login/login-form.tsx`, `src/app/login/verify/confirm-form.tsx`

**Intent**: A stale action shows the prompt in place of the form's status line; the form and the draft stay mounted.

**Contract**: each `useActionState(guardAction(action, onFail), …)`; `skew` renders `StalePageNotice`, `failed` renders
the form's existing generic failure sentence (`FORM_TEXT.failed`, `CODE` of `sources/messages.ts`, login's existing
error copy). Existing success/refusal texts, roles and labels unchanged (E2E selectors hold).

#### 3. Direct call sites

**File**: `src/app/items/[id]/chat/thread-picker.tsx` `run`, `src/app/dashboard/manual-run.tsx` `start`,
`src/components/reading-desk/confirm-delete.tsx`, `src/app/sources/remove-source.tsx`

**Intent**: No awaited action can throw into the boundary or show raw text.

**Contract**: `run` through `callGuarded`: `skew` → `StalePageNotice`, `failed` → new DESIGN-GAP sentence „Nie udało się
zapisać zmiany. Spróbuj ponownie.”. `start`: `skew` → prompt, `failed` → `REQUEST_REFUSAL_COPY.io` in the existing
`refusal` state. `ConfirmDelete` `onConfirm(): Promise<string | null>` (null done, string = caller's sentence); a throw →
fixed „Nie udało się usunąć. Spróbuj ponownie.” and an `action_reject` report (skew → the prompt inside the dialog);
`RemoveSource` returns `CODE` sentences instead of throwing and does not catch: `ConfirmDelete` itself runs
`callGuarded(onConfirm)`, so a skew or transport throw is classified in one place (plan review F9).
`src/app/items/[id]/share/share-composer.tsx`: its three existing catches (preview, autosave, `send`) keep their copy and
additionally call `reportActionFailure(e)` (exported by `guard-action.ts`: `unstable_rethrow`, then one `action_skew` or
`action_reject` report) — a stale share tab otherwise fails silently forever (plan review F5).

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: `guardAction` with an `UnrecognizedActionError`-shaped throw → `skew` + one `action_skew` report; plain throw → `failed` + `action_reject`; a Next redirect error (built with the installed `redirect` error shape) rethrown, also when wrapped as `cause`; `reportActionFailure` reports and rethrows control flow; `callGuarded` both arms; `ConfirmDelete` mapping helper (pure) never returns an `e.message`
- Every `useActionState` site wrapped: a Vitest scan (like `settings-imports.test.ts`) fails on an unwrapped call in `src/app/**` — it must match the generic form `useActionState<…>(` (10 of the 11 calls today) as well as `useActionState(`, and require `guardAction(` as the first argument (plan review F4; `add-source-form.tsx`'s inline async wrapper becomes `guardAction(async (prev, data) => …, onFail)`)
- Deliberate breaks, each red then restored: (a) treat every throw as `skew` → the plain-throw row red; (b) unwrap `prompt-editor.tsx` → the scan row red; (c) `ConfirmDelete` shows `e.message` again → its row red. Meta-check: (a) uses Next's real `UnrecognizedActionError` class (imported from the installed package path) so the row proves the detector, not a lookalike
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E = baseline green (settings, signal-portal-settings, portal-sources, manual-run, portal-boundary, item-chat unchanged); ports free after

#### Manual Verification:

- [visual] Screenshots desktop 1280 and ~400 px, light and dark: the refresh prompt on `/settings` (prompt editor with the draft still in it) and in the „Usuń” dialog on `/sources`
- [human] Owner accepts the DESIGN-GAP wording: „Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.” + „Odśwież”, and „Nie udało się zapisać zmiany. Spróbuj ponownie.” (wątki czatu)
- [reviewer] No call site of a Server Action in `src/app/**` or `src/components/**` awaits it outside `guardAction`/`callGuarded` (except `stopTurnAction` in the stream hooks, already caught, `share-composer.tsx`, whose catches report through `reportActionFailure`, and the `logout` form, a Known risk)

**Implementation Note**: phase commit only on the local gate. Rollback: image-only.

---

## Phase 4: Stream reasons and bad frames (OB-222, OB-223; OB-174 2026-11-18)

Driver: tdd
Driver why: the stream helper and the `takeFrames` bad count do not exist and a fake `fetch`/`ReadableStream` drives them red first.
Full e2e in phase gate: yes

### Overview

One stream runner for chat, share and preview; HTTP status and frame faults become report reasons, visible copy stays.

### Changes Required:

#### 1. Frames and runner

**File**: `src/app/items/[id]/chat/sse-frames.ts` (`takeFrames` gains a `bad` count), `src/app/items/[id]/chat/run-stream.ts`
(new, + tests for both)

**Intent**: One loop instead of three copies.

**Contract**: `runStream({ url, body, signal, onFrame }) → Promise<{ end, reason, until, expired, fault }>`; 401 →
`expired` (callers keep `loginRedirectUrl`); other non-ok or no body → `end: "error"`, `fault: http_<status>`; any
`bad > 0` → `fault: bad_frame` (end unchanged); an unknown `event` name counts as bad; a non-abort throw in the loop →
`end: "interrupted"`, `fault: client`; an abort keeps today's `stopped`. A `fault` is reported once per stream
(`kind=stream reason=<fault>`).

#### 2. Hooks

**File**: `use-chat-stream.ts`, `use-share-stream.ts`, `use-preview-stream.ts`

**Intent**: The three hooks call `runStream` and keep their own frame handling (`onThread`/`question`, `hasRow`,
`result`).

**Contract**: returned states and copy keys unchanged; `stop` unchanged.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: malformed JSON frame counted; unknown event counted; 502 → `error` + `http_502` report; 401 → expired, no report; abort → `stopped`, no report; throw in `onFrame` → `interrupted` + `client` report; one report per stream
- Existing `status-copy.test.ts` (chat, share) and `copy.test.ts` rows green unchanged
- Deliberate breaks, each red then restored: (a) skip bad frames silently again → the malformed-frame row red; (b) report on a 401 → its row red; (c) report per bad frame → the once-per-stream row red. Meta-check: the fake stream feeds real bytes through the real `takeFrames`, so (a) proves the parser count, not the mock
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E = baseline green (item-chat, team-summary-share — one rerun allowed for the known clipboard flake —, settings preview); ports free after

#### Manual Verification:

- [reviewer] The three hooks share `runStream`; no copy of the fetch/read loop remains in them; no frame content or HTTP body reaches a report

**Implementation Note**: phase commit only on the local gate. Rollback: image-only.

---

## Phase 5: Local portal fixes and the seam sweep (OB-225, OB-228, OB-229 + OB-216 2026-11-18, OB-231)

Driver: tdd
Driver why: each fix is a missing line or sentence with an existing test home where a failing row comes first.
Full e2e in phase gate: yes

### Overview

The four local fixes, then the sweep of docs, comments and duplicates for the whole change.

### Changes Required:

#### 1. Dashboard invalid count (OB-225)

**File**: `src/app/dashboard/queue-sentences.tsx` (+ test of a pure sentence helper)

**Contract**: `invalid > 0` → „<n> streszczenie|streszczenia|streszczeń nie da się odczytać” via `plPlural`
(`src/lib/usage-format.ts`), DESIGN-GAP comment; nothing at 0.

#### 2. Source remove word (OB-228, follow-up `2026-11-22-signal-portal-settings` item 2)

**File**: `src/app/sources/actions.ts` `removeSourceAction` (+ `actions.test.ts`)

**Contract**: missing engine root → `source_remove result=unavailable kind=unknown` like `addSourceAction`;
`revalidateSources()` also on `not_listed` (the list was stale); `logEvent` keeps `dedup: false` (follow-up item 2's
dedup part closed as intended, see What We're NOT Doing). Also writes `follow-ups/review-fixes.md` of this change with
the follow-up dispositions listed there, each with a `Trigger:` line.

#### 3. Settings catches (OB-229, OB-216 2026-11-18)

**File**: `src/app/settings/settings-props.ts` `recipientsView`, `poolView` (+ `settings-props.test.ts`)

**Contract**: recipients throw → `portalLog("settings_db=recipients", { error: e }, log)`; pool throw →
`settings_db=error` with the error (`poolView` gains the `log` dependency); usage `today` fault (not ok, not `none`, or
a throw) → `usage_db=error` with the error, as `src/app/items/[id]/chat-props.ts`. Views unchanged („Niedostępne”).

#### 4. Settings copy (OB-231)

**File**: `src/app/settings/copy.ts` `formText`, `testMailText` (+ `copy.test.ts`)

**Contract**: unknown word → a neutral sentence in the info tone (reuse an existing neutral sentence of `copy.ts` if one
fits; else DESIGN-GAP „Nie udało się ustalić wyniku. Odśwież stronę, żeby sprawdzić stan.”); `partial` with an empty
list drops „: ”; a test enumerates the core result words (`SettingsResult` reasons, `setFilters`, recipients parser,
`TestMailResult` statuses) and asserts each has its own sentence.

#### 5. Seam sweep

**File**: `AGENTS.md` (proxy sentence „every path except …”, the `ssh ad-ops runs` word list gains `client_error`, a
line for `/api/client-error`, `src/instrumentation-client.ts`, `guardAction`, the error view and the crash probe),
`deploy/README.md` § 16 portal word list (and the § 15 reinstall note naming `client_error`), `src/proxy.ts` header,
the error pages' comments, duplicated helpers (`DIGEST`/`NAME` single definition, the shared E2E directory rule, no
second `routePattern`), stale comments in the edited hooks and forms

**Contract**: every name in the docs matches the code; no duplicate definition left.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: invalid sentence 1/2/5/0; remove unavailable word + not_listed revalidate; three settings log lines with ` | <Name CODE>`; unknown-word neutral sentence; partial empty list; the word-enumeration row
- Deliberate breaks, each red then restored: (a) drop the `recipientsView` log → its row red; (b) give one core word no sentence → the enumeration row red; (c) `plPlural` bypassed with a fixed form → the 2 and 5 rows red. Meta-check: (b) enumerates the words from the core types' exported lists, not a copy in the test, so it fails when the core grows a word
- Seam sweep greps: `grep -rn "DIGEST = \|const NAME = " src/` shows one definition each; `grep -n client_error AGENTS.md deploy/README.md deploy/ops/ad-ops-root` hits all three
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100, full E2E = baseline green (run-and-source-status, settings, portal-sources); ports free after

#### Manual Verification:

- [visual] Screenshots desktop 1280 and ~400 px, light and dark: Przegląd with the unreadable-summaries sentence (a seeded invalid summary in a temporary root); at ~400 px „Wyloguj” is reachable in the top bar (follow-up `2026-11-13-item-browse-and-page` 9)
- [human] Owner accepts the DESIGN-GAP wording „<n> streszczeń nie da się odczytać” (and the neutral settings sentence if a new one was needed)
- [reviewer] Seam sweep: AGENTS.md, runbook § 15/§ 16, the proxy header and the error-page comments match the code; no stale „never rendered” / „zapisany w dzienniku” text; no address or host name in the diff

**Implementation Note**: phase commit only on the local gate. Rollback: image-only.

---

## Phase 6: E2E — client errors, skew and streams in the browser

Driver: e2e
Driver why: the risks cross auth, routing and rendered UI (boundary rendering, proxy opening, action transport, SSE) and the features exist after Phases 1–4.
Full e2e in phase gate: yes

### Overview

One reviewed spec per risk; no test-plan risk id exists for the portal (`test-plan.md` covers phase 1 risks #1–#7), so
titles cite `portal-boundary` / the audit ids, as `portal-boundary.anon.spec.ts` does.

### Changes Required:

#### 1. Specs

**File**: `tests/e2e/client-errors.spec.ts` (owner), `tests/e2e/client-errors.anon.spec.ts` (anon),
`tests/e2e/portal-boundary.anon.spec.ts` (one added test), `tests/e2e/action-skew.spec.ts`

**Intent and contract**:
- OB-210/OB-220 owner: header `x-ai-digest-e2e-crash: server` on `/` → the card with „Kod błędu: <d>”; `client` → no code
  line, a `/api/client-error` request with `kind=boundary digest=none` answered 204, then „Zgłoszenie trafiło do
  dziennika serwera.”; the request body has only the fixed fields.
- OB-210 anon: on `/` (landing) `page.evaluate` a `setTimeout` throw → `kind=window_error route=/` answered 204; the
  crash header on `/login` → the card without navigation.
- portal-boundary: logged-out `POST /api/client-error` valid body 204, `GET` 401, a body with a planted `message` → 204
  and nothing else changes (privacy is proven in Vitest).
- OB-211: on `/settings` type a prompt draft, `page.route` the action POST (request header `next-action`) to 409 with
  `x-nextjs-action-not-found: 1` and `content-type: text/plain` → the prompt shows, the draft is still in the editor, an
  `action_skew` report is sent; same route trick in the „Usuń” dialog → the prompt in the dialog.
- OB-222: `page.route` `/api/items/<id>/chat` → 502 → the existing chat failure sentence and a `kind=stream
  reason=http_502` report.

### Success Criteria:

#### Automated Verification:

- Each new spec green; each committed only after its deliberate break turned it red: (a) the boundary not reporting → the 204 wait times out; (b) `guardAction` unwrapped on the prompt editor → the draft row red; (c) `clientErrorOpen` closed → the anon 204 row red; (d) runner not reporting `http_<n>` → the stream row red. Meta-check: (b) fulfils the real Next skew response shape, so it proves the detector against what the server sends, not a hand-made error
- Full suite = baseline + new tests green (one rerun allowed for the known clipboard flake); ports 3102 and 3103 free after
- Gate: lint, typecheck, Vitest = baseline + delta, build, smoke 3100 green

#### Manual Verification:

- [reviewer] Specs follow `e2e-quality-rules.md`: role/text locators, state waits only, no fixed sleeps, no internet (the `support/test.ts` fixture), the crash header only through the gated probe
- [human] After the verified deploy, reinstall `deploy/` per runbook § 15 (rsync `deploy/` to `/root/ai-digest-deploy/`, then `bash /root/ai-digest-deploy/ops/install-ops.sh`), so `ssh ad-ops runs` shows `client_error` lines
- [human] After the reinstall: one report from a production tab (e.g. a stream stopped by a network drop or a test crash in the browser console) shows as `portal: client_error …` in `ssh ad-ops runs`

**Implementation Note**: phase commit only on the local gate.

---

## Testing Strategy

### Unit Tests:

- Word lists, `routePattern`, `errorName`/`errorDigest`, validator, limiter windows, route statuses, `clientErrorOpen`,
  `crashAccepted`, `guardAction`/`callGuarded`, `ConfirmDelete` mapping, `takeFrames` bad count, `runStream` outcomes,
  invalid sentence, settings log lines, copy enumeration, `cmd_runs` keep/cut.

### Integration Tests:

- Route tests run the real route module with injected session and log; `ad-ops.test.ts` runs the real script.

### Manual Testing Steps:

1. Screenshots per the `[visual]` rows (every state: server error page, client error page, logged-out error page, the
   prompt on `/settings` and in the delete dialog, the unreadable-summaries sentence), desktop and ~400 px.
2. After the deploy and reinstall: `ssh ad-ops runs` shows `client_error` lines.

## Performance Considerations

One small `keepalive` POST per distinct failure (≤10 per page load); the limiter is two counters per process; no store
open for an anonymous report. `instrumentation-client.ts` adds two listeners before hydration and no import of weight.

## Migration Notes

None on any track. `deploy/` reaches the server only through the `[human]` reinstall; the old view ignores the new word.

## References

- Research: `context/changes/portal-client-errors/research.md`
- Change identity and scope: `context/changes/portal-client-errors/change.md`
- Audit: `context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md` (§ 5, § 6); OB-216 in
  `context/audits/observability/2026-11-18_2307-recipients-test-mail-silent-fallback-alarms.md`
- Format examples: `context/archive/2026-11-18-silent-fallback-alarms/plan.md`, `context/archive/2026-11-22-signal-portal-settings/plan.md`
- Precedents: `src/core/chat/query-source.ts` `fakeAccepted`, `src/app/api/manual-run/route.ts`, `src/core/portal/log.ts`
  `portalLog`, `src/core/portal/request-error.ts` `logRequestError`
- No `context/foundation/lessons.md` exists (checked); no lesson applied.

## Open Risks & Assumptions

- (plan review F1, resolved) `guardAction` uses the public `unstable_rethrow` of `next/navigation`; no private check.
- (plan review F3, resolved) the probe sits in its own Suspense boundary in both pages; if the build still rejects it,
  the probe moves, the gate (`crashMode` over `crashAccepted` + header) stays the same.
- (plan review F5) `logout` is a plain `<form action={logout}>` in `app-shell.tsx`, not a `useActionState` site: a
  stale „Wyloguj” falls into `error.tsx` and is reported as `kind=boundary name=UnrecognizedActionError`. Accepted
  (visible, reported, a reload fixes it); wrapping it is a follow-up if such lines show up.
- (plan review F7) `window` `error` events with `event.error === null` (ResizeObserver loop notices, cross-origin
  „Script error.”) would report `name=NonError`; the hook skips an `error` event whose `error` is null, so the channel
  is not filled with browser noise. Revisit if a real crash turns out to arrive that way.
- (plan review F8) the route checks method, content type, size and JSON before reading the session cookie, so a
  junk-cookie flood is refused before `hasSession` opens `portal.db` (the proxy already runs `hasSession` for any
  request with a cookie, so this adds no new exposure, only avoids a second open).
- Process-memory caps reset on a restart (accepted; a restart loop is already alarmed by the portal unit's start limit).
- A visitor can spend the anon cap and silence later anon reports for 10 minutes; the `capped` line still shows it.

## Autonomous decisions

- **Forced crash for E2E: a gated probe (`crashAccepted` + request header `x-ai-digest-e2e-crash: server|client`) in the
  dashboard and login pages.** Rejected: `page.addInitScript` sabotage (no stable browser API called in render, brittle,
  cannot produce a server digest). Why: it mirrors the accepted `fakeAccepted` guard (flag + `AI_DIGEST_E2E_DIR` + root
  inside), is inert in production, and yields both error kinds. Would change: plan review finding the probe reachable
  without the env (then the probe is removed and the client case is proven by `window_error` only).
- **The landing's error state is proven through the root boundary on `/login` (anon) plus a `window_error` from `/`.**
  Rejected: a probe in the landing (breaks `landing-imports.test.ts` and the static landing). Would change: OB-212 adding
  `landing/error.tsx` (then that boundary imports the reporter and the import test gains one allowed path).
- **Login forms get `guardAction`.** Rejected: leaving them for a follow-up. Why: skew after a deploy hits them too, and
  only the failure arm changes, so `portal-boundary.anon.spec.ts` texts hold. Would change: a login spec breaking on the
  wrapper.
- **Caps `anon` 20 / `owner` 60 per fixed 10-minute window per process; client 10 sends per page load.** Rejected:
  persisted counters (a migration for a journal line). Would change: production `capped` lines on a normal day.
- **„Zgłoszenie trafiło do dziennika serwera.” shown only after a 2xx.** Rejected: no confirmation. Would change: owner
  copy decision (`[human]` row 2.7).
- **Caller class decided in the route; proxy opens only `POST /api/client-error`** (research decision). Would change: a
  need to avoid the second `hasSession` call.
- **One stream runner for chat, share and preview** (closes OB-174 2026-11-18 too). Would change: a hook needing its
  own loop.
- **OB-229 words: `settings_db=recipients`, `settings_db=error`, `usage_db=error`, each with ` | <Name CODE>`** (research
  decision; OB-216 2026-11-18 done here — `fix:engine-store-faults` drops it). Would change: an alarm parser keyed on one
  word.
- **`ConfirmDelete` contract becomes `onConfirm(): Promise<string | null>`.** Rejected: filtering `e.message` by a
  marker. Why: only its caller knows which sentences are safe; one caller today. Would change: a second caller needing
  throws.
- **Six phases (four `tdd`, one `impl`, one `e2e`); the `cmd_runs` word rides with Phase 1 where the word is born.**
  Rejected: a separate deploy phase. Would change: plan review wanting the `deploy/` diff isolated for the reinstall.
- **No `global-error.tsx` E2E**; it shares `ErrorView` with `error.tsx`. Would change: a root-layout failure seen in
  production.
- Skill's interactive steps (complexity confirmation, questions, phase approval, clipboard) skipped: unattended run;
  answers from research, `change.md`, the handoff and the step prompt. Roadmap untouched (non-roadmap change).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Client error channel (OB-210 server side)

#### Automated

- [x] 1.1 New rows (words, routePattern, errorName/errorDigest, validator, caps 20/60 with window roll, capped line, route statuses, cookie-less no store open, clientErrorOpen, cmd_runs keep and cut) written first, seen red, green after — e7f10df
- [x] 1.2 Privacy rows: planted message, url, stack and e-mail-shaped name never reach a logged line — e7f10df
- [x] 1.3 Deliberate breaks: any route accepted, anon cap dropped, GET let through, cmd_runs word removed — each red then restored — e7f10df
- [x] 1.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — e7f10df

#### Manual

- [x] 1.5 [reviewer] Only list/pattern-matched fields reach a line; no store open for a cookie-less caller; dedup never off — impl-review
- [x] 1.6 [reviewer] (CI at ship) ci-local ops-check log shows `::: shellcheck (21 files)` with no SC finding for ad-ops-root and ends `ALL PASSED` — CI ci-local@ef4a9bf

### Phase 2: Truthful error pages, window hook and the E2E crash probe (OB-210 client side, OB-220)

#### Automated

- [x] 2.1 crashAccepted, shared directory rule and inertness rows (crashMode null without crashAccepted for both header values; AI_DIGEST_E2E_CRASH absent from deploy/, Dockerfile, .env.example, image smoke, portal flags) green; fakeAccepted rows unchanged — db5598a
- [x] 2.2 No „zapisany w dzienniku” in src/; landing-imports and ui-literals green without an edit — db5598a
- [x] 2.3 Deliberate breaks: crashAccepted ignores the directory rule, code line shown for digest none, crashMode honours the header without crashAccepted — each red then restored — db5598a
- [x] 2.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — db5598a

#### Manual

- [x] 2.5 [reviewer] Probe reachable only through crashAccepted; AI_DIGEST_E2E_CRASH only in playwright.config.ts and tests — impl-review
- [x] 2.6 [visual] Error page screenshots 1280 and 400 px, light and dark: server error with Kod błędu, client error with the accepted sentence, logged-out error on /login — visual gate (72d6760)
- [x] 2.7 [human] Owner accepts the error page DESIGN-GAP wording (description, Kod błędu, Zgłoszenie trafiło do dziennika serwera.) — decyzja właściciela 2026-11-23: akceptuje bez zmian

### Phase 3: Action guard, version skew and client catches (OB-211, OB-221, OB-227)

#### Automated

- [x] 3.1 guardAction, callGuarded and ConfirmDelete mapping rows written first, seen red, green after — 06fe02f
- [x] 3.2 Scan row fails on an unwrapped useActionState in src/app, generic form useActionState<…>( included — 06fe02f
- [x] 3.3 Deliberate breaks: every throw as skew, prompt-editor unwrapped, ConfirmDelete shows e.message — each red then restored — 06fe02f
- [x] 3.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — 06fe02f

#### Manual

- [x] 3.5 [visual] Refresh prompt screenshots 1280 and 400 px, light and dark: /settings prompt editor with the draft, Usuń dialog on /sources — visual gate (72d6760)
- [x] 3.6 [human] Owner accepts the skew prompt wording with Odśwież and the thread transport sentence — decyzja właściciela 2026-11-23: akceptuje bez zmian
- [x] 3.7 [reviewer] No Server Action awaited outside guardAction/callGuarded except the already-caught stopTurnAction, share-composer (reportActionFailure) and the logout form — impl-review

### Phase 4: Stream reasons and bad frames (OB-222, OB-223; OB-174 2026-11-18)

#### Automated

- [x] 4.1 takeFrames and runStream rows (malformed, unknown event, 502, 401, abort, onFrame throw, once per stream) written first, seen red, green after — 63f77d2
- [x] 4.2 Existing chat/share status-copy and settings copy rows green unchanged — 63f77d2
- [x] 4.3 Deliberate breaks: bad frames skipped silently, report on 401, report per bad frame — each red then restored — 63f77d2
- [x] 4.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green (one rerun for the clipboard flake); ports free — 63f77d2

#### Manual

- [x] 4.5 [reviewer] Three hooks share runStream; no loop copy left; no frame content or HTTP body in a report — impl-review

### Phase 5: Local portal fixes and the seam sweep (OB-225, OB-228, OB-229 + OB-216 2026-11-18, OB-231)

#### Automated

- [x] 5.1 Rows for the invalid sentence, remove word and revalidate, three settings log lines, neutral fallback, partial empty list, word enumeration written first, seen red, green after — 36f8096
- [x] 5.2 Deliberate breaks: recipientsView log dropped, a core word without a sentence, plPlural bypassed — each red then restored — 36f8096
- [x] 5.3 Seam sweep greps: one DIGEST and one NAME definition; client_error in AGENTS.md, deploy/README.md and ad-ops-root — 36f8096
- [x] 5.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, full E2E green; ports free — 36f8096

#### Manual

- [x] 5.5 [visual] Przegląd screenshots 1280 and 400 px, light and dark, with the unreadable-summaries sentence; at 400 px „Wyloguj” reachable in the top bar (follow-up item-browse 9) — visual gate (72d6760)
- [x] 5.6 [human] Owner accepts „<n> streszczeń nie da się odczytać” and any new neutral settings sentence — decyzja właściciela 2026-11-23: akceptuje bez zmian
- [x] 5.7 [reviewer] Seam sweep: AGENTS.md, runbook §§ 15–16, proxy header and error-page comments match the code; no stale text; no address or host name — impl-review

### Phase 6: E2E — client errors, skew and streams in the browser

#### Automated

- [x] 6.1 New specs green, each committed after its deliberate break went red (boundary not reporting, prompt editor unwrapped, clientErrorOpen closed, runner not reporting http_<n>) — 0133b36
- [x] 6.2 Full suite baseline + new tests green; ports 3102 and 3103 free — 0133b36
- [x] 6.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green — 0133b36

#### Manual

- [x] 6.4 [reviewer] Specs follow e2e-quality-rules: role/text locators, state waits, no sleeps, no internet, crash header only through the gated probe — impl-review
- [x] 6.5 [human] After the verified deploy, reinstall deploy/ per runbook § 15 so ssh ad-ops runs shows client_error lines — zrobione 2026-11-23 przez orkiestratora: install-ops 1 change, timery aktywne, drift in sync c37fc20
- [x] 6.6 [human] After the reinstall: a production client report shows as portal: client_error in ssh ad-ops runs — decyzja właściciela 2026-11-26: zamknięte na tym, co widać — dzienna linia portal_errors= liczy błędy i wysyła ostrzeżenie przy progu, format linii client_error pilnują testy i E2E; prawdziwego błędu od wdrożenia nie było (H-026)

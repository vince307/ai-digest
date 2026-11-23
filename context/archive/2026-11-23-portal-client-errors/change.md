---
change_id: portal-client-errors
title: Kanał błędów klienta portalu, prawdziwa strona błędu i rozjazd wersji akcji
status: archived
created: 2026-11-23
updated: 2026-11-23
archived_at: 2026-11-23T16:30:12Z
---

## Notes

NON-ROADMAP change `fix:portal-client-errors` (run `2026-11-23-audit-fixes`, first of two changes; `fix:engine-store-faults`
follows), branch `feat/portal-client-errors`, cut from `main` at `4d3af82`. No roadmap item, so no roadmap lookup and no
roadmap status edit.

### Source

Owner request 2026-11-23 („jedź z poprawkami audytu”): the batch review of the open observability audits (maintainer's
batching rule: one fix slice per periodic review, every finding checked against the code now). Source report:
`context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md` (audit of run
`2026-11-22-signal`, PR #106, merged into `main` at `8280787`), § 5 rows and § 6 order. Findings named for this change:
OB-210 (2026-11-23, CRITICAL), OB-211 (2026-11-23, HIGH), OB-221, OB-222, OB-223, OB-227, OB-220, OB-229, OB-228, OB-225,
OB-231 (all 2026-11-23). Audit ids repeat across reports (the 2026-11-18 report also has OB-210..OB-230), so every id
here carries its report date.

Binding privacy rule of the run: a client error report carries fixed words only (error name, route pattern, digest,
kind), never a message, a query string, an address or user text. The public landing may call the channel only
rate-limited and must not open any database (`src/app/landing/landing-imports.test.ts` stays green). Existing E2E
selectors, roles and texts stay unless the same phase updates the spec; `scripts/ui-literals.test.ts` holds.

### Findings checked against the repo now (`feat/portal-client-errors` at `4d3af82`, 2026-11-23)

| Finding | Repo now | Scope |
|---|---|---|
| OB-210 (2026-11-23) no client error channel; error pages claim „Błąd został zapisany w dzienniku serwera” | holds: `src/app/error.tsx` `ErrorPage` and `src/app/global-error.tsx` `GlobalError` carry that sentence; no `src/instrumentation-client.ts`, no `src/app/api/client-error/`, no `client_error` anywhere in `src/`, `deploy/`, `scripts/`, `tests/`; only `src/instrumentation.ts` `onRequestError` (server) | **in scope** |
| OB-211 (2026-11-23) Server Action version skew after an auto deploy is invisible; form draft lost, English Next text in „Usuń” | holds: no `unstable_isUnrecognizedActionError` use in `src/`; `useActionState` forms in `src/app/settings/*` and `src/app/sources/add-source-form.tsx` unchanged; `deploy/ops/ad-ops-root` `cmd_runs` passes only ` ⨯ <Name>` and fixed `portal:` heads, so Next's `console.warn` is not shown | **in scope** |
| OB-220 (2026-11-23) error pages hide `error.digest` while the log has `digest=` | holds: `ErrorPage` comment „The message and digest are never rendered”; `src/core/portal/request-error.ts` `logRequestError` logs `digest=` | **in scope** |
| OB-221 (2026-11-23) `ThreadPicker` `run` and `ManualRun` `start` await a Server Action with no try/catch | holds: `src/app/items/[id]/chat/thread-picker.tsx` `run` (`startTransition(async () => { const result = await task(); …`) and `src/app/dashboard/manual-run.tsx` `start` (`await startManualRun(kind)` in `startTransition`, no catch; only `poll` catches) | **in scope** |
| OB-222 (2026-11-23) chat stream flattens every non-ok HTTP status to `error` with `reason` null; client exceptions look like `interrupted` | holds: `src/app/items/[id]/chat/use-chat-stream.ts` `start` (`!res.ok \|\| !res.body` → `end = "error"`, bare `catch` → `interrupted`). Same shape in `src/app/items/[id]/share/use-share-stream.ts` and `src/app/settings/use-preview-stream.ts` (2026-11-18 OB-174) — research decides whether the one helper covers all three | **in scope** (chat; share/preview if the same helper) |
| OB-223 (2026-11-23) malformed SSE frames skipped silently | holds: `src/app/items/[id]/chat/sse-frames.ts` `takeFrames` `catch { // a malformed frame is skipped }`; unknown `event` names fall through in `use-chat-stream.ts` | **in scope** |
| OB-227 (2026-11-23) `ConfirmDelete` shows raw `e.message` | holds: `src/components/reading-desk/confirm-delete.tsx` `onClick` `catch (e)` → `setError(e instanceof Error && e.message ? e.message : …)`; `src/app/sources/remove-source.tsx` throws `new Error("")` for `failed`/`unavailable` | **in scope** |
| OB-225 (2026-11-23) `counts.invalid` never shown | holds: `src/core/status/dashboard.ts` `readEngineStatus` sets `counts.invalid`; no reader in `src/app` or `src/components` (grep `counts.invalid` / `.invalid` finds only recipient/share `invalid` lists) | **in scope** |
| OB-228 (2026-11-23) remove logs `result=failed` for a missing engine root, add logs `unavailable` | holds: `src/app/sources/actions.ts` `removeSourceAction` `logEvent("source_remove", "result=failed")` then `{ code: "unavailable" }`, while `addSourceAction` logs `result=unavailable kind=unknown`; `remove-source.tsx` maps both `failed` and `unavailable` to the kit's error line | **in scope** |
| OB-229 (2026-11-23) `recipientsView` / `poolView` bare catch → „Niedostępne”, no line | **partly fixed**: `src/app/settings/settings-props.ts` `recipientsView` still has a bare `catch {}` around `readRecipientsRow` (the existing `portalLog("settings_db=recipients", {}, log)` fires only for an unparsable stored row, not for a throw); `poolView` `catch {}` around `readPoolSizes` still relies on the comment „`settingsProps` already journaled”; a third bare `catch` in `poolView` sets `today = null` around the usage read | **in scope** (both throws log with `{ error: e }`; the `today` catch decided in research) |
| OB-231 (2026-11-23) new core words fall to „Nie udało się wysłać”; `partial` without a list gives „…adresów: .” | holds: `src/app/settings/copy.ts` `testMailText` (`TEST_TEXT[code] ?? TEST_TEXT.failed`, `partial` joins `rejected ?? []`) and `formText` (`FORM_TEXT[code] ?? FORM_TEXT.failed`) | **in scope** |
| OB-216 (2026-11-18) `recipientsView` bare catch, fix `portalLog("settings_db=recipients", { error: e })` | **same defect as OB-229 (2026-11-23)**, recipients half: same function, same `catch`, same missing line | **merged into OB-229 (2026-11-23)**; `fix:engine-store-faults` must drop OB-216 (2026-11-18) as done here |

Count: 11 findings in scope (OB-210, OB-211, OB-220, OB-221, OB-222, OB-223, OB-225, OB-227, OB-228, OB-229, OB-231, all
2026-11-23), 0 dropped as already fixed, 1 merged in (OB-216 2026-11-18 into OB-229 2026-11-23).

### Deferred (recorded, not dropped)

Per the run contract these stay for a later batch: audit 2026-11-23 OB-212..OB-219 (landing gates: landing error
boundary, smoke `href`, cookie-path smoke, post-deploy `/` check, exact `Cache-Control`, newsletter `<form>`, font URLs,
Playwright in `ci-local`), OB-224 (thumbnail state), OB-226 (degraded-state tests), OB-230 (dangling active prompt badge).
OB-212 touches `src/app/error.tsx` too (its „Przegląd” link points a logged-out owner back at the landing): this change
does not add `landing/error.tsx`, but research notes whether the new error page copy makes OB-212 cheaper later.

### Target (from the audit § 6 order, refined by research and plan)

1. **Client error channel (OB-210).** `POST /api/client-error` with fixed words only: `portal: client_error kind=<word>
   route=<pattern> name=<ErrorName> digest=<d|none>` (deduplicated like `portalLog`, a body cap, unknown fields
   ignored). Signed-in callers pass the session; the public landing gets a small in-process rate limit and the route
   opens no database for it. Called from `error.tsx`, `global-error.tsx` and a client hook (`instrumentation-client.ts`
   or `onCaughtError`/`onUncaughtError`, research picks from the Next 16 docs). The route is added to the proxy's
   public paths only as far as the landing needs it.
2. **Truthful error page (OB-210, OB-220).** No claim that the error was logged unless it was; the server digest shown as
   a short code to quote, `none` for a client error.
3. **Action version skew (OB-211).** One client wrapper for Server Actions: `unstable_isUnrecognizedActionError` (or the
   Next 16 equivalent) → a refresh prompt, the form draft kept, `kind=action_skew` reported; other rejections →
   `kind=action_reject`.
4. **Client catches and stream reasons (OB-221, OB-222, OB-223, OB-227).** try/catch on `ThreadPicker` `run` and
   `ManualRun` `start` mapped to existing copy; `reason=http_<n>` (or the JSON word) for non-ok stream responses;
   `bad_frame` counted and reported; `ConfirmDelete` shows only errors built on purpose by its caller, else a fixed
   sentence.
5. **Local portal fixes (OB-225, OB-228, OB-229 + OB-216, OB-231).** `invalid` shown on the dashboard when above 0;
   `result=unavailable` for both source actions; `portalLog(…, { error: e })` in both settings catches; a neutral
   fallback sentence per tone plus a test that every core result word has a sentence.

### Design source and new copy

Profile § 6: `designs/signal/` (local-only, read-only) is the visual and copy source. Checked 2026-11-23: neither
`designs/signal/DESIGN.md`, `APP-HANDOFF.md` nor `dist/` has an error page, a refresh prompt for a stale page or an
error-code line (grep for „Coś poszło”, „odśwież stronę”, „zaktualizowano” finds nothing relevant). The current error
page copy is already `DESIGN-GAP 8` (comment in `src/app/error.tsx` and `src/app/global-error.tsx`).

**DESIGN-GAP (this change), chosen plain Polish wording** — kept as a `DESIGN-GAP` comment beside the copy and a
`[human]` row in the plan:

- Error page description: „Portal nie mógł wyświetlić tej strony. Spróbuj ponownie albo odśwież stronę.” (title
  „Coś poszło nie tak” and the buttons stay).
- Error code line, when a digest exists: „Kod błędu: <digest>” (else no line); when the client report was accepted, the
  page may add „Zgłoszenie trafiło do dziennika serwera.” — only after the route answered 2xx (research decides whether
  that sentence is worth the state).
- Version-skew prompt: „Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.” with a „Odśwież” button; an
  unsaved prompt draft stays in the editor.
- `ConfirmDelete` fallback and the client catches reuse existing sentences (`ERRORS`, `REQUEST_REFUSAL_COPY`,
  „Nie udało się usunąć. Spróbuj ponownie.”); a new one only where none fits, as a DESIGN-GAP.
- Dashboard invalid count: „<n> streszczeń nie da się odczytać” in `QueueSentences` (Polish plural forms via the
  existing helper if one exists), DESIGN-GAP.

No E2E spec asserts the error page copy today (grep for „dzienniku serwera” and „Coś poszło nie tak” in `tests/` finds
nothing), so changing it needs no spec update; new specs assert the new copy.

### Migration

**None expected.** No engine schema change (`src/core/db/migrations/` untouched) and no change to any separate track
(`portal-migrations`, `runs-migrations`, `chat-migrations`, `share-migrations`, `settings-migrations`,
`usage-migrations`). The client error channel writes only a journal line; the rate limit is in process memory. Rollback
to the previous image is safe: it has no `/api/client-error` route (a stale client posting to it gets a 404/401 and
nothing breaks).

### `deploy/` changes and reinstall

**Yes, one expected:** the `client_error` word added to the `portal:` head allow-list of `deploy/ops/ad-ops-root`
`cmd_runs` (and the matching fixtures/tests, runbook `deploy/README.md` § 16 note, AGENTS.md list of words). Until the
maintainer-rule reinstall of `deploy/` (runbook § 15) the old `ad-ops-root` drops the new lines from `ssh ad-ops runs`;
the lines are still in journald. Per the standing owner rule Claude reinstalls `deploy/` after the verified deploy of
this change. No `deploy/systemd/` change expected, no home-device script change.

### Open follow-ups whose trigger names this change (scan of `context/archive/*/follow-ups/review-fixes.md`)

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-15-portal-audit-fixes` F5 (`cmd_runs` `docker:` head) | the next edit of `cmd_runs` | already closed („Closed by manual-run-with-log”); the edit here keeps the fixed heads — nothing to do |
| `2026-11-15-portal-audit-fixes` F6 (`onRequestError` once per digest per process) | a report that needs repeat counts, or a Next upgrade | out of scope: this change shows the digest, it does not count repeats; record only. Note for research: the client channel's dedup must not hide a recurring client crash completely (one line per digest/kind per window, like `portalLog`) |
| `2026-11-16-chat-share-obs-fixes` „Refused-request lines use `dedup: false`” | many `reason=bad_request` lines a day | not fired; the new route must not repeat it (dedup on, rate limit for the landing) |
| `2026-11-16-chat-share-obs-fixes` E2E flake `team-summary-share.spec.ts` / `use-share-stream.ts` | any slice editing `use-share-stream.ts` | fires **if** OB-222's helper reaches `use-share-stream.ts`: then the plan carries a note to watch that case; fixing the flake stays out of scope |
| `2026-11-16-chat-share-obs-fixes` deferred MEDIUM/LOW (OB-118..OB-146, 2026-11-16) | periodic review of all audits, or the first slice editing the named file | the periodic review is this run's batch; the run contract names only the 2026-11-23 and 2026-11-18 findings, so these stay deferred; research checks whether any targets a file this change edits (`use-chat-stream.ts`, `confirm-delete.tsx`, `error.tsx`) and folds it in only if it is the same edit |
| `2026-11-17-audit-fixes-ob158` db-offsite-backup #4 (backup keys in `cmd_status`) | the periodic audit batch | not this change (it edits `cmd_runs`, not `cmd_status`, and is portal-client side); belongs to `fix:engine-store-faults` or a later batch |
| `2026-11-13-item-browse-and-page` 9 („Wyloguj” on narrow screens) | the audit fix slice if it touches the portal UI | superseded in substance by the Signal shell (below 800 px a top bar replaces the sidebar, `AppShell`); research confirms and the plan records it closed or carries it; no new layout work here |
| `2026-11-22-signal-portal-settings` 2 (sources code leftovers: `logEvent` dedup, `not_listed` revalidate, duplicated YAML mapping) | the next edit of `src/app/sources/actions.ts` | **fires** (OB-228 edits `removeSourceAction`): fold in the `logEvent` dedup and `not_listed` revalidate if they sit in the edited function; the `src/core/status/sources.ts` mapping stays out |
| `2026-11-22-signal-portal-settings` 6 (`ConfirmDelete` fixed `quiet-destructive`) | a second caller of `ConfirmDelete` | not fired (OB-227 changes the catch, not the callers) |

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. Client error route + core word builder (fixed words, dedup, landing rate limit, no DB for the landing) — `tdd`.
2. Error pages (truthful copy, digest, report call) + client hook — `impl`/`e2e` (a forced client crash spec).
3. Action wrapper for version skew + client catches (`ThreadPicker`, `ManualRun`, `ConfirmDelete`) — `tdd` (pure
   mapping) + `e2e` where a browser is needed.
4. Stream reasons and bad frames (`use-chat-stream.ts`, `sse-frames.ts`, maybe share/preview) — `tdd`.
5. Local fixes OB-225, OB-228, OB-229 (+OB-216), OB-231 — `tdd`.
6. `deploy/ops/ad-ops-root` `cmd_runs` word + tests, runbook § 16 note, AGENTS.md — `impl`.

## Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Next step after `/10x-new` | `/10x-research portal-client-errors` | `/10x-plan` (skill default), `/10x-frame` | Step prompt fixes research next; Next 16 client instrumentation, action-skew detection and the landing's rate limit need grounding in the installed docs and code | none: fixed by the run |
| 2 | Roadmap lookup | skipped | searching `roadmap.md` for a slice | Non-roadmap audit fix; step prompt says skip | the owner turning it into a roadmap slice |
| 3 | Title in Polish | Polish title | English | Recent archived change titles are Polish (`silent-fallback-alarms`) | a project rule asking English titles |
| 4 | OB-216 (2026-11-18) vs OB-229 (2026-11-23) | merged: same defect (`recipientsView` bare `catch` around `readRecipientsRow`), fixed here | keeping it in `fix:engine-store-faults` | One function, one catch; fixing it twice in two branches would conflict | research finding the 2026-11-18 fix asks a different word than `settings_db=…` with `{ error: e }` (then the word is aligned here and engine-store-faults only checks it) |
| 5 | OB-229 scope | both throws in `recipientsView` and `poolView` log with the error; the `today` usage catch decided in research | only the recipients half | The audit names both; the `poolView` comment is false for the same reason | research showing `readPoolSizes` failures are already journaled by `settingsProps` on every path |
| 6 | OB-222 reach | chat stream in scope; share and preview streams only if the same helper covers them | all three unconditionally; chat only | Contract names OB-222 (chat); OB-174 (2026-11-18, preview) is not on the contract list, but one shared helper is cheaper than three variants | research showing the three hooks diverge enough that a shared helper costs more than it saves |
| 7 | New UI copy | plain Polish DESIGN-GAP wording listed above, `[human]` row later | inventing copy silently; waiting for the designer | Kit has no error page or refresh prompt (checked); profile § 6 says DESIGN-GAP note, never invent silently | owner or designer giving the copy |
| 8 | Migration | none expected | — | Journal line + in-memory rate limit only | research needing a persisted counter (e.g. rate limit across restarts) |
| 9 | `deploy/` change | yes, `cmd_runs` allow-list word `client_error`; reinstall after the verified deploy | showing client errors only through ` ⨯ ` lines (no deploy change) | The run's privacy rule needs a fixed-word line; `cmd_runs` drops unknown `portal:` heads | Next printing a usable line by itself for client reports (it does not: client errors never reach the server) |
| 10 | Deferred findings | OB-212..OB-219, OB-224, OB-226, OB-230 (2026-11-23) recorded above as deferred | folding OB-212 in because it edits `error.tsx` | Run contract fixes the deferral list | owner changing the batch list |
| 11 | `/10x-archive` warning prompt (6 pending rows, 9 rows citing review/visual evidence instead of a SHA) | Continue archiving | Resume implementation, Cancel | Step prompt fixes it: the `[human]` rows 2.7, 3.6, 5.6, 6.5, 6.6 are a post-run checklist for the owner; row 1.6 `(CI at ship)` can only be proven by the ci-local run on the PR head, which follows the archive, and is ticked then; no SHA repointing (branch not merged yet, every cited SHA is on it) | a pending automated row that is not CI-at-ship |

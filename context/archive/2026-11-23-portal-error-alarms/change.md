---
change_id: portal-error-alarms
title: Alarmy błędów portalu — reporter klienta, licznik w kontroli, tag wydania
status: archived
created: 2026-11-23
updated: 2026-11-24
archived_at: 2026-11-24T00:35:16Z
---

## Notes

NON-ROADMAP change `fix:portal-error-alarms` (run `2026-11-23-audit-fixes-2`, second of three changes, after
`fix:wrapper-alarm-gaps` (PR #113, merged as `aa58b2d`) and before `fix:landing-gates`), branch
`feat/portal-error-alarms`, cut from `main` at `aa58b2d`. No roadmap item, so no roadmap lookup and no roadmap status
edit.

### Source (verbatim from the run contract header)

Owner request 2026-11-23 „scal #111 i #112, potem kolejny run z poprawkami”; batch review of the open observability
findings per the maintainer's batching rule.

> `fix:portal-error-alarms` — portal error reporting and its alarm: audit 2026-11-23 evening: OB-232 (request_error /
> owner client_error / action_skew counted by the check run and alarmed over a threshold), OB-233 (mark a report sent
> only after 2xx, one retry), OB-234 (runStream passes the error; network vs client), OB-236 (image tag on
> request_error/client_error, build id from the client, timestamps in cmd_runs), OB-237 (dropped=/suppressed= counts,
> 413/415 refusal lines), OB-239, OB-240 (reason=cut), OB-242 (chat_fake= in cmd_runs), OB-246 (StalePageNotice in
> share-composer, own sentence for unavailable); audit 2026-11-23 night
> (context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md): OB-212 (landing/error.tsx
> with a plain /login link), OB-230 (dangling active prompt).

Audit ids repeat across reports, so every id below carries its report date: **(11-23e)** = evening report
`context/audits/observability/2026-11-23_1923-portal-client-errors-engine-store-faults.md`, **(11-23n)** = night report
`context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md`.

Binding privacy rule of the run: new or widened lines carry fixed words, counts, positions and ` | Name CODE` only,
never an address, a message, a query string or user text. **OB-236 specifically:** the image tag and the client build
id are 40-hex (or a fixed shorter hex) words validated by a regex on the server before they reach a line; a value that
fails the regex becomes a fixed word (e.g. `build=other`), never the raw value. The server's own tag comes from the
wrapper (`$TAG`, already a validated sha), never from a request.

### Findings checked against the repo now (`feat/portal-error-alarms` at `aa58b2d`, 2026-11-23, after PR #113)

| Finding | Repo now | Scope |
|---|---|---|
| OB-232 (11-23e) `request_error`, owner `client_error` and `action_skew` never become an alarm | holds: no `request_error`/`client_error` in `deploy/systemd/ai-digest-run.sh` (`mode_check` reasons end at `record-failed`) nor in `deploy/ops/ad-ops-root` `cmd_status`; only `cmd_runs` shows the lines | **in scope** (check run counts `portal: request_error` and `portal: client_error … caller=owner` in the last 24 h of tag `ai-digest-portal` and calls `check_fail` over a threshold, any `kind=action_skew` too; research sizes the threshold and the journal read; follow-up portal-audit-fixes F6 bears on the count, see below) |
| OB-233 (11-23e) `reportClientError` marks the key before `fetch`, no retry, loss leaves no trace | holds: `src/lib/client-error.ts` `reportClientError` `sent.add(key)` before `fetch`, `catch` → `false` | **in scope** (mark after 2xx, one retry or a queue flushed on the next success / `pagehide`; `MAX_SENDS` stays so no report loop) |
| OB-234 (11-23e) `runStream` reports without the error, one bare `catch` → `client` | holds: `src/app/items/[id]/chat/run-stream.ts` `runStream` `report({ kind: "stream", reason: fault })`, `catch { … fault = "client" }` | **in scope** (pass the caught error; split `network` (TypeError from fetch/read) from `client` (an `onFrame` throw); `STREAM_REASON` in `src/lib/client-error.ts` and the server validator learn the word) |
| OB-236 (11-23e) error lines cannot be tied to a release | holds: `src/core/portal/client-error.ts` and `request-error.ts` lines carry no `tag=`; the image has no tag env (`Dockerfile` has no tag `ARG`/`ENV`; `mode_portal` prints `portal: start tag=$TAG` from the wrapper only); the client sends no build id; `cmd_runs` reads `journalctl … -o cat` (no time) | **in scope** (tag into the container env from the wrapper (`-e`, a validated sha) and `tag=` on both lines; a build id from the client, validated hex; `-o short-iso` or an equivalent time prefix in `cmd_runs`; research checks `cmd_runs`'s sed heads still match with a time prefix) |
| OB-237 (11-23e) limits cut silently | holds: `acceptClientError` logs one `client_error=capped caller=<c>` per window with no count; `route.ts` `POST` returns 413/415 with no line; `portalLog` 60 s dedup without a counter; client `MAX_SENDS` silent | **in scope** (`dropped=<n>` on the window's capped line (when the window closes or on the next line), `suppressed=<n>` when a dedup window closes, `client_error=refused cause=too_large\|bad_type` for 413/415; the 415/413 lines must not let an anon burst flood the journal — research picks a rate) |
| OB-239 (11-23e) Stop failures and the manual-run poll are silent | holds: the three hooks `use-chat-stream.ts`, `share/use-share-stream.ts`, `settings/use-preview-stream.ts` `stop` swallow `stopTurnAction` throws; `src/app/dashboard/manual-run.tsx` `poll` `if (!res.ok) return;` and bare `catch` | **in scope** (`reportActionFailure(e)` in the three `stop` catches; one `http_<n>` report per page load from `poll`; research picks the `kind` for the poll, e.g. `stream` vs a new `poll` kind) |
| OB-240 (11-23e) a stream cut without an end frame reports nothing | holds: `runStream` `end ??= "interrupted"` with `fault` null; the test „ends interrupted without a fault…” in `run-stream.test.ts` pins it | **in scope** (`reason=cut`, the report, the test changed) |
| OB-242 (11-23e) `chat_fake=` never shown | holds: `cmd_runs` allow-list in `deploy/ops/ad-ops-root` has no `chat_fake`; `src/core/chat/query-source.ts` logs `portal: chat_fake=refused` | **in scope** (add `chat_fake=` to the allow-list, test in `deploy/**`) |
| OB-246 (11-23e) skew in share-composer gets no refresh prompt; `unavailable` at „Usuń” reads as a plain failure | holds: `src/app/items/[id]/share/share-composer.tsx` reports (`reportActionFailure`) but has no `StalePageNotice`; `src/app/sources/remove-source.tsx` maps `unavailable` to `CONFIRM_FAILED` | **in scope** (`StalePageNotice` in share-composer (accepted copy, reused); an own sentence for `unavailable` → DESIGN-GAP below) |
| OB-212 (11-23n) no `landing/error.tsx`; a landing crash shows `ErrorPage` whose only link goes back to `/` | holds: `src/app/landing/` has no `error.tsx`; `src/app/error.tsx` serves it | **in scope** (own boundary `src/app/landing/error.tsx`, a plain `<a href="/login">`, no „Zgłoszenie trafiło do dziennika” promise; `landing-imports.test.ts` allows only `next/link`, `next`, `react` — research decides whether the boundary reports through `@/lib/client-error` (then the test's allow-list gains exactly that client-safe module, which never reaches `src/core`) or stays silent) |
| OB-230 (11-23n) a pointer to a pruned prompt version shows the „Wbudowany” badge, nothing logs it | holds: `src/app/settings/settings-props.ts` `promptView` `effectiveId = active ? activeId : "default"` silently; `src/app/settings/page.tsx` badge on `activeId === "default"` | **in scope** (one `settings_db=dangling_active kind=<k>` line (deduped by `portalLog`) and, if the plan picks it, a distinct badge → DESIGN-GAP below) |
| **NEW (found at /10x-new)**: `src/instrumentation-client.ts` is not copied into the image's `portal-build` stage | holds: `Dockerfile` copies `src/app`, `src/core`, `src/components`, `src/lib`, `src/proxy.ts`, `src/instrumentation.ts` — not `src/instrumentation-client.ts`; Next treats the file as optional, so the build passes and the production portal has no window `error`/`unhandledrejection` reporter (half of OB-210 (11-23n) missing in prod) | **in scope** (Dockerfile `COPY src/instrumentation-client.ts`, and `scripts/image-smoke.sh` or a test proving the client reporter is in the standalone bundle; research confirms by grepping a built image or `.next/static` for the reporter) |

Count: **12 in scope (11 named + 1 new), 0 already fixed, 0 dropped.**

### Migration

**None expected.** OB-230 is a log line and maybe a badge over the existing `settings.db` read; OB-232 reads the
journal; OB-236 is an env variable and a line field. No change to `src/core/db/migrations/` or any separate track.

### `deploy/` changes and reinstall

**Yes.** `deploy/systemd/ai-digest-run.sh` (`mode_check` counter and reason OB-232; `mode_portal` passes the tag env
OB-236), `deploy/ops/ad-ops-root` (`cmd_runs` allow-list `chat_fake=` OB-242, time prefix OB-236; possibly
`cmd_status` if the count gets a key), shared fixtures and `deploy/**/*.test.ts`, runbook `deploy/README.md` §§ 15–16.
Per the standing owner rule Claude reinstalls `deploy/` after the verified deploy (runbook § 15), **never in the Friday
05:00–09:15 Warsaw window**. Order matters: the new image must tolerate a missing tag env (old wrapper until the
reinstall: `tag=unknown`), and the new wrapper must tolerate the old image (no `tag=` on lines).

### Engine image

**Affected.** The portal is the image's second entrypoint, so every `src/app`, `src/lib`, `src/core/portal`,
`src/components` edit ships in it; the `Dockerfile` itself changes (instrumentation-client copy, possibly a tag
`ARG`/`ENV` if research prefers baking the tag over `-e`). Per the run's binding lesson: any new import from `src/lib/`
or `deploy/` fixtures into `src/core` needs the Dockerfile copies in the same phase, and impl-review builds the image
and runs `scripts/image-smoke.sh`.

### UI — bound views (profile § 6, `designs/signal/`)

- `/items/[id]/share` (`share-composer.tsx`: `StalePageNotice`, accepted copy, layout of the existing notice).
- `/sources` (`remove-source.tsx` confirm dialog: the `unavailable` sentence).
- `/settings` (prompt card badge, only if the plan picks a badge for OB-230).
- landing `/` error state (`src/app/landing/error.tsx`: Signal landing tokens, `landing.css` scope).
- Dashboard „Ręczny przebieg” and the chat/share/preview Stop paths change behaviour only (reports), no visible copy.

### New user-facing Polish sentences (DESIGN-GAP proposals → `[human]` rows in the plan)

Already-accepted copy (owner 2026-11-23, PR #112) stays unchanged: `ErrorView` texts, `StalePageNotice`,
`CONFIRM_FAILED`, „Kod błędu”. Proposals:

1. Landing error boundary (OB-212): title „Coś poszło nie tak” (reused from `ErrorView`), sentence „Nie udało się
   wyświetlić tej strony. Odśwież ją albo przejdź do logowania.”, link „Zaloguj” (`href="/login"`, the landing header's
   exact word), button „Spróbuj ponownie” (reused). No dziennik promise.
2. `remove-source.tsx` `unavailable` (OB-246): „Nie można teraz usunąć źródła: portal nie widzi danych silnika. Spróbuj
   później.”
3. OB-230 badge (only if the plan picks a badge over a log line alone): „Wbudowany (zapisana wersja usunięta)”.
4. Check-mail wording for the new portal-errors reason (OB-232), if `run-notify-failure.ts` gets a per-reason sentence:
   „Portal zapisał błędy w ostatnich 24 h (`request_error`/`client_error`) ponad próg; szczegóły: `ssh ad-ops runs`.”

### Open follow-ups whose trigger names this change, portal client errors, `runStream` or a portal-alarm batch

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-23-portal-client-errors` #6 F3 Stop window (`runStream` decides `stopped` from `signal.aborted`, set after `stopTurnAction` returns) | next edit of `run-stream.ts` or a stream hook | **fires, in scope**: OB-234/OB-240/OB-239 edit `run-stream.ts` and all three hooks; pass `isStopping` into `runStream` so a Stop window throw is not a `client`/`network` report |
| `2026-11-23-portal-client-errors` #7 F4 `cmd_runs` crowding by anon `client_error` | `fix:engine-store-faults` or crowding | **already met**: `cmd_runs` splits the tail (20 non-`client_error` + 10 `client_error` lines); record as closed |
| `2026-11-15-portal-audit-fixes` F6 `onRequestError` fires once per digest per process | an alert or report that needs the number of failing requests | **fires via OB-232**: the counter must state what it counts (distinct digests per process, or Next's ` ⨯ ` lines); research picks, plan records the semantics in the runbook |
| `2026-11-13-portal-login-readiness` OB-48 (2026-11-13) a disabled portal is not an alarm | next portal-supervision fix slice | **fires, candidate**: research checks whether a `portal-configured` stamp (the `recipients-configured` pattern of wrapper-alarm-gaps) makes it cheap; in scope only then, else re-deferred with the same trigger |
| `2026-11-13-portal-login-readiness` OB-46 (2026-11-13) health not armed before the first success | next portal-supervision fix slice | **fires, deferred**: `health_js` behaviour change risks restarts of a healthy portal and is not an error-reporting gap; re-deferred with trigger „a portal hang before its first healthy check seen in the journal” |
| `2026-11-23-portal-client-errors` #10 F7 `E2eCrashProbe` reads `headers()` on every request | next edit of `e2e-crash.tsx` | **conditional**: fires only if the OB-212 E2E proof needs the probe on the landing; then in scope |
| `2026-11-23-portal-client-errors` #9 F6 duplicate skew sentences / `FIXED` repeats `ROUTE_PATTERNS` | owner wording decision or a new portal route | not fired (no new route pattern: the landing boundary reports route `/`) |
| `2026-11-23-portal-client-errors` #3 deferred chat/share table | next audit of the chat or share flow | not fired |
| `2026-11-17-audit-fixes-ob158` F2 `portal_chat=` vocabulary | change to `chatLine` | not fired (OB-242 touches `cmd_runs`, not `chatLine`) |

### Target (refined by research and plan)

1. **Client reporter (OB-233, OB-234, OB-239, OB-240, F3 Stop window).** Mark after 2xx with one retry, pass the error,
   `network`/`client`/`cut` reasons, Stop and poll reports. `src/lib`, `src/app`, Vitest.
2. **Server channel and lines (OB-236 tag/build, OB-237 counts, OB-230 dangling line, OB-246, OB-212, instrumentation
   copy).** `src/core/portal`, `src/app`, `Dockerfile`, UI with DESIGN-GAP rows, E2E where a view changes.
3. **Wrapper and ops (OB-232 counter, OB-236 env + `cmd_runs` time, OB-242).** `deploy/`, fixtures, runbook; reinstall.

### Suggested phase cut (coarse, for `/10x-plan`)

1. Client reporter and `runStream` — `tdd`.
2. Server channel, line fields, Dockerfile — `tdd`.
3. Views: share-composer notice, remove-source sentence, landing boundary, settings badge — `impl`/`e2e`
   (`Full e2e in phase gate: yes`).
4. Wrapper/ops/runbook — `tdd`/`impl` (`Full e2e in phase gate: no`).

## Autonomous decisions

| # | Decision | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Next step after `/10x-new` | `/10x-research portal-error-alarms` | `/10x-plan` (skill default), `/10x-frame` | step prompt fixes research next; the counter threshold, the tag route (env vs baked) and the landing boundary's import rule need proof against the code first | none: fixed by the run |
| 2 | Roadmap lookup | skipped | searching `roadmap.md` | non-roadmap audit fix; the step prompt says skip | the owner turning it into a roadmap slice |
| 3 | `instrumentation-client.ts` missing from the image | added to scope as a new finding | leaving it to `fix:landing-gates` or a follow-up | it is the same change's subject (portal client error reporting), a one-line Dockerfile copy, and the run's binding lesson is exactly „Dockerfile copies follow what the build needs” | research showing the standalone build gets the file another way (then: already fixed, drop) |
| 4 | OB-236 tag source | wrapper `-e` env with the validated `$TAG` (research may choose a baked `ARG`) | a tag read from any request | privacy rule: no client-controlled value on a line unvalidated; the wrapper already holds the sha | research finding the deploy path builds without the sha available (then bake at build) |
| 5 | OB-48 (2026-11-13) | candidate, decided by research | in scope now / plain defer | the trigger fires, but it is portal supervision rather than error reporting; worth it only if a stamp makes it cheap | research finding no cheap marker (defer) or the owner asking for it |
| 6 | OB-46 (2026-11-13) | re-deferred with a new trigger | in scope | changing `health_js` arming risks restarting a healthy portal; no error-reporting gap | a hang before the first healthy check seen in production |
| 7 | OB-212 landing boundary reporting | research decides (report via `@/lib/client-error` with the import test widened by exactly that module, or silent) | deciding now | `landing-imports.test.ts` is a binding privacy guard; widening it needs proof that the module graph stays free of `src/core` | — |
| 8 | New Polish sentences | proposed as DESIGN-GAP `[human]` rows (list above) | writing them as final | run contract: any new user-facing sentence needs owner acceptance | owner pre-accepting a wording |

### Plan outcome (`/10x-plan`, 2026-11-23)

Six phases (`plan.md`). DESIGN-GAP sentences kept as `[human]` rows: proposal 1 (landing boundary, Phase 4) and
proposal 4 (`ADVISORY_SENTENCE["portal-errors"]`, Phase 5, daily advisory placement chosen). Proposals 2 and 3 dropped
(existing `messages.ts` `unavailable` sentence; no OB-230 badge). Alarm thresholds per 24 h: `request_error` ≥ 3, owner
non-skew `client_error` ≥ 5, owner `action_skew` ≥ 3, owner `capped` ≥ 1 (owner acceptance row 5.10).

### Phase 4 note (`/10x-implement`, 2026-11-24)

DESIGN-GAP (`src/app/landing/error.tsx`, owner row 4.5): the landing boundary sentence „Nie udało się wyświetlić tej strony. Odśwież ją albo przejdź do logowania.”; title „Coś poszło nie tak”, button „Spróbuj ponownie” reused, link „Zaloguj” a plain anchor to `/login`.

### Phase 5 note (`/10x-tdd`, 2026-11-24)

DESIGN-GAP (`src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]`, owner row 5.9): „Portal zapisał w ostatnich 24 h błędy ponad próg (linia `run: mode=daily portal_errors=`); szczegóły: `ssh ad-ops runs`, runbook § 16.” Policy (row 5.10): daily advisory, 24 h, thresholds 3 / 5 / 3 / 1, anon never counted. Reinstall `deploy/` after the deploy (runbook § 15), never Friday 05:00-09:15 Warsaw.

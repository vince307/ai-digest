---
date: 2026-11-23T23:31:44+01:00
researcher: Claude (autonomous run 2026-11-23-audit-fixes-2, research step)
git_commit: 4b52fa1b33af1cde39952237ece5ad7fb455d847
branch: feat/portal-error-alarms
repository: ai-digest
topic: "portal-error-alarms: client reporter, server lines, release identity, portal-error alarm, image guard"
tags: [research, portal, client-error, run-stream, dockerfile, image-smoke, wrapper, ad-ops, nextjs]
status: complete
last_updated: 2026-11-23
last_updated_by: Claude (autonomous run, research step)
---

# Research: portal-error-alarms

**Date**: 2026-11-23T23:31:44+01:00
**Researcher**: Claude (autonomous run `2026-11-23-audit-fixes-2`, research step)
**Git Commit**: `4b52fa1` (branch head; the code is `main` at `aa58b2d` plus one docs commit)
**Branch**: `feat/portal-error-alarms`
**Repository**: ai-digest

## Research Question

Derived from `change.md` (12 findings in scope, open unknowns, triggered follow-ups) and the step prompt:

1. How to prove that `src/instrumentation-client.ts` is in the image, with a guard that also catches the NEXT such
   omission.
2. OB-232 (11-23e): how the scheduled run can count `portal: request_error`, owner `client_error` and `action_skew`
   lines from journald without new privileges; the thresholds; how this sits beside the wrapper-alarm-gaps reasons.
3. OB-236 (11-23e): where the image tag and a client build id can come from at runtime, validated as fixed hex words.
4. The touch points of OB-233, OB-234, OB-237, OB-239, OB-240, OB-242, OB-246 (11-23e) and OB-212, OB-230 (11-23n),
   plus the follow-ups F3 (Stop window), F6 (`onRequestError` semantics) and OB-48/OB-46 (2026-11-13).
5. Design binding, image impact per phase, and a coarse phase cut.

Ids: **(11-23e)** = `context/audits/observability/2026-11-23_1923-portal-client-errors-engine-store-faults.md`,
**(11-23n)** = `context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md`.
No `context/foundation/lessons.md` exists (checked `ls context/foundation/`); the run contract's binding lesson
(Dockerfile copies follow what `src/core` imports; impl-review builds the image) is applied in § 8.

## Summary

- **instrumentation-client gap is real.** `Dockerfile` stage `portal-build` copies six `src/` entries one by one and
  `ls src/` has seven; the missing one is `instrumentation-client.ts`. Next treats the file as optional, so the build
  is green and production ships without the window reporter. Best guard: collapse the six lines to `COPY src ./src`
  (`.dockerignore` excludes nothing under `src/`), plus a Vitest test that parses the `portal-build` block and fails
  when any `ls src/` entry is not covered, plus an `image-smoke.sh` PASS line that greps the built client chunks for
  the reporter's literals `window_error` and `unhandled_rejection`.
- **OB-232: the counter belongs in the daily run, not (only) the check.** `ai-digest-check.timer` fires once a week
  (`OnCalendar=Fri *-*-* 09:15`), so a 24 h window there sees Thu 09:15 → Fri 09:15 only. The daily wrapper runs every
  day at 05:00 as root and can read `journalctl -t ai-digest-portal --since -24h -o cat` with no new privilege. A new
  advisory reason `portal-errors` (stamp still written, exit 2, „ostrzeżenie” mail) gives a next-morning alarm; the
  check run may print the same counts over `-7d` for the Friday view. Proposed thresholds per 24 h: `request_error`
  ≥ 3, owner `client_error` other than `action_skew` ≥ 5, `action_skew` ≥ 3, any `client_error=capped caller=owner`.
- **OB-236: one baked source for both ids.** The sha is known to every builder (`deploy.yml`/`image.yml` labels,
  `prod-deploy-local.sh` `--label`, `ci-local.sh` takes it as an argument) but never passed as a build arg. A
  `portal-build` `ARG` → `NEXT_PUBLIC_*` (inlined into the client) and the same value as runtime `ENV` gives the server
  `tag=` and the client `build=` from one place, with no wrapper reinstall dependency. Server-side validation
  `^[0-9a-f]{40}$`, logged as a 12-hex prefix (or `same`) to stay under `cmd_runs`'s 300-char cut; anything else
  `none|other`. Next's `deploymentId` is rejected: it switches on Next's own skew hard-navigation, which would race
  `guardAction`'s skew notice (asserted by `tests/e2e/action-skew.spec.ts`).
- **Two DESIGN-GAPs drop out.** `remove-source.tsx` `unavailable` can reuse the existing
  `src/app/sources/messages.ts` `unavailable` sentence „Lista źródeł jest niedostępna.”; OB-230 needs a log line only,
  because the engine also runs the image prompt for a dangling pointer (`src/core/settings/effective.ts` `promptOf`),
  so the „Wbudowany” badge is truthful. Remaining new copy: the landing boundary (OB-212) and, if a sentence is added,
  the advisory mail line for `portal-errors`.
- **OB-48 (2026-11-13) is already shipped** (`portal_line` → `check_fail portal-after-setup` when `portal.env` exists
  and the unit is not enabled): close the follow-up.
- **Image affected in phases 1–4; phase 5 only if `src/core/run-notify-failure.ts` changes.**

## Detailed Findings

### 1. `src/instrumentation-client.ts` and the image

- `Dockerfile` stage `portal-build`: `COPY src/app`, `src/core`, `src/components`, `src/lib`, `src/proxy.ts`,
  `src/instrumentation.ts`, then `RUN pnpm exec next build`. `ls src/` = `app components core instrumentation-client.ts
  instrumentation.ts lib proxy.ts`. Not copied: exactly `instrumentation-client.ts`.
- `Dockerfile` stage `runtime` copies `src/core` and `src/lib` (tsx, engine CLI) and the standalone output:
  `.next/standalone` → `/app/portal`, `.next/static` → `/app/portal/.next/static`.
- `.dockerignore` excludes `deploy` except `!deploy/manual-fixtures.ts`, `!deploy/engine-line-fixtures.ts`, and
  `scripts`, `.next`, `Dockerfile`; nothing under `src/`.
- Next 16 docs `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation-client.md`:
  the file is placed in the root or `src/` „to use it” — an optional convention; the build passes without it (proven
  by the green production builds that lack it).
- Bundle evidence (local `.next`, Next 16.4.6, Turbopack, built 2026-11-23 22:59; not an image): a root main chunk
  contains `kind:"unhandled_rejection"` and `window_error`; `/api/client-error` sits in another root chunk.
  `CLIENT_ERROR_KINDS` is tree-shaken from the client (`action_skew` is in no chunk), so on this build the two
  literals come only from `src/instrumentation-client.ts` (`register` handlers `reportClientError({ kind:
  "window_error" … })`, `"unhandled_rejection"`). Caveat: a future client module using `CLIENT_ERROR_KINDS` would
  make the literals appear without the reporter; requiring both literals in the SAME chunk is stronger.
- Existing Dockerfile tests: only `src/core/portal/e2e-crash.test.ts` („AI_DIGEST_E2E_CRASH stays out of the shipped
  files”) reads the `Dockerfile`, for an absent string. No test keeps COPY lines in sync with `src/`.
- `scripts/image-smoke.sh`: `fail()`/`ok()` print `PASS: …`; checks are `docker run --rm --entrypoint <node|sh|find|cat>
  "$img" …` piped to grep; a detached portal on an `--internal` network serves `/api/health`, `/api/health/ready`, `/`,
  `/items`, `/login` and one static asset (`ok "portal static asset 200"`).

**Recommended guard (catches the next omission):**
1. `Dockerfile` `portal-build`: replace the six lines by `COPY src ./src` (test files already ship inside `src/app`
   and `src/core` today, so no new kind of content enters the stage; the runtime stage stays selective).
2. Vitest `scripts/dockerfile-copies.test.ts` (inside the `scripts/**` include): parse `FROM … AS portal-build` up to
   the next `FROM`, collect `COPY src…` sources, assert every `readdirSync("src")` entry is covered (by `src` whole,
   the exact name or a parent); keep an exception list with a reason per entry (empty today). Deliberate break:
   restore the six lines → red on `instrumentation-client.ts`.
3. `scripts/image-smoke.sh`: one `PASS: portal bundle carries the client error reporter` — `sh -c` grep under
   `/app/portal/.next/static/chunks/*.js` for a chunk holding both `window_error` and `unhandled_rejection`.
   Deliberate break: run it against the current production image (`aa58b2d`) → FAIL expected.

### 2. OB-232 — counting portal errors from the journal

Observed:
- Line shapes: `src/core/portal/request-error.ts` `logRequestError` → `portal: request_error route=<render|route|action|
  proxy|other> path=<pattern|other> digest=<d|none> | <Name[ CODE]>` (skips `NEXT_*` digests), called from
  `src/instrumentation.ts` `onRequestError`. `src/core/portal/client-error.ts` `acceptClientError` → `portal:
  client_error kind=<k> route=<r> name=<n> digest=<d> caller=<owner|anon>[ reason=<w>]`; over the cap one
  `portal: client_error=capped caller=<c>` per window; bad body `portal: client_error=refused reason=bad_request
  cause=bad_body caller=<c>`. `action_skew` is a `kind` value (`src/lib/client-error.ts` `CLIENT_ERROR_KINDS`,
  reported by `src/lib/guard-action.ts` `reportActionFailure`), not a separate line.
- **F6 semantics:** `src/core/portal/log.ts` `portalLog` dedups an identical full line for 60 s per process
  (`SEEN_MAX` 256). So a count of `request_error` lines counts distinct (route, path, digest, error) lines with at most
  one per minute per identical line per process — not requests, and not „once per digest per process” as the
  2026-11-15 follow-up assumed. The runbook must say this.
- Journal tag: `deploy/systemd/ai-digest-portal.service` `SyslogIdentifier=ai-digest-portal`; container stdout/stderr,
  the wrapper's `portal: start tag=…` echo and `ExecStopPost` lines all land there.
- Privilege: `ai-digest-check.service` and `ai-digest-daily.service` have no `User=` (root); the wrapper refuses
  non-root; `journalctl` is on `SAFE_PATH`; `mode_alert` already reads `journalctl … -o cat --no-pager`. No new
  privilege is needed.
- Schedule: `deploy/systemd/ai-digest-check.timer` `OnCalendar=Fri *-*-* 09:15 Europe/Warsaw`;
  `ai-digest-daily.timer` `OnCalendar=*-*-* 05:00 Europe/Warsaw`.
- Reason machinery (`deploy/systemd/ai-digest-run.sh`): check mode collects tokens with `check_fail` into
  `RUN_REASONS` (no combined `reasons=` line; each probe prints its own `run: mode=check <key>=…` line; tokens reach
  `record_run --reasons`); `mode_check` order ends `… chat-config`, `record_failed_line`, `step check-sent`, and its
  header comment budgets 580 s of `TimeoutStartSec=10min`. Daily mode uses `add_reason`/`ALERT_REASONS`, prints
  `run: mode=daily alert=… reasons=…`, and `only_advisory_reasons` lists `settings-store|pull-stamp|settings-lost|
  systemctl-unknown|backup-stamp` (must equal `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, which has a
  per-reason `ADVISORY_SENTENCE`).
- wrapper-alarm-gaps patterns (`context/archive/2026-11-23-wrapper-alarm-gaps/plan.md` „Key Discoveries”): new
  fields on separate `run:` lines, never on the `$`-anchored reasons lines; stamps under `$APP_DIR`; shared EREs in
  `deploy/engine-line-fixtures.ts`; tests in `deploy/systemd/ai-digest-run.test.ts` with `stub()` bash stubs on
  `AI_DIGEST_RUN_TEST_PATH` (`AI_DIGEST_RUN_DRY_RUN=1`); its `journalctl` stub prints `journal line N` and needs a
  `-t ai-digest-portal` branch.

Inference / recommendation:
- **Placement:** daily run, advisory reason `portal-errors` (joins `only_advisory_reasons`, `ADVISORY_REASONS`,
  an `ADVISORY_SENTENCE` → DESIGN-GAP row; image affected through `run-notify-failure.ts`). One line
  `run: mode=daily portal_errors=<n> client_owner=<n> skew=<n> capped=<0|1>` before the alert line. Rejected: check
  only with `--since -24h` (sees 1 day of 7); acceptable alternative: check with `--since -7d` and weekly thresholds
  (no `src/core` change, the check INTRO already says „powody w linii `run: mode=check`”). The plan picks; the
  contract wording („check run”) is satisfied in spirit by either, and § 6 of the handoff records it.
- **Count:** `pl="$(run timeout 20 journalctl -t ai-digest-portal --since -24h -o cat --no-pager 2>/dev/null || true)"`,
  `grep -cE '^portal: request_error '`, `grep -cE '^portal: client_error kind=[a-z_]+ .* caller=owner( |$)'` minus
  skew, `grep -cE '^portal: client_error kind=action_skew .* caller=owner'`, `grep -c '^portal: client_error=capped
  caller=owner'` — each `|| true` (`grep -c` exits 1 on zero under `set -e -o pipefail`). Anon lines are not counted
  (a public endpoint; anyone can raise them). Run it only when the portal unit is enabled. Bound it with `timeout 20`
  and add it to the time budget comment.
- **Thresholds** (one owner, lines already deduped 60 s): `request_error` ≥ 3, owner non-skew `client_error` ≥ 5,
  `action_skew` ≥ 3 (one or two after a deploy with open tabs are expected and handled by `StalePageNotice`), owner
  `capped` ≥ 1. Put the four numbers in one place (wrapper constants) and the runbook. What would change them: a first
  month of daily counts in `ssh ad-ops runs`.

### 3. OB-236 — release identity

Observed:
- Server: no tag env. `src/core/portal/config.ts` reads only `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`,
  `AI_DIGEST_ROOT`; `src/core/portal/startup.ts` logs `portal: start config=ok|invalid`. The wrapper `mode_portal`
  echoes `portal: start tag=$TAG manual=…`; `TAG` from `resolve_tag` → `read_tag APP_TAG` (`^[0-9a-f]{40}$`, else
  `die` exit 3). `PORTAL_FLAGS` (`-e HOSTNAME PORT NEXT_TELEMETRY_DISABLED AI_DIGEST_ENGINE_ROOT CLAUDE_CONFIG_DIR
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC AI_DIGEST_MANUAL_DIR`) must equal `scripts/image-smoke.sh` `portal_flags`
  (test „PORTAL_FLAGS, the health command and the health flags equal the image smoke's exactly (impl-review)”).
  `ad-ops-root` `portal_state` already derives `portal_tag=` from `docker inspect .Config.Image` (40 hex).
- Build: `next.config.ts` has no `deploymentId`, `generateBuildId` or `env`. The sha reaches images only as the label
  `org.opencontainers.image.revision` (`.github/workflows/deploy.yml`, `image.yml`; `scripts/prod-deploy-local.sh`
  `--label`); `scripts/ci-local.sh` builds `ad-ci-app:$run` with neither label nor arg but takes the 40-hex sha as
  its argument.
- Next 16: `NEXT_PUBLIC_*` is inlined at `next build` (`…/docs/01-app/…/self-hosting.md`); `deploymentId`
  (`…/05-config/01-next-config-js/deploymentId.md`) adds `?dpl=`, `x-deployment-id` and `data-dpl-id`, exposes
  `process.env.NEXT_DEPLOYMENT_ID` to the client (`next/dist/build/define-env.js`, `next/dist/shared/lib/
  deployment-id.js` `getDeploymentId`) and forces a hard navigation on mismatch. `.next/BUILD_ID` is random per build.
- Client body: `tests/e2e/client-errors.spec.ts` and `client-errors.anon.spec.ts` assert `Object.keys(body).sort()`
  equals `["digest","kind","name","route"]`; adding `build` changes both specs in the same phase.
  `portal-boundary.anon.spec.ts` („… extra fields change nothing”) shows the server ignores unknown fields, so a new
  server can ship before or after the client field.

Recommendation:
- `Dockerfile` `portal-build`: `ARG AI_DIGEST_BUILD_SHA=""` → `ENV NEXT_PUBLIC_AI_DIGEST_BUILD=$AI_DIGEST_BUILD_SHA`
  before `next build`; `runtime`: same `ARG` → `ENV AI_DIGEST_BUILD_SHA`. All four builders pass `--build-arg`
  (`deploy.yml`, `image.yml`, `prod-deploy-local.sh`, `ci-local.sh`). Server reads it in `src/core/portal/config.ts`
  (or a tiny `release.ts`), validates `^[0-9a-f]{40}$`, else `none`. Client sends `build` (inlined constant); the
  server validates the same regex, else `other`, absent `none`. Lines: ` tag=<12 hex|none>` on `request_error` and
  `client_error`, ` build=<same|12 hex|none|other>` on `client_error` (`same` when equal to the server's sha — the
  direct `action_skew` answer). Keeps each line under `cmd_runs`'s `cut -c1-300`.
- Rejected: wrapper `-e AI_DIGEST_APP_TAG` (change.md decision 4) — workable (outside `PORTAL_FLAGS`, so the smoke
  parity test holds), but it gives only the server half, needs the `deploy/` reinstall before any tag appears, and
  the client build id needs a baked value anyway. What would change it: a builder that cannot know the sha.
- Rejected: `deploymentId` (behaviour change: Next's hard reload on skew vs `guardAction`/`StalePageNotice`, untested
  interaction) and `.next/BUILD_ID` (random, cannot be matched to `app_tag`).
- **`cmd_runs` timestamps:** `deploy/ops/ad-ops-root` `cmd_runs` reads `-o cat`. Switching to `-o short-iso` breaks
  every `^`-anchored pattern: `grep -nE "^run: mode=${m} "`, sed `/^ ⨯ /`, `/^docker: Error response from daemon/`,
  `/^docker:/`, `/^(portal: (start|…)|run: mode=portal )/`, the split greps `'^portal: client_error'`, and
  `'^pull: (list|get|ack|store) '`; the ` | Name CODE$` tail rule still matches but would keep the prefix.
  `tr -cd '[:print:]\n'` drops tabs, so no tab separator. Approach: read `-o short-iso`, normalise the prefix with one
  `sed -E 's/^([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}[+-][0-9]{2}:?[0-9]{2}) [^ ]+ [^ ]+: /\1 /'`, then prefix every
  anchored pattern with the same time ERE (one shell variable). Tests: `deploy/ops/ad-ops.test.ts` `describe("runs")`
  — „runs fixed argv only… one journalctl on the wrapper tag” asserts the exact `DRY: journalctl … -o cat` argv and
  changes; the others stub journalctl output and gain a time prefix. Uncertainty: the server's `short-iso` offset
  format (`+0100` vs `+01:00`) depends on the systemd version — the ERE accepts both.

### 4. Client reporter and streams (OB-233, OB-234, OB-239, OB-240, F3)

- `src/lib/client-error.ts` `reportClientError`: key `kind|name|digest|route|reason`; refuses when `sent.has(key) ||
  sent.size >= MAX_SENDS` (10); **`sent.add(key)` before `fetch`** (`keepalive: true`), returns `res.ok`; `catch` →
  `false`, key kept. No unit test of `reportClientError` (`client-error.test.ts` covers words only).
  `STREAM_REASON = /^(http_\d{3}|bad_frame|client)$/`, shared with the server validator.
  → OB-233: add the key only on 2xx, one retry, count attempts toward `MAX_SENDS` so no loop; Vitest with a fetch stub.
- `src/app/items/[id]/chat/run-stream.ts` `runStream`: 401 → `expired`; non-ok/no body → `error` + `http_<n>`;
  after the loop `end ??= "interrupted"` with no fault; `catch` sets `stopped` iff `signal.aborted`, else
  `interrupted` + `fault = "client"` for both a reader/network throw and an `onFrame` throw; `if (fault) report(…)`.
  Tests: `run-stream.test.ts` „turns a throw in onFrame into interrupted with fault client”, „ends interrupted without
  a fault when the stream closes without an end frame” (flips for OB-240), „keeps stopped on abort and reports
  nothing”. → OB-234: separate `network` (fetch/`reader.read` throw) from `client` (`onFrame` throw) and pass the
  caught error as `error`; OB-240: `cut`; both words join `STREAM_REASON`.
- Hooks `use-chat-stream.ts`, `share/use-share-stream.ts`, `settings/use-preview-stream.ts` `stop`: `await
  stopTurnAction(turnId)` in a `try {} catch {}` with no report, then `abort.abort()`. During the await the signal is
  not aborted, so a server end in that window reads as `interrupted`/`client` (F3). → a `stopping` ref set before the
  await and `isStopping` passed to `runStream` (stopped, no report); `reportActionFailure(e)` in the catch (OB-239).
- `src/app/dashboard/manual-run.tsx` `poll`: `if (!res.ok) return;` silent; `catch` silent. No existing kind fits
  (`stream` is SSE). → new kind `poll` in `CLIENT_ERROR_KINDS` with `reason=http_<n>|network`, one report per page
  load, skip when aborted; the kinds test and the server `KINDS` follow (shared constant).

### 5. Server channel (OB-237, OB-230)

- `src/app/api/client-error/route.ts` `POST`: 415 (content type) and 413 (> 1 KiB) answer with no line. → one
  `portal: client_error=refused cause=bad_type|too_large caller=<c>` through `portalLog` (60 s dedup plus the same
  per-window cap bucket as accepted reports, so an anon burst cannot flood).
- `acceptClientError`: caps 20 anon / 60 owner per 10 min per process, one `capped` line per window (`capLogged`). →
  ` dropped=<n>` on the window's capped line, emitted when the window closes or on the next accepted line.
- `portalLog`: no counter of suppressed repeats. → ` suppressed=<n>` on the next emission of the same line after the
  window, or a summary line.
- `src/app/settings/settings-props.ts` `promptView`: `effectiveId = active ? activeId : "default"` silently; the engine
  does the same (`src/core/settings/effective.ts` `promptOf` falls back to `imagePrompt`). → one
  `portal: settings_db=dangling_active kind=<k>` through `portalLog`; the „Wbudowany” badge (`page.tsx`) stays, it
  is truthful. Test in `settings-props.test.ts`.
- `ad-ops-root` `cmd_runs` allow-list already contains `settings_db=` and `client_error` (so `refused`/`dropped=`
  variants pass); `chat_fake=` is missing (logged by `src/core/chat/query-source.ts` `chatQueryFor` as
  `portal: chat_fake=refused`) → OB-242 adds it plus the test „keeps the chat and share portal words…”.

### 6. Views (OB-246, OB-212)

- `src/lib/guard-action.ts` `reportActionFailure` classifies (`action_skew|action_reject`) and returns `void`.
  `share-composer.tsx` calls it in the preview, autosave and send catches and never shows `StalePageNotice`. The
  pattern elsewhere: `const [stale, setStale]` + `{stale && <StalePageNotice />}` (`confirm-delete.tsx` via
  `runConfirm`, `manual-run.tsx` via `callGuarded`). → return the kind from `reportActionFailure`, `stale` in
  share-composer (accepted copy, reused).
- `src/app/sources/remove-source.tsx` `onConfirm` maps `unavailable` (from `sources/actions.ts` when
  `engineRoot(process.env) === null`) to `CONFIRM_FAILED`. `src/app/sources/messages.ts` already has `unavailable:
  "Lista źródeł jest niedostępna."` → map to `messageLines(state)[0]`; **no new sentence, no DESIGN-GAP**.
- Landing: `src/app/landing/landing-imports.test.ts` `violations()` allows only `next/link`, `next`, `react` and
  relative files in `landing/`. `src/lib/client-error.ts` has no imports at all, so widening `ALLOWED` by exactly
  `@/lib/client-error` keeps `src/core` out (the walk would still follow it). Next docs `error.md`: `error.js` wraps the
  `page.js` of its segment, so `src/app/landing/error.tsx` catches `landing/page.tsx`; the URL stays `/`
  (`src/proxy.ts` rewrite), so `routePattern` gives `route=/`. `ErrorView` imports `reading-desk` and is not
  allowed. → own `"use client"` boundary styled under `.signal-landing`/`landing.css`, `reportClientError({kind:
  "boundary"})`, a plain `<a href="/login">Zaloguj</a>`, no dziennik promise. E2E: the crash probe
  (`src/components/reading-desk/e2e-crash.tsx` `E2eCrashProbe`) is mounted only in `src/app/page.tsx` and
  `src/app/login/page.tsx`; a landing render crash needs a landing-local probe (follow-up F7 fires) or a unit test of
  the boundary only.

### 7. Design binding

- `designs/signal/` has no error-state, `unavailable` or dangling-version copy (grep of `DESIGN.md`,
  `APP-HANDOFF.md`, `dist/app/app.js`; `APP-HANDOFF.md` only says to keep empty/error/loading states). Bound views:
  `/items/[id]/share` (existing `StalePageNotice`, accepted copy), `/sources` dialog (existing sentence), landing `/`
  error state (new copy → DESIGN-GAP), dashboard „Ręczny przebieg” and Stop paths (behaviour only).
- Remaining DESIGN-GAP `[human]` rows: (1) landing boundary sentence and „Zaloguj” link (change.md proposal 1);
  (2) the `portal-errors` advisory mail sentence (proposal 4, if the daily placement is chosen). Proposals 2 and 3 of
  change.md are dropped (existing sentence; no badge).

### 8. Image impact (binding lesson)

- `runtime` stage copies all of `src/core` and `src/lib`; `.dockerignore` lets in only two `deploy/` fixtures. A new
  `src/core` import of `src/lib` needs no Dockerfile change; a new `src/core` import of any other `deploy/` file needs
  a `.dockerignore` negation and a `runtime` COPY in the same phase. Every `src/app`, `src/lib`, `src/components`,
  `src/core/portal` edit ships in the image.

## Proposed phase cut (for `/10x-plan`; coarse, vertical)

| # | Phase | Findings | Driver | Full e2e in phase gate | Image |
|---|---|---|---|---|---|
| 1 | Image completeness and release identity: `COPY src ./src`, Dockerfile-copies Vitest guard, `ARG AI_DIGEST_BUILD_SHA` → `NEXT_PUBLIC_AI_DIGEST_BUILD` + runtime `ENV`, `--build-arg` in four builders, `image-smoke.sh` reporter + env PASS lines | NEW instrumentation-client, OB-236 (source) | tdd | no (no view or route change; impl-review builds the image) | yes |
| 2 | Server channel and lines: `tag=`/`build=` on `request_error`/`client_error`, 413/415 `refused` lines, `dropped=`/`suppressed=`, `STREAM_REASON`/`KINDS` gain `network`, `cut`, kind `poll`, `settings_db=dangling_active` | OB-236 (lines), OB-237, OB-230, server half of OB-234/239/240 | tdd | yes (`/api/client-error` route behaviour) | yes |
| 3 | Client reporter and streams: mark after 2xx + one retry, `runStream` `network`/`client`/`cut` with the error, `isStopping` (F3), Stop catches report, manual-run `poll` report, `build` in the body + `client-errors*.spec.ts` key lists | OB-233, OB-234, OB-239, OB-240, F3, OB-236 (client) | tdd | yes (E2E specs change) | yes |
| 4 | Views: share-composer `StalePageNotice`, remove-source `unavailable` (existing sentence), `landing/error.tsx` (+ `ALLOWED` gains `@/lib/client-error`), DESIGN-GAP row for the landing copy | OB-246, OB-212 | impl (e2e for the share skew / landing proof) | yes | yes |
| 5 | Wrapper and ops: `portal-errors` counter + advisory reason + `ADVISORY_REASONS`/sentence, `cmd_runs` time prefix + `chat_fake=`, fixtures, runbook §§ 15–16 (F6 semantics, thresholds), close OB-48 | OB-232, OB-236 (`cmd_runs`), OB-242 | tdd | no | only if `run-notify-failure.ts` changes (daily placement: yes); `deploy/` reinstall after the deploy, never Fri 05:00–09:15 Warsaw |

Compatibility: the server ignores unknown body fields, so phases 2 and 3 ship in either order; an image built
without the build arg logs `tag=none build=none`; the new wrapper greps tolerate an old image (no counts → zero).

## Code References

- `Dockerfile` stages `portal-build`, `runtime` — selective `COPY src/…`; no build `ARG`.
- `.dockerignore` — `deploy` exclusion with two negations.
- `scripts/image-smoke.sh` `ok`/`fail`, `portal_flags` — smoke structure and parity.
- `src/instrumentation-client.ts` — `window_error`, `unhandled_rejection` reporters.
- `src/lib/client-error.ts` `reportClientError`, `CLIENT_ERROR_KINDS`, `STREAM_REASON`, `MAX_SENDS`.
- `src/lib/guard-action.ts` `reportActionFailure`.
- `src/app/items/[id]/chat/run-stream.ts` `runStream`; `run-stream.test.ts`.
- `src/app/items/[id]/chat/use-chat-stream.ts`, `share/use-share-stream.ts`, `src/app/settings/use-preview-stream.ts` `stop`.
- `src/app/dashboard/manual-run.tsx` `poll`.
- `src/app/api/client-error/route.ts` `POST`; `src/core/portal/client-error.ts` `acceptClientError`;
  `src/core/portal/log.ts` `portalLog`; `src/core/portal/request-error.ts` `logRequestError`; `src/instrumentation.ts`
  `onRequestError`.
- `src/app/settings/settings-props.ts` `promptView`; `src/core/settings/effective.ts` `promptOf`.
- `src/app/items/[id]/share/share-composer.tsx`; `src/components/ui/stale-page-notice.tsx`.
- `src/app/sources/remove-source.tsx`, `src/app/sources/messages.ts`.
- `src/app/landing/landing-imports.test.ts` `violations`, `ALLOWED`.
- `deploy/systemd/ai-digest-run.sh` `mode_check`, `check_fail`, `add_reason`, `only_advisory_reasons`, `mode_portal`,
  `PORTAL_FLAGS`, `resolve_tag`, `portal_line`, `mode_alert`.
- `deploy/systemd/ai-digest-{check,daily}.timer` `OnCalendar`; `ai-digest-portal.service` `SyslogIdentifier`.
- `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE`, `INTRO`.
- `deploy/ops/ad-ops-root` `cmd_runs`, `portal_state`; `deploy/ops/ad-ops.test.ts` `describe("runs")`.
- `deploy/systemd/ai-digest-run.test.ts` `stub`.
- `tests/e2e/client-errors.spec.ts`, `client-errors.anon.spec.ts`, `action-skew.spec.ts`, `portal-boundary.anon.spec.ts`.

## Architecture Insights

- Journal words are the alarm interface; the wrapper turns counts into reason tokens, `record-run` stores tokens,
  `notify-failure` maps advisory tokens to sentences. A new reason touches the wrapper constant set,
  `ADVISORY_REASONS` (if advisory) and the runbook in one phase.
- The privacy model holds if every new field is a validated hex word or a fixed word chosen on the server.
- The client reporter is a set of pure modules in `src/lib` (Vitest-testable) plus thin hooks; the E2E specs pin the
  wire body keys, so a wire change and its spec update share a phase.

## Historical Context (from prior changes)

- `context/archive/2026-11-23-wrapper-alarm-gaps/plan.md` — stamps, advisory reasons, separate `run:` lines,
  `deploy/engine-line-fixtures.ts`; supported, reused here.
- `2026-11-15-portal-audit-fixes` F6 („`onRequestError` fires once per digest per process”) — **partial**: the
  dedup is per identical line per 60 s per process (`portalLog`), not per digest per process.
- `2026-11-13-portal-login-readiness` OB-48 („a disabled portal is not an alarm”) — **contradicted now**:
  `portal_line` alarms `portal-after-setup`; close.
- `2026-11-23-portal-client-errors` #7 F4 (`cmd_runs` crowding) — supported as met (split tail 20 + 10).

## Related Research

- `context/archive/2026-11-23-wrapper-alarm-gaps/research.md`.

## Open Questions

- Daily advisory vs weekly check placement of `portal-errors` (recommendation: daily; plan decides and records).
- `dropped=`/`suppressed=` emission point (window close needs a timer or the next line; next-line is simpler, may
  never print if no further line comes) — plan picks.
- Whether the landing boundary gets an E2E render-crash proof (needs a landing-local probe, follow-up F7) or a unit
  render test only.
- Server `short-iso` offset format: confirm on the next `ssh ad-ops runs` after the reinstall.

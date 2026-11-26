# portal-error-alarms Implementation Plan

## Overview

Second change of run `2026-11-23-audit-fixes-2` (owner request 2026-11-23 „scal #111 i #112, potem kolejny run z
poprawkami”), non-roadmap, change `fix:portal-error-alarms`, branch `feat/portal-error-alarms` cut from `main` at
`aa58b2d`. Audit ids carry their report date: **(11-23e)** =
`context/audits/observability/2026-11-23_1923-portal-client-errors-engine-store-faults.md`, **(11-23n)** =
`context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md`.

All twelve in-scope findings close here:

- **Image and release identity** — NEW (found at `/10x-new`): `src/instrumentation-client.ts` is not copied into the
  image, so production has no window reporter; OB-236 (11-23e): error lines cannot be tied to a release, `ssh ad-ops
  runs` has no time.
- **Server channel** — OB-237 (11-23e) silent limits; OB-230 (11-23n) dangling active prompt.
- **Client reporter** — OB-233, OB-234, OB-239, OB-240 (11-23e) and follow-up F3 (Stop window).
- **Views** — OB-246 (11-23e) share skew notice and the `unavailable` removal; OB-212 (11-23n) landing error boundary.
- **Alarm and ops** — OB-232 (11-23e) portal errors never alarm; OB-242 (11-23e) `chat_fake=` hidden.

Binding privacy rule: every new or widened line carries fixed words, counts, positions, validated hex and
` | Name CODE` only; never an address, a message, a query string or user text. The client build id is validated on the
server (`^[0-9a-f]{40}$`) before it reaches a line; anything else becomes a fixed word.

## Current State Analysis

From `research.md` (commit `e11a549`), spot-checked in this step:

- `Dockerfile` stage `portal-build` copies six `src/` entries one by one (`src/app`, `src/core`, `src/components`,
  `src/lib`, `src/proxy.ts`, `src/instrumentation.ts`); `ls src/` has seven; `instrumentation-client.ts` is missing and
  Next treats it as optional, so every build is green. No `ARG`/`ENV` carries the sha; the sha reaches images only as
  the label `org.opencontainers.image.revision` (`deploy.yml`, `image.yml`, `prod-deploy-local.sh`); `ci-local.sh`
  builds `ad-ci-app:<run>` with neither label nor arg.
- `src/core/portal/startup.ts` logs `portal: start config=ok|invalid` (asserted exactly in `startup.test.ts`).
- `src/core/portal/request-error.ts` `logRequestError` → `portal: request_error route= path= digest= | Name CODE`;
  `src/core/portal/client-error.ts` `acceptClientError` → `portal: client_error kind= route= name= digest= caller=[
  reason=]`, one `client_error=capped caller=` per window with no count; `src/app/api/client-error/route.ts` answers
  413/415 with no line; `src/core/portal/log.ts` `portalLog` dedups an identical line 60 s per process with no count.
- `src/lib/client-error.ts` `reportClientError` adds the key before `fetch`, no retry; `STREAM_REASON =
  /^(http_\d{3}|bad_frame|client)$/`; `CLIENT_ERROR_KINDS` shared with the server.
- `src/app/items/[id]/chat/run-stream.ts` `runStream`: no end frame → `interrupted` with no report; one bare `catch`
  → `client` without the error; `stopped` only from `signal.aborted`. The three hooks' `stop` swallow
  `stopTurnAction` throws. `src/app/dashboard/manual-run.tsx` `poll` is silent on non-ok and throws.
- `share-composer.tsx` calls `reportActionFailure` but never shows `StalePageNotice`; `remove-source.tsx` maps
  `unavailable` to `CONFIRM_FAILED`; `src/app/sources/messages.ts` already has `unavailable: „Lista źródeł jest
  niedostępna.”`.
- `src/app/landing/` has no `error.tsx`; `landing-imports.test.ts` allows only `next/link`, `next`, `react`.
  `src/lib/client-error.ts` imports nothing.
- `settings-props.ts` `promptView` falls back to `default` silently for a dangling `activeId`; the engine does the same
  (`src/core/settings/effective.ts` `promptOf`), so the „Wbudowany” badge is truthful.
- `deploy/systemd/ai-digest-run.sh`: no reader of portal lines; `ai-digest-check.timer` fires weekly (Fri 09:15),
  `ai-digest-daily.timer` daily 05:00; `only_advisory_reasons` = `settings-store | pull-stamp | settings-lost |
  systemctl-unknown | backup-stamp`, equal to `src/core/run-notify-failure.ts` `ADVISORY_REASONS` (sync test).
- `deploy/ops/ad-ops-root` `cmd_runs` reads three journals with `-o cat`; every filter is `^`-anchored (`^run:
  mode=<m> `, `^ ⨯ `, `^docker:`, the portal allow-list, `^portal: client_error`, `^pull: …`); the allow-list has no
  `chat_fake=`. Nothing else parses `ssh ad-ops runs` output: `scripts/prod-*.sh` read `ssh ad-ops status` only
  (grep `ad-ops runs` in `scripts/`, `deploy/home/`: no consumer).

## Desired End State

- Every image carries the window reporter; a Vitest guard fails when any `src/` entry is not copied into
  `portal-build`; `scripts/image-smoke.sh` prints `PASS: portal bundle carries the client error reporter`.
- An image built with `--build-arg AI_DIGEST_BUILD_SHA=<40 hex>` (all four builders) logs `portal: start config=ok
  build=<12 hex>`; one built without it starts and logs `build=none`.
- `portal: request_error route=action path=/settings digest=123 tag=3fa1c2d4e5b6 | TypeError` and `portal:
  client_error kind=action_skew route=/settings name=Error digest=none caller=owner tag=3fa1c2d4e5b6
  build=0b9e7d6c5a43` — the skew names the stale release.
- 413/415 leave `portal: client_error=refused reason=bad_request cause=too_large|bad_type caller=<c>`; a closed cap
  window leaves `portal: client_error=dropped caller=<c> dropped=<n>`; a repeat after the dedup window carries
  ` suppressed=<n>`; a dangling prompt pointer logs `portal: settings_db=dangling_active kind=<k>`.
- Reports are marked only after a 2xx (one retry); a stream reports `network`, `client` or `cut` with the error's
  name; a Stop failure and a failing manual-run poll report once; a Stop window end is `stopped`, not a fault.
- The share composer shows the accepted refresh notice on skew; the removal dialog shows „Lista źródeł jest
  niedostępna.” for `unavailable`; a landing crash shows its own boundary with a plain `<a href="/login">Zaloguj</a>`.
- The daily run prints `run: mode=daily portal_errors=<n> client_owner=<n> skew=<n> capped=<n>` and adds advisory
  `portal-errors` over the thresholds; `ssh ad-ops runs` lines start with an ISO time and show `chat_fake=`.

### Key Discoveries:

- `next build` inlines `NEXT_PUBLIC_*` (Next 16 self-hosting doc), so one build `ARG` serves the client constant and,
  as runtime `ENV`, the server — no wrapper `-e`, no reinstall dependency (research § 3).
- `portal-boundary.anon.spec.ts` („… extra fields change nothing”) proves the server ignores unknown body fields, so
  the new `build` field and the new validator ship in either order and survive a rollback.
- `tests/e2e/client-errors.spec.ts` and `client-errors.anon.spec.ts` assert `Object.keys(body).sort()` exactly;
  the wire change and the spec update share Phase 3.
- `cmd_runs` cuts at 300 chars after `tr -cd '[:print:]\n'` (tabs dropped), and the ` | Name CODE$` rule runs before
  the cut; a 25-char time prefix needs the cut widened so the message budget stays 300.
- Wrapper fields go on separate `run:` lines, never on the `$`-anchored `alert=` lines (wrapper-alarm-gaps pattern).
- `src/core/portal/log.ts` already imports `src/lib/client-error.ts` and the `runtime` stage copies all of `src/lib`;
  no phase adds a `src/core` import of a `deploy/` file (import guard row per core phase).

## What We're NOT Doing

- **Check-run placement of OB-232**: the counter lives in the daily run (Autonomous decisions); the Friday check is
  unchanged.
- **No E2E proof of the landing boundary**: no product path crashes the static landing and a probe there would pull
  `src/core` into its module graph (`landing-imports.test.ts`) or need a client build flag in the image; proof is a
  Vitest render test plus the visual gate. Follow-up `2026-11-23-portal-client-errors` #10 F7 is not fired.
- **No client report about the client's own `MAX_SENDS` cap**: reporting that the reporter stopped would be an 11th
  send, which the cap exists to prevent; the server's window cap and `dropped=` cover floods. Runbook § 16 states the
  10-per-page-load cap.
- **No new badge for OB-230** (the badge is truthful; change.md proposal 3 dropped) and **no new sentence for
  `unavailable`** (existing `messages.ts` copy; proposal 2 dropped).
- **No Next `deploymentId`** (it switches on Next's own hard reload on skew, racing `guardAction`/`StalePageNotice`).
- OB-46 (2026-11-13) re-deferred with trigger „a portal hang before its first healthy check seen in the journal”;
  OB-48 (2026-11-13) closed as shipped (`portal_line` → `portal-after-setup`).
- No migration on any track, no roadmap item, no systemd unit file change, no Pi script change, no change to
  already-accepted copy (`ErrorView` texts, `StalePageNotice`, `CONFIRM_FAILED`, „Kod błędu”, existing
  `ADVISORY_SENTENCE` entries).

## Implementation Approach

Six coarse phases. P1 makes the image complete and gives it an identity (Dockerfile, builders, guards). P2 widens the
server channel and its lines (accepts the new words before any client sends them). P3 changes the client reporter and
the wire body, with the E2E key-list specs. P4 changes the three views. P5 is the alarm and ops vertical (wrapper
counter → advisory reason → mail sentence; `cmd_runs` time and allow-list) plus the runbook, `AGENTS.md`, follow-ups and
the seam sweep. P6 adds the browser proofs for the features of P3–P4 (`e2e` driver, after the seam sweep). The image
changes in P1–P5; `deploy/` changes in P5 and reaches the server only by the post-ship reinstall (runbook § 15, never
Friday 05:00–09:15 Warsaw).

## Critical Implementation Details

- **Release words** (`src/core/portal/release.ts`, server-only): `serverBuild(env)` = `AI_DIGEST_BUILD_SHA` when it
  matches `^[0-9a-f]{40}$`, else `null`. Line word `tag=<first 12 hex|none>`. Client word `build=`: absent or `"none"`
  → `none`; not `^[0-9a-f]{40}$` → `other`; equal to the server's sha → `same`; else the first 12 hex. The raw client
  value never reaches a line.
- **Line field order**: `portal: request_error route= path= digest= tag=<w> | Name CODE` (tail stays last);
  `portal: client_error kind= route= name= digest= caller=<c>[ reason=<w>] tag=<w> build=<w>` (`caller=` keeps its
  position, so `caller=owner( |$)` greps hold). ` suppressed=<n>` is inserted before the first ` | ` when the line has
  a tail, else appended; the dedup key is the line without it.
- **Dockerfile layer order**: in `portal-build` the `ARG AI_DIGEST_BUILD_SHA=""` and `ENV
  NEXT_PUBLIC_AI_DIGEST_BUILD=$AI_DIGEST_BUILD_SHA` sit immediately before `RUN pnpm exec next build` (the install
  layer stays cached); in `runtime` the `ARG` + `ENV AI_DIGEST_BUILD_SHA=$AI_DIGEST_BUILD_SHA` sit after the last
  `COPY` (an `ARG` is per stage). Default empty ⇒ `build=none`.
- **Retry rule (OB-233)**: one retry 2 s later on a thrown `fetch` or a 5xx; any 4xx (incl. 429: the server's cap
  window is 10 minutes, a retry 2 s later only meets it again) is a final refusal (key marked, no retry); 2xx marks the
  key; each attempt counts toward `MAX_SENDS` (10); a pair that failed twice leaves the key unmarked (a later identical
  error may try again, still bounded by `MAX_SENDS`). A key is **reserved in an in-flight set** from the first attempt
  until the pair ends, so identical errors raised while a report is in flight (a burst of the same `window_error`) send
  nothing (today's `sent.add` before `fetch` gives that guarantee; marking after 2xx must not lose it); the
  reservation is released only when the pair fails. `keepalive: true` stays. (plan-review F1)
- **`cmd_runs` time prefix**: read `-o short-iso`, normalise `^<ISO> <host> <ident>[pid]: ` to `^<ISO> ` with one sed
  (the ISO ERE accepts `+0100` and `+01:00`; the `[pid]` part is **optional**: `deploy/ops/ad-backup` writes through
  `logger -t ad-backup` without `--id`, so its lines read `<ISO> <host> ad-backup: pull: …`), keep one shell variable
  `TS='[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}[+-][0-9:]{4,5} '` and prefix every anchored pattern with it; the
  ` | Name CODE$` rule is unchanged (end-anchored); `cut -c1-330`. The portal `sed -nE '…'` script is single-quoted
  today, so `$TS` must be spliced in (`'…'"$TS"'…'` or a script built in a variable), not written inside the quotes. A
  line the normalising sed does not match (a `-- Boot … --`/`-- No entries --` marker, an unexpected prefix) keeps its
  host name and must fail every `^$TS` anchor, so it is dropped, never printed (privacy row). (plan-review F2)
- **Daily counter (OB-232)**: only when `systemctl is-enabled ai-digest-portal.service` prints `enabled`;
  `out="$(run timeout 20 journalctl -t ai-digest-portal --since -24h -o cat --no-pager 2>/dev/null)" || rc=$?` (the
  wrapper runs `set -euf -o pipefail`: a bare capture of a failing or timed-out read, exit 124, would end the daily run);
  a non-zero `rc` prints `run: mode=daily portal_errors=unknown` and adds no reason (partial counts are never compared
  with a threshold); each `grep -c … || true` (zero exits 1 under `set -e -o pipefail`). (plan-review F3) EREs in `deploy/engine-line-fixtures.ts`, spelled as in the script:
  `^portal: request_error `, `^portal: client_error kind=[a-z_]+ .*caller=owner( |$)` minus
  `^portal: client_error kind=action_skew .*caller=owner( |$)`, `^portal: client_error=capped caller=owner( |$)`.
  Thresholds (wrapper constants, `≥`): `request_error` 3, owner non-skew `client_error` 5, owner `action_skew` 3, owner
  `capped` 1. Anon lines are never counted (public endpoint).

## Phase 1: Image completeness and release identity (NEW instrumentation-client, OB-236 source)

Driver: tdd
Driver why: the Dockerfile guard, the release reader, the start-line word and the builder argv rows are absent and each has a Vitest home that goes red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`Dockerfile`, `src/core/portal/release.ts`, `startup.ts`). No view or route change;
the phase gate never builds the image (run lesson), impl-review does.

### Changes Required:

#### 1. Copy all of `src/` and guard it

**File**: `Dockerfile` stage `portal-build`; new `scripts/dockerfile-copies.test.ts`

**Intent**: The next optional Next convention file can never be left out of the image again.

**Contract**: the six `COPY src/…` lines become `COPY src ./src` (the `runtime` stage stays selective). The test parses
`FROM … AS portal-build` up to the next `FROM`, collects `COPY src…` sources and asserts every `readdirSync("src")`
entry is covered (whole `src`, exact name or a parent), with an exception list carrying a reason per entry (empty),
and that no `.dockerignore` line excludes `src` or a path under it (a copy the ignore file empties is an omission too;
plan-review F8).
It also asserts the build-arg contract of Critical Implementation Details (ARG default empty, ENV names, order before
`next build` and after the last runtime `COPY`).

#### 2. Build arg and runtime env

**File**: `Dockerfile` (`portal-build`, `runtime`)

**Contract**: `ARG AI_DIGEST_BUILD_SHA=""` → `ENV NEXT_PUBLIC_AI_DIGEST_BUILD` (build) and `ENV AI_DIGEST_BUILD_SHA`
(runtime), per Critical Implementation Details. `e2e-crash.test.ts` („AI_DIGEST_E2E_CRASH stays out of the shipped
files”) stays green.

#### 3. Release reader and start line

**File**: new `src/core/portal/release.ts` (+ `release.test.ts`); `src/core/portal/startup.ts` (+ `startup.test.ts`)

**Intent**: One server-side place that validates the release id; the start line proves which build is running.

**Contract**: `serverBuild(env)`, `tagWord(env)`, `buildWord(client, env)` per Critical Implementation Details;
`portal: start config=<ok|invalid> build=<12 hex|none>` (the exact-line test changes in this phase).

#### 4. Every Docker builder passes the sha

**Files**: `.github/workflows/deploy.yml`, `.github/workflows/image.yml` (`build-args: AI_DIGEST_BUILD_SHA=${{
steps.sha.outputs.sha }}` beside `labels:`), `scripts/prod-deploy-local.sh` (`docker build … --build-arg
"AI_DIGEST_BUILD_SHA=$sha"`), `scripts/ci-local.sh` image job (`docker_ buildx build … --build-arg
"AI_DIGEST_BUILD_SHA=$sha"`, its 40-hex argument); tests `scripts/deploy-workflow.test.ts`,
`scripts/prod-deploy-local.test.ts`, `scripts/ci-local.test.ts`.

**Contract**: the four builders above are the complete list of Docker builds of this image in the repo (grep
`docker build|buildx build|build-push-action` over `scripts/`, `.github/`, `deploy/`). Builds that deliberately pass
no arg and must keep working with `build=none`: the `AGENTS.md` command `docker build --platform linux/amd64 -t
ai-digest:local .` (impl-review), `pnpm build` under `scripts/portal-local.sh` and the Playwright `webServer` (no
Docker; the constant is undefined).

#### 5. Image smoke

**File**: `scripts/image-smoke.sh`

**Contract**: `PASS: portal bundle carries the client error reporter` — one chunk under
`/app/portal/.next/static/chunks/` holds both `window_error` and `unhandled_rejection`; `PASS: build id <12 hex|none>
in env and start line` — `AI_DIGEST_BUILD_SHA` in the image env is empty or 40 hex, and the detached portal's
`docker logs` carry `portal: start config=… build=<the same word>`; anything else is `fail`. `portal_flags` unchanged
(wrapper parity test).

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: Dockerfile-copies test (red on the current six-line Dockerfile, naming `instrumentation-client.ts`); build-arg contract rows; `serverBuild`/`tagWord`/`buildWord` matrix (40 hex, 12-hex prefix, empty, malformed env → `none`; client absent/`none` → `none`, uppercase or short → `other`, equal → `same`, different → prefix); start line with and without the env; builder rows: each of the four builders passes `AI_DIGEST_BUILD_SHA=<the sha>`
- Privacy row: a client value carrying a path or `<script>` → `build=other`, never the raw value
- Deliberate breaks, each red then restored: (a) restore the six `COPY src/…` lines → copies test red on `instrumentation-client.ts`; (b) drop `--build-arg` from `prod-deploy-local.sh` → its builder row red; (c) accept `^[0-9a-fA-F]{40}$` → uppercase row red. Meta-check: (a) the test reads the real `Dockerfile` and the real `src/` listing, so it proves the guard catches the next new entry, not a fixture
- `bash -n scripts/image-smoke.sh`; shellcheck over the AGENTS.md file set clean (Docker, sandbox disabled); actionlint over the three workflows clean (Docker, sandbox disabled)
- Import guard: `grep -rlE "from ['\"](\.\./)+deploy/" src/core src/lib | grep -v '\.test\.ts$'` lists only `src/core/manual/status.ts`
- Gate: lint, typecheck, Vitest = baseline 183 files / 3451 tests + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [reviewer] impl-review builds the image without the arg (`docker build --platform linux/amd64 -t ai-digest:local .`) and runs `scripts/image-smoke.sh ai-digest:local`: all PASS incl. `PASS: portal bundle carries the client error reporter` and `PASS: build id none in env and start line`; deliberate break: the same smoke against an image of `aa58b2d` FAILs the reporter line

**Implementation Note**: phase commit only on the local gate plus shellcheck and actionlint. Rollback: an older wrapper
ignores the new start-line word; an older image has no `build=` (nothing parses it).

---

## Phase 2: Server channel and lines (OB-236 lines, OB-237, OB-230, server half of OB-234/239/240)

Driver: tdd
Driver why: the line fields, refusal lines, counters, new words and the dangling line are absent and the core and route tests drive them red first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (`src/core/portal/*`, `src/lib/client-error.ts` words, `src/app/api/client-error`,
`src/app/settings/settings-props.ts`). Route behaviour changes, so the full E2E suite runs.

### Changes Required:

#### 1. Release words on lines (OB-236)

**File**: `src/core/portal/request-error.ts` `logRequestError`, `src/core/portal/client-error.ts` `acceptClientError`
(+ tests)

**Contract**: field order of Critical Implementation Details; `acceptClientError` reads an optional `build` from the
body and passes it through `buildWord` only.

#### 2. Refusal and drop lines (OB-237)

**File**: `src/app/api/client-error/route.ts` `POST`, `src/core/portal/client-error.ts`, `src/core/portal/log.ts`
`portalLog` (+ tests)

**Intent**: A cut never happens silently, and an anon burst still cannot flood the journal.

**Contract**: 415 → `portal: client_error=refused reason=bad_request cause=bad_type caller=<c>`, 413 →
`cause=too_large`, both counted in the same per-window bucket as accepted reports and through `portalLog` dedup;
`acceptClientError` counts drops per caller window and, on the first call after a window with drops closed, logs
`portal: client_error=dropped caller=<c> dropped=<n>` (lazy: may never print if no later report arrives — runbook);
`portalLog` counts suppressed repeats per line and adds ` suppressed=<n>` to the next emission of that line (placement
in Critical Implementation Details). The `capped` line stays as today (the wrapper counts it).

#### 3. New words (server half of OB-234, OB-239, OB-240)

**File**: `src/lib/client-error.ts` `CLIENT_ERROR_KINDS`, `STREAM_REASON`, new `POLL_REASON` (+ `client-error.test.ts`,
server validator tests)

**Contract**: `STREAM_REASON = /^(http_\d{3}|bad_frame|client|network|cut)$/`; kind `poll` with `POLL_REASON =
/^(http_\d{3}|network)$/`; the server accepts them, the client does not send them yet (P3).

#### 4. Dangling prompt pointer (OB-230)

**File**: `src/app/settings/settings-props.ts` `promptView` (+ `settings-props.test.ts`)

**Contract**: a stored `activeId` with no matching version logs `portal: settings_db=dangling_active kind=<summarise|
summarise-post>` through `portalLog`; the view (badge „Wbudowany”) is unchanged.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: `tag=` on both lines (set, unset); `build=` words on `client_error` incl. a body without `build`; 413 and 415 refusal lines and their bucket (21st anon refusal in a window logs nothing new); `dropped=<n>` after a window with 3 drops, none after a clean window; `suppressed=2` before the ` | ` tail and at the end of a tail-less line, dedup unchanged; `network`, `cut` and kind `poll` accepted, `poll` with `bad_frame` refused; `dangling_active` once per kind, nothing for a valid pointer
- Line-length row: the longest `client_error` and `request_error` lines (max words, both new fields, `suppressed=`) stay ≤ 300 chars
- Privacy rows: an oversize body with an address and a wrong-typed body never put their text on a line; `build` carrying free text → `build=other`
- Deliberate breaks, each red then restored: (a) put ` suppressed=` after the tail → tail row red; (b) drop the 413 line → refusal row red; (c) let the raw `build` through → privacy row red. Meta-check: (c) feeds a real request body through `POST`, so it proves the route-to-line path, not a formatter alone
- Import guard as in Phase 1
- Gate: lint, typecheck, Vitest = baseline + Phase 1 delta + delta, build, smoke 3100, `pnpm exec playwright test` = baseline 109 passed (no spec change; `portal-boundary.anon.spec.ts` and `client-errors*.spec.ts` green)

#### Manual Verification:

- [reviewer] Every new word is chosen on the server; no request text, query string or header value reaches a line; refusal lines cannot exceed the window cap

**Implementation Note**: phase commit only on the local gate incl. E2E. Rollback: the previous image ignores `build`
and the new words (unknown kinds were refused before; a new client is shipped only in P3 of the same image).

---

## Phase 3: Client reporter and streams (OB-233, OB-234, OB-239, OB-240, F3, OB-236 client)

Driver: tdd
Driver why: the retry, the split reasons, the Stop window flag and the poll report are absent and `src/lib` and `run-stream.test.ts` drive them red with a fetch stub first.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (client bundle). The wire body gains `build`, so the two key-list specs change here.

### Changes Required:

#### 1. Mark after 2xx, one retry, build id (OB-233, OB-236)

**File**: `src/lib/client-error.ts` `reportClientError`, new `CLIENT_BUILD` (+ new `report-client-error.test.ts` in
`src/lib`)

**Contract**: retry rule of Critical Implementation Details; body gains `build` = `process.env.NEXT_PUBLIC_AI_DIGEST_BUILD`
when it matches 40 hex, else `"none"`; return value unchanged (`true` only on 2xx).

#### 2. Stream reasons with the error, Stop window (OB-234, OB-240, F3)

**File**: `src/app/items/[id]/chat/run-stream.ts` `runStream` (+ `run-stream.test.ts`)

**Contract**: a `fetch` or `reader.read()` throw → `interrupted` + `reason=network`; an `onFrame` throw → `client`;
a body that ends without an end frame → `interrupted` + `reason=cut` (the test „ends interrupted without a fault…”
flips); the caught error is passed to the report (its `errorName`); new option `isStopping?: () => boolean` — when it
answers true at the end, the result is `stopped` and nothing is reported. Never a report on 401 or abort.

#### 3. Stop failures and the manual-run poll (OB-239, F3)

**Files**: `src/app/items/[id]/chat/use-chat-stream.ts`, `src/app/items/[id]/share/use-share-stream.ts`,
`src/app/settings/use-preview-stream.ts` `stop`; `src/app/dashboard/manual-run.tsx` `poll` (+ a pure helper and its
test where the hook logic is not testable in node)

**Contract**: each `stop` sets a `stopping` ref before `await stopTurnAction(…)`, passes `isStopping` to `runStream`,
and calls `reportActionFailure(e)` in its catch; `poll` reports `kind=poll reason=http_<n>` (non-ok, not 401) or
`reason=network` (throw, not aborted), at most once per page load.

#### 4. Wire specs and smoke

**Files**: `tests/e2e/client-errors.spec.ts`, `tests/e2e/client-errors.anon.spec.ts` (key list
`["build","digest","kind","name","route"]`, `body.build` is `"none"` in the local build); `scripts/image-smoke.sh`

**Contract**: `PASS: client bundle carries the build id` — when the image env holds 40 hex, some client chunk contains
that exact sha; when empty, `PASS: client bundle build id none (image built without AI_DIGEST_BUILD_SHA)`.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: 2xx marks, 500 then 2xx marks after one retry, two throws leave the key unmarked, 400 and 429 mark without retry, an identical report raised while the first is in flight sends nothing (in-flight reservation), `MAX_SENDS` counts attempts (no loop); body `build` 40 hex / `none`; `network` vs `client` vs `cut` with the error name; `isStopping` → `stopped`, no report; Stop catch reports `action_skew`/`action_reject`; poll 502 → one `http_502`, a second failure in the same page load → none, 401 and abort → none
- Spec rows: both key-list specs updated in this phase and green
- Deliberate breaks, each red then restored: (a) add the key before `fetch` again → retry row red; (b) map every throw to `client` → `network` row red; (c) drop `isStopping` from the chat hook → its Stop-window row red. Meta-check: (a) stubs `fetch` to reject once, as a lost keepalive does, so it proves the marking order
- `bash -n scripts/image-smoke.sh`; shellcheck clean (Docker, sandbox disabled)
- Gate: lint, typecheck, Vitest = baseline + Phases 1–2 delta + delta, build, smoke 3100, `pnpm exec playwright test` = baseline 109 passed (two specs edited, none added)

#### Manual Verification:

- [reviewer] No report carries a message, query string or user text; `build` is the inlined constant only

**Implementation Note**: phase commit only on the local gate incl. E2E. Rollback: an older server ignores `build` and
refuses the new reasons (`client_error=refused`), safe degrade.

---

## Phase 4: Views — share notice, removal sentence, landing boundary (OB-246, OB-212)

Driver: impl
Driver why: three small view edits whose risk is rendering, proven by render and mapping tests plus the visual gate rather than a red-first unit loop.
Full e2e in phase gate: yes

### Overview

**Engine image affected: yes** (views). Bound views (profile § 6, `designs/signal/` has no error-state copy):
`/items/[id]/share`, the `/sources` removal dialog, landing `/` error state. One new sentence (DESIGN-GAP).

### Changes Required:

#### 1. Share composer refresh notice (OB-246)

**File**: `src/lib/guard-action.ts` `reportActionFailure` (returns the kind it reported); `src/app/items/[id]/share/
share-composer.tsx` (+ `guard-action.test.ts`)

**Contract**: `const [stale, setStale]` set when the preview, autosave or send catch gets `action_skew`;
`{stale && <StalePageNotice />}` in the composer's form area (accepted copy, layout of the existing notice); the draft
is kept.

#### 2. Removal `unavailable` (OB-246)

**File**: `src/app/sources/remove-source.tsx`, `src/app/sources/messages.ts` (a pure `confirmFailureMessage(state)`
+ test)

**Contract**: `unavailable` → `messages.ts` `unavailable` („Lista źródeł jest niedostępna.”, existing copy); every
other failure keeps `CONFIRM_FAILED`.

#### 3. Landing error boundary (OB-212)

**File**: new `src/app/landing/error.tsx` (`"use client"`, server-free), `src/app/landing/landing.css`,
`src/app/landing/landing-imports.test.ts` `ALLOWED`, new `src/app/landing/error.test.ts` (static render)

**Intent**: A landing crash gives a logged-out visitor a working way to log in, not a link back to the crashing page.

**Contract**: under `.signal-landing`, `--landing-*` tokens only (ui-literals rule); title „Coś poszło nie tak”
(reused), sentence „Nie udało się wyświetlić tej strony. Odśwież ją albo przejdź do logowania.” (`// DESIGN-GAP`),
a plain `<a href="/login">Zaloguj</a>` (not `next/link`: a full navigation out of the broken tree), button „Spróbuj
ponownie” (reused) calling `retry` (Next 16 `error.js` props `{ error, retry }`, as `src/app/error.tsx` does; `reset`
is the documented exception); no „Zgłoszenie trafiło do dziennika” promise; reports once on mount through
`reportClientError({ kind: "boundary", error })` (the route comes from `window.location.pathname`, which is `/` under
the proxy rewrite; `ClientErrorInput` has no `route` field). `error.tsx` imports `./landing.css` itself (today only
`page.tsx` imports it, and the boundary replaces the page) and renders its own `.signal-landing` root. `ALLOWED` gains
exactly `@/lib/client-error` (the walk still follows it and finds no `src/core`). `change.md` gets the DESIGN-GAP
note. (plan-review F4)

### Success Criteria:

#### Automated Verification:

- Rows: `reportActionFailure` returns `action_skew` for the 409 skew shape and `action_reject` otherwise; `confirmFailureMessage("unavailable")` is the `messages.ts` sentence, other states `CONFIRM_FAILED`; landing boundary static render: exactly one `href="/login"` link with text „Zaloguj”, the button, no „dziennik”, root inside `.signal-landing`; `landing-imports.test.ts` green with the one new allowed module and red if `error.tsx` imports `@/components/reading-desk/error-view`
- `scripts/ui-literals.test.ts` and `landing-css.test.ts` green
- Deliberate breaks, each red then restored: (a) import `@/core/portal/config` from `landing/error.tsx` → `landing-imports.test.ts` red; (b) `next/link` for the login link → render row red (it asserts a plain anchor without the Next link marker); (c) map `unavailable` to `CONFIRM_FAILED` again → mapping row red. Meta-check: (a) the import walk reads the real module graph, so it proves the privacy guard still covers the boundary
- Gate: lint, typecheck, Vitest = baseline + Phases 1–3 delta + delta, build, smoke 3100, `pnpm exec playwright test` = baseline 109 passed (`signal-landing.anon.spec.ts`, `portal-landing.anon.spec.ts`, `portal-sources.spec.ts`, `team-summary-share.spec.ts` unchanged and green)

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP sentence of the landing boundary („Nie udało się wyświetlić tej strony. Odśwież ją albo przejdź do logowania.”) with the reused title „Coś poszło nie tak”, link „Zaloguj” and button „Spróbuj ponownie”
- [visual] Landing error page, dark and light, 1280 and 400 px: initial boundary (title, sentence, „Zaloguj”, „Spróbuj ponownie”) and the focus ring on the link; reached on the visual port by a local, uncommitted one-line throw in `landing/page.tsx`, reverted before the next command (`git diff` empty), recorded in the visual review
- [visual] Share composer skew notice, dark and light, 1280 and 400 px: notice shown above the actions with the draft text kept (from the Phase 6 spec's skew route)
- [visual] Removal dialog with „Lista źródeł jest niedostępna.”, dark and light, 1280 and 400 px: sentence in the dialog, focus kept in the dialog (reached by a local, uncommitted stub of `removeSourceAction` returning `unavailable`, reverted)

**Implementation Note**: phase commit only on the local gate incl. E2E. Rollback: views only.

---

## Phase 5: Portal error alarm, runs timestamps, runbook and seam sweep (OB-232, OB-236 runs, OB-242)

Driver: tdd
Driver why: the daily counter, the advisory token, the time prefix and `chat_fake=` are absent and the wrapper and `ad-ops` Vitest harnesses run the real scripts red first.
Full e2e in phase gate: no

### Overview

**Engine image affected: yes** (`src/core/run-notify-failure.ts` `ADVISORY_REASONS`/`ADVISORY_SENTENCE`);
**`deploy/` affected: yes** (`ai-digest-run.sh`, `ad-ops-root`, `engine-line-fixtures.ts`, runbook). Last impl/tdd
phase: carries the seam sweep.

### Changes Required:

#### 1. Daily counter and advisory reason (OB-232)

**File**: `deploy/systemd/ai-digest-run.sh` new `portal_errors_line`, `mode_daily`, `only_advisory_reasons`,
constants `PORTAL_REQUEST_ERRORS_MAX=3`, `PORTAL_CLIENT_OWNER_MAX=5`, `PORTAL_SKEW_MAX=3`, `PORTAL_CAPPED_MAX=1`
(+ `deploy/systemd/ai-digest-run.test.ts`, its `journalctl` stub gains a `-t ai-digest-portal` branch)

**Contract**: per Critical Implementation Details; prints `run: mode=daily portal_errors=<n> client_owner=<n>
skew=<n> capped=<n>` before the alert line (only when the portal unit is enabled; otherwise no line), any count at or
over its threshold → `add_reason portal-errors`; `only_advisory_reasons` gains `portal-errors`; the time budget comment
gains the 20 s read.

#### 2. Mail sentence and parity

**File**: `src/core/run-notify-failure.ts` `ADVISORY_REASONS`, `ADVISORY_SENTENCE` (+ test)

**Contract**: `portal-errors`: „Portal zapisał w ostatnich 24 h błędy ponad próg (linia `run: mode=daily
portal_errors=`); szczegóły: `ssh ad-ops runs`, runbook § 16.” (`// DESIGN-GAP`); existing entries byte-identical.

#### 3. Fixtures and seam rows

**File**: `deploy/engine-line-fixtures.ts`

**Contract**: the four EREs; seam rows (in `src/core/portal/*.test.ts`) build real lines with `logRequestError` and
`acceptClientError` (owner, anon, skew, capped, with the new `tag=`/`build=`/`suppressed=` fields) and assert which
ERE each matches; old-image lines (no `tag=`) match too.

#### 4. `ssh ad-ops runs` timestamps and `chat_fake=` (OB-236, OB-242)

**File**: `deploy/ops/ad-ops-root` `cmd_runs` (+ `deploy/ops/ad-ops.test.ts` `describe("runs")`)

**Contract**: per Critical Implementation Details for all three journals (`ai-digest-run`, `ai-digest-portal`,
`ad-backup`): every `^`-anchored pattern (`^run: mode=<m> `, `^ ⨯ `, `^docker: Error response from daemon`,
`^docker:`, the portal allow-list, `^portal: client_error` split, `^pull: (list|get|ack|store) `) gains `$TS`; the
allow-list gains `chat_fake=`; `cut -c1-330`. The test „runs fixed argv only… one journalctl on the wrapper tag” changes
to `-o short-iso`; stubbed outputs gain the systemd prefix in both offset spellings. `cmd_status` unchanged.
Consumers checked: nothing in `scripts/` or `deploy/home/` parses `ssh ad-ops runs` (only humans and
`install-ops.test.sh`, whose runs line stays green).

#### 5. Runbook, guides, follow-ups

**Files**: `deploy/README.md` §§ 13, 15, 16; `AGENTS.md` (Client errors bullet, `ssh ad-ops runs`, the build arg,
`image-smoke` PASS lines, daily reasons); `context/changes/portal-error-alarms/follow-ups/review-fixes.md`;
`context/changes/portal-error-alarms/change.md`

**Contract**: § 16 states what the counter counts (distinct lines, at most one identical line per 60 s per process —
answers F6 of `2026-11-15-portal-audit-fixes`), the four thresholds, `tag=`/`build=` (12-hex prefix, `same`, `none`,
`other`), `dropped=` (lazy), `suppressed=`, the client's 10-per-page-load cap, `chat_fake=`, `dangling_active`, times in
`ssh ad-ops runs`; § 13 the four builders pass `AI_DIGEST_BUILD_SHA`; § 15 the reinstall. Follow-ups: closes OB-48
(2026-11-13), F4 and F3 of `2026-11-23-portal-client-errors`, F6 of `2026-11-15-portal-audit-fixes`; re-defers OB-46
(2026-11-13) and F7 with `Trigger:` lines.

### Success Criteria:

#### Automated Verification:

- New rows written first, seen red, green after: counts 0/2/3 `request_error` (3 → `portal-errors`), 4/5 owner `client_error`, anon lines never counted, 3 `action_skew`, one owner `capped`; portal unit not enabled → no line, no read; journal read failing or timing out (stub exit 1 and 124) → `portal_errors=unknown`, no reason, the daily run's exit and stamp unchanged; advisory: `portal-errors` alone writes `last-daily-ok` and gives the „ostrzeżenie” subject; advisory sync row (`only_advisory_reasons` = `ADVISORY_REASONS`); `cmd_runs` with `+0100` and `+01:00` prefixes keeps every filter (per-mode tails, ` ⨯ `, docker, allow-list, split, pull — the `ad-backup` stub without `[pid]`), drops a `-- Boot … --` marker and any line whose host prefix was not normalised (the host name never printed), shows `portal: chat_fake=refused`, cuts free text after ` | ` as before, never longer than 330
- Seam rows: real portal lines (new and old image) against the fixture EREs
- Privacy row: a portal line with free text after the allow-listed word still loses everything but `Name CODE` after ` | `; the counter line holds four integers only
- Deliberate breaks, each red then restored: (a) count `caller=anon` too → anon row red; (b) leave `^run: mode=` unprefixed → per-mode tail row red (no line kept); (c) add `portal-errors` only to the bash `case` → sync row red. Meta-check: (b) runs the real `ad-ops-root` over a stubbed `short-iso` journal, so it proves the anchors, not the fixture
- shellcheck over the AGENTS.md file set clean; `docker run --rm -v "$PWD:/src:ro" ubuntu:24.04 bash /src/deploy/ops/install-ops.test.sh` green (both Docker, sandbox disabled)
- Seam-sweep greps: each new word (`tag=`, `build=`, `dropped=`, `suppressed=`, `dangling_active`, `chat_fake=`, `portal_errors=`, `portal-errors`, `AI_DIGEST_BUILD_SHA`) hits `deploy/README.md` and the file that prints or reads it; `.claude/skills/10x-autonomous-run/scripts/validate-rule-files.sh` PASS; `grep -c Trigger: context/changes/portal-error-alarms/follow-ups/review-fixes.md` ≥ 2
- Import guard as in Phase 1
- Gate: lint, typecheck, Vitest = baseline + Phases 1–4 delta + delta, build, smoke 3100; E2E skipped (`Full e2e in phase gate: no`)

#### Manual Verification:

- [human] Owner accepts the DESIGN-GAP sentence `ADVISORY_SENTENCE["portal-errors"]` („Portal zapisał w ostatnich 24 h błędy ponad próg (linia `run: mode=daily portal_errors=`); szczegóły: `ssh ad-ops runs`, runbook § 16.”)
- [human] Owner accepts the alarm policy: daily placement, advisory (not alarm), window 24 h, thresholds `request_error` ≥ 3, owner `client_error` (non-skew) ≥ 5, owner `action_skew` ≥ 3, owner `capped` ≥ 1, anon never counted
- [reviewer] Seam sweep: runbook, `AGENTS.md`, script comments, `change.md` and follow-ups match the code of Phases 1–5; no address, host or tailnet name in the diff
- [reviewer] (CI at ship) ci-local on the PR head: `image` job green — built with `--build-arg AI_DIGEST_BUILD_SHA=<sha>` — with `scripts/image-smoke.sh` PASS lines `PASS: portal bundle carries the client error reporter`, `PASS: build id <12 hex> in env and start line`, `PASS: client bundle carries the build id` (and the existing ones incl. `PASS: usage track in the image`); `ops-check` shellcheck clean ending `ALL PASSED` (`scripts/ci-local.sh --log <40-hex sha> image|ops-check`)
- [human] Post-ship (orchestrator): reinstall `deploy/` after the verified deploy (runbook § 15), outside Friday 05:00–09:15 Warsaw
- [human] Post-ship: the first `portal: start config=ok build=<12 hex>` matching `app_tag` and the first `tag=`/`build=` on a `request_error` or `client_error` line in `ssh ad-ops runs`, with ISO times after the reinstall
- [human] Post-ship: the first real `portal: client_error kind=window_error` line in `ssh ad-ops runs` (proves the reporter in the production image); the first daily `run: mode=daily portal_errors=` line after the reinstall

**Implementation Note**: phase commit only on the local gate plus the two Docker checks. Rollback: an older image under
the new wrapper prints the same counts (lines without `tag=` match); an older wrapper ignores the new token; between
deploy and reinstall the new image runs under the previous wrapper (no counter, no times yet).

---

## Phase 6: Browser proofs of the reports and the share notice

Driver: e2e
Driver why: the share skew notice and the stream/poll reports are browser behaviours built in Phases 3–4 that only a real page with intercepted requests shows.
Full e2e in phase gate: yes

### Overview

**Engine image affected: no** (specs only). Specs follow `context/foundation/test-stack.md` § E2E and the existing
`action-skew.spec.ts` interception pattern; `support/test.ts` is the import source; no `playwright.config.ts` change.

### Changes Required:

#### 1. Share skew notice

**File**: `tests/e2e/action-skew.spec.ts` (new test)

**Contract**: `portal-error-alarms: a skewed share action keeps the draft, shows the refresh notice and reports
action_skew` — reach the share page as `team-summary-share.spec.ts` does (E2E fake chat), skew the Server Action
(409 shape), assert the accepted notice text, the kept draft and one report `kind=action_skew` with `build`.

#### 2. Stream cut and poll reports

**Files**: new `tests/e2e/stream-reports.spec.ts` (stream cut); `tests/e2e/manual-run.spec.ts` (poll, new test)

**Contract**: `portal-error-alarms: a chat stream that ends without an end frame reports stream cut` (fulfil the chat
route with an SSE body holding `meta` and one `delta`, no end frame; the chat shows its existing failure sentence; one
report `kind=stream reason=cut`; no write reaches the engine); `portal-error-alarms: a failing manual-run poll reports
poll http_502 once` (fulfil `GET /api/manual-run` with 502 after a start; exactly one report in the page load). The
poll test lives in `manual-run.spec.ts`, under its `mode: "serial"` and `resetSpool` `beforeEach`/`afterAll`: a start
writes one request file into the shared E2E spool, and a separate file would run in parallel (`fullyParallel: true`)
with that spec's `requests()` length assertions. (plan-review F5)

### Success Criteria:

#### Automated Verification:

- Each new spec seen red by a deliberate break before its commit: (a) remove `StalePageNotice` from the share composer → share spec red; (b) restore `end ??= "interrupted"` without a reason → cut spec red; (c) drop the once-per-load flag → poll spec red (two reports). Meta-check: each break reverts a Phase 3–4 product line, not the spec's own fixture
- `pnpm exec playwright test` = baseline 109 + 3 passed; ports 3102 and 3103 free after
- Gate: lint, typecheck, Vitest = baseline + Phases 1–5 delta (no new rows), build, smoke 3100

#### Manual Verification:

- [reviewer] Specs import from `support/test.ts`, reach no internet, assert visible text plus the report body's fixed words, and keep every existing selector

**Implementation Note**: commit `test(portal-error-alarms): …` only after each spec's break went red.

---

## Testing Strategy

### Unit Tests:

- Dockerfile copies and build-arg contract; release words; start line; builder argv; line fields, refusals, `dropped=`,
  `suppressed=`; new words; dangling pointer; reporter retry; `runStream` reasons and Stop window; hook catches;
  mapping and boundary render; notify-failure sentence and the advisory sync row.

### Integration Tests:

- `deploy/systemd/ai-digest-run.test.ts` runs the real wrapper (DRY_RUN, stubbed `journalctl`/`systemctl`) over
  portal lines produced by the real `src/core/portal` formatters; `deploy/ops/ad-ops.test.ts` runs the real
  `ad-ops-root` over a stubbed `short-iso` journal; `install-ops.test.sh` in Docker; image smoke at impl-review (no
  arg) and in ci-local (with arg).

### Manual Testing Steps:

1. Visual gate of Phase 4 (three views, both themes, 1280 and 400 px).
2. After the deploy and reinstall: `ssh ad-ops runs` for `build=`, `tag=`, ISO times, `portal_errors=` (Phase 5 rows).

## Performance Considerations

One bounded (`timeout 20`) journal read of 24 h per daily run; the client retry adds one request at most per report.

## Migration Notes

None on any track. The new image tolerates the previous wrapper and vice versa (rollback notes per phase).

## References

- Research: `context/changes/portal-error-alarms/research.md`; identity: `context/changes/portal-error-alarms/change.md`
- Audits: (11-23e) and (11-23n) reports named in the Overview
- Format examples: `context/archive/2026-11-23-wrapper-alarm-gaps/plan.md`, `context/archive/2026-11-23-portal-client-errors/plan.md`
- Precedents: `deploy/engine-line-fixtures.ts`, `tests/e2e/action-skew.spec.ts` `skewActions`, `src/app/dashboard/usage-card.test.ts` (static render)
- No `context/foundation/lessons.md` exists (checked); the run contract's binding lesson (Dockerfile copies follow
  what the build needs; impl-review builds the image) is applied in Phase 1 (whole `src/` copy + guard) and by the
  import guard and the `[reviewer]` image rows.

## Open Risks & Assumptions

- `dropped=` is lazy: a window whose drops are never followed by another report prints no count (the `capped` line
  still shows the cap was hit).
- The daily 24 h window and the 05:00 timer can split one evening's burst across two mornings or count it once
  partially; the thresholds are a first guess, revisited after a month of `portal_errors=` lines.
- The server's `short-iso` offset spelling is version-dependent; the ERE accepts both and the first post-reinstall
  `ssh ad-ops runs` confirms it.
- Between deploy and reinstall: lines carry `tag=`/`build=` at once (image), but `ssh ad-ops runs` shows no times and
  the daily counter does not run until the reinstall.
- The visual gate reaches two states by local uncommitted edits (no product path); the edit must be reverted before
  any other command.

## Known risks

(From `reviews/plan-review.md`.)

- **F6 noise**: owner `client_error` counts `kind=stream|poll reason=network` too, so a phone on a flaky network can
  pass the threshold of 5 without a portal fault. Kept (a network word is still owner-visible failure); the owner's row
  5.10 and a month of `portal_errors=` lines decide whether `reason=network` leaves the count.
- **F7 follow-ups checked and not fired** (record in Phase 5 `follow-ups/review-fixes.md`): `2026-11-23-engine-store-faults`
  OB-221 escalation (trigger: a change to `mode_daily`/`mode_check` **stamps**; Phase 5 adds a counter line and an
  advisory reason, no stamp) and `2026-11-23-portal-client-errors` #8 F5 (trigger: a new settings or test-mail
  **result** word; `settings_db=dangling_active` is a state word of the props reader, not a `SETTINGS_REFUSALS` or
  `TEST_MAIL_CODES` result).
- **F9 Phase 5 size**: the heaviest phase (wrapper counter, mail sentence, seam rows, `cmd_runs` with every `ad-ops`
  runs stub re-prefixed, runbook/`AGENTS.md`/follow-ups, seam sweep, Docker checks). If the agent nears its context
  limit it commits sub-steps 1–4 on green and returns `NEEDS_CONTINUATION` for sub-step 5 and the sweep.

## Autonomous decisions

- **OB-232 placement: daily run, advisory `portal-errors`, 24 h.** Rejected: the Friday check with 24 h (sees one day
  in seven), the check with `-7d` and weekly thresholds (alarm up to a week late), an alarm token (a non-advisory
  daily reason would withhold the daily stamp and raise the Friday check for a portal fault that does not affect the
  digest). Why: next-morning visibility with the existing advisory machinery. Would change: owner preferring no daily
  „ostrzeżenie” mail (then the check with `-7d`).
- **Thresholds** `request_error` ≥ 3, owner non-skew `client_error` ≥ 5, owner `action_skew` ≥ 3, owner `capped` ≥ 1
  per 24 h, anon never counted (research § 2). Why: one owner, lines deduped 60 s, one or two skews after a deploy are
  expected and handled by `StalePageNotice`. Would change: a month of daily counts, or the owner's answer to the
  `[human]` row.
- **OB-236 source: baked `ARG AI_DIGEST_BUILD_SHA`** for client and server, passed by all four builders; 12-hex
  prefix on lines. Rejected: wrapper `-e` (server half only, needs the reinstall), `deploymentId` (behaviour change),
  `.next/BUILD_ID` (random). Would change: a builder that cannot know the sha.
- **Release word on `portal: start`** (` build=`) — the cheapest proof that an image built without the arg logs
  `build=none`. Would change: a parser of the exact start line appearing (none today: only the runbook quotes it).
- **`cmd_runs` cut widened 300 → 330** so the time prefix does not eat the message budget. Would change: owner wanting
  the old width.
- **Landing boundary reports through `@/lib/client-error`** (the import guard gains exactly that module) and is proven
  by a static render test, not E2E. Why: `src/lib/client-error.ts` imports nothing; a landing crash probe would breach
  the landing's module graph or ship a test flag. Would change: a landing crash path in production, or F7's probe
  rework.
- **Visual states by local uncommitted edits** for the landing boundary and the removal `unavailable` (no product
  path reaches them); the share notice from the Phase 6 route. Would change: a test-only probe that passes the
  landing import guard.
- **Retry rule**: one retry after 2 s on throw/5xx; every 4xx incl. 429 final (plan-review F1); an in-flight
  reservation keeps identical concurrent reports to one send. Would change: evidence of reports lost on
  `pagehide` (then a queue flushed on the next success).
- **`dropped=` lazy (next call after the window), `suppressed=` on the next emission.** Rejected: timers in the
  route process. Would change: a lost count seen in practice.
- **Six phases**, drivers tdd/tdd/tdd/impl/tdd/e2e, Full e2e no/yes/yes/yes/no/yes; the seam sweep in P5 (last
  impl/tdd), the e2e phase after it. Rejected: research's 5-phase cut without a separate e2e phase (the browser proofs
  need P3 and P4 built first).
- Reused copy instead of new sentences: `messages.ts` `unavailable`, „Coś poszło nie tak”, „Spróbuj ponownie”,
  „Zaloguj”. New sentences: landing boundary and `ADVISORY_SENTENCE["portal-errors"]`, each a `[human]` row.
- Skill's interactive steps (complexity, questions, phase approval, clipboard, brief review) skipped: unattended run;
  answers from research, `change.md`, the handoff and the step prompt. Roadmap untouched (non-roadmap change).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Image completeness and release identity (NEW instrumentation-client, OB-236 source)

#### Automated

- [x] 1.1 New rows (Dockerfile copies red on instrumentation-client.ts, build-arg contract, release words matrix, start line, four builder argv rows) written first, seen red, green after — d77d3ca
- [x] 1.2 Privacy row: free-text client build → build=other — d77d3ca
- [x] 1.3 Deliberate breaks: six COPY lines restored, build-arg dropped from prod-deploy-local.sh, case-insensitive hex — each red then restored, meta-check recorded — d77d3ca
- [x] 1.4 bash -n image-smoke.sh; shellcheck and actionlint clean (Docker, sandbox disabled) — d77d3ca
- [x] 1.5 Import guard: only src/core/manual/status.ts imports deploy/ — d77d3ca
- [x] 1.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — d77d3ca

#### Manual

- [x] 1.7 [reviewer] impl-review image built without the arg: image-smoke all PASS incl. reporter and build id none; aa58b2d image FAILs the reporter line — 7f8cfd5 (impl-review)

### Phase 2: Server channel and lines (OB-236 lines, OB-237, OB-230, server half of OB-234/239/240)

#### Automated

- [x] 2.1 New rows (tag= and build= on lines, 413/415 refusals and bucket, dropped=, suppressed= placement, network/cut/poll words, dangling_active) written first, seen red, green after — b186896
- [x] 2.2 Line-length row: longest lines ≤ 300 chars — b186896
- [x] 2.3 Privacy rows: oversize/wrong-typed bodies and free-text build never on a line — b186896
- [x] 2.4 Deliberate breaks: suppressed= after the tail, 413 line dropped, raw build let through — each red then restored, meta-check recorded — b186896
- [x] 2.5 Import guard as in Phase 1 — b186896
- [x] 2.6 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, Playwright 109 passed — b186896

#### Manual

- [x] 2.7 [reviewer] Every new word chosen on the server; no request text reaches a line; refusal lines bounded by the window cap — 7f8cfd5 (impl-review)

### Phase 3: Client reporter and streams (OB-233, OB-234, OB-239, OB-240, F3, OB-236 client)

#### Automated

- [x] 3.1 New rows (mark after 2xx, one retry, 4xx incl. 429 final, in-flight reservation, MAX_SENDS counts attempts, body build, network/client/cut with error name, isStopping, Stop catch reports, poll once per load) written first, seen red, green after — 46507c4
- [x] 3.2 Spec rows: both client-errors key-list specs updated and green — 46507c4
- [x] 3.3 Deliberate breaks: key before fetch, every throw client, isStopping dropped — each red then restored, meta-check recorded — 46507c4
- [x] 3.4 bash -n image-smoke.sh; shellcheck clean — 46507c4
- [x] 3.5 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, Playwright 109 passed — 46507c4

#### Manual

- [x] 3.6 [reviewer] No report carries a message, query string or user text; build is the inlined constant only — 7f8cfd5 (impl-review)

### Phase 4: Views — share notice, removal sentence, landing boundary (OB-246, OB-212)

#### Automated

- [x] 4.1 Rows: reportActionFailure kind, confirmFailureMessage mapping, landing boundary static render, landing-imports with one new allowed module — 8be908a
- [x] 4.2 ui-literals and landing-css tests green — 8be908a
- [x] 4.3 Deliberate breaks: core import in landing/error.tsx, next/link login link, unavailable → CONFIRM_FAILED — each red then restored, meta-check recorded — 8be908a
- [x] 4.4 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100, Playwright 109 passed — 8be908a

#### Manual

- [x] 4.5 [human] Owner accepts the DESIGN-GAP landing boundary sentence with the reused title, link and button — decyzja właściciela 2026-11-24: akceptuję bez zmian
- [x] 4.6 [visual] Landing error page, dark and light, 1280 and 400 px (local uncommitted throw, reverted) — reviews/visual-review.md
- [x] 4.7 [visual] Share composer skew notice, dark and light, 1280 and 400 px, draft kept — reviews/visual-review.md
- [x] 4.8 [visual] Removal dialog unavailable sentence, dark and light, 1280 and 400 px (local uncommitted stub, reverted) — reviews/visual-review.md

### Phase 5: Portal error alarm, runs timestamps, runbook and seam sweep (OB-232, OB-236 runs, OB-242)

#### Automated

- [x] 5.1 New rows (counter thresholds, anon never counted, unit not enabled, failed/timed-out read → unknown, advisory stamp and subject, advisory sync, cmd_runs both offset spellings, chat_fake=, tail rule, cut 330) written first, seen red, green after — 49d4dde
- [x] 5.2 Seam rows: real portal lines (new and old image) against the fixture EREs — 49d4dde
- [x] 5.3 Privacy row: free text after an allow-listed word cut to Name CODE; counter line integers only — 49d4dde
- [x] 5.4 Deliberate breaks: anon counted, unprefixed ^run: mode=, portal-errors only in bash — each red then restored, meta-check recorded — 49d4dde
- [x] 5.5 shellcheck clean; install-ops.test.sh container test green (Docker, sandbox disabled) — 49d4dde
- [x] 5.6 Seam-sweep greps: every new word in README and its printing/reading file; validate-rule-files.sh PASS; ≥ 2 Trigger: lines in follow-ups — 49d4dde
- [x] 5.7 Import guard as in Phase 1 — 49d4dde
- [x] 5.8 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 green; E2E skipped — 49d4dde

#### Manual

- [x] 5.9 [human] Owner accepts the DESIGN-GAP sentence ADVISORY_SENTENCE["portal-errors"] — decyzja właściciela 2026-11-24: akceptuję bez zmian
- [x] 5.10 [human] Owner accepts the alarm policy: daily advisory, 24 h, thresholds 3 / 5 / 3 / 1, anon never counted — decyzja właściciela 2026-11-24: akceptuję bez zmian
- [x] 5.11 [reviewer] Seam sweep: runbook, AGENTS.md, comments, change.md and follow-ups match Phases 1–5; no address, host or tailnet name — 7f8cfd5 (impl-review)
- [x] 5.12 [reviewer] (CI at ship) ci-local image job built with the build arg green with image-smoke PASS lines (reporter, build id, client bundle build id, usage track) and ops-check shellcheck clean ending ALL PASSED — CI ci-local@c091742
- [x] 5.13 [human] Post-ship: reinstall deploy/ after the verified deploy (orchestrator, runbook § 15), outside Friday 05:00–09:15 Warsaw — 2026-11-24: zrobione (deploy/ przeinstalowany; ssh ad-ops runs 04:01Z: run: mode=daily backup_ok=1h, portal_errors=0, alert=no)
- [x] 5.14 [human] Post-ship: first portal: start build=<12 hex> matching app_tag and first tag=/build= on an error line, with ISO times in ssh ad-ops runs — decyzja właściciela 2026-11-26: portal: start build=<12 hex> zgodny z app_tag przy każdym starcie od 24.11 (ISO czasy w ssh ad-ops runs); tag=/build= na linii błędu zamknięte na testach i E2E, bo błędu nie było (H-027)
- [x] 5.15 [human] Post-ship: first real client_error kind=window_error line and first run: mode=daily portal_errors= line — decyzja właściciela 2026-11-26: run: mode=daily portal_errors= (12 pól) codziennie od 26.11; client_error kind=window_error zamknięte na testach i E2E, bo błędu nie było (H-028)

### Phase 6: Browser proofs of the reports and the share notice

#### Automated

- [x] 6.1 Each new spec (share skew notice, stream cut, poll http_502 once) seen red by its deliberate break before the commit, meta-check recorded — 773d9f7
- [x] 6.2 Playwright baseline 109 + 3 passed; ports 3102 and 3103 free after — 773d9f7
- [x] 6.3 Gate: lint, typecheck, Vitest baseline + delta, build, smoke 3100 — 773d9f7

#### Manual

- [x] 6.4 [reviewer] Specs import from support/test.ts, reach no internet, assert visible text and fixed report words, keep every existing selector — 7f8cfd5 (impl-review)

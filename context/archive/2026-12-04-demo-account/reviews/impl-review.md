<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: demo-account Implementation Plan

- **Plan**: context/changes/demo-account/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-12-04
- **Verdict**: APPROVED (after the review fixes)
- **Findings**: 0 critical, 3 warnings (all fixed), 7 observations

Written by the `/10x-impl-review demo-account` step of run `2026-12-04-audit-batch`. Three inputs: a drift agent over the six phases' „Changes Required” and „What We're NOT Doing”, a seams/patterns/docs agent, and this step's own security review (surface map below, live probe, rollback proof, re-run suites).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | PASS (one recorded ADAPT, F3) |
| Scope Discipline | PASS |
| Safety & Quality | PASS (F1 fixed; follow-ups 7–8) |
| Architecture | PASS |
| Pattern Consistency | WARNING (F6, follow-up 8) |
| Success Criteria | PASS |

## Security surface map (from the code, not the plan)

Every entry point of `src/` and what a demo session (`ai_digest_demo` / `__Host-ai_digest_demo`) gets. Enumerated by `find src/app -name page.tsx -o -name layout.tsx -o -name route.ts` and every `"use server"` file (no inline `"use server"` exists).

| Entry | Guard | Demo gets |
|---|---|---|
| `/` (`page.tsx` `Dashboard`) | `requireViewer` | redacted: `redactUsage` (type has no cost field), `toDemoWire` (`log: null`), `ManualRun readOnly` (no poll), no demo tile (`demoTileFor` owner only) |
| `/sources` | `requireViewer` | real list (not private), add form `readOnly`, `DisabledDelete` stand-in |
| `/settings` | `requireViewer` | `DemoSettingsSections` over `settingsProps(…,"demo")`: example recipients, prompt metadata only, pool without USD, subscriber counts |
| `/guests` | `requireViewer` | `DEMO_GUEST_ROWS` examples, `listGuestsView` never called, `contactsProps` null |
| `/items`, `/items/[id]` | `requireReader` | items (same as a guest), `chatForRole` → static `ExampleChat`, `chatProps` never called |
| `/items/[id]/share` | proxy `demoRedirect` → `/items/[id]` (307) + `requireOwner` | redirect |
| `/landing`, `/login`, `/login/verify`, `/newsletter/*` | open | `/login` → `/` (proxy) |
| 26 owner Server Actions (sources, settings ×10, guests ×6 incl. `removeDemoContactAction`, chat ×4, share ×3, `startManualRun`) | `await requireOwner()` first | redirect `/items`, nothing runs |
| `sendDemoSampleAction` | `requireDemo()` first, no argument | sample to the session row's address only |
| `logout` | `requireReader` | ends and clears all three cookies |
| `requestLink`, `confirmLogin` | open | `safeNextPath` unchanged (no open redirect) |
| `/api/items/[id]/chat`, `/api/items/[id]/share`, `/api/settings/preview`, `/api/manual-run` | `routeSession("owner")` | 403 `{"error":"forbidden"}` |
| `/api/demo/request` GET/HEAD/POST | open (`demoRequestOpen`) | door |
| `/api/client-error`, `/api/newsletter/*`, `/api/tester-request`, `/api/health*` | unchanged open doors | — |

No owner datum or owner mutation is reachable by demo. Cookie minting: a demo cookie is set only by `confirmLogin` after `consumeToken` in `demo.db` (hash lookup); each cookie name is checked only against its own store, so a demo token can never prove owner or guest (old and new `sessionRole` both answer `null` for a demo token placed in the owner or guest slot). Removal ends the session (`sessionContact` JOINs `contacts`, and the `ON DELETE CASCADE` deletes the rows: now asserted, F4). Journal: no line carries an address or token (live probe: 0 `@` in `portal:` lines). CSRF: the door requires `Origin` = `PORTAL_PUBLIC_URL` after the honeypot, like the other JSON doors; Server Actions keep Next's own origin check. Link token: base64url, not URL-encoded but URL-safe.

## Live evidence (this step, never `data/`)

- **Door + confirm + pages + sample against the local SMTP sink** (standalone build of the fixed tree on 3100, sink on 3101, root seeded by `tests/e2e/support/engine-seed.ts` under the scratchpad, markers planted: stored recipient, prompt body, invited guest, seeded chat thread; all three confirmed present in `settings.db`/`guests.db` with `sqlite3`): door `Origin: https://evil.example` → 403, no consent → 400, `GET` → `{"open":true}`, accepted → 202, link mail `To:` the typed address; cookie `ai_digest_demo httpOnly=true sameSite=Lax exp_days=7`; `/`, `/sources`, `/settings`, `/guests`, `/items`, `/items/e2eVidNoCap01`, `?thread=1`: 200, strip present, **leaks=[]** (HTML with the inline RSC payload, markers: recipient, guest, prompt body, owner login address, `USD`, the seeded chat title/question/answer); share → 307 `/items/e2eVidNoCap01`; the four owner routes → 403; `/login` → 307 `/`; sample → one mail `To: zzreview-demo@example.org`, subject `[Próbka] AI Digest W49 · wtorek — …`, no `List-Unsubscribe`, no owner section; second press → 0 mails, „już wysłana”; logout → no cookie left, `demo: counts … sessions=0`. Journal: `demo_request=refused reason=origin cause=mismatch`, `demo_request=refused reason=consent`, `demo_request=accepted`, `login_confirm result=ok role=demo`, `demo_sample=sent`, `demo_sample=capped reason=contact`.
- **CLI on real SQLite**: absent store `demo: counts store=absent` / `demo: prune store=absent` exit 0; after the probe `demo: counts contacts=1 new7d=1 sessions=0`, `demo: contact first_entry=2026-12-04 entries=1 address=…` (list only), `demo: prune deleted=0 contacts=1`, `remove nobody@…` → `result=not_found` exit 1, `remove not-an-address` → `result=invalid` exit 1, `remove <contact>` → `result=ok` exit 0, `demo bogus` → usage exit 2.
- **Wrapper step for real**: `deploy/systemd/ai-digest-run.sh daily` in its dry-run mode with a `docker` stub that forwards only the `demo`/`newsletter` steps to the real CLI on a temp root holding `demo.db` (every other step a no-op; no Claude, no network): `demo: prune deleted=0 contacts=0`, `run: mode=daily step=demo-prune exit=0`, no `demo-prune` reason. Same wrapper with the previous image's code (worktree at `ce38697`): `Unknown command: demo`, `step=demo-prune exit=2`, reasons `demo-prune,…` (advisory), `last-daily-ok` written — the rollback row of the plan's table, observed.
- **Migration / rollback** (`demo-migrations/0001` only): a root holding real `ai-digest.db`, `chat.db`, `settings.db`, `guests.db`, `editions.db`, `runs.db` and a `demo.db` with a live demo session. The previous image's code (`ce38697`): `sessionRole` with the demo token as guest, as owner, or with no owner/guest cookie → `null` (logged out); `checkReadiness` → `ready=yes`, no `demo` line, every store `ok`; `backup` → `integrity=ok`, snapshot `data/` = `ai-digest.db chat.db settings.db` (no demo); `guests list`, `newsletter counts`, `settings show`, `check-sent` run normally. New image with the old `deploy/`: the old parsers answer `ready=yes problems=none` for a body with the two new lines (`deploy/readiness-fixtures.ts` rows, green in Vitest) and the old wrapper has no `demo-prune` step (retention one day late). Row 1.7 grep: 0 hits.

## Suites (re-run in this step, sandbox off)

| Suite | Before fixes (`49742469`) | After fixes (`2b39d6b0`) | Baseline (main `ce38697`) |
|---|---|---|---|
| lint + format | OK | OK | OK |
| typecheck | OK | OK | OK |
| Vitest | 266 files / 5368 tests | 267 / 5372 | 251 / 5122 → +16 files / +250 tests (slice +15/+246, review +1/+4) |
| build + smoke 3100 | build OK | build OK, `portal-local: ok` | OK |
| E2E (`CI=true`, full) | 152 passed + 1 flaky | 153 passed, no retry | 142 → +11 (3 phase 3 anon, 8 phase 6) |

The flaky of the first run is `team-summary-share.spec.ts:39` (`share` project, 30 s timeout, passed on retry): it **recurred**, not touched by this diff, and it is the known flaky of open issue #143 („Niestabilny test E2E: team-summary-share.spec.ts:39”), so the lesson's condition holds; the ship step names #143 in the CI row.

## Deliberate breaks re-executed

1. Phase 2 (tdd) RED evidence: `requireOwner` changed to redirect only `role === "guest"` → RED `session.test.ts > the demo role > requireOwner sends a demo session to /items` (1 failed / 32); `role-guard-scan.test.ts` stayed green, as the plan's meta-check says (the scan checks the call, not the body). Restored.
2. New row (F4): `ON DELETE CASCADE` removed from `sessions` in `0001_demo.sql` → RED `removeContact > ends that contact's session…` (on `count("sessions")`) and `prune > deletes a contact 366 days…`. Restored, 18/18 green. Before F4 the removeContact row asserted only through `sessionContact`'s JOIN.
3. E2E phase: the four breaks of handoff §3 (phase 6) were not re-run; the full suite passing with the real specs plus the live probe's marker scan stands in. Plan row 6.2 cites them.

## Plan row 1.5 (`.immediate()` in `consumeToken`)

**Accepted as a recorded limitation** (follow-up 6), not proved. The criterion's own „or” clause is met: the phase-1 meta-check states why one process cannot separate the two outcomes (better-sqlite3 is synchronous; across processes, without `.immediate()` WAL turns the second writer's `UPDATE` into `SQLITE_BUSY_SNAPSHOT`, with it the second waits and answers `invalid` — both a failed second consume) and names the stronger proof (two real processes). The single-use property also holds without it (`used_at IS NULL` in the `SELECT` inside the transaction). Row ticked with this note.

## Findings

### F1 — Sample action told the visitor the wrong thing on a server-side refusal or an uncertain send

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/app/demo-actions.ts` `ANSWER` / `sendDemoSampleAction`; `src/lib/demo-sample.ts` `TEXT`
- **Detail**: every `refused` (incl. `reason=config|file|compose`) showed „Sesja demo wygasła…”, and `uncertain` showed „Spróbuj ponownie” although `reserveSample` had already spent the slot (the retry always answers „już wysłana dziś”). The three server-side refusals are also not counted in the daily `faults=`.
- **Fix**: non-session refusals map to `failed`; new code `uncertain` („Nie wiemy, czy próbka dotarła. Sprawdź skrzynkę — następna jutro.”, under DESIGN-GAP 8, owner row 5.9); `src/app/demo-actions.test.ts` (new, 4 rows: guard first, only the cookie's token passed, the refusal mapping, no retry after uncertain). The alarm gap → follow-up 7.
- **Decision**: FIXED (`2b39d6b0`) + follow-up 7

### F2 — AGENTS.md and the runbook no longer matched the code in seven places

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence (row 5.10 seam sweep)
- **Location**: `AGENTS.md` (demo bullet, `src/app/` bullet, guest bullet), `deploy/README.md` § 16
- **Detail**: door pairs `GET|POST` (code: `GET|HEAD|POST`), door order (switch is first), `demo_db=` grammar (`error` without `op=` from the door and read pass; `unavailable` never emitted), `logout.ts` „two session cookies”, `callerFromCookieHeader` „owner|guest|anon”, readiness „`sources_channels=` as its last line” (now `demo=`), a lost connector in the `src/proxy.ts is the gate` sentence; `follow-ups/review-fixes.md` #1 named the deleted `NavRole`.
- **Fix**: each line corrected; README `demo_db=` grammar aligned.
- **Decision**: FIXED

### F3 — The door checks the switch before type, size and body

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/core/demo/door.ts` `handleDemoRequest`
- **Detail**: plan: 415 → 413 → 400 → 404 (switch). Code: 404 first (`door.test.ts` „answers 404 first”). A closed door now reveals nothing about request validation, which is stricter; no handoff recorded it. ADAPT accepted; AGENTS.md now states it (F2).
- **Decision**: ACCEPTED (ADAPT)

### F4 — The removal test proved the JOIN, not the cascade

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `src/core/db/demo.test.ts` `removeContact`
- **Detail**: the row asserted `sessionContact(...) === null`, which `sessionContact`'s JOIN on `contacts` answers even without `ON DELETE CASCADE`.
- **Fix**: `count("sessions")` and `count("tokens")` are 0 after the removal; break 2 above turns it red.
- **Decision**: FIXED

### F5 — Stale comments after the third role

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `src/app/session.ts` `requireOwner`/`routeSession` JSDoc, `src/proxy.ts` `decide` comment, `src/app/proxy.test.ts` title, `src/app/guests/guests-props.ts` `DEMO_GUEST_ROWS` (labelled DESIGN-GAP 9, the guests example rows are DESIGN-GAP 6/D11)
- **Fix**: comments corrected.
- **Decision**: FIXED

### F6 — Demo store fault handling is thinner in the owner operations than at the door

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: `src/core/demo/operations.ts` `removeDemoContact`/`pruneDemo`; `src/core/run-demo.ts` `list`/`remove`; `src/core/demo/sample.ts` (FK race); `src/app/guests/guests-view.tsx` `GuestsView`; `PORTAL_ERROR_EREs.fault` `demo_db=unavailable`
- **Detail**: no `dropDemoHandle` on a non-busy fault; no ` | Name CODE` tail on `list`/`remove` faults; a contact removed mid-sample logs a counted `failed reason=store`; the owner's contacts hide when the guests store is unavailable; one dead ERE alternative.
- **Fix**: follow-up 8 with its trigger.
- **Decision**: DEFERRED (follow-up 8)

### F7 — Five planned `readOnly` leaves were replaced by server stand-ins

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: `src/app/settings/demo-sections.tsx` (`DemoRecipients`, `DemoPrompt`), `src/app/sources/sources-view.tsx` (`DisabledDelete`) instead of `prompt-editor.tsx`, `version-list.tsx`, `recipients-form.tsx`, `preview-pane.tsx`, `remove-source.tsx`
- **Detail**: stronger than planned (no client leaf, no prop of those leaves ever ships for demo); the owner markup is pinned by `src/app/shell/owner-markup.test.ts`.
- **Decision**: ACCEPTED

### F8 — The demo settings builder still loads prompt bodies into server memory

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: `src/app/settings/settings-props.ts` `demoSettingsProps` → `readSettingsState`
- **Detail**: none reaches the props (serialisation tests, live probe). Already follow-up 5.
- **Decision**: DEFERRED (follow-up 5)

### F9 — Recurring flaky in the full E2E suite

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `tests/e2e/team-summary-share.spec.ts:39`
- **Detail**: failed once at 30 s and passed on retry in this step's full run, as in phase 6; not in this diff; known flaky with open issue #143, so it does not block (lesson).
- **Decision**: ACCEPTED (issue #143)

### F10 — Phase-6 E2E breaks not re-run here

- **Severity**: 🔎 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: `tests/e2e/demo-readonly.spec.ts`, `demo-sample.spec.ts`
- **Detail**: the handoff quotes four RED breaks with their assertions (marker in `/settings` HTML, `toHaveURL(/items/)`, share redirect, `mailsTo(sample address)`); each names a discriminating assertion. This step re-ran a tdd break and a new store break instead and probed the same properties live.
- **Decision**: ACCEPTED

## Reviewer rows

- 1.7 ticked (0 hits, plus the runtime rollback proof above). 2.8 ticked (`sessionRole`, `callerFromCookieHeader`, `logout`, proxy all owner > guest > demo; phase-2 commit changes no owner action or route, only `login/actions.ts` `confirmLogin`). 4.9 ticked (every demo branch in a server file; no client leaf of the diff imports `src/core`; `usage-imports`/`manual-imports` green). 5.10 ticked after F2/F5. 6.4 ticked (specs write under `$AI_DIGEST_E2E_DIR/root` only, `demo-markers.ts`/`edition-send.ts` refuse the repo `data/`; `example.org` sink-only addresses; 3 demo links per run: entry, readonly, sample; `demo-sample` last).
- `(CI at ship)` rows left open: 1.8 (`image`, sibling `PASS: guests track in the image`), 5.11 (`ops-check`, `ALL PASSED`), 5.12 (`gate`, `Test Files  251 passed (251)`), 6.5 (`e2e`, `142 passed (3.1m)`): each line confirmed in `.ci-local/2277b2ac72f20bcd950388f67e18f746a9b5a397/<job>.log`. Expected at ship: gate 267 files, e2e 153 (152 + the #143 flaky at most).

MERGE: CLEAR — no open critical; the three warnings are fixed (F1, F2, F4), the rest are recorded follow-ups or accepted; the security surface map finds no owner datum or mutation reachable by a demo session, and every suite is green against baseline + delta.

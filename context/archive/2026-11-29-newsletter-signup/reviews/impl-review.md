<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: newsletter-signup Implementation Plan

- **Plan**: context/changes/newsletter-signup/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5, 6
- **Date**: 2026-11-29
- **Verdict**: APPROVED (after the two fixes below; NEEDS ATTENTION before them)
- **Findings**: 1 critical, 2 warnings, 5 observations (2 fixed in code, 1 docs fix, 1 `[human-review]`, rest recorded)

Reviewed as a security reviewer (first public write without login), against the code of `git diff 77c14f9...HEAD`, not
the phase reports. Claims were checked with unit rows and a scratch run of the standalone build on port 3100 with a
temporary `AI_DIGEST_ROOT` (SMTP pointed at a closed port; server stopped after). No lessons file exists (nothing to
apply). The skill's two sub-agents were not spawned: the step prompt fixed the exact checks (a)–(h), so the code was
read directly (handoff §6).

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING (F3, toast drift, `[human-review]`) |
| Scope Discipline | PASS |
| Safety & Quality | PASS after F1, F2 (FAIL before) |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | PASS |

## Security checks (a)–(h)

- **(a) Gate.** `src/core/portal/gate.ts` `newsletterOpen` is set-equality on path and method. Scratch run (standalone,
  logged out): `POST /api/newsletter/subscribe` reaches the route (400 for a bad body); `GET|HEAD|OPTIONS|PUT|DELETE|PATCH`
  of it → 401; `/API/…`, `%73ubscribe`, `subscribe%2F`, `subscribe;x`, `subscribe/..%2Fconfirm`, `/api/newsletter`,
  `/api/newsletter/x` → 401; a trailing slash or `//` gets Next's own 308 to the canonical path (then the same rules);
  pages: `GET|HEAD /newsletter/confirm` 200 with `cache-control: private, no-store` and `referrer-policy: no-referrer`,
  `OPTIONS|POST|PUT` and `/Newsletter/confirm`, `%63onfirm`, `/newsletter`, `confirmx`, `confirm/x` → 307 to `/login`.
  No opened route returns data (`202 {}`, a relative 303 with a fixed state word, or an empty error status).
  `src/app/role-guard-scan.test.ts` `OPEN_ROUTES`/`OPEN_PAGES` list the three routes and two pages.
- **(b) No oracle.** `src/core/newsletter/door.ts` `handleSubscribe` order: type 415, size 413, shape 400, config 503
  (before any store access), Origin 403, honeypot 202 (nothing stored), consent 400, address 400, process window 429,
  then `src/core/db/newsletter.ts` `recordSignup` in one `.immediate()` transaction: prune, global cap, pending cap, and
  only then the lookup. New, pending-quiet, repeat, case variant and confirmed all answer `202 {}` (scratch run and
  door rows). 503 only for config (every address) or a store fault (every address). Origin on sign-up: missing, `null`,
  foreign and a trailing-slash origin all 403 (scratch run); door: foreign 403, missing and `null` pass (F1 of the plan
  review). Body cap 1 KiB streamed (`readBoundedBody`). Window slot `Symbol.for("ai-digest.portal.public-form")` on
  `globalThis`: the 11th counted sign-up in the scratch run was 429; the honeypot did not count. Residual timing
  difference (INSERT vs nothing) is the plan's accepted Known risk.
- **(c) Tokens.** `randomBytes(32)` base64url (256 bit); the confirm token stored as SHA-256 hex; confirm is one
  `UPDATE … WHERE confirm_hash=? AND state='pending' AND confirm_expires_at > ? AND count < cap` inside an immediate
  transaction (a used token answers `ok` and changes nothing); 7-day expiry in the UPDATE itself. Raw unsubscribe token:
  its holder can delete exactly that one row (pending or confirmed) and nothing else: it cannot confirm, read the
  address or reach any other row; it is in every mail to that address (S-08) and, with the people backup enabled, in
  the snapshot and the Pi copy, whose reader could unsubscribe everyone (recorded under `[human]` row 6.6). F5 below.
- **(d) No address leaves.** Scratch-run journal: only fixed words (`newsletter_signup=accepted|failed|capped reason=window|refused reason=…`,
  `newsletter_unsubscribe=ok|unknown|refused reason=origin`); `grep -iE 'probe|example'` over the server log: 0 lines.
  Door rows drive every path with `leak-probe@example.org` and a static grep of the `portalLog` calls; the CLI echoes no
  address; backup `meta` carries counts only; the form leaf sends no client-error report; the confirm/unsubscribe URLs
  carry the token only and the 303 Location a state word only. Landing: `landing-imports.test.ts` `ALLOWED` gains only
  `@/lib/newsletter-signup`; smoke `PASS: / renders the landing` and `a bogus session gets the landing` (the rewrite
  keeps `private, no-store`).
- **(e) Retention.** `recordSignup` prunes first; `deploy/systemd/ai-digest-run.sh` `mode_daily` runs
  `step newsletter-prune no no 120 newsletter prune`; `daily_alerts` turns any rc ≠ 0 into the advisory
  `newsletter-prune` before the generic `<name>-exit<rc>`; `only_advisory_reasons` and `ADVISORY_REASONS` match
  (wrapper test), the sentence is a DESIGN-GAP (F6).
- **(f) Backup.** Without the enable file the snapshot's file names and `SHA256SUMS` names are today's set and pass the
  frozen old wrapper/pull regexes (`run-backup.test.ts`); `meta` gains two lines `guests_db=…`/`newsletter_db=…`, which
  nothing parses (docs said „exactly as before”: corrected). The new `<name>_db=too_new` skip was **silent** (exit 0, stamp
  written, no line, no alarm): after a rollback a settings/chat/share/usage store would drop out of every snapshot and
  the 7/30-day retention would age the last good copy out unnoticed → F2, fixed.
- **(g) Owner removal.** `removeSubscriberAction` calls `requireOwner()` first (role-guard scan, action rows), logs
  `newsletter_admin=remove result=<word>` only; CSRF posture is Next's built-in Server Action Origin/Host check (same as
  every other owner action). Toast: F3.
- **(h) Docs.** AGENTS.md and runbook §§ 15–17 name every route, command (`newsletter counts|remove|prune`), env flag
  (`AI_DIGEST_BACKUP_PEOPLE`), enable file (`/opt/ai-digest/backup-people`), owner step order and journal word; fixed in
  this step: AGENTS.md cited „FR-020…” (now US-03, FR-025, FR-028), the meta wording, the door window wording, and the
  new backup skip line. Row 5.9 ticked.

## Findings

### F1 — A junk-token flood blocks every real unsubscribe

- **Severity**: ❌ CRITICAL (run triage: HIGH — breaks the PRD guardrail „wypis zawsze działa”)
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/newsletter/door.ts `handleDoor`
- **Detail**: `windowAllows("newsletter_door")` ran before the token was read and counted every POST: 60 junk POSTs per
  10 minutes (0.1 req/s, any script can set `Origin: null`) answered `429` to every valid confirm and unsubscribe for
  everyone. With 256-bit tokens the window protects nothing against guessing; its only effect was the denial.
- **Fix**: run the operation first and count only `unknown`/`expired` results in the window; a valid token is never
  refused. Row „a junk-token flood never blocks a valid link” in `door.test.ts` (70 junk POSTs, then 429 for junk,
  `ok` confirm and `done` unsubscribe for the real tokens). Deliberate break (count every result): row red, restored.
- **Decision**: FIXED — 9074221

### F2 — A newer optional store drops out of the backup silently

- **Severity**: ⚠️ WARNING (run triage: HIGH — silent loss of a backed-up store after a rollback)
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/run-backup.ts `runBackup`, deploy/systemd/ai-digest-run.sh `mode_backup`
- **Detail**: the phase-5 change (filters-prompts-model #8) turned „newer store fails the snapshot” (loud) into „left out
  with `meta` `<name>_db=too_new`” (exit 0, stamp written, nothing on stdout, no alarm, no status key).
- **Fix**: `runBackup` prints `backup: skipped=<names> reason=too_new`; the wrapper reads it in `step` (fixed grammar
  `[a-z]{1,20}` list, max 10), publishes and stamps as before, then prints
  `run: mode=backup skipped=<names> reason=too_new alert=yes` and finishes 2 (OnFailure mail, record reason
  `backup-too-new`). Rows in `run-backup.test.ts` (chat, guests, newsletter, and „no store skipped: one line only”) and
  `ai-digest-run.test.ts` (alarm after publish and stamp; an off-grammar line is no alarm). Deliberate break (alarm
  branch disabled): wrapper row red, restored. Installer container test `ALL PASSED`, shellcheck clean.
  - Strength: keeps the rest of the snapshot (the reason for #8) and makes the skip loud.
  - Tradeoff: one alarm mail per night until the image matches the store again (intended).
  - Confidence: HIGH — same `OUT_FILE` pattern as `friday_alerts`.
  - Blind spot: reaches the server only with the reinstall of `deploy/` (follow-up 5).
- **Decision**: FIXED — 5e15e66

### F3 — Removal closes the dialog without the planned toast

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/app/settings/remove-subscriber.tsx `RemoveSubscriber`
- **Detail**: plan Desired End State and Phase 4 say „toast on success”; the code uses `ConfirmDelete`, which starts
  the message rule on the press and settles `null` on success („a deletion has no sentence of its own”), exactly like
  `src/app/sources/remove-source.tsx` `RemoveSource`. Against `src/lib/action-message.ts` this is legal (start clears,
  settle null, refusals stay inline in the dialog), and the counts revalidate, the field clears and the focus moves to
  the section heading. Unlike a source row, though, nothing disappears from view, so the success is less obvious.
- **Fix**: none now; `[human-review]` decision and `[human]` row 6.14. Would change: the owner wanting „Usunięto”
  (then `ConfirmDelete` gains an optional success sentence, used by both removals).
- **Decision**: ACCEPTED — `[human-review]`

### F4 — Docs drift: PRD refs, „meta exactly as before”, door window

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: AGENTS.md (newsletter bullet), deploy/README.md § 16 „Zapis na newsletter”, § 17
- **Fix**: corrected in 5e15e66.
- **Decision**: FIXED — 5e15e66

### F5 — „To nie ja — usuń” re-arms the per-address quiet window

- **Severity**: 💬 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/db/newsletter.ts `unsubscribe`, `recordSignup`
- **Detail**: the quiet window lives on the row the unsubscribe deletes, so a harasser can mail a victim again right
  after each „usuń”; bounded by the global 20 per 24 h.
- **Fix**: follow-up 4 (Trigger: S-08).
- **Decision**: DEFERRED — follow-ups/review-fixes.md § 4

### F6 — The `newsletter-prune` advisory sentence had no acceptance row

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/core/run-notify-failure.ts `ADVISORY_SENTENCE`
- **Fix**: `[human]` row 6.13 added.
- **Decision**: FIXED (row added)

### F7 — Process windows remain a shared starvation point

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/core/portal/public-form.ts `windowAllows`
- **Detail**: a bot passing the Origin check can still hold the sign-up window (10 per 10 minutes) for everyone; already
  the plan's Known risk (F6 of the plan review), visible as `newsletter_signup=capped reason=window`. No new action.
- **Decision**: ACCEPTED (Known risks)

### F8 — Next's trailing-slash 308 carries an absolute Location

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: framework behaviour (before `src/proxy.ts`)
- **Detail**: `POST /api/newsletter/subscribe/` gets `308 Location: http://<request host>/api/newsletter/subscribe`; the
  host is the request's own (Caddy's public host in production), so no loopback leak through our door; our own 303s stay
  relative (plan-review F3). No action.
- **Decision**: ACCEPTED

## Success criteria observed in this step

| Command | Result |
|---|---|
| `node_modules/.bin/vitest run --passWithNoTests` (sandbox disabled) | before fixes 242 files / 4666 tests; after 242 / 4670 (+4 rows) passed |
| `pnpm lint`, `pnpm format:check`, `pnpm exec next typegen && pnpm exec tsc --noEmit` | pass |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | pass, `portal-local: ok` |
| `pnpm exec playwright test --reporter=list` (ports 3102/3103 free first) | 137 passed (2.2m), no flaky |
| shellcheck (CI job command), `docker run … install-ops.test.sh` | clean; `ALL PASSED` |
| `[reviewer]` rows 1.6, 5.8, 6.3 | CI at ship (not observable here) |

MERGE: CLEAR — the two HIGH findings (door window denial, silent backup skip) are fixed with tests in 9074221 and 5e15e66, the gate (lint, typecheck, 4670 unit, build, smoke, 137 e2e, installer, shellcheck) is green, and the rest is owner review (`[human]` 5.10–6.14) or follow-ups with triggers.

<!-- PLAN-REVIEW-REPORT -->
# Plan Review: newsletter-signup Implementation Plan

- **Plan**: context/changes/newsletter-signup/plan.md
- **Mode**: Deep (claims checked inline against the code, no sub-agent; run 2026-11-28-m3)
- **Date**: 2026-11-29
- **Verdict**: REVISE → SOUND after the fixes below
- **Findings**: 1 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | PASS |
| Blind Spots | FAIL → PASS after F1–F4 |
| Plan Completeness | WARNING (F5, F7) |

## Grounding

Paths 14/14 ✓ (`src/proxy.ts`, `src/core/portal/gate.ts`, `src/app/role-guard-scan.test.ts`, `src/app/landing/landing-imports.test.ts`,
`src/app/landing/landing-css.test.ts`, `src/app/settings/{settings-sections,settings-props,settings-imports}.test.ts`,
`src/core/run-backup.test.ts`, `deploy/systemd/ai-digest-run.test.ts`, `deploy/home/ai-digest-pull.test.ts`, `deploy/ops/ad-ops.test.ts`,
`src/core/portal/journal-seam.test.ts`, `tests/e2e/signal-landing.anon.spec.ts`); symbols ✓ (`clientErrorOpen`, `guestRedirect`,
`landingRewrite`, `LANDING_HEADER`, `OPEN_PATHS`, `OPEN_ROUTES`/`OPEN_PAGES`/`OPEN_ACTIONS`, `ALLOWED`, `SECTIONS` (6 entries),
`normaliseGuestAddress`, `MAX_TOKEN_LENGTH`, `GUEST_LINK_LIMITS`, `STEP_EXTRA_ENV`, `SNAP_FILE_RE`/`SUMS_LINE_RE` (wrapper and pull),
`read_proxy_file`, `mode_daily`, `mode_backup`, `AI_DIGEST_BACKUP_USAGE`, `PORTAL_ERROR_EREs.fault`, `ADVISORY_REASONS`/`ADVISORY_SENTENCE`,
`cmd_status` `backup_timer=`, `cmd_runs` allow-list, Playwright projects `anon`/`feedback`/`chromium` `testIgnore`, `PORTAL_PUBLIC_URL: baseURL`,
mailbox `/login/verify` regex); brief↔plan ✓; Progress↔Phase ✓ (6/7/4/5/11/12 = 45, every phase has `Driver:`, `Driver why:`,
`Full e2e in phase gate:` and each value is right: 1 no, 2 yes, 3 yes, 4 yes, 5 no, 6 yes). `[reviewer] (CI at ship)` rows 1.6, 5.8, 6.3:
observed in `scripts/ci-local.sh --log 39c9dd2884df9e3a01e495ae778752dcd8263773 image|ops-check|e2e` (sandbox disabled):
`PASS: guests track in the image`, `ALL PASSED`, `PASS: systemd units installed and verified`, `PASS: timers not enabled by the installer`,
`  128 passed (2.8m)`.

## Security checks that held (no finding)

- Proxy opens exactly five method+path pairs by string equality, after `OPEN_PATHS`; trailing slash, case, `%`-encoded and
  neighbour paths fall to the existing 401/redirect; HEAD is opened only for the two pages; the gate rows list them.
- No opened route reads data back: the sign-up answers the same `202 {}`; the door answers `303` with a fixed state word.
- Address-independent caps (process window, global 20/24 h, pending 50) precede the lookup; the `503` on a store fault is
  address-independent (with F2 the config `503` is too); `400` depends only on syntax.
- GET never mutates; the pages import no `src/core` (guard test); tokens 32-byte base64url, confirm stored SHA-256, confirm by one
  conditional UPDATE in an immediate transaction, 7-day expiry; the raw unsubscribe token can only delete its own row.
- Mail-bomb of a third party: 1 per address per 24 h + global 20 (residual plus-tag case in Known risks).
- No address in journal, CLI output, backup `meta` (counts only) or client error reports; address-leak rows in phases 1, 2, 4.
- Landing stays database-free (`ALLOWED` gains one `src/lib` module by name), `landingRewrite` untouched, `private, no-store` kept.
- Owner removal is a Server Action behind `requireOwner()` (Next's Origin/Host check covers CSRF), scanned by `role-guard-scan`.
- Backup ordering: the image without the flag writes exactly the old file set; the reinstalled wrapper passes
  `AI_DIGEST_BACKUP_PEOPLE=1` only when the root-owned `/opt/ai-digest/backup-people` exists (the owner's step after the Pi
  copy); the old Pi `SUMS_LINE_RE` therefore never meets `guests`/`newsletter` before the owner acts; the previous image never
  opens `newsletter.db`. Nothing here can break tonight's backup or pull.
- Triggered follow-ups: guest-access #1 (in scope), two-weekly-editions #5 (check), filters-prompts-model #8 (in scope),
  signal-landing backend and O2 (in scope), portal-error-alarms F7 (in scope), portal-landing-page #2/#4 and landing-gates F3
  (justified not fired), portal-feedback-overview #2 (owner form in scope; landing out, justified by `ALLOWED`). Older
  „Trigger: S-07” rows are M-1/M-2 slices. Nothing missed.

## Findings

### F1 — The door's Origin rule refuses `Origin: null`, which every real browser confirm sends

- **Severity**: ❌ CRITICAL
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 — §1 shared guard, §3 routes, route rows
- **Detail**: The plan sets `Referrer-Policy: no-referrer` on both pages (proxy) and Caddy already sends it site-wide
  (`deploy/caddy/sites/ai-digest-portal.caddy`). By the Fetch spec a non-`cors` request (a native form POST) under
  `no-referrer` serialises its Origin as `null`. The door contract „a foreign one refused, a missing one accepted” would class
  `null` as foreign → `403` on every real confirm and unsubscribe. The sign-up is unaffected (`fetch()` is `cors` mode).
- **Fix**: door accepts a missing Origin or the literal `null`, refuses any other non-equal origin; sign-up compares
  `new URL(PORTAL_PUBLIC_URL).origin` and refuses `null`; route rows for both.
- **Decision**: FIXED (plan Phase 2 §1, §3, route rows)

### F2 — Missing transport answered after the address lookup would be an oracle

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Critical Implementation Details (order list); Phase 2 §3
- **Detail**: `503` for a missing transport/`PORTAL_PUBLIC_URL` was not placed in the order list. Decided only when there is
  a mail to send, a new address would get `503` and a confirmed one `202`. The Origin check also needs `PORTAL_PUBLIC_URL`.
- **Fix**: config read right after the JSON shape, before Origin and any store access; a route row proves the same `503`
  for a new and a confirmed address.
- **Decision**: FIXED

### F3 — `303` Location built from `request.url` can leak the loopback origin

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 2 §3
- **Detail**: `src/proxy.ts` relies on Next rewriting a middleware redirect to a relative Location; a Route Handler gets no
  such rewrite. `NextResponse.redirect(new URL(…, request.url))` behind Caddy would point at the container's `http` origin.
- **Fix**: set a relative `Location` header on a plain `Response`; route rows assert it.
- **Decision**: FIXED

### F4 — `newsletter_signup=failed` can be raised by a visitor

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Blind Spots
- **Location**: Phase 2 §3 journal words; Phase 5 §3; decision 10
- **Detail**: A visitor chooses the recipient; a relay that refuses it at RCPT makes the `after()` send fail. Counted as a
  fault (threshold 3), up to 20 such lines a day let a bot raise the daily `portal-errors` advisory — against decision 10.
- **Fix**: recipient refusal logs `newsletter_signup=rejected` (not in the fault ERE); `failed` stays for transport/auth/
  connection; a seam row proves `rejected` is not counted.
- **Decision**: FIXED

### F5 — `backup_people=` key not in the installer test key loop

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 5 §3
- **Detail**: `deploy/ops/install-ops.test.sh` loops over the status keys and `ad-ops.test.ts` holds a full stub status string.
- **Fix**: both named in the Phase 5 contract.
- **Decision**: FIXED

### F6 — Residual abuse: cap starvation, plus-tags, write timing

- **Severity**: 💡 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Privacy and abuse; Open Risks
- **Detail**: A scripted client can set any `Origin`, spend the global 20/24 h and fill the pending 50 in three days (429 for
  everyone until expiry); `+tag` variants are distinct addresses; the synchronous store write differs by branch.
- **Fix**: recorded under `## Known risks` (bounded by the global cap; no third-party mitigation in scope).
- **Decision**: ACCEPTED (Known risks)

### F7 — Phases 2 and 5 are large for one fresh agent

- **Severity**: 💡 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phases 2 and 5
- **Detail**: Each is one vertical concern and green alone; splitting would leave a door without pages or a wrapper without
  its seam. Minor naming drift: `withNewsletterRead` answers `absent` where `withGuestsRead` answers `none`, and
  `openNewsletterWriter(root)` vs `withNewsletterRead(env)` — the implementer may align with `guests.ts` (ADAPT).
- **Fix**: recorded under `## Known risks` (split at sub-headings with `NEEDS_CONTINUATION`).
- **Decision**: ACCEPTED

VERDICT: PROCEED — the approach is sound; one critical (door Origin `null`) and three warnings fixed in plan.md, the rest recorded as Known risks.

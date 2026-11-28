---
date: 2026-11-28T22:20:39+01:00
researcher: Claude (autonomous run 2026-11-28-m3, /10x-research step)
git_commit: c1e9b3ba4e43f2297232c7e01e9c82267f4fc266
branch: feat/guest-access
repository: ai-digest
topic: "S-02 guest-access: guest store, role check, guest login, invitation, caller class, E2E"
tags: [research, portal, login, session, roles, guests, sqlite, backup, journal, e2e]
status: complete
last_updated: 2026-11-28
last_updated_by: Claude (autonomous run 2026-11-28-m3)
---

# Research: S-02 `guest-access`

**Date**: 2026-11-28T22:20:39+01:00 · **Git Commit**: `c1e9b3b` (branch `feat/guest-access`, cut from `main` at `49cbffa`) · **Repository**: ai-digest

Anchors are file + symbol (run contract: never line numbers). Sources read in the main context: `context/changes/guest-access/change.md`, PRD v4 (FR-021, FR-022, FR-029, § Access Control Changes, § Constraints & Compatibility, § Wymagania jakościowe), roadmap `### S-02`/`### S-03`, `src/core/db/portal-auth.ts`, `src/core/db/portal-migrations/0001_portal_auth.sql`, `src/core/portal/login.ts`, `src/core/portal/caller.ts`, `src/core/portal/config.ts` `sessionCookieName`, `src/proxy.ts` `proxy`, `src/app/login/login-form.tsx`, `src/app/login/actions.ts`, `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`, `designs/signal/` (grep). Three read-only workers covered (1) every gated page/route/action and the scan-test patterns, (2) the optional-store and backup pipeline, (3) E2E, mail and journal parsers. No `lessons.md` exists in the foundation folder.

## Research Question

From `change.md` (claims, open unknowns, `[human-review]` decisions 4–6) and the step prompt: (a) where person/role/invitation/login-log state lives and how it stays rollback-safe for the previous image `49cbffa`, and whether the backup of guest addresses can be deferred; (b) one role check for every owner-only page, route and Server Action, and a test that fails on a missed one; (c) the login flow for a guest without enumeration, per-person limits, the owner's own bucket, per-person token invalidation; (d) invitation mail and expiry; (e) `callerFromCookieHeader` and journal words; (f) E2E guest login through the seed and the SMTP sink; plus schema pattern, design binding and a phase shape.

## Summary

- **(a) Store.** Put every guest fact (guests, invitation/login tokens, guest sessions, per-guest link requests, login log) in a **new optional store `<engineRoot>/data/guests.db`** with its own forward-only track `src/core/db/guests-migrations/` (`0001_guests.sql`), opened through `openDatabase` like `settings.db`/`plan.db`. `portal.db` gets **no migration**: `openPortalDb` → `openDatabase` throws `DB_TOO_NEW` on a newer `user_version`, and `probePortalDb` feeds the readiness `db=` word that is part of `ready` (`src/core/portal/readiness.ts` `checkDb`), so a `portal-migrations/0002` would lock the owner out after a rollback. With guests in `guests.db`, the previous image never opens that file: after a rollback a guest cookie is simply not a session (login page), the owner is untouched. **Backup:** `runBackup` (`src/core/run-backup.ts`) copies an explicit file list, so `guests.db` stays out of every snapshot until code names it; `plan.db` and `runs.db` are already out this way. Deferring departs from the literal PRD line „Adresy subskrybentów i gości trafiają do kopii zapasowej … jak reszta bazy” (§ Kompatybilność danych) → `[human-review]`; recommendation: defer and add `guests.db` together with S-07's subscriber store in one file-set change (one wrapper/regex/Pi-script sitting, opt-in flag like `AI_DIGEST_BACKUP_USAGE`), with a follow-up triggered by S-07 and a § 17 restore note now.
- **(b) Role check.** Today 6 gated pages, 4 gated API routes and 20 Server Actions (19 + `logout`) check only „a live session” (`src/app/session.ts` `requireSession`; the four routes inline `readSessionCookie` + `hasSession`). Proposal: `sessionRole()` in core, `requireOwner()` / `requireReader()` in `src/app/session.ts`, one `apiSession(role)` helper for the four routes, a proxy role redirect for guests (`/` and owner paths → `/items`) as defence in depth, and a **scan test modelled on `src/app/guard-action-scan.test.ts`** that lists every `"use server"` export, `page.tsx` and `route.ts` and fails unless its first guard is `requireOwner`/owner `apiSession`, or it is on an explicit allowlist (items list/page, `logout`, login actions, landing, health, client-error), with a minimum hit count.
- **(c) Login.** Optional address field; empty field = owner path byte-for-byte as today (FR-029, `tests/e2e/auth.setup.ts`). A typed address gets the neutral „sent” reply whatever it matches; guest mail work runs in `after()` (Next docs: usable in Server Functions) so response time does not reveal membership. Owner bucket stays `portal.db` `login_requests` (only empty field / owner address reach it); each guest gets a bucket in `guests.db`, plus a global guest ceiling; unknown addresses store nothing and send nothing. Guest token issue invalidates only that guest's unused tokens; owner's `issueLoginToken` keeps invalidating only `portal.db` tokens, which are then owner-only.
- **(d) Invitation.** New composer `src/core/mail/invite-mail.ts` (pattern `composeLoginMail`), mail carries a one-time **invite token valid until the invitation expires** (proposal 7 days, `[human-review]`); consuming it activates the guest and opens a session („dostęp aktywuje pierwszy link”). Expiry is derived at read time (`invited` and `now > invite_expires_at` → „wygasło”); re-invite issues a new token and expiry.
- **(e) Caller.** Give guest sessions their **own cookie name** (`ai_digest_guest` / `__Host-ai_digest_guest`) so `callerFromCookieHeader` can return `guest` by cookie presence, still with no store read. Emit `caller=guest`: the wrapper's `portal_errors` (request_error minus `caller=anon`) then counts guest server errors as server faults (wanted), and every owner client-error ERE (`caller=owner( |$)`) skips guest lines — **no ERE or wrapper change**, only new seam rows in `src/core/portal/journal-seam.test.ts` and a `guest` bucket in `client-error.ts` `CAPS`. New `portal:` words need the `ad-ops-root` `cmd_runs` list and a reinstall.
- **(f) E2E.** The sink accepts any recipient and writes `.eml` files; `tests/e2e/support/mailbox.ts` takes the first mail after a count with no recipient match, so add a `To:`-matching helper (the header parser lives only in `tests/e2e/settings.spec.ts` `headers`/`subjectOf`). Guest buckets keep the owner's throttle budget (setup 1 + `portal-boundary.anon.spec.ts` 2 = 3 of 3) untouched. Seed must delete `guests.db` like `plan.db`.
- **Phases:** six coarse phases (below); phases 2–5 touch rendered UI or routes.

## Detailed Findings

### (a) Where guest state lives; rollback; backup

**Today's auth store.** `src/core/db/portal-auth.ts`: `portalDbPath` = `<AI_DIGEST_ROOT>/data/portal/portal.db` (production: the disposable `portal-state` mount, `deploy/systemd/ai-digest-run.sh` portal section); tables `login_tokens(token_hash, created_at, expires_at, used_at)`, `sessions(token_hash, created_at, expires_at)`, `login_requests(id, at)` (`0001_portal_auth.sql`) — no person, no role. `findSession` returns a boolean; `hasSession` (`src/core/portal/login.ts`) wraps it, fail closed. `openPortalDb` → `openDatabase` (`src/core/db/open.ts` `migrate` throws `DB_TOO_NEW` when `user_version` exceeds the track length). `probePortalDb` → readiness `db=`, part of `ready`, and `prod-verify.sh` treats `db=DB_TOO_NEW` as image-attributable (AGENTS.md). Not backed up: no mention in `run-backup.ts`, `ad-backup`, the pull script; the wrapper calls it disposable.

→ **Observed:** a `portal-migrations/0002` adding a person column makes the previous image refuse `portal.db` after a rollback (owner cannot log in; readiness `db=DB_TOO_NEW` → `prod-verify` exit 1). Guest addresses there would also never be backed up. Both PRD constraints rule it out.

**Optional-store pattern (observed for `settings.ts`, `plan.ts`, `usage.ts`, `share.ts`, `chat.ts`).** Path `engineRoot(env)` + `data/<name>.db` (`src/core/status/engine-root.ts` `engineRoot`: `AI_DIGEST_ENGINE_ROOT`, else `AI_DIGEST_ROOT`); one cached read-write handle per path per process plus a `close*Dbs()`; file created by the first writer (`settings.ts` `writeHandle`; `plan.ts` only `recordPlanReadings`); readers answer „absent” when the file is missing (`settings.ts` `readHandle` returns null; `readSettingsState` returns `absent|too_new|unreadable|ok` and never throws). Read-only readers go through `src/core/db/read-only.ts` (`openReadOnly` requires `user_version` equal to the track length). The portal container mounts `root/data` read-write at `/srv/engine/data` (`ai-digest-run.sh` portal mounts), same uid as the other stores, so `guests.db` there is writable. **Not** under `data/portal/` (disposable mount, `AI_DIGEST_ROOT`-based).

New track touch points (observed for `plan-migrations`): `next.config.ts` `outputFileTracingIncludes["/*"]` (no test pins the list), `scripts/image-smoke.sh` per-track „PASS” check, `tests/e2e/support/engine-seed.ts` `seedEngineRoot` deletes `usage.db`/`plan.db` and their `-wal`/`-shm`.

Proof tests to copy: `src/core/db/settings.test.ts` („migrates a fresh file to user_version 1 with one forward-only file”: track equals `["0001_settings.sql"]`; a reader creates nothing; `user_version = 2` reads `too_new`), `src/core/db/plan.test.ts` (absent, first write, re-apply at `user_version 0`, `user_version = 2` unavailable). A new table-only file needs no populated-table proof (profile § 4: only a migration altering an existing table does).

**Readiness.** `src/core/portal/readiness.ts` `optionalStoreLines` prints `chat_db=`, `share_db=`, `usage_db=`, `settings_db=` (informational, never `ready`); there is no `plan_db=` line by decision (archived plan-usage-meter). `deploy/readiness-fixtures.ts` pins the `settings_db=`/`usage_db=` words both parsers read; the wrapper's check parser `case` has no default branch, so an extra `guests_db=` line is ignored by an old wrapper. Recommendation: a `guests_db=` readiness line is optional; if added, informational only and not parsed (no `ad-ops-root` key) — keeps the parsers untouched. A guests fault must **not** enter `ready` (the owner's login does not depend on it).

**Rollback walk-through (inferred from the above).** New image writes `guests.db` + sets a guest cookie. Previous image: never opens `guests.db`, does not know the guest cookie name → proxy sees no session → `/login`. Owner cookie and `portal.db` unchanged → owner works. Forward again: guests' sessions still valid (unless expired). No data loss.

**Backup (observed).** `runBackup` adds `chat.db`, `share.db`, `settings.db` when present, `usage.db` only when present **and** `AI_DIGEST_BACKUP_USAGE=1` (set only on the wrapper's backup step, `mode_backup` `STEP_EXTRA_ENV`). `SNAP_FILE_RE` / `SUMS_LINE_RE` in `deploy/systemd/ai-digest-run.sh` and `SUMS_LINE_RE` + `verify_snapshot` in `deploy/home/ai-digest-pull.sh` accept only `data/(ai-digest|chat|share|settings|usage)\.db`. `src/core/run-backup.test.ts` freezes `OLD_SNAP_FILE_RE`/`OLD_SUMS_LINE_RE` to prove a flag-less snapshot still passes old scripts. `src/core/db/backup.ts` `verifyCopy` fails the **whole** snapshot when an optional db is newer than the image's track (open follow-up `2026-11-17-filters-prompts-model` #8) — it fires only once `guests.db` is in the backup.

Adding `guests.db` to the backup touches: a gated block in `runBackup` (`AI_DIGEST_BACKUP_GUESTS=1`, `meta` `guests_db=absent|not_requested`, `guests_user_version=`), `STEP_EXTRA_ENV`, both regexes in the wrapper and the pull script, an `OLD_*` freeze case, wrapper/pull harness cases, image smoke, runbook § 17, reinstall plus the owner's manual Pi copy (`[human]`).

**Can S-02 defer it?** Not without departing from the PRD's literal sentence (§ Kompatybilność danych); the PRD retention line („usunięty adres znika z kopii … w ramach 30-dniowej rotacji”) is trivially met while the file is not backed up. Cost of loss: re-inviting 8–10 guests; the login log is lost. Restore (§ 17 „Odtworzenie na serwerze”) moves `root/data` aside, so `guests.db` would remain in `data.broken-*` and can be copied back by hand — a sentence is needed either way. **Recommendation `[human-review]`:** defer to S-07 `newsletter-signup` (which must add subscriber addresses to the backup under the same PRD line), doing both files in one file-set change and one Pi sitting; record a follow-up with `Trigger: S-07` and the § 17 note in this slice. What would change it: the owner wanting guests backed up before S-07 ships → a separate backup phase here (usage.db pattern).

### (b) One role check for every owner surface

**Inventory (observed, worker 1; anchors are the symbols):**

| Kind | Entry point | Guard now | Guest in S-02 |
|---|---|---|---|
| page | `src/app/page.tsx` `Dashboard` | `connection()` + `requireSession()` | owner (guest → `/items`) |
| page | `src/app/items/page.tsx` | same | reader |
| page | `src/app/items/[id]/page.tsx` `Detail` | same | reader; `chat={null}` for a guest (`ItemBody` accepts null) |
| page | `src/app/items/[id]/share/page.tsx` `ShareView` | same | owner (S-03 opens it) |
| page | `src/app/settings/page.tsx` | same | owner |
| page | `src/app/sources/page.tsx` | same | owner |
| route | `src/app/api/items/[id]/chat/route.ts` `POST` | inline `readSessionCookie` + `hasSession` → 401 | owner (S-03) |
| route | `src/app/api/items/[id]/share/route.ts` `POST` | same | owner (S-03) |
| route | `src/app/api/settings/preview/route.ts` `POST` | same | owner |
| route | `src/app/api/manual-run/route.ts` `GET` | same | owner |
| actions | `src/app/dashboard/manual-actions.ts` `startManualRun` | `requireSession()` first | owner |
| actions | `src/app/items/[id]/chat/actions.ts` `createThreadAction`, `renameThreadAction`, `setPinnedAction`, `stopTurnAction` | same | owner (S-03) |
| actions | `src/app/items/[id]/share/actions.ts` `saveDraftAction`, `previewAction`, `sendAction` | same | owner (S-03) |
| actions | `src/app/settings/actions.ts` `saveFiltersAction`, `setModelAction`, `savePoolAction`, `savePromptAction`, `restorePromptAction`, `resetPromptAction`, `saveRecipientsAction`, `resetRecipientsAction`, `sendTestMailAction` | same | owner |
| actions | `src/app/sources/actions.ts` `addSourceAction`, `removeSourceAction` | same | owner |
| action | `src/app/logout.ts` `logout` | `requireSession()` (uses `name`, `value`, `secure`) | reader (must clear the right cookie) |
| open | `src/app/login/actions.ts` `requestLink`, `confirmLogin`; `/login`, `/login/verify`, `/landing`, `/api/health*`, `POST /api/client-error`, `layout.tsx`, `not-found.tsx`, `error.tsx`, `global-error.tsx` | none by design | unchanged |

Counts on this inspected tree: 6 gated pages, 4 gated routes, 19 Server Actions plus `logout`.

**Helpers.** `src/app/session.ts` today: `readSessionCookie()` and `requireSession()` (redirect `/login` when missing or `!hasSession`). Proposal: core `sessionRole(env, cookies) → "owner" | "guest" | null` (owner cookie → `portal.db` `findSession`; guest cookie → `guests.db` session joined to an `active` guest; any fault → null, fail closed); app `requireReader()` (owner or guest) and `requireOwner()` (guest → `redirect("/items")` on pages; in Server Actions a redirect is also a refusal — the action never reaches the operation, the pattern the existing tests assert with `mockRejectedValue(new Error("NEXT_REDIRECT"))`); `apiSession(required: "owner" | "reader")` for the routes (no session 401 as today; guest on an owner route **403** with a fixed word, a new status the hooks' `runStream` maps to `http_403` — the guest UI never calls these routes in S-02, so the visible path is the direct-request refusal). `requireSession` can remain an alias of `requireReader` during the change, but the scan test must forbid it in owner files.

**Proxy.** `src/proxy.ts` `proxy` calls `hasSession` once per request (Node runtime); with a role it can redirect a guest from `/` and the owner page paths to `/items` before the shell streams (the dashboard's `Dashboard` sits inside Suspense under `AppShell`, so an in-page redirect happens after the shell has streamed). Proxy redirect is **defence in depth only**: Server Actions POST to page paths and routes are separate, so the per-entry checks are the real guard. Keep `landingRewrite` and `private, no-store` unchanged (follow-up `2026-11-24-landing-gates` F3, `prod-verify.sh` greps it); `/login` for a signed-in guest → `/items`. Editing `src/core/portal/gate.ts` fires follow-up `2026-11-17-portal-landing-page` #4 (Prettier).

**Making a miss fail.** `src/app/guard-action-scan.test.ts` is the model: recursive readdir over `src/app`, regex over source, minimum hit count so an empty scan cannot pass, failure list `file: symbol`. New test (proposal `src/app/role-guard-scan.test.ts`): (1) every exported async function in a `"use server"` file has `await requireOwner()` (or owner `apiSession`) as its first statement unless listed in `READER_OK` (`logout`) or `OPEN_OK` (`requestLink`, `confirmLogin`); (2) every `page.tsx` calls `requireOwner` unless in a reader/open allowlist (`items/page.tsx`, `items/[id]/page.tsx`, login pages, landing); (3) every `route.ts` uses `apiSession("owner")` unless allowlisted (health, client-error); (4) minimum counts (≥ 19 owner actions, ≥ 4 owner pages, ≥ 4 owner routes); (5) a temp-dir fixture proving a missed guard is reported (pattern `src/app/landing/landing-imports.test.ts` with `mkdtempSync`). Behavioural tests keep the existing `vi.mock("@/app/session", …)` shape in the five `actions.test.ts` files, now mocking `requireOwner`.

**Nav.** `src/components/reading-desk/nav.ts` `NAV_LINKS` is static and imported by `AppShell` (server component; pages render `<AppShell active=…>` outside their Suspense and session check). Guest nav needs a role-aware link list: either `AppShell` gets a `links`/`role` prop, or a small server child inside Suspense reads the role. `src/app/settings/nav.test.ts` pins the owner labels — keep them. The owner nav gains „Goście” (`/guests`, DESIGN-GAP 2) — extending `NavLink["href"]` and `LINK_ICON`.

### (c) Login flow for guests

Observed: `LoginForm` has no address field (hidden `next` only, `ERRORS` map, status „Jeśli logowanie jest dozwolone, link jest już w drodze…”); `requestLink` passes `next` only; `requestLoginLink` always mails `readPortalConfig` `loginEmail`; `LINK_LIMITS` 3/15 min, 10/24 h over the global `login_requests`; `issueLoginToken` voids every unused token; `confirmLoginLink` → `consumeLoginToken` → owner session.

Recommended shape:
1. **Owner path unchanged** when the field is empty: same code, same `ERRORS`, same throttle (OB-54 ride-along stays out for the owner: FR-029 „jak dziś”; it can apply to guest buckets from the start — count only requests that issued a mail).
2. **Typed address**: normalise (trim, lowercase, length cap, one `@`, no CR/LF — reuse `src/core/mail/recipients.ts` parsing rules if they fit). Equal to the owner address → owner path but neutral reply. Eligible guest (`active`, or `invited` and not expired) → per-guest bucket in `guests.db` (3/15 min, 10/24 h per guest, plus a global guest ceiling, e.g. 30/24 h, protecting the mailbox) → void that guest's unused tokens → new 15-minute token → mail in `after()`. Anything else (unknown, disabled, expired, throttled, store fault) → nothing stored, nothing sent. Reply is always `sent` for a typed address (only `not_configured` may differ, and it is global, not per address). Trade-off: a guest whose mail failed sees „sent”; acceptable, and the journal records it without an address.
3. **Confirm**: try `portal.db` `consumeLoginToken` first, then the guest store's consume; the consuming store decides the cookie name set by `confirmLogin`. Guest consume, in one `immediate` transaction: token valid, guest `active` or (`invited` and not expired → becomes `active`, `activated_at`), session row, `last_login_at`, login-log row. A disabled/removed guest's token fails as `invalid` (same copy as today).
4. **Disable** deletes the guest's sessions and voids tokens in the same transaction (immediate effect: next `sessionRole` → null). **Remove** deletes the row with `ON DELETE CASCADE` (`openDatabase` sets `foreign_keys = ON`).
5. Journal: keep `portal: login_link result=<word>` and `login_confirm result=<word>` prefixes (the `fault` ERE matches `(login_link|login_confirm|session_check|logout) db error`, so nothing may be inserted between the word and `db error`); add ` role=owner|guest|none` **after** `result=`. No address, ever.

### (d) Invitation mail and expiry

Observed: `src/core/mail/login-mail.ts` `composeLoginMail({link, ttlMinutes})` → `{subject: "AI Digest — link logowania", text, html: htmlShell(...)}`; `src/core/mail/share-mail.ts` `composeShareMail` is the second pattern; the portal transport comes from `readPortalConfig` (`createTransport` in `login.ts`). Recommendation: `composeInviteMail({link, expiresAt})` in `src/core/mail/invite-mail.ts`, Polish copy as DESIGN-GAP 3 (proposal with a `[human]` acceptance row); link `/login/verify?token=…` with an invite token stored hashed, `kind='invite'`, `expires_at = invite_expires_at`. Invitation lifetime: PRD says „kilka dni” — proposal **7 days** (`[human-review]`, change.md decision 6). Expiry is a derived state (no timer); re-invite of an expired/invited guest replaces the token and expiry; invite cap: 10 guests (PRD „8–10 zaproszonych”), proposal. The owner's invite action sends synchronously and shows the result (owner-only surface, no enumeration concern). Journal `portal: guest_admin=<invite|disable|enable|remove|reinvite> result=<ok|sent|failed|refused|cap|busy>[ smtp=<code>]` (fixed words only). FR-015: CLI twin `pnpm run guests list|invite|disable|enable|remove` over the same `src/core/guests/operations.ts`; its stdout to the operator may show addresses (owner's terminal, not the journal) — `[human-review]` minor.

Login log („właściciel widzi, kto kiedy się logował”): a `guest_logins(guest_id, at)` table with bounded retention (proposal: last 20 per guest, pruned on insert) plus `last_login_at` on the guest row; shown on `/guests` only.

### (e) Caller class and journal words

Observed: `callerFromCookieHeader` returns `owner` for any non-empty value under `sessionCookieName(true|false)` (`__Host-ai_digest_session` / `ai_digest_session`), opening no store. Callers: `src/instrumentation.ts` `onRequestError` → `logRequestError`; `src/app/api/client-error/route.ts` `POST` → `refuseClientError`/`acceptClientError`. `logRequestError` writes any non-owner value as `anon`; `client-error.ts` `Caller = "owner" | "anon"`, `CAPS = {anon: 20, owner: 60}`, `flushClientErrorDrops` loops over the two classes (an unknown class would be `undefined` → 500). `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`: client-error EREs require `caller=owner( |$)`; `requestAnon` `caller=anon( |$)`; the wrapper's `portal_errors_line` computes `req = request_error − requestAnon`. `ad-ops-root` `cmd_runs` filters by `portal:` word prefix and never reads `caller=`.

With a shared cookie name a guest would be logged `caller=owner` (counted into `client_owner`, `skew`, `capped`, `refused`, `thumb`, `dropped`, and the owner's cap of 60) — misleading. **Recommendation:** separate guest cookie names → `callerFromCookieHeader` returns `"owner" | "guest" | "anon"` (owner cookie wins when both exist), no store read kept. Effects with the EREs unchanged: guest `request_error` lines count in `portal_errors` (server faults — wanted); guest client errors match no owner ERE and no anon ERE (counted nowhere, like anon today, visible in `ssh ad-ops runs`). Work: widen the unions in `caller.ts`, `request-error.ts`, `client-error.ts` (`CAPS.guest`, e.g. 30), flush loop; new seam rows in `journal-seam.test.ts` proving guest lines match `requestError` but none of the owner/anon client EREs; update `caller.test.ts`, `src/core/portal/instrumentation.test.ts`, the route test; runbook § 16 caller words. New event word `guest_admin=` must be added to `ad-ops-root` `cmd_runs`' alternation (reinstall of `deploy/`, authorised) — otherwise `ssh ad-ops runs` drops it silently. A future threshold for guest errors is out of scope (`[human-review]` only if the owner wants one).

### (f) E2E

Observed: `playwright.config.ts` projects `engine-seed` → `setup` → owner chain (`plan-reading`, `chromium`, `share`, `settings`, `usage`, `manual`), `anon` (depends on `setup`, runs in parallel); webServer env `PORTAL_LOGIN_EMAIL=owner@e2e.invalid`. `tests/e2e/support/smtp-sink.ts` accepts any recipient (refuses only `SINK_REJECT_ADDRESS`) and writes `$AI_DIGEST_E2E_DIR/mail/<n>.eml`; `mailbox.ts` `mailCount`, `waitForLinkAfter`, `waitForMailAfter`, `waitForRawMailAfter` take the first mail after a count, no recipient match; link regex `/login/verify?…`. `portal.db` is neither seeded nor removed. `support/test.ts` routes `i.ytimg.com`; a hand-made `browser.newContext()` must route it itself.

Plan: (1) move the header parser from `settings.spec.ts` into `support/mailbox.ts` and add `waitForLinkTo(address, after)` matching `To:`; (2) a seed constant `SEED_GUEST_ADDRESS` (`guest@e2e.invalid`, sink-only — never a production address); (3) `engine-seed.ts` deletes `guests.db*`; (4) a new project (e.g. `guests`, depends on `setup`, after the owner chain or serial within itself): owner context invites on `/guests` → guest context (fixture `context`, or a new context that routes `i.ytimg.com`) opens the invite link → `/login/verify` „Zaloguj” → lands on `/items`; asserts: nav shows only „Materiały”, item page has no chat pane, `/`, `/sources`, `/settings`, `/items/<id>/share` redirect to `/items`, `POST /api/items/<id>/chat` → 403, guest login again via the typed-address form (neutral status), unknown address shows the same status and no mail arrives; owner disables → guest's next navigation goes to `/login`. Owner's throttle budget is not spent by guest requests (separate buckets). Existing selectors stay (`auth.setup.ts` „Wyślij link logowania”, „link jest już w drodze”, „Zaloguj”, „Wyloguj”).

### Design binding

`designs/signal/` (grep of `*.md` and `dist/app/app.js` for guest/invite/role/zaproszenie) has **no guest, invitation, role or address-field view**; README mentions only „zaproszenie do testów” on the landing (S-07's form). DESIGN-GAPs 1–5 of `change.md` stand (login address field; `/guests` view; invite mail; guest item page without chat; guest nav/landing). Reuse: `/sources` composition (`SourceRow` `layout="list"`, add form, `ConfirmDelete` for „Usuń” — second caller fires follow-up `2026-11-22-signal-portal-settings` #6 `triggerVariant`), `src/components/ui/input.tsx`, `button.tsx`, `Card`, `EmptyState`; tokens only (`scripts/ui-literals.test.ts`). Copy proposals get `DESIGN-GAP` comments and a `[human]` acceptance row.

## Code References

- `src/core/db/portal-auth.ts` — `portalDbPath`, `openPortalDb`, `probePortalDb`, `LINK_LIMITS`, `recordLinkRequest`, `issueLoginToken`, `consumeLoginToken`, `findSession`, `pruneExpired`
- `src/core/portal/login.ts` — `requestLoginLink`, `confirmLoginLink`, `hasSession`, `endSession`, shared handle `open`
- `src/core/portal/config.ts` — `sessionCookieName`, `readPortalConfig`, `readSessionConfig`
- `src/core/portal/caller.ts` — `callerFromCookieHeader`; `src/core/portal/request-error.ts` `logRequestError`; `src/core/portal/client-error.ts` `CAPS`, `acceptClientError`, `flushClientErrorDrops`
- `src/core/portal/readiness.ts` — `optionalStoreLines`, `checkDb`
- `src/core/db/open.ts` — `openDatabase`, `migrate` (`DB_TOO_NEW`); `src/core/db/read-only.ts` `openReadOnly`
- `src/core/db/settings.ts`, `src/core/db/plan.ts` — optional-store pattern; tests `settings.test.ts`, `plan.test.ts`
- `src/core/run-backup.ts` `runBackup`; `src/core/db/backup.ts` `verifyCopy`; `src/core/run-backup.test.ts` `OLD_SNAP_FILE_RE`
- `deploy/systemd/ai-digest-run.sh` — `SNAP_FILE_RE`, `SUMS_LINE_RE`, `mode_backup`, `portal_errors_line`, `portal_count`; `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE`, `verify_snapshot`
- `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`; `src/core/portal/journal-seam.test.ts`; `deploy/ops/ad-ops-root` `cmd_runs`
- `src/proxy.ts` `proxy`; `src/core/portal/gate.ts` `landingRewrite`, `clientErrorOpen`; `src/core/status/item-route.ts` `itemRouteDecision`
- `src/app/session.ts` `readSessionCookie`, `requireSession`; `src/app/logout.ts` `logout`; `src/app/login/actions.ts` `requestLink`, `confirmLogin`; `src/app/login/login-form.tsx` `LoginForm`
- `src/app/guard-action-scan.test.ts`; `src/app/settings/settings-imports.test.ts`; `src/app/landing/landing-imports.test.ts`
- `src/components/reading-desk/nav.ts` `NAV_LINKS`; `src/components/reading-desk/app-shell.tsx` `AppShell`; `src/app/settings/nav.test.ts`
- `src/app/items/[id]/page.tsx` `Detail`/`ItemBody`; `src/app/items/[id]/chat-props.ts` `chatProps`; `src/app/items/[id]/chat/chat-pane.tsx` (`shareable` link)
- `src/core/mail/login-mail.ts` `composeLoginMail`; `src/core/mail/share-mail.ts` `composeShareMail`
- `tests/e2e/auth.setup.ts`; `tests/e2e/support/smtp-sink.ts`; `tests/e2e/support/mailbox.ts`; `tests/e2e/support/engine-seed.ts` `seedEngineRoot`; `tests/e2e/support/seed-constants.ts`; `tests/e2e/portal-boundary.anon.spec.ts`; `tests/e2e/settings.spec.ts` `headers`, `subjectOf`
- `next.config.ts` `outputFileTracingIncludes`; `scripts/image-smoke.sh`

## Architecture Insights

- Each new kind of state gets its **own SQLite file and track** precisely so the previous image never opens it (rollback safety by absence). `guests.db` follows `chat`/`share`/`settings`/`usage`/`plan`.
- Identity by **cookie name** lets the journal's caller class stay a store-free, never-throwing function — the property `caller.ts` documents.
- The proxy is a gate for „signed in or not”; authorisation belongs in each page/route/action, and scan tests (not convention) keep that true.
- Journal words are parsed by prefix (`ad-ops-root`) and by anchored EREs (wrapper); new fields go **after** existing ones, new words need the `cmd_runs` list plus a reinstall.

## Historical Context (from prior changes)

- `context/archive/2026-11-28-plan-usage-meter/plan.md` — `plan.db` kept out of the backup and without a readiness line („losing it restarts the week of measurement only”): supports leaving `guests.db` out with a recorded reason.
- `context/archive/2026-11-17-usage-metering/research.md` — option (ii′) opt-in flag for `usage.db` so an old wrapper and Pi script never see the new file: the template for a later guests/subscribers backup.
- `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` #8 — a newer optional db fails the whole snapshot: fires only when `guests.db` enters the backup.
- `context/archive/2026-11-13-portal-login-readiness/follow-ups/review-fixes.md` OB-54 „Throttle counts failed sends” (`Trigger: S-02` of M-2, not this slice) — ride-along for guest buckets only; owner throttle unchanged.
- Follow-ups that fire conditionally: `2026-11-17-portal-landing-page` #4 (edit of `gate.ts`), `2026-11-22-signal-portal-settings` #6 (second `ConfirmDelete` caller); `2026-11-24-landing-gates` F3 must stay unfired (do not touch `landingRewrite`).

## Related Research

`context/archive/2026-11-28-plan-usage-meter/research.md`; `context/archive/2026-11-17-usage-metering/research.md`.

## Proposed phase shape for `/10x-plan` (coarse, vertical, testable)

| # | Phase | Driver | Rendered UI / routes | Full e2e in gate |
|---|---|---|---|---|
| 1 | `guests.db` store + track `guests-migrations/0001` + `src/core/guests/operations.ts` (invite/reinvite/disable/enable/remove/list, tokens, sessions, per-guest buckets, login log, derived expiry) + CLI `pnpm run guests …` + `next.config.ts` include + image-smoke track + seed cleanup | tdd | no | no |
| 2 | Guest login and session: guest cookie names, `sessionRole`, `confirmLoginLink` routing, `requestLoginLink` with address (neutral reply, `after()`), login form address field, `role=` on `login_link`/`login_confirm`, `logout` for both cookies; caller class `guest` + `CAPS.guest` + seam rows | tdd | yes (`/login`, `/login/verify`, proxy) | yes |
| 3 | Role gate: `requireOwner`/`requireReader`/`apiSession`, all 19 actions, 4 owner pages, 4 routes, proxy guest redirect, item page without chat for a guest, role-aware nav, `role-guard-scan.test.ts` | tdd | yes (every owner view, item page, nav) | yes |
| 4 | Owner `/guests` view + invite mail + Server Actions + `guest_admin=` journal word + `ad-ops-root` `cmd_runs` word + optional `guests_db=` readiness line | impl | yes (`/guests`) | yes |
| 5 | E2E guest path (mailbox `To:` match, seed constant, project, specs per risk) | e2e | yes | yes |
| 6 | Docs and ops: AGENTS.md, runbook §§ 16–17 (guests.db, not backed up, restore note), reinstall row, follow-up `Trigger: S-07` for the backup, `[human]` copy acceptance rows | impl | no | no |

## Open Questions

- `[human-review]` Backup of guest addresses deferred to S-07 (PRD § Kompatybilność danych literal text) — or a separate backup phase here.
- `[human-review]` Invitation lifetime 7 days; per-guest limits 3/15 min and 10/24 h, global guest ceiling 30/24 h, guest cap 10.
- `[human-review]` A typed address always answers neutral „sent” (a guest's failed send is invisible to them).
- Copy for DESIGN-GAPs 1–5 (owner acceptance).

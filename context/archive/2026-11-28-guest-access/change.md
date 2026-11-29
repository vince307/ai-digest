---
change_id: guest-access
title: Dostęp gościa — zaproszenie, logowanie linkiem i przeglądanie materiałów
status: archived
created: 2026-11-28
updated: 2026-11-28
archived_at: 2026-11-28T23:55:50Z
---

## Notes

Roadmap slice S-02 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-02`),
PRD v4 FR-021, FR-022, FR-029, FR-015 (`context/foundation/prd-v4.md`). Outcome: the owner invites a guest by e-mail
address, disables and removes them; the guest activates access with the first link, logs in and browses the item list
and item pages; sources, settings, runs and addresses stay owner-only.

Run `2026-11-28-m3`, branch `feat/guest-access` cut from `main` at `49cbffa` (merge of #135, S-01 `plan-usage-meter`).
HOW FAR: full ship (profile § 5). Not an M-2 slice: the archived M-2 slices also used the ids S-01…S-09; a trigger
naming „S-02” in an M-2 archive is M-2's `run-and-source-status`, not this slice. No `lessons.md` exists in the
foundation folder (nothing to apply).

## Source

- PRD v4 FR-021 (must-have): owner invites by address, disables, removes; the invitation expires after „kilka dni”;
  the guest activates access with the first link; the owner sees who logged in when; login links have a **per-person**
  limit.
- PRD v4 FR-022 (must-have): guest logs in by link and browses items; **chat in own threads and the team summary are
  S-03 `guest-chat-pool`**, out of scope here (roadmap S-02 Risk: „rozmowa gościa jest celowo poza tym etapem”).
- PRD v4 FR-029 (preserved): every owner function (dashboard, sources, settings, manual run, addresses, chat, summary)
  works as today. FR-015 (preserved): CLI and server entry call the same operations as the portal.
- PRD v4 § Access Control Changes: guest role; same one-time-code link; no self-registration; sources, settings,
  manual run, digest addresses and the runs dashboard stay owner-only; a guest never sees other people's threads.
- PRD v4 § Guardrails / quality: a guest address never appears in the journal or in another person's mail; „wyłączony
  gość jest usuwany na prośbę właściciela; usunięty adres znika z kopii na urządzeniu domowym w ramach 30-dniowej
  rotacji”; § Kompatybilność danych: „Adresy subskrybentów i gości trafiają do kopii zapasowej … jak reszta bazy”;
  forward-only data changes tolerated by the previous image on rollback.

## Claims checked against the repo (2026-11-28, branch at `49cbffa`)

| Roadmap / PRD claim (plan-time) | Repo now | Correction |
|---|---|---|
| „gość loguje się tym samym linkiem” — the link flow can take a guest | `src/app/login/login-form.tsx` `LoginForm` has **no address field**; `src/app/login/actions.ts` `requestLink` passes only `next`; `src/core/portal/login.ts` `requestLoginLink` always mails `PORTAL_LOGIN_EMAIL` (`readPortalConfig` `loginEmail`) | Corrected: the login screen needs an address input and the link request a recipient lookup (owner / invited or active guest / unknown → same neutral reply, no enumeration). The owner's path must stay as today (FR-029; `tests/e2e/auth.setup.ts` clicks „Wyślij link logowania” with no field filled). |
| „linki logowania mają limit na osobę” | `src/core/db/portal-auth.ts` `LINK_LIMITS` (3 / 15 min, 10 / 24 h) is **one global throttle** over `login_requests` (no person column); `issueLoginToken` invalidates **every** unused token (`UPDATE login_tokens SET used_at … WHERE used_at IS NULL`) | Corrected: both are global today. With guests, a guest's request would kill the owner's pending link, and anyone typing a guest address could exhaust the owner's throttle. Per-person buckets and per-person token invalidation are new; the owner's own bucket must not be consumable by guest or unknown-address requests. |
| A session knows who it is (role) | `portal-migrations/0001_portal_auth.sql` `sessions(token_hash, created_at, expires_at)` and `login_tokens` carry **no person or role**; `hasSession` returns a boolean; `src/app/session.ts` `requireSession` returns only the cookie | Corrected: role resolution is new on every check path (proxy `hasSession`, `requireSession`, the four API routes' `readSessionCookie` + `hasSession`). |
| „właściciel widzi, kto kiedy się logował” | Nothing records logins per person; the journal has `portal: login_link result=` / `login_confirm result=` with no identity | New: a per-guest login log (last/first login, activation) stored and shown to the owner — **never** an address in a journal line (PRD guardrail). |
| „zaproszenie wygasa po kilku dniach, dostęp aktywuje pierwszy link” | No invitation concept; no mail composer for an invitation (`src/core/mail/login-mail.ts` `composeLoginMail` is the only portal mail besides share/test) | New: invite state machine (invited → active on first confirmed link; invited → expired after N days; active ↔ disabled; remove deletes the row). „Kilka dni” is not a number: proposal 7 days, `[human-review]`. |
| Guest rows can live in `portal.db` (its own track) | `portal.db` is **disposable and not backed up** (`AGENTS.md`; `src/core/run-backup.ts` never names it; `deploy/systemd/ai-digest-run.sh` `SNAP_FILE_RE` and `deploy/home/ai-digest-pull.sh` `SUMS_LINE_RE` accept only `data/(ai-digest\|chat\|share\|settings\|usage)\.db`). `openPortalDb` → `openDatabase` throws `DB_TOO_NEW` on a newer `user_version`, so a `portal-migrations/0002` would lock the **previous image** out of `portal.db` after a rollback (owner cannot log in; readiness `db=DB_TOO_NEW`, which `prod-verify.sh` treats as image-attributable) | Corrected: putting guests in `portal.db` breaks both PRD constraints (backup of guest addresses; rollback tolerance). **Migration expected: yes, as a new optional store with its own forward-only track** (e.g. `<root>/data/guests.db`, `src/core/db/guest-migrations/`), the pattern of `chat.db` / `share.db` / `settings.db` / `usage.db` / `plan.db`; the previous image never opens it (guests simply cannot log in after a rollback; the owner can). Backing it up changes the snapshot file set → wrapper `SNAP_FILE_RE`/`SUMS_LINE_RE` and the Pi pull script move together, reinstall plus a `[human]` Pi copy (the `usage.db` precedent). Research confirms the shape (where guest tokens/sessions live: the new store vs. `portal.db`). |
| „Owner-only” surfaces are guarded | Every page and action checks only „a live session” (`requireSession`, `hasSession`); there is no role check anywhere | Corrected: every owner surface needs a server-side role refusal (list below), not only hidden UI. |
| The shell can hide owner links | `src/components/reading-desk/nav.ts` `NAV_LINKS` is one static list (Przegląd, Materiały, Źródła, Ustawienia) | New: a role-aware nav (guest: „Materiały” only, plus „Wyloguj” and the theme switch). |
| Journal caller classes cover all users | `src/core/portal/caller.ts` `callerFromCookieHeader` classes **any** cookie as `owner` (no store read, by design); `request_error caller=owner\|anon`, `client_error caller=…`, and the daily `client_owner=` threshold (`deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`) count it | Sharpened: a guest's errors would count as the owner's. Decide in research: keep the cookie-presence rule (accept, document) or add a word — a new word moves the EREs, wrapper case list and seam rows in one phase (run contract). |

## Owner surfaces the role check touches (FR-029: unchanged for the owner, refused for a guest at the server)

| Surface | Entry points (server) | Guest in S-02 |
|---|---|---|
| Dashboard „Przegląd” (incl. „Zużycie Claude” usage/plan card, engine state, sources state, „Ręczny przebieg”) | `src/app/page.tsx` | refused → redirect to `/items` (proposal) |
| Manual run | `src/app/dashboard/manual-actions.ts` `startManualRun`; `src/app/api/manual-run/route.ts` `GET` | refused (action result / 403) |
| Sources (S-06 M-2) | `src/app/sources/page.tsx`; `src/app/sources/actions.ts` `addSourceAction`, `removeSourceAction` | refused (page: not found / redirect; actions: refusal) |
| Settings: filters, model, pool, prompts, versions, digest recipients, test mail | `src/app/settings/page.tsx`; `src/app/settings/actions.ts` `saveFiltersAction`, `setModelAction`, `savePoolAction`, `savePromptAction`, `restorePromptAction`, `resetPromptAction`, `saveRecipientsAction`, `resetRecipientsAction`, `sendTestMailAction`; `src/app/api/settings/preview/route.ts` | refused |
| Item chat (owner's threads, usage meter) | `src/app/items/[id]/page.tsx` → `chatProps` / `ChatPane`; `src/app/items/[id]/chat/actions.ts` `createThreadAction`, `renameThreadAction`, `setPinnedAction`, `stopTurnAction`; `src/app/api/items/[id]/chat/route.ts` | **hidden** on the item page (no `ChatPane`, no owner thread is read) **and refused** at the actions and route — chat for guests is S-03 |
| Team summary | `src/app/items/[id]/share/page.tsx`; `src/app/items/[id]/share/actions.ts` `saveDraftAction`, `previewAction`, `sendAction`; `src/app/api/items/[id]/share/route.ts` | entry hidden (it lives in the chat pane), page and actions/route **refused** — S-03 |
| Guest administration (new) | new owner page/actions | owner-only by construction |
| Allowed to a guest | `src/app/items/page.tsx`, `src/app/items/[id]/page.tsx` (detail only), `src/app/logout.ts` `logout`, theme switch | allowed |

Out of the role check (no change): `/login`, `/login/verify`, the landing rewrite, `/api/health*`,
`POST /api/client-error`. `src/proxy.ts` `itemRouteDecision` keeps answering 404 for any signed-in session (guest too).
Note: the item list and page show channel/blog names as part of the material; that is not the „Źródła” surface.

## Portal, design and copy

- **The Signal kit has no guest, invitation, role or address-field view.** `designs/signal/` (`DESIGN.md`,
  `APP-HANDOFF.md`, `BACKEND-HANDOFF.md`, `dist/`, `screenshots/`) names only „Link do istniejącego logowania” and
  „zachowaj obecne zasady logowania” (`README.md`). Bound views: `/login` (address field), the shell nav
  (`src/components/reading-desk/app-shell.tsx`, `nav.ts`), the item page without the chat pane for a guest, and a new
  owner guest-management view.
- **DESIGN-GAPs (this slice; never invented as kit copy, proposals with a `[human]` acceptance row):**
  1. login address field (label, placeholder, the neutral „Jeśli logowanie jest dozwolone…” reply already exists and is kept);
  2. owner guest-management view — placement (proposal: a new page `/guests` „Goście” in the owner nav, modelled on
     `/sources`: list with state „zaproszony / aktywny / wygasł / wyłączony”, last login, invite form, „Wyłącz”/„Włącz”,
     „Usuń” through `ConfirmDelete`) — alternative a 7th `/settings` section;
  3. invitation mail (subject and body, Polish);
  4. guest item page without chat (whether a quiet note replaces the pane);
  5. guest nav and landing after login (guest `/` → `/items`).
  Phase 5 (081b726) shipped proposals for 1, 4 and 5 as `DESIGN-GAP` comments: the optional „Adres e-mail (dla gości)” field with the hint „Właściciel zostawia pole puste.” (`login-form.tsx`), a guest nav of „Materiały” only (`nav.ts` `navLinks`) and the item page with no chat column at all, no replacement note (`item-body.tsx`, `reader-chat.ts`); row 5.5 `[human]` accepts or replaces them.
  Phase 6 shipped proposals for 2 and 3 as `DESIGN-GAP` comments. Every string, for the owner to accept or replace (row 6.8 `[human]`):
  - nav: „Goście” (`/guests`, users icon; last in the owner nav);
  - `/guests` page (`page.tsx`): kicker „Czytelnicy spoza twojego konta”, h1 „Goście”, lead „Zaproś osoby, które mogą czytać materiały. Czatu i ustawień nie zobaczą.”; cards „Goście” (aside „Dostęp do materiałów”) and „Zaproś gościa” (kicker „Dostęp tylko do czytania”); empty state „Nie zaprosiłeś jeszcze nikogo.” / „Zaproś pierwszą osobę w formularzu.”; unavailable store: the shared engine state;
  - row (`guests-props.ts`, `guests-view.tsx`): status words „zaproszony / aktywny / wygasło / wyłączony”, „aktywny od <data>”, „ostatnie logowanie <data>”, `<details>` „Historia logowań”; buttons „Wyślij ponownie”, „Wyłącz”, „Włącz”, „Usuń” (dialog eyebrow „Usuwanie gościa”, note „Gość straci dostęp od razu. Zaproszenie będzie można wysłać ponownie, dodając adres od nowa.”);
  - invite form (`invite-form.tsx`): label „Adres gościa”, button „Zaproś” / „Wysyłanie…”;
  - result lines (`messages.ts`): „Zaproszenie wysłane.”, „Zaproszenie wysłane ponownie.”, „Gość wyłączony.”, „Gość włączony.”, „Gość usunięty.”, „Podaj jeden poprawny adres e-mail.”, „To jest adres właściciela portalu.”, „Ten adres jest już na liście gości.”, „Limit 10 gości.”, „Poczta portalu nie jest skonfigurowana, więc zaproszenie nie może wyjść.”, „Tego gościa już nie ma na liście.”, „Ta operacja nie pasuje do obecnego stanu gościa.”, „Nie udało się wysłać zaproszenia. Spróbuj ponownie.”, „Lista gości jest właśnie zmieniana. Spróbuj ponownie za chwilę.”, „Nie udało się wykonać operacji. Spróbuj ponownie.”;
  - invitation mail (`invite-mail.ts`, phase 2): subject „AI Digest — zaproszenie”.
- Reuse: `src/components/ui/` (`button`, `input`), `src/components/reading-desk/` (`AppShell`, `Card`, `EmptyState`,
  `SourceRow`-like rows), `ConfirmDelete` (its second caller fires follow-up `signal-portal-settings` #6), tokens only.
- E2E: every existing selector stays (`auth.setup.ts` button „Wyślij link logowania”, status „link jest już w drodze”,
  „Zaloguj”, „Wyloguj”); a guest E2E path (invite through the owner UI, sink mail, guest login, guest refused on
  `/sources`, `/settings`, `/`, chat route) is expected; the sink already exists (`tests/e2e/support/smtp-sink.ts`).
- Journal: new words with **counts and fixed words only**, never an address (e.g. `portal: guest_invite result=…`,
  `login_link result=… role=owner|guest|none`); every word the wrapper, `ad-ops-root` and
  `deploy/engine-line-fixtures.ts` parse keeps matching. `ad-ops-root` `cmd_runs` portal tag list gains new words only
  with a reinstall.
- FR-015: invite / disable / enable / remove / list get a CLI twin (`pnpm run guests …`, proposal) over the same
  `src/core/` operations; the list prints no address in a journal-bound line (CLI stdout to the operator is a decision
  for research: the owner's own terminal, not the journal).

## Open follow-ups whose Trigger names this slice (roles, login, guests)

No archived follow-up names M-3 S-02 `guest-access`, a guest or a role. Every `Trigger: S-02` found in
`context/archive/*/follow-ups/review-fixes.md` is the **M-2** S-02 (`run-and-source-status`) and is not this slice.
Thematically adjacent ones, with a take:

| Follow-up | Trigger | Take |
|---|---|---|
| `2026-11-13-portal-login-readiness` OB-54 „Throttle counts failed sends” (still open) | M-2 S-02 | **Not fired** by id, but this slice rewrites the throttle per person: **ride-along in scope** (count only sent / or refund on a failed send for the person's bucket) — the plan decides; cheap and on the same function `recordLinkRequest`. |
| `2026-11-13-portal-login-readiness` impl-review F3 `portalLog` dedup map | „S-02, or RSS growth” | Already closed by `run-and-source-status` (bounded map). Not fired. |
| `2026-11-13-portal-readiness-classify` owner-login-link #2/#6 („first portal slice that writes `portal.db` outside the login flow”) | condition | Closed already (tolerance policy; one handle per process). If guests stay out of `portal.db` the condition does not even arise. |
| `2026-11-17-portal-landing-page` #4 `gate.ts` not Prettier-formatted | „the next change that edits `src/core/portal/gate.ts`” | **Fires if** the plan edits `gate.ts` (likely, if the role decision is put next to the gate rules): reformat in the same phase. |
| `2026-11-24-landing-gates` F3 landing `Cache-Control` | „next change to `src/proxy.ts` `landingRewrite` handling” | **Not fired** unless the landing rewrite changes; the role check must not touch `landingRewrite` / `private, no-store` (`prod-verify.sh` `ships_landing` greps it). |
| `2026-11-22-signal-portal-settings` #6 `ConfirmDelete` trigger variant | „a second caller of `ConfirmDelete`” | **Fires if** guest removal uses `ConfirmDelete` (proposal): add the `triggerVariant` prop then. |
| `2026-11-23-portal-client-errors` #7 ops view crowding by `caller=anon` | `fix:engine-store-faults` or crowding | Not fired. |
| `2026-11-28-plan-usage-meter` (S-01 of M-3) | name S-03 only | Not fired. |

## Autonomous decisions

1. **Next step `/10x-research guest-access`, not the skill default `/10x-plan`.** Chosen: research (fixed by the step
   prompt; the store shape, session/role resolution on four check paths, the per-person throttle and the backup file
   set are open). Rejected: `/10x-plan` (store and session shape unknown), `/10x-frame` (framing is the PRD's own).
   Would change it: the store and session design already settled on disk.
2. **Scope: invite / disable / enable / remove, activation by first link, login log, per-person link limit, guest
   browses list and item pages only.** The chat pane is **hidden** for a guest and every chat and share entry
   (page, Server Actions, both SSE routes) **refuses** a guest at the server; guest threads, pool and self-only share
   are S-03. Rejected: showing a disabled pane with an „S-03” note (copy not in the kit; leaks a feature not yet
   given). Would change it: the owner asking for a visible „wkrótce” pane, or S-03 merged into this slice.
3. **Every owner-only surface refuses a guest at the server** (table above), with one shared role helper
   (`requireOwner`-like beside `requireSession`), and a guest's `/` goes to `/items`. Rejected: UI-only hiding
   (PRD guardrail „Gość nigdy nie widzi…”). Would change it: nothing in the PRD.
4. **Guest data in a new optional store with its own forward-only track, not `portal-migrations/0002`.** Why: the
   previous image would refuse `portal.db` (`DB_TOO_NEW`) and lock the owner out on rollback, and `portal.db` is not
   backed up while the PRD wants guest addresses in the backup. `[human-review]` because backing the new file up
   changes the snapshot file set (wrapper + Pi pull script, reinstall + owner's Pi copy, as with `usage.db`); the
   alternative is to keep it out of the backup (contradicts PRD § Kompatybilność danych). Would change it: research
   showing guest sessions must live in `portal.db` for the proxy hot path, or the owner accepting guests unbacked-up.
5. **Owner login stays as today: the new address field is optional; an empty field mails the owner as now.** A typed
   address matching the owner, an invited/active guest, or anything else gets the same neutral reply (no
   enumeration); only owner and eligible guests get a link. Rejected: a required field (changes FR-029 behaviour and
   `auth.setup.ts`). `[human-review]` (owner-facing behaviour of the login screen). Would change it: the owner
   preferring a mandatory field.
6. **Invitation lifetime 7 days (PRD „kilka dni”), per-person link limit = today's numbers per person (3 / 15 min,
   10 / 24 h) with the owner in an own bucket that guest/unknown requests cannot consume, plus a global ceiling.**
   `[human-review]` (numbers not in the PRD). Would change it: the owner fixing other numbers.
7. **No address in any journal line, commit or fixture copied from production**; the owner sees addresses only in the
   portal page (and CLI output on the operator's terminal, research to confirm). E2E uses sink-only test addresses.
   Would change it: nothing (PRD guardrail, run contract).

# Handoff — `guest-access` (slice S-02)

Written by the `/10x-impl-review guest-access` step of run `2026-11-28-m3` (2026-11-29): Phase 7 (browser proof GA-E1…GA-E5) is committed as `e87f007`; rows 7.1–7.3 ticked, 7.4–7.7 `[human]` and 7.8 `[reviewer]` open. All impl and E2E phases are done; the next step is the implementation review, and the one thing it must not miss is the address-bar follow-up (guest login leaves the URL at `/`).

## 1. State

| | |
|---|---|
| Branch | `feat/guest-access`, cut from `main` at `49cbffa` |
| Commits | identity, research, plan, plan review, `a9f1a93` (p1), `b031ca9` (p2), `b5e4b42` (p3), `41fd313` (p4), `081b726` (p5), `0e3f281` (p6), `e87f007` `test(guest-access): dowód przeglądarkowy ścieżki gościa (p7)`, each followed by its `docs … postęp pN` commit (p7's is the one after this file) |
| Pushed / PR / merged | no / no / no |
| `change.md` status | `implementing` |
| `## Progress` rows remaining | see `grep -c '^- \[ \]' plan.md` (manual rows only: 1.7, 5.5, 5.6, 6.8–6.11, 7.4–7.8) |
| Working tree | clean after the docs commit |

## 2. Artifacts

| path | what it is |
|---|---|
| `src/app/guests/` (`page.tsx`, `guests-props.ts`, `guests-view.tsx`, `invite-form.tsx`, `guest-actions.tsx`, `actions.ts`, `messages.ts`, `types.ts`, `actions.test.ts`, `guests-view.test.ts`) | owner page `/guests` (`connection()` then `requireOwner`, `AppShell role="owner"`), five Server Actions (`requireOwner` first, then the Phase 2 operations, one `guest_admin=` line each) |
| `src/core/guests/address.ts`, `operations.ts`, `src/core/portal/login.ts` | `normaliseGuestAddress` is now the single normaliser (invite and login by address) |
| `src/components/reading-desk/nav.ts`, `app-shell.tsx`, `icons.tsx` | „Goście” (`/guests`, `UsersIcon`) last in the owner nav |
| `deploy/ops/ad-ops-root`, `deploy/ops/ad-ops.test.ts` | `guest_admin=` in the `cmd_runs` portal alternation and its header comment; own test row. Reinstall of `deploy/` happens at ship |
| `src/app/role-guard-scan.test.ts`, `src/app/shell/nav-role.test.ts` | owner actions ≥ 24, owner pages ≥ 5; nav labels |
| `tests/e2e/guest-access.spec.ts`, `playwright.config.ts` (project `guests`, after `manual`; `chromium` ignores the spec) | GA-E1…GA-E5, one serial chain |
| `tests/e2e/support/mailbox.ts` (`mailsTo`, `waitForLinkTo` by `To:`, `subjectOf`/`headers` moved here from `settings.spec.ts`), `seed-constants.ts` (`SEED_GUEST_ADDRESS`, `SEED_UNKNOWN_ADDRESS`), `engine-seed.ts` (deletes `guests.db*`) | Phase 7 support |
| `AGENTS.md`, `deploy/README.md` (§ 16 „Goście”, § 17 `guests.db` note), `context/changes/guest-access/change.md` (every proposed string), `follow-ups/review-fixes.md` (new), `plan.md`, this file | docs and sweep |

## 3. Verification

| command | result |
|---|---|
| lint + format:check, typegen + tsc | OK, OK |
| Vitest full, last run after the final edit | 224 files / 4206 tests (phase 5 end 222 / 4182: +2 files, +24 tests; main baseline 211 / 4029: +13 files, +177 tests). Sandbox disabled |
| `pnpm build`, `scripts/portal-local.sh smoke 3100` | OK, OK (7 PASS) |
| E2E full suite (phase 7, after the last edit) | 120 passed (baseline 115, delta +5); ports 3100-3103 empty afterwards. Lint, format:check, typegen + tsc, Vitest 224 files / 4206 tests (unchanged, no unit delta), build, smoke 3100 (8 PASS) all OK |
| shellcheck (`koalaman/shellcheck:v0.11.0`) on `deploy/ops/ad-ops-root` | clean, rc 0. The installer container test is row 6.11 `[reviewer]` (CI) |
| Break: drop `requireOwner()` from `removeGuestAction` | `role-guard-scan` red (unguarded Server Action; the ≥ 24 count row also red, 23) and `actions.test.ts` „every action refuses a guest…” red (`removeGuest` ran); restored. Meta-check: both prove the guard itself (the action ran its operation with no owner check, and the scan sees the missing first statement), not just a count |
| Seam greps | `requireSession` only in the scan test's own assertion; `guests.db` path built once (`guestsDbPath`, others are tests and the login seam); no `@` in any `portal:` string under `src/core/guests/` and `src/app/guests/`; one cookie-name pair (`config.ts`); one address normaliser (new) |

| Phase 7 breaks (each restored by `git checkout -- src`) | GA-E3: removed `requireOwner()` from `src/app/settings/page.tsx` and `settings` from `guestRedirect` in `src/core/portal/gate.ts` → GA-E3 red (guest stayed on `/settings`), E4–E5 skipped (serial). GA-E2: `chatForRole` always builds → red (`Rozmowa` heading present for the guest). GA-E1: `inviteGuest` no `sendMail` → red (no mail `To:` the guest within 20 s). GA-E4: typed-address path ignores every guest → red (no mail to the guest). GA-E5: dropping only the session delete in `setDisabled` stayed GREEN (the lookup `findGuestSession` also requires `g.state = 'active'`: two independent guards); dropping both → red (the disabled guest still reached `/items`). Meta-check: GA-E5 proves the rule "disabled = no access", not one of its two layers; the plain-label/selector was never the thing broken |
| Covered non-browser aspects | The neutral reply for an unknown address is asserted in the browser (same status text, no mail `To:` it), but the code path that makes it neutral (`after()` in `requestLink`) is broken only through the mail leg; its unit proof is `src/app/login/actions.test.ts` and `src/core/portal/login.test.ts`. The 403 on `POST /api/items/<id>/chat` is covered only in the break of GA-E3 through the guest redirect; the route's own guard by `src/app/role-guard-scan.test.ts` |

ADAPT: plan says `NavLink["href"]`/`LINK_ICON` entries only; reality also needed `UsersIcon` in `icons.tsx` (no suitable icon existed). The first E2E-order choice (Goście before Ustawienia) broke `src/app/settings/nav.test.ts`; Goście is last. Driver stayed `impl`; prompts decided in place.

## 4. Next command

/10x-impl-review guest-access

## 5. Open

- Manual rows (human checklist): 1.7 `[reviewer]` (CI at ship); 5.5 `[human]` (login copy, guest nav, chatless page: DESIGN-GAPs 1, 4, 5), 5.6 `[visual]`; 6.8 `[human]` (`/guests` placement and copy, invitation mail: DESIGN-GAPs 2, 3), 6.9 `[visual]`, 6.10 `[reviewer]`, 6.11 `[reviewer]` (ops-check at ship); 7.4 `[human]` — blocks: S-03; 7.5 `[human]` — blocks: S-03; 7.6 `[human]`; 7.7 `[human]` — blocks: S-07; 7.8 `[reviewer]`.
- DESIGN-GAP 2 and 3 strings are listed in `change.md` § Portal, design and copy; the invitation copy is in `src/core/mail/invite-mail.ts`.
- Follow-ups: `context/changes/guest-access/follow-ups/review-fixes.md` (`guests.db` backup, `Trigger: S-07`; no alarm on `guest_admin=`; `caller=guest` client errors count nowhere).
- Follow-up found by GA-E2 (`follow-ups/review-fixes.md`, `Trigger: S-03 | impl-review`): after a guest confirms the link the address bar stays at `/` while the item list renders (Server Action redirect to `next=/`, the proxy answers `/items`); `confirmLogin` in `src/app/login/actions.ts` could default to `/items` for a guest. The spec asserts the list heading, not the URL.
- Phase 7 (done) needed: the owner invites through `/guests` (`#guest-address`, „Zaproś”), the sink mail carries `/login/verify?token=`, guest cookie `ai_digest_guest`; guest refused on `/sources`, `/settings`, `/`, chat and share routes. No spec visits `/guests` yet.
- Migration on data: orchestrator's gate (profile: none). Known risks as in plan.md `## Known risks`.

## 6. Autonomous decisions

1. **Commit set = the planned files only; subject taken as proposed** — no unrelated dirty paths existed. Would change: nothing.
2. **Guest token expiry is inclusive (`>=`)** so an invite token is valid exactly up to the invitation bound, matching the derived status where the bound is still `invited`. Rejected: the portal's `>` (would make an invitation expire 1 ms earlier than its status says). Would change: a Phase 3 reason to align with `consumeLoginToken`.
3. **`consumeGuestToken` returns `{guestId, session}`; sessions live `GUEST_SESSION_DAYS = 30` in the store** — the plan's `[human-review]` number (row 7.5) stays open.
4. **Plan-prior items kept:** Phase 4 split, `AppShell` `role` prop, backup deferral to S-07 (see the plan's `## Autonomous decisions`).
5. **Phase 2 decisions:** commit set = the planned files plus `guests/test-support.ts` (shared SMTP sink helper, not a test file); subject taken as proposed. `guests list` prints `address=` on operator stdout `[human-review]` (plan decision kept). CLI exit 2 for a busy store, as the plan says. Would change: nothing.
6. **Phase 3 decisions:** commit set = the planned files plus `src/app/login/actions.test.ts` (new); subject taken as proposed. The address path logs `result=not_configured role=none` when the config is missing and `result=ignored role=none` for a malformed address. A guest store fault logs the existing `login_link db error` plus `result=failed|busy role=guest`. `sessionRole` and `endGuestSession` never create `guests.db`. Would change: nothing.

7. **Phase 4 decisions:** commit set = the planned files (incl. `session.test.ts`, `logout.test.ts`, `proxy.test.ts`); subject taken as proposed; stop after the phase. `routeSession` returns `Session | Response` and the three streaming routes keep their own `json()` helper for other refusals. The 401 body and `no-store` header are byte-equal to before. Would change: nothing.

8. **Phase 5 decisions:** commit set = the planned files plus `src/app/shell/nav-role.test.ts`, `items/[id]/reader-chat.{ts,test.ts}`; subject taken as proposed; stop after the phase. A guest item page drops the chat column entirely instead of showing a note (DESIGN-GAP 4 proposal, row 5.5). `ItemNotFound` became async (`shellRole()`), so `items/[id]/not-found.tsx` wraps it in Suspense. Would change: the owner wanting a note in place of the chat.

9. **Phase 6 decisions:** commit set = the planned files plus `src/core/guests/address.ts` (the one address normaliser the sweep forced: `operations.ts` and `login.ts` each had their own copy), `src/app/shell/nav-role.test.ts` and `src/app/role-guard-scan.test.ts` count edits; subject taken as proposed; stop after the phase. „Goście” is last in the owner nav (`/settings` nav test pins „Ustawienia” right after „Źródła”). `ConfirmDelete` got no `triggerVariant` prop: the guest „Usuń” is the same quiet button, so the prop would be unused (follow-up #6 closed by that decision). `guest_admin=` carries no id and no address. The `guest_admin` ops test is its own `it`, not a row of the chat/share test (`cmd_runs` keeps only the last 20 portal lines, so appending pushed the first rows out). Runbook invocation of `pnpm run guests` on the server is the engine image's `docker run … guests <cmd>` with `portal.env`. Would change: the owner wanting the guests view as a `/settings` section.

10. **Phase 7 decisions:** project `guests` runs after `manual` (never beside another signed-in spec); one `test.describe.serial` chain because every step builds on the guest row; guest contexts are hand-made and route `i.ytimg.com` themselves. GA-E2 asserts the `Materiały` heading, not `toHaveURL(/items)`, because of the address-bar quirk above `[human-review]` (rejected: editing `src/` product code in an E2E step). The unknown-address "no mail" is asserted after the known address's mail arrived (no fixed wait). Subject taken as proposed; stop after the phase. Would change: the owner wanting the URL fixed (then GA-E2 gets the URL assertion back).

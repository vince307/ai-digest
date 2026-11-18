---
change_id: digest-recipients-test-mail
title: Adresy docelowe digestu ustawiane w portalu i mail testowy
status: archived
created: 2026-11-18
updated: 2026-11-18
archived_at: 2026-11-18T21:35:01Z
---

## Notes

Roadmap slice **S-09** `digest-recipients-test-mail` (run `2026-11-18-silent-fallbacks-s09`, second of two slices,
after the non-roadmap `fix:silent-fallback-alarms`, PR #99), branch `feat/digest-recipients-test-mail`, cut from `main`
at `eb72da0`. PRD refs: FR-013 (with FR-014, FR-015, FR-016). Prerequisite S-06 is `done`; S-07 (the `settings.db`
store this slice builds on) is `done` too.

**PRD version.** The roadmap header still cites `context/foundation/prd-v2.md`; the current PRD since 2026-11-18 is
`context/foundation/prd-v3.md`. FR-013 and FR-014 are word-for-word the same in both (checked with `diff`), so the
slice's requirements do not move; the roadmap's citation is stale only. Not edited here (the roadmap is owned by
`/10x-roadmap`; `/10x-archive` touches its S-09 row).

Outcome (roadmap, FR-013): the owner sets the digest's destination address(es) in the portal and sends a test mail; the
address the login link goes to is set only on the server, never in the portal.

### Roadmap claims checked against the repo now (`feat/digest-recipients-test-mail` at `eb72da0`, 2026-11-18)

| Roadmap claim (plan time) | Repo now | Correction |
|---|---|---|
| FR-013 „Było: zmienne na serwerze” | `send` reads **one** address: `src/core/mail/smtp.ts` `readMailConfig` requires the six names, `MAIL_TO` passes `isSingleAddress` (no `,;` or whitespace), `src/core/run-send.ts` `sendOneWeek` sends `to: config.to`. On the server the six names live in `/opt/ai-digest/secrets.env` (`deploy/README.md` § 7, `MAIL_TO=<twój adres, dokładnie jeden>`) | holds; the change is one → a list, and env → store |
| `MAIL_TO` is only the digest's address | `MAIL_TO` is also the target of `notify-failure` (`src/core/run-notify-failure.ts`, every unit alert and the Friday check alarm) and part of `check-mail`'s config read (`src/core/run-check-mail.ts`, daily wrapper) | the slice must not move alerts: `MAIL_TO` stays required and stays the alert address (decision 3) |
| Login address „ustawia się wyłącznie na serwerze” | already true: `PORTAL_LOGIN_EMAIL` is read only by `src/core/portal/config.ts` `readPortalConfig` from `/opt/ai-digest/portal.env` (§ 16 step 5, seven names); no portal surface writes it | holds; the slice must keep it so (no form field, no store key, a test asserting the login path never reads the recipients store) |
| Risk: „Ostatni, bo zależy od ustawień w bazie” | the settings database exists since S-07: `<root>/data/settings.db`, `src/core/db/settings.ts` (own track `src/core/db/settings-migrations/`, only `0001_settings.sql`; key/value table `settings(key, value, updated_at)`, created by the first writer, readers answer `absent`). S-08 usage pool already added keys `pool_thread`/`pool_day` **without a migration** (`readPoolRows`/`setPoolRows`) | the store exists; recipients can be one more key (decision 2), so **no migration is expected** |
| Prerequisite S-06 | done (`context/archive/2026-11-16-portal-sources/`); S-07 done (`context/archive/2026-11-17-filters-prompts-model/`) | none |
| Parallel with S-05, S-07, S-08 | all three shipped; S-05's share composer has its own recipient parser `src/core/share/rules.ts` `parseRecipients` (CR/LF/NUL refused, `,;` and whitespace split, lower-case, dedupe, `RECIPIENTS_MAX` 10) | reuse `parseRecipients` (or lift it to a shared module) instead of a second parser (FR-015 spirit) |
| FR-014: engine reads settings on every run, also without the portal | `summarise` already does: `src/core/settings/effective.ts` `effectiveSummariseConfig` (any store fault → image defaults, BUSY retried twice, never throws, never creates the file); the Friday `send` runs in the engine container with `--env-file secrets.env` and the engine root mounted (`deploy/systemd/ai-digest-run.sh` friday branch, `step send`) | `send` gets an analogous effective read: stored list when present and valid, else `MAIL_TO` (decision 4) |
| Silent fallbacks are alarmed (shipped 2026-11-18, `fix:silent-fallback-alarms`) | `daily_alerts` gained `settings-store` for `settings=too_new|unreadable` on the `summarise:` header | a recipients fallback caused by a store fault must be equally loud: a `send:` word plus a Friday alarm reason (decision 5) |
| Test mail | no test-mail command or action exists; `check-mail` only verifies the transport (`verify()`, no message). Portal mails today: login (`src/core/mail/login-mail.ts`) and team note (`src/core/mail/share-mail.ts`, caps `SENDS_PER_DAY` 10 per Warsaw day), both through `createTransport` with `readTransportConfig` from `portal.env` (`SMTP_*`, `MAIL_FROM`; no `MAIL_TO` there) | new: one test-mail operation in `src/core/`, two entries (portal action + CLI), through the portal's transport (decision 6), with its own cap and journal word |

### What the slice changes (scope)

1. **Store.** A `digest_recipients` key in `settings.db` `settings` (value: the normalised list, e.g. JSON array or
   comma-joined; research picks), written by one operation in `src/core/settings/` (`setRecipients`, refusing empty,
   invalid, over-cap or CR/LF/NUL input; „reset to server default” deletes the key). Absent key = `MAIL_TO`.
2. **Engine.** `send` resolves recipients through one effective read (`effectiveRecipients` beside
   `effectiveSummariseConfig`): stored list (valid) → that list; key absent → `MAIL_TO`; store `too_new|unreadable`
   or a stored value that fails validation → `MAIL_TO` plus a visible word. The `send:` lines gain
   ` recipients=<data|env> count=<n>` (counts and fixed words only, never an address). The redactor covers every
   stored address. One mail to all recipients (To vs Bcc and partial `rejected` handling: research; the marker
   `send_started_at` semantics stay per week).
3. **Portal.** A „Adresy digestu” section on `/settings` (`Card` with the list, save, „przywróć adres z serwera”,
   „Wyślij mail testowy”), Server Actions with `requireSession` first, `settings_save=… kind=recipients` and a new
   `test_mail=<sent|failed|uncertain|refused|cap|busy> recipients=<n>` journal word (fixed words and counts only), plus
   `deploy/ops/ad-ops-root` word list, readiness unchanged.
4. **CLI.** `pnpm run settings set-recipients <a,b,…> | default-recipients` and a `test-mail` command (FR-015: one
   operation, two entries).
5. **Docs.** `deploy/README.md` § 7 (`MAIL_TO` becomes the fallback and the alert address), § 15 (new journal and
   Friday words), § 16 (`/settings` recipients, test mail), `AGENTS.md` Settings bullet and Commands.

Out of scope: moving `PORTAL_LOGIN_EMAIL` or the alert address into the store; per-recipient language/format;
resend/forward of a digest (FR-005, parked); the share composer's default recipients and chips (follow-up below,
not triggered into scope).

### Migration (profile § 4)

**Not expected.** Recipients ride the existing key/value `settings` table, exactly as the usage pool did. That keeps
the `settings-migrations` track at `0001`, so:
- rollback is safe both ways: the previous image's `readSettingsState` reads only the keys it knows and ignores
  `digest_recipients`; its `send` keeps using `MAIL_TO` from `secrets.env`, which stays required;
- the S-07 follow-up 8 (`runBackup` fails the whole snapshot on a newer optional database, `Trigger: settings-migrations/0002`)
  and usage-metering follow-ups 4 and 7 (same trigger class) do **not** fire.
If research finds a reason for a table (history of recipient sets, per-address metadata), that is a `0002` on the
settings track and those three follow-ups enter scope — record it then.

### `deploy/` changes (expected)

- `deploy/ops/ad-ops-root`: the `portal:` word filter learns `test_mail=` (reinstall, runbook § 15).
- `deploy/systemd/ai-digest-run.sh`: a Friday alert reason when `send:` reports a store-fault fallback (mirrors
  `settings-store` of `fix:silent-fallback-alarms`), with its test; `install-ops.test.sh` stays green.
- No new secret, no new env name in `portal.env` or `secrets.env`.

### Design source (profile § 6) and copy

- **Kit (`designs/`, read-only, historical):** no `/settings` recipients screen and no test-mail control. Pieces that
  exist: `RecipientForm` in `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` (label „Odbiorcy”, hint
  „Kolejne oddziel przecinkiem lub średnikiem.”, validation copy „Podaj co najmniej jeden poprawny adres.”), the
  `SentConfirmation` primitive (`designs/src/components/reading-desk/primitives.tsx`; not yet in `src/`), and
  `designs/docs/SCREENS.md` line „Odbiorcy [settings defaults / typed addresses…]” for the share composer (settings as
  the default source of share recipients).
- **Views this slice binds:** `/settings` (one new `Card` in `src/app/settings/page.tsx`, tokens and
  `src/components/ui/`, `src/components/reading-desk/` only); the test-mail message itself (`src/core/mail/`, through
  `htmlShell` of `compose.ts`).
- **DESIGN-GAPs (to be numbered by the plan, copy proposed by the run, owner accepts or replaces):**
  - G1 the „Adresy digestu” card: title, hint (incl. that the login address is not here), the „z serwera” state
    when the key is absent (show that `MAIL_TO` is in force without printing it? decision 7);
  - G2 the „Wyślij mail testowy” button, its pending/sent/failed/uncertain/cap copy (SCREENS: „Przekazano do
    wysyłki” confirms SMTP acceptance only; never „dostarczono”);
  - G3 the test mail's subject and body (e.g. „AI Digest — mail testowy”), Polish.

**DESIGN-GAP copy chosen by the plan** (owner confirms in `plan.md` Progress 3.5): G1 card „Adresy digestu” with
„Obowiązuje adres z serwera (MAIL_TO).” and „Przywróć adres z serwera”; G2 „Wyślij mail testowy” states and the
transport note („Mail testowy idzie przez konfigurację SMTP portalu…”); G3 subject „AI Digest — mail testowy”. Full
strings: `plan.md` Phase 2 § 2 and Phase 3 § 3.

### Open follow-ups whose `Trigger:` names S-09, this change, recipients, or a file this slice will edit

| Source | Follow-up | Trigger | Take |
|---|---|---|---|
| `context/archive/2026-11-16-team-summary-share/follow-ups/review-fixes.md` „Share page: no recent-recipients management…” | per-address chips, forgetting recent addresses on the share page | owner row 5.7 or **S-09 (settings, default recipients)** | **out of scope, noted**: S-09 stores *digest* recipients; prefilling the share composer from them is a different product decision (team vs. digest audience). Record for the plan as a candidate `[human]` row, do not build |
| `context/archive/2026-11-17-filters-prompts-model/follow-ups/review-fixes.md` 11 | make prompt save one transaction | next edit of `src/core/settings/operations.ts` or `src/core/db/settings.ts` | **triggered** (the slice adds a store accessor and an operation there). Small, same files: in scope as a side fix if the plan agrees; otherwise re-defer with the trigger moved |
| same file, 13 | `settings-props.ts` logs `settings_db=sources|default_prompt` under the store word | next edit of `src/app/settings/settings-props.ts` or the `portal:` word list in `deploy/ops/ad-ops-root` | **triggered** (both files change). Small rename of two words; plan decides fold-in vs. re-defer |
| same file, 14 | refused filters save resets the form | next edit of `filters-form.tsx` | not triggered unless the plan touches that form; the new recipients form must **not** repeat the bug (keep the submitted value on refusal) |
| same file, 8; `context/archive/2026-11-17-usage-metering/follow-ups/review-fixes.md` 4, 7 | newer optional DB fails the snapshot; `migrate` race | `settings-migrations/0002` | not triggered (no migration, see above) |
| `context/archive/2026-11-17-usage-metering/plan.md` row 6.7 | a cost line in the digest mail | owner decision 2026-11-18: „nie teraz” | **out of scope** (owner decided; no trigger) |
| `context/archive/2026-11-17-audit-fixes-ob158/follow-ups/review-fixes.md` „`turn.ts`/`share.ts` duplicate the execute/log shape” | shared execute helper | next feature slice that edits either execute | not triggered (test mail is not a model call) |
| `context/archive/2026-11-07-add-source-command/…`, `2026-11-11-audit-fixes-batch/…` 11, `2026-11-11-observability-fixes/…` 9 | `Trigger: S-09` | — | **false match**: phase-1 roadmap id S-09 (blog-post-summaries); closed or re-deferred there |

### Suggested phase cut (coarse, for `/10x-plan`; research may move rows)

1. Store + effective read + `send` on the list (engine, `tdd`): `digest_recipients` accessors, `setRecipients`,
   `effectiveRecipients`, `run-send` lines and redaction, fallback words.
2. Test-mail operation + CLI entries (`tdd`): compose, cap, journal word, `settings set-recipients|default-recipients`,
   `test-mail`.
3. Portal `/settings` card and actions (`impl` + E2E through the SMTP sink).
4. Wrapper/ops words and runbook (`impl`, `ops-check`).
5. Review, visual gate (both themes, 1280/400), docs.

## Autonomous decisions

| # | Question | Chosen | Rejected | Why | What would change the answer |
|---|---|---|---|---|---|
| 1 | Next step after `/10x-new` | `/10x-research digest-recipients-test-mail` | `/10x-plan` (skill default), `/10x-frame` | Step prompt fixes it; the send path, rollback, fallback alarm and test-mail transport need grounding | none: fixed by the run |
| 2 | Where the recipients live | one key `digest_recipients` in `settings.db` `settings` (no migration) | a new table (`0002`); a field in `data/sources.yaml`; a separate `recipients.db` | the key/value table exists, the pool keys set the precedent, no track bump keeps rollback and backup untouched; `sources.yaml` holds sources/filters, not mail | a need for history or per-address metadata (then `0002` + the three migration-triggered follow-ups) |
| 3 | Fate of `MAIL_TO` | stays required in `secrets.env`; it is the fallback digest address **and** the alert address (`notify-failure`, `check-mail`) | drop `MAIL_TO` once a list is stored; send alerts to the stored list | rollback safety (previous image needs it), alerts must not depend on a portal-editable store (same reasoning as FR-013's login address), and `check-mail`/`notify-failure` stay unchanged | owner asks for alerts to follow the digest list |
| 4 | How `send` reaches the stored list | an effective read in `src/core/settings/` (sibling of `effectiveSummariseConfig`), never throwing, never creating `settings.db`, BUSY retried | the portal writing `MAIL_TO` into a file; `send` reading the list through the portal | FR-014 (engine reads settings without the portal) and the existing pattern | none expected |
| 5 | A fallback caused by a store fault | visible word on `send:` plus a Friday alarm reason | silent fallback to `MAIL_TO` | `fix:silent-fallback-alarms` just made the equivalent summarise fallback loud; a wrong audience for a week is the same class | owner accepts silent fallback |
| 6 | Test mail transport | the portal's transport (`portal.env` `SMTP_*`/`MAIL_FROM`, as login and share), to the **stored** list (or `MAIL_TO` fallback is unknown to the portal → see 7), cap per Warsaw day | a new S-08 spool kind so the engine (with `secrets.env`) sends it | the step prompt names the portal transport; no wrapper/unit change, no reinstall dependency for the feature. Caveat recorded for research: `portal.env` and `secrets.env` are two copies of the SMTP names, so a portal test proves the portal's copy, not the Friday path | research shows the two copies diverge in practice, or the owner wants proof of the engine path (then spool kind `test-mail`) |
| 7 | Test mail / card when no list is stored | the portal cannot see `MAIL_TO` (not in `portal.env`); the card shows „adres z serwera (`MAIL_TO`)” without the value and the test button asks for a stored list first | adding `MAIL_TO` to `portal.env` | keeps `portal.env` at seven names and never shows a server secret value in the portal | owner wants the server address visible/testable from the portal |
| 8 | Share composer default recipients (team-summary follow-up) | out of scope, plan may add a `[human]` row | prefill share recipients from the digest list | different audience; FR-008 is done | owner asks |

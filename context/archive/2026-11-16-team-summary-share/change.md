---
change_id: team-summary-share
title: Podsumowanie wątku dla zespołu — poprawka, wysyłka mailem i kopiowanie
status: archived
created: 2026-11-16
updated: 2026-11-16
archived_at: 2026-11-16T04:54:13Z
---

## Notes

Roadmap slice **S-05 `team-summary-share`** (run `2026-11-15-obsfix4-s04-s06-s05`, fourth of four slices), branch
`feat/team-summary-share`, cut from `main` at `6f421de` (merge of PR #79, `portal-sources`). Outcome (roadmap,
verbatim): „Właściciel może jednym przyciskiem zamienić wątek w podsumowanie dla zespołu, przejrzeć je i poprawić, a
potem wysłać mailem na wybrane adresy albo skopiować (Markdown / format do komunikatora zespołu).”

PRD (`context/foundation/prd-v2.md`): FR-008 (must-have; Socrates: „maile z mojego SMTP do innych” → mail stays, copy
is in scope so the share never depends on sending); FR-009 (browse/resend sent summaries) is **nice-to-have** and out
of this slice; FR-006 guardrail and § Business Logic Changes (portal work yields to scheduled runs and never exhausts
the model limit the nightly summarise needs; the owner sees why an action did not start); Constraints („Rozmowa działa
na tej samej subskrypcji modelu co silnik, nigdy na płatnym kluczu”; forward-only changes the previous image
tolerates; shared server); § Access Control (everything behind the session, single owner, no public share pages —
Non-Goals: „publicznych stron podsumowań”). Working plan: `ai-digest-2-PLAN.md` § 8.4 (button „Podsumuj i wyślij”,
`prompts/share.md`: context, key insight, how it applies, next step, source link + timestamps; PL/EN, default EN;
preview + edit; subject suggested; send through the same mail code; „Copy as Markdown” and „Copy for Slack”) and § 8.5
(`shares` table sketch).

### Roadmap claims checked against the repo now

| Roadmap claim (plan-time) | Repo now (2026-11-16, `6f421de`) | Correction |
|---|---|---|
| Prerequisite S-04 (wątki istnieją) | Shipped (PR #78, `c538ca8`): `chat.db` with `threads`, `messages`, `chat_pause` (`src/core/db/chat-migrations/0001_chat.sql`), store `src/core/db/chat.ts`, turn `src/core/chat/turn.ts` `runChatTurn` with guards `src/core/chat/guards.ts` `chatAvailability` (disabled / no_context / run_active / window / paused / budget), single-flight `active-turn.ts`, adapter `agent.ts` `createChatAgent`, pane `src/app/items/[id]/chat/` | holds; the generation reuses this path (see Production risks) |
| „jednym przyciskiem zamienić wątek” works for the owner | In production the chat is `disabled`: `chatAvailability` needs `CLAUDE_CODE_OAUTH_TOKEN` in `portal.env`, which is the owner's open S-04 row 3.8 (and 5.6 first live turn). So production has **no threads** and no generation | the slice ships **dark in production** until 3.8: the button shows the existing refusal; E2E proves it through the accepted fake `query` (`src/core/chat/e2e-query.ts`, `fakeAccepted`) |
| „wysłać mailem na wybrane adresy” | `src/core/mail/smtp.ts` (`readTransportConfig`, `createTransport`, `redactor`, `isSingleAddress`, `isCertainlyUndelivered`) serves `send` and the login mail (`src/core/mail/login-mail.ts`); `portal.env` carries `SMTP_HOST/PORT/USER/PASS`, `MAIL_FROM` (+ `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`), no `MAIL_TO`; the transport sends to one address today | the share needs a multi-recipient send over the **same transport**, recipients typed by the owner, validated server-side one by one; no new secret, no `portal.env` change |
| „skopiować (Markdown / format do komunikatora)” | No clipboard or Slack-format code in `src/`; the kit has `designs/src/lib/copy-for-slack.ts` (+ test) and `designs/src/email/render.ts` `renderShare` | port the kit's behaviour into `src/` (kit is read-only, never imported) |
| Answers ready to share | S-04 answers are **plain text** (Markdown rendering deferred, follow-up „Trigger: S-05”); the digest mail already renders Markdown with raw HTML escaped (`src/core/mail/compose.ts`, markdown-it) | the preview and the mail HTML reuse the escaped markdown-it path; chat-answer Markdown is a scope call (below) |
| Parallel with S-06, S-07, S-08, S-09 | S-06 shipped (`6f421de`); S-07/S-08/S-09 not started | „recipients from settings” (SCREENS) has no source: digest recipients are S-09. No default recipient |
| Blockers: — | production generation blocked by owner row 3.8 (token) | not a blocker for the slice; a blocker for the outcome in production |
| Unknowns: — | open: where drafts and sent records live, how generation counts against `CHAT_DAILY_TURNS`, language default, rollback of a `chat.db` 0002 | research questions (below) |
| Risk: maile z własnej skrzynki do innych adresów; kopiowanie w zakresie | holds; plus provider rate limits/spam reputation of `MAIL_FROM` and a portal path that mails arbitrary addresses | cap recipients per send and sends per day; recipients only from the owner's typed input (never from model or page content) |
| Baseline (roadmap): „brak tabel wątków i podsumowań” | threads exist (chat.db); no share/summary-for-team table anywhere | a migration is expected (below) |

### Design sources this slice binds (profile § 6)

- **Board** (owner's 2026-11-14 decision, https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco) and
  `context/archive/2026-11-14-portal-theme-refresh/theme-values.md`: visual values only (tokens, sidebar shell,
  violet accent). The board has **no share view** → layout values are a DESIGN-GAP; reuse `Card`, `Button`, `Input`,
  the chat pane's patterns, tokens from `src/app/globals.css`.
- **`designs/docs/SCREENS.md` § „Summarise and send (within item/thread)”** (layout, flow and copy): heading/button
  „Podsumuj i wyślij”; subject field (suggested), language select `EN ▾` (default EN), „Odbiorcy”, „Ostatnio: …”
  chips (clicked, never auto-added), Markdown editor | rendered e-mail preview (50/50 at 1280, stacked below; editor
  mono 13px), buttons „Wyślij”, „Kopiuj Markdown”, „Kopiuj dla Slacka”; „Przekazano do wysyłki” confirms SMTP
  acceptance only; generating never sends; edits kept on validation/SMTP failure; regenerate/language change never
  silently replaces edits; copy works without sending and creates no sent record; clipboard errors reported.
- Kit sketch `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` (copy: „Podsumuj i wyślij → sprawdź treść →
  wyślij. EN jest domyślne dla międzynarodowego zespołu. Zmiana języka nie tłumaczy automatycznie ręcznych
  poprawek.”, „Przekazano do wysyłki”, „Odbiorcy”), mail shape `designs/email/examples/team-share.{html,txt}` and
  `designs/src/email/render.ts` `renderShare` (sections Context / Key insight / Next step, source line), behaviour
  `designs/src/lib/copy-for-slack.ts` (headings → bold, code kept, mention syntax escaped).
- SCREENS.md § „Chat threads and generation” line on sharing: „Sharing is offered for completed answers; partial answers must
  carry their status or be excluded after explicit review.”
- **Out of scope:** SCREENS.md § „Shares `/shares` and `/items/[id]/shares`” (archive, resend, forward) = FR-009,
  nice-to-have. Not built; no nav entry „Udostępnione”.
- Expected DESIGN-GAPs (to be recorded in this file by the UI phase): the view's layout values (board lacks it); copy
  for generation refusals (reuse S-04 refusal copy), per-address validation errors, SMTP failure, recipient/day caps,
  empty thread („nothing to summarise”), production `disabled` state.

### Migration

**Expected: `chat.db` migration `0002`** (track `src/core/db/chat-migrations/`, the portal-owned file the previous
image already knows) — a `shares` table (item, thread, language, subject, Markdown, status draft/sent, recipients,
timestamps; plan § 8.5 sketch, trimmed: no `mail_log` until FR-009). Not `ai-digest.db` (engine track, the portal opens
it read-only), not `portal.db` (disposable, not backed up — drafts and sent records must survive), not `runs.db`.
Research may still choose no table (drafts client-side, sent records only in the journal) — see decision D2.

Consequences that the plan must handle (not discover):
- **Rollback**: the previous image (`6f421de`) ships one chat migration. `src/core/db/open.ts` throws `DB_TOO_NEW` on a
  `chat.db` at `user_version` 2, and `src/app/items/[id]/page.tsx` `chatProps` calls `chatAvailability`,
  `listThreads`, `readThread` unguarded → after a rollback **every item page fails** (follow-up F6), and the nightly
  backup of the previous image fails verification (`src/core/db/backup.ts` `snapshotDatabase`: „user_version … is
  newer than the code”) → backup alarm. The F6 fix shipped in S-05 protects only images from S-05 on; the rollback to
  `6f421de` itself stays exposed. The plan must state this as an accepted, documented risk (runbook) or avoid it.
- **Backup**: the snapshot already includes `data/chat.db` (`src/core/run-backup.ts`, counted tables `threads`,
  `messages`); the installed shell scripts check file **names** only (`ai-digest-run.sh` `SNAP_FILE_RE`/`SUMS_LINE_RE`,
  `deploy/home/ai-digest-pull.sh`), so 0002 needs **no** server reinstall and no Pi change. Whether `shares` joins
  `countedTables` (the `meta` line `chat_shares=`) is a plan choice; a new meta word must stay inside what the
  installed scripts accept.
- Proof test on a populated `chat.db` at version 1 (profile § 4 rule for a migration on an existing database).

### Follow-ups whose `Trigger:` names this slice

| Follow-up (file → item) | Trigger | Take |
|---|---|---|
| `2026-11-15-item-chat` → „Render chat answers as Markdown with explicit code copy” | S-05 | **Partly in**: the share preview/mail needs the escaped markdown-it render; applying it to chat answers (+ code-copy buttons) only if research shows it drops in without a second renderer. Otherwise stays open with a new trigger |
| `2026-11-15-item-chat` → F6 „a bad `chat.db` takes down the whole item page” | first `chat-migrations/0002_*.sql` | **In, mandatory** with 0002: the pane degrades to „unavailable” on `DB_TOO_NEW`/busy/corrupt, the item page renders |
| `2026-11-15-item-chat` → F7 smaller hardening (rest beyond the SDK pin) | S-05 (chat surface reused) | **In**: hard deadline around the SDK generator (`TURN_MAX_MS` race) since generation reuses the turn; `content-length` cap before buffering (the share body is the largest input); tie `renameThreadAction`/`setPinnedAction` to the item; scope `tests/e2e/item-page.spec.ts` `details` locator. **Out**: the third Warsaw time helper (refactor, no behaviour) and the image-smoke CLI pin (SDK bump only) |
| `2026-11-15-item-chat` → F8 chat copy wrinkles | row 5.7 or S-05 | **In** (small, same surface): empty paused/stopped/interrupted answer drops „Zachowano otrzymany tekst.”; one „Generowanie odpowiedzi…”; rename moves focus to the field |
| `2026-11-15-item-chat` → F5 chat failures leave no journal line | before row 5.6, or next ops slice | **In as part of this slice's own observability**: generation and share-send outcomes need a bounded `portal:` line too; one allowlist change in `deploy/ops/ad-ops-root` for both (reaches the server only on the maintainer's reinstall, runbook § 15 — a [human] row) |
| `2026-11-13-portal-readiness-classify` → first `portal-migrations/0002` or a migration needing `VACUUM` | — | not triggered (0002 goes to `chat.db`); re-check if research moves shares to `portal.db` |
| Phase-1 items with `Trigger: S-05` (`2026-11-07-first-video-fetch[-review]`, `2026-11-10-video-transcripts`, `2026-11-10-video-verdict-summary`, `2026-11-11-automatic-friday-run`, `2026-11-11-observability-fixes`, `2026-11-11-env-failures-and-unsent-week`) | phase-1 roadmap S-05 = `markdown-weekly-digest` (shipped 2026-11-11) | **not this slice** (different roadmap); no action |

### Production risks (must be designed, not discovered)

1. **Generation is disabled in production** until the owner adds `CLAUDE_CODE_OAUTH_TOKEN` to `portal.env` (S-04 row
   3.8, then 5.6). Meanwhile S-05 ships: the share UI inside an existing thread (none exist in production), the
   `disabled` refusal in place of „Podsumuj i wyślij”, and a working send/copy path that only an existing draft can
   reach. Readiness `chat=disabled` stays informational. No new [human] secret; the live proof joins 5.6.
2. **Same guards as a chat turn**: generation goes through `chatAvailability` (API key refusal, run-active marker
   `data/run-active`, quiet windows, `chat_pause`, daily budget) and the single-flight `active-turn` (never parallel
   with a chat turn), the `TURN_MAX_MS` limit, `childEnv` (never `ANTHROPIC_API_KEY`, never `--bare`), and a usage /
   rate-limit reply sets the pause, never a retry loop. `countTurnsSince` counts `messages` only: a generation stored
   elsewhere must still count against `CHAT_DAILY_TURNS` (research).
3. **E-mail to third parties**: recipients come only from what the owner types (or clicks from the owner's own sent
   history) — never from model output, page content or the thread. The PRD names no allow-list (decision D3).
   Server-side per-address `isSingleAddress`, dedupe, cap per send and per day, no header interpolation (subject
   stripped of CR/LF), `MAIL_FROM` as sender, generating never sends, a double submit sends once. SMTP acceptance is
   shown as „Przekazano do wysyłki”, never „delivered”. Secrets redacted in every line (`redactor`).
4. **Never sending in tests**: unit tests use the in-process `smtp-server` (dev dependency), E2E uses the test-only
   sink on 3103 (`tests/e2e/support/smtp-sink.ts`); never a real SMTP host; the E2E sink reads the share mail like the
   login mail.
5. **Migration rollback and backup** (§ Migration): item page and nightly backup on the previous image refuse a
   `chat.db` at version 2.
6. **Shared server**: generation is one more model call in the same portal process (memory already measured by S-04
   row 1.8 [human]); no new container, port or unit.

## Autonomous decisions

- **D1 — Next step `/10x-research`, not `/10x-plan`.** Chosen: research (the step prompt fixes it). Rejected: plan
  directly (the skill's default). Why: storage, budget accounting, rollback of `chat.db` 0002 and the reuse of
  `runChatTurn` need source-backed answers. Would change: nothing — fixed by the run.
- **D2 — Migration expected on `chat.db` (0002 `shares`).** Chosen: `chat.db`. Rejected: `portal.db` (disposable, not
  backed up), `ai-digest.db` (engine track, read-only for the portal), a new `share.db` (rollback-safe but every
  installed backup/pull script whitelists file names → server reinstall + home Pi change), no table at all (drafts lost
  on navigation against SCREENS.md, no sent record for the daily cap). Why: the portal-owned, backed-up file the
  previous image already opens. Would change: research finding the rollback consequence (item page + backup on
  `6f421de`) unacceptable → a separate file with the ops-script change, or drafts client-side plus a journal-only send
  record.
- **D3 — No recipient allow-list; owner-typed recipients with caps.** Chosen: free recipients typed by the owner,
  validated, deduped, capped (per send and per day, values for the plan). Rejected: a server-side allow-list in
  `portal.env` (the PRD says „na wybrane adresy” and makes recipients a portal concern via S-09; an allow-list would be
  a new server step before the first share). Why: single owner behind the session, recipients never from model
  content. Would change: the owner asking for an allow-list, or any send to an address not typed by the owner.
- **D4 — Language: EN default, PL selectable** (plan § 8.4, SCREENS.md, kit copy). Rejected: Polish only (`CLAUDE.md`
  user-facing Polish rule targets the owner's content; the share's reader is an international team). Portal UI copy
  stays Polish. Would change: the owner choosing PL default in row 5.7-style confirmation.
- **D5 — FR-009 (`/shares` archive, resend, forward, „Udostępnione” nav) out.** Why: nice-to-have in the PRD; the
  roadmap outcome stops at send/copy. Would change: a roadmap slice for FR-009.
- **D6 — Follow-up scope** as in the table above (F6 mandatory with 0002; F7 rest and F8 in; F5 folded into this
  slice's journal lines; Markdown for chat answers only if it drops in). Why: same surface, low cost, and F6 is a
  rollback-safety precondition. Would change: research sizing any of them above one phase → keep as follow-up.
- **D7 — Production stays dark until row 3.8**: no attempt to enable the chat or to add a secret; the slice is proven by
  unit tests and E2E with the fake `query` and the SMTP sink. Would change: the owner adding the token before ship
  (then the live check joins S-04 row 5.6).

## Design gaps (Phase 5)

The board has no share view; `designs/docs/SCREENS.md` § „Summarise and send” fixes the order, the 50/50 split and the main
copy. Every other value is a DESIGN-GAP, marked with a `DESIGN-GAP <n>` comment in the file named (owner row 5.7 accepts or
changes them):

| # | Where | Gap |
|---|---|---|
| 5 | `chat/status-copy.ts` | answer state sentences (Phase 1) |
| 8 | `chat/availability-copy.ts` | refusal headings and sentences, reused on the share page |
| 10 | `chat/availability-copy.ts` | chat store unavailable line (Phase 1) |
| 11 | `chat/chat-pane.tsx` | the „Podsumuj i wyślij” entry link: under the history, only with a complete answer |
| 12 | `share/page.tsx` | share store unreadable: „Notatka niedostępna” + sentence |
| 13 | `share/page.tsx` | no complete answer: „Brak gotowej odpowiedzi” + sentence |
| 14 | `share/share-composer.tsx` | layout values: subject 3/4 + language 1/4, split from 1280 px, editor/preview heights, light preview canvas |
| 15 | `share/share-composer.tsx`, `src/core/mail/share-mail.ts` | wording: generating label, per-address error, caps, SMTP failure / unconfigured, uncertain warning and its confirm, regenerate confirm, saved status, refusal on the share page, PL eyebrow of the mail, the dropped „Adresy z ustawień…” sentence (no settings source before S-09) |

## Follow-ups closed by this slice

F5 (journal lines for chat and share outcomes) Phase 1 `803996d`; F6 (a bad `chat.db` no longer takes down the item page)
Phase 1 `803996d`; F7 (hard deadline, body cap, thread scoping, E2E locator) Phase 1 `803996d`; F8 (chat copy wrinkles)
Phase 1 `803996d` (the CLI pin and the third Warsaw time helper stay out, plan decisions). Still open: `follow-ups/review-fixes.md` (backup of a newer optional database, chat Markdown, FR-009).

---
change_id: item-chat
title: Rozmowa z asystentem AI o materiale z zapisanymi wątkami
status: archived
created: 2026-11-15
updated: 2026-11-16
archived_at: 2026-11-16T00:30:05Z
---

## Notes

Roadmap slice **S-04 `item-chat`** (run `2026-11-15-obsfix4-s04-s06-s05`, second of four slices), branch
`feat/item-chat`, cut from `main` at `b18539c` (merge of PR #77, `portal-audit-fixes`). Outcome (roadmap, verbatim):
„Właściciel może rozmawiać z asystentem AI o materiale (streszczenie i transkrypt w kontekście), widzi odpowiedź na
bieżąco i może wrócić do zapisanych wątków; rozmowa ustępuje przebiegom z harmonogramu i zatrzymuje się z widocznym
powodem przed wyczerpaniem limitu potrzebnego nocnemu streszczaniu.”

PRD (`context/foundation/prd-v2.md`): FR-006 (must-have; chat about one item, threads saved), FR-016 (data survives
every DB change), Guardrails („Portal nie zjada limitu subskrypcji…”), Constraints („Rozmowa działa na tej samej
subskrypcji modelu co silnik, nigdy na płatnym kluczu”), NFR (reply streams, readable on a phone), Business Logic
Changes (engine runs take precedence; near the limit chat is paused, never the nightly summarise). FR-007 (recall of
other archive items) is a Non-Goal: the chat is about **one** item.

### Roadmap claims checked against the repo now

| Roadmap claim (plan-time) | Repo now (2026-11-15, `b18539c`) | Correction |
|---|---|---|
| Prerequisite S-03 done | `src/app/items/[id]/` (`page.tsx`, `item-detail.tsx`) renders the item page over `src/core/status/items.ts` `readItem`; archived `2026-11-13-item-browse-and-page` | holds; the chat mounts on the item page |
| Prerequisite F-02 done, „po kopii bazy, bo wątki to pierwsze dane, których silnik nie odtworzy” | F-02 backs up `ai-digest.db`, `sources.yaml`, `digest/` only (`src/core/db/backup.ts`, `pnpm run backup`); restore drill row 5.14 closed 2026-11-14 (`context/archive/2026-11-12-db-offsite-backup/plan.md`). `portal.db` (`/opt/ai-digest/portal-state`, outside `root/`) is **„disposable and not backed up”** by decision (S-01 5.12, `AGENTS.md`) | the prerequisite is met, but it does **not** protect threads today: wherever threads live, this slice must put them under the backup (or explicitly accept their loss — owner decision). Not satisfied by F-02 alone |
| „pierwszy zapis portalu do bazy” | S-01 already writes `portal.db` (`src/core/db/portal-auth.ts`, sessions, tokens); the portal never writes `ai-digest.db`/`runs.db` (read-only openers `src/core/db/read-only.ts`, `AGENTS.md` § Database access) | first **durable, user-owned** portal data, not the first write |
| Unknown: how the portal knows the subscription limit is near | `@anthropic-ai/claude-agent-sdk` 0.3.322 types (`sdk.d.ts`): a `rate_limit_event` message, an experimental `/usage` request with plan utilization windows (5-hour, 7-day, per-model; `rate_limits_available=false` „for API key … or missing profile scope”), and `SDKAssistantMessageError` `rate_limit`. Whether a `claude setup-token` token carries the profile scope is unknown | still open, but now concrete: `/10x-research` must decide between SDK utilization (if available with the server token), a portal-side budget (turns/day), and the schedule window, or a combination |
| „rozmowa ustępuje przebiegom z harmonogramu” (implied: the portal can see a running engine run) | the run lock is `/opt/ai-digest/.run.lock` (`deploy/systemd/ai-digest-run.sh` `lock`), in `$APP_DIR`, **not mounted** into the portal; `runs.db` is written by `record-run` only after a run ends; `src/core/status/schedule.ts` `SCHEDULE` knows only the nominal start times (daily 05:00, Friday 06:00 Warsaw) | no live signal exists today: research must pick one (a start/end marker under `root/data`, which the portal sees read-write; the schedule window; both) — likely a wrapper change (`deploy/systemd/`), which reaches the server only after a maintainer reinstall (runbook § 15) |
| Chat on „the same subscription as the engine” (implied: the portal can call the SDK) | the portal container reads only `portal.env` (seven names, **without** `CLAUDE_CODE_OAUTH_TOKEN`, by design: runbook `deploy/README.md` § 7 and § 16 step 5, `mode_portal` comment); it runs `--read-only` with tmpfs `/tmp` and `.next/cache`, `--memory 512m`, `--pids-limit 256` (`PORTAL_FLAGS`); the standalone trace (`next.config.ts` `outputFileTracingIncludes`) names only SQL files, so the SDK's bundled CLI binary may not reach `/app/portal` | the portal cannot call Claude in production today: token, writable CLI config dir (`CLAUDE_CONFIG_DIR`), the bundled binary in the standalone output, and memory headroom are all research items; the token is a **[human] server step** plus an owner decision (it reverses the „portal never gets the Claude token” least-privilege rule) |
| Parallel with S-06, S-08 | S-06 is the next slice of this run (serial); S-08 parked as draft #72 (memory) | serial in this run; no conflict expected except both adding nav links / portal writes |

### Design sources this slice binds (profile § 6)

- **Board** (owner decision 2026-11-14, https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco) and
  `context/archive/2026-11-14-portal-theme-refresh/theme-values.md`: tokens, sidebar shell, `Card`, controls. The board
  has **no chat view** (it covers Przegląd and Materiały).
- **Behaviour and copy:** `designs/docs/SCREENS.md` § „Chat threads and generation” (thread picker as a disclosure at
  the top of the chat pane; pinned first then most recently updated; new / rename / pin as separate actions; draft kept
  when switching; Stop required before switching while streaming; starter prompts as underlined text buttons:
  „Jak to zastosować w moim stacku (Node/React, Heroku)?”, „Porównaj z tym, co robimy teraz”, „Jakie ryzyka / koszty?”,
  „Zrób mi checklistę do wypróbowania w tym tygodniu”; states idle → streaming → complete / stopped / error with
  „Generowanie odpowiedzi…”, „Zatrzymaj”, „Połączenie przerwane”; Stop cancels server work; Regenerate keeps the prior
  version; one status region) and the „Chat” column of § „Item list and detail variants” (no transcript: saved threads
  readable, new context-dependent chat blocked; summary failed: new thread waits for a usable context).
- Sketch: `designs/src/app/(dev)/styleguide/screens/screen-gallery.tsx` (layout reference only, never visual values).
- **DESIGN-GAP (expected):** the visual layout of the chat pane in the board's theme (both themes, 400 px), copy for
  „rozmowa wstrzymana: biegnie przebieg z harmonogramu” and „rozmowa wstrzymana: limit subskrypcji” (SCREENS.md has
  none), and a nav entry if threads get their own list. Each gets a `DESIGN-GAP` comment + a row here, never invented
  silently.

### Migration

**Expected: yes**, on a portal-owned track, **not** on `src/core/db/migrations` (`ai-digest.db`). Reasons: the portal
opens `ai-digest.db` read-only and accepts exactly its own track length (`read-only.ts` tolerance policy), so an
engine migration 0009 would show the whole portal „unavailable” from deploy until the next CLI run migrates it, and the
portal must never write the engine DB. Candidates for `/10x-research` / `/10x-plan`: `portal.db` migration
`src/core/db/portal-migrations/0002_*.sql` (then `portal.db` stops being „disposable” and must join the backup), or a
separate `chat.db` with its own track under `root/data` (read-write in the portal, inside the backup's root). Either
way the backup (`backup.ts`, `ai-digest-run.sh` `publish_backup`, `deploy/home/ai-digest-pull.sh` checks) and the
restore runbook § 17 must cover it. Forward-only, one transaction per file, previous image tolerates it (it never
opens the new track/table).

### Follow-ups whose `Trigger:` names this slice

| Source | Follow-up | Take on scope |
|---|---|---|
| `2026-11-07-first-video-fetch` → „Data retention against FR-014” (Trigger: S-04) | YouTube API data (title, duration) kept beyond 30 days | **Out** (no code change in chat); research notes that threads quote item text; stays open for an owner/legal decision |
| `2026-11-08-vps-agent-ops` → 1 „Claude CLI in the image vs the Agent SDK's bundled binary” (Trigger: S-04) | one CLI version | **Already done** in fact: `Dockerfile` „The only Claude binary is the one bundled with @anthropic-ai/claude-agent-sdk”; becomes **In** as a check: the portal standalone output must carry that same binary (research item) |
| `2026-11-10-video-transcripts` → 6 `items.audio_language` NULL / stored `language` (Trigger: S-05 / S-04) | chat must not trust `transcripts.language` for old rows | **Out** as a fix; the chat prompt states the transcript as-is and does not branch on `language` |
| `2026-11-12-db-offsite-backup` → 1 „A backup timer never enabled stays silent” (Trigger: S-04 or S-06 planning) | make plain `backup=not-enabled` an alarm | **Out by default** (ops, `ai-digest-run.sh` check); **In** only if this slice already changes the backup set — decide in `/10x-plan`. `after-setup` alarm already exists |
| `2026-11-13-item-browse-and-page` → 9–12 (Trigger: S-04) | nav sign-out, double rules, mode word, removed source | **Closed** by `portal-theme-refresh` (per `2026-11-15-portal-audit-fixes/change.md`); a new nav link must keep „Wyloguj” visible at 400 px |
| `2026-11-13-portal-readiness-classify` → Friday older-image alarm (Trigger: before S-04) | | **Closed** by `portal-audit-fixes` phase 1 (`deploy=current|older|unknown`, runbook § 15) |

### Production risks (must be designed, not discovered)

1. **Never during a scheduled engine run** (Business Logic Changes, `AGENTS.md` § Claude Agent SDK): the portal sees
   no lock today (see table). A chat turn must refuse to start, visibly, while a daily/Friday/backup run is active or
   inside its window, and a running turn must not overlap a starting run (bounded turn length, or the run waits? — the
   PRD says chat yields, so the turn ends).
2. **Stop before the subscription limit the nightly summarise needs**: a guard checked before every turn (utilization
   or a local budget); a `rate_limit` reply / `rate_limit_event` ends the turn with a visible reason and is **never
   retried** (unlike `summarise`'s `MAX_ATTEMPTS = 2` for environment failures — the chat adapter must not copy that
   loop for limit replies).
3. **Subscription only**: never set or read `ANTHROPIC_API_KEY`, never `--bare`; reuse `agent.ts`'s
   `API_KEY_SOURCES` abort on `system/init`. A new adapter beside `src/core/summarise/agent.ts` with an injected
   `query` and tests with a fake `query`.
4. **Token in the portal container**: today the portal gets no Claude token (`portal.env` = `PORTAL_LOGIN_EMAIL`,
   `PORTAL_PUBLIC_URL`, `SMTP_*`, `MAIL_FROM`; never `secrets.env`). Enabling chat in production needs
   `CLAUDE_CODE_OAUTH_TOKEN` in `/opt/ai-digest/portal.env` — a **[human] server step** (runbook § 16 step 5 edit by
   the maintainer) and an owner decision that widens the portal's blast radius (a portal compromise could spend the
   subscription). The readiness route (`/api/health/ready`) and `prod-verify.sh` must not treat a missing token as an
   image fault (external problem, or chat simply shows „niedostępna”).
5. **Container limits**: `--read-only` (CLI config/session dir must be tmpfs or `portal-state`), `--memory 512m`,
   `--pids-limit 256` with a CLI subprocess per turn; one generation at a time (SCREENS.md „Disable simultaneous
   generations”).
6. **Stop must cancel server work** (abort the SDK query), and SSE/stream disconnect must not leave a running CLI.
7. **Thread data loss**: threads are the first user-authored data; backup coverage (Migration above) before shipping.

## Autonomous decisions

- **Next step `/10x-research item-chat`** (chosen) over the skill's default `/10x-plan`. Why: the step prompt fixes it,
  and the slice has four unknowns that need code/SDK reading before a plan (limit signal, run-active signal, CLI in
  the standalone read-only container, thread storage + backup). Would change: none — the prompt fixes it.
- **Thread storage leaning: a portal-owned track, not `ai-digest.db`** (chosen); rejected: engine migration 0009
  (portal would read „unavailable” until the next CLI run; portal would write the engine DB, against `AGENTS.md`).
  Final pick between `portal.db` 0002 and a separate `chat.db` is left to `/10x-plan` with research evidence. Would
  change: an owner rule that the engine DB is the only backed-up store, or research showing the backup cannot take a
  second file cheaply.
- **Backup coverage is in scope** of this slice (chosen) rather than accepting thread loss. Why: the roadmap's stated
  reason for the F-02 prerequisite is exactly that threads must survive (FR-016 spirit). Rejected: keeping
  `portal.db` disposable and threads unprotected. Would change: the owner declaring threads disposable.
- **Token in `portal.env` is recorded as a [human] step + owner decision**, not decided here. The slice can ship with
  chat gated „niedostępna” when the token is absent, so code can merge before the server step. Would change: research
  finding a way for the portal to reach the subscription without holding the token (e.g. the engine container serving
  chat), which would remove the [human] step.
- **Starter-prompt copy taken verbatim from `designs/docs/SCREENS.md`** incl. „(Node/React, Heroku)”. Would change: the
  owner rewording it, or the board gaining a chat screen.
- **Triggered follow-ups**: scope as in the table above; none pulled in except the bundled-binary check. Would change:
  `/10x-plan` deciding to touch the backup check (then follow-up F-02 #1 joins).

## DESIGN-GAP rows (Phase 4)

| # | Where | Gap | Run's proposal |
|---|---|---|---|
| 5 | `src/app/items/[id]/chat/message-list.tsx` | wording of the answer states | „Zatrzymano. Zachowano częściową odpowiedź.”, „Połączenie przerwane. Zachowano otrzymany tekst.”, „Nie udało się dokończyć odpowiedzi.”, „Rozmowa wstrzymana. Zachowano otrzymany tekst.” |
| 6 | `message-list.tsx` | regenerated answers | „Poprzednie wersje (n)” disclosure, no version switcher |
| 7 | `thread-picker.tsx` | thread controls | „Zmień nazwę”, „Przypięty”, „Brak zapisanych wątków.”, title error „Tytuł musi mieć od 1 do 80 znaków.” |
| 8 | `chat-pane.tsx` | layout of the pane (board has no chat screen) and refusal copy | pane beside the item at `xl` (token `--container-chat`), stacked below; „Rozmowa niedostępna: portal nie ma dostępu do subskrypcji.”, „Rozmowa wstrzymana: biegnie przebieg z harmonogramu.”, „… przed zaplanowanym przebiegiem (do HH:MM).”, „… limit subskrypcji (do HH:MM).”, „Dzisiejszy limit rozmów wykorzystany.”, „Brak gotowego kontekstu” |
| 9 | `composer.tsx`, `message-list.tsx`, `chat-pane.tsx` (Phase 5, added by the impl-review) | composer and generation wording | „Twoje pytanie”, „Propozycje pytań”, „Wyślij”, „Wygeneruj ponownie” (SCREENS.md: “Regenerate”), heading „Limit rozmów”, announcements „Odpowiedź gotowa.”, „Generowanie zatrzymane.”, „Rozmowa wstrzymana.”, „Połączenie przerwane.” |

---
change_id: newsletter-delivery
title: Wysyłka obu wydań do potwierdzonych subskrybentów, osobnym torem po mailu właściciela
status: archived
created: 2026-12-02
updated: 2026-12-03
archived_at: 2026-12-03T00:09:56Z
---

## Notes

Roadmap slice S-08 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-08`),
PRD v4 US-03 and FR-025 (the delivery half) in `context/foundation/prd-v4.md` (**`prd.md` is v1, not the current PRD**;
the step prompt's „PRD refs in prd.md” point at v4). Outcome: a confirmed subscriber gets both editions (Tuesday and
Friday) by a separate track that runs after the owner's mail, with a list ceiling and a pause between mails, and a
failure of the list send never blocks the owner's digest or the alarms.

Run `2026-12-02-s08-newsletter-delivery`, branch `feat/newsletter-delivery` cut from `main` at `fbd0e48` (merge of
#154, docs only; last code ship `eb7a678`). HOW FAR: full ship (profile § 5). An engine + store + ops (wrapper,
systemd) slice; probably one small owner-view line in the portal. **Slice-id trap:** M-1's S-08 was scheduling and
retries (`failed-item-retries`) and M-2's S-08 was `manual-run-with-log`; older follow-ups saying „Trigger: S-08” mean
those (table under „Triggered follow-ups”). `lessons.md` read: its one lesson (retry-only pass accepted only for a
known flaky with an open issue) applies to the later implement and impl-review steps, not to this one.

## Source

- PRD v4 US-03: Given a visitor on the landing, When they sign up and confirm by the mailed link, **Then they get the
  nearest edition (Tuesday or Friday) and every next one, and the unsubscribe link in every mail ends the sending.**
- FR-025 (must-have): „subskrybent dostaje oba wydania; lista ma sufit (np. 50 osób), wysyłka do niej idzie po
  digeście właściciela z przerwami, a błąd wysyłki do listy nigdy nie blokuje maila właściciela ani alarmów.”
- PRD v4 guardrails: „Adres subskrybenta lub gościa nigdy nie trafia do dziennika ani do maila innej osoby; wypis
  zawsze działa.” Quality at the boundary: „Dostarczanie: mail wydania na listę właściciela i alarmy nigdy nie są
  opóźnione ani zablokowane przez wysyłkę do subskrybentów.”; unsubscribe works from every list mail by one link
  without login. Data compatibility: forward-only, tolerated by the previous image at rollback.
- FR-020 (S-06, shipped): two editions a week, label `YYYY-Www-d`, alarm per edition.

## Owner inputs (not unknowns)

| Ledger | Input | Effect here |
|---|---|---|
| H-327 (CONFIRMED 2026-12-02, roadmap Open Question 4 / PRD v4 Open Question 4) | list ceiling **50 confirmed** (unchanged `SUBSCRIBER_CAP` in `src/core/db/newsletter.ts`), **5 s pause** between mails to the list (about 4 min for 50) | constants of this slice; the roadmap's Unknown is folded at the next `/10x-roadmap` pass, not edited here (foundation docs are skill-owned) |
| H-222 (VERIFIED 2026-12-02) | first real sign-up, confirm and unsubscribe proved in production; no address in any `portal:` line | S-08 is no longer blocked by it; production holds 0 confirmed subscribers after that unsubscribe |
| H-220 (done 2026-12-02 by the orchestrator per the step prompt; the ledger row still says `open`) / H-221 (open, owner) | people backup: pull script on the home device; the root-owned enable file `/opt/ai-digest/backup-people` not yet created | precondition before the first real list send, handled as a `[human]` row (decision 4) |
| H-179 (open, owner) | the Tuesday timer is installed, not known enabled | „oba wydania” holds only once the owner enables it; see the claims table |

## Claims checked against the repo (2026-12-02, branch at `fbd0e48`)

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| „Prerequisites: S-06, S-07” | Both `done`: S-06 `two-weekly-editions` (`src/core/digest/edition.ts`, `src/core/db/editions.ts`, `send --tuesday`, `mode_friday` with `MODE=tuesday`); S-07 `newsletter-signup` (`src/core/db/newsletter.ts`, `src/core/newsletter/operations.ts`, `door.ts`, `src/core/mail/newsletter-mail.ts`) | Confirmed. |
| „subskrybent dostaje oba wydania” | `deploy/systemd/ai-digest-tuesday.timer` is installed never enabled; H-179 (owner enables it) is open. `src/app/newsletter/newsletter-page.tsx` confirm copy `ok` already promises „Najbliższe wydanie przyjdzie we wtorek albo w piątek.” | The list send must ride whichever edition the run sends (`mode_friday` serves both modes). Until H-179 is done the subscriber gets only Friday; the promise on the confirm page is then partly ahead of production. Carried as an open risk, not a code change (decision 6). |
| „osobnym torem po mailu właściciela” | `mode_friday` in `deploy/systemd/ai-digest-run.sh`: `step build-digest`, then `step send` (300 s timeout, `secrets.env`), then the alert line; lock 4800 s; unit `TimeoutStartSec=2h`, `OnFailure=ai-digest-alert@%n.service`. `src/core/run-send.ts` `runSend` sends one mail to the owner's list (`effectiveRecipients`), no subscriber code exists | No list send exists anywhere. „Separate track” = a separate engine command and wrapper step after `send`, whose exit never raises the Friday/Tuesday exit or replaces an owner reason (an advisory reason at most; decision 2). The 300 s step timeout is too short for 50 × 5 s plus SMTP: the list step needs its own timeout. |
| „z sufitem listy i przerwami” | `SUBSCRIBER_CAP` 50 is enforced at confirm (`confirm` in `src/core/db/newsletter.ts`); no pause logic exists | Ceiling already holds for confirmed rows; the send still caps at `SUBSCRIBER_CAP` defensively. The 5 s pause is new (an injected clock/sleep so tests do not wait). |
| „link wypisu w każdym mailu” (US-03) | `subscribers.unsubscribe_token` is stored raw on purpose („the digest mail of a later slice rebuilds its link”, migration `0001_subscribers.sql` comment); `operations.ts` `signup` builds `${base}/newsletter/unsubscribe?token=…` from `PORTAL_PUBLIC_URL`. No `List-Unsubscribe` header anywhere in `src/core/mail/` | The per-subscriber link is rebuildable. **But** `PORTAL_PUBLIC_URL` lives in `portal.env`, and the engine's `send` step reads only `secrets.env` (wrapper `step … yes …`, `need_secrets`); the engine cannot build the link today. Research must pick how the engine learns the base URL (decision 5). `List-Unsubscribe` (+ RFC 8058 one-click POST) is new; the existing `POST /api/newsletter/unsubscribe` requires `Origin` = `PORTAL_PUBLIC_URL`, which a mail provider's one-click POST does not send. |
| „błąd wysyłki do listy nigdy nie blokuje maila właściciela ani alarmów” | Owner send and alarms are in `step send` and `friday_alerts`/`check_fail`; the Friday exit is the worst step exit | Order alone (list after owner) protects the owner mail; protecting the alarms needs the list step's outcome kept out of `WORST`'s Friday reasons except an advisory word, and the step's runtime bounded so the unit's 2 h and the 09:15 check are never reached. |
| „Risk: jedna skrzynka nadawcza dla wszystkiego” | One SMTP account (`SMTP_*`, `MAIL_FROM`) for the digest, alarms (`notify-failure`), sign-up confirmations, tester requests, share and invite mails | Confirmed; 50 mails × 2 editions a week stays far below a typical mailbox's daily cap, but a provider throttle (4xx) mid-list must stop the list run, not retry in a loop, and leave the rest for a resend (to be planned). |
| „Unknowns: Sufit listy … (Open Questions 4)” | Answered by the owner, H-327 | An input, not an unknown (table above). |
| „Parallel with: S-03, S-09” | S-09 shipped (`tester-request-form`); S-03 `guest-chat-pool` proposed, untouched | Nothing to coordinate. |

## UI and copy this slice binds (design source: profile § 6)

| Surface | Kit view (`designs/signal/`) | Status |
|---|---|---|
| Subscriber edition mail (subject, intro „dlaczego to dostajesz”, footer with the unsubscribe link, `List-Unsubscribe`) | none: the kit has no mail; `BACKEND-HANDOFF.md` covers only sign-up | **DESIGN-GAP 1:** copy ours, Polish, built on `src/core/mail/compose.ts` `composeDigestMail`/`htmlShell` (same body as the owner's mail, plus a footer); subject likely the owner's (`AI Digest W49 · piątek — …`). |
| Unsubscribe page reached from a list mail | existing `src/app/newsletter/` page (S-07, already a DESIGN-GAP there) | Reused as is; no new copy unless the one-click route needs a page state. |
| Confirm page promise („Najbliższe wydanie przyjdzie we wtorek albo w piątek.”, `newsletter-page.tsx` copy `ok`) | none (S-07 DESIGN-GAP 2) | Bound: this slice makes it true; text unchanged. |
| Owner's view of the list send (if any: e.g. a line under `/settings` 07 „Subskrybenci”, `subscribers-section.tsx`) | `screenshots/settings-*.jpg` section/Card pattern only | **DESIGN-GAP 2** if the plan adds it; counts only, never an address. Not required by FR-025. |
| Alarm/advisory sentence for a failed list send (`src/core/run-notify-failure.ts` `FRIDAY_SENTENCE` or `ADVISORY_SENTENCE`) | none | **DESIGN-GAP 3:** a Polish sentence proposal, `[human-review]` like the other Friday sentences. |

## Migration expected?

**Yes, most likely, but not on the main track.** The main track `src/core/db/migrations` (`ai-digest.db`, length 8)
needs nothing. A list send needs a per-edition delivery record (which subscriber got which edition, so a rerun or a
resend never mails a subscriber twice and a cut run resumes) — a forward-only table on a separate track. Where it lives
is a research question with a rollback trap: `openNewsletterWriter` uses `openDatabase`, which refuses a newer
`user_version`, so a `0002` on the `newsletter-migrations` track would make the **previous** portal image refuse
sign-ups and read „unavailable” after a rollback. The repo's pattern („a separate file so the previous image never
opens it”, `editions.db`, `plan.db`, `usage.db`) points at a new file or at a store the previous image never writes.
Profile § 4 names only the main track's rules; the separate-track rules come from `AGENTS.md` § Database access.

## Production risk

This slice mails **real subscribers**: once deployed (and the wrapper reinstalled), every Tuesday/Friday run sends the
edition to every confirmed address. Production has 0 confirmed today (H-222 unsubscribed), so the first real list send
happens only after a real visitor confirms. **The run itself never sends to the list**: tests use the in-process
`smtp-server` and the E2E sink (`tests/e2e/support/smtp-sink.ts`), the E2E seed holds no real address, no step runs
`send` against production, and a deploy outside the Tuesday window/Friday run triggers no edition. The people backup
(H-221) is a precondition before the first real list send (decision 4).

## Triggered follow-ups

| Follow-up | Trigger | Repo now | Take |
|---|---|---|---|
| `2026-11-29-newsletter-signup` #1 / `2026-11-30-tester-request-form` #1 / `2026-12-01-audit-s09-fixes` #1 — four private `readBoundedBody` copies in owner routes | „S-08 (which adds another public form)” / „S-08 or an edit of …” | Still open: `src/app/api/client-error/route.ts`, `settings/preview/route.ts`, `items/[id]/chat/route.ts`, `items/[id]/share/route.ts` each define `readBoundedBody` | **Out of scope unless the plan adds a public route** (decision 3). The trigger's premise („adds another public form”) is false for a mail-only slice; if research picks an RFC 8058 one-click unsubscribe route, that route uses the shared helper and the four owner routes stay untouched. Re-armed with the trigger „next edit of one of those four routes”. |
| `2026-11-29-newsletter-signup` #2 — `newsletter_confirm=failed` / `newsletter_admin=remove result=failed` not in the fault ERE | „first nightly `faults=` count … or S-08” | **Closed by `audit-m3-fixes`:** `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` names `newsletter_(confirm\|unsubscribe)=failed` and `newsletter_admin=remove result=failed` | Nothing to do; a new list-send word must enter the same emitter rule (`journal-emitters-scan.test.ts`) if it is a `portal:` word, or the wrapper's own reasons if it is an engine line. |
| `2026-11-29-newsletter-signup` #4 — „To nie ja — usuń” re-arms the per-address quiet window | „S-08 (adds `List-Unsubscribe` and touches the same table), or the first sign-up burst” | Open; bounded by `SIGNUP_LIMITS.global24h` 20 | **Out of scope:** a sign-up abuse rule, unrelated to delivery; folding it in would add a `newsletter.db` migration with the rollback trap above. Re-armed with the burst trigger only. Changes if the plan anyway adds a `newsletter-migrations` `0002`. |
| `2026-11-10-video-transcripts` #1–#3, `2026-11-10-video-verdict-summary`, `2026-11-11-markdown-weekly-digest` (two), `2026-11-11-observability-fixes` (two), `2026-11-13-run-and-source-status` (two) | „S-08” | Name M-1's S-08 (scheduling and retries) or M-2's S-08 (manual run) | Not this slice (slice-id trap). |

## Autonomous decisions

1. **Next step is `/10x-research`, not `/10x-plan`.** Chosen: research (the step prompt fixes it). Rejected: straight
   to plan. Why: three open design questions need code grounding (where the delivery record lives without the rollback
   trap, how the engine gets `PORTAL_PUBLIC_URL`, one-click unsubscribe vs the `Origin` rule). Would change: none — fixed
   by the prompt.
2. **The list send is a separate engine command and wrapper step after `send`, advisory-only.** Chosen: a new step in
   `mode_friday` (both modes) after the owner's `send`, run only when the owner's send succeeded for this edition, with
   its own timeout, whose failure adds at most an advisory reason and never changes the owner's Friday reasons.
   Rejected: list recipients inside `runSend` (one failure domain, the 300 s timeout, an owner-mail regression risk);
   a separate timer/unit (a second schedule, a second lock and a new liveness check for little gain). Why: FR-025's
   „po digeście właściciela … nigdy nie blokuje”. Would change: research showing the wrapper lock or the unit's
   `TimeoutStartSec` cannot fit 50 × 5 s plus SMTP, or the owner wanting list failures to alarm like owner failures.
   `[human-review]` (whether a list failure mails the owner as an advisory or stays journal-only is an owner call).
3. **`readBoundedBody` follow-up is out of scope unless a public route is added.** Chosen: re-arm. Rejected: fold the
   four owner routes in. Why: no owner route is touched by a mail-delivery slice; scope creep in a slice that mails
   real people. Would change: the plan adding a one-click unsubscribe route that edits shared door code anyway.
4. **People backup (H-221) is a `[human]` row before the first real list send, not a code gate.** Chosen: a `[human]`
   Progress row in the plan's ship phase — „owner creates `/opt/ai-digest/backup-people` (runbook § 17) before the first
   confirmed subscriber gets an edition, or accepts the send without it” — `— blocks: none`. Rejected: a code gate in
   the list step that refuses to send while `backup_people` is not `enabled` (couples mail delivery to a backup flag the
   engine container cannot see, adds a silent non-delivery mode that contradicts US-03's „dostaje najbliższe
   wydanie”). Why: the backup protects addresses from loss, not from a mis-send; production has 0 confirmed now, so the
   window is a real sign-up away. Would change: a real confirmed subscriber appearing before H-221 is done (then the
   owner decides), or the owner asking for a hard gate. `[human-review]`
5. **How the engine learns the unsubscribe base URL is left to research, with a bias.** Bias: one new name in
   `secrets.env` (e.g. the same `PORTAL_PUBLIC_URL`) checked fail-closed by the list command only, so the owner's `send`
   never needs it. Rejected now: mounting `portal.env` into an engine step (breaks the wrapper's least-privilege split,
   runbook § 16). Would change: research finding a safer existing source. `[human-review]` — a new server secret line
   is an owner step (runbook § 7).
6. **Tuesday delivery depends on H-179, no code change for it.** Chosen: the list step rides both modes; the confirm
   page copy stays. Rejected: rewording the confirm page until the Tuesday timer is enabled. Why: the copy is the PRD's
   promise and H-179 is a single owner command. Would change: the owner deciding to keep Tuesday off long-term.
7. **The list send does not re-send to subscribers on an owner's manual resend.** Chosen as the planning default: a
   delivery record per edition × subscriber makes the list step idempotent; an owner's `send <label>` re-sends only to
   the owner's list. Rejected: mirror every owner resend to the list. Why: a resend is the owner's repair tool, a list
   member must not get duplicates. Would change: the owner asking for an explicit „wyślij ponownie do listy” command
   (could be a CLI flag).

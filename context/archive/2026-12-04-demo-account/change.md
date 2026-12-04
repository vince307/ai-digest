---
change_id: demo-account
title: Konto demo — samodzielne wejście linkiem, podgląd portalu tylko do odczytu i próbka wydania
status: archived
created: 2026-12-04
updated: 2026-12-04
archived_at: 2026-12-04T23:00:52Z
---

## Notes

Roadmap slice S-10 of milestone M-3 „Otwarcie na ludzi z zewnątrz” (`context/foundation/roadmap.md` `### S-10`),
PRD v4 US-04 and FR-030–FR-033 in `context/foundation/prd-v4.md` (**`prd.md` is v1, not the current PRD**), the
Business Logic paragraph „Konto demo (FR-030–FR-033)”, Access Control „Dochodzi rola **demo**” and Open Questions 6.
Owner decisions D1–D16 (2026-12-04) live in the owner's local idea file `context/ideas/demo-account.md`
(git-excluded, read-only, never committed); ledger row H-341 (CONFIRMED) records them.

Outcome: a prospective client enters the demo on their own by a mailed link to an address they give with consent to
contact, sees the real dashboard, items, sources and settings read-only (no addresses, no USD amounts, no prompt
text; unavailable features visible with „W demo tylko podgląd”), and gets a sample of the latest edition on their
confirmed address; the owner sees the demo contacts and a counter on „Przegląd”.

Run `2026-12-04-audit-batch`, branch `feat/demo-account` cut from `main` at `ce38697` (merge of #163,
`audit-batch-2026-12`; prod `ce38697`). HOW FAR: full ship (profile § 5). A portal + store + public-door slice with a
mail, probably one daily wrapper step (retention prune) and a backup file-set change (D16) → `deploy/` reinstall.
`lessons.md` read: its one lesson (retry-only pass accepted only for a known flaky with an open issue) binds the later
implement and impl-review steps, not this one.

**Slice-id trap:** M-1 and M-2 had their own S-10s; an older `Trigger: S-10` in an archive written before
2026-11-28 does not mean this slice (none was found, see „Triggered follow-ups”).

## Source

- PRD v4 US-04: Given a prospective client on the landing, When they choose „Wypróbuj demo”, give an address, tick
  consent and log in by the mailed link, **Then they see the real dashboard, items, sources and settings read-only
  (unavailable features visible with „W demo tylko podgląd”) and can get the latest edition on their confirmed
  address with one button.**
- FR-030: self-service entry; session 7 days; link limits 3 per person per day and 10 per day globally; past the
  limit „Demo chwilowo pełne, spróbuj jutro”.
- FR-031: read-only view of real items, sources, filters, model, runs, „Źródła z problemem” and the plan percentage;
  never addresses (digest recipients, guests, subscribers), USD amounts or prompt text (a description and
  „dostępne we własnej instancji” instead); admin pages show example rows marked „przykład”; chat, settings save,
  source add, manual run and share visible but inactive with „W demo tylko podgląd”, **each refused on the server**.
- FR-032: one button sends the latest sent edition (subscriber version) only to the confirmed address; 1 per person
  per day, 5 per day globally.
- FR-033: owner list of demo contacts (address, first entry, entry count) with removal; kept 12 months on consent;
  „Przegląd” shows „Demo: N nowych w 7 dni”.
- Business Logic: demo never changes anything; the only demo action is the sample to its own confirmed address.
- Access Control: the demo role has no chat and no write.

## Claims checked against the repo (2026-12-04, branch at `ce38697`)

| Roadmap claim (plan-time) | Repo now | Correction |
|---|---|---|
| „Prerequisites: S-02, S-03, S-08” | S-02 `guest-access` done (`src/core/db/guests.ts`, `src/core/guests/operations.ts`, `src/app/session.ts` `requireReader`/`routeSession`, `src/app/role-guard-scan.test.ts`); S-08 `newsletter-delivery` done (`src/core/mail/list-mail.ts` `composeListMail`, `stripOwnerSections`; `src/core/newsletter/deliver.ts`); S-03 `guest-chat-pool` **proposed, not built** (waits for a week of plan readings) | **S-03 is no longer a prerequisite** (owner 2026-12-04, run log: „Tak, dolicz demo, robimy je jak najszybciej”). The S-03 → S-10 order was ordering on the same role gate, not substance. Roadmap edited in this step: `Prerequisites: S-02, S-08` (block and At-a-glance row), Backlog Handoff Notes no longer „Po S-03”. **Forward note for S-03:** it will meet a third role — `Role`/`Caller`/`NavRole` unions, `sessionRole`, `role-guard-scan.test.ts` lists, `src/core/portal/gate.ts` redirects, `chatForRole` and the chat pool gate in `src/core/chat/guards.ts` must keep the demo role out of chat and out of any pool; S-03's plan must name the demo role in each. Recorded also in `follow-ups/review-fixes.md` of this slice at archive time. |
| „Risk: … po S-03, bo oba zmieniają tę samą bramę ról” | Same gate as above; S-03 untouched | Stale sentence (roadmap block left otherwise as is; `/10x-roadmap` owns its prose). The risk moves to S-03: whichever of the two lands second resolves the role-gate overlap. |
| Idea file: „link logowania jak u gościa (`requestLinkForAddress`)” | `src/core/portal/login.ts` `requestLinkForAddress` routes a typed address to owner / eligible guest / `ignored role=none`; `src/app/login/actions.ts` answers `sent` for any typed address and runs it in `after()`; `confirmLoginLink` tries the owner store, then `guests.db`; `sessionRole(env, {owner, guest})` and `callerFromCookieHeader` (`src/core/portal/caller.ts`, `Caller = "owner" \| "guest" \| "anon"`) know two roles | Reusable shape, but the demo entry is a **new public door with consent** (FR-030, D2/D5), not the login page's address field. A third cookie and role in `sessionRole`, `Role` (`session.ts`), `Caller`, `NavRole` (`nav.ts`), `guestCookieName`'s sibling in `src/core/portal/config.ts`, `logout.ts`. Research decides whether the demo link lands on `/login/verify` with a new confirm role. |
| Idea file: „publiczne drzwi … korzystać z tych samych pomocników (`public-form.ts`)” | `src/core/portal/public-form.ts` exports `readBoundedBody`, `originCause`/`originAllowed`, `honeypotFilled`, `NO_STORE`, `JSON_TYPE`, `answer`, `accepted`, `windowAllows(kind)` with `WindowKind = "newsletter" \| "newsletter_door" \| "tester"` (per process, in memory); `gate.ts` has the exact-pair openers `newsletterOpen`, `testerRequestOpen`, `clientErrorOpen` | Confirmed. A demo door = a fourth exact pair in `gate.ts` and a new `WindowKind`. **But** FR-030/FR-032 per-person and global daily limits (3/10 links, 1/5 samples) must survive restarts and count per address: a store, like `GUEST_LINK_LIMITS` + `guest_link_requests` in `guests.db`, not `windowAllows` alone. |
| Idea file: „`composeListMail` z S-08 gotowy składnik próbki” | `src/core/mail/list-mail.ts` `composeListMail(input)` strips „⚠️ Bez transkryptu” and „⚠️ Źródła z błędami”; `src/core/newsletter/deliver.ts` picks the newest sent edition (≤ 36 h) and adds `List-Unsubscribe` | Confirmed as the body. The sample is not a list mail: no `List-Unsubscribe`, no 36 h freshness bound (FR-032 says „ostatnie wysłane wydanie”), sent from the portal through its SMTP transport (`portal.env`), recorded for the 1/5 limits. Edition lookup through `src/core/db/editions.ts` `withEditionsRead` plus the `digest/<label>.md` file under the read-only engine mount. |
| Idea file: „wyłączanie czatu dla roli już istnieje (`items/[id]/reader-chat.ts`)” | `chatForRole(role, build)` returns `null` for a guest | Partly: FR-031/D7 want the chat **visible but inactive** for demo (a static example conversation, DESIGN-GAP), not absent as for a guest. |
| Roadmap „ogląda prawdziwy pulpit, materiały, źródła i ustawienia” | Owner-only today: `/` (dashboard), `/sources`, `/settings`, `/guests` via `requireOwner`; `src/core/portal/gate.ts` `guestRedirect` sends a guest from `/`, `/sources`, `/settings`, `/guests`, `/items/<id>/share` to `/items`; Server Actions in `src/app/{sources,settings,guests,items/[id]/chat,items/[id]/share,dashboard/manual-actions}`; routes `api/items/[id]/chat`, `api/items/[id]/share`, `api/settings/preview`, `api/manual-run` | A demo reader must reach five owner pages read-only while **every** Server Action and owner route keeps refusing it: `requireOwner` stays owner-only, a new read guard (e.g. owner-or-demo) for pages, and redaction of addresses (recipients card, subscribers section, guests page), USD (`usage-card.tsx`, `src/core/status/usage.ts`) and prompt text (`prompt-editor.tsx`, `settings-props.ts`). `role-guard-scan.test.ts` must learn the third guard. |
| Roadmap „właściciel widzi kontakty demo i licznik na „Przeglądzie”” | No demo store, no owner view; `/settings` 07 „Subskrybenci” (`subscribers-section.tsx`, `remove-subscriber.tsx`, `ConfirmDelete`) and `/guests` are the nearest patterns; dashboard tiles via `StatTile` | New owner surface (FR-033) + a dashboard tile. Where it lives (a `/settings` section or `/guests`) is a plan decision. |
| Roadmap Unknown „Gdzie żyją kontakty demo (rola w magazynie gości czy osobny magazyn)” | `guests.db` is opened by the **previous** image (S-02 shipped) through `withGuestsRead`/`openGuestsWriter` on track `guests-migrations` (one file, `0001_guests.sql`) | Open for research, but a `0002` on `guests-migrations` would make the previous image read `guests.db` as too new after a rollback (guest login fails). The repo's pattern points to a separate file (`data/demo.db`, own forward-only track) — see „Migration expected?”. |
| Roadmap Unknown „Tekst zgody” (OQ6) | No consent copy anywhere; the newsletter form has a consent checkbox (`src/lib/newsletter-signup.ts`) | Plan proposes the text as a DESIGN-GAP; **owner row** below. |
| D16 „kontakty w kopii osób (`AI_DIGEST_BACKUP_PEOPLE`, włączona 2026-12-04)” | `src/core/run-backup.ts` snapshots `guests.db`/`newsletter.db` with the flag; wrapper and pull-script `SNAP_FILE_RE`/`SUMS_LINE_RE` accept `guests\|newsletter`; the regexes are frozen in `run-backup.test.ts` | A new store in the backup widens both regexes → reinstall of `deploy/` and a new copy of `deploy/home/ai-digest-pull.sh` on the home device in one sitting (owner step, runbook § 17). Plan decides; leaving it out is allowed by D16 („jeśli plan tak zdecyduje”). |
| FR-033 „12 miesięcy” | No retention for any people store except `pruneNewsletter` (daily wrapper step `newsletter-prune`) | Needs a prune (CLI + a daily wrapper step, advisory reason) → `deploy/systemd/ai-digest-run.sh` change → reinstall after deploy. |

## UI and copy this slice binds (design source: profile § 6)

| Surface | Kit view (`designs/signal/`) | Status |
|---|---|---|
| Landing CTA „Wypróbuj demo” + entry form (address, consent, honeypot) | `screenshots/landing-*.jpg`, `dist/index.html` sections `newsletter`/beta block only; no demo entry in the kit | **DESIGN-GAP 1:** placement and copy ours (label „Wypróbuj demo” from PRD US-04); form built on the tester/newsletter form pattern (`tester-form.tsx`, `newsletter-form.tsx`). |
| Consent and processing notice (administrator ARIOM, purpose, 12 months, right to removal) | none | **DESIGN-GAP 2:** text proposed by the plan, accepted by the owner before the first real entry (OQ6, D13). |
| Demo banner in the shell (which mode you are in) | `dist/app/index.html` `.demo-strip` (status dot, mono uppercase label, `.demo-description` right) — the kit's own „INTERAKTYWNY PROJEKT · Dane przykładowe” strip | Layout bound to `.demo-strip` (tokens only, through `globals.css`); its copy is the kit's mock-mode text, not ours → **DESIGN-GAP 3** for the label/description. |
| Inactive controls with „W demo tylko podgląd” | none (copy fixed by PRD FR-031/US-04) | Copy bound from the PRD; visual treatment (disabled `Button` + caption) **DESIGN-GAP 4**. |
| Prompt text replaced by description + „dostępne we własnej instancji” | `screenshots/prompts-dark.jpg` (editor) | Layout bound; the replacement copy is PRD (FR-031); per-prompt description text **DESIGN-GAP 5**. |
| Example rows „przykład” on admin pages (guests, subscribers, recipients) | `screenshots/settings-*.jpg` section pattern | Rows and the „przykład” marker: **DESIGN-GAP 6** (example addresses like `gość@przyklad.pl`, D11). |
| Static example chat conversation | `screenshots/detail-dark.jpg` chat layout | Layout bound; the conversation content **DESIGN-GAP 7** (idea file open question). |
| „Wyślij próbkę” button + results („wysłano”, limit) | none | **DESIGN-GAP 8**; „Demo chwilowo pełne, spróbuj jutro” is PRD copy (FR-030). |
| Sample mail | none (mail) | Body = `composeListMail`; subject and intro line **DESIGN-GAP 9**. |
| Demo login mail | none; `src/core/mail/login-mail.ts`/`invite-mail.ts` copy patterns | **DESIGN-GAP 10** for its intro. |
| Owner: demo contacts list (address, first entry, entry count, „Usuń”) | `screenshots/settings-*.jpg` sections; S-07 „Subskrybenci” pattern (`StatTile`, `ConfirmDelete`) | Pattern bound; heading/copy **DESIGN-GAP 11**. |
| „Przegląd” tile „Demo: N nowych w 7 dni” | `screenshots/overview-*.jpg` metric strip (`metric-strip.tsx`, `StatTile`) | Copy bound from PRD FR-033; position in the strip a plan decision. |

## Migration expected?

**Yes, on a new separate track; none on the main track.** `src/core/db/migrations` (`ai-digest.db`, profile § 4)
needs nothing. Demo contacts, demo login tokens/sessions and the per-person/global link and sample counters need a
durable store. A `0002` on `guests-migrations` would be read as too new by the previous image after a rollback, so the
expected shape (to be confirmed by research) is a new file `data/demo.db` with its own forward-only track (e.g.
`src/core/db/demo-migrations/0001_…sql`), created by the first write, readers answering „absent”, named in
`next.config.ts` `outputFileTracingIncludes` and `scripts/image-smoke.sh` like every other track
(`AGENTS.md` § Database access, „a separate file so the previous image never opens it”).

## Triggered follow-ups (from `context/archive/*/follow-ups/review-fixes.md`)

| Source | Item | Trigger | Take |
|---|---|---|---|
| `2026-11-30-tester-request-form` #2 | door helpers duplicated between public doors | „… or adds a third logged-out form” | **Fires; already closed** by `2026-12-01-audit-s09-fixes` #2 (`NO_STORE`, `JSON_TYPE`, `answer`, `accepted` in `public-form.ts`). The demo door must import them, not copy — a plan rule, no extra work. |
| `2026-11-29-audit-m3-fixes` „Re-armed” | `readBoundedBody` follow-up (public-form) | „the next change to `src/core/portal/public-form.ts`” | **Fires** (the demo door adds a `WindowKind`). In scope as a small phase step only if the plan already edits the owner routes; otherwise carried. |
| `2026-12-01-audit-s09-fixes` #1 (= `tester-request-form` #1, `newsletter-signup` #1, `newsletter-delivery` #1) | four private `readBoundedBody` copies in `api/client-error`, `api/settings/preview`, `api/items/[id]/chat`, `api/items/[id]/share` (verified present today) | „an edit of one of those routes” | **Likely fires**: FR-031 requires the server to refuse demo on chat, share and preview routes, so those routes get a guard edit. **In scope** — swap the copy for `public-form.ts` `readBoundedBody(request, cap)` in every route the slice edits (behaviour byte-identical, route tests unchanged). |
| `2026-11-28-guest-access` #5 | role-guard scan page rule is file-wide | „S-03 (adds guest surfaces)” | **In scope by substance**: S-10 adds a third role and opens owner pages to it; the scan must check each async data component's guard. Take it with the scan's third-guard change. |
| `2026-11-28-guest-access` #6 / `2026-11-29-audit-m3-fixes` re-armed | seam leftovers: dead `readSessionCookie` (`session.ts`), dead `findGuestByAddress` (`db/guests.ts`), two `LOGIN_TOKEN_TTL_MIN`, `NavRole` = `Role`, owner-address compare written twice, `request-error.ts` caller union | „the next slice that edits `src/core/portal/login.ts`” | **Fires** (a third role touches `sessionRole`/`confirmLoginLink`). In scope: unify `NavRole`/`Role`/`Caller` while adding `demo`, delete the two dead functions; the TTL and owner-compare items only if the plan touches them. |
| `2026-11-28-guest-access` #7 | „Goście” off-screen in the 400 px top bar | „any slice that adds an owner nav link” | **Fires only if** the plan adds an owner nav link for demo contacts. Preferred: put the contacts on an existing page (no new link) → stays carried. |
| `2026-11-28-guest-access` #4 | owner nav empty while `/items` loads (`AppShell role={null}` fallback) | „S-03 (same pages)” | Not this slice's trigger, but the demo shell on the same pages meets the same fallback. Carried; the plan notes it. |
| `2026-11-28-guest-access` #2, #3 | `guest_admin=` no alarm; `caller=guest` client errors uncounted | owner asking | Not fired. The demo's own journal words must be placed in the `journal-emitters-scan.test.ts` rule from the start. |

## Owner rows (human)

- **Consent text (PRD OQ6, D13):** the plan proposes the consent and processing notice as DESIGN-GAP 2; the owner
  accepts it **before the first real outside entry on production**. Until then the demo door ships but must not be
  announced (plan decides whether it ships closed behind a config switch). A `[human]` Progress row in the plan;
  blocks no slice.
- D16 backup: if the plan puts `demo.db` into the people backup, the owner copies the new pull script to the home
  device in the same sitting as the reinstall (runbook § 17).

## Autonomous decisions

1. **S-10 is built before S-03 and without it.** Chosen: prerequisites `S-02, S-08`, surgical roadmap edit (S-10
   `Prerequisites:`, At-a-glance column, Backlog Handoff Notes cell) committed in this step. Rejected: waiting for
   S-03 (the roadmap order). Why: owner decision 2026-12-04 in the run log; S-03 is blocked on a week of plan
   readings and adds nothing the demo needs (demo has no chat and no pool). The stale roadmap Risk sentence and stream
   A order are left for `/10x-roadmap`. What would change it: the owner asking for S-03 first, or research finding a
   hard code dependency on S-03's gate changes.
2. **Next step is `/10x-research`, not `/10x-plan`.** Chosen: research (step prompt and the skill's situational
   rule: a third role across the proxy, guards, five pages, routes, actions, a new store, a door, a mail and ops
   needs grounding). Rejected: `/10x-plan` (default). What would change it: nothing in this run — the step prompt
   fixes it.
3. **Migration expectation: a new `demo.db` track, not a `guests.db` `0002`.** Chosen as the expected shape for
   research to confirm. Rejected: a demo role inside `guests.db` (rollback breaks guest login on the previous image;
   guest rows carry an invite lifecycle the demo does not have) and the main track (unrelated). What would change it:
   research showing the guests reader tolerates a newer track, or the owner wanting one people list.
4. **Consent text is a DESIGN-GAP proposal plus an owner row, not a blocker of the slice.** Chosen per step prompt
   and PRD OQ6 („Block: no”). What would change it: the owner supplying the text before the plan step.
5. **Follow-up scope:** take the `readBoundedBody` swap in every owner route the slice edits, the role-guard scan
   tightening (#5) and the role-union/dead-seam cleanup (#6 partial); carry #4 and #7. Why: each sits in code the
   demo changes anyway; anything else widens the slice. What would change it: the plan finding the owner routes
   untouched (then the swap stays carried) or a nav link added (then #7 fires).

## Design gaps

Proposed by the plan (`plan.md`), each a `DESIGN-GAP` comment in code; the owner accepts them in Progress row 5.9
(consent text also row 5.14). Design source: `designs/signal/` (profile § 6).

| # | Surface | Bound from | Proposal (plan) |
|---|---|---|---|
| 1 | Landing block „Wypróbuj demo” (placement, copy) | label from PRD US-04; form pattern of `tester-form.tsx`/`newsletter-form.tsx` | block after the newsletter section, shown only while the door is open |
| 2 | Consent and processing notice (OQ6) | none | text in `src/lib/demo-request.ts` (ARIOM, purpose, 12 months from the last entry, removal on request) |
| 3 | Demo strip label/description | kit `.demo-strip` layout | „DEMO · TYLKO PODGLĄD” / „Prawdziwe dane portalu bez adresów, kwot i treści promptów. Zmiany są wyłączone.” |
| 4 | „W demo tylko podgląd” treatment | copy PRD FR-031; kit `.callout` | `ReadOnlyNote` callout under a disabled control |
| 5 | Prompt descriptions | kit prompts view; copy „dostępne we własnej instancji” FR-031 | one description per prompt kind |
| 6 | Example rows „przykład” | kit `.tag`; `TagChip` | `@przyklad.pl` rows on settings recipients and guests |
| 7 | Example chat content | kit detail template („Rozmowa o materiale”, „PRZYKŁAD”, callout) | generic question and answer, not about the viewed item |
| 8 | Sample button and states | „Demo chwilowo pełne, spróbuj jutro” FR-030 | control in the strip; sent / already today / no edition / error |
| 9 | Sample mail subject and footer | body `stripOwnerSections` + `composeDigestMail` | subject prefix „[Próbka] ”, footer saying no list subscription |
| 10 | Demo link mail intro | `login-mail.ts` pattern | „AI Digest — link do demo”, 15-minute link, 7-day preview |
| 11 | Owner „Kontakty demo” section | `/guests` pattern, `ConfirmDelete` | section under the guests list, owner only |
| 12 | „Demo: N nowych w 7 dni” placement | copy FR-033; `StatTile` | own row directly under `MetricStrip`, owner only |

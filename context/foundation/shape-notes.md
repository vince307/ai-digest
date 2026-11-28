---
project: "AI Digest — M-3 (otwarcie na ludzi z zewnątrz)"
context_type: brownfield
created: 2026-11-28
updated: 2026-11-28
product_type: [cli, web-app]   # no change — existing CLI engine + portal
target_scale:
  users: small   # owner + 8–10 invited guests + newsletter subscribers (change: from one user)
  qps: low
  data_volume: small
timeline_budget:
  delivery_weeks: 6
  hard_deadline: null
  after_hours_only: true
checkpoint:
  current_phase: 8
  phases_completed: [1, 2, 3, 4, 5, 6, 7]
  gray_areas_resolved:
    - topic: "context type"
      decision: "brownfield; engine + owner portal (M-1, M-2) live in production; prior shape notes archived to context/foundation/archive/shape-notes-2026-11-28-faza-2.md"
    - topic: "what M-3 proves"
      decision: "ready for people from outside: 8–10 guests use chat, subscribers get the digest; portal comfort fixes and two editions are part of it"
    - topic: "guest chat on the owner's subscription"
      decision: "owner 2026-11-28: „na tą chwilę działa to na mojej subskrypcji, nie jest to biznes ani sposób zarabiania, tylko testowanie aplikacji hobbistycznej”"
    - topic: "newsletter"
      decision: "a real subscriber list (sign-up, confirmation, unsubscribe), not only a notification"
    - topic: "what a guest can do"
      decision: "items list and item page, own chat threads, team summary (incl. send)"
    - topic: "guest entry"
      decision: "the owner invites a guest by e-mail address; the guest logs in with the same one-time link; the owner can disable a guest"
    - topic: "subscribers vs guests"
      decision: "two groups: a subscriber gets only the digest by mail; a guest is a tester with portal access (may also subscribe)"
    - topic: "guest chat pool"
      decision: "per-guest daily + weekly limit and a common fuse on the plan's usage windows; owner and the nightly engine keep a reserve; a week of measurement first"
    - topic: "two editions"
      decision: "Tuesday + Friday 05:00 Warsaw; subscribers get both"
  frs_drafted: 16
  quality_check_status: accepted
---

# Shape notes: AI Digest — M-3

Seed: `context/ideas/m3-scope.md` (M3-01…06, owner's words 2026-11-26) and this session's answers (2026-11-28).

## Current System

- **Current system:** AI Digest — a CLI engine on the VPS (fetch, transcripts, summaries with a watch/skim/skip verdict, weekly digest built and mailed on Friday 05:00, daily and check timers with mail alarms) and the owner's portal under a public address (login by one-time link, dashboard „Przegląd”, items list and page, item chat, team summary, sources, settings, manual run, digest recipients, usage metering, a static landing for logged-out visitors). M-1 and M-2 closed.
- **Users:** one — the owner. The digest goes to the owner's stored recipient list.
- **Pain / gap:** the owner wants to open the project to 8–10 testers and to newsletter readers; today there is one user, one weekly mail that grows with the sources, a disabled newsletter box and a few portal views that are uncomfortable (dashboard source list leaves a gap, a success message never goes away, chat grows in a side column).
- **Must preserve:** the scheduled digest goes out without the portal; the nightly summarise and the owner's chat never lose their plan reserve; existing items, summaries, digests survive; CLI and server entry keep working.

## Vision & Problem Statement

Delta: from a one-person tool to a small, invited audience. Today the owner alone reads the digest and talks to the assistant; to test the product with others it must (1) let invited guests read materials, chat and share without touching the owner's sources and settings, while their usage cannot eat the plan the nightly engine and the owner need, (2) let anyone subscribe to the digest from the landing, and (3) send the digest twice a week, because the Friday mail grows with every source (owner 2026-11-26: „z czasem piątkowy mail i tak urośnie … trzeba to podzielić na dwa”). The portal's rough edges found in daily use (M3-01, M3-02, M3-04) are fixed on the way, since guests will see the same views.

Owner on guest chat (2026-11-28): „na tą chwilę działa to na mojej subskrypcji, nie jest to biznes ani sposób zarabiania, tylko testowanie aplikacji hobbistycznej”.

## User & Persona

- **Owner** (primary, unchanged): runs the engine, invites guests, sees everything.
- **Guest** (new): one of 8–10 invited testers; reads materials, chats about them, sends a team summary; never sees sources, settings, manual run, digest recipients or the run dashboard.
- **Subscriber** (new): anyone who signed up on the landing; gets both digest editions by mail; no portal account.

## Access Control

- Today: one owner, login by a one-time link to the server-set address; logged-out visitors see only the static landing.
- Change: the owner invites a guest by e-mail address in the portal and can disable a guest; a guest logs in with the same one-time link and gets the guest role (items, own chat threads, team summary). Sources, settings, manual run, recipients and the run dashboard stay owner-only. Subscribers have no account; the landing gains public sign-up and „napisz w sprawie testów” forms without login.

## Success Criteria

### Primary

- For two weeks at least 3 invited guests use the chat, and neither the nightly engine nor the owner's chat ever hits the plan limit.

### Secondary

- A few people subscribe on the landing and get both editions for two weeks without the owner's work.

### Guardrails

- Every edition (Tue, Fri) goes out from the schedule without the portal; a missed edition raises the alarm as today.
- A guest never sees sources, settings, runs, recipients or another person's threads.
- A subscriber's or guest's address never reaches a log or another person's mail; unsubscribe always works.
- The nightly engine and the owner's chat always keep a reserve: guests are paused before the owner.

## Timeline acknowledgment

Acknowledged on 2026-11-28: 6-week change requires sustained dedication; user accepted. The roadmap orders slices so each works on its own.

## User Stories

### US-02: Gość rozmawia o materiale w swojej puli
- **Given** właściciel zaprosił gościa adresem, a gość ma niewykorzystany limit dzienny i tygodniowy
- **When** gość loguje się linkiem, otwiera materiał i zadaje pytanie
- **Then** widzi odpowiedź na bieżąco pod materiałem, wątek jest tylko jego, a gdy jego limit albo wspólny bezpiecznik planu się wyczerpie, widzi powód i czas wznowienia, podczas gdy właściciel nadal rozmawia

### US-03: Odwiedzający zapisuje się na digest
- **Given** odwiedzający jest na stronie startowej bez logowania
- **When** wpisuje adres w polu newslettera i potwierdza zapis linkiem z maila
- **Then** dostaje najbliższe wydanie (wtorek albo piątek) i każde kolejne, a link wypisu w każdym mailu kończy wysyłkę

## Functional Requirements

### Wygoda portalu
- FR-017: Właściciel widzi na „Przeglądzie” tylko źródła z problemem (albo „wszystkie działają”) i link do pełnej listy na „Źródłach”; sekcja nie rośnie z liczbą źródeł i nie zostawia pustego obszaru obok. Priority: must-have. Change: modified
  > Socrates: Counter-argument considered: „pełna lista jest już w /sources”. Resolution: changed — „Przegląd” shows only sources with a problem plus a link (owner 2026-11-28).
- FR-018: Użytkownik portalu widzi po akcji tylko wynik ostatniej akcji: nowa akcja od razu zastępuje stary komunikat, sukces znika po ok. 5 s i jest od razu ogłaszany czytnikowi ekranu, błąd zostaje; jedna zasada w całym portalu. Priority: must-have. Change: modified
  > Socrates: Counter-argument considered: „znikający sukces można przegapić”. Resolution: kept with ~5 s and an immediate screen-reader announcement; errors stay.
- FR-019: Użytkownik portalu rozmawia o materiale w oknie pod materiałem na całą szerokość; strona podąża za rosnącą odpowiedzią, dopóki użytkownik jest przy dole; transkrypt jest domyślnie zwinięty, a na górze strony jest skok „Rozmowa”. Priority: must-have. Change: modified
  > Socrates: Counter-argument considered: „długi materiał odsuwa rozmowę”. Resolution: transcript collapsed by default plus a jump to the chat at the top.

### Dwa wydania
- FR-020: Digest wychodzi sam we wtorek i w piątek o 05:00; każde wydanie zbiera pozycje od poprzedniego wydania, a alarm „nie wyszło” działa dla każdego wydania. Priority: must-have. Change: modified
  > Socrates: Counter-argument considered: „dwa maile to dwa razy więcej spamu”. Resolution: kept — each edition is about half as long; one-link unsubscribe for those who find it too much; subscribers get both.

### Goście
- FR-021: Właściciel może zaprosić gościa adresem e-mail, wyłączyć go i usunąć; zaproszenie wygasa po kilku dniach, gość aktywuje dostęp pierwszym linkiem, właściciel widzi, kto kiedy się logował, a linki logowania mają limit na osobę. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: „logowanie linkiem do obcych skrzynek” (a wrong address gives someone else access; more mail from the owner's SMTP). Resolution: invitation expires, activation by the first link, login log, per-person link limit.
- FR-022: Gość może zalogować się linkiem, przeglądać materiały, rozmawiać o nich we własnych wątkach, a podsumowanie dla zespołu skopiować albo wysłać wyłącznie na własny adres. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: „wysyłka idzie z Twojego adresu”. Resolution: changed — a guest sends a summary only to their own address (and can copy it); no mail to strangers from the owner's mailbox.
- FR-023: Właściciel widzi wykorzystanie planu (okna 5 h i 7 dni): ostatni znany odczyt z każdego wywołania i jego wiek; zbyt stary odczyt jest traktowany ostrożnie (goście wstrzymani, gdy nie wiadomo). Priority: must-have. Change: new
  > Socrates: Counter-argument considered: „pomiar może być nieprecyzyjny” (read only at calls; owner's use elsewhere). Resolution: store the last reading with its age; an unknown or stale reading pauses guests.
- FR-024: Czat gościa ma limit dzienny i tygodniowy na osobę; wszyscy goście są wstrzymywani, gdy wykorzystanie planu przekroczy próg, a właściciel i nocny silnik zachowują rezerwę; najpierw tydzień pomiaru z samym właścicielem, potem małe limity (np. 5 tur dziennie na gościa) ustawiane w portalu i podnoszone po danych. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: „progi wymyślone przed pomiarem”. Resolution: a measurement week first, cautious start, limits set in the portal.

### Strona startowa i lista
- FR-025: Odwiedzający może zapisać się na digest z potwierdzeniem mailem i wypisać się jednym linkiem; subskrybent dostaje oba wydania; lista ma sufit (np. 50 osób), wysyłka do niej idzie po digeście właściciela z przerwami, a błąd wysyłki do listy nigdy nie blokuje maila właściciela ani alarmów. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: „wysyłka do wielu z Twojego SMTP” (mailbox limits could block the digest and alarms). Resolution: list cap, a separate send track after the owner's digest; a dedicated mailing provider later.
- FR-026: Odwiedzający może wysłać zgłoszenie „chcę testować”; trafia ono na hello@ariom.cloud w stałym szablonie; formularz ma ochronę przed botami i limit zgłoszeń na godzinę, wspólny mechanizm z zapisem na newsletter. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: „publiczny formularz = spam”. Resolution: hidden bot field, hourly limit, fixed template; same mechanism as the sign-up.
- FR-027: Stopka strony startowej mówi „ARIOM / 2026”. Priority: must-have. Change: modified
  > Socrates: Counter-argument considered: „za małe na M-3”. Resolution: done right away as a separate small fix before M-3; the PRD records it as done.
- FR-028: Właściciel widzi liczbę potwierdzonych i oczekujących subskrybentów i usuwa konkretny adres, wpisując go (na prośbę osoby); portal nie pokazuje listy adresów. Priority: must-have. Change: new
  > Socrates: Counter-argument considered: „pokazywanie adresów w portalu”. Resolution: changed — counts plus removal by a typed address; no address list on screen.

### Zachowane
- FR-014: Digest (teraz każde wydanie) jest budowany i wysyłany z harmonogramu bez portalu. Priority: must-have. Change: preserved
  > Socrates: No counter-argument; it stands as written.
- FR-015: Komendy wiersza poleceń i wejście na serwer działają równolegle z portalem i wywołują te same operacje. Priority: must-have. Change: preserved
  > Socrates: No counter-argument; it stands as written.
- FR-016: Istniejące materiały, streszczenia i digesty przetrwają każdą zmianę bazy. Priority: must-have. Change: preserved
  > Socrates: Counter-argument considered: „dwa wydania zmieniają tożsamość tygodnia” (a migration; a rollback must still read the database). Resolution: kept; the risk is named in Constraints.
- FR-029: Wszystkie dotychczasowe funkcje właściciela (pulpit, źródła, ustawienia, ręczny przebieg, adresy, czat, podsumowanie) działają jak dziś. Priority: must-have. Change: preserved
  > Socrates: Counter-argument considered: „role zmieniają każdą stronę”. Resolution: kept; the owner's „as today” is checked on every view the roles touch.

## Business Logic

A guest's chat turn is allowed only while the guest's own daily and weekly allowance and the common plan fuse all permit it, so that the nightly engine and the owner always keep a reserve.

Inputs the owner and the guest can see: the guest's own daily and weekly allowance (set by the owner in the portal; cautious start after a measurement week), the latest known reading of the plan's 5-hour and 7-day usage windows with its age, and the fuse threshold. A stale or unknown reading counts as „not allowed” for guests. The owner's own chat keeps today's pool rules; the nightly engine is never limited by guests.

What the guest meets: a turn that is not allowed ends with a visible reason and the time it resumes; the guest sees their own counter (daily, weekly, resume time), never the owner's use or the plan.

Modified existing rule (FR-020): „since the previous digest” becomes „since the previous edition”: each edition (Tuesday, Friday) holds the items gathered since the previous edition, and every item reaches exactly one edition.

## Non-Functional Requirements

- Privacy: an outside address (subscriber, guest) never appears in a log line or in another person's mail; the sign-up form says why the address is kept and how to remove it.
- Retention: an unconfirmed sign-up is gone after 7 days; an unsubscribed address is removed at once; a disabled guest is removed on the owner's request; a removed address leaves the home backups within their 30-day rotation.
- Unsubscribe works from every list mail with one link, without login.
- Delivery: an edition mail to the owner's list and the alarms are never delayed or blocked by the subscriber send.
- Plan reserve: guests are paused before the plan reaches the point where the nightly summarise or the owner's chat would be refused.

## Constraints & Preserved Behavior

- Database changes are forward-only and tolerated by the previous image (rollback safety); the edition identity change (today the ISO week is the digest key) is the main migration risk (FR-016).
- The scheduled run keeps priority over the portal; chat never runs while a scheduled run is active (today's rule, now for guests too).
- One SMTP mailbox serves the digest, alarms, login links, test mail and now the list; the list send is capped and runs after the owner's edition.
- Timers, secrets, Caddy and the home backup device stay the owner's steps; a new Tuesday timer is enabled by the owner.
- The CLI keeps every command and stays the emergency entry (FR-015); the portal calls the same engine operations.
- Subscriber and guest addresses enter the home backup like the rest of the database (owner 2026-11-28).
- Deploys avoid the scheduled windows (today Friday 05:00–09:15; with two editions also Tuesday).

## Non-Goals

- Payments and billing — no paid accounts, plans or invoices; this is a hobby test (owner 2026-11-28).
- Guests changing sources or settings — one set of sources, prompts and model for everyone; guests never add a source or change a prompt or the model.
- A dedicated mailing provider — the list goes through the owner's SMTP with a cap; a provider only when the list grows.
- Guest self-registration — nobody gets an account without the owner's invitation; „chcę testować” is only a mail to the owner.

## Open Questions

1. **Other M-2 parked items** (digest archive FR-004, mobile app and analytics, a shorter „Pomiń” format, subscriber-chosen frequency) were offered as non-goals and not chosen; are they in M-3, still parked, or dropped? — Owner: właściciel. Block: no.
2. **Plan fuse threshold and the reserve** (e.g. pause guests at 60% of the 5-hour or 70% of the 7-day window) are set after the measurement week. — Owner: właściciel. Block: no (FR-024 starts with cautious limits).
3. **Edition identity** (e.g. `2026-W49a/b` or a date), mail subject per edition and what the Tuesday edition holds over a weekend — decided at planning. — Owner: właściciel + plan. Block: no.
4. **Subscriber list cap** (proposed 50) and the pause between list mails — Owner: właściciel. Block: no.
5. **Subscription terms for guest chat** were not checked; the owner's position: hobby testing on the personal subscription, not a business (2026-11-28). — Owner: właściciel. Block: no.

## Forward: technical-roadmap

- Order suggested by the owner's answers: the footer fix first (outside M-3), then portal comfort (FR-017–FR-019) and two editions (FR-020), plan measurement (FR-023) a week before guest limits (FR-024), guests (FR-021, FR-022), then the public forms and the list (FR-025, FR-026, FR-028).
- Seed details and data (usage per turn, publication days, current code pointers) in `context/ideas/m3-scope.md`.

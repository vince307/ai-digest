---
project: "AI Digest — M-3 (otwarcie na ludzi z zewnątrz)"
version: 1
status: draft
created: 2026-11-12
updated: 2026-12-04
prd_version: 4
main_goal: market-feedback
top_blocker: time
milestone_id: open-to-outsiders
milestone_seq: 3
milestone_status: open
---

# Roadmap: AI Digest — M-3 (otwarcie na ludzi z zewnątrz)

> Na podstawie `context/foundation/prd-v4.md` (v4) i stanu kodu po M-2 (AGENTS.md, produkcja 2026-11-28).
> Edytowana w miejscu; poprzednie kamienie milowe są w `## Milestone History` (pełna treść w historii git).
> Elementy są ułożone w kolejności zależności. Tabela „At a glance” jest indeksem.
> Slice (`S-NN`) to pionowy etap, który daje komuś działającą funkcję. M-3 nie ma etapów przygotowawczych (`F-NN`): wszystkie warstwy już istnieją.

## Milestone

**M-3: Otwarcie na ludzi z zewnątrz** — Status: open

- **Intent:** Projekt jest gotowy na ludzi z zewnątrz: 8–10 zaproszonych gości rozmawia o materiałach w swojej puli, każdy może zapisać się na digest, który wychodzi dwa razy w tygodniu, a nocny silnik i właściciel zawsze mają rezerwę planu.
- **Source materials:** `context/foundation/prd-v4.md` (v4)
- **Done when:** każdy element S-NN poniżej ma status `done`.
- **Scope anchors:** FR-014–FR-033, US-02, US-03, US-04 (FR-030–FR-033 i US-04: konto demo, dodane 2026-12-04). FR-027 (stopka „ARIOM / 2026”) zrobiony przed otwarciem M-3 osobną poprawką (PR #133).

## Vision recap

Do tej pory digest czytał i z asystentem rozmawiał tylko właściciel. M-3 otwiera produkt na małą, zaproszoną publiczność: goście dostają materiały, rozmowę i podsumowania bez dostępu do źródeł i ustawień, subskrybenci dostają digest mailem, a digest dzieli się na dwa wydania (wtorek, piątek), bo rośnie z każdym źródłem. Wszystko na osobistej subskrypcji właściciela jako hobbystyczny test, więc użycie gości nie może zjeść planu potrzebnego nocnemu silnikowi i właścicielowi.

## North star

**S-03: Gość rozmawia o materiale w swojej puli** — to historyjka US-02 i wprost główne kryterium sukcesu (trzech gości przez dwa tygodnie bez trafienia na limit planu); cel kolejności „szybko do testerów” stawia go tak wcześnie, jak pozwalają S-01 i S-02.

> „North star” (gwiazda przewodnia) oznacza tu najmniejszy kompletny etap, którego dostarczenie dowodzi głównej hipotezy zmiany. Umieszczamy go tak wcześnie, jak pozwalają zależności, bo reszta ma znaczenie tylko wtedy, gdy on działa.

## At a glance

| ID   | Change ID              | Outcome (user can …)                                                                 | Prerequisites | PRD refs                       | Status   |
| ---- | ---------------------- | ------------------------------------------------------------------------------------ | ------------- | ------------------------------ | -------- |
| S-01 | plan-usage-meter       | właściciel widzi wykorzystanie planu (5 h, 7 dni) z wiekiem odczytu                  | —             | FR-023                         | done     |
| S-02 | guest-access           | zaprosić gościa adresem; gość loguje się i przegląda materiały, nic więcej           | —             | FR-021, FR-022, FR-029, FR-015 | done     |
| S-03 | guest-chat-pool        | gość rozmawia o materiale w swojej puli i wysyła podsumowanie tylko do siebie        | S-01, S-02, tydzień odczytów planu z samym właścicielem | US-02, FR-022, FR-024 | proposed |
| S-04 | portal-feedback-overview | widzieć na „Przeglądzie” tylko źródła z problemem; komunikat po akcji znika po ~5 s | —             | FR-017, FR-018                 | done     |
| S-05 | item-chat-below        | rozmawiać pod materiałem na całą szerokość, ze śledzeniem odpowiedzi                 | —             | FR-019                         | done     |
| S-06 | two-weekly-editions    | dostawać digest we wtorek i w piątek, z alarmem dla każdego wydania                  | —             | FR-020, FR-014, FR-016, FR-015 | done |
| S-07 | newsletter-signup      | zapisać się na stronie startowej z potwierdzeniem i wypisać jednym linkiem          | —             | US-03, FR-025, FR-028          | done     |
| S-08 | newsletter-delivery    | jako subskrybent dostawać oba wydania, osobnym torem po mailu właściciela            | S-06, S-07    | US-03, FR-025                  | done     |
| S-09 | tester-request-form    | wysłać ze strony startowej zgłoszenie „chcę testować” na adres właściciela          | S-07          | FR-026, FR-027                 | done     |
| S-10 | demo-account           | sam wejść do demo linkiem, obejrzeć portal tylko do odczytu i dostać próbkę wydania  | S-02, S-08 | US-04, FR-030, FR-031, FR-032, FR-033 | done |

## Streams

Pomoc w nawigacji — grupuje etapy o wspólnym łańcuchu zależności. Kanoniczna kolejność jest w grafie zależności poniżej.

| Stream | Theme              | Chain                      | Note                                                                     |
| ------ | ------------------ | -------------------------- | ------------------------------------------------------------------------ |
| A      | Goście z czatem    | `S-01` → `S-02` → `S-03` → `S-10` | Droga do gwiazdy przewodniej; S-01 pierwszy, bo pula czeka na tydzień pomiaru; S-10 (demo) po S-03 na tej samej bramie ról, łączy się ze strumieniem C przez S-08. |
| B      | Wygoda portalu     | `S-04` → `S-05`            | Niezależne od reszty; goście zobaczą te widoki, więc najlepiej przed S-03. |
| C      | Wydania i lista    | `S-06` → `S-07` → `S-08` → `S-09` | S-08 łączy dwa wydania z listą; S-09 korzysta z mechanizmu formularza S-07. |

## Baseline

Stan kodu na `2026-11-28` (z AGENTS.md i produkcji, potwierdzony przy otwieraniu M-3).
M-3 nie buduje od nowa żadnej z tych warstw.

- **Frontend:** present — portal Signal (`src/app/`, `src/components/`), strona startowa dla niezalogowanych.
- **Backend / API:** present — silnik `src/core/` (wiersz poleceń) i trasy portalu nad tymi samymi operacjami.
- **Data:** present — osobne bazy silnika, portalu, czatu, udostępnień, ustawień i użycia, z migracjami tylko do przodu.
- **Auth:** partial — logowanie linkiem z jednorazowym kodem dla jednego konta właściciela; bez ról i bez gości (dochodzą w S-02).
- **Deploy / infra:** present — lokalna bramka CI, wdrożenie lokalnym obrazem, harmonogramy na serwerze, kopia na urządzeniu domowym.
- **Observability:** present — linie dziennika ze stałymi słowami, alarmy dzienne/piątkowe/kontroli, raporty błędów klienta, pomiar użycia.

## Foundations

Brak. Każda potrzebna warstwa istnieje (`## Baseline`); role gościa wchodzą w pierwszy etap, który ich używa (S-02), zamiast osobnego etapu przygotowawczego.

## Slices

### S-01: Pomiar wykorzystania planu

- **Outcome:** właściciel widzi wykorzystanie planu (okna 5 h i 7 dni): ostatni znany odczyt z każdego wywołania i jego wiek.
- **Change ID:** plan-usage-meter
- **PRD refs:** FR-023
- **Prerequisites:** —
- **Parallel with:** S-02, S-04, S-05, S-06, S-07
- **Blockers:** —
- **Unknowns:**
  - Czy odczyt okien planu jest dostępny przy każdym wywołaniu silnika i czatu, czy tylko przy części? — Owner: plan. Block: no.
- **Risk:** pierwszy, bo pula gości (S-03) czeka na tydzień danych z samym właścicielem; bez pomiaru każdy limit to zgadywanie.
- **Status:** done

### S-02: Dostęp gościa

- **Outcome:** właściciel zaprasza gościa adresem, wyłącza go i usuwa; gość aktywuje dostęp pierwszym linkiem, loguje się i przegląda listę i strony materiałów, a źródła, ustawienia, przebiegi i adresy zostają tylko dla właściciela.
- **Change ID:** guest-access
- **PRD refs:** FR-021, FR-022, FR-029, FR-015
- **Prerequisites:** —
- **Parallel with:** S-01, S-04, S-05, S-06, S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** pierwsza rola w portalu dotyka każdej strony; „jak dziś” dla właściciela (FR-029) trzeba sprawdzić na każdym widoku; rozmowa gościa jest celowo poza tym etapem.
- **Status:** done

### S-03: Gość rozmawia w swojej puli

- **Outcome:** gość rozmawia o materiale we własnych wątkach w limicie dziennym i tygodniowym, wspólny bezpiecznik planu wstrzymuje wszystkich gości przed właścicielem, gość widzi swój licznik i czas wznowienia, a podsumowanie kopiuje albo wysyła tylko na własny adres.
- **Change ID:** guest-chat-pool
- **PRD refs:** US-02, FR-022, FR-024
- **Prerequisites:** S-01, S-02, tydzień odczytów planu z samym właścicielem
- **Parallel with:** S-04, S-05, S-06, S-07
- **Blockers:** —
- **Unknowns:**
  - ~~Próg bezpiecznika i rezerwa właściciela (PRD v4 Open Questions 2)~~ — rozstrzygnięte 2026-12-04: 40 % okna 5 h, 30 % okna 7 dni, ustawiane w portalu.
- **Risk:** gwiazda przewodnia; błąd w bezpieczniku kosztuje nocne streszczanie, więc nieznany albo stary odczyt wstrzymuje gości.
- **Status:** proposed

### S-04: „Przegląd” i komunikaty po akcji

- **Outcome:** właściciel widzi na „Przeglądzie” tylko źródła z problemem (albo „wszystkie działają”) i link do „Źródeł”; po każdej akcji w portalu widać tylko wynik ostatniej, a sukces znika po ok. 5 s.
- **Change ID:** portal-feedback-overview
- **PRD refs:** FR-017, FR-018
- **Prerequisites:** —
- **Parallel with:** S-01, S-02, S-05, S-06, S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** jedna zasada komunikatu dla wszystkich formularzy portalu; mała zmiana logiki, szeroka powierzchnia widoków.
- **Status:** done

### S-05: Rozmowa pod materiałem

- **Outcome:** użytkownik rozmawia pod materiałem na całą szerokość, strona podąża za rosnącą odpowiedzią przy dole, transkrypt jest domyślnie zwinięty, a na górze jest skok „Rozmowa”.
- **Change ID:** item-chat-below
- **PRD refs:** FR-019
- **Prerequisites:** —
- **Parallel with:** S-01, S-02, S-04, S-06, S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** zmiana układu względem projektu Signal (decyzja właściciela); goście zobaczą ten widok w S-03, więc najlepiej wcześniej.
- **Status:** done

### S-06: Dwa wydania w tygodniu

- **Outcome:** digest wychodzi sam we wtorek i w piątek o 05:00, każde wydanie zbiera pozycje od poprzedniego, każda pozycja trafia do dokładnie jednego wydania, a alarm „nie wyszło” działa dla każdego wydania.
- **Change ID:** two-weekly-editions
- **PRD refs:** FR-020, FR-014, FR-016, FR-015
- **Prerequisites:** —
- **Note:** nowy harmonogram wtorkowy włącza właściciel.
- **Parallel with:** S-01, S-02, S-04, S-05, S-07
- **Blockers:** —
- **Unknowns:**
  - Tożsamość wydania, temat maila i co zawiera wtorkowe wydanie po weekendzie (PRD v4 Open Questions 3) — Owner: właściciel + plan. Block: no.
- **Risk:** największa zmiana silnika: dziś kluczem digestu jest tydzień; zmiana zapisu danych musi być czytelna dla poprzedniej wersji przy wycofaniu.
- **Status:** done

### S-07: Zapis na digest

- **Outcome:** odwiedzający zapisuje się na stronie startowej, potwierdza zapis linkiem z maila i wypisuje się jednym linkiem; formularz ma ochronę przed botami i limit; właściciel widzi liczby potwierdzonych i oczekujących i usuwa konkretny adres.
- **Change ID:** newsletter-signup
- **PRD refs:** US-03, FR-025, FR-028
- **Prerequisites:** —
- **Parallel with:** S-01, S-02, S-04, S-05, S-06
- **Blockers:** —
- **Unknowns:** —
- **Risk:** pierwszy publiczny zapis bez logowania: prywatność adresów, retencja (7 dni dla niepotwierdzonych) i nadużycia skrzynki nadawczej.
- **Status:** done

### S-08: Wysyłka do subskrybentów

- **Outcome:** subskrybent dostaje oba wydania osobnym torem po mailu właściciela, z sufitem listy i przerwami, a błąd wysyłki do listy nigdy nie blokuje maila właściciela ani alarmów.
- **Change ID:** newsletter-delivery
- **PRD refs:** US-03, FR-025
- **Prerequisites:** S-06, S-07
- **Parallel with:** S-03, S-09
- **Blockers:** —
- **Unknowns:**
  - Sufit listy (proponowane 50) i przerwa między mailami (PRD v4 Open Questions 4) — Owner: właściciel. Block: no.
- **Risk:** jedna skrzynka nadawcza dla wszystkiego; limit skrzynki nie może zatrzymać digestu właściciela ani alarmów.
- **Status:** done

### S-09: Zgłoszenie „chcę testować”

- **Outcome:** odwiedzający wysyła ze strony startowej zgłoszenie „chcę testować”, które trafia na hello@ariom.cloud w stałym szablonie, z tą samą ochroną co zapis.
- **Change ID:** tester-request-form
- **PRD refs:** FR-026, FR-027
- **Prerequisites:** S-07
- **Parallel with:** S-03, S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** mały etap na mechanizmie S-07; FR-027 (stopka) jest już zrobiony (PR #133) i jest tu tylko po to, by cała strona startowa była w jednym miejscu.
- **Status:** done

### S-10: Konto demo dla potencjalnych klientów

- **Outcome:** potencjalny klient sam wchodzi do demo linkiem na podany adres ze zgodą na kontakt, ogląda prawdziwy pulpit, materiały, źródła i ustawienia tylko do odczytu (bez adresów, kwot i treści promptów; funkcje niedostępne widoczne z dopiskiem „W demo tylko podgląd”) i dostaje próbkę ostatniego wydania na swój adres; właściciel widzi kontakty demo i licznik na „Przeglądzie”.
- **Change ID:** demo-account
- **PRD refs:** US-04, FR-030, FR-031, FR-032, FR-033
- **Prerequisites:** S-02, S-08
- **Parallel with:** —
- **Blockers:** —
- **Unknowns:**
  - Tekst zgody na kontakt i informacji o przetwarzaniu (PRD v4 Open Questions 6) — Owner: właściciel. Block: no (plan proponuje tekst; pierwsze prawdziwe wejście na produkcji czeka na akceptację).
  - Gdzie żyją kontakty demo (rola w magazynie gości czy osobny magazyn) i treść przykładowej rozmowy — Owner: plan. Block: no.
- **Risk:** pierwsze samodzielne wejście do środka portalu; każda akcja demo musi być odrzucana na serwerze niezależnie od ekranu, a dane prywatne nie mogą przeciec przez żadną stronę ani trasę; po S-03, bo oba zmieniają tę samą bramę ról.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID                | Suggested issue title                                   | Ready for `/10x-plan` | Notes |
| ---------- | ------------------------ | ------------------------------------------------------- | --------------------- | ----- |
| S-01       | plan-usage-meter         | Pomiar wykorzystania planu (5 h, 7 dni) dla właściciela | done                  | Zarchiwizowany 2026-11-28 (`context/archive/2026-11-28-plan-usage-meter/`); tydzień odczytów liczy się od pierwszej nocy z ` plan=` > 0 na produkcji |
| S-02       | guest-access             | Zaproszenie, logowanie i rola gościa                    | done                  | Zarchiwizowany 2026-11-28 (`context/archive/2026-11-28-guest-access/`); otwarte wiersze `[human]` 5.5, 6.8, 7.4–7.7 (7.4, 7.5 blokują S-03; 7.7 domyka S-07 krokiem właściciela 5.11 archiwum `2026-11-29-newsletter-signup`) i pytanie o nawigację w trakcie strumieniowania (F3) |
| S-03       | guest-chat-pool          | Rozmowa gościa w puli z bezpiecznikiem planu            | no                    | S-01 i S-02 zrobione; czeka na wiersze `[human]` 7.4 i 7.5 archiwum `2026-11-28-guest-access`, na wiersze `[human]` 5.5 (pierwsza noc z ` plan=` > 0) i 5.6 (progi świeżości `PLAN_STALE_MS`) archiwum `2026-11-28-plan-usage-meter` oraz na tydzień odczytów; czeka też na wiersze `[human]` 1.6 i 3.9 archiwum `2026-11-29-item-chat-below` (układ rozmowy pod materiałem, który zobaczy gość) i niesie jego trigger F2 (`follow-ups/review-fixes.md` #1: powrót na górę strony po końcu odpowiedzi). Triggery S-03 z `follow-ups/review-fixes.md` tego archiwum: #10 (dwa zdarzenia na wywołanie, ` plan=` to nie liczba wywołań), #11 (zawijanie kafla „Dziś” w `usage-card.tsx`); z archiwum `2026-11-28-guest-access` (`follow-ups/review-fixes.md`): F3 nawigacja pusta ~0,3 s podczas strumieniowania `/items`, „Goście” poza ekranem w górnym pasku 400 px, kolejne powierzchnie gościa, `login.ts`/`guests.db`; S-10 (demo) zrobiony przed S-03: plan S-03 uwzględnia trzecią rolę `demo` w bramie ról (`sessionRole`, `role-guard-scan.test.ts`, `gate.ts`), w czacie (`chatForRole`: demo dostaje statyczny `ExampleChat`, nigdy `chat.db`) i w puli (`chat/guards.ts`: demo poza każdą pulą) — trigger #1 archiwum `2026-12-04-demo-account` |
| S-04       | portal-feedback-overview | „Przegląd”: źródła z problemem; znikające komunikaty    | done                  | Zarchiwizowany 2026-11-29 (`context/archive/2026-11-29-portal-feedback-overview/`); otwarte wiersze `[human]` 1.6 (DESIGN-GAP 1, karta „Źródła z problemem”; też zawijanie kafla, follow-up #10), 3.6 (DESIGN-GAP 2/3: toast „Wynik akcji”, położenie z przeskokiem na górę, odmowy w formularzu), 4.8 (co zostaje poza zasadą), 5.4 (VoiceOver); nic nie blokuje innych etapów. Triggery z `follow-ups/review-fixes.md` tego archiwum: #6 (token w `useActionMessage` `settle`: formularz z przyciskiem aktywnym w trakcie), #7 (błąd schowka w podsumowaniu: każda edycja linii statusu `share-composer.tsx`, dotyczy S-05), #8 (spec liczący linki powłoki po samym h1), #9 (następna zmiana karty adresów digestu), nowy formularz z przyciskiem blokowanym w trakcie używa `useRestoreFocus` i `useActionMessage` |
| S-05       | item-chat-below          | Rozmowa pod materiałem ze śledzeniem odpowiedzi         | done                  | Zarchiwizowany 2026-11-29 (`context/archive/2026-11-29-item-chat-below/`); otwarte wiersze `[human]` 1.6 (DESIGN-GAP 1 i 4: forma i miejsce skoku „Rozmowa ↓”, szerokość okna rozmowy) i 3.9 (DESIGN-GAP 2 i 3: „↓ do najnowszej”, bez przyklejonego pola, przewijanie natychmiastowe) — oba blokują S-03 — oraz 4.4 (VoiceOver). Triggery z `follow-ups/review-fixes.md` tego archiwum: #1 F2 (czytelnik przewinięty w górę trafia na górę strony po końcu odpowiedzi: S-03 albo każda edycja `chat-pane.tsx` `onThread`/`onEnd`, albo zgłoszenie właściciela), #2 F5 (przeciągnięcie paska przewijania w oknie `ending`: zgłoszenie właściciela) |
| S-06       | two-weekly-editions      | Digest we wtorek i w piątek                             | done                  | Zarchiwizowany 2026-11-29 (`context/archive/2026-11-29-two-weekly-editions/`); osobny `editions.db`, wydanie `YYYY-Www-d`, timer wtorkowy zainstalowany i niewłączony. Otwarte wiersze `[human]` 4.11 (właściciel włącza `ai-digest-tuesday.timer` po reinstalacji, runbook § 15), 4.12 (koszt wycofania po wysłanym wtorku), 4.13 (teksty: temat, nagłówek, kafle), 4.14 (slot 06:00 zamiast „05:00” FR-020), 4.15 (pierwsze prawdziwe wydanie wtorkowe); nic nie blokuje innych etapów. Triggery z `follow-ups/review-fixes.md` tego archiwum: #5 (kopia zapasowa: planowanie S-07 albo zmiana zestawu kopii), #7 (kafel „Następny digest” po wyłączeniu wtorku na stałe), #8 (budowa wydania wtorkowego z portalu), #9 i #10 (pierwsze wycofanie i powrót na produkcji, edycja `run-send.ts`/`run-build-digest.ts`), #11 (odpowiedź na 4.13), #12 (wdrożenie we wtorek rano przy wyłączonym timerze); S-08 wysyła wydania z `editions.db` |
| S-07       | newsletter-signup        | Zapis na digest z potwierdzeniem i wypisem              | done                  | Zarchiwizowany 2026-11-29 (`context/archive/2026-11-29-newsletter-signup/`); osobny `newsletter.db` (bez migracji `ai-digest.db`), publiczne drzwi zapisu, potwierdzenia i wypisu, sekcja „Subskrybenci” na `/settings`, krok `newsletter-prune`, opcjonalna kopia `guests.db`/`newsletter.db` za plikiem `/opt/ai-digest/backup-people`, alarm `backup-too-new`. Otwarte wiersze `[human]` 5.10 (kopia skryptu pobierania na urządzenie domowe) i 5.11 (plik włączający kopię ludzi, dopiero po 5.10; to też odpowiedź na wiersz 7.7 archiwum `2026-11-28-guest-access` i jego trigger #1, oraz na trigger #5 archiwum `2026-11-29-two-weekly-editions`), 6.4–6.11, 6.13, 6.14 (widok właściciela, limity z `SUBSCRIBER_CAP` 50, surowy token wypisu, teksty DESIGN-GAP 1–5, zdanie `newsletter-prune`, usunięcie bez toastu) i 6.12 (pierwszy prawdziwy zapis na produkcji) — 6.12 blokuje S-08. Triggery z `follow-ups/review-fixes.md` tego archiwum: #1 (cztery kopie `readBoundedBody`: edycja jednej z tych tras albo S-08), #2 (`newsletter_confirm=failed`/`newsletter_admin result=failed` poza ERE błędów: pierwsze nocne `faults=` po prawdziwych zapisach albo S-08), #4 (okno ciszy odnawiane przez „To nie ja — usuń”: S-08 albo seria `newsletter_signup=accepted`), #5 (alarm pominiętej kopii dociera z reinstalacją przy wysyłce S-07) |
| S-08       | newsletter-delivery      | Wysyłka wydań do subskrybentów                          | done                  | Zarchiwizowany 2026-12-03 (`context/archive/2026-12-02-newsletter-delivery/`); osobny magazyn `data/newsletter-sends.db` (własny tor migracji, bez migracji `ai-digest.db`), polecenie `newsletter send` (sufit 50, przerwa 5 s, niepewny mail nigdy nie wysłany ponownie), jednoklikowy wypis `List-Unsubscribe`, jednostka `ai-digest-newsletter.service` uruchamiana przez przebieg piątkowy i wtorkowy po mailu właściciela (po reinstalacji `deploy/`; pierwsza wysyłka piątek 2026-12-04). Otwarte wiersze `[human]` 2.6 (stopka DESIGN-GAP 1, decyzje 3, 5, 6), 4.7 (wstęp maila o błędzie DESIGN-GAP 3, decyzje 1, 2), 4.8 (kopia ludzi H-221 przed pierwszą prawdziwą wysyłką do listy), 4.9 (pierwsza prawdziwa wysyłka: dziennik i skrzynka); nic nie blokuje innych etapów. Triggery z `follow-ups/review-fixes.md` tego archiwum: #1 (kopie `readBoundedBody`: edycja jednej z czterech tras), #2 (okno ciszy odnawiane przez „To nie ja — usuń”: seria `newsletter_signup=accepted` albo nowa migracja `newsletter-migrations`), #3 (flaky `action-skew.spec.ts:27`, issue #155: edycja `prompt-editor.tsx`/spec albo drugi ship z tym flaky), #4 (wyścig specyfikacji anon na wspólnym zlewie SMTP: nowa specyfikacja anon czytająca zlew albo pełny przebieg bez `CI=true`) |
| S-09       | tester-request-form      | Formularz „chcę testować” na stronie startowej          | done                  | Zarchiwizowany 2026-11-30 (`context/archive/2026-11-30-tester-request-form/`); publiczne drzwi `POST /api/tester-request` na wspólnym mechanizmie `public-form.ts`, mail na adres właściciela przez SMTP portalu, bez magazynu i bez migracji. Otwarte wiersze `[human]` 4.4–4.8 (teksty DESIGN-GAP 1–3, limit 5/60 min, wysyłka synchroniczna, usunięty `mailto:`) i 4.9 (pierwsze prawdziwe zgłoszenie na produkcji); nic nie blokuje innych etapów. Triggery z `follow-ups/review-fixes.md` tego archiwum: #1 (kopie `readBoundedBody`: S-08 albo edycja jednej z czterech tras), #2 (wspólne pomocniki dwóch drzwi publicznych: edycja `newsletter/door.ts` lub `tester/door.ts` albo trzeci formularz bez logowania) |
| S-10       | demo-account             | Konto demo: samodzielne wejście, podgląd, próbka wydania | done                  | Zarchiwizowany 2026-12-04 (`context/archive/2026-12-04-demo-account/`); trzecia rola `demo` (`src/core/portal/roles.ts`), osobny magazyn `data/demo.db` (własny tor `src/core/db/demo-migrations/` 0001, bez migracji `ai-digest.db`, poza kopią zapasową), publiczne drzwi `POST /api/demo/request`, próbka wydania, „Kontakty demo” na `/guests`, krok `demo-prune`. Drzwi wychodzą ZAMKNIĘTE (`PORTAL_DEMO` nieustawione w `portal.env`). Otwarte wiersze `[human]` 5.9 (teksty DESIGN-GAP 1–12 i decyzje `[human-review]` 2, 3, 4, 6, 7), 5.13 (dziennik pierwszej nocy z `demo-prune`), 5.14 (zgoda na kontakt, OQ6, potem `PORTAL_DEMO=1`, runbook § 16 „Konto demo”), 5.15 (kopia `demo.db`, D16); nic nie blokuje innych etapów. Triggery z `follow-ups/review-fixes.md` tego archiwum: #1 (S-03: trzecia rola `demo` w bramie ról, `role-guard-scan.test.ts` `VIEWER_PAGES`/`DEMO_ACTIONS`, przekierowaniach `gate.ts`, `chatForRole` i puli w `chat/guards.ts`), #2 (kopia `demo.db`: prośba właściciela albo kontakty warte trzymania ponad 12 miesięcy), #3 (kopie `readBoundedBody`: edycja jednej z czterech tras właściciela albo zmiana `public-form.ts` inna niż nowy `WindowKind`), #4 (`FIXED` w `src/lib/client-error.ts`: nowa trasa-strona albo edycja pliku), #5 (odczyt treści promptów w `settings-props.ts`: edycja tego pliku albo `src/core/settings/`), #6 (dowód dwóch procesów `consumeToken`: drugi udany consume albo zmiana trybu dziennika), #7 (`demo_sample=refused reason=config|file|compose` poza ERE `faults=`: uruchomienie drzwi, wiersz 5.14, albo edycja `PORTAL_ERROR_EREs`), #8 (obsługa błędu magazynu demo w operacjach właściciela: edycja `demo/operations.ts`, `demo/sample.ts` albo `guests-view.tsx`) |

## Open Roadmap Questions

1. **Inne odłożone elementy M-2** (archiwum digestów FR-004, aplikacja mobilna i analityka, krótszy format „Pomiń”, wybór częstotliwości przez subskrybenta): wchodzą do M-3, zostają odłożone czy wypadają? — Owner: właściciel. Block: roadmap-wide (nie blokuje żadnego etapu).
2. ~~**Próg bezpiecznika planu i rezerwa**~~ — rozstrzygnięte 2026-12-04: goście wstrzymani przy 40 % okna 5 h i 30 % okna 7 dni (wartości startowe, ustawiane w portalu).
3. **Tożsamość wydania, temat maila, wtorek po weekendzie.** — Owner: właściciel + plan. Block: S-06 (no).
4. **Sufit listy subskrybentów i przerwa między mailami.** — Owner: właściciel. Block: S-08 (no).
5. **Warunki subskrypcji dla rozmowy gości** nie zostały sprawdzone; stanowisko właściciela: hobbystyczne testy, nie biznes (2026-11-28). — Owner: właściciel. Block: no.
6. **Tekst zgody na kontakt w demo** (PRD v4 Open Questions 6). — Owner: właściciel. Block: S-10 (no).

## Parked

- **Płatności i rozliczenia** — Why parked: PRD v4 Non-Goals; test hobbystyczny.
- **Goście zmieniający źródła lub ustawienia** — Why parked: PRD v4 Non-Goals; jeden zestaw dla wszystkich.
- **Osobna usługa wysyłkowa** — Why parked: PRD v4 Non-Goals; dopiero gdy lista urośnie.
- **Samodzielna rejestracja gości** — Why parked: PRD v4 Non-Goals; tylko zaproszenie właściciela.
- **Archiwum digestów (FR-004), aplikacja mobilna i analityka** — Why parked: odłożone w M-2; decyzja w Open Roadmap Questions 1.

## Milestone History

(Tylko dopisywanie. Przenoszona dosłownie do każdej kolejnej roadmapy.)

- **M-1: Pierwszy automatyczny piątkowy digest** (`first-automatic-friday-digest`) — zamknięty 2026-11-12. Silnik fazy 1 działa na serwerze bez nadzoru: filmy i blogi, transkrypty przez pośrednika domowego, streszczenia z werdyktem, tygodniowy digest i e-mail, harmonogram dzienny i piątkowy z kontrolą; wszystkie F-01–F-03 i S-01–S-09 zrobione. Obserwacje pierwszego prawdziwego piątkowego wysłania (wiersze S-07 5.13, S-09 5.10) przypadają na 2026-11-20. Następny kamień milowy: faza 2 (aplikacja web) — otwierany po PRD fazy 2.
- **M-2: Portal właściciela** (`owner-portal`) — zamknięty 2026-11-28. Codzienna obsługa przeszła z terminala do portalu pod publicznym adresem: logowanie linkiem, pulpit przebiegów i źródeł, lista i strona materiału, rozmowa o materiale, podsumowanie dla zespołu, źródła, filtry/prompty/model, ręczny przebieg, adresy digestu i mail testowy; wszystkie F-01–F-02 i S-01–S-09 zrobione, piątkowy digest dalej przychodzi sam (W48 wysłany 2026-11-27). Po drodze: redesign Signal, alarmy kontroli, pomiar użycia, wybór automatyczny w digeście. Następny kamień milowy: M-3 z pomysłów `context/ideas/m3-scope.md`, otwierany po kształtowaniu i PRD.

## Done

(Pusta przy otwarciu kamienia milowego; wpisy dodaje `/10x-archive`.)

- **S-01: właściciel widzi wykorzystanie planu (okna 5 h i 7 dni): ostatni znany odczyt z każdego wywołania i jego wiek.** — Archived 2026-11-28 → `context/archive/2026-11-28-plan-usage-meter/`. Lesson: —.
- **S-02: właściciel zaprasza gościa adresem, wyłącza go i usuwa; gość aktywuje dostęp pierwszym linkiem, loguje się i przegląda listę i strony materiałów, a źródła, ustawienia, przebiegi i adresy zostają tylko dla właściciela.** — Archived 2026-11-28 → `context/archive/2026-11-28-guest-access/`. Lesson: —.
- **S-04: właściciel widzi na „Przeglądzie” tylko źródła z problemem (albo „wszystkie działają”) i link do „Źródeł”; po każdej akcji w portalu widać tylko wynik ostatniej, a sukces znika po ok. 5 s.** — Archived 2026-11-29 → `context/archive/2026-11-29-portal-feedback-overview/`. Lesson: —.
- **S-05: użytkownik rozmawia pod materiałem na całą szerokość, strona podąża za rosnącą odpowiedzią przy dole, transkrypt jest domyślnie zwinięty, a na górze jest skok „Rozmowa”.** — Archived 2026-11-29 → `context/archive/2026-11-29-item-chat-below/`. Lesson: —.
- **S-06: digest wychodzi sam we wtorek i w piątek o 05:00, każde wydanie zbiera pozycje od poprzedniego, każda pozycja trafia do dokładnie jednego wydania, a alarm „nie wyszło” działa dla każdego wydania.** — Archived 2026-11-29 → `context/archive/2026-11-29-two-weekly-editions/`. Lesson: —.
- **S-07: odwiedzający zapisuje się na stronie startowej, potwierdza zapis linkiem z maila i wypisuje się jednym linkiem; formularz ma ochronę przed botami i limit; właściciel widzi liczby potwierdzonych i oczekujących i usuwa konkretny adres.** — Archived 2026-11-29 → `context/archive/2026-11-29-newsletter-signup/`. Lesson: —.
- **S-09: odwiedzający wysyła ze strony startowej zgłoszenie „chcę testować”, które trafia na hello@ariom.cloud w stałym szablonie, z tą samą ochroną co zapis.** — Archived 2026-11-30 → `context/archive/2026-11-30-tester-request-form/`. Lesson: —.
- **S-08: subskrybent dostaje oba wydania osobnym torem po mailu właściciela, z sufitem listy i przerwami, a błąd wysyłki do listy nigdy nie blokuje maila właściciela ani alarmów.** — Archived 2026-12-03 → `context/archive/2026-12-02-newsletter-delivery/`. Lesson: —.
- **S-10: potencjalny klient sam wchodzi do demo linkiem na podany adres ze zgodą na kontakt, ogląda prawdziwy pulpit, materiały, źródła i ustawienia tylko do odczytu (bez adresów, kwot i treści promptów; funkcje niedostępne widoczne z dopiskiem „W demo tylko podgląd”) i dostaje próbkę ostatniego wydania na swój adres; właściciel widzi kontakty demo i licznik na „Przeglądzie”.** — Archived 2026-12-04 → `context/archive/2026-12-04-demo-account/`. Lesson: —.

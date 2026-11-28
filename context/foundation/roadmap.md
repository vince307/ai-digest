---
project: "AI Digest — faza 2 (aplikacja web)"
version: 1
status: draft
created: 2026-11-12
updated: 2026-11-28
prd_version: 2
main_goal: quality
top_blocker: time
milestone_id: owner-portal
milestone_seq: 2
milestone_status: done
---

# Roadmap: AI Digest — faza 2 (aplikacja web)

> Na podstawie `context/foundation/prd-v2.md` (v2) i sprawdzonego stanu kodu.
> Edytowana w miejscu; poprzedni kamień milowy jest w `## Milestone History` (pełna treść M-1 w historii git).
> Elementy są ułożone w kolejności zależności. Tabela „At a glance” jest indeksem.
> Foundation (`F-NN`) to minimalna praca przygotowawcza bez widocznego wyniku; slice (`S-NN`) to pionowy etap, który daje właścicielowi działającą funkcję.

## Milestone

**M-2: Portal właściciela** — Status: done

- **Intent:** Codzienna obsługa silnika przechodzi z terminala do portalu web pod publicznym adresem: logowanie, stan przebiegów, materiały, rozmowa „idź głębiej”, podsumowanie dla zespołu, źródła i ustawienia, ręczne przebiegi — a piątkowy digest dalej przychodzi sam.
- **Source materials:** `context/foundation/prd-v2.md` (v2)
- **Done when:** każdy element F-NN i S-NN poniżej ma status `done`.
- **Scope anchors:** FR-001–FR-003, FR-006, FR-008, FR-010–FR-016, US-01. FR-004 i FR-009 (nice-to-have) oraz wycofane FR-005 i FR-007 są w `## Parked`.

## Vision recap

Faza 1 dowiodła, że digest ma wartość; teraz opłaca się wygodna obsługa. Dziś właściciel zmienia źródła przez edycję pliku, PR i wdrożenie, sprawdza stan przez logowanie na serwer, a żeby pójść głębiej w materiał, ręcznie wkleja transkrypt do osobnego asystenta AI. Portal nad tym samym silnikiem i tą samą bazą ma to zastąpić, nie zabierając silnikowi pierwszeństwa: przebiegi z harmonogramu i nocne streszczanie są ważniejsze niż wszystko, co robi portal.

## North star

**S-02: Właściciel po zalogowaniu widzi stan ostatnich przebiegów i źródeł** — to pierwszy przyrost z PRD i historyjka US-01; dopiero ten etap dowodzi, że portal zastępuje logowanie na serwer i czytanie dziennika.

> „North star” (gwiazda przewodnia) oznacza tu najmniejszy kompletny etap, którego dostarczenie dowodzi głównej hipotezy zmiany. Umieszczamy go tak wcześnie, jak pozwalają zależności, bo reszta ma znaczenie tylko wtedy, gdy on działa.

## At a glance

| ID   | Change ID                   | Outcome (właściciel może …)                                                         | Prerequisites | PRD refs                         | Status   |
| ---- | --------------------------- | ----------------------------------------------------------------------------------- | ------------- | -------------------------------- | -------- |
| F-01 | portal-walking-skeleton     | (foundation) pusty portal działa na serwerze pod publicznym adresem z HTTPS, wdrażany tą samą bramką co silnik | —             | Constraints: środowisko, NFR: dostęp | done |
| F-02 | db-offsite-backup           | (foundation) baza ma regularną kopię poza serwerem ze sprawdzonym odtworzeniem      | —             | FR-016, NFR: kopia bazy          | done |
| S-01 | owner-login-link            | zalogować się linkiem z jednorazowym kodem; bez sesji widać tylko ekran logowania   | F-01          | FR-001, Access Control           | done     |
| S-02 | run-and-source-status       | zobaczyć stan ostatnich przebiegów, źródeł i tego, co czeka                         | S-01          | FR-002, US-01, FR-014, FR-015    | done |
| S-03 | item-browse-and-page        | przeglądać i filtrować materiały oraz otworzyć materiał ze streszczeniem i transkryptem | S-01          | FR-003, US-01                    | done |
| S-04 | item-chat                   | rozmawiać z asystentem AI o materiale i wracać do zapisanych wątków                 | S-03, F-02    | FR-006, FR-016                   | done     |
| S-05 | team-summary-share          | zamienić wątek w podsumowanie dla zespołu, poprawić je i wysłać mailem albo skopiować | S-04          | FR-008                           | done     |
| S-06 | portal-sources              | dodać i usunąć źródło formularzem; portal staje się źródłem prawdy o źródłach       | S-02, F-02    | FR-010, FR-014, FR-015, FR-016   | done     |
| S-07 | filters-prompts-model       | zmienić filtry, prompty i model, podejrzeć prompt na materiale i cofnąć zmianę      | S-06, S-03    | FR-011, FR-014                   | done |
| S-08 | manual-run-with-log         | uruchomić pobranie lub budowę digestu z portalu i zobaczyć log, nigdy równolegle z harmonogramem | S-02          | FR-012, FR-015                   | done |
| S-09 | digest-recipients-test-mail | ustawić adresy docelowe digestu i wysłać mail testowy                               | S-06          | FR-013, FR-014                   | done |

## Streams

Pomoc w czytaniu: grupuje elementy o wspólnym łańcuchu zależności. Kanoniczna kolejność jest w sekcjach poniżej.

| Stream | Theme                     | Chain                                  | Note                                                                                   |
| ------ | ------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------- |
| A      | Wejście i stan            | `F-01` → `S-01` → `S-02` → `S-08`      | Najpierw bezpieczne wejście pod publicznym adresem, potem pierwszy przyrost (tylko odczyt). |
| B      | Materiały i rozmowa       | `S-03` → `S-04` → `S-05`               | Dołącza do strumienia A w `S-01`; `S-04` czeka też na kopię bazy (`F-02`).             |
| C      | Konfiguracja w portalu    | `F-02` → `S-06` → `S-07` → `S-09`      | Pierwsze zapisy portalu idą dopiero po sprawdzonej kopii; dołącza do A w `S-02`.        |

## Baseline

Stan kodu na 2026-11-12, sprawdzony i potwierdzony przez właściciela. Foundations nie budują ponownie tego, co już istnieje.

- **Frontend:** partial — nieużywany szablon w `src/app/` (layout, strona startowa, style); projekt UI lokalnie w `designs/`.
- **Backend / API:** partial — operacje silnika w `src/core/` wywoływane z wiersza poleceń; portal nie ma jeszcze żadnych tras ani akcji.
- **Data:** present — jedna baza SQLite z migracjami 0001–0008 (`src/core/db/`); brak zapisu przebiegów (są tylko w dzienniku systemowym), brak tabel wątków i podsumowań; źródła i ustawienia żyją w pliku w repo.
- **Auth:** absent — brak logowania i sesji; dziś dostęp wynika z dostępu do serwera.
- **Deploy / infra:** partial — obraz silnika, automatyczne wdrożenie po zielonej bramce, timery dzienny/piątkowy/kontrolny; brak procesu web, publicznego adresu z HTTPS i kopii bazy poza serwerem.
- **Observability:** partial — linie `run:` w dzienniku, mail przy awarii przebiegu, piątkowa kontrola; nic dla portalu.

## Foundations

### F-01: Szkielet portalu na serwerze

- **Outcome:** (foundation) pusty portal (bez żadnych danych) działa na serwerze obok silnika pod publicznym adresem z HTTPS i jest wdrażany tą samą automatyczną drogą i bramką co silnik; bramka sprawdza też formatowanie, podatności zależności produkcyjnych i ma pierwszy test przeglądarkowy.
- **Change ID:** portal-walking-skeleton
- **PRD refs:** Constraints & Compatibility (serwer współdzielony, wdrożenie tą samą drogą), Wymagania jakościowe na granicy portalu
- **Unlocks:** S-01 (link logowania musi prowadzić do działającego adresu); ścieżka weryfikacji na produkcji dla każdego kolejnego slice'a
- **Prerequisites:** —
- **Parallel with:** F-02
- **Blockers:** —
- **Unknowns:**
  - Pod jakim adresem i jak portal wystawia się na współdzielonym serwerze, nie dotykając drugiego projektu (port, certyfikat, pamięć)? — Owner: właściciel. Block: no (decyzja w planie, z wywiadem).
- **Risk:** Pierwszy, bo przy celu „jakość” publiczny adres i wdrożenie nie mogą przyjść na końcu; ryzyko: portal zabiera zasoby drugiemu projektowi na serwerze — stąd limity od początku.
- **Status:** done

### F-02: Kopia bazy poza serwerem

- **Outcome:** (foundation) baza ma regularną kopię poza serwerem, a odtworzenie z kopii jest sprawdzone, zanim portal zacznie cokolwiek zapisywać.
- **Change ID:** db-offsite-backup
- **PRD refs:** FR-016, Wymagania jakościowe na granicy portalu (kopia bazy), Guardrails (baza przetrwa bez strat)
- **Unlocks:** S-04 i S-06 (pierwsze zapisy portalu: wątki rozmów i źródła)
- **Prerequisites:** —
- **Parallel with:** F-01, S-01, S-02, S-03
- **Blockers:** —
- **Unknowns:**
  - Gdzie leży kopia poza serwerem i jak często powstaje? — Owner: właściciel. Block: no (decyzja w planie).
- **Risk:** Wcześnie, bo PRD stawia kopię jako warunek pierwszego zapisu; ryzyko: kopia, której odtworzenia nikt nie sprawdził — stąd próba odtworzenia w zakresie.
- **Status:** done

## Slices

### S-01: Logowanie linkiem z jednorazowym kodem

- **Outcome:** Właściciel może zalogować się linkiem z jednorazowym, krótko ważnym kodem wysłanym na adres ustawiony na serwerze; niezalogowany na dowolnej stronie widzi tylko ekran logowania, a próby zgadywania nie dają dostępu.
- **Change ID:** owner-login-link
- **PRD refs:** FR-001, Access Control Changes, Wymagania jakościowe na granicy portalu
- **Prerequisites:** F-01
- **Parallel with:** F-02
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Przed jakąkolwiek treścią, bo portal jest publiczny, a przez niego widać wysyłkę maili i subskrypcję; ryzyko: link przechwycony lub użyty dwa razy — jednorazowość i krótka ważność w zakresie.
- **Status:** done

### S-02: Stan przebiegów i źródeł

- **Outcome:** Właściciel może zobaczyć stan ostatnich przebiegów (dzienny, piątkowy, kontrola) z wynikiem i błędami, stan każdego źródła oraz to, co czeka na transkrypt lub streszczenie — bez logowania na serwer.
- **Change ID:** run-and-source-status
- **PRD refs:** FR-002, US-01, FR-014, FR-015, Success Criteria (pierwszy przyrost)
- **Prerequisites:** S-01
- **Parallel with:** S-03, F-02
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Gwiazda przewodnia; silnik musi zacząć zapisywać przebiegi tam, gdzie portal je czyta, bez zmiany zachowania przebiegów z harmonogramu i z tolerancją poprzedniego obrazu przy cofnięciu wdrożenia.
- **Status:** done

### S-03: Lista i strona materiału

- **Outcome:** Właściciel może przeglądać i filtrować materiały (źródło, werdykt, tydzień, tekst) i otworzyć materiał: streszczenie z werdyktem, link do źródła, transkrypt.
- **Change ID:** item-browse-and-page
- **PRD refs:** FR-003, US-01, Success Criteria (pierwszy przyrost)
- **Prerequisites:** S-01
- **Parallel with:** S-02, F-02
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zamyka pierwszy przyrost i jest wejściem do rozmowy; ryzyko: czytanie bazy w czasie przebiegu z timera — odczyt nie może blokować silnika (strona < 1 s, czytelna na telefonie).
- **Status:** done

### S-04: Rozmowa o materiale

- **Outcome:** Właściciel może rozmawiać z asystentem AI o materiale (streszczenie i transkrypt w kontekście), widzi odpowiedź na bieżąco i może wrócić do zapisanych wątków; rozmowa ustępuje przebiegom z harmonogramu i zatrzymuje się z widocznym powodem przed wyczerpaniem limitu potrzebnego nocnemu streszczaniu.
- **Change ID:** item-chat
- **PRD refs:** FR-006, FR-016, Business Logic Changes (reguła pierwszeństwa), Guardrails (limit subskrypcji)
- **Prerequisites:** S-03, F-02
- **Parallel with:** S-06, S-08
- **Blockers:** —
- **Unknowns:**
  - Jak portal wie, że limit subskrypcji jest bliski wyczerpania, zanim rozmowa go zje? — Owner: zespół (badanie w planie). Block: no.
- **Risk:** Najbardziej nowe użycie (strumieniowanie, przerwanie, limit) i pierwszy zapis portalu do bazy; po kopii bazy, bo wątki to pierwsze dane, których silnik nie odtworzy.
- **Status:** done

### S-05: Podsumowanie dla zespołu

- **Outcome:** Właściciel może jednym przyciskiem zamienić wątek w podsumowanie dla zespołu, przejrzeć je i poprawić, a potem wysłać mailem na wybrane adresy albo skopiować (Markdown / format do komunikatora zespołu).
- **Change ID:** team-summary-share
- **PRD refs:** FR-008
- **Prerequisites:** S-04
- **Parallel with:** S-06, S-07, S-08, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Po rozmowie, bo z niej powstaje; ryzyko: maile z własnej skrzynki do innych adresów — kopiowanie jest w zakresie, żeby nie zależeć od wysyłki.
- **Status:** done

### S-06: Źródła w portalu

- **Outcome:** Właściciel może dodać i usunąć źródło (kanał lub blog) formularzem ze sprawdzeniem przy dodaniu; następny przebieg silnika go używa, portal jest jedynym źródłem prawdy o źródłach (obok komendy na serwerze), a wdrożenie nigdy ich nie nadpisuje.
- **Change ID:** portal-sources
- **PRD refs:** FR-010, FR-014, FR-015, FR-016, Constraints (jednorazowe przejście źródeł)
- **Prerequisites:** S-02, F-02
- **Parallel with:** S-04, S-05, S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zmienia, skąd silnik czyta konfigurację — jednorazowe przejście z pliku w repo musi zadziałać także dla przebiegu z timera bez portalu; po S-02, żeby od razu było widać stan nowego źródła.
- **Status:** done

### S-07: Filtry, prompty i model

- **Outcome:** Właściciel może zmienić filtry (długość, wiek), prompty streszczania i model; nowy prompt podgląda przed zapisem na wybranym materiale, a poprzednią wersję przywraca.
- **Change ID:** filters-prompts-model
- **PRD refs:** FR-011, FR-014
- **Prerequisites:** S-06, S-03
- **Parallel with:** S-05, S-08, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Po źródłach, bo korzysta z tego samego przejścia ustawień do bazy; zły prompt psuje cały tydzień — podgląd i cofnięcie są w zakresie, a podgląd podlega regule pierwszeństwa jak rozmowa.
- **Status:** done

### S-08: Ręczny przebieg z logiem

- **Outcome:** Właściciel może uruchomić z portalu pobranie lub budowę digestu i zobaczyć log; ręczny przebieg nigdy nie biegnie równolegle z przebiegiem z harmonogramu (czeka albo odmawia), a portal mówi dlaczego.
- **Change ID:** manual-run-with-log
- **PRD refs:** FR-012, FR-015, Business Logic Changes (reguła pierwszeństwa)
- **Prerequisites:** S-02
- **Parallel with:** S-03, S-04, S-05, S-06, S-07, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Po S-02, bo korzysta z zapisu przebiegów; ryzyko: kolizja z timerem — wzajemne wykluczenie jest warunkiem, nie dodatkiem.
- **Status:** done

### S-09: Adresy digestu i mail testowy

- **Outcome:** Właściciel może ustawić adres(y) docelowe digestu i wysłać mail testowy; adres, na który idzie link logowania, ustawia się wyłącznie na serwerze.
- **Change ID:** digest-recipients-test-mail
- **PRD refs:** FR-013, FR-014
- **Prerequisites:** S-06
- **Parallel with:** S-05, S-07, S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Ostatni, bo zależy od ustawień w bazie; ryzyko: błędna zmiana adresu wycina z portalu — adres logowania poza portalem.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID                   | Suggested issue title                                  | Ready for `/10x-plan` | Notes |
| ---------- | --------------------------- | ------------------------------------------------------ | --------------------- | ----- |
| F-01       | portal-walking-skeleton     | Uruchomić pusty portal na serwerze pod publicznym adresem | done                  | Zarchiwizowany 2026-11-12 (`context/archive/2026-11-12-portal-walking-skeleton/`); poprawki 2–6 z `health-check.md` w zakresie; test przeglądarkowy (`/10x-e2e-setup`) przeniesiony przed S-01. Portal działa publicznie dopiero po krokach właściciela z `deploy/README.md` § 16 (DNS, Caddy, UFW, reinstalacja `deploy/`, włączenie unitu) |
| F-02       | db-offsite-backup           | Kopia bazy poza serwerem ze sprawdzonym odtworzeniem   | done                  | Zarchiwizowany 2026-11-12 (`context/archive/2026-11-12-db-offsite-backup/`); kopia jest bezczynna, dopóki właściciel nie wykona kroków z `deploy/README.md` § 17 (reinstalacja `deploy/`, ACL Tailscale, urządzenie domowe i klucz, pierwsza kopia i pobranie, włączenie timerów, próba odtworzenia — wiersze [human] 5.8–5.15). S-04 i S-06 czekają na udaną próbę odtworzenia (wiersz 5.14). Follow-upy z `Trigger:` w `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` |
| S-01       | owner-login-link            | Logowanie linkiem z jednorazowym kodem                 | done                  | Zarchiwizowany 2026-11-13 (`context/archive/2026-11-13-owner-login-link/`). Portal ma własną bazę `portal.db` (ścieżka migracji 0001; baza silnika bez zmian). Logowanie działa na żywo dopiero po krokach właściciela z `deploy/README.md` § 16 (`portal.env` z `PORTAL_LOGIN_EMAIL`, reinstalacja `deploy/`, Caddy/UFW, włączenie unitu); otwarte wiersze [human] 3.8, 5.12–5.15 planu. Follow-upy z `Trigger:` w `context/archive/2026-11-13-owner-login-link/follow-ups/review-fixes.md` |
| S-02       | run-and-source-status       | Stan przebiegów i źródeł w portalu                     | done                  | Zarchiwizowany 2026-11-13 (`context/archive/2026-11-13-run-and-source-status/`). Pulpit `/` czyta `ai-digest.db` tylko do odczytu (baza silnika bez zmian, wersja 8) i nową, osobną bazę przebiegów `data/runs.db` (własna ścieżka migracji 0001, zapis przez `record-run` z wrappera; nie jest w kopii zapasowej). Pulpit pokazuje „niedostępne”, dopóki właściciel nie zreinstaluje `deploy/` (nowe montowanie portalu, zapis przebiegu we wrapperze; `deploy/README.md` § 15–16); otwarte wiersze [human] 4.9–4.11, 5.10, 5.11, 6.6 planu. Follow-upy z `Trigger:` w `context/archive/2026-11-13-run-and-source-status/follow-ups/review-fixes.md` |
| S-03       | item-browse-and-page        | Lista i strona materiału                               | done                  | Zarchiwizowany 2026-11-14 (`context/archive/2026-11-13-item-browse-and-page/`). Lista `/items` (filtry: źródło, werdykt z „Bez werdyktu”, tag, tydzień digestu, tekst w tytule i streszczeniu — bez transkryptów; 50 na stronę) i strona `/items/[id]` (streszczenie z werdyktem, link do źródła, transkrypt lub treść wpisu; 404 z `src/proxy.ts`). Czyta `ai-digest.db` tylko do odczytu przez `src/core/db/read-only.ts` (baza silnika bez zmian, wersja 8; bez migracji). Otwarte wiersze [human] 5.9–5.11 (pytania Q1–Q6 w `reviews/visual-review.md`: tekst luk projektowych razem z S-02 5.10, odstępstwa, pomiar < 1 s po wdrożeniu) i 6.7 (`/10x-test-plan --refresh`). Follow-upy z `Trigger:` w `context/archive/2026-11-13-item-browse-and-page/follow-ups/review-fixes.md` |
| S-04       | item-chat                   | Rozmowa o materiale                                    | no                    | S-03 done (2026-11-14; strona `/items/[id]` jest miejscem na panel rozmowy). Nadal czeka na żywe kopie F-02: przed `/10x-plan` potwierdzić próbę odtworzenia (F-02 wiersz 5.14, `deploy/README.md` § 17); follow-up F-02 § 1 (`Trigger: S-04 or S-06 planning`) |
| S-05       | team-summary-share          | Podsumowanie wątku dla zespołu                         | no                    | Czeka na S-04 |
| S-06       | portal-sources              | Źródła zarządzane w portalu                            | no                    | S-02 done (2026-11-13; pulpit pokazuje stan każdego źródła). Nadal czeka na żywe kopie F-02: przed `/10x-plan` potwierdzić próbę odtworzenia (F-02 wiersz 5.14, `deploy/README.md` § 17); follow-up F-02 § 1 (`Trigger: S-04 or S-06 planning`) |
| S-07       | filters-prompts-model       | Filtry, prompty i model w portalu                      | no                    | S-03 done (2026-11-14); czeka na S-06 |
| S-08       | manual-run-with-log         | Ręczny przebieg z logiem                               | done                  | Zarchiwizowany 2026-11-17 (`context/archive/2026-11-14-manual-run-with-log/`). Sekcja „Ręczny przebieg” na pulpicie: pobranie albo budowa digestu z portalu przez kolejkę żądań `manual/requests` obsługiwaną przez `ai-digest-manual.path`, z logiem; przebieg z harmonogramu ma pierwszeństwo, portal mówi, czemu odmawia. Bez migracji. Po wdrożeniu reinstalacja `deploy/` i włączenie `ai-digest-manual.path` w jednym podejściu z restartem portalu (decyzja właściciela 2026-11-17, opcja 1; do tego czasu przyciski działają, ale nikt nie obsługuje kliknięcia). Otwarte wiersze [human] 2.8, 2.9, 5.6, 5.7, 5.9, 5.10. Follow-upy 1–9 z `Trigger:` w `context/archive/2026-11-14-manual-run-with-log/follow-ups/review-fixes.md` (5–6: żądanie bez obsługi blokuje sekcję; cichy `trigger-limit-hit`) |
| S-09       | digest-recipients-test-mail | Adresy digestu i mail testowy                          | done                  | Zarchiwizowany 2026-11-18 (`context/archive/2026-11-18-digest-recipients-test-mail/`). Karta „Adresy digestu” na `/settings`: lista adresów piątkowego digestu w `settings.db` (klucz, bez migracji) i mail testowy przez SMTP portalu (limit 5 na dzień warszawski); adres logowania tylko na serwerze; `MAIL_TO` zostaje dla alertów i jako zapas (błąd odczytu listy → wysyłka na `MAIL_TO` i alarm `recipients-store`). Po wdrożeniu reinstalacja `deploy/` (powody piątkowe, filtr `test_mail=`). Otwarte wiersze [human] 3.5, 3.6, 4.9–4.11 i [reviewer] 4.8 (CI przy wysyłce) |

## Open Roadmap Questions

1. **Czy alerty mailowe o awariach mają zostać bez zmian?** Nie zostały wskazane jako zachowanie chronione (FR-014–FR-016 ich nie obejmują). — Owner: właściciel. Block: no (dotyczy S-02 i S-08).
2. **Czy wycofane FR-005 (ponowna wysyłka / przekazanie digestu) i FR-007 (rozmowa przywołuje archiwum) mogą wrócić w fazie 2 jako nice-to-have, czy są poza zakresem?** — Owner: właściciel. Block: no.

## Parked

- **Archiwum digestów w portalu (FR-004)** — Why parked: nice-to-have w PRD; wchodzi tylko, jeśli starczy budżetu (główne ryzyko: czas).
- **Przegląd i ponowna wysyłka podsumowań (FR-009)** — Why parked: nice-to-have w PRD; kopiowanie zostaje w S-05.
- **Ponowna wysyłka / przekazanie digestu z portalu (FR-005)** — Why parked: wycofane w kształtowaniu; ponowna wysyłka tygodnia zostaje w wierszu poleceń. Open Roadmap Question 2.
- **Rozmowa przywołuje powiązane materiały z archiwum (FR-007)** — Why parked: wycofane w kształtowaniu; rozmowa skupia się na jednym materiale. Open Roadmap Question 2.
- **Inni użytkownicy i role** — Why parked: PRD Non-Goals; osobny etap po fazie 2.
- **Aplikacja mobilna i analityka** — Why parked: PRD Non-Goals; tylko przeglądarka, także na telefonie.

## Milestone History

(Tylko dopisywanie. Przenoszona dosłownie do każdej kolejnej roadmapy.)

- **M-1: Pierwszy automatyczny piątkowy digest** (`first-automatic-friday-digest`) — zamknięty 2026-11-12. Silnik fazy 1 działa na serwerze bez nadzoru: filmy i blogi, transkrypty przez pośrednika domowego, streszczenia z werdyktem, tygodniowy digest i e-mail, harmonogram dzienny i piątkowy z kontrolą; wszystkie F-01–F-03 i S-01–S-09 zrobione. Obserwacje pierwszego prawdziwego piątkowego wysłania (wiersze S-07 5.13, S-09 5.10) przypadają na 2026-11-20. Następny kamień milowy: faza 2 (aplikacja web) — otwierany po PRD fazy 2.
- **M-2: Portal właściciela** (`owner-portal`) — zamknięty 2026-11-28. Codzienna obsługa przeszła z terminala do portalu pod publicznym adresem: logowanie linkiem, pulpit przebiegów i źródeł, lista i strona materiału, rozmowa o materiale, podsumowanie dla zespołu, źródła, filtry/prompty/model, ręczny przebieg, adresy digestu i mail testowy; wszystkie F-01–F-02 i S-01–S-09 zrobione, piątkowy digest dalej przychodzi sam (W48 wysłany 2026-11-27). Po drodze: redesign Signal, alarmy kontroli, pomiar użycia, wybór automatyczny w digeście. Następny kamień milowy: M-3 z pomysłów `context/ideas/m3-scope.md`, otwierany po kształtowaniu i PRD.

## Done

(Pusta przy otwarciu kamienia milowego; wpisy dodaje `/10x-archive`.)

- **F-01: (foundation) pusty portal (bez żadnych danych) działa na serwerze obok silnika pod publicznym adresem z HTTPS i jest wdrażany tą samą automatyczną drogą i bramką co silnik; bramka sprawdza też formatowanie, podatności zależności produkcyjnych i ma pierwszy test przeglądarkowy.** — Archived 2026-11-12 → `context/archive/2026-11-12-portal-walking-skeleton/`. Lesson: —. Uwaga: test przeglądarkowy z Outcome nie wszedł do F-01 (E2E=off), przeniesiony przed S-01.
- **F-02: (foundation) baza ma regularną kopię poza serwerem, a odtworzenie z kopii jest sprawdzone, zanim portal zacznie cokolwiek zapisywać.** — Archived 2026-11-12 → `context/archive/2026-11-12-db-offsite-backup/`. Lesson: —.
- **S-01: Właściciel może zalogować się linkiem z jednorazowym, krótko ważnym kodem wysłanym na adres ustawiony na serwerze; niezalogowany na dowolnej stronie widzi tylko ekran logowania, a próby zgadywania nie dają dostępu.** — Archived 2026-11-13 → `context/archive/2026-11-13-owner-login-link/`. Lesson: —.
- **S-02: Właściciel może zobaczyć stan ostatnich przebiegów (dzienny, piątkowy, kontrola) z wynikiem i błędami, stan każdego źródła oraz to, co czeka na transkrypt lub streszczenie — bez logowania na serwer.** — Archived 2026-11-13 → `context/archive/2026-11-13-run-and-source-status/`. Lesson: —.
- **S-03: Właściciel może przeglądać i filtrować materiały (źródło, werdykt, tydzień, tekst) i otworzyć materiał: streszczenie z werdyktem, link do źródła, transkrypt.** — Archived 2026-11-14 → `context/archive/2026-11-13-item-browse-and-page/`. Lesson: —.
- **S-04: Właściciel może rozmawiać z asystentem AI o materiale (streszczenie i transkrypt w kontekście), widzi odpowiedź na bieżąco i może wrócić do zapisanych wątków; rozmowa ustępuje przebiegom z harmonogramu i zatrzymuje się z widocznym powodem przed wyczerpaniem limitu potrzebnego nocnemu streszczaniu.** — Archived 2026-11-16 → `context/archive/2026-11-15-item-chat/`. Lesson: —.
- **S-06: Właściciel może dodać i usunąć źródło (kanał lub blog) formularzem ze sprawdzeniem przy dodaniu; następny przebieg silnika go używa, portal jest jedynym źródłem prawdy o źródłach (obok komendy na serwerze), a wdrożenie nigdy ich nie nadpisuje.** — Archived 2026-11-16 → `context/archive/2026-11-16-portal-sources/`. Lesson: —.
- **S-05: Właściciel może jednym przyciskiem zamienić wątek w podsumowanie dla zespołu, przejrzeć je i poprawić, a potem wysłać mailem na wybrane adresy albo skopiować (Markdown / format do komunikatora zespołu).** — Archived 2026-11-16 → `context/archive/2026-11-16-team-summary-share/`. Lesson: —.
- **S-07: Właściciel może zmienić filtry (długość, wiek), prompty streszczania i model; nowy prompt podgląda przed zapisem na wybranym materiale, a poprzednią wersję przywraca.** — Archived 2026-11-17 → `context/archive/2026-11-17-filters-prompts-model/`. Lesson: —.
- **S-08: Właściciel może uruchomić z portalu pobranie lub budowę digestu i zobaczyć log; ręczny przebieg nigdy nie biegnie równolegle z przebiegiem z harmonogramu (czeka albo odmawia), a portal mówi dlaczego.** — Archived 2026-11-17 → `context/archive/2026-11-14-manual-run-with-log/`. Lesson: —.
- **S-09: Właściciel może ustawić adres(y) docelowe digestu i wysłać mail testowy; adres, na który idzie link logowania, ustawia się wyłącznie na serwerze.** — Archived 2026-11-18 → `context/archive/2026-11-18-digest-recipients-test-mail/`. Lesson: —.

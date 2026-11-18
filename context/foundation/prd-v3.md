---
project: "AI Digest — faza 2 (aplikacja web)"
version: 3
status: draft
created: 2026-11-18
context_type: brownfield
product_type: [cli, web-app]
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  delivery_weeks: 6
  hard_deadline: null
  after_hours_only: true
---

# PRD: AI Digest — faza 2 (aplikacja web)

## Current System Overview

- Cel: osobisty tygodniowy digest nowych filmów (YouTube) i wpisów (blogi) od wybranych twórców AI / dev-tooling, streszczonych po polsku z werdyktem watch/skim/skip.
- Architektura: silnik CLI (TypeScript/Node, pnpm) uruchamiany w kontenerze na VPS z timerów systemd: dzienny przebieg (fetch → transcripts → summarise), piątkowy digest (build-digest → send), piątkowa kontrola i alert mailowy przy awarii.
- Źródła: kanały YouTube i blogi z `sources.yaml`; streszczenia przez Claude Agent SDK na subskrypcji właściciela.
- Dane: jedna baza SQLite (migracje 0001–0008: materiały, transkrypty, streszczenia, digesty, teksty wpisów, stan źródeł).
- Wynik: tygodniowy digest Markdown wysyłany mailem do jednego adresu.
- Użytkownicy: jeden — właściciel. Cała obsługa (źródła, ustawienia, podgląd stanu, ręczne przebiegi) odbywa się z terminala: edycja pliku + PR + deploy, `ssh ad-ops`, journalctl, skrypty.
- Szkielet Next.js istnieje w `src/app/`, nieużywany.

## Problem Statement & Motivation

Faza 1 udowodniła, że digest ma wartość; teraz opłaca się wygodna obsługa. Portal web nad tym samym silnikiem i tą samą bazą jest dużo przyjemniejszy w obsłudze niż terminal i daje drogę do otwarcia go później dla innych użytkowników.

Co dziś uwiera właściciela (2026-11-12) i jak radzi sobie dziś:
- zmiana źródeł i ustawień wymaga edycji pliku, PR i wdrożenia albo logowania na serwer;
- nie widać, co się dzieje (stan przebiegów, błędy, co czeka) bez logowania na serwer i czytania dziennika;
- nie da się pójść głębiej w materiał — trzeba ręcznie wklejać transkrypt do osobnego asystenta AI;
- dobry materiał trzeba ręcznie opisać i wysłać zespołowi.

Najważniejsze w fazie 2 (wybór właściciela): rozmowa „idź głębiej” o materiale, podsumowanie wysłane do zespołu, zarządzanie źródłami i ustawieniami, widok stanu przebiegów.

Dlaczego teraz: najpierw musiał działać silnik.

## User & Persona

- Właściciel — jedyny obecny użytkownik, który czyta digest i obsługuje silnik z terminala. Zmienia się jego codzienna obsługa: z terminala do portalu.
- Inni użytkownicy: nie w fazie 2. Faza 2 jest dla jednej osoby, ale bez decyzji zamykających drogę do kolejnych użytkowników; otwarcie dla innych to osobny etap.

## Success Criteria

### Primary

Pierwszy przyrost — najmniejszy dowód, że portal działa i jest przyjemniejszy niż terminal:
1. Właściciel loguje się do portalu.
2. Widzi stan ostatnich przebiegów i źródeł.
3. Przegląda materiały i otwiera ich streszczenia.

Tylko odczyt; zastępuje podgląd stanu przez logowanie na serwer. Kolejne przyrosty fazy 2: rozmowa „idź głębiej”, podsumowanie dla zespołu, źródła i ustawienia.

### Secondary

- Przez tydzień normalnego użycia właściciel nie loguje się na serwer ani nie edytuje pliku źródeł do codziennej obsługi.

### Guardrails

- Piątkowy digest nadal przychodzi sam; silnik biega z harmonogramu bez portalu.
- Portal nie zjada limitu subskrypcji modelu, od którego zależy nocne streszczanie.
- Nikt obcy nie dostaje się do portalu (a przez niego do wysyłki maili i subskrypcji).
- Baza i jej dane przetrwają bez strat.

## User Stories

### US-01: Stan i materiały bez terminala

- **Given** właściciel jest zalogowany do portalu, a silnik wykonał przebiegi z harmonogramu
- **When** otwiera portal, a potem listę materiałów i jeden materiał
- **Then** widzi wynik ostatnich przebiegów i stan źródeł, a dla materiału jego streszczenie z werdyktem, link do źródła i transkrypt — bez logowania na serwer

Wcześniej: ten sam obraz wymagał logowania na serwer, czytania dziennika i maila z digestem.

## Scope of Change

### Dostęp

- FR-001: [new] Właściciel może zalogować się linkiem z jednorazowym kodem wysłanym na jego adres; cały portal jest za logowaniem, z jednym wyjątkiem: niezalogowany, który otwiera stronę główną, widzi statyczną wizytówkę bez żadnych danych (decyzja właściciela 2026-11-16). Priority: must-have
  > Socrates: Kontrargument: „hasło pod publicznym adresem to cel ataków” (zgadnięte hasło = dostęp do SMTP i subskrypcji). Rozstrzygnięcie: model zmieniony z hasła na link z jednorazowym kodem na mail właściciela.

### Stan i archiwum

- FR-002: [new] Właściciel może zobaczyć stan ostatnich przebiegów (dzienny, piątkowy, kontrola) z wynikiem i błędami oraz stan każdego źródła i to, co czeka na transkrypt lub streszczenie. Priority: must-have
  > Socrates: Kontrargument: „alert mailem już to mówi”. Rozstrzygnięcie: zostaje — alert mówi tylko o awarii, portal pokazuje, co się dzieje (ból „nie wiem, co się dzieje”).
- FR-003: [new] Właściciel może przeglądać i filtrować materiały (źródło, werdykt, tydzień, tekst) i otworzyć materiał: streszczenie, link do źródła, transkrypt. Priority: must-have
  > Socrates: Kontrargument: „digest w mailu wystarcza”. Rozstrzygnięcie: zostaje — strona materiału jest wejściem do rozmowy (FR-006) i podsumowania (FR-008).
- FR-004: [new] Właściciel może przeglądać archiwum digestów (tydzień, data wysyłki) i otworzyć podgląd digestu. Priority: nice-to-have
  > Socrates: Kontrargument: „archiwum jest w skrzynce”. Rozstrzygnięcie: obniżone do nice-to-have.

### Idź głębiej i podziel się

- FR-006: [new] Właściciel może rozmawiać z asystentem AI o materiale (streszczenie i transkrypt w kontekście); wątki są zapisane i można do nich wrócić. Priority: must-have
  > Socrates: Kontrargument: „zjada limit subskrypcji” (od którego zależy nocne streszczanie). Rozstrzygnięcie: zostaje; dochodzi guardrail — rozmowa nie może zablokować nocnego streszczania (mechanizm po PRD).
- FR-008: [new] Właściciel może jednym przyciskiem zamienić wątek w podsumowanie dla zespołu, przejrzeć i poprawić je, a potem wysłać mailem na wybrane adresy albo skopiować (Markdown / format do komunikatora zespołu). Priority: must-have
  > Socrates: Kontrargument: „maile z mojego SMTP do innych” (spam, niemile widziane). Rozstrzygnięcie: wysyłka mailem zostaje, a podsumowanie da się też skopiować, żeby nie zależeć od wysyłki.
- FR-009: [new] Właściciel może przeglądać wysłane podsumowania, wysłać je ponownie i skopiować. Priority: nice-to-have
  > Socrates: Kontrargument: „wysłane i tak są w skrzynce”. Rozstrzygnięcie: obniżone do nice-to-have; kopiowanie zostaje w FR-008.

### Obsługa

- FR-010: [modified] Właściciel może dodać i usunąć źródło (kanał lub blog) formularzem, ze sprawdzeniem źródła przy dodaniu; następny przebieg silnika go używa. Było: edycja pliku w repo + wdrożenie albo komenda na serwerze. Priority: must-have
  > Socrates: Kontrargument: „dwa źródła prawdy” (portal vs plik w repo). Rozstrzygnięcie: po przejściu portal jest jedynym źródłem prawdy o źródłach (obok komendy na serwerze); plik w repo przestaje być konfiguracją produkcji, a wdrożenie nigdy nie nadpisuje źródeł.
- FR-011: [modified] Właściciel może zmienić filtry (długość, wiek), prompty streszczania i model; nowy prompt można przed zapisem podejrzeć na wybranym materiale, a poprzednią wersję przywrócić. Było: edycja w repo + wdrożenie. Priority: must-have
  > Socrates: Kontrargument: „zły prompt psuje cały tydzień”. Rozstrzygnięcie: zostaje, z podglądem na materiale i cofnięciem do poprzedniej wersji.
- FR-012: [new] Właściciel może uruchomić pobranie lub budowę digestu z portalu i zobaczyć log; ręczny przebieg nigdy nie biegnie równolegle z przebiegiem z harmonogramu (czeka albo odmawia, a portal mówi dlaczego). Priority: must-have
  > Socrates: Kontrargument: „kolizja z przebiegiem z timera”. Rozstrzygnięcie: zostaje; nigdy równolegle.
- FR-013: [modified] Właściciel może ustawić adres(y) docelowe digestu i wysłać mail testowy; adres, na który idzie link logowania, ustawia się wyłącznie na serwerze, nie w portalu. Było: zmienne na serwerze. Priority: must-have
  > Socrates: Kontrargument: „logowanie zależy od tego adresu” (błędna zmiana wycina z portalu). Rozstrzygnięcie: adres logowania poza portalem.

### Zachowane

- FR-014: [preserved] Piątkowy digest jest budowany i wysyłany sam z harmonogramu, bez portalu; ustawienia zmienione w portalu silnik czyta przy każdym przebiegu, także gdy portal nie działa. Priority: must-have
  > Socrates: Kontrargument: „ustawienia z portalu muszą dotrzeć do silnika”. Rozstrzygnięcie: silnik czyta ustawienia bez udziału portalu.
- FR-015: [preserved] Wszystkie komendy wiersza poleceń i wejście operacyjne na serwerze działają równolegle z portalem; portal wywołuje te same operacje silnika co wiersz poleceń (jedna ścieżka, dwa wejścia), a wiersz poleceń zostaje wejściem awaryjnym. Priority: must-have
  > Socrates: Kontrargument: „dwa wejścia = utrzymanie dwóch ścieżek”. Rozstrzygnięcie: portal używa tych samych operacji, nie ich kopii.
- FR-016: [preserved] Istniejące materiały, streszczenia i digesty przetrwają każdą zmianę bazy. Priority: must-have
  > Socrates: Kontrargument: „bez kopii zapasowej to tylko obietnica”. Rozstrzygnięcie: zostaje; dochodzi wymaganie regularnej kopii poza serwerem ze sprawdzonym odtworzeniem, zanim portal zacznie zapisywać wątki i podsumowania.

### Wycofane w kształtowaniu (nie wchodzą do fazy 2)

- FR-005 (ponowna wysyłka / przekazanie digestu z portalu) — Socrates: „forward robię w skrzynce”; ponowna wysyłka tygodnia zostaje w wierszu poleceń. Zob. Open Questions 2.
- FR-007 (rozmowa przywołuje powiązane materiały z archiwum) — Socrates: „bez dobrego wyszukiwania przywoła śmieci”; rozmowa skupia się na jednym materiale. Zob. Open Questions 2.

## Constraints & Compatibility

### Zachowane zachowanie

- Piątkowy digest i dzienne przebiegi działają z harmonogramu bez portalu (FR-014); komendy wiersza poleceń i wejście operacyjne działają równolegle (FR-015); istniejące dane przetrwają (FR-016).
- Alerty o awariach nie zostały wskazane jako zachowanie chronione — # TODO: czy alerty mają zostać bez zmian — see Open Questions

### Kompatybilność danych

- Zmiany bazy tylko do przodu: nie psują działającego silnika ani starszej wersji przy wycofaniu wdrożenia.
- Źródła przechodzą z pliku w repo do portalu jednorazowo; po przejściu wdrożenie nigdy ich nie nadpisuje (FR-010).

### Istniejące integracje i środowisko

- Serwer jest współdzielony z innym projektem właściciela: portal nie zabiera mu pamięci, CPU, portów ani nie dotyka jego konfiguracji.
- Rozmowa działa na tej samej subskrypcji modelu co silnik, nigdy na płatnym kluczu.
- Portal wdraża się tą samą automatyczną drogą i za tą samą bramką jakości co silnik, bez ręcznych kroków przy każdym wdrożeniu.

### Wymagania jakościowe na granicy portalu

- Bez zalogowania portal nie ujawnia żadnej treści ani stanu; link logowania jest jednorazowy i krótko ważny; próby zgadywania nie dają dostępu.
- Strony stanu i materiałów otwierają się dla właściciela w czasie < 1 s; odpowiedź w rozmowie pojawia się na bieżąco, nie dopiero po całości.
- Odczyt (stan, materiały, rozmowa) jest wygodny na telefonie.
- Baza ma regularną kopię poza serwerem, a odtworzenie z kopii jest sprawdzone, zanim portal zacznie zapisywać wątki i podsumowania.

## Business Logic Changes

Przebiegi silnika mają pierwszeństwo przed portalem: rozmowa i ręczne przebiegi ustępują przebiegom z harmonogramu i nigdy nie wyczerpują limitu modelu potrzebnego nocnemu streszczaniu.

Obecna reguła zostaje bez zmian: każdy materiał dostaje ocenę watch/skim/skip i trafia do dokładnie jednego tygodniowego digestu. Zmiana dokłada regułę pierwszeństwa: gdy przebieg z harmonogramu biegnie, ręczny przebieg czeka albo odmawia z widocznym powodem (FR-012); gdy limit modelu jest bliski wyczerpania, rozmowa jest wstrzymywana przed nocnym streszczaniem, nie odwrotnie (FR-006). Samo ostrzeżenie o zbliżaniu się do limitu nigdy nie wstrzymuje rozmowy; wstrzymuje ją dopiero odmowa z powodu wyczerpanego limitu (decyzja właściciela 2026-11-18). Właściciel widzi w portalu, dlaczego akcja nie ruszyła.

## Access Control Changes

- Było: brak dostępu web; silnik obsługiwany przez logowanie na serwer w sieci prywatnej (zostaje jako wejście awaryjne).
- Dochodzi: portal pod publicznym adresem, wszystko za logowaniem; jedyny wyjątek to statyczna wizytówka bez danych na stronie głównej dla niezalogowanego (decyzja właściciela 2026-11-16).
- Jedno konto: logowanie linkiem z jednorazowym kodem wysłanym na adres właściciela (bez hasła do zgadnięcia); bez rejestracji. Adres logowania ustawiany tylko na serwerze (FR-013).
- Bez ról: jeden użytkownik. Rozróżnienie ról dojdzie razem z otwarciem dla innych użytkowników (osobny etap).
- Niezalogowany, który wejdzie na dowolną inną stronę portalu, widzi tylko ekran logowania; strona główna pokazuje mu tylko wizytówkę, bez treści i stanu.

## Non-Goals

- Inni użytkownicy i role: brak kont dla zespołu, publicznych stron podsumowań i subskrypcji digestu przez innych — osobny etap po fazie 2.
- Aplikacja mobilna i analityka: tylko przeglądarka (także na telefonie); bez statystyk użycia.
- Wymagania nice-to-have (FR-004, FR-009) nie są obietnicą fazy 2; wchodzą tylko, jeśli starczy budżetu.

## Open Questions

1. **Czy alerty mailowe o awariach mają zostać bez zmian?** Nie zostały wskazane jako zachowanie chronione (FR-014–FR-016 ich nie obejmują). — Owner: właściciel. Block: no.
2. **Czy wycofane FR-005 (ponowna wysyłka / przekazanie digestu) i FR-007 (rozmowa przywołuje archiwum) mogą wrócić w fazie 2 jako nice-to-have, czy są Non-Goals?** — Owner: właściciel. Block: no.

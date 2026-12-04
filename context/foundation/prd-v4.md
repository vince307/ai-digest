---
project: "AI Digest — M-3 (otwarcie na ludzi z zewnątrz)"
version: 4
status: draft
created: 2026-11-28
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

# PRD: AI Digest — M-3 (otwarcie na ludzi z zewnątrz)

## Current System Overview

- Silnik w wierszu poleceń (TypeScript/Node, SQLite) na VPS: pobiera nowe filmy i wpisy, transkrypty, streszczenia z oceną watch/skim/skip (Claude Agent SDK na subskrypcji właściciela), buduje tygodniowy digest i wysyła go mailem w piątek o 05:00; przebiegi dzienne i kontrola z alarmami mailowymi; kopia bazy na urządzeniu domowym.
- Portal właściciela (Next.js) pod publicznym adresem nad tym samym silnikiem i bazą: logowanie linkiem z jednorazowym kodem, pulpit „Przegląd”, lista i strona materiału, rozmowa o materiale, podsumowanie dla zespołu, źródła, ustawienia (filtry, prompty, model, pula czatu, adresy digestu), ręczny przebieg, pomiar użycia; niezalogowany widzi statyczną stronę startową z wyłączonym polem newslettera i linkiem mailowym „napisz w sprawie testów”.
- Użytkownicy: jeden — właściciel. Digest trafia na listę adresów zapisaną przez właściciela.
- Kamienie milowe M-1 (silnik) i M-2 (portal) zamknięte; PRD fazy 2: `prd-v3.md`.

## Problem Statement & Motivation

Delta: z narzędzia jednej osoby do małej, zaproszonej publiczności. Dziś tylko właściciel czyta digest i rozmawia z asystentem. Żeby przetestować produkt z innymi, trzeba (1) wpuścić zaproszonych gości do materiałów, rozmowy i podsumowań bez dostępu do źródeł i ustawień właściciela, tak żeby ich użycie nie zjadło planu potrzebnego nocnemu silnikowi i właścicielowi, (2) pozwolić każdemu zapisać się na digest ze strony startowej i (3) wysyłać digest dwa razy w tygodniu, bo piątkowy mail rośnie z każdym źródłem (właściciel 2026-11-26: „z czasem piątkowy mail i tak urośnie … trzeba to podzielić na dwa”). Niewygodne miejsca portalu z codziennego użycia (pomysły M3-01, M3-02, M3-04) są poprawiane po drodze, bo goście zobaczą te same widoki.

Właściciel o czacie gości (2026-11-28): „na tą chwilę działa to na mojej subskrypcji, nie jest to biznes ani sposób zarabiania, tylko testowanie aplikacji hobbistycznej”.

## User & Persona

- **Właściciel** (główny, bez zmian): prowadzi silnik, zaprasza gości, widzi wszystko. Jego dotychczasowe funkcje działają jak dziś (FR-029).
- **Gość** (nowy): jeden z 8–10 zaproszonych testerów; czyta materiały, rozmawia o nich, tworzy podsumowanie; nigdy nie widzi źródeł, ustawień, ręcznego przebiegu, adresów digestu ani pulpitu przebiegów.
- **Subskrybent** (nowy): każdy, kto zapisał się na stronie startowej; dostaje oba wydania digestu mailem; nie ma konta w portalu.

## Success Criteria

### Primary

- Przez dwa tygodnie co najmniej 3 zaproszonych gości korzysta z rozmowy, a ani nocny silnik, ani rozmowa właściciela ani razu nie trafiają na limit planu.

### Secondary

- Kilka osób zapisuje się na stronie startowej i przez dwa tygodnie dostaje oba wydania bez pracy właściciela.

### Guardrails

- Każde wydanie (wtorek, piątek) wychodzi z harmonogramu bez portalu; niewysłane wydanie podnosi alarm jak dziś.
- Gość nigdy nie widzi źródeł, ustawień, przebiegów, adresów ani wątków innych osób.
- Adres subskrybenta lub gościa nigdy nie trafia do dziennika ani do maila innej osoby; wypis zawsze działa.
- Nocny silnik i rozmowa właściciela zawsze mają rezerwę: goście są wstrzymywani wcześniej niż właściciel.

## User Stories

### US-02: Gość rozmawia o materiale w swojej puli
- **Given** właściciel zaprosił gościa adresem, a gość ma niewykorzystany limit dzienny i tygodniowy
- **When** gość loguje się linkiem, otwiera materiał i zadaje pytanie
- **Then** widzi odpowiedź na bieżąco pod materiałem, wątek jest tylko jego, a gdy jego limit albo wspólny bezpiecznik planu się wyczerpie, widzi powód i czas wznowienia, podczas gdy właściciel nadal rozmawia

Wcześniej: rozmawiać mógł tylko właściciel, okno rozmowy było w bocznej kolumnie.

### US-03: Odwiedzający zapisuje się na digest
- **Given** odwiedzający jest na stronie startowej bez logowania
- **When** wpisuje adres w polu newslettera i potwierdza zapis linkiem z maila
- **Then** dostaje najbliższe wydanie (wtorek albo piątek) i każde kolejne, a link wypisu w każdym mailu kończy wysyłkę

Wcześniej: pole newslettera było wyłączone z dopiskiem „wkrótce”.

### US-04: Potencjalny klient ogląda AI Digest od środka
- **Given** odwiedzający jest na stronie startowej bez logowania i chce ocenić usługę
- **When** wybiera „Wypróbuj demo”, podaje adres, zaznacza zgodę na kontakt i loguje się linkiem z maila
- **Then** widzi prawdziwy pulpit, materiały, źródła i ustawienia tylko do odczytu (funkcje niedostępne są widoczne z dopiskiem „W demo tylko podgląd”) i może jednym przyciskiem dostać ostatnie wydanie na swój potwierdzony adres

Wcześniej: do środka portalu wchodził tylko właściciel i zaproszony gość; nie było samodzielnego wejścia.

## Scope of Change

### Wygoda portalu
- FR-017: [modified] Właściciel widzi na „Przeglądzie” tylko źródła z problemem (albo „wszystkie działają”) i link do pełnej listy na „Źródłach”; sekcja nie rośnie z liczbą źródeł i nie zostawia pustego obszaru obok. Było: wszystkie źródła w prawej kolumnie, pusty obszar pod krótszą lewą. Priority: must-have
  > Socrates: Rozważony kontrargument: „pełna lista jest już w /sources”. Rozstrzygnięcie: zmienione — „Przegląd” pokazuje tylko źródła z problemem i link (właściciel 2026-11-28).
- FR-018: [modified] Użytkownik portalu widzi po akcji tylko wynik ostatniej akcji: nowa akcja od razu zastępuje stary komunikat, sukces znika po ok. 5 s i jest od razu ogłaszany czytnikowi ekranu, błąd zostaje; jedna zasada w całym portalu. Było: komunikat sukcesu zostawał do następnego wysłania tego samego formularza, także po innej akcji. Priority: must-have
  > Socrates: Rozważony kontrargument: „znikający sukces można przegapić”. Rozstrzygnięcie: zostaje z ok. 5 s i natychmiastowym ogłoszeniem dla czytnika ekranu; błędy zostają.
- FR-019: [modified] Użytkownik portalu rozmawia o materiale w oknie pod materiałem na całą szerokość; strona podąża za rosnącą odpowiedzią, dopóki użytkownik jest przy dole; transkrypt jest domyślnie zwinięty, a na górze strony jest skok „Rozmowa”. Było: na szerokim ekranie rozmowa w bocznej kolumnie, bez podążania za odpowiedzią. Priority: must-have
  > Socrates: Rozważony kontrargument: „długi materiał odsuwa rozmowę”. Rozstrzygnięcie: transkrypt domyślnie zwinięty i skok do rozmowy na górze.

### Dwa wydania
- FR-020: [modified] Digest wychodzi sam we wtorek i w piątek o 05:00; każde wydanie zbiera pozycje od poprzedniego wydania, a alarm „nie wyszło” działa dla każdego wydania. Było: jeden tygodniowy digest w piątek. Priority: must-have
  > Socrates: Rozważony kontrargument: „dwa maile to dwa razy więcej spamu”. Rozstrzygnięcie: zostaje — każde wydanie jest mniej więcej o połowę krótsze; wypis jednym linkiem dla tych, którym to za dużo; subskrybenci dostają oba.

### Goście
- FR-021: [new] Właściciel może zaprosić gościa adresem e-mail, wyłączyć go i usunąć; zaproszenie wygasa po kilku dniach, gość aktywuje dostęp pierwszym linkiem, właściciel widzi, kto kiedy się logował, a linki logowania mają limit na osobę. Priority: must-have
  > Socrates: Rozważony kontrargument: „logowanie linkiem do obcych skrzynek” (błędny adres daje dostęp komuś innemu; więcej maili ze skrzynki właściciela). Rozstrzygnięcie: zaproszenie wygasa, aktywacja pierwszym linkiem, widoczne logowania, limit linków na osobę.
- FR-022: [new] Gość może zalogować się linkiem, przeglądać materiały, rozmawiać o nich we własnych wątkach, a podsumowanie dla zespołu skopiować albo wysłać wyłącznie na własny adres. Priority: must-have
  > Socrates: Rozważony kontrargument: „wysyłka idzie z Twojego adresu”. Rozstrzygnięcie: zmienione — gość wysyła podsumowanie tylko na własny adres (i może je skopiować); żadnych maili do obcych ze skrzynki właściciela.
- FR-023: [new] Właściciel widzi wykorzystanie planu (okna 5 h i 7 dni): ostatni znany odczyt z każdego wywołania i jego wiek; zbyt stary odczyt jest traktowany ostrożnie (goście wstrzymani, gdy nie wiadomo). Priority: must-have
  > Socrates: Rozważony kontrargument: „pomiar może być nieprecyzyjny” (odczyt tylko przy wywołaniach; użycie właściciela poza aplikacją). Rozstrzygnięcie: zapamiętany ostatni odczyt z wiekiem; nieznany albo zbyt stary odczyt wstrzymuje gości.
- FR-024: [new] Czat gościa ma limit dzienny i tygodniowy na osobę; wszyscy goście są wstrzymywani, gdy wykorzystanie planu przekroczy próg, a właściciel i nocny silnik zachowują rezerwę; najpierw tydzień pomiaru z samym właścicielem, potem małe limity (np. 5 tur dziennie na gościa) ustawiane w portalu i podnoszone po danych. Priority: must-have
  > Socrates: Rozważony kontrargument: „progi wymyślone przed pomiarem”. Rozstrzygnięcie: najpierw tydzień pomiaru, ostrożny start, limity ustawiane w portalu.

### Strona startowa i lista
- FR-025: [new] Odwiedzający może zapisać się na digest z potwierdzeniem mailem i wypisać się jednym linkiem; subskrybent dostaje oba wydania; lista ma sufit (np. 50 osób), wysyłka do niej idzie po digeście właściciela z przerwami, a błąd wysyłki do listy nigdy nie blokuje maila właściciela ani alarmów. Priority: must-have
  > Socrates: Rozważony kontrargument: „wysyłka do wielu ze skrzynki właściciela” (limity skrzynki mogą zablokować digest i alarmy). Rozstrzygnięcie: sufit listy, osobny tor wysyłki po digeście właściciela; osobna usługa wysyłkowa dopiero później.
- FR-026: [new] Odwiedzający może wysłać zgłoszenie „chcę testować”; trafia ono na hello@ariom.cloud w stałym szablonie; formularz ma ochronę przed botami i limit zgłoszeń na godzinę, wspólny mechanizm z zapisem na newsletter. Było: zwykły link mailowy otwierający program pocztowy odwiedzającego. Priority: must-have
  > Socrates: Rozważony kontrargument: „publiczny formularz = spam”. Rozstrzygnięcie: ukryte pole na boty, limit na godzinę, stały szablon; ten sam mechanizm co zapis.
- FR-027: [modified] Stopka strony startowej mówi „ARIOM / 2026”. Było: „PROJEKT SIGNAL / 2026”. Priority: must-have
  > Socrates: Rozważony kontrargument: „za małe na M-3”. Rozstrzygnięcie: robione od razu jako osobna drobna poprawka przed M-3.
- FR-028: [new] Właściciel widzi liczbę potwierdzonych i oczekujących subskrybentów i usuwa konkretny adres, wpisując go (na prośbę osoby); portal nie pokazuje listy adresów. Priority: must-have
  > Socrates: Rozważony kontrargument: „pokazywanie adresów w portalu”. Rozstrzygnięcie: zmienione — liczby i usunięcie po wpisanym adresie; żadnej listy adresów na ekranie.

### Konto demo (dodane 2026-12-04, decyzje właściciela D1–D16)
- FR-030: [new] Odwiedzający może sam wejść do demo: podaje adres, zaznacza zgodę na kontakt i loguje się linkiem z maila; sesja demo trwa 7 dni, potem potrzebny jest nowy link; wejścia mają limit na osobę (3 linki na dobę) i globalny (10 linków na dobę), po którym odwiedzający widzi „Demo chwilowo pełne, spróbuj jutro”. Priority: must-have
  > Socrates: Rozważony kontrargument: „wspólny przycisk bez maila jest bez tarcia”. Rozstrzygnięcie: link na adres daje jedną osobę na wejście, kontakt dla właściciela i ten sam mechanizm co logowanie gościa.
- FR-031: [new] Demo widzi prawdziwe materiały, źródła, filtry, model, przebiegi, „Źródła z problemem” i procent wykorzystania planu tylko do odczytu; nie widzi adresów (odbiorców digestu, gości, subskrybentów), kwot kosztów ani treści promptów (zamiast niej opis i dopisek „dostępne we własnej instancji”); strony administracyjne pokazują przykładowe wiersze oznaczone „przykład”; czat, zapis ustawień, dodawanie źródeł, ręczny przebieg i podsumowanie są widoczne, ale nieaktywne z dopiskiem „W demo tylko podgląd”, a każda taka akcja jest odrzucana także po stronie serwera. Priority: must-have
  > Socrates: Rozważony kontrargument: „pełne prompty to pełna przejrzystość”. Rozstrzygnięcie: prompt to receptura usługi; widać, co robi, nie jak jest napisany.
- FR-032: [new] Osoba w demo może jednym przyciskiem dostać ostatnie wysłane wydanie (w wersji dla subskrybentów) wyłącznie na adres potwierdzony linkiem; 1 próbka na osobę na dobę i 5 na dobę globalnie. Priority: must-have
- FR-033: [new] Właściciel widzi listę kontaktów demo (adres, data pierwszego wejścia, liczba wejść) i usuwa kontakt; kontakty są przechowywane 12 miesięcy na podstawie zgody; „Przegląd” pokazuje „Demo: N nowych w 7 dni”. Priority: must-have

### Zachowane
- FR-014: [preserved] Digest (teraz każde wydanie) jest budowany i wysyłany z harmonogramu bez portalu. Priority: must-have
  > Socrates: Bez kontrargumentu; zostaje jak zapisane.
- FR-015: [preserved] Komendy wiersza poleceń i wejście na serwer działają równolegle z portalem i wywołują te same operacje. Priority: must-have
  > Socrates: Bez kontrargumentu; zostaje jak zapisane.
- FR-016: [preserved] Istniejące materiały, streszczenia i digesty przetrwają każdą zmianę bazy. Priority: must-have
  > Socrates: Rozważony kontrargument: „dwa wydania zmieniają tożsamość tygodnia” (zmiana zapisu danych; wycofanie wdrożenia musi nadal czytać bazę). Rozstrzygnięcie: zostaje; ryzyko nazwane w Constraints & Compatibility.
- FR-029: [preserved] Wszystkie dotychczasowe funkcje właściciela (pulpit, źródła, ustawienia, ręczny przebieg, adresy, czat, podsumowanie) działają jak dziś. Priority: must-have
  > Socrates: Rozważony kontrargument: „role zmieniają każdą stronę”. Rozstrzygnięcie: zostaje; „jak dziś” dla właściciela jest sprawdzane na każdym widoku, którego dotykają role.

## Constraints & Compatibility

### Zachowane zachowanie

- Każde wydanie powstaje i wychodzi z harmonogramu bez portalu (FR-014); komendy wiersza poleceń zostają wejściem awaryjnym i wywołują te same operacje co portal (FR-015); istniejące dane przetrwają (FR-016); funkcje właściciela działają jak dziś (FR-029).
- Przebieg z harmonogramu ma pierwszeństwo przed portalem; rozmowa nie biegnie, gdy trwa przebieg z harmonogramu — dziś dla właściciela, teraz także dla gości.

### Kompatybilność danych

- Zmiany bazy tylko do przodu, tolerowane przez poprzednią wersję przy wycofaniu wdrożenia. Główne ryzyko: tożsamość wydania (dziś kluczem digestu jest tydzień ISO) zmienia się na dwa wydania w tygodniu (FR-016, FR-020).
- Adresy subskrybentów i gości trafiają do kopii zapasowej na urządzeniu domowym jak reszta bazy (właściciel 2026-11-28).

### Istniejące integracje i środowisko

- Jedna skrzynka nadawcza obsługuje digest, alarmy, linki logowania, mail testowy, a teraz także listę; wysyłka do listy ma sufit i idzie po wydaniu właściciela.
- Rozmowa gości działa na tej samej subskrypcji modelu co silnik i właściciel.
- Harmonogramy, sekrety, konfiguracja serwera WWW i urządzenie domowe zostają krokami właściciela; nowy harmonogram wtorkowy włącza właściciel.
- Wdrożenia omijają okna przebiegów z harmonogramu (dziś piątek 05:00–09:15; przy dwóch wydaniach także wtorek).

### Wymagania jakościowe na granicy produktu

- Prywatność: adres z zewnątrz (subskrybenta, gościa) nigdy nie pojawia się w dzienniku ani w mailu innej osoby; formularz zapisu mówi, po co adres jest przechowywany i jak go usunąć.
- Retencja: niepotwierdzony zapis znika po 7 dniach; wypisany adres jest usuwany od razu; wyłączony gość jest usuwany na prośbę właściciela; usunięty adres znika z kopii na urządzeniu domowym w ramach ich 30-dniowej rotacji.
- Wypis działa z każdego maila listy jednym linkiem, bez logowania.
- Dostarczanie: mail wydania na listę właściciela i alarmy nigdy nie są opóźnione ani zablokowane przez wysyłkę do subskrybentów.
- Rezerwa planu: goście są wstrzymywani, zanim plan dojdzie do miejsca, w którym nocne streszczanie albo rozmowa właściciela zostałyby odrzucone.

## Business Logic Changes

Tura rozmowy gościa jest dozwolona tylko wtedy, gdy pozwalają na nią jego własny limit dzienny i tygodniowy oraz wspólny bezpiecznik planu, tak żeby nocny silnik i właściciel zawsze mieli rezerwę.

Dane wejściowe widoczne dla właściciela i gościa: limit dzienny i tygodniowy gościa (ustawiany przez właściciela w portalu; ostrożny start po tygodniu pomiaru), ostatni znany odczyt okien wykorzystania planu (5 h i 7 dni) z jego wiekiem oraz próg bezpiecznika. Zbyt stary lub nieznany odczyt oznacza dla gości „niedozwolone”. Rozmowa właściciela zachowuje dzisiejsze zasady puli; nocny silnik nigdy nie jest ograniczany przez gości.

Co widzi gość: niedozwolona tura kończy się widocznym powodem i czasem wznowienia; gość widzi swój licznik (dzienny, tygodniowy, czas wznowienia), nigdy użycia właściciela ani planu.

Konto demo (FR-030–FR-033): demo nigdy niczego nie zmienia; jedyna akcja demo to wysłanie próbki na własny, potwierdzony adres w granicach limitów, a każda inna akcja jest odrzucana na serwerze niezależnie od tego, co pokazuje ekran.

Zmieniona istniejąca reguła (FR-020): „od poprzedniego digestu” staje się „od poprzedniego wydania”: każde wydanie (wtorek, piątek) zawiera pozycje zebrane od poprzedniego wydania, a każda pozycja trafia do dokładnie jednego wydania.

## Access Control Changes

- Było: jedno konto właściciela, logowanie linkiem z jednorazowym kodem na adres ustawiony na serwerze; niezalogowany widzi tylko statyczną stronę startową; bez ról.
- Dochodzi rola **gościa**: właściciel zaprasza gościa adresem e-mail w portalu, może go wyłączyć i usunąć; gość loguje się tym samym linkiem z jednorazowym kodem; zaproszenie wygasa po kilku dniach, a dostęp aktywuje pierwszy link (FR-021).
- Gość ma dostęp do listy i strony materiału, własnych wątków rozmowy i podsumowania (kopiowanie albo wysyłka na własny adres); źródła, ustawienia, ręczny przebieg, adresy digestu i pulpit przebiegów zostają tylko dla właściciela (FR-022).
- Gość widzi tylko własne wątki; nie widzi wątków właściciela ani innych gości.
- Subskrybenci nie mają konta; strona startowa dostaje publiczne formularze bez logowania: zapis na digest (z potwierdzeniem mailem) i „chcę testować” (FR-025, FR-026).
- Bez samodzielnej rejestracji gościa: konta gościa nie dostaje nikt bez zaproszenia właściciela.
- Dochodzi rola **demo** (2026-12-04): samodzielne wejście ze strony startowej linkiem na podany adres ze zgodą na kontakt (FR-030); odczyt pulpitu, materiałów, źródeł i ustawień bez danych prywatnych (FR-031); jedyna akcja to próbka wydania na własny adres (FR-032). Demo nie ma czatu ani żadnego zapisu.

## Non-Goals

- Płatności i rozliczenia — bez płatnych kont, abonamentów ani faktur; to test hobbystyczny (właściciel 2026-11-28).
- Goście zmieniający źródła lub ustawienia — jeden zestaw źródeł, promptów i modelu dla wszystkich; gość nigdy nie doda źródła ani nie zmieni promptu czy modelu.
- Osobna usługa wysyłkowa — lista idzie skrzynką właściciela z sufitem; usługa dopiero, gdy lista urośnie.
- Samodzielna rejestracja gości — nikt nie dostaje konta gościa bez zaproszenia właściciela; „chcę testować” to tylko mail do właściciela. Samodzielne jest tylko wejście do demo (tylko odczyt, FR-030).
- Usługa dla wielu klientów (własne instancje, płatności) — demo pokazuje produkt potencjalnym klientom; sprzedaż usługi to osobna wersja PRD (v5).

## Open Questions

1. **Inne odłożone elementy M-2** (archiwum digestów FR-004, aplikacja mobilna i analityka, krótszy format „Pomiń”, wybór częstotliwości przez subskrybenta) zostały zaproponowane jako poza zakresem i nie wybrane: wchodzą do M-3, zostają odłożone czy wypadają? — Owner: właściciel. Block: no.
2. ~~**Próg bezpiecznika planu i rezerwa**~~ — rozstrzygnięte 2026-12-04: goście wstrzymani przy 40 % okna 5 h i 30 % okna 7 dni (wartości startowe, ustawiane w portalu).
3. **Tożsamość wydania** (np. `2026-W49a/b` albo data), temat maila dla każdego wydania i co zawiera wtorkowe wydanie po weekendzie — ustalane przy planowaniu. — Owner: właściciel + plan. Block: no.
4. **Sufit listy subskrybentów** (proponowane 50) i przerwa między mailami do listy. — Owner: właściciel. Block: no.
5. **Warunki subskrypcji dla rozmowy gości** nie zostały sprawdzone; stanowisko właściciela: hobbystyczne testy na osobistej subskrypcji, nie biznes (2026-11-28). — Owner: właściciel. Block: no.
6. **Tekst zgody na kontakt i informacji o przetwarzaniu danych w demo** (administrator ARIOM, cel, 12 miesięcy, prawo do usunięcia) — plan proponuje, właściciel akceptuje przed pierwszym prawdziwym wejściem. — Owner: właściciel. Block: no (pierwsze wejście na produkcji czeka na akceptację).

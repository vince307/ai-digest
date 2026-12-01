---
project: "AI Digest"
version: 1
status: draft
created: 2026-11-06
context_type: greenfield
product_type: cli
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  mvp_weeks: 6
  hard_deadline: null
  after_hours_only: true
---

# PRD: AI Digest

## Vision & Problem Statement

Ból: autor śledzi twórców AI / dev-tooling, ale nie przegląda ich treści systematycznie, więc przegapia wartościowe materiały i o przydatnych narzędziach dowiaduje się z opóźnieniem albo wcale. Chce nie przegapiać istotnych filmów bez sprawdzania YouTube'a i raz w tygodniu, w piątek rano, decydować, co warto obejrzeć.

Wgląd: wartość daje połączenie czterech rzeczy, których nie dają razem subskrypcje, czytniki kanałów ani gotowe narzędzia do streszczania: werdykt watch/skim/skip liczony pod profil odbiorcy (czy można tego użyć w tym tygodniu), jedna tygodniowa porcja z wybranej listy twórców, własne archiwum streszczeń oraz brak kosztów ponad już opłacany serwer i subskrypcję asystenta AI.

## User & Persona

Główna persona: autor projektu i jedyny użytkownik fazy 1, senior full-stack engineer (TypeScript / Node / React), który chce być na bieżąco z narzędziami AI do codziennej pracy. Sięga po produkt w piątek rano, gdy dostaje digest i decyduje, co obejrzeć. Źródła, profil werdyktu i odbiorca e-maila są jego.

## Success Criteria

### Primary
- Pierwszy piątkowy digest powstaje i dociera e-mailem automatycznie, bez ręcznego uruchamiania.

### Secondary
- Autor wybiera, co obejrzeć, na podstawie digestu i nie żałuje tych wyborów.

### Guardrails
- Błąd pojedynczej pozycji nie zatrzymuje runu; digest i tak wychodzi (plan §6).
- Ponowne uruchomienie dla tego samego tygodnia nie streszcza ani nie wysyła drugi raz (plan §2).
- Brak kosztów cyklicznych ponad już opłacany serwer i subskrypcję asystenta AI (plan §1).

## User Stories

### US-01: Piątkowa decyzja, co obejrzeć

- **Given** skonfigurowane źródła i pozycje zebrane od ostatniego digestu
- **When** nadchodzi piątkowy run o 6:00 czasu Europe/Warsaw
- **Then** na dysku powstaje plik digestu oznaczony tygodniem wysyłki, a autor dostaje e-mail z tą samą treścią i decyduje na tej podstawie, co obejrzeć

#### Acceptance Criteria
- Temat ma postać `AI Digest W45 — 3 warto obejrzeć` (plan §5).
- Pozycje są pogrupowane: warto obejrzeć, przejrzeć, pomiń, blogi, bez transkryptu (plan §5).
- Film bez transkryptu pojawia się w sekcji „Bez transkryptu” jako link (plan §3).
- Ponowne uruchomienie dla tego samego tygodnia nie wysyła drugiego e-maila (plan §2).

## Functional Requirements

### Źródła i zbieranie
- FR-001: Operator can zdefiniować kanały YouTube, blogi i filtry (minimalna długość, maksymalny wiek) w pliku konfiguracyjnym. Priority: must-have
  > Socrates: Counter-argument considered: dane o nowych filmach z YouTube'a nie podają długości filmu, a Shorts mogą trwać do 3 minut. Resolution: kept; długość jest dobierana dodatkowym krokiem dla każdego filmu, do sprawdzenia w pierwszym etapie.
- FR-002: Operator can dodać źródło jedną komendą, podając jego URL. Priority: must-have
  > Socrates: Counter-argument considered: lista zmienia się rzadko, a edycja pliku jest prosta. Resolution: kept as must-have; komenda weryfikuje źródło i rozwiązuje handle przy dodawaniu, więc błąd wychodzi od razu.
- FR-003: Operator can zbierać nowe pozycje bez budowania digestu, ręcznie i automatycznie codziennie. Priority: must-have
  > Socrates: Counter-argument considered: YouTube udostępnia tylko 15 ostatnich filmów kanału, więc codzienne zbieranie może być zbędne. Resolution: kept; mały koszt, a daje zapas przy pracowitych kanałach i nieudanym piątkowym runie.

### Transkrypty i streszczenia
- FR-004: Operator can pobrać transkrypt filmu z mechanizmem zapasowym, gdy podstawowy zawiedzie. Priority: must-have
  > Socrates: Counter-argument considered: YouTube może blokować pobieranie napisów z adresów IP centrów danych, więc mechanizmy działające lokalnie mogą zawieść na docelowym serwerze, a bez transkryptów produkt traci wartość. Resolution: kept; pobieranie jest sprawdzane na docelowym serwerze na samym początku, zanim powstanie reszta.
- FR-005: Operator can otrzymać dla każdej pozycji streszczenie po polsku: TL;DR, nowości, dla kogo, werdykt watch/skim/skip z powodem, fragmenty z czasami i tagi. Priority: must-have
  > Socrates: Counter-argument considered: nienadzorowane użycie zależy od limitów subskrypcji, trwałości logowania na serwerze i warunków użycia, których nie zweryfikowano. Resolution: kept; dozwoloność i limity są sprawdzane przed wyborem stacku.
- FR-006: Operator can zmienić model streszczania dla pojedynczego runu. Priority: nice-to-have
  > Socrates: Counter-argument considered: to optymalizacja, która nie jest potrzebna, żeby digest dotarł. Resolution: obniżone do nice-to-have; w MVP jeden model domyślny.
- FR-007: Operator can edytować prompt i streścić pojedynczą pozycję, żeby ocenić wynik. Priority: must-have
  > Socrates: Counter-argument considered: to wygląda jak narzędzie deweloperskie, a nie funkcja produktu. Resolution: kept; jakość werdyktów zależy od strojenia promptu na prawdziwych filmach.
- FR-008: Operator can otrzymywać streszczenia wpisów z blogów, dostarczane po działającym przepływie filmów. Priority: must-have
  > Socrates: Counter-argument considered: blogi często udostępniają w kanale tylko fragment wpisu, więc streszczenie może powstać z niepełnego tekstu. Resolution: kept; używana jest treść z kanału bloga, a gdy jest niepełna, pełny wpis pobierany ze strony.

### Digest
- FR-009: Operator can otrzymać tygodniowy digest w Markdownie na dysku, obejmujący wszystko zebrane od poprzedniego digestu, pogrupowany według werdyktu; gdy żadna pozycja tygodnia nie ma werdyktu „watch” ani „skim”, a jest co najmniej jedna „skip”, jedna z nich trafia do osobnej pierwszej sekcji „⭐ Wybór automatyczny” (decyzja właściciela 2026-11-27, H-246). Priority: must-have
  > Socrates: Counter-argument considered: tydzień kalendarzowy wysłany w piątek zawierałby przyszłe dni, a przykład z planu (W45 = 3–9 listopada) nie zgadza się z ISO (2–8 listopada). Resolution: digest obejmuje wszystko od poprzedniego digestu, jest oznaczony tygodniem wysyłki, a nagłówek podaje faktyczny zakres dat.
- FR-010: Operator can otrzymać ten sam digest e-mailem jako HTML. Priority: must-have
  > Socrates: Counter-argument considered: własna skrzynka nadawcza może trafiać do spamu, więc digest powstanie, ale nie dotrze. Resolution: kept; pierwszy etap wysyłki sprawdza dostarczenie do skrzynki odbiorczej.
- FR-011: Operator can ponownie wysłać digest wskazanego tygodnia jawnym poleceniem. Priority: must-have
  > Socrates: Counter-argument considered: to kłóci się z zasadą „bez drugiej wysyłki”. Resolution: kept; automatyczny run nigdy nie wysyła drugi raz, powtórka wymaga jawnego polecenia.

### Działanie automatyczne i archiwum
- FR-012: Operator can polegać na automatycznym piątkowym runie, którego powtórzenie nie streszcza ani nie wysyła drugi raz, a błąd runu wysyła e-mail; niezależne sprawdzenie alarmuje, gdy do piątku 9:00 digest nie wyszedł. Priority: must-have
  > Socrates: Counter-argument considered: całkowita awaria runu mogłaby przejść niezauważona przez tygodnie. Resolution: błąd runu wysyła e-mail, a brak digestu przy niedziałającym harmonogramie wykrywa niezależne sprawdzenie, bez płatnej usługi. Decyzja z 2026-11-06 zastępuje wcześniejsze założenie, że autor zauważa to sam w piątek.
- FR-013: Operator can polegać na ponawianiu nieudanych pozycji w kolejnym runie, przy czym digest wychodzi mimo błędów. Priority: must-have
  > Socrates: Counter-argument considered: film, który nigdy nie będzie mieć transkryptu, byłby ponawiany bez końca i wracałby do digestu. Resolution: kept z limitem prób; po jego wyczerpaniu pozycja trafia raz do sekcji „Bez transkryptu” i kończy obsługę.
- FR-014: Operator can zachować wszystkie streszczenia i transkrypty jako archiwum; przeszukiwanie dochodzi w fazie 2. Priority: must-have
  > Socrates: Counter-argument considered: bez wyszukiwarki archiwum nie daje wartości w fazie 1, a faza 2 może nie powstać. Resolution: kept; dane są i tak potrzebne, a utraconych nie da się odzyskać później.

## Non-Functional Requirements

- Digest dociera do skrzynki w piątek do 9:00 czasu Europe/Warsaw.
- Treści dla odbiorcy są po polsku, a nazwy narzędzi po angielsku.
- Produkt nie generuje kosztów cyklicznych ponad już opłacany serwer i subskrypcję asystenta AI.
- Jeden run z błędem pojedynczej pozycji nadal kończy się dostarczonym digestem.

## Business Logic

Pozycja dostaje werdykt „watch” tylko wtedy, gdy warto obejrzeć ją całą (lub większość), bo przez większość czasu pokazuje workflow lub narzędzie, którego odbiorca mógłby użyć w tym tygodniu; „skim”, gdy jedna wyraźnie wskazana sekcja (ze znacznikiem czasu) daje coś do zastosowania w tym tygodniu albo zmienia decyzję o narzędziu i wnosi więcej niż TL;DR; „skip” w pozostałych przypadkach, a przy wątpliwości między „skim” a „skip” wygrywa „skip” (plan §4; decyzja właściciela 2026-11-26, H-053).

Dane wejściowe to tytuł, twórca, data publikacji, URL i treść pozycji oraz profil odbiorcy: senior full-stack TypeScript/Node/React, który chce być na bieżąco z narzędziami AI do codziennej pracy. Wynikiem jest werdykt z jednozdaniowym powodem i konkretne streszczenie: nazwy narzędzi, funkcji i komend, bez hype'u i wstępów.

Odbiorca spotyka tę regułę w digeście: pozycje są pogrupowane według werdyktu, więc decyzja, co obejrzeć, zapada bez otwierania YouTube'a.

## Access Control

Jeden użytkownik, bez logowania i ról. Fazę 1 obsługuje się z wiersza poleceń na własnym serwerze; dostęp wynika z dostępu do tego serwera. Digest trafia na skonfigurowany adres e-mail autora.

## Non-Goals

- Brak UI w fazie 1: aplikacja web to osobny etap roadmapy (plan §1, §8).
- Brak obsługi wielu użytkowników: produkt służy jednej osobie (plan §1).
- Brak alertów w czasie rzeczywistym: rytmem produktu jest tygodniowy digest (plan §1).
- Brak źródeł wideo spoza YouTube'a (plan §1).
- Brak synchronizacji digestów z Obsidianem w tej wersji (plan §1).
- Brak zmiany modelu streszczania dla pojedynczego runu w MVP (FR-006 jest nice-to-have): wystarcza jeden model domyślny.
- Brak własnej transkrypcji audio: filmy bez napisów trafiają do sekcji „Bez transkryptu”, co chroni przed drogim elementem i dodatkowymi kosztami.

## Open Questions

1. **Czy nienadzorowane użycie subskrypcji asystenta AI jest dozwolone i mieści się w limitach, a logowanie na serwerze jest trwałe?** — Rozstrzygnięte 2026-11-06: autor wybiera subskrypcję z długoterminowym tokenem. Zasady dostawcy nie dają wyraźnej zgody na ten przypadek; ryzyko przyjęte świadomie. Zużycie limitów do zmierzenia na pierwszym prawdziwym runie. Owner: autor. Block: no.
2. **Czy pobieranie transkryptów działa z docelowego serwera?** — Rozstrzygnięte 2026-11-09: nie bezpośrednio. Sprawdzenie na docelowym serwerze: oba mechanizmy zablokowane dla wszystkich filmów; z domowego adresu autora działają. Autor wybiera kierowanie samego pobierania transkryptów przez pośrednika w swojej sieci domowej, na stale włączonym urządzeniu, dostępnego tylko w prywatnej sieci autora; reszta serwera nie korzysta z pośrednika. Zapas: płatny pośrednik z adresami domowymi, przez to samo ustawienie. Ryzyko przyjęte: urządzenie musi działać w czasie piątkowego runu, a domowy adres też może zostać zablokowany. Sprawdzone 2026-11-10: przez pośrednika oba mechanizmy pobierają transkrypty dla wszystkich filmów na docelowym serwerze. Owner: autor. Block: no.
3. **Skąd pochodzi długość filmu, skoro dane o nowych filmach jej nie podają?** — Owner: autor. By: pierwszy etap implementacji.
4. **Jaki jest limit prób dla nieudanych pozycji?** — Owner: autor. By: planowanie etapu.
5. **Czy blogi dostają werdykt jak filmy?** §5 pokazuje je w osobnej sekcji, bez grupowania według werdyktu. — Owner: autor. By: planowanie etapu blogów.

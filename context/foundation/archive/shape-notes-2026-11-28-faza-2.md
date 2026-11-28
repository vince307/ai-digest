---
project: "AI Digest — faza 2 (aplikacja web)"
context_type: brownfield
created: 2026-11-12
updated: 2026-11-12
product_type: [cli, web-app]   # CLI stays; web app added alongside
target_scale:
  users: small   # one user (owner); no change from phase 1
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
      decision: "brownfield; phase 1 engine (CLI, SQLite, cron/systemd on the VPS) is live; phase 2 adds a web app over the same engine and database"
    - topic: "prior shape"
      decision: "phase 1 shape notes archived to context/foundation/archive/shape-notes-2026-11-12-faza-1.md"
  frs_drafted: 14
  quality_check_status: accepted
---

# Shape notes: AI Digest — faza 2

Seed: `ai-digest-2-PLAN.md` § 8 (plan roboczy, nie decyzje).

## Current System

- Silnik CLI (TypeScript/Node, pnpm) uruchamiany w kontenerze na VPS z timerów systemd: dzienny przebieg (fetch → transcripts → summarise), piątkowy digest (build-digest → send), piątkowa kontrola i alert mailowy przy awarii.
- Źródła: kanały YouTube i blogi z `sources.yaml`; streszczenia po polsku z werdyktem watch/skim/skip przez Claude Agent SDK na subskrypcji właściciela.
- Dane: jedna baza SQLite (migracje 0001–0008: materiały, transkrypty, streszczenia, digesty, teksty wpisów, stan źródeł).
- Wynik: tygodniowy digest Markdown wysyłany mailem do jednego adresu.
- Użytkownik: jeden — właściciel. Cała obsługa (źródła, ustawienia, podgląd stanu, ręczne przebiegi) odbywa się z terminala: edycja pliku + PR + deploy, `ssh ad-ops`, journalctl, skrypty.
- Szkielet Next.js istnieje w `src/app/`, nieużywany.

## Vision & Problem Statement

Faza 1 udowodniła, że digest ma wartość; teraz opłaca się wygodna obsługa. Portal web nad tym samym silnikiem i tą samą bazą jest dużo przyjemniejszy w obsłudze niż terminal i daje drogę do otwarcia go później dla innych użytkowników.

Co dziś uwiera (słowa właściciela, 2026-11-12):
- zmiana źródeł i ustawień wymaga edycji pliku, PR i deployu albo ssh;
- nie widać, co się dzieje (stan przebiegów, błędy, co czeka) bez `ssh ad-ops runs` / journalctl;
- nie da się pójść głębiej w materiał — trzeba ręcznie wklejać transkrypt do Claude;
- dobry materiał trzeba ręcznie opisać i wysłać zespołowi.

Najważniejsze w fazie 2 (właściciel wybrał cztery): czat „idź głębiej” na materiale, podsumowanie wysłane do zespołu, zarządzanie źródłami i ustawieniami, widok stanu przebiegów.

Dlaczego teraz: najpierw musiał działać silnik.

## User & Persona

- Główna persona: właściciel — jedyny użytkownik, który dziś czyta digest i obsługuje silnik z terminala.
- Inni użytkownicy: nie w fazie 2. Faza 2 jest dla jednej osoby, ale bez decyzji zamykających drogę do kolejnych użytkowników; otwarcie dla innych to osobny etap.

## Access Control

- Dziś: brak dostępu web; silnik obsługiwany przez ssh w sieci prywatnej.
- Faza 2: portal pod publicznym adresem, wszystko za logowaniem (bez stron publicznych).
- Jedno konto: logowanie linkiem z jednorazowym kodem wysłanym na adres właściciela (bez hasła do zgadnięcia); bez rejestracji. Zmienione z hasła w rundzie kontrargumentów (FR-001).
- Bez ról: jeden użytkownik. Rozróżnienie ról dojdzie razem z otwarciem dla innych użytkowników (osobny etap).

## Success Criteria

### Primary

Pierwszy przyrost (najmniejszy dowód, że portal działa i jest przyjemniejszy niż terminal):
1. Właściciel loguje się do portalu.
2. Widzi stan ostatnich przebiegów i źródeł.
3. Przegląda materiały i otwiera ich streszczenia.

Tylko odczyt; zastępuje `ssh ad-ops runs`. Kolejne przyrosty fazy 2: czat „idź głębiej”, podsumowanie dla zespołu, źródła i ustawienia.

### Secondary

- Przez tydzień normalnego użycia właściciel nie loguje się na serwer ani nie edytuje `sources.yaml` do codziennej obsługi.

### Guardrails

- Piątkowy digest nadal przychodzi sam; silnik biega z timerów bez serwera web.
- Portal nie zjada limitu subskrypcji, od którego zależy nocne streszczanie.
- Nikt obcy nie dostaje się do portalu (a przez niego do maila i subskrypcji).
- Baza i jej dane przetrwają bez strat.

## Timeline acknowledgment

Acknowledged on 2026-11-12: 6-week delivery requires sustained dedication; user accepted.

## User Stories

### US-01: Stan i materiały bez terminala

- **Given** właściciel jest zalogowany do portalu, a silnik wykonał przebiegi z timerów
- **When** otwiera portal, a potem listę materiałów i jeden materiał
- **Then** widzi wynik ostatnich przebiegów i stan źródeł, a dla materiału jego streszczenie z werdyktem, link do źródła i transkrypt — bez logowania na serwer

Wcześniej: ten sam obraz wymagał `ssh ad-ops runs`, journalctl i czytania maila z digestem.

## Functional Requirements

### Dostęp

- FR-001: Właściciel może zalogować się linkiem z jednorazowym kodem wysłanym na jego adres; cały portal jest za logowaniem. Priority: must-have. Change: new
  > Socrates: Kontrargument: „hasło pod publicznym adresem to cel ataków” (zgadnięte hasło = dostęp do SMTP i subskrypcji). Rozstrzygnięcie: model zmieniony z hasła na link z jednorazowym kodem na mail właściciela.

### Stan i archiwum

- FR-002: Właściciel może zobaczyć stan ostatnich przebiegów (dzienny, piątkowy, kontrola) z wynikiem i błędami oraz stan każdego źródła i to, co czeka na transkrypt lub streszczenie. Priority: must-have. Change: new
  > Socrates: Kontrargument: „alert mailem już to mówi”. Rozstrzygnięcie: zostaje — alert mówi tylko o awarii, portal pokazuje, co się dzieje (ból „nie wiem, co się dzieje”).
- FR-003: Właściciel może przeglądać i filtrować materiały (źródło, werdykt, tydzień, tekst) i otworzyć materiał: streszczenie, link do źródła, transkrypt. Priority: must-have. Change: new
  > Socrates: Kontrargument: „digest w mailu wystarcza”. Rozstrzygnięcie: zostaje — strona materiału jest wejściem do czatu (FR-006) i podsumowania (FR-008).
- FR-004: Właściciel może przeglądać archiwum digestów (tydzień, data wysyłki) i otworzyć podgląd digestu. Priority: nice-to-have. Change: new
  > Socrates: Kontrargument: „archiwum jest w skrzynce”. Rozstrzygnięcie: obniżone do nice-to-have.
- ~~FR-005~~ (usunięte z fazy 2): ponowna wysyłka / przekazanie digestu.
  > Socrates: Kontrargument: „forward robię w Gmailu”. Rozstrzygnięcie: usunięte; forward w skrzynce, ponowna wysyłka tygodnia przez CLI `send <tydzień>` → Non-Goals.

### Idź głębiej i podziel się

- FR-006: Właściciel może rozmawiać z Claude o materiale (streszczenie i transkrypt w kontekście); wątki są zapisane i można do nich wrócić. Priority: must-have. Change: new
  > Socrates: Kontrargument: „zjada limit subskrypcji” (od którego zależy nocne streszczanie). Rozstrzygnięcie: zostaje; dochodzi guardrail — czat nie może zablokować nocnego streszczania (mechanizm po PRD).
- ~~FR-007~~ (usunięte z fazy 2): przywoływanie powiązanych materiałów z archiwum w rozmowie.
  > Socrates: Kontrargument: „bez dobrego wyszukiwania przywoła śmieci”. Rozstrzygnięcie: usunięte; czat skupia się na jednym materiale → Non-Goals.
- FR-008: Właściciel może jednym przyciskiem zamienić wątek w podsumowanie dla zespołu, przejrzeć i poprawić je, a potem wysłać mailem na wybrane adresy albo skopiować (Markdown / Slack). Priority: must-have. Change: new
  > Socrates: Kontrargument: „maile z mojego SMTP do innych” (spam, niemile widziane). Rozstrzygnięcie: wysyłka mailem zostaje, a podsumowanie da się też skopiować, żeby nie zależeć od SMTP.
- FR-009: Właściciel może przeglądać wysłane podsumowania, wysłać je ponownie i skopiować jako Markdown lub do Slacka. Priority: nice-to-have. Change: new
  > Socrates: Kontrargument: „wysłane i tak są w skrzynce”. Rozstrzygnięcie: obniżone do nice-to-have; kopiowanie zostaje w FR-008.

### Obsługa

- FR-010: Właściciel może dodać i usunąć źródło (kanał lub blog) formularzem, ze sprawdzeniem źródła przy dodaniu; następny przebieg silnika go używa. Priority: must-have. Change: modified
  > Socrates: Kontrargument: „dwa źródła prawdy” (portal vs plik w repo). Rozstrzygnięcie: po przejściu portal jest jedynym źródłem prawdy o źródłach (obok CLI na serwerze); plik w repo przestaje być konfiguracją produkcji, a deploy nigdy nie nadpisuje źródeł.
- FR-011: Właściciel może zmienić filtry (długość, wiek), prompty streszczania i model; nowy prompt można przed zapisem podejrzeć na wybranym materiale, a poprzednią wersję przywrócić. Priority: must-have. Change: modified
  > Socrates: Kontrargument: „zły prompt psuje cały tydzień”. Rozstrzygnięcie: zostaje, z podglądem na materiale i cofnięciem do poprzedniej wersji.
- FR-012: Właściciel może uruchomić pobranie lub budowę digestu z portalu i zobaczyć log; ręczny przebieg nigdy nie biegnie równolegle z przebiegiem z timera (czeka albo odmawia, a portal mówi dlaczego). Priority: must-have. Change: new
  > Socrates: Kontrargument: „kolizja z przebiegiem z timera”. Rozstrzygnięcie: zostaje; nigdy równolegle.
- FR-013: Właściciel może ustawić adres(y) docelowe digestu i wysłać mail testowy; adres, na który idzie link logowania, ustawia się wyłącznie na serwerze, nie w portalu. Priority: must-have. Change: modified
  > Socrates: Kontrargument: „logowanie zależy od tego adresu” (błędna zmiana wycina z portalu). Rozstrzygnięcie: adres logowania poza portalem.

### Zachowane

- FR-014: Piątkowy digest jest budowany i wysyłany sam z timerów, bez serwera web; ustawienia zmienione w portalu silnik czyta przy każdym przebiegu, także gdy portal nie działa. Priority: must-have. Change: preserved
  > Socrates: Kontrargument: „ustawienia z portalu muszą dotrzeć do silnika”. Rozstrzygnięcie: silnik czyta ustawienia bez udziału portalu.
- FR-015: Wszystkie komendy CLI i `ssh ad-ops` działają równolegle z portalem; portal wywołuje te same operacje silnika co CLI (jedna ścieżka, dwa wejścia), a CLI zostaje wejściem awaryjnym. Priority: must-have. Change: preserved
  > Socrates: Kontrargument: „dwa wejścia = utrzymanie dwóch ścieżek”. Rozstrzygnięcie: portal używa tych samych operacji, nie ich kopii.
- FR-016: Istniejące materiały, streszczenia i digesty przetrwają każdą zmianę bazy. Priority: must-have. Change: preserved
  > Socrates: Kontrargument: „bez kopii zapasowej to tylko obietnica”. Rozstrzygnięcie: zostaje; dochodzi wymaganie regularnej kopii poza serwerem ze sprawdzonym odtworzeniem, zanim portal zacznie zapisywać wątki i podsumowania (NFR).

## Business Logic

Przebiegi silnika mają pierwszeństwo przed portalem: rozmowa i ręczne przebiegi ustępują przebiegom z harmonogramu i nigdy nie wyczerpują limitu modelu potrzebnego nocnemu streszczaniu.

Istniejąca reguła zostaje bez zmian: każdy materiał dostaje ocenę watch/skim/skip i trafia do dokładnie jednego tygodniowego digestu. Faza 2 dokłada regułę pierwszeństwa: gdy przebieg z harmonogramu biegnie, ręczny przebieg czeka albo odmawia z widocznym powodem (FR-012); gdy limit modelu jest bliski wyczerpania, rozmowa jest wstrzymywana przed nocnym streszczaniem, nie odwrotnie (FR-006). Właściciel widzi w portalu, dlaczego akcja nie ruszyła.

## Non-Functional Requirements

- Bez zalogowania portal nie ujawnia żadnej treści ani stanu; link logowania jest jednorazowy i krótko ważny; próby zgadywania nie dają dostępu.
- Strony stanu i materiałów otwierają się w odczuwalnie natychmiast (cel: poniżej 1 s dla właściciela); odpowiedź w rozmowie pojawia się na bieżąco, nie dopiero po całości.
- Odczyt (stan, materiały, rozmowa) jest wygodny na telefonie.
- Baza ma regularną kopię poza serwerem, a odtworzenie z kopii jest sprawdzone, zanim portal zacznie zapisywać wątki i podsumowania.

## Constraints & Preserved Behavior

- Piątkowy digest i dzienne przebiegi działają z harmonogramu bez portalu (FR-014); komendy CLI i wejście operacyjne działają równolegle (FR-015); istniejące dane przetrwają (FR-016).
- Serwer jest współdzielony z innym projektem właściciela: portal nie zabiera mu pamięci, CPU, portów ani nie dotyka jego konfiguracji.
- Rozmowa działa na tej samej subskrypcji modelu co silnik, nigdy na płatnym kluczu API.
- Portal wdraża się tą samą automatyczną drogą i za tą samą bramką jakości co silnik, bez ręcznych kroków przy każdym wdrożeniu.
- Zmiany bazy tylko do przodu: nie psują działającego silnika ani starszej wersji przy wycofaniu wdrożenia.
- Alerty o awariach nie zostały wskazane jako zachowanie chronione (właściciel pominął je w „czego nie wolno zepsuć”) — do potwierdzenia w PRD.

## Non-Goals

- Inni użytkownicy i role: brak kont dla zespołu, publicznych stron podsumowań i subskrypcji digestu przez innych — osobny etap po fazie 2.
- Aplikacja mobilna i analityka: tylko przeglądarka (także na telefonie); bez statystyk użycia.

## Open Questions

1. Alerty mailowe o awariach nie zostały wskazane jako zachowanie chronione (FR-014–FR-016 ich nie obejmują). Czy faza 2 może je zmienić, czy mają zostać bez zmian? — TBD by owner. Block: no.
2. FR-005 i FR-007 zostały usunięte w rundzie kontrargumentów, ale właściciel nie wpisał ich do Non-Goals. Czy mogą wrócić w fazie 2 jako nice-to-have? — TBD by owner. Block: no.

## Forward: tech-stack

- Plan § 8.1 (wybory robocze właściciela, do potwierdzenia w kroku wyboru stosu): Next.js App Router + TypeScript w tym samym repo (`src/app/`), Tailwind + shadcn/ui, streaming rozmowy przez SSE, ta sama baza SQLite i ten sam Claude Agent SDK na subskrypcji (`CLAUDE_CODE_OAUTH_TOKEN`, nigdy `ANTHROPIC_API_KEY`).
- Plan § 8.1 zakładał hasło + iron-session — zastąpione decyzją FR-001 (link z jednorazowym kodem na mail właściciela).
- Plan § 8.1 zakładał pm2 + Nginx + certbot; dziś silnik biegnie w kontenerze z obrazu GHCR i timerów systemd — sposób uruchomienia portalu do ustalenia.
- `designs/` (read-only) zawiera projekt UI od designera dla fazy 2.

## Forward: technical-roadmap

- Pierwszy przyrost: logowanie + stan przebiegów i źródeł + lista i strona materiału (tylko odczyt). Stan przebiegów wymaga, by silnik zapisywał przebiegi tam, gdzie portal je czyta (dziś są tylko w journalu).
- Kolejność z planu § 8.6 jako punkt wyjścia: szkielet + logowanie + dashboard → materiały → czat → podsumowanie dla zespołu → ustawienia i „uruchom teraz” → wdrożenie (TLS, kopia bazy).
- Przejście źródeł z `sources.yaml` w repo do portalu (FR-010) wymaga jednorazowej migracji i zmiany, skąd silnik czyta konfigurację; deploy nie może nadpisać źródeł.
- Kopia bazy (NFR) przed pierwszym zapisem portalu.

---
project: "AI Digest"
context_type: greenfield
created: 2026-11-06
updated: 2026-11-06
product_type: cli
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  mvp_weeks: 6
  hard_deadline: null
  after_hours_only: true
checkpoint:
  current_phase: 8
  phases_completed: [1, 2, 3, 4, 5, 6, 7]
  gray_areas_resolved:
    - topic: "context type"
      decision: "greenfield; the only git history is one docs-only initial commit, no code or manifest exists"
    - topic: "scope"
      decision: "this shape covers phase 1 (ai-digest-2-PLAN.md sections 1-7); the section 8 web app is a separate roadmap stage"
  frs_drafted: 14
  quality_check_status: accepted
---

# Shape notes: AI Digest

Seed: `ai-digest-2-PLAN.md`.

## Vision & Problem Statement

Ból: autor śledzi twórców AI / dev-tooling, ale nie przegląda ich treści systematycznie, więc przegapia wartościowe materiały i o przydatnych narzędziach dowiaduje się z opóźnieniem albo wcale. Chce nie przegapiać istotnych filmów bez sprawdzania YouTube'a i raz w tygodniu, w piątek rano, decydować, co warto obejrzeć.

Wgląd: wartość daje połączenie czterech rzeczy, których nie dają razem subskrypcje, czytniki kanałów ani gotowe narzędzia do streszczania: werdykt watch/skim/skip liczony pod profil odbiorcy (czy można tego użyć w tym tygodniu), jedna tygodniowa porcja z wybranej listy twórców, własne archiwum streszczeń oraz brak kosztów ponad już opłacany serwer i subskrypcję asystenta AI.

## User & Persona

Główna persona: autor projektu i jedyny użytkownik fazy 1, senior full-stack engineer (TypeScript / Node / React), który chce być na bieżąco z narzędziami AI do codziennej pracy. Sięga po produkt w piątek rano, gdy dostaje digest i decyduje, co obejrzeć. Źródła, profil werdyktu i odbiorca e-maila są jego.

## Access Control

Jeden użytkownik, bez logowania i ról. Fazę 1 obsługuje się z wiersza poleceń na własnym serwerze; dostęp wynika z dostępu do tego serwera. Digest trafia na skonfigurowany adres e-mail autora.

## Success Criteria

### Primary
- Pierwszy piątkowy digest powstaje i dociera e-mailem automatycznie, bez ręcznego uruchamiania.

### Secondary
- Autor wybiera, co obejrzeć, na podstawie digestu i nie żałuje tych wyborów.

### Guardrails
- Błąd pojedynczej pozycji nie zatrzymuje runu; digest i tak wychodzi (plan §6).
- Ponowne uruchomienie dla tego samego tygodnia nie streszcza ani nie wysyła drugi raz (plan §2).
- Brak kosztów cyklicznych ponad już opłacany serwer i subskrypcję asystenta AI (plan §1).

## Timeline acknowledgment

Acknowledged on 2026-11-06: 6-week MVP requires sustained dedication; user accepted.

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
- FR-009: Operator can otrzymać tygodniowy digest w Markdownie na dysku, obejmujący wszystko zebrane od poprzedniego digestu, pogrupowany według werdyktu. Priority: must-have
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

## Business Logic

Pozycja dostaje werdykt „watch” tylko wtedy, gdy pokazuje workflow lub narzędzie, którego odbiorca mógłby użyć w tym tygodniu; „skim”, gdy przydatna jest jedna sekcja; „skip” w pozostałych przypadkach (plan §4).

Dane wejściowe to tytuł, twórca, data publikacji, URL i treść pozycji oraz profil odbiorcy: senior full-stack TypeScript/Node/React, który chce być na bieżąco z narzędziami AI do codziennej pracy. Wynikiem jest werdykt z jednozdaniowym powodem i konkretne streszczenie: nazwy narzędzi, funkcji i komend, bez hype'u i wstępów.

Odbiorca spotyka tę regułę w digeście: pozycje są pogrupowane według werdyktu, więc decyzja, co obejrzeć, zapada bez otwierania YouTube'a.

## Non-Functional Requirements

- Digest dociera do skrzynki w piątek do 9:00 czasu Europe/Warsaw.
- Treści dla odbiorcy są po polsku, a nazwy narzędzi po angielsku.
- Produkt nie generuje kosztów cyklicznych ponad już opłacany serwer i subskrypcję asystenta AI.
- Jeden run z błędem pojedynczej pozycji nadal kończy się dostarczonym digestem.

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
2. **Czy pobieranie transkryptów działa z docelowego serwera?** — Owner: autor. By: początek implementacji. Block: yes.
3. **Skąd pochodzi długość filmu, skoro dane o nowych filmach jej nie podają?** — Owner: autor. By: pierwszy etap implementacji.
4. **Jaki jest limit prób dla nieudanych pozycji?** — Owner: autor. By: planowanie etapu.
5. **Czy blogi dostają werdykt jak filmy?** §5 pokazuje je w osobnej sekcji, bez grupowania według werdyktu. — Owner: autor. By: planowanie etapu blogów.

## Forward: tech-stack

Informacyjne, poza schematem PRD. Propozycje stacku z planu (§2, §4, §6, §7), do oceny przez selektor stacku: TypeScript/Node, pnpm, tsx, ESLint, SQLite (`better-sqlite3`), `rss-parser`, `youtube-transcript` z zapasowym `yt-dlp`, `@anthropic-ai/claude-agent-sdk` z logowaniem subskrypcją i bez klucza API, `zod`, `yaml`, `nodemailer`, `marked`, `pino`, VPS Hostinger z cronem. Faza 2 planuje Next.js nad tym samym silnikiem i bazą (§8).

Konkrety za ogólnymi sformułowaniami z sekcji PRD:

- Asystent AI i subskrypcja z Open Question 1 to Claude. Decyzja z 2026-11-06: uwierzytelnianie przez `claude setup-token` i `CLAUDE_CODE_OAUTH_TOKEN`, zamiast `claude login` z planu §4. Token działa rok, więc potrzebne jest przypomnienie o odnowieniu. Tryb `--bare` nie czyta tego tokena, a `ANTHROPIC_API_KEY` w środowisku miałby pierwszeństwo, więc nie może być ustawiony. Dokumentacja Anthropic (legal-and-compliance, consumer terms) nie daje wyraźnej zgody na osobisty cron na subskrypcji; ryzyko przyjęte świadomie. Sposób uwierzytelniania powinien dać się zmienić konfiguracją: alternatywą jest klucz API z kredytami planu Max/Ultra albo płatne API.
- Docelowy serwer z Open Question 2 to VPS Hostinger.
- Open Question 2, wynik 2026-11-09 (`ssh ad-ops probe-transcripts`, obraz `2853e38`, `deploy/README.md` § 12): z VPS-a `youtube-transcript` 4/4 `blocked` (`LOGIN_REQUIRED: Sign in to confirm you're not a bot`), `yt-dlp` 4/4 `blocked`; z Maca 8/8 `ok`. Decyzja: proxy HTTP (np. tinyproxy) na domowym Raspberry Pi / mini-PC z Linuxem, nasłuchujące tylko na adresie Tailscale i wpuszczające tylko adres serwera; tylko kontener transkryptów dostaje `HTTPS_PROXY` (adres proxy w pliku roota czytanym przez `ad-ops-root`, nie z argumentów), Docker i CoiledSpring bez proxy. Oba mechanizmy muszą honorować proxy (`yt-dlp --proxy`/env; `youtube-transcript` przez `fetch` z obsługą proxy). Zapas: płatne proxy rezydencjalne (np. Webshare) przez to samo ustawienie, dane logowania w `secrets.env`. Sonda F-01 ponownie przez proxy zamyka F-01.
- Dane o nowych filmach to feed RSS YouTube'a, który według wiedzy z sesji shape nie podaje długości filmu (Open Question 3, do potwierdzenia).
- Skrzynka nadawcza to SMTP (Hostinger lub hasło aplikacji Gmail).
- Plik digestu to `digest/YYYY-WW.md`, a harmonogram to cron.

## Forward: technical-roadmap

Informacyjne, poza schematem PRD.

- Pobieranie transkryptów trzeba sprawdzić na docelowym VPS na samym początku, wcześniej niż wynika to z kolejności w §7.
- Dozwoloność i limity subskrypcji trzeba zweryfikować przed wyborem stacku.
- Pierwszy etap wysyłki sprawdza dostarczenie do skrzynki odbiorczej.
- Blogi wchodzą po działającym przepływie filmów.
- Aplikacja web z §8 to osobny etap roadmapy.

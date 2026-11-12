---
project: "AI Digest"
version: 1
status: draft
created: 2026-11-06
updated: 2026-11-12
prd_version: 1
main_goal: market-feedback
top_blocker: external
milestone_id: first-automatic-friday-digest
milestone_seq: 1
milestone_status: done
---

# Roadmap: AI Digest

> Na podstawie `context/foundation/prd.md` (v1) i sprawdzonego stanu kodu.
> Edytowana w miejscu; zastępowana po archiwizacji.
> Elementy są ułożone w kolejności zależności. Tabela „At a glance” jest indeksem.
> Foundation (`F-NN`) to minimalna praca przygotowawcza bez widocznego wyniku; slice (`S-NN`) to pionowy etap, który daje autorowi działającą funkcję.

## Milestone

**M-1: Pierwszy automatyczny piątkowy digest** — Status: done

- **Intent:** Dowieść, że cała faza 1 działa bez nadzoru: digest z filmów i blogów powstaje na serwerze i dociera e-mailem w piątek rano, a błędy pojedynczych pozycji go nie zatrzymują.
- **Source materials:** `context/foundation/prd.md` (v1)
- **Done when:** każdy element F-NN i S-NN poniżej ma status `done`.
- **Scope anchors:** FR-001–FR-005, FR-007–FR-014, US-01. FR-006 jest nice-to-have i pozostaje w `## Parked`.

## Vision recap

Autor śledzi twórców AI / dev-tooling, ale nie przegląda ich treści systematycznie, więc przegapia wartościowe materiały. Chce nie przegapiać istotnych filmów bez sprawdzania YouTube'a i raz w tygodniu, w piątek rano, decydować, co warto obejrzeć. Wartość daje połączenie werdyktu watch/skim/skip liczonego pod profil odbiorcy, jednej tygodniowej porcji z wybranej listy twórców, własnego archiwum i braku dodatkowych kosztów.

## North star

**S-07: Autor dostaje digest e-mailem w piątek do 9:00, bez ręcznego uruchamiania** — to dosłownie główne kryterium sukcesu z PRD; dopiero ten etap dowodzi, że produkt działa bez nadzoru.

> „North star” oznacza tu najmniejszy kompletny etap, którego dostarczenie dowodzi głównej hipotezy produktu. Umieszczamy go tak wcześnie, jak pozwalają zależności, bo reszta ma znaczenie tylko wtedy, gdy on działa.

## At a glance

| ID   | Change ID                | Outcome (autor może …)                                                  | Prerequisites | PRD refs                       | Status   |
| ---- | ------------------------ | ----------------------------------------------------------------------- | ------------- | ------------------------------ | -------- |
| F-01 | server-transcript-probe  | (foundation) wiadomo, czy transkrypty da się pobrać z docelowego serwera | —             | FR-004, Open Question 2        | done     |
| F-02 | gated-server-deploy      | (foundation) scalona zmiana trafia na serwer tylko po przejściu sprawdzeń | F-01          | FR-012, NFR: piątek do 9:00    | done     |
| F-03 | transcript-home-proxy    | (foundation) transkrypty pobierają się z docelowego serwera przez pośrednika w sieci domowej autora | F-01          | FR-004, Open Question 2        | done     |
| S-01 | first-video-fetch        | skonfigurować kanały i filtry oraz ręcznie zebrać nowe filmy            | —             | FR-001, FR-003                 | done     |
| S-02 | add-source-command       | dodać źródło jedną komendą, podając jego URL                            | S-01          | FR-002                         | done     |
| S-03 | video-transcripts        | pobrać i zachować transkrypt zebranego filmu, także mechanizmem zapasowym | F-03, S-01    | FR-004, FR-014                 | done |
| S-04 | video-verdict-summary    | streścić pojedynczy film z werdyktem i stroić prompt na wyniku          | S-03          | FR-005, FR-007, FR-014         | done |
| S-05 | markdown-weekly-digest   | zbudować na dysku digest wszystkiego od poprzedniego digestu            | S-04          | FR-009, US-01                  | done |
| S-06 | digest-email-delivery    | dostać digest e-mailem i ponownie go wysłać jawnym poleceniem           | S-05          | FR-010, FR-011, US-01          | done |
| S-07 | automatic-friday-run     | dostawać digest w piątek do 9:00 bez ręcznego uruchamiania              | S-06, F-02    | FR-003, FR-012, US-01, NFR: piątek do 9:00 | done |
| S-08 | failed-item-retries      | polegać na ponawianiu nieudanych pozycji z limitem prób                 | S-05          | FR-013                         | done |
| S-09 | blog-post-summaries      | dostawać w digeście streszczenia wpisów z blogów                        | S-07          | FR-001, FR-008                 | done |

## Streams

Pomoc w czytaniu: grupuje elementy o wspólnym łańcuchu zależności. Kanoniczna kolejność jest w sekcjach poniżej.

| Stream | Theme                 | Chain                                                      | Note                                                             |
| ------ | --------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------- |
| A      | Przepływ filmów       | `F-01` → `F-03` → `S-01` → `S-03` → `S-04` → `S-05` → `S-06` → `S-07` | Zaczyna od najbardziej ryzykownego założenia i kończy na dowodzie działania. |
| B      | Wdrożenie             | `F-02`                                                     | Dołącza do strumienia A w `S-07`.                                |
| C      | Wygoda źródeł         | `S-02`                                                     | Zależy od `S-01`; może iść równolegle z resztą.                  |
| D      | Odporność             | `S-08`                                                     | Zależy od `S-05`; może iść równolegle z dostarczaniem.           |
| E      | Blogi                 | `S-09`                                                     | Rusza po `S-07`, bo PRD wprowadza blogi po działającym przepływie filmów. |

## Baseline

Stan kodu na 2026-11-06, sprawdzony i potwierdzony przez autora. Foundations nie budują ponownie tego, co już istnieje.

- **Frontend:** partial — nieużywany szablon Next.js w `src/app/`; faza 1 go nie potrzebuje.
- **Backend / API:** absent — nie ma silnika; `package.json` zawiera tylko `next`, `react`, `react-dom`.
- **Data:** absent — nie ma bazy ani schematu; powstają w pierwszym etapie, który ich używa.
- **Auth:** absent — niepotrzebne: jeden użytkownik, dostęp wynika z dostępu do serwera (PRD, Access Control).
- **Deploy / infra:** absent — nie ma `.github/` ani konfiguracji serwera; cel według `tech-stack.md`: własny serwer, automatyczne wdrożenie po scaleniu.
- **Observability:** absent — logi pozycji powstają w etapach, które je zapisują.

## Foundations

### F-01: Sprawdzenie transkryptów na docelowym serwerze

- **Outcome:** (foundation) wiadomo, czy mechanizm podstawowy i zapasowy pobierają transkrypty kilku prawdziwych filmów z docelowego serwera, a wynik jest zapisany.
- **Change ID:** server-transcript-probe
- **PRD refs:** FR-004, Open Question 2
- **Unlocks:** S-03; rozstrzyga blokujące Open Question 2.
- **Prerequisites:** —
- **Parallel with:** S-01, S-02
- **Blockers:** —
- **Unknowns:**
  - Co robimy, jeśli oba mechanizmy zawiodą na serwerze? — Rozstrzygnięte 2026-11-09: oba zawiodły (blokada adresu serwera); dalsza praca w F-03. Owner: autor. Block: no.
- **Risk:** Stoi na początku, bo blokada adresów serwerowych podważyłaby wartość produktu; wymaga dostępu autora do serwera.
- **Status:** done

### F-02: Bramkowane wdrożenie na serwer

- **Outcome:** (foundation) serwer jest przygotowany, a zmiana scalona do głównej gałęzi trafia na niego tylko po przejściu automatycznych sprawdzeń.
- **Change ID:** gated-server-deploy
- **PRD refs:** FR-012, NFR: piątek do 9:00
- **Unlocks:** S-07
- **Prerequisites:** F-01
- **Parallel with:** F-03, S-01, S-02, S-03, S-04, S-05, S-06, S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zależy od F-01, bo negatywny wynik może zmienić serwer; wynik F-01 serwera nie zmienił (obejście w F-03). Bramka powstaje przed automatycznym wdrożeniem, żeby zła zmiana nie zepsuła piątkowego runu.
- **Status:** done

### F-03: Transkrypty z serwera przez pośrednika domowego

- **Outcome:** (foundation) oba mechanizmy pobierania transkryptów na docelowym serwerze łączą się z serwisem wideo przez pośrednika w sieci domowej autora, dostępnego tylko w prywatnej sieci autora; reszta serwera nie korzysta z pośrednika; sprawdzenie z F-01 powtórzone przez pośrednika daje wynik pozytywny, a wynik jest zapisany.
- **Change ID:** transcript-home-proxy
- **PRD refs:** FR-004, Open Question 2
- **Unlocks:** S-03
- **Prerequisites:** F-01
- **Parallel with:** F-02, S-02
- **Blockers:** stale włączone urządzenie domowe z pośrednikiem, przygotowane przez autora (potrzebne do końcowego sprawdzenia na serwerze, nie do planowania).
- **Unknowns:**
  - Czy domowy adres utrzyma się bez blokady przy cotygodniowym ruchu? — Owner: autor. Block: no; zapas to płatny pośrednik z adresami domowymi przez to samo ustawienie.
- **Risk:** Bez niego produkt na serwerze nie ma transkryptów; dodaje zależność od urządzenia w domu autora w czasie piątkowego runu.
- **Status:** done

## Slices

### S-01: Zbieranie nowych filmów

- **Outcome:** Autor może zdefiniować kanały i filtry w pliku konfiguracyjnym oraz ręcznym poleceniem zebrać nowe filmy, bez duplikatów i bez budowania digestu.
- **Change ID:** first-video-fetch
- **PRD refs:** FR-001, FR-003
- **Prerequisites:** —
- **Parallel with:** F-01, F-02
- **Blockers:** —
- **Unknowns:**
  - Skąd pochodzi długość filmu, skoro dane o nowych filmach jej nie podają? — Owner: autor. Block: no.
- **Risk:** Wprowadza silnik działający bez serwera aplikacji i pierwszy zapis danych; filtr długości zależy od otwartego pytania o jej źródło.
- **Status:** done

### S-02: Dodawanie źródła jedną komendą

- **Outcome:** Autor może dodać źródło, podając jego URL; komenda je weryfikuje, więc błąd wychodzi od razu.
- **Change ID:** add-source-command
- **PRD refs:** FR-002
- **Prerequisites:** S-01
- **Parallel with:** F-01, F-02, S-03, S-04, S-05, S-06, S-07, S-08, S-09
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Nie blokuje żadnego etapu, więc może poczekać; zmiana formatu konfiguracji w S-01 wpłynęłaby na tę komendę.
- **Status:** done

### S-03: Transkrypty filmów

- **Outcome:** Autor może pobrać transkrypt zebranego filmu z mechanizmem zapasowym, a transkrypt zostaje zachowany; film bez transkryptu jest oznaczony.
- **Change ID:** video-transcripts
- **PRD refs:** FR-004, FR-014
- **Prerequisites:** F-03, S-01
- **Parallel with:** F-02, S-02
- **Blockers:** —
- **Unknowns:**
  - Czy pobieranie transkryptów działa z docelowego serwera? — Rozstrzygnięte 2026-11-10: nie bezpośrednio; przez pośrednika z F-03 oba mechanizmy działają (deploy/README.md § 12). Owner: autor. Block: no.
- **Risk:** Zależy od zewnętrznego serwisu, który może zmienić zachowanie; dlatego idzie zaraz po F-03.
- **Status:** done

### S-04: Streszczenie filmu z werdyktem

- **Outcome:** Autor może streścić pojedynczy film po polsku, z werdyktem watch/skim/skip i powodem, zachować wynik oraz stroić prompt na prawdziwych filmach.
- **Change ID:** video-verdict-summary
- **PRD refs:** FR-005, FR-007, FR-014
- **Prerequisites:** S-03
- **Parallel with:** F-02, S-02
- **Blockers:** —
- **Unknowns:**
  - Jakie jest zużycie limitów subskrypcji na prawdziwym runie? — Owner: autor. Block: no.
- **Risk:** Tu powstaje wartość digestu; słabe werdykty podważyłyby drugorzędne kryterium sukcesu, więc strojenie poprzedza budowę digestu.
- **Status:** done

### S-05: Tygodniowy digest w Markdownie

- **Outcome:** Autor może zbudować na dysku digest wszystkiego od poprzedniego digestu, oznaczony tygodniem wysyłki i pogrupowany według werdyktu; błąd pozycji nie zatrzymuje budowy.
- **Change ID:** markdown-weekly-digest
- **PRD refs:** FR-009, US-01
- **Prerequisites:** S-04
- **Parallel with:** F-02, S-02
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Zakres „od poprzedniego digestu” zastępuje tydzień kalendarzowy, więc błąd granicy zgubiłby lub powtórzył pozycje.
- **Status:** done

### S-06: Dostarczenie digestu e-mailem

- **Outcome:** Autor może dostać ten sam digest e-mailem jako HTML, a ponowna wysyłka wskazanego tygodnia wymaga jawnego polecenia.
- **Change ID:** digest-email-delivery
- **PRD refs:** FR-010, FR-011, US-01
- **Prerequisites:** S-05
- **Parallel with:** F-02, S-02, S-08
- **Blockers:** —
- **Unknowns:**
  - Czy wiadomości z wybranej skrzynki nadawczej trafiają do skrzynki odbiorczej, a nie do spamu? — Owner: autor. Block: no.
- **Risk:** Digest może powstać, ale nie dotrzeć; ten etap sprawdza dostarczenie, zanim wejdzie automat.
- **Status:** done

### S-07: Automatyczny piątkowy run

- **Outcome:** Autor dostaje digest w piątek do 9:00 czasu Europe/Warsaw bez ręcznego uruchamiania; nowe pozycje są zbierane codziennie, powtórzenie runu nie streszcza ani nie wysyła drugi raz, błąd runu wysyła e-mail, a niezależne sprawdzenie alarmuje, gdy do piątku 9:00 digest nie wyszedł.
- **Change ID:** automatic-friday-run
- **PRD refs:** FR-003, FR-012, US-01, NFR: piątek do 9:00
- **Prerequisites:** S-06, F-02
- **Parallel with:** S-02, S-08
- **Blockers:** —
- **Unknowns:**
  - Jak działa niezależne sprawdzenie, żeby przeżyło awarię głównego runu i nie kosztowało ponad już opłacane usługi? — Owner: autor. Block: no.
- **Risk:** Niedziałający harmonogram nie wyśle żadnego błędu, więc sygnał musi pochodzić z niezależnego sprawdzenia (FR-012); samo sprawdzenie też może przestać działać.
- **Status:** done

### S-08: Ponawianie nieudanych pozycji

- **Outcome:** Autor może polegać na tym, że nieudane pozycje są ponawiane w kolejnym runie do limitu prób, a po jego wyczerpaniu pozycja trafia raz do sekcji „Bez transkryptu”.
- **Change ID:** failed-item-retries
- **PRD refs:** FR-013
- **Prerequisites:** S-05
- **Parallel with:** F-02, S-02, S-06, S-07, S-09
- **Blockers:** —
- **Unknowns:**
  - Jaki jest limit prób dla nieudanych pozycji? — Owner: autor. Block: no.
- **Risk:** Bez limitu film bez napisów wracałby do digestu bez końca; zależy od S-05, bo tam ma się pojawić wynik.
- **Status:** done

### S-09: Streszczenia wpisów z blogów

- **Outcome:** Autor może zdefiniować blogi w konfiguracji i dostawać w digeście streszczenia ich wpisów, także gdy kanał bloga podaje tylko fragment tekstu.
- **Change ID:** blog-post-summaries
- **PRD refs:** FR-001, FR-008
- **Prerequisites:** S-07
- **Parallel with:** S-02, S-08
- **Blockers:** —
- **Unknowns:**
  - Czy blogi dostają werdykt jak filmy? — Owner: autor. Block: no.
- **Risk:** Idzie po działającym przepływie filmów zgodnie z FR-008; pełna treść ze strony może wymagać obsługi różnych układów blogów.
- **Status:** done

## Backlog Handoff

| Roadmap ID | Change ID               | Suggested issue title                        | Ready for `/10x-plan` | Notes                                    |
| ---------- | ----------------------- | -------------------------------------------- | --------------------- | ---------------------------------------- |
| F-01       | server-transcript-probe | Sprawdzić transkrypty na docelowym serwerze  | no                    | Zrobione 2026-11-09: adres serwera blokowany (deploy/README.md § 12); dalej F-03 |
| F-02       | gated-server-deploy     | Wdrażać na serwer po przejściu sprawdzeń     | done                  | Zrobione 2026-11-10: kroki właściciela z deploy/README.md § 13; wdrożenia po zielonym sprawdzeniu działają, cofnięcie przećwiczone |
| F-03       | transcript-home-proxy   | Pobierać transkrypty z serwera przez pośrednika domowego | done         | Zrobione 2026-11-10: kroki właściciela z deploy/README.md § 14; sonda z serwera przez pośrednika 8/8 ok (§ 12) |
| S-01       | first-video-fetch       | Zbierać nowe filmy z konfigurowanych kanałów | done                  | Zarchiwizowane; PR otwarty, wynik niesprawdzony na prawdziwym YouTube, decyzja o kluczu przed scaleniem (wiersz 4.10) |
| S-02       | add-source-command      | Dodawać źródło jedną komendą                 | done                  | Zarchiwizowane 2026-11-07; scalane przez PR po zielonym CI; otwarte potwierdzenie autora (wiersz 4.10) |
| S-03       | video-transcripts       | Pobierać i zachowywać transkrypty filmów     | done                  | Zarchiwizowane 2026-11-10; scalane przez PR po zielonym `ci-local`, wdrażane automatycznie. Otwarte wiersze właściciela 5.10 (ryzyko warunków YouTube, wpis do PRD), 5.11 (SQLite zamiast plików, ponowienie `no_captions` po 48 h), 5.12 (pierwsze `pnpm run transcripts` na `data/`). Follow-upy 9–12 z wyzwalaczami S-07/S-08 |
| S-04       | video-verdict-summary   | Streszczać film z werdyktem                  | done                  | Zarchiwizowane 2026-11-10; scalane przez PR po zielonym `ci-local`, wdrażane automatycznie. Komenda `pnpm run summarise [<video-id>] [--force]`, tabela `summaries` (migracja 0003), obraz tylko z Claude z SDK 2.1.322. Otwarte wiersze właściciela 5.8 (jakość werdyktów, `tuning.md`), 5.9 (ścieżka `CLAUDE_CODE_OAUTH_TOKEN`, S-07), 5.10 (retencja), 5.11 (odstępstwa od planu roboczego), 5.12 (`minimumReleaseAgeExclude`), 5.13 (zachować lub przywrócić `data/ai-digest.db`). Follow-upy 1–8 |
| S-05       | markdown-weekly-digest  | Budować tygodniowy digest w Markdownie       | done                  | Zarchiwizowane 2026-11-11; scalane przez PR po zielonym `ci-local`, wdrażane automatycznie. Komenda `pnpm run build-digest`, tabele `digests`/`digest_items` (migracja 0004), plik `digest/<rok>-W<tydzień>.md`. Otwarte wiersze właściciela 4.13 (pierwszy prawdziwy digest, jednorazowy próg), 4.14 (odstępstwa od § 5 planu roboczego). Follow-upy 1, 2, 8 → S-06; 3, 4 → S-08 |
| S-06       | digest-email-delivery   | Wysyłać digest e-mailem i ponawiać wysyłkę   | done                  | Zarchiwizowane 2026-11-11; scalane przez PR po zielonym `ci-local`, wdrażane automatycznie. Komenda `pnpm run send [<YYYY-Www>]` (nodemailer, markdown-it z `html: false`), kolumna `digests.send_started_at` (migracja 0006); wysyłka automatyczna najwyżej raz, ponowna tylko z jawnym tygodniem. Wysyłka na serwerze NIEAKTYWNA, dopóki właściciel nie doda sześciu zmiennych SMTP (deploy/README.md § 7). Otwarte wiersze właściciela 4.12 (aktywacja), 4.13 (skrzynka, nie spam), 4.14 (decyzje produktowe), 4.15 (markdown-it zamiast `marked`). Follow-upy 3, 4 → S-07; 1 przy edycji `render.ts`/`weekEntries`; 2 przy pierwszej prawdziwej wysyłce |
| S-07       | automatic-friday-run    | Uruchamiać digest automatycznie w piątek     | done                  | Zarchiwizowane 2026-11-11; scalane przez PR po zielonym `ci-local`, wdrażane automatycznie. Jednostki systemd w repo (`deploy/systemd/`: codziennie `fetch` → `transcripts` → `summarise`, w piątek `build-digest` → `send`, osobne sprawdzenie wysyłki), komendy `notify-failure` i `check-sent`, `ad-ops runs`; bez migracji. Timery NIC nie robią, dopóki właściciel ich nie zainstaluje i nie włączy (deploy/README.md § 15). Otwarte wiersze właściciela 5.10 (instalacja, `systemctl --version` ≥ 251, włączenie trzech timerów), 5.11 (próbny e-mail alarmu), 5.12 (pierwszy codzienny run), 5.13 (pierwszy piątek do 9:00), 5.14 (sprawdzenie na tym samym VPS a FR-012), 5.15 (godziny, polityka pominiętego piątku, 7-dniowa granica). Follow-upy w `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md`; #1 odświeżanie metadanych filmów z wyzwalaczem „before 2026-12-10” (30 dni po pierwszym pobraniu na serwerze) |
| S-08       | failed-item-retries     | Ponawiać nieudane pozycje z limitem prób     | done                  | Zarchiwizowane 2026-11-11; scalane przez PR po zielonym `ci-local`, wdrażane automatycznie. Limit 3 nieudanych prób na pozycję i etap (`ATTEMPT_LIMIT`), 429/autoryzacja się nie liczą; tabela `summary_failures` (migracja 0005); wyczerpane pozycje raz w „Bez transkryptu” (porażka streszczenia z dopiskiem „— nie udało się streścić”). Otwarte wiersze właściciela 4.11 (limit 3), 4.12 (zatrzymanie na 429 a zasada PRD), 4.13 (brzmienie dopisku). Żaden slice nie zależy od S-08. Follow-upy 2, 4 → S-07; 7 → S-06 |
| S-09       | blog-post-summaries     | Streszczać wpisy z blogów                    | done                  | Zarchiwizowane 2026-11-12; ostatni slice roadmapy (M-1). Scalane przez PR po zielonym `ci-local`, wdrażane automatycznie. `fetch` zbiera wpisy z feedów (linia `blogs:`, tekst z feedu, strona wpisu gdy feed daje fragment), `summarise` streszcza do 15 wpisów na run po filmach, digest ma sekcję „📝 Blogi”; tabela `post_texts` (migracja 0007, tylko do przodu; obraz sprzed niej odmawia bazy v7). Zmieniony wrapper (`fetch-blogs-failed`): działa dopiero po ponownej instalacji przez właściciela (deploy/README.md § 15). Otwarte wiersze właściciela 5.8 (werdykt dla wpisów, pytanie 5), 5.9 (pierwszy codzienny run z wpisami), 5.10 (pierwszy digest z „📝 Blogi”), 5.11 (ponowna instalacja wrappera). Follow-upy w `context/archive/2026-11-12-blog-post-summaries/follow-ups/review-fixes.md`; #12 podbicie fast-xml-parser z wyzwalaczem „2026-11-26 albo następna zmiana zależności” |

## Open Roadmap Questions

1. **Czy nienadzorowane użycie subskrypcji asystenta AI jest dozwolone i mieści się w limitach, a logowanie na serwerze jest trwałe?** — Rozstrzygnięte 2026-11-06: autor wybiera subskrypcję z długoterminowym tokenem. Zasady dostawcy nie dają wyraźnej zgody na ten przypadek; ryzyko przyjęte świadomie. Zużycie limitów do zmierzenia na pierwszym prawdziwym runie. Owner: autor. Block: no.
2. **Czy pobieranie transkryptów działa z docelowego serwera?** — Rozstrzygnięte 2026-11-09 (F-01): nie bezpośrednio, adres serwera jest blokowany; pobieranie idzie przez pośrednika w sieci domowej autora (F-03), sprawdzone na serwerze 2026-11-10. Owner: autor. Block: no.
3. **Skąd pochodzi długość filmu, skoro dane o nowych filmach jej nie podają?** — Owner: autor. Block: no; do rozstrzygnięcia w S-01.
4. **Jaki jest limit prób dla nieudanych pozycji?** — Owner: autor. Block: no; do rozstrzygnięcia przy planowaniu S-08.
5. **Czy blogi dostają werdykt jak filmy?** — Owner: autor. Block: no; rozstrzygnięte tymczasowo w S-09 (2026-11-12): wpisy mają werdykt w sekcji „📝 Blogi”; do potwierdzenia przez autora (wiersz 5.8 S-09).
6. **Jak autor dowie się, że długoterminowy token subskrypcji zbliża się do wygaśnięcia?** — Owner: autor. Block: no; do rozstrzygnięcia przy planowaniu S-07.

## Parked

- **Aplikacja web (UI)** — Why parked: PRD Non-Goals; osobny etap roadmapy (plan §8), kandydat na kolejny kamień milowy.
- **Obsługa wielu użytkowników** — Why parked: PRD Non-Goals; produkt służy jednej osobie.
- **Alerty w czasie rzeczywistym** — Why parked: PRD Non-Goals; rytmem produktu jest tygodniowy digest.
- **Źródła wideo spoza YouTube'a** — Why parked: PRD Non-Goals.
- **Synchronizacja digestów z Obsidianem** — Why parked: PRD Non-Goals.
- **Zmiana modelu dla pojedynczego runu (FR-006)** — Why parked: PRD Non-Goals; nice-to-have, w MVP wystarcza jeden model domyślny.
- **Własna transkrypcja audio** — Why parked: PRD Non-Goals; filmy bez napisów trafiają do sekcji „Bez transkryptu”.
- **Przeszukiwanie archiwum** — Why parked: FR-014; faza 1 tylko przechowuje dane, przeszukiwanie dochodzi w fazie 2.

## Milestone History

(Tylko dopisywanie. Pusta przy pierwszym kamieniu milowym.)

- **M-1: Pierwszy automatyczny piątkowy digest** (`first-automatic-friday-digest`) — zamknięty 2026-11-12. Silnik fazy 1 działa na serwerze bez nadzoru: filmy i blogi, transkrypty przez pośrednika domowego, streszczenia z werdyktem, tygodniowy digest i e-mail, harmonogram dzienny i piątkowy z kontrolą; wszystkie F-01–F-03 i S-01–S-09 zrobione. Obserwacje pierwszego prawdziwego piątkowego wysłania (wiersze S-07 5.13, S-09 5.10) przypadają na 2026-11-20. Następny kamień milowy: faza 2 (aplikacja web) — otwierany po PRD fazy 2.

## Done

(Pusta przy pierwszym wygenerowaniu; wpisy dodaje `/10x-archive`.)

- **F-01: (foundation) wiadomo, czy transkrypty da się pobrać z docelowego serwera** — Archived 2026-11-08 → `context/archive/2026-11-08-server-transcript-probe/`; wynik z serwera 2026-11-09: zablokowane (deploy/README.md § 12). Lesson: —.
- **S-01: Autor może zdefiniować kanały i filtry w pliku konfiguracyjnym oraz ręcznym poleceniem zebrać nowe filmy, bez duplikatów i bez budowania digestu.** — Archived 2026-11-07 → `context/archive/2026-11-07-first-video-fetch/`. Lesson: —.
- **S-02: Autor może dodać źródło, podając jego URL; komenda je weryfikuje, więc błąd wychodzi od razu.** — Archived 2026-11-07 → `context/archive/2026-11-07-add-source-command/`. Lesson: —.
- **F-02: (foundation) scalona zmiana trafia na serwer tylko po przejściu sprawdzeń** — Archived 2026-11-09 → `context/archive/2026-11-09-gated-server-deploy/`; kroki właściciela zrobione 2026-11-10 (deploy/README.md § 13): pierwsze automatyczne wdrożenie, przećwiczone cofnięcie i powrót, wdrożenie, weryfikacja i cofnięcie w profilu autonomicznego runu. Lesson: —.
- **F-03: (foundation) transkrypty pobierają się z docelowego serwera przez pośrednika w sieci domowej autora** — Archived 2026-11-09 → `context/archive/2026-11-09-transcript-home-proxy/`; kroki właściciela zrobione 2026-11-10 (deploy/README.md § 14): pośrednik na stale włączonym urządzeniu w prywatnej sieci autora, sonda z serwera przez pośrednika 8/8 ok (§ 12). Lesson: —.
- **S-03: Autor może pobrać transkrypt zebranego filmu z mechanizmem zapasowym, a transkrypt zostaje zachowany; film bez transkryptu jest oznaczony.** — Archived 2026-11-10 → `context/archive/2026-11-10-video-transcripts/`. Lesson: —.
- **S-04: Autor może streścić pojedynczy film po polsku, z werdyktem watch/skim/skip i powodem, zachować wynik oraz stroić prompt na prawdziwych filmach.** — Archived 2026-11-10 → `context/archive/2026-11-10-video-verdict-summary/`. Lesson: —.
- **S-05: Autor może zbudować na dysku digest wszystkiego od poprzedniego digestu, oznaczony tygodniem wysyłki i pogrupowany według werdyktu; błąd pozycji nie zatrzymuje budowy.** — Archived 2026-11-11 → `context/archive/2026-11-11-markdown-weekly-digest/`. Lesson: —.
- **S-08: Autor może polegać na tym, że nieudane pozycje są ponawiane w kolejnym runie do limitu prób, a po jego wyczerpaniu pozycja trafia raz do sekcji „Bez transkryptu”.** — Archived 2026-11-11 → `context/archive/2026-11-11-failed-item-retries/`. Lesson: —.
- **S-06: Autor może dostać ten sam digest e-mailem jako HTML, a ponowna wysyłka wskazanego tygodnia wymaga jawnego polecenia.** — Archived 2026-11-11 → `context/archive/2026-11-11-digest-email-delivery/`; wysyłka na serwerze nieaktywna do dodania zmiennych SMTP przez właściciela (deploy/README.md § 7). Lesson: —.
- **S-07: Autor dostaje digest w piątek do 9:00 czasu Europe/Warsaw bez ręcznego uruchamiania; nowe pozycje są zbierane codziennie, powtórzenie runu nie streszcza ani nie wysyła drugi raz, błąd runu wysyła e-mail, a niezależne sprawdzenie alarmuje, gdy do piątku 9:00 digest nie wyszedł.** — Archived 2026-11-11 → `context/archive/2026-11-11-automatic-friday-run/`; timery nieaktywne do instalacji przez właściciela (deploy/README.md § 15). Lesson: —.
- **S-09: Autor może zdefiniować blogi w konfiguracji i dostawać w digeście streszczenia ich wpisów, także gdy kanał bloga podaje tylko fragment tekstu.** — Archived 2026-11-12 → `context/archive/2026-11-12-blog-post-summaries/`; wrapper działa po ponownej instalacji przez właściciela (deploy/README.md § 15). Lesson: —.

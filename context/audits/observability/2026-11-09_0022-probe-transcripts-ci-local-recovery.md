---
type: observability-audit
date: 2026-11-09 00:22
mode: audit
commit: 2853e38
branch: docs/observability-audit-2026-11-08-pending-f01
dirty_tree: false
areas: [probe-transcripts, ci-local-recovery]
area_source: arguments
runtime_proof: not-run
error_tracker: none (terminal stdout/stderr, exit codes, journald via logger in ad-ops-root, .ci-local/<sha>/ logs, GitHub commit status ci-local)
previous_report: context/audits/observability/2026-11-08_2112-ci-local.md  # on the unmerged branch of PR #13 (docs/observability-audit-2026-11-08-ci-local)
findings: { critical: 0, high: 1, medium: 6, low: 6 }
---

# Audyt obserwowalności — sonda transkryptów i odzyskiwanie lokalnego CI (2026-11-09)

Audyt zamyka run `2026-11-08-pending-f01` (PR #15 `ci-local-pending-recovery`, PR #16 `server-transcript-probe`,
main `2853e38`). Obszary podał wywołujący (argumenty). Tryb statyczny: bez `--runtime`, bez kontaktu z serwerem
(żadnego `ssh ad-ops`), bez Dockera i bez postów statusu.

## 1. TL;DR

- **Brak ścieżki do fałszywego werdyktu `ok` w sondzie** (0 CRITICAL): `ok` wymaga niepustego tekstu
  transkryptu (`probePrimary`: `chars === 0` → `error`; `probeFallback`: plik `.vtt` z treścią cue).
- **Sonda gubi sygnał blokady w dwóch miejscach**, więc wynik serwera może wyglądać łagodniej, niż jest:
  - `probeFallback` sprawdza `timedOut` przed regexami blokady, więc dławienie kończące się zabiciem po 90 s daje
    `error timeout`, a stderr z 429 czy „not a bot” przepada (P1);
  - `youtube-transcript` po cichu połyka porażkę ścieżki InnerTube (`fetchViaInnerTube` → `catch { return undefined }`).
    Gdy scraping strony się uda, wiersz mówi `ok`, choć obserwacja widziała `LOGIN_REQUIRED` albo 429 (P2).
- **Kod wyjścia 1 znaczy sześć rzeczy** (`cmd_probe_transcripts`: `0 | 1) exit "$prc"` i wszystkie gałęzie infrastruktury
  → `exit 1`): werdykt „któraś para nie ok”, crash silnika przed pierwszym wierszem, brak `APP_TAG`, brak obrazu,
  timeout, OOM. Runbook § 12 każe zapisać `exit=$?` (P3). Demon Dockera, który nie odpowiada, jest raportowany jako
  „image not present; pull it” (P4).
- **F3 z poprzedniego audytu: naprawione.** **F2: częściowo.** Tożsamość przebiegu jest w blokadzie i w opisie pending,
  a przejęcie martwej blokady zamyka pending. Zostały jednak dwie dziury:
  - przebieg `--no-status`, który przejmie blokadę martwego przebiegu ze statusem, nadpisuje jej rekord i sha
    wiszącego pending ginie na zawsze (C1, HIGH);
  - po restarcie Maca test `kill -0` może trafić w obcy proces z tym samym pid i zablokować CI (C2).

## 2. Model przechwytywania

Trackera błędów nie ma w żadnym z obszarów. Sygnały docierają do człowieka tak:

- **Sonda (obszar 1):**
  - Mac → `ssh ad-ops probe-transcripts` → `deploy/ops/ad-ops` (ForceCommand, walidacja znaków, `exec sudo -n`) →
    `deploy/ops/ad-ops-root` `cmd_probe_transcripts`: `read_tag APP_TAG`, `docker image inspect`, potem
    `timeout --kill-after=10 900 docker run --rm --name ad-ops-probe --pull never … --memory 1g … probe-transcripts`.
  - W kontenerze `ENTRYPOINT tsx src/core/cli.ts`, w nim `runProbeTranscripts` (`src/core/run-probe-transcripts.ts`):
    4 filmy (`PROBE_VIDEOS`) razy `probePrimary` (`src/core/transcripts/primary.ts`, youtube-transcript 1.3.1 z
    obserwującym `fetch`) i `probeFallback` (`src/core/transcripts/fallback.ts`, yt-dlp 2026.10.26 z `Dockerfile`).
  - Wynik to wiersze `video=… result=…` na stdout i dwa wiersze `summary`. Kod wyjścia: 0 / 1 / 2 (`cli.ts`
    `main().then`, odrzucenie `main` → 2).
  - Człowiek widzi terminal SSH. Na serwerze `ad-ops-root` `audit` pisze do journald tylko polecenie i
    `result exit=<rc>`, bez wierszy wyniku.
  - Zapis prawdy to ręczne wklejenie do `deploy/README.md` § 12 „Wyniki” (tabela + blok kodu).
  - Tożsamość wdrożenia: `app_tag=<sha>` jest drukowany przed sondą. Obraz przypina wersje yt-dlp i youtube-transcript,
    więc sha obrazu wystarcza, żeby je odtworzyć.
- **Lokalne CI (obszar 2):** `scripts/ci-local.sh`. Kanały: terminal (fd 4 przy błędach w zadaniu), kod wyjścia
  0/1/2/3, `.ci-local/<sha>/summary` + `<job>.log`, status GitHuba `ci-local` (`post_status_to`).
  - Granica: `trap cleanup EXIT` + `trap 'exit 130' INT TERM`.
  - Nowe po PR #15:
    - rekord blokady `"<pid> <sha> <start> <mode>"` zapisywany przez rename;
    - opis pending `running: <jobs> (run <sha12>-<pid>, start <UTC>)`;
    - `recover_dead` wysyła `error: interrupted` na sha martwego przebiegu, gdy jego pending jest nadal najnowszy;
    - `cleanup` ponawia bezpiecznikowe `error` (`post_final`) i przy porażce pisze `LEFT PENDING` na fd 4 oraz
      `left-pending …` do `summary`.
  - Konsument statusu: `ci-status.sh` skilla (lokalny, poza repo) nadal nie ma progu wieku. Jest na to follow-up w
    `context/archive/2026-11-08-ci-local-pending-recovery/follow-ups/review-fixes.md`.

## 3. Co dociera do sygnału (statycznie, z odczytu kodu)

| Kształt awarii | Kod wyjścia | Co widzi właściciel | Werdykt |
|---|---|---|---|
| Serwer dostaje 429/403/captcha/„not a bot” w youtube-transcript i ścieżka nie odzyskuje | 1 | `result=blocked detail="…"` | dobry |
| InnerTube zablokowane, scraping strony działa | 0 | `result=ok`, ani słowa o blokadzie InnerTube | **ukryta degradacja** (P2) |
| yt-dlp dławiony aż do zabicia po 90 s | 1 | `result=error detail="timeout after 90000 ms"` | **źle sklasyfikowany** (P1) |
| Odpowiedź playera bez napisów (cicha blokada) | 1 | `no_captions … suspect`, w podsumowaniu `blocked=0` | słaby, łagodzi go runbook (P7) |
| Crash silnika przed pierwszym wierszem (import, tsx) | 1 | stack/komunikat, zero wierszy, `exit=1` jak werdykt | mylący kod (P3) |
| Brak `APP_TAG` / brak obrazu / timeout 900 s / 137 / docker 125 | 1 | jedna linia na stderr | mylący kod (P3) |
| Demon Dockera nie odpowiada | 1 | „image … not present; pull it” | **zła diagnoza** (P4) |
| OOM kontenera albo kill-after | 1 | „killed (exit 137: timeout kill … or the 1g memory limit)” + częściowe wiersze bez `summary` | niejednoznaczny (P5) |
| ci-local: SIGKILL przebiegu ze statusem, potem przebieg ze statusem | — | `error: interrupted (run …, started …)` na martwym sha | dobry (F2 naprawione w tym kształcie) |
| ci-local: SIGKILL przebiegu ze statusem, potem przebieg `--no-status` | 0 | jedna linia stderr; rekord nadpisany | **pending na zawsze** (C1) |
| ci-local: restart Maca, pid z rekordu zajęty przez obcy proces | 3 | „another ad-ci run (pid N) holds” | **zablokowane CI, mylący komunikat** (C2) |
| ci-local: GitHub odrzuca bezpiecznikowe `error` dwa razy | 3 | `LEFT PENDING … <gh stderr>` na fd 4 + `left-pending` w `summary` | dobry (F3 naprawione) |

## 4. Systemowe przyczyny źródłowe

1. **Klasyfikator kończy się na pierwszym pasującym fakcie, a nie na najmocniejszym.** W `probeFallback` timeout
   wygrywa ze stderr. W `probePrimary` sukces wygrywa z zaobserwowaną blokadą. Każda kolejność była lokalnie
   rozsądna („najpierw to, co pewne”), ale w obu przypadkach odpada sygnał, po który sonda istnieje. Wyjaśnia P1, P2 i P7.
2. **Jeden kod wyjścia na „sonda coś powiedziała” i „sonda nie ruszyła”.** `cmd_probe_transcripts` przepuszcza 0/1
   z kontenera i mapuje całą resztę na 1, a `docker image inspect … >/dev/null 2>&1` wyrzuca przyczynę. Wyjaśnia P3,
   P4, P5 i P8.
3. **Stan „który sha wisi” żyje w jednym, nadpisywanym rekordzie blokady.** Naprawa F2 odczytuje rekord tylko w chwili
   przejęcia. Każda ścieżka, która go nie skonsumuje (taker `--no-status`, błąd odczytu gh, nieudany post), traci go
   bezpowrotnie. Wyjaśnia C1, C3 i C4.
4. **Żywotność blokady oceniana samym pid.** `kill -0` nie odróżnia przebiegu CI od dowolnego procesu z tym samym
   numerem. Wyjaśnia C2.

## 5. Ustalenia

Symbole zamiast numerów wierszy (commit `2853e38`).

### Obszar 1 — sonda transkryptów

| # | Lokalizacja | Kategoria | Waga | Co dzieje się na serwerze | Kierunek poprawki |
|---|---|---|---|---|---|
| P1 | `src/core/transcripts/fallback.ts` `probeFallback` (gałąź `if (outcome.timedOut)` przed `BLOCKED.test(outcome.stderr)`) | flattened-response | medium | Serwer z IP centrum danych dławiony przez YouTube (wolne odpowiedzi, ponowienia przy `--socket-timeout 15`, rozwiązywanie wyzwania JS) dochodzi do zabicia po 90 s. Wiersz mówi `error detail="timeout after 90000 ms"`, a zebrany stderr z `HTTP Error 429` czy „Sign in to confirm” jest odrzucany. Właściciel wpisuje „sieć/timeout” zamiast „blokada IP”. Test `a timed out run -> error 'timeout'` utrwala tę kolejność, bo podaje pusty stderr. | Najpierw klasyfikować stderr (BLOCKED/UNAVAILABLE), a timeout dopisywać do detail; albo dołączyć ostatnią linię `ERROR:`/`WARNING:` do detail timeoutu. Test: timeout + stderr z 429 → `blocked`. |
| P2 | `src/core/transcripts/primary.ts` `probePrimary` (gałąź sukcesu ignoruje `obs`) + `youtube-transcript` `fetchViaInnerTube` (`catch { return undefined }`, `if (!resp.ok) return undefined`) | swallowed | medium | Z serwera InnerTube (klient Android) dostaje `LOGIN_REQUIRED` albo 429, biblioteka cicho przechodzi na scraping `/watch` i ten działa. Wiersz `result=ok` ukrywa, że pierwsza ścieżka mechanizmu jest już zablokowana. F-01 zapisze „podstawowy działa”, a pierwsze zaostrzenie po stronie YouTube przełączy go w `blocked` bez wcześniejszego śladu. | Przy `ok` dopisać `path=innertube\|watch` i `note="innertube <status>"`, gdy obserwacja zawiera blokadę. Kolumna w § 12 albo uwaga w „Wniosek”. |
| P3 | `deploy/ops/ad-ops-root` `cmd_probe_transcripts` (`0 \| 1) exit "$prc"`, wszystkie gałęzie infrastruktury `exit 1`) + `src/core/cli.ts` (crash poza `main().catch` daje node exit 1) | flattened-response | medium | Runbook § 12 krok 4 każe zanotować `exit=$?`. `1` znaczy zarówno werdykt „któraś para nie ok”, jak i brak `APP_TAG`, brak obrazu, timeout 900 s, 137, docker 125 oraz crash tsx/importu w obrazie, który przechodzi przez `0 \| 1` bez żadnej linii od `ad-ops-root`. Kolumna „Kod wyjścia” w tabeli wyników nie odróżnia „sonda powiedziała nie” od „sonda nie ruszyła”. | Infrastruktura i crash → osobny kod (np. 3). `ad-ops-root` przepuszcza 1 tylko, gdy wyjście zawiera oba wiersze `summary`. Runbook: kod + liczba wierszy `summary`. |
| P4 | `deploy/ops/ad-ops-root` `cmd_probe_transcripts` (i `cmd_status`): `run docker image inspect … >/dev/null 2>&1` | identity-lost | medium | Demon Dockera nie działa albo socket jest niedostępny, a sonda mówi „image … not present; pull it (§ 6)”, `status` zaś `image_present=no`. Właściciel wykonuje pull, który też padnie, i traci czas na złą przyczynę. stderr dockera przepada. | Rozróżnić „brak obrazu” (`No such image`) od reszty i przy reszcie wypisać stderr dockera; albo najpierw `docker info`. |
| P5 | `deploy/ops/ad-ops-root` `cmd_probe_transcripts` gałąź `137)` + `docker run --rm` | identity-lost | low | 137 to OOM (limit 1 g) albo kill-after timeoutu. `--rm` usuwa kontener, więc `.State.OOMKilled` nie da się odczytać. Na terminalu zostają częściowe wiersze bez `summary`, a runbook nie mówi, że takiego przebiegu nie wpisuje się jako wyniku. | Bez `--rm` + `docker inspect --format '{{.State.OOMKilled}}'` przed `rm -f`. Zdanie w § 12: brak dwóch wierszy `summary` = przebieg niepełny. |
| P6 | `src/core/transcripts/fallback.ts` `defaultRunYtDlp` (`child.on("close", (code) => …)` bez `signal`) | identity-lost | low | yt-dlp zabity w kontenerze przez OOM daje `detail="exit null"`, bez nazwy sygnału. | Przekazać `signal` z `close` do `YtDlpOutcome` i do detail. |
| P7 | `src/core/run-probe-transcripts.ts` `runProbeTranscripts` (podsumowanie liczy `no_captions` osobno od `blocked`) | missing-context | low | Cicha blokada (player bez napisów) daje `no_captions … suspect`, a `summary` mówi `blocked=0`. Ryzyko, że ktoś przepisze tylko podsumowanie. Łagodzi to § 12 („`no_captions` z dopiskiem `suspect` … oznacza raczej cichą blokadę”) i tag `suspect`. | W `summary` dodać `suspect=<n>`. |
| P8 | `deploy/ops/ad-ops-root` `cmd_probe_transcripts` (`--name ad-ops-probe`; sprzątanie tylko w gałęziach 124/137) | flattened-response | low | Zerwane SSH lub zabity `ad-ops-root` mogą zostawić kontener o tej nazwie. Następna sonda kończy się `container exited 125` (konflikt nazwy), a przyczyna widoczna jest tylko w stderr dockera. | `docker rm -f ad-ops-probe` przed `docker run`. |
| P9 | `deploy/ops/ad-ops-root` `audit` (journald: tylko polecenie i `result exit=<rc>`) | logged-not-captured | low | Wiersze wyniku nie zostają na serwerze. Zapis § 12 zależy wyłącznie od tego, co właściciel skopiuje z terminala, i nie ma czego porównać później. | `audit` z dwoma wierszami `summary` (bez detail). |

### Obszar 2 — lokalne CI po przerwaniu

| # | Lokalizacja | Kategoria | Waga | Co dzieje się „na produkcji” | Kierunek poprawki |
|---|---|---|---|---|---|
| C1 | `scripts/ci-local.sh` `recover_dead` (gałąź `status != 1`: tylko `echo … >&2`) + bezwarunkowy zapis rekordu (`printf … >"$LOCK.$$.tmp"`, `mv … "$LOCK/pid"`) | swallowed | **high** | Przebieg ship ze statusem zostaje zabity (SIGKILL, timeout narzędzia harnessu), a kolejny przebieg na tym Macu to typowy `--no-status` agenta fazy (kontrakt runu: „phase agents … `--no-status`”). Taker wypisuje jedną linię na stderr w wyjściu narzędzia subagenta i nadpisuje rekord. Informacja, który sha wisi, ginie, następny przebieg ze statusem nie ma już czego odzyskać, a commit zostaje `pending` na zawsze. To ten sam skutek co pierwotne F2. Tak samo kończą gałęzie „cannot read the status” i nieudany post `interrupted`. Test `with --no-status names the dead sha and never calls gh` utrwala ten kształt. | Rekord martwego przebiegu ze statusem, którego nie zamknięto, przenosić do trwałego miejsca (np. `$LOCK.orphans` albo `.ci-local/<dsha>/orphan`), które każdy przebieg ze statusem próbuje zamknąć przy starcie; albo dopisać do `.ci-local/<dsha>/summary` wiersz `left-pending interrupted (run …)`. |
| C2 | `scripts/ci-local.sh` przejęcie blokady: `kill -0 "$holder"` | config | medium | Blokada leży w `~/.cache` i przeżywa restart. Po zaniku zasilania (scenariusz F2) pid z rekordu może należeć do zupełnie innego procesu. Każdy przebieg kończy się wtedy `die "another ad-ci run (pid N) holds …"` kodem 3, przed pending (F5), więc `recover_dead` nigdy nie rusza. CI stoi do ręcznego `rm` blokady, a komunikat wskazuje na nieistniejący przebieg. | Sprawdzać też komendę (`ps -o command= -p "$holder"` zawiera `ci-local.sh`) albo czas startu procesu względem `dstart`. |
| C3 | `scripts/ci-local.sh` `recover_dead` (naprawa leniwa) + `ci-status.sh` skilla (brak progu wieku) | missing-context | medium | Pending zabitego przebiegu zostaje zamknięty dopiero przy następnym przebiegu na tym samym Macu. Do tego czasu `ci-status --watch` czeka godzinę i melduje „pending”. Opis pending ma już run i czas startu, więc człowiek może to rozpoznać, ale automat nie. | Próg wieku w `ci-status.sh` (follow-up skilla, `context/archive/2026-11-08-ci-local-pending-recovery/follow-ups/review-fixes.md`). |
| C4 | `scripts/ci-local.sh` `recover_dead` (`post_status_to … 2>/dev/null \|\| echo warning`) | swallowed | low | Odczyt albo post `interrupted` na martwym sha pada: jedna próba bez ponowienia (inaczej niż `post_final`), stderr gh odrzucony, nic w `summary` ani w logach martwego sha. Kod wyjścia bieżącego przebiegu go nie odzwierciedla. | Użyć ścieżki `post_final` (ponowienie + stderr) i przy porażce zapis z C1. |

## 6. Rekomendowana kolejność poprawek

1. **C1** (+ C4): trwały zapis „sha X zostawiony w pending przez run Y” poza nadpisywanym rekordem blokady, sprawdzany
   przez każdy przebieg ze statusem. Mała zmiana w `recover_dead` i jeden test na sekwencję
   SIGKILL → `--no-status` → status. Zamyka ostatnią drogę do wiecznego pending po naprawie F2.
2. **P1 + P2**: sonda ma udowodnić blokadę IP, więc oba klasyfikatory powinny zachować sygnał blokady (stderr przy
   timeoucie, obserwacja InnerTube przy sukcesie). Warto przed pierwszym przebiegiem na serwerze (F-01 `[human]`), bo
   po nim wynik w § 12 zostanie zapisany według obecnej klasyfikacji.
3. **P3 + P4 + P5**: osobny kod dla „sonda nie ruszyła”, stderr dockera przy inspect, odczyt `OOMKilled`, zdanie w
   § 12 o przebiegu niepełnym. Wszystko w `cmd_probe_transcripts`. Zmiana `ad-ops-root` wymaga ponownej instalacji ops
   przez właściciela (`[human]`), co i tak jest w krokach § 12.
4. **C2**: sprawdzenie komendy procesu przy `kill -0`.
5. **C3**: próg wieku w `ci-status.sh`, czyli zmiana właściciela skilla.
6. P6, P7, P8, P9 przy okazji.

Ograniczenia: detail w wierszu sondy ma 200 znaków (`sanitizeDetail`), a opis statusu 140. Dodatkowe pola muszą być
krótkie. Nowy post na martwym sha (C1) nie może nadpisać nowszego statusu, więc zachować obecny warunek „najnowszy =
pending tego runu”.

## 7. Zmiany od ostatniego audytu

Poprzedni raport obszaru 2: `context/audits/observability/2026-11-08_2112-ci-local.md` na niescalonej gałęzi PR #13
(`origin/docs/observability-audit-2026-11-08-ci-local`, commit `676f1db`). Ostatni raport na `main` to
`2026-11-07_2250-add-source.md`. Jego obszar nie zachodzi na żaden z tych, więc ustaleń nie sprawdzano.
Obszar 1 jest audytowany pierwszy raz.

| Poprzedni id | Status | Dowód |
|---|---|---|
| F1 (reuse przepuszcza `context/**/*.mts`) | fixed | `reuse_from`: `[[ "$f" != context/* \|\| ! "$f" =~ \.(md\|env)$ ]]`, czyli lista dozwolonych (PR #14). |
| F2 (wieczny pending po SIGKILL, brak tożsamości) | **changed** (częściowo naprawione) | Naprawione: rekord `"<pid> <sha> <start> <mode>"` przez rename, opis pending `(run <sha12>-<pid>, start <UTC>)`, `recover_dead` → `error: interrupted (run …, started …)` tylko gdy najnowszy status to pending tego runu (testy `posts error: interrupted on the dead run's sha…`, `leaves the dead sha alone…`). Otwarte: C1 (taker `--no-status` gubi sha), C2 (pid po restarcie), C3 (naprawa leniwa, brak progu w `ci-status.sh`, czyli follow-up skilla). |
| F3 (połknięte bezpiecznikowe `error`, brak „LEFT PENDING”) | **fixed** | `cleanup`: `post_final error …` (jedno ponowienie, stderr drugiej próby w `post_err`), przy porażce `LEFT PENDING on GitHub (status …): <gh stderr>` na fd 4 i `left-pending <context> <msg>` w `summary`. Testy: `says LEFT PENDING on the terminal and in the summary…`, `retries the fallback error once…`, `reports LEFT PENDING on the terminal also when the run died inside a job`. Pozostałość w nowym kodzie to C4 (`recover_dead`), nie `cleanup`. |
| F4 (gh: błąd ≠ 404 → „push it first”, kod 2) | still open | Sprawdzenie sha nadal `gh_ api … 2>/dev/null \|\| true` → `die "GitHub does not know $sha: push it first" 2`. |
| F5 (`die` przed pending bez statusu) | still open | `docker_ info … \|\| die …` i `die` blokady przed `post_status pending`. C2 dokłada do tej klasy nowy wyzwalacz. |
| F6–F13 | not re-checked | Poza zakresem tego audytu (zostają w PR #13). |

## 8. Metoda i ograniczenia

- **Zrobione:**
  - Model przechwytywania i ustalenia z pełnego odczytu kodu: `run-probe-transcripts.ts`, `transcripts/primary.ts`,
    `fallback.ts`, `types.ts`, `probe-videos.ts`, `cli.ts`, `deploy/ops/ad-ops`, `ad-ops-root`, `deploy/README.md`
    § 12, `Dockerfile`, `scripts/image-smoke.sh` (sprawdzenia sondy), `scripts/ci-local.sh` w całości i nazwy testów
    w `scripts/ci-local.test.ts` oraz `src/core/transcripts/fallback.test.ts`.
  - Ręcznie sprawdzone:
    - źródło `node_modules/youtube-transcript/dist/esm/index.js`: `fetchViaInnerTube` połyka błędy i `!resp.ok`
      (P2), a `fetchTranscriptFromTracks` zwracany bez `await` w `try` przenosi `NotAvailableLanguage` do wywołującego
      (klasyfikacja `no_captions` działa);
    - kolejność gałęzi w `probeFallback` (P1);
    - bezwarunkowe nadpisanie rekordu blokady po `recover_dead` (C1);
    - follow-up progu wieku w archiwum zmiany (C3).
- **Nieudowodnione (tryb statyczny, zakaz kontaktu z serwerem):**
  - jak YouTube faktycznie odpowiada adresowi IP serwera (czy blokada przyjdzie jako 429, `LOGIN_REQUIRED`, player
    bez napisów, czy dławienie do timeoutu), więc P1 i P2 to luki możliwe, nie zaobserwowane;
  - rzeczywisty kod `docker run` przy OOM i przy TERM od `timeout` (przekazanie sygnału, 124 a 137);
  - że stdout kontenera dochodzi do terminala SSH w całości przy zabiciu;
  - jak harness agenta zabija Bash po timeoucie narzędzia (TERM czy KILL), od czego zależy realność C1;
  - ponowne użycie pid po restarcie macOS (C2) wywnioskowane, nie odtworzone.
- **Harness sond:** brak (bez `--runtime`).

## Autonomous decisions

- **Obszary:** z argumentów kroku (`area_source: arguments`). Odrzucone: wybór z dokumentów bazowych i
  `AskUserQuestion`. Kontrakt zabrania pytań, a obszary były podane. Co zmieniłoby decyzję: brak argumentów.
- **Dowód w czasie działania:** pominięty (`runtime_proof: not-run`). Krok mówi „static, no --runtime”, a profil § 11
  ustala zamykający audyt jako statyczny. Co zmieniłoby decyzję: `--runtime` i zgoda na Docker bez kontaktu z
  serwerem. P1, P3 i P5 dałoby się wtedy udowodnić lokalnie atrapą yt-dlp i `docker run --memory`.
- **Bez subagentów audytorów:** oba obszary to ok. 650 wierszy kodu plus jedna biblioteka. Przeczytałem je w całości
  sam, a fan-out powieliłby odczyt. Ten sam wybór zrobił poprzedni audyt dla `ci-local`. Co zmieniłoby decyzję:
  obszar obejmujący więcej niż kilka plików.
- **Poprzedni raport:** `previous_report` wskazuje raport `ci-local` z gałęzi PR #13, nie najnowszy na `main`
  (`add-source`). Tak polecił krok, a tylko ten raport pokrywa obszar 2. Co zmieniłoby decyzję: scalenie PR #13.
- **Waga C1 = high, nie critical:** skutek to wieczny pending, czyli brak werdyktu, a nie fałszywa zieleń. To ta sama
  waga co pierwotne F2. Co zmieniłoby decyzję: konsument traktujący pending jako przejście.
- **Sonda bez CRITICAL:** nie znalazłem ścieżki do fałszywego `ok`. Wszystkie luki prowadzą do łagodniejszej albo
  błędnej klasy niż `blocked`, a nie do fałszywego „działa”. Wyjątkiem jest P2: `ok` jest tam prawdziwe, ale ukrywa
  częściową blokadę. Co zmieniłoby decyzję: dowód, że jakaś ścieżka daje `ok` bez transkryptu.

---
type: observability-audit
date: 2026-11-11 22:03
mode: audit
commit: e445f6a
branch: docs/observability-audit-2026-11-11-s07
dirty_tree: false
areas: [scheduled-daily-run, friday-send-and-check]
area_source: arguments
runtime_proof: not-run
error_tracker: none (exit codes → systemd OnFailure= → ai-digest-alert@ → notify-failure mail z dziennikiem jednostki; journald; wiersze w tabelach transcripts/summary_failures/digests)
previous_report: context/audits/observability/2026-11-11_1908-env-outage-retries-unsent-week-send.md
findings: { critical: 0, high: 2, medium: 1, low: 2 }
---

# Audyt obserwowalności — harmonogram dzienny, piątkowa wysyłka i kontrola wysyłki (2026-11-11)

Obszary (z argumentów), zamknięcie runu `2026-11-11-s07` (zmiana `automatic-friday-run`, PR #42, merge `e445f6a`):

- **scheduled-daily-run**: `ai-digest-daily.timer` (05:00 Europe/Warsaw) → `ai-digest-daily.service` → `/usr/local/sbin/ai-digest-run daily` → kontenery `fetch`, `transcripts`, `summarise`; nieudany przebieg ma dać dokładnie jeden mail o błędzie. Kod: `deploy/systemd/ai-digest-daily.{timer,service}`, `deploy/systemd/ai-digest-run.sh` (`mode_daily`, `step`, `lock`, `die`, `finish`, `mode_alert`, `alert_container`, `fallback_image`), `deploy/systemd/ai-digest-alert@.service`, `src/core/run-notify-failure.ts` `runNotifyFailure`, zmiany w `src/core/run-transcripts.ts` / `run-summarise.ts` (`STUCK_AFTER_MS`, `counted=age`).
- **friday-send-and-check**: `ai-digest-friday.timer` (pt 06:00 i 07:30) → `mode_friday` (`weekday_gate`, `build-digest`, `send`), `ai-digest-check.timer` (pt 09:15) → `mode_check` (`timer_line`, `check-sent`); pominięty lub nieudany piątek ma zostać zauważony. Kod: `deploy/systemd/ai-digest-{friday,check}.{timer,service}`, `ai-digest-run.sh` `mode_friday`, `mode_check`, `weekday_gate`, `timer_line`; `src/core/run-check-sent.ts` `runCheckSent`; `src/core/run-send.ts` `runSend` (wiersz `not tried`).

Tryb statyczny, bez `--runtime`. Nic nie było uruchamiane na `data/`, na serwerze ani przeciw prawdziwemu SMTP. Jednostki nie są jeszcze zainstalowane ani włączone na serwerze (wiersze `[human]` 5.10–5.15 planu S-07), a wdrożenie `e445f6a` czeka na awarię GitHub Actions (produkcja na `ab831c5`).

## 1. TL;DR

- **PL-1 (brak harmonogramu) jest zamknięte w kodzie.** Trzy timery, wrapper root i `OnFailure=ai-digest-alert@%n.service` na każdej z trzech usług: każdy kod ≠ 0 (także 3 = wrapper nie mógł uruchomić kroku, oraz zabicie przez `TimeoutStartSec`) daje jeden start alertu i jeden mail z końcówką dziennika *tego* wywołania (`MONITOR_INVOCATION_ID`). Niepotwierdzone na produkcji: instalacja, `enable`, pierwszy przebieg, dostawa maila (zob. § 8).
- **Cały kanał alarmowy to jeden SMTP na tym samym VPS i nie ma nic za nim (OB-1, high).** `ai-digest-alert@` nie ma własnego `OnFailure=` (słusznie — pętla), a `notify-failure` czyta te same sześć zmiennych co `send`. Zła lub nieobecna konfiguracja SMTP w `secrets.env` wycisza jednocześnie: piątkową wysyłkę, mail o jej błędzie i alarm kontroli 09:15. Jedynym śladem jest journald. Część znana (follow-up #7, `[human]` 5.14); nowe jest to, że nic przed `enable` ani w codziennym przebiegu nie sprawdza gotowości SMTP — tylko ręczna próba alarmu z README § 15.
- **Kontrola sprawdza wysyłkę, nie zbieranie (OB-2, high).** `mode_check` drukuje `timer=… enabled= active=`, ale te wiersze nie zmieniają kodu; `runCheckSent` patrzy tylko na `digests.sent_at`. Dzienny timer wyłączony albo nigdy nie startujący nie daje żadnego maila, a piątek wysyła pusty lub chudy digest i kontrola przechodzi na zielono.
- **Kod 1 dziennego przebiegu to codzienny stan, nie wyjątek (OB-3, medium).** `fetch` (jeden kanał), `transcripts` (dowolny `blocked`/`error`) i `summarise` (dowolna porażka) dają 1, a `step` składa je w `WORST`. Przy serwerze blokowanym przez YouTube i regule wieku `STUCK_AFTER_MS` (7 dni + 3 próby) mail o błędzie może przychodzić prawie codziennie, tym samym tematem co pełna awaria (różni je tylko `exit 1/2` w temacie).
- **Pozytywnie:** kod wyjścia wrappera jest czytelny (`run: mode=… step=… exit=… seconds=…`, `app_tag=` w każdym przebiegu — PL-3 częściowo), `die` zawsze daje kod 3 z powodem, alert ma zapasowy obraz, gdy `APP_TAG` jest zepsuty, sekrety są redagowane jednym przebiegiem (najdłuższe najpierw), a stdout i stderr kontenera trafiają do journald, więc SE-8 jest zamknięte przez model przechwytywania.

## 2. Model przechwytywania

- **Środowisko.** Jednorazowe kontenery silnika (`docker run --rm --pull never`, obraz `ghcr.io/vince307/ai-digest:<APP_TAG>`) uruchamiane przez `/usr/local/sbin/ai-digest-run` (`deploy/systemd/ai-digest-run.sh`) z trzech usług `Type=oneshot` (`ai-digest-daily.service` `TimeoutStartSec=3h`, `ai-digest-friday.service` `2h`, `ai-digest-check.service` `10min`), każda z `SyslogIdentifier=ai-digest-run`. `APP_TAG` czytany z `/opt/ai-digest/deploy.env` przy każdym starcie (`read_tag`, tylko 40 hex). Instaluje `deploy/ops/install-ops.sh` (pliki + `daemon-reload`, nigdy `enable`).
- **Tracker błędów:** brak. Granica „do człowieka” to `OnFailure=ai-digest-alert@%n.service` w trzech usługach → `ai-digest-run alert <unit>` (`mode_alert`) → `journalctl _SYSTEMD_INVOCATION_ID=$MONITOR_INVOCATION_ID` (systemd ≥ 251; niżej: ostatnie 6 h jednostki) `| tail -n 500` → kontener `notify-failure --unit --status` (`runNotifyFailure`): temat `AI Digest — błąd: <unit> (exit <status>)` albo `AI Digest — alarm: digest tygodnia nie wyszedł` (check), treść = polskie wprowadzenie + dziennik (≤ 500 linii, ≤ 2000 znaków na linię), redakcja wartości SMTP, `YOUTUBE_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`.
- **Poza granicą:** sam alert (`ai-digest-alert@.service` bez `OnFailure=`), timery (nic nie sprawdza, że elapsują — poza wierszem `timer_line` w `check`), cały VPS i jego wychodzący SMTP (znane, #7).
- **Kod jednostki.** `step` drukuje `run: mode=<m> step=<s> exit=<rc> seconds=<n>` (surowy rc, np. 124 dla `timeout`), składa `rc > 2` do 2 i bierze maksimum w `WORST`; `finish` drukuje `run: mode=<m> exit=<n>`. `die` → `run: mode=<m> <powód>`, kod 3 (brak `APP_TAG`/obrazu/`secrets.env`, blokada zajęta). `weekday_gate` → `missed`, kod 1. Zły plik pośrednika → pominięty tylko `transcripts`, `WORST=3`.
- **Silnik.** `cli.ts` `installFatalHandlers` + `fatalLine` → kod 2; nowe komendy: `check-sent` (kod 1: `not built` / `built, not sent` / `uncertain`; 2: baza) i `notify-failure` (0 wysłano, 1 SMTP, 2 konfiguracja).
- **Logi.** stdout/stderr klienta `docker run` (bez `-d`) → journald jednostki. Nic do pliku. Podgląd zdalny: `ssh ad-ops runs` (stan timerów + ostatnie linie `run:`), tylko na żądanie.
- **Tożsamość wdrożenia.** `run: mode=… app_tag=<sha> start` w każdym przebiegu i w mailu; obraz nadal bez `APP_SHA` w środowisku (PL-3 częściowo).

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Kod jednostki | Journald | Mail | Werdykt |
|---|---|---|---|---|
| `summarise` traci logowanie (token wygasł) | 2 | `step=summarise exit=2`, wiersz auth | 1× „błąd: ai-digest-daily.service (exit 2)” | dobre |
| Jeden kanał YouTube pada albo jeden film `blocked` | 1 | wiersze kroków | 1× ten sam temat z `exit 1`, codziennie póki trwa | zagłuszające (OB-3) |
| `transcripts` przekracza 3600 s | 2 | `step=transcripts exit=124 seconds=3600`; ostatnie wiersze silnika utracone | 1× | dobre, przyczyna z kodu 124 |
| Brak `secrets.env` / obrazu / `APP_TAG` | 3 | `run: mode=daily missing …` | 1× (alert bierze zapasowy obraz; bez `secrets.env` alert też pada) | dobre / cisza (OB-1) |
| Blokada zajęta (poprzedni przebieg wisi) | 3 | `lock busy` | 1× | dobre |
| Piątek: SMTP odrzuca (`send` 1) | 1 | `send: week=… failed … marker=…` | mail o błędzie przez ten sam SMTP — nie dochodzi; 07:30 to samo; 09:15 alarm — nie dochodzi | **cisza (OB-1)** |
| Piątek: zmienne SMTP brak/niepoprawne (`send` 2) | 2 | `send: … SMTP_… missing` | `notify-failure` kod 2, `mode_alert` kod 2; brak maila | **cisza (OB-1)** |
| Piątek nie wystartował (timer wyłączony) | — | nic | 09:15: `check: week=… not built` → 1× alarm | dobre |
| Dzienny timer wyłączony / nie elapsuje | — | nic; `check` drukuje `timer=ai-digest-daily.timer enabled=disabled` | brak; piątek wysyła pusty digest, check kod 0 | **niewidoczne (OB-2)** |
| VPS wyłączony w piątek, start w poniedziałek | 1 (friday, check) | `missed: started on weekday 1 …` | 2× mail (friday + check „digest nie wyszedł”), także gdy tydzień był wysłany | znane (#11), OB-4 |
| Alert sam pada (SMTP, brak obrazu) | 1/2/3 alert@ | `run: mode=alert step=notify-failure exit=…` | brak; nikt nie patrzy | cisza (OB-1) |

## 4. Systemowe przyczyny źródłowe

1. **Jeden kanał, ten sam host, bez sprawdzenia gotowości.** Wysyłka digestu, mail o błędzie i alarm kontroli używają tego samego SMTP z tego samego `secrets.env` na tym samym VPS. To świadoma decyzja (owner, `[human]` 5.14) i rozsądna przy osobistym narzędziu, ale brak jakiegokolwiek „preflightu” SMTP (przed `enable` albo w każdym `daily`) oznacza, że zepsuta konfiguracja wychodzi dopiero w piątek, i to bezgłośnie. Wyjaśnia: OB-1, część OB-4.
2. **Kontrola niezależna patrzy na wynik, nie na żywotność.** `check` odpowiada na „czy tydzień wyszedł”, a nie „czy maszyneria działała przez tydzień”; wiersze stanu timerów są drukowane, lecz nie mają progu. Wyjaśnia: OB-2 (i #7: nic nie pilnuje samego timera kontroli).
3. **Kod wyjścia silnika ma dwa znaczenia, a alert jedno.** Kod 1 silnika znaczy „któraś pozycja się nie udała” (stan normalny przy blokadach YouTube) i „partia stanęła”; wrapper i `OnFailure=` zamieniają oba w ten sam mail. Wyjaśnia: OB-3, OB-5.

## 5. Ustalenia według obszaru

### scheduled-daily-run

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-1 | `deploy/systemd/ai-digest-alert@.service` (brak `OnFailure=`); `deploy/systemd/ai-digest-run.sh` `mode_alert` (`need_secrets` → `die`), `alert_container`; `src/core/run-notify-failure.ts` `runNotifyFailure` (`readMailConfig` → kod 2, `sendMail` → kod 1) | logged-not-captured | high | Gdy SMTP nie działa albo zmienne SMTP w `secrets.env` są niepełne (stan „SMTP nieaktywne” z poprzednich runów, jeśli nie zmieniony przed `enable`), każdy nieudany przebieg kończy się wierszem `notify-failure: mail configuration missing or invalid: …` albo `failed unit=…` w journald jednostki alertu — i niczym więcej. To samo dotyczy piątku: wysyłka, mail o jej błędzie i alarm 09:15 padają razem; człowiek widzi tylko brak digestu w skrzynce, bez przyczyny. Częściowo znane (#7 „outbound SMTP down”, `[human]` 5.14); próba alarmu w README § 15 jest jedyną bramką. | Preflight SMTP: `install-ops.sh` albo `mode_daily` uruchamia `readMailConfig` + `transport.verify()` (bez wysyłki) i drukuje `run: smtp=ok|missing <nazwa>|unreachable`; `ssh ad-ops runs` pokazuje ostatni wynik `mode=alert`. Długofalowo: zewnętrzny heartbeat (#7). |
| OB-3 | `ai-digest-run.sh` `step` (`WORST`), `mode_daily` `finish "$WORST"`; `src/core/run-fetch.ts` (`failed.length > 0` → 1), `src/core/run-transcripts.ts` `runTranscripts` (`return bad ? 1 : 0`), `run-summarise.ts` `runSummarise` | noise | medium | Przy normalnym stanie serwera (YouTube blokuje część żądań, film bez transkryptu czeka do `STUCK_AFTER_MS` + 3 próby ≈ 10 dni) dzienny przebieg kończy się kodem 1 często, może codziennie. Każdy taki dzień to mail „błąd: ai-digest-daily.service (exit 1)” o tej samej formie co pełna awaria; po tygodniu użytkownik przestaje je czytać, a prawdziwa awaria (np. wszystkie filmy `blocked`, `stopped:`) wygląda identycznie. | Rozdzielić „pozycje się nie udały” od „przebieg się nie udał”: alert przy kodzie ≥ 2, przy `stopped:` albo przy kodzie 1 N dni z rzędu; zwykłe kody 1 w podsumowaniu tygodnia (sekcja „⚠️” digestu już istnieje). Na pierwszej linii maila zebrać wiersze `run: … step=… exit=…`. |
| OB-5 | `ai-digest-run.sh` `mode_alert` (`tail -n 500`), `run-notify-failure.ts` `MAX_LINES` | missing-context | low | Długi przebieg dzienny (wiele filmów) przekracza 500 linii: mail zaczyna się w środku `transcripts`, bez wiersza `run: mode=daily app_tag=… start` i bez wyniku `fetch`. Przy zabiciu przez `timeout` ostatnie wiersze silnika (podsumowanie) i tak nie istnieją. Diagnoza możliwa, ale wymaga journald. | Nagłówek maila: wszystkie wiersze `^run: ` z dziennika (zawsze krótkie), potem ogon. |

EF-5 (poprzedni audyt) poszerzone: nowe ścieżki wieku — `runTranscripts` `if (aged) settle([video.id])` i `runSummarise` `store.recordFailure(…)` dla `aged` — leżą poza catchem per film; błąd bazy kończy krok kodem 2 bez podsumowania. Teraz to przynajmniej daje mail (kod 2), więc ważność bez zmian (medium), liczone w § 7, nie jako nowe.

### friday-send-and-check

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-2 | `ai-digest-run.sh` `mode_check` (`timer_line` tylko `echo`), `timer_line`; `src/core/run-check-sent.ts` `runCheckSent` (tylko `digests.sent_at`/`send_started_at`) | coverage-gap | high | Dzienny timer wyłączony (np. po reinstalacji bez `enable`, `disable` przy debugowaniu) albo dzienny przebieg, który nie startuje i nie przechodzi w stan `failed`: żaden mail. Piątek buduje digest z tego, co jest (pusty tydzień też kończy się kodem 0), wysyła go, `check` drukuje `timer=ai-digest-daily.timer enabled=disabled active=inactive` i kończy się kodem 0. Człowiek dostaje „0 warto obejrzeć” bez przyczyny; martwe zbieranie trwa tygodniami. | `check` (albo `check-sent`) kończy się kodem 1, gdy któryś timer nie jest `enabled`/`active` albo gdy ostatni udany `daily` (np. najnowszy `items.seen_at` lub ostatni wiersz `run: mode=daily exit=0|1`) jest starszy niż 48 h; wiersz `check: daily last_ok=<czas>`. |
| OB-4 | `src/core/run-notify-failure.ts` `runNotifyFailure` (`INTRO["ai-digest-check.service"]`, temat check bez `exit`); `ai-digest-run.sh` `weekday_gate`, `mode_check` | flattened-response | low | Każda porażka `check` — także kod 2 (baza zajęta przez równoległy piątek, `SQLITE_BUSY`), kod 3 (brak obrazu) i `missed` w poniedziałek po wysłanym tygodniu (#11) — przychodzi jako „alarm: digest tygodnia nie wyszedł / Kontrola wysyłki: digest bieżącego tygodnia nie został wysłany”. Mylący alarm skłania do ręcznego `send <tydzień>`, które wyśle digest drugi raz. | Temat i wstęp dla check zależne od kodu (`exit 1` = nie wysłany, inne = kontrola nie zadziałała), `check-sent` przed `weekday_gate` (#11). |

Pozytywnie (bez ustaleń): dwa piątkowe starty + `Persistent=true`; `send` nie jest próbowany po `build-digest` kodu 2 i mówi to wierszem; `send` drukuje `week=<bieżący> not tried` po porażce starszego tygodnia (SE-6); alarm `uncertain` na stdout trafia do maila, bo mail niesie cały dziennik (SE-8); `check` nie potrzebuje `secrets.env`, więc działa przy zepsutych sekretach (choć jego mail już nie).

### Platforma / infrastruktura

Bez nowych ustaleń poza powyższymi. Znane i nieliczone: #11 (check bez blokady i `missed` przed sprawdzeniem wysyłki), #12 (07:30 scalone z późnym 06:00), #13c (`scrubUserinfo` w `notify-failure` jako druga warstwa dla poświadczeń pośrednika), #3 (brak limitu filmów na przebieg).

## 6. Rekomendowana kolejność poprawek

1. **OB-1 (preflight SMTP)** — przed `enable` timerów: `[human]` próba alarmu z README § 15 jest obowiązkowa, nie opcjonalna; w kodzie wiersz `run: smtp=…` w każdym `daily` (verify bez wysyłki) zamienia piątkową ciszę w poniedziałkowy sygnał w journald / `ssh ad-ops runs`. Ograniczenie: nigdy nie drukować wartości zmiennych.
2. **OB-2 (żywotność zbierania w `check`)** — jeden próg w `mode_check` (timery `enabled`/`active`) i jeden w `check-sent` (wiek ostatniego przebiegu dziennego). Zamyka najdroższą ciszę w głównej pętli wartości.
3. **OB-3 + OB-5** — klasyfikacja „alarm vs podsumowanie” i nagłówek `run:` w mailu; zanim pierwszy tydzień codziennych maili `exit 1` nauczy ignorowania.
4. **OB-4 + #11** — razem w `mode_check`.
5. **EF-1, EF-5 (+ nowe miejsca `aged`), SE-7** — w zbiorczym slice'ie poprawek audytu (decyzja ownera).

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-11_1908-env-outage-retries-unsent-week-send.md` (commit `c14c7a5`). Obszary częściowo pokryte ponownie: `send` (piątek), reguła R (w zakresie zmian wieku).

| Poprzednie id | Status | Dowód |
|---|---|---|
| PL-1 | **fixed w kodzie; nieudowodnione na produkcji** | `deploy/systemd/` — 3 timery, 3 usługi z `OnFailure=ai-digest-alert@%n.service`, `ai-digest-alert@.service`; wrapper `ai-digest-run.sh` (`mode_daily`, `mode_friday`, `mode_check`, `mode_alert`); `install-ops.sh` instaluje (bez `enable`); `ad-ops-root` `cmd_runs`. Testy: `deploy/systemd/units.test.ts`, `ai-digest-run.test.ts`, `install-ops.test.sh`. Niezainstalowane, niewłączone, żaden prawdziwy przebieg; `daemon-reload` niewykonany w teście (nie PID 1); wersja systemd serwera nieznana (≥ 251 dla `MONITOR_INVOCATION_ID`); dostawa maila alertu przez SMTP serwera nieudowodniona. |
| EF-2 | **fixed** (ograniczone wiekiem) | `db/attempts.ts` `STUCK_AFTER_MS` (7 dni); `runTranscripts`/`runSummarise` `aged` → `counted=age`, liczone od razu. Film utknięty sam wyczerpuje się po ~7 dniach + 3 przebiegach i trafia do „⚠️ Bez transkryptu”. Szum dziennego kodu 1 w tym oknie → OB-3. |
| SE-6 | **fixed** | `run-send.ts` `runSend`: `send: week=${week} not tried: an older week's send failed` przed `return worst`. |
| SE-8 | **fixed** (przez model przechwytywania) | stdout i stderr kontenera → journald → mail (`mode_alert` `journalctl … -o cat`). |
| PL-3 | changed | `run: mode=… app_tag=<sha> start` w każdym przebiegu i mailu; `Dockerfile` nadal bez `APP_SHA`. |
| EF-5 | changed (szerzej) | dochodzą `settle([video.id])` (transcripts) i `store.recordFailure` dla `aged` (summarise) poza catchem per film; skutek teraz widoczny mailem (kod 2). |
| EF-1 | still open | gałąź `else` w `runTranscripts` bez zmian (poza zakresem runu, decyzja ownera). |
| SE-7 | still open | `sendOneWeek` bez zmian (poza zakresem, follow-up #8). |
| EF-3, EF-4, RT-2, RT-3, SE-2, SE-3, SE-4, DG-1 | not re-checked | poza obszarami tego audytu; kod bez zmian w diffie `ab831c5..e445f6a` poza wymienionymi wyżej miejscami. Follow-up #6 starego `send` (zewnętrzny catch zwraca 2 i gubi `worst`): wiersz ma teraz tydzień, `return 2` bez zmian. |

## 8. Metoda i ograniczenia

- **Agenci.** Brak fan-outu: kod produkcyjny S-07 to ~600 linii (`ai-digest-run.sh` 366, `run-notify-failure.ts` 107, `run-check-sent.ts` 61, 7 jednostek, diffy `cli.ts`, `run-send.ts`, `run-transcripts.ts`, `run-summarise.ts`, `db/attempts.ts`), przeczytany w całości; do tego README § 15 i follow-upy `context/archive/2026-11-11-automatic-friday-run/follow-ups/review-fixes.md` (by nie liczyć znanych jako nowe).
- **Sprawdzone ręcznie:**
  - OB-1: `ai-digest-alert@.service` nie ma `OnFailure=`; `mode_alert` → `need_secrets` → `die` (kod 3); `runNotifyFailure` → `readMailConfig` niepoprawne → kod 2 bez wysyłki;
  - OB-2: `timer_line` wyłącznie `echo`, `mode_check` zwraca tylko `WORST` z `check-sent`; `runCheckSent` czyta tylko wiersz `digests` tygodnia;
  - OB-3: `run-fetch.ts` `if (failed.length > 0) return 1`; `runTranscripts` `return bad ? 1 : 0`; `step` → `WORST`;
  - PL-1: `OnFailure=ai-digest-alert@%n.service` w `ai-digest-{daily,friday,check}.service`, `install-ops.sh` „never enables or starts a timer”.
- **Nieudowodnione (tylko statycznie):** czy jednostki zostaną zainstalowane i włączone (`[human]` 5.10); czy `secrets.env` na serwerze ma sześć zmiennych SMTP i czy SMTP serwera dostarcza (`[human]` 5.11 próba alarmu); wersja systemd i działanie `MONITOR_INVOCATION_ID`; elapsy timerów w `Europe/Warsaw` i `Persistent=true` po przestoju; „dokładnie jeden mail” na prawdziwej porażce (`[human]` 5.12); pierwszy piątek do 09:00 i milczący 07:30 (`[human]` 5.13); zachowanie journald (limity, retencja) przy długim przebiegu; wdrożenie `e445f6a` (awaria GitHub Actions, produkcja na `ab831c5`).
- **Sweep obszarów:** wrapper — każde `|| true` przejrzane: `docker rm -f` (sprzątanie), `systemctl is-*` (wynik i tak drukowany), `journalctl || true` w alercie (pusty dziennik → „(brak wpisów w dzienniku)”, mail i tak idzie), `docker image ls … || true` w `fallback_image` (pusto → `die`). Żadne nie połyka jedynego sygnału.
- **Dowód w runtime:** nieuruchomiony. Run-log odnotowuje żywe sprawdzenie `check-sent` i `notify-failure` na kopii bazy i lokalnym `smtp-server` (impl-review) — nie powtarzane tutaj.

## Autonomous decisions

- **Obszary:** wzięte z argumentów polecenia kroku zamykającego (`area_source: arguments`), bez AskUserQuestion i bez rotacji z dokumentów bazowych. Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4):** nieuruchomiony; tryb statyczny zgodnie z poleceniem i profilem (§ 11: closing audit static). Odrzucono `--runtime`. Zmieniłoby to: `--runtime` — np. kontener systemd (Ubuntu 24.04 jako PID 1) z jednostkami, fałszywym `docker` i lokalnym `smtp-server`, by udowodnić „jeden mail na porażkę”, OB-1 (zła konfiguracja SMTP) i OB-2 (wyłączony timer).
- **Fan-out (Krok 3):** pominięty — ~600 linii nowego kodu przeczytane w całości, model przechwytywania jest jednym łańcuchem (wrapper → systemd → alert). Zmieniłoby to: kod > ~3 000 linii albo wiele niezależnych granic.
- **Ważność:** 0 CRITICAL. OB-1 high, nie critical: brak digestu w skrzynce jest sygnałem, który widzi właściciel-odbiorca, a decyzja „ten sam VPS” jest świadoma (`[human]` 5.14); przyczyna pozostaje jednak niewidoczna. OB-2 high z tego samego powodu (pusty digest jest widoczny, przyczyna nie). Zmieniłoby to: odbiorca inny niż właściciel albo właściciel nie czytający digestu co tydzień (oba → critical).
- **Znane z follow-upów:** #7, #11, #12, #13c nie liczone jako nowe; OB-1 i OB-4 nazywają nowy aspekt (brak preflightu SMTP; mylący temat check dla kodów 2/3).
- **Krok 7 (kolejne kroki):** zastąpiony opisem PR; poprawki nie są robione w tym runie (kontrakt: ustalenia audytu nie są naprawiane per run, zbiorczy slice później).

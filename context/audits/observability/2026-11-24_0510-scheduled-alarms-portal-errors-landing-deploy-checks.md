---
type: observability-audit
date: 2026-11-24 05:10
mode: audit
commit: d80fa8f
branch: docs/observability-audit-2026-11-23-audit-fixes-2
dirty_tree: false
areas: [scheduled-run-alarms, portal-errors-to-alarm, landing-post-deploy-checks]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, onRequestError, client channel POST /api/client-error, daily portal_errors_line, OnFailure= mail, ad-ops status/runs, prod-verify, Friday check)
previous_report: context/audits/observability/2026-11-23_1923-portal-client-errors-engine-store-faults.md
findings: { critical: 0, high: 5, medium: 15, low: 10 }
---

# Audyt obserwowalności: alarmy przebiegów, błędy portalu do alarmu, wizytówka i kontrole po deployu (2026-11-24)

Ten audyt zamyka run `2026-11-23-audit-fixes-2`. Run wydał trzy zmiany naprawcze, wszystkie wdrożone (verify 0), a `deploy/` zostało po każdej przeinstalowane:

- `fix:wrapper-alarm-gaps` (#113, merge `aa58b2d`): luki alarmów wrappera i maila awarii.
- `fix:portal-error-alarms` (#114, merge `b78b981`): licznik błędów portalu w przebiegu dziennym, poprawki reportera klienta, tożsamość wydania, `landing/error.tsx`.
- `fix:landing-gates` (#115, merge `d80fa8f`): bramki smoke i CI dla wizytówki, `portal_landing=` w `ad-ops status`, raport miniatur, testy renderu stanów zdegradowanych.

Audyt jest statyczny, bez sond w runtime. Nowe id zaczynają się od OB-247, bo najwyższe użyte to OB-246. Id powtarzają się między raportami, dlatego starsze ustalenia cytujemy zawsze z datą raportu.

## 1. TL;DR

- **Wszystkie poprawki, o które prosiły trzy poprzednie raporty, są w kodzie.**
  - 29 wcześniejszych ustaleń jest zamkniętych, 6 częściowo, 1 świadomie odłożone (OB-230 z 2026-11-18).
  - Nie ma ustaleń krytycznych.
- **Strażnik tygodniowy nie ma własnego strażnika (OB-247, OB-248).**
  - Prawie każda kontrola żywotności działa tylko w piątek o 09:15 (`ai-digest-check.timer`), a nikt nie sprawdza, czy ten timer jest włączony.
  - Każdy alarm idzie przez ten sam SMTP, który bywa przyczyną awarii.
- **Licznik błędów portalu liczy tylko dwa słowa (OB-257, OB-258).**
  - Liczy `request_error` i `client_error` właściciela. Portal łapie jednak większość błędów sam i loguje je stałymi słowami (`chat_turn=error`, `*_db=error`, `share_send=failed`, `session_check db error`), których licznik nie zna.
  - Zepsuty `portal.db` dodatkowo zamienia właściciela w `caller=anon`, którego licznik celowo pomija. Ten stan wychodzi dopiero w piątkowej kontroli.
- **Wizytówkę sprawdza tylko `prod-verify` uruchomione ręcznie (OB-266).** Kontrola piątkowa i workflow `Deploy` nie czytają `portal_landing=`. `unknown` (zawieszenie, reset połączenia) przechodzi jako uwaga (OB-268).
- **Wraca wzór „pusta odpowiedź = czysto”.** OB-227 naprawiono w dwóch miejscach, ale ten sam kształt `|| true` / `unknown` bez powodu został w `portal_line`, `timer_line`, `portal_errors_line`, `deploy_line` i `write_stamp` (OB-251, OB-252, OB-256).

## 2. Model przechwytywania

Model jest ten sam co w raporcie 2026-11-23_1923 § 2. Doszły do niego zmiany z #113–#115.

1. **Silnik.**
   - Wrapper `deploy/systemd/ai-digest-run.sh` sam decyduje o alarmie (`run: mode=daily|friday alert= reasons=`). Exit 2 oznacza same powody doradcze, exit ≥1 alarm.
   - `OnFailure=ai-digest-alert@%n.service` uruchamia `src/core/run-notify-failure.ts`: temat „ostrzeżenie” dla zestawu `ADVISORY_REASONS`, który test wiąże z listą w bashu, a dla pozostałych „błąd”.
   - Stemple w `/opt/ai-digest` (`last-daily-ok`, `settings-store-since`, `recipients-configured`, `last-record-failed`) czyta tylko `mode_check`, a timer kontroli ma `OnCalendar=Fri 09:15`.
2. **Portal.**
   - `portalLog` (`src/core/portal/log.ts`) pisze na stderr, czyli do journald z tagiem `ai-digest-portal`.
   - Deduplikacja 60 s, a `suppressed=` jest dopisywane dopiero przy następnym wypisaniu tego samego klucza.
   - `onRequestError` pisze linię `request_error … digest= tag=`. Klient zgłasza błędy przez `reportClientError` do `acceptClientError`, a linia ma postać `client_error kind= … caller=owner|anon build= tag=`.
3. **Alarm błędów portalu (#114).**
   - `portal_errors_line` w `mode_daily` czyta 24 h journala z limitem 20 s i liczy `request_error`, `client_error caller=owner` (bez `action_skew` i `thumb`), `skew` oraz `capped`.
   - Przekroczenie progów 3/5/3/1 dodaje doradczy powód `portal-errors`.
   - EREs są w `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs`, a szew TS–bash pilnuje `journal-seam.test.ts`. Audytor potwierdził, że słowa się zgadzają.
4. **Kontrole po deployu (#115).**
   - `ad-ops-root` `portal_landing` (`node -e` w kontenerze) daje `portal_landing=ok|status_<n>|no_marker|shared_cache|unknown`.
   - Czyta to tylko `scripts/prod-verify.sh` (reguła wizytówki, z wyjściem 1 tylko przy `ships_landing`).
   - Smoke bramki i smoke obrazu sprawdzają dokładny link `href="/login"` i nagłówek `private, no-store` według reguły tokenów. `ci-local` ma job `e2e` (`--project anon`).
5. **Tożsamość wydania** jest teraz na liniach błędów: `tag=` i `build=` (`src/core/portal/release.ts`), a `cmd_runs` wypisuje czas ISO.

## 3. Co trafia do dziennika i do alarmu (statycznie, bez sond)

| Kształt awarii | Journald | `ssh ad-ops runs` | Alarm |
|---|---|---|---|
| Błąd w handlerze lub renderze (nie złapany) | `request_error … tag=` | tak | dzienny, doradczy, od 3 na dobę |
| Wyjątek w turze czatu złapany w `.catch` | `chat_turn=error … \| Name CODE` | tak | **nie** (OB-257) |
| `portal.db` NOTADB | `session_check db error`, `login_link db error` | tak | dopiero piątkowa gotowość `db=` (OB-258) |
| Pętla restartów lub OOM portalu | `portal: stopped exit= oom=`, `health-kill` | tak | tylko gdy systemd odda limit startów (OB-259) |
| Seria 10 identycznych błędów w minutę | 1 linia, `suppressed=` nigdy nie wypisane | 1 linia | poniżej progu (OB-261) |
| Crash wizytówki u gościa | `client_error kind=boundary caller=anon` | tak (ogon 10) | nigdy (OB-271) |
| Wizytówka zawieszona po deployu | `portal_landing=unknown` | tylko `status` | `prod-verify` daje uwagę i exit 0 (OB-268) |
| Wyłączony `ai-digest-check.timer` | nic | nic | nigdy (OB-247) |
| SMTP padł | `run: mode=alert step=notify-failure exit=1` | ogon alert 6 | nigdy, bo alarm idzie tym samym SMTP (OB-248) |
| Timer daily przestał odpalać | nic | nic | piątek 09:15, nawet po 6 dniach (OB-247) |

## 4. Systemowe przyczyny źródłowe

1. **Jeden tygodniowy strażnik i jeden kanał alarmu.** Kontrole żywotności skupiono w `mode_check`, który działa raz w tygodniu, a każdy alarm idzie przez SMTP. Nic nie pilnuje strażnika ani kanału. Wyjaśnia: OB-247, OB-248, OB-258 (gotowość tylko w piątek), OB-266.
2. **Alarm liczy słowa nieobsłużonych błędów, a portal je obsługuje.** Projekt portalu łapie błędy i loguje stałe słowa. Licznik zna tylko `request_error` i `client_error`, więc złapane awarie magazynów, tur i restartów są w dzienniku, ale nie w alarmie. Wyjaśnia: OB-257, OB-259, OB-260.
3. **Pusta albo nieudana odpowiedź czyta się jako czysta.** `systemctl … || true`, `portal_errors=unknown` bez powodu, `deploy=unknown` z `return 0`, `portal_landing=unknown` jako uwaga, `write_stamp` z `|| return 0`. Wyjaśnia: OB-251, OB-252, OB-256, OB-268, a odwrotnie OB-270 (tam `unknown` daje rollback).
4. **Ograniczniki gubią liczby.** Deduplikacja wypisuje `suppressed=` późno albo wcale, `dropped=` pojawia się tylko przy przewinięciu okna, wrapper nie sumuje żadnego z nich, a `MAX_SENDS` w karcie nie odnawia się. Liczba linii nie jest liczbą zdarzeń. Wyjaśnia: OB-261, OB-263.
5. **Pierwsza pasująca reguła wygrywa, a reszta faktów ginie.** Wczesne `exit` w `prod-verify.sh`, jedno exit 1 w skryptach deployu, check bez linii `reasons=`, kod 137 bez `oom=`. Wyjaśnia: OB-249, OB-253, OB-267, OB-275.

## 5. Ustalenia według obszarów

### 5.1 Alarmy przebiegów (`ai-digest-run.sh`, `run-notify-failure.ts`)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-247 | `deploy/systemd/ai-digest-check.timer` (`OnCalendar=Fri 09:15`); `ai-digest-run.sh` `mode_check` (`timer_line` tylko dla `daily` i `friday`) | coverage-gap | **high** | Nikt nie sprawdza `ai-digest-check.timer`. Wyłączony albo nieaktywny timer usuwa po cichu cały tygodniowy strażnik: stempel daily, starszy obraz, `settings-store-repeat`, `record-failed`, `manual-path` i portal. Nawet gdy działa, timer daily, który przestał odpalać (brak przebiegu, więc brak `OnFailure`), milczy do piątku, czyli do 6 dni bez `fetch` i streszczeń. | Przebieg dzienny sprawdza `ai-digest-check.timer` i `friday.timer` (enabled i active) i dodaje powód niedoradczy. Niezależna kontrola świeżości `last-daily-ok` z urządzenia domowego (pull o 04:15). |
| OB-248 | `src/core/run-notify-failure.ts`; `ai-digest-run.sh` `mode_alert`; `deploy/systemd/ai-digest-alert@.service` (bez `OnFailure`) | coverage-gap | **high** | Każdy alarm, także dzienny `check-mail` mówiący „SMTP nie działa”, idzie przez ten sam SMTP. Gdy SMTP albo `secrets.env` padnie, `notify-failure` kończy się exit 1 lub 2 i nic więcej tego nie zauważa. Zostaje jedna linia w ogonie `alert` (6 linii). | Stempel `last-alert-failed`, który odczyta i zgłosi pull na urządzeniu domowym, plus powód kontroli dla nieudanych instancji `ai-digest-alert@`. |
| OB-249 | `ai-digest-run.sh` `mode_check` (nie wypisuje `RUN_REASONS`); `run-notify-failure.ts` `INTRO["ai-digest-check.service"]` | missing-context | medium | Powody kontroli są tylko w `runs.db` i giną, gdy zapis przebiegu się nie uda. Wstęp maila odsyła do linii `run: mode=check`, ale część powodów nie ma żadnej linii. Na przykład pusty `systemctl is-enabled` ustawia `SYSTEMCTL_UNKNOWN` i nie wypisuje `backup=`, więc mail ma exit 1 bez widocznej przyczyny. | `run: mode=check alert= reasons=` przed `finish`, jak w daily i friday, czytane przez wstęp maila. |
| OB-250 | `deploy/ops/ad-ops-root` `cmd_runs` (grep `run: mode=<m> `, ogony liczone w liniach) i `cmd_status` | logged-not-captured | medium | Linie `run: timer=… enabled= active=` (bez `mode=`) nigdy nie docierają do `ssh ad-ops runs`, choć tłumaczą alarmy `daily-timer` i `friday-timer`. Ogon daily 30 obejmuje około 2,5 nocy, a ogon check 14 jeden przebieg. `cmd_status` nie pokazuje wieku `last-daily-ok`, `settings-store-since` ani `last-record-failed`, więc w środku tygodnia agent nie widzi tego, na co alarmuje kontrola. | `run: mode=check timer=…`; ogony liczone w przebiegach albo `--since`; klucze `daily_ok_age=`, `settings_store_since_age=`, `record_failed=` w `status`. |
| OB-251 | `ai-digest-run.sh` `portal_line`, `timer_line`, `portal_errors_line` (pusta odpowiedź `systemctl is-enabled`) | swallowed | medium | Reszta OB-227 z 2026-11-18. Przy martwej szynie systemd `portal_line` mówi `portal=not-enabled after-setup` (zła diagnoza) albo milczy, a `portal_errors_line` wraca bez linii i bez powodu, więc dzienny alarm portalu wyłącza się bez słowa. | Pusta odpowiedź to `unknown` i `systemctl-unknown` we wszystkich trzech. Jeden wspólny helper. |
| OB-252 | `portal_errors_line` (`portal_errors=unknown`, bez powodu); `deploy_line` (`deploy=unknown`, `return 0`) | swallowed | medium | Odczyt journala, który codziennie przekracza 20 s, drukuje `unknown` co noc i nigdy nie eskaluje. Brak albo nieczytelny `deploy-history` wyłącza na stałe `older-image`, na którym opiera się zabezpieczenie OB-213 (rollback). | Stempel serii `unknown` z eskalacją jak `settings-store-repeat`. `deploy=unknown` jako powód, gdy `deploy-history` powinien istnieć. |
| OB-253 | `ai-digest-run.sh` `step` (rc 124/137, kontener `--rm`, `--memory 2g`) | identity-lost | low | `summarise-exit137` oznacza albo `timeout --kill-after`, albo OOM kontenera. Przez `--rm` informacja `OOMKilled` przepada. Portal ma `oom=`, kroki silnika nie. | `docker inspect .State.OOMKilled` przed usunięciem i `oom=` w linii kroku. |
| OB-254 | `ai-digest-run.sh` `friday_alerts` (`recipients-ignored` przy `-f root/data/settings.db`) | noise | low | `settings.db` powstaje przy każdym zapisie S-07 (model, prompt, pula, limit maila testowego), nie tylko przy liście. Na starszym obrazie alarm mówi „lista zignorowana”, choć listy nie ma. Sam alarm o starym obrazie jest słuszny, ale zdanie myli. | Opierać się tylko na znaczniku `recipients-configured` albo sprawdzać klucz `digest_recipients`. |
| OB-255 | `run-notify-failure.ts` komentarz `FRIDAY_REASONS_LINE_RE`; gałąź `alert=no${RUN_REASONS…}` w `mode_friday`; `deploy/README.md` § 15 (lista doradcza bez `portal-errors`) | config (rozjazd dokumentacji) | low | Reszta OB-243 z 2026-11-23_1923. Martwa gałąź i komentarz opisują stan, który nie może wystąpić. Lista w runbooku nie zawiera `portal-errors`. | Usunąć gałąź i komentarz, poprawić listę. |
| OB-256 | `ai-digest-run.sh` `write_stamp` (`mktemp … \|\| return 0`, `mv … \|\| rm`) | swallowed | low | Nieudany zapis `settings-store-since` albo `recipients-configured` (pełny dysk, `/opt` tylko do odczytu) nie zostawia śladu. Eskalacja OB-235 wtedy nie rusza, a `recipients-ignored` traci znacznik. | `run: mode=<m> stamp=failed name=<plik>`. |

### 5.2 Błędy portalu do alarmu (`portal_errors_line`, reporter klienta, `request_error`, raport miniatur)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-257 | `ai-digest-run.sh` `portal_errors_line` (EREs tylko `request_error` i `client_error`) wobec `src/app/api/items/[id]/chat/route.ts` (`.catch` → `chat_turn=error`), tras share i preview, `*_db=error`, `db=unavailable`, `share_send=failed`, `test_mail=failed`, `manual_request result=io` | logged-not-captured | **high** | Każdy złapany błąd daje linię ze stałym słowem i ogonem ` \| Name CODE`, ale licznik nie liczy żadnej z nich. Wyjątek w turze po pierwszym bajcie SSE nie dochodzi do `onRequestError`. Klient dostaje ramkę `error`, którą `runStream` traktuje jako poprawny strumień, więc `client_error` też nie powstaje. Czat albo udostępnianie zepsute na kilka dni nie daje żadnego alarmu. | Trzecia klasa `portal_faults=` z listą dozwolonych słów błędu (`=error`, `=failed`, `result=io`, `db error`, `db=unavailable`), własnym progiem i wierszami w `PORTAL_ERROR_EREs` oraz w testach szwu. |
| OB-258 | `src/core/portal/login.ts` `hasSession` (`catch` → `session_check db error`, `return false`); `src/app/api/client-error/route.ts` (`caller` z `hasSession`); `ai-digest-check.timer` (gotowość tylko w piątek) | identity-lost | **high** | Przy zepsutym `portal.db` właściciel jest wylogowany, a `login_link db error` blokuje ponowne logowanie. Każde jego zgłoszenie przychodzi jako `caller=anon` i nie jest liczone. Linie `session_check/login_link/login_confirm db error` też nie są liczone. Gotowość `db=` czyta tylko piątkowa kontrola i `prod-verify`, więc awaria może trwać do tygodnia bez maila. | Liczyć `^portal: (session_check\|login_link\|login_confirm\|logout) db error` i `db=unavailable` w przebiegu dziennym albo czytać tam `/api/health/ready`. Klasa wywołującego na podstawie samej obecności ciasteczka, bez otwierania magazynu. |
| OB-259 | `ai-digest-run.sh` `mode_portal_stopped` (`portal: stopped exit= oom=`), `health-kill`; `ai-digest-portal.service` (`Restart=`, `StartLimitBurst`, `OnFailure=`) | coverage-gap | medium | Restarty, OOM i `health-kill` są w dzienniku, ale nie w liczniku. Jednostka z `Restart=` wchodzi w `failed` (a więc wysyła mail `OnFailure`) dopiero po wyczerpaniu limitu startów. Portal, który pada kilka razy na godzinę, może nie wysłać żadnego maila. Wymaga sprawdzenia zachowania systemd na serwerze. | `restarts=` i `oom=` w linii dziennej z progiem 1 (poza 0 i 143). Poprawić komentarz jednostki. |
| OB-260 | `src/instrumentation.ts` (brak `process.on('unhandledRejection'\|'uncaughtException')`) | logged-not-captured | medium | Odrzucona obietnica poza żądaniem (fire-and-forget, zdarzenie procesu potomnego SDK) daje tylko linię Next `⨯ unhandledRejection`. `cmd_runs` przycina ją do nazwy, licznik jej nie liczy, nie ma też tagu. | Handlery procesu w `register()` piszące linię `portal: request_error route=process …` przez `portalLog`. |
| OB-261 | `src/core/portal/log.ts` `portalLog` (kluczem deduplikacji jest cała linia; `suppressed=` tylko przy powtórce po oknie); `client-error.ts` `rollWindow` (`dropped=` tylko przy następnym zgłoszeniu); licznik `grep -c` | noise (zaniżony licznik) | medium | Stały błąd (`digest=none` w handlerach tras albo ten sam digest) trafiony 10 razy w minutę daje jedną linię. Seria, po której zapada cisza, nigdy nie wypisze `suppressed=` ani `dropped=`, a wrapper nie sumuje żadnego z nich. Prawdziwa awaria może zostać na 1–2 liniach przy progu 3. Reszta OB-237 z 2026-11-23_1923. | Wrapper sumuje `suppressed=`/`dropped=`. Wypisywać zaległe liczniki przy wygaśnięciu okna (timer). |
| OB-262 | `src/core/portal/request-error.ts` `logRequestError` (bez klasy wywołującego), licznik liczy każde `request_error` | noise | medium | Publiczne ścieżki (`/login` POST z dowolnym `Next-Action`, `/login/verify`) mogą rzucać dla skanerów. Trzy różne linie na dobę dają co rano „ostrzeżenie” i uczą je ignorować. Nie sprawdzono, czy zniekształcona akcja dochodzi do `onRequestError`: potrzebna sonda. | `caller=owner\|anon` na podstawie obecności ciasteczka z nagłówków `onRequestError` i liczenie tylko właściciela albo osobny wyższy próg. |
| OB-263 | `src/lib/client-error.ts` `MAX_SENDS`/`attempts`/`sent` (stan modułu, liczy też ponowienia) | swallowed | low | Karta Przeglądu otwarta przez kilka dni: po 10 próbach (miniatury, sieć, ponowienia) każdy kolejny crash, skew albo błąd strumienia w tej karcie przepada bez śladu. | Budżet przesuwny (np. 10 na 10 minut) i wygasanie `sent`. |
| OB-264 | `client-error.ts` `CAPS.owner`; `PORTAL_CAPPED_MAX=1`; `kind=stream\|poll reason=network` w `client_owner` | noise | low | Słaba sieć telefonu właściciela podnosi `client_owner` do 5 bez awarii portalu (otwarte pytanie polityki z follow-upów #114). | Odejmować `reason=network` jak `thumb` i pokazywać `network=`. |
| OB-265 | `portalLog` dla `chat_turn=error`, `*_db=error`, `settings_save=failed` itd. (bez `tag=`) | missing-context | low | Te linie łączy się z wydaniem tylko po czasie względem `portal: start build=`. Przy szybkiej serii deployów robi się to niejednoznaczne. | `tag=` w `portalLog` dla słów błędu albo zdanie w runbooku, że kluczem łączenia jest czas. |

### 5.3 Wizytówka i kontrole po deployu

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-266 | `ai-digest-run.sh` `portal_line` (bez wizytówki); `.github/workflows/deploy.yml` krok Verify (`app_tag`, `image_present`) i job `portal` (`health=healthy`); jedynym czytelnikiem `portal_landing=` jest `scripts/prod-verify.sh` | coverage-gap | **high** | Deploy wyzwolony statusem, po którym nikt nie uruchomi `prod-deploy.sh wait` ani `prod-verify.sh`, nigdy nie jest sprawdzany pod kątem wizytówki. Zepsute `/` (przekierowanie, `no_marker`, nagłówek współdzielonego cache) milczy bez końca. | `check_fail landing` w kontroli (z warunkiem jak `ships_landing`) albo ten sam klasyfikator w kroku Verify workflowu. |
| OB-267 | `scripts/prod-verify.sh` (wczesne `exit 3` i `exit 1` przed regułą wizytówki) | missing-context | medium | Przy zewnętrznym problemie gotowości (exit 3) skrypt kończy się przed odczytem `portal_landing`. Regresja wizytówki, która wymaga rollbacku, wychodzi jako „zewnętrzne, popraw ręcznie”. Przy exit 1 słowo wizytówki w ogóle się nie wypisuje. | Najpierw ocenić wszystkie reguły i wypisać każdy werdykt, potem wybrać wyjście (obraz > zewnętrzne > ok). |
| OB-268 | `deploy/ops/ad-ops-root` `portal_landing` (`process.exit(1)` → `unknown`); `prod-verify.sh` gałąź `else` („landing not checked”) | swallowed | medium | `/` zawieszone ponad 10 s, reset połączenia przy crashu albo odrzucony fetch dają `unknown`, czyli uwagę i exit 0, przy gotowości `yes`. Najgorsze awarie wizytówki czytają się jako „nie sprawdzono”. | Rozdzielić „nie dało się uruchomić” od `fetch_error`/`timeout` i traktować te ostatnie jako błąd obrazu pod `ships_landing`. |
| OB-269 | `scripts/portal-local.sh` (asercja `>Przegląd<` przy ważnej sesji) | coverage-gap (fałszywy pozytyw) | medium | `>Przegląd<` jest w etykiecie nawigacji (`nav.ts` przez `AppShell`), w statycznym `<h1>` w `src/app/page.tsx` poza `Suspense` i w linku `src/app/error.tsx`. Gdy `Dashboard` rzuci, smoke i tak drukuje PASS. Reszta OB-214 z 2026-11-23_0104. | Znacznik renderowany tylko przez rozwiązany `DashboardView` i asercja braku tekstu widoku błędu. |
| OB-270 | `scripts/prod-verify.sh` (nieudane `ad-ops status` → exit 1; `image_present=unknown` nie przechodzi testu `yes` → exit 1) | flattened-response | medium | Exit 1 wyzwala rollback, więc chwilowy błąd demona Dockera albo skryptu statusu powoduje rollback, który nie może pomóc. | `image_present=unknown` i błąd skryptu statusu jako 3 albo 4 („nie da się odczytać”). Exit 1 tylko dla `no` albo złego tagu. |
| OB-271 | `src/app/landing/error.tsx`; `portal_errors_line` (anon nigdy nie jest liczone) | logged-not-captured | medium | Crash publicznej wizytówki (np. liść `product-preview.tsx`) zapisuje `client_error kind=boundary caller=anon` z limitem 20 na 10 min i nigdy nie trafia do licznika. Regresje klienta na jedynej stronie anonimowej są niewidoczne. | Osobny licznik anon `kind=boundary` na `route=/` z niskim progiem, reszta anon dalej wykluczona. |
| OB-272 | `src/lib/thumb-report.ts` `createThumbTracker` | coverage-gap | low | Jedna załadowana miniatura wyłącza raport dla całego dokumentu. Placeholder liczy się jako błąd, a `thumb=` nie wchodzi w żaden próg. Reszta OB-224 z 2026-11-23_0104. | Próg proporcji błędów, placeholdery poza liczbą błędów, ewentualnie próg doradczy. |
| OB-273 | `.github/workflows/deploy.yml` `decide` (zawsze exit 0); `scripts/prod-deploy.sh` `wait`; `deploy_line` (porównuje z `deploy-history`, nie z `main`) | swallowed | medium | Scalony, ale niewdrożony commit (nie jest czubkiem, `DEPLOY_ENABLED` nieustawione) to zielony run z `::notice::`, a GitHub wysyła maile tylko przy porażce. `wait` przy pominiętym jobie `deploy` kręci się 1800 s i kończy ogólnym komunikatem bez przyczyny. Dryf łapie tylko ręczne `prod-drift.sh`. | Pominięty `deploy` w `wait` jako stan końcowy z przyczyną (od razu exit 1). Rozważyć porażkę `decide` dla „sukces ci-local na czubku, deploy pominięty” albo cykliczne `prod-drift.sh`. |
| OB-274 | `playwright.config.ts` (`retries: process.env.CI ? 2 : 0`); `scripts/ci-local.sh` `run_job` (tylko kod wyjścia), `reuse_from` | noise | low | Test, który padł dwa razy i przeszedł za trzecim, daje zielony status, a flake widać tylko w logu joba. `reuse_from` może postawić „green on <parent>” na rodzicu sprzed joba `e2e`. Reszta OB-219 z 2026-11-23_0104 (pełna suita poza jobem to znany F1). | Ostrzeżenie albo porażka przy `flaky > 0` (reporter JSON). W `reuse_from` wymagać listy wszystkich bieżących jobów. |
| OB-275 | `scripts/prod-deploy-local.sh` (jedno exit 1 dla build/smoke, ship, `ad-deploy-root` po `write_env`, verify); `scripts/prod-deploy.sh rollback` | flattened-response | medium | Wywołujący nie odróżni „produkcja nietknięta” od „przełączona, cofnij teraz”. Exit 1 rollbacku znaczy zarówno „nie wdrożono”, jak i „cofnięto, ale verify starego sha padło”. | Osobne kody albo końcowe słowo `result=untouched\|deploy-failed-after-switch\|deployed-verify-failed\|rolled-back-verify-failed`. |
| OB-276 | `deploy/ops/ad-deploy-root` `audit()` (`logger -t ad-deploy`); `ad-ops-root` `cmd_runs` (bez tagu `ad-deploy`) | logged-not-captured | low | Nieudane deploye, `portal_unhealthy` i przyczyna rollbacku nie trafiają do `ssh ad-ops runs` ani do alarmu. Rollback widać dopiero jako `deploy=older` w kontroli, bez przyczyny z verify. | Ostatnie N linii `ad-deploy` w `cmd_runs` i przyczyna rollbacku zapisana stałym słowem przez `audit`. |

## 6. Zalecana kolejność poprawek

1. **OB-247 + OB-258 + OB-266:** przenieść tanie kontrole żywotności do przebiegu dziennego, czyli timery `check`/`friday`, gotowość `db=` i `portal_landing=`. Jedna zmiana we wrapperze, a dziennym strażnikiem staje się przebieg, który i tak jest. Po deployu trzeba przeinstalować `deploy/`.
2. **OB-257 + OB-259 + OB-261:** licznik `portal_faults=` ze słowami złapanych błędów, `restarts=`/`oom=` oraz suma `suppressed=`/`dropped=`. Zmiana we wrapperze i w `PORTAL_ERROR_EREs` z wierszami w testach szwu. Prywatność: same liczby. Zanim podniesie się próg, sprawdzić szum (OB-262, OB-264).
3. **OB-248:** drugi kanał dla „mail alarmu nie wyszedł”: stempel odczytywany przez pull na urządzeniu domowym. Nie wolno w repo zapisać adresu ani nazwy hosta (§ 17).
4. **OB-251 + OB-252 + OB-256 + OB-249:** wspólny helper „pusta albo nieudana odpowiedź → `unknown` + powód” oraz linia `run: mode=check reasons=`. Zamyka klasę z przyczyny 3.
5. **OB-267 + OB-268 + OB-270 + OB-275:** `prod-verify` najpierw ocenia wszystkie reguły, rozdziela `unknown` (odczyt) od awarii, a skrypty deployu kończą się słowem `result=`.
6. Pozostałe: OB-260, OB-262, OB-269, OB-271, OB-273, OB-250, następnie drobne.

## 7. Zmiany od ostatniego audytu

Wszystkie ustalenia, które trzy zmiany obiecały zamknąć, sprawdzono w kodzie przy `d80fa8f`. Bilans: 29 naprawionych, 6 częściowo, 1 odłożone.

### Audyt 2026-11-18_2307 (`fix:wrapper-alarm-gaps`, #113)

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-213 (high) | naprawione | `friday_alerts`: powód `recipients-ignored` (sent bez `send: recipients=` przy znaczniku `recipients-configured` albo istniejącym `settings.db`); `mode_friday` podnosi exit dla każdego powodu. Szum zdania: OB-254. |
| OB-214 | naprawione | Linia `sent` w `run-send.ts` ma `list_missed=yes`. |
| OB-219 | naprawione | `settings_alerts`: każde słowo poza `ok\|absent` daje `settings-store`, a `absent` przy `settings-configured` daje `settings-lost`. |
| OB-220 | naprawione | `manual_path_line` alarmuje sierotę przy aktywnej jednostce po `ACTIVE_ORPHAN_SECONDS=1800` (sprawdzane co tydzień: OB-247). |
| OB-222 | naprawione | Linia `sent` ma `rejected_idx=` przed `rejected=`. |
| OB-225 | naprawione | Nagłówek `run-summarise.ts` ma ` settings_retry=<n>`. |
| OB-226 | naprawione | `daily_alerts` woła `settings_alerts` przed `if ((rc >= 2))`. |
| OB-227 | częściowo | Naprawione w `mode_daily`, `mode_check` (timer backupu) i `manual_path_line`. Nie naprawione w `portal_line`, `timer_line` i `portal_errors_line` (OB-251). |
| OB-228 | naprawione | `mode_daily` ma `stamp_line last-backup-ok backup_ok 30` i doradcze `backup-stamp`. |
| OB-230 | otwarte (odłożone) | `run-notify-failure.ts` nadal maskuje tylko wartości env. Follow-up w archiwum `wrapper-alarm-gaps`. |

### Audyt 2026-11-23_0104 (`fix:portal-error-alarms` #114, `fix:landing-gates` #115)

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-212 | naprawione | `src/app/landing/error.tsx` `LandingError`: zwykły `<a href="/login">`, zgłasza `kind=boundary`. Brak alarmu dla anon: OB-271. |
| OB-213 | naprawione | Jedna igła `<a class="login" href="/login"><span>Zaloguj</span>` w `portal-local.sh`, `image-smoke.sh` i `ad-ops-root` `portal_landing`, przypięta przez `scripts/landing-needle.test.ts`. |
| OB-214 | częściowo | Smoke ma gałąź z ważną sesją (`consumeLoginToken`), a komentarz poprawiono. Asercja `>Przegląd<` jest fałszywie pozytywna (OB-269). |
| OB-215 | częściowo | `portal_landing=` jest w `ad-ops status`, ale czyta je tylko `prod-verify` (OB-266, OB-268). |
| OB-216 | naprawione | `proxy.ts` ustawia `private, no-store`; `portal-local.sh` `exact_private` sprawdza GET i HEAD. Znana różnica host/obraz: F3 w archiwum `landing-gates`. |
| OB-217 | naprawione | `newsletter.tsx` nie ma `<form>` ani `name`, przycisk ma `type="button"` (`newsletter.test.ts`). |
| OB-218 | naprawione | `src/app/fonts.test.ts` (URL-e z manifestu i dysku), smoke pobiera jeden font. |
| OB-219 | częściowo | Job `e2e` w `ci-local` (`--project anon`, 36 testów). Pełna suita to znany F1, ponowienia ukrywają flaki (OB-274). |
| OB-224 | naprawione, z lukami | `thumb-image.tsx` + `thumb-report.ts` wysyłają `kind=thumb reason=all_failed`, a licznik pokazuje `thumb=`. Luki: OB-272. |
| OB-226 | naprawione | Testy renderu `dashboard-view`, `items-view`, `sources-view`, `settings-sections`, `item-body`. |
| OB-230 | naprawione | `settings-props.ts` loguje `settings_db=dangling_active kind=`. |

### Audyt 2026-11-23_1923 (#113, #114)

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-232 | naprawione, z lukami | `portal_errors_line` w `mode_daily`, progi 3/5/3/1, doradcze `portal-errors`, szew TS–bash zgodny. Luki: OB-257–OB-262. |
| OB-233 | naprawione | `reportClientError`: `inFlight`, `sent.add` dopiero po 2xx, jedno ponowienie. Reszta: OB-263. |
| OB-234 | naprawione | `runStream` rozdziela `NetworkError`/`ClientFault` i przekazuje `caught`. |
| OB-235 | naprawione | `settings-store-since` i `settings-store-repeat` (72 h) w `mode_check` (tylko w piątek: OB-247). |
| OB-236 | naprawione | `release.ts` `tagWord`/`buildWord`; `tag=` i `build=` na liniach; `cmd_runs -o short-iso`; `AI_DIGEST_BUILD_SHA` we wszystkich czterech builderach. |
| OB-237 | częściowo | `dropped=` i `suppressed=` są, ale wypisywane późno albo wcale i nie sumowane (OB-261). Odmowy 413/415 jako anon to znany follow-up. |
| OB-238 | naprawione | `run: mode=daily settings_fault=` i `run: mode=friday store_fault=` docierają do `cmd_runs`. |
| OB-239 | naprawione | `chat/stop-turn.ts` `performStop` zgłasza; `dashboard/poll-report.ts` w `manual-run.tsx`. |
| OB-240 | naprawione | `runStream`: `end === null` daje `fault="cut"`. |
| OB-241 | naprawione | `describeDbError` schodzi po `cause`/`AggregateError.errors[0]` do 5 poziomów, `NonError`. |
| OB-242 | naprawione | `chat_fake=` na liście `cmd_runs`. |
| OB-243 | częściowo | Zdanie w § 15 usunięte. Martwa gałąź, komentarz regexu i lista doradcza bez `portal-errors`: OB-255. |
| OB-244 | naprawione | `test-mail.ts` `cliFallback` dla `source==="cli"`. |
| OB-245 | naprawione | `effectiveRecipients` zwraca `fallback(env,"no_root")`. |
| OB-246 | naprawione | `share-composer.tsx` renderuje `StalePageNotice`, `remove-source.tsx` ma gałąź `unavailable`. |

## 8. Metoda i ograniczenia

- **Agenci:** trzech audytorów obszarowych tylko do odczytu, uruchomionych równolegle:
  - alarmy przebiegów (#113 i dzienny licznik #114);
  - błędy portalu do alarmu (#114, raport miniatur #115);
  - wizytówka i kontrole po deployu (#115).

  Przegląd infrastruktury zrobiłem sam (deduplikacja `portalLog`, `portal_errors_line`, harmonogramy timerów), zamiast uruchamiać czwartego agenta.
- **Sprawdzone ręcznie:**
  - `deploy/systemd/*.timer`: `ai-digest-check.timer` ma tylko `OnCalendar=Fri 09:15` (OB-247, OB-258);
  - `mode_check` woła `timer_line` tylko dla `daily`, `friday` i `backup`, a sam nie wypisuje linii `reasons=` (OB-247, OB-249);
  - `portal_line`: pusta odpowiedź `systemctl` → `not-enabled` (OB-251);
  - `portal_errors_line`: tylko dwa słowa, `unknown` bez powodu (OB-257, OB-252);
  - `portalLog`: `suppressed=` tylko przy powtórce po oknie (OB-261);
  - `chat/route.ts`: `.catch` → `chat_turn=error`, bez `request_error` (OB-257);
  - `login.ts` `hasSession`: `catch` → `return false` (OB-258);
  - `portal-local.sh`: `>Przegląd<` także w `nav.ts`, statycznym `<h1>` w `page.tsx` i `error.tsx` (OB-269);
  - `prod-verify.sh`: `image_present` różne od `yes` → exit 1 (OB-270);
  - `portal_landing=` czytane tylko przez `prod-verify.sh` (OB-266).
- **Duplikaty scalone:**
  - restarty portalu nie liczone, zgłoszone przez dwóch audytorów (OB-259);
  - `portal_errors=unknown` i pusta odpowiedź `systemctl` z dwóch stron (OB-251, OB-252);
  - deduplikacja i `dropped=` z resztą OB-237 (OB-261).
- **Wagi:** brak ustaleń krytycznych. Najcięższe (OB-247, OB-248, OB-257, OB-258, OB-266) dają ciszę tylko przy podwójnej awarii albo opóźnienie do tygodnia, a portal jest jednoosobowy, więc właściciel widzi awarię czatu, gdy go używa.
- **Czego nie udowodniono:**
  - Brak sond w runtime: każde ustalenie jest tylko statyczne.
  - Nie sprawdzono, czy `systemd` na serwerze wysyła `OnFailure` przy każdym restarcie z `Restart=on-failure`, czy dopiero po limicie startów (OB-259).
  - Nie sprawdzono, czy zniekształcone żądanie Server Action od skanera dochodzi do `onRequestError` (OB-262).
  - Nie sprawdzono, jak szybko `journalctl --since -24h` czyta się na produkcji, czyli jak blisko jest limit 20 s (OB-252).
  - Nie sprawdzono, czy prawdziwe linie `portal_errors=` po przeinstalowaniu mają niezerowe liczniki (nie było żadnej komendy produkcyjnej).
  - Nie sprawdzono, ile anonimowych zgłoszeń przychodzi naprawdę.
- **Harness sond:** brak (tryb statyczny, bez `--runtime`).

## Autonomous decisions

- **Wybór obszarów:** wzięto z argumentów kroku. Pytanie AskUserQuestion pominięto zgodnie z kontraktem runu. Odrzucono rotację na nieaudytowane przepływy, bo krok zamyka run i ma sprawdzić to, co run zmienił. Odpowiedź zmieniłaby się, gdyby właściciel chciał rotacji.
- **Dowód w runtime (Krok 4):** nie uruchomiono, bo prompt kroku mówi „static, no --runtime”, a ustaleń krytycznych nie ma. Odpowiedź zmieniłaby się przy fladze `--runtime` albo przy ustaleniu krytycznym.
- **Audytor infrastruktury:** pominięty jako osobny agent. Trzy obszary obejmują całą przekrojową infrastrukturę tego runu (wrapper, `portalLog`, `ad-ops-root`, skrypty prod), a resztę sprawdziłem ręcznie. Odpowiedź zmieniłaby się, gdyby audyt obejmował nowy tracker albo nowy proces.
- **Numeracja:** nowe id od OB-247, bo najwyższe użyte w `context/audits/observability/` to OB-246.
- **Wagi high zamiast critical:** OB-247 (wymaga wyłączonego albo stojącego timera), OB-248 (podwójna awaria: zdarzenie plus SMTP), OB-257 i OB-258 (jedyny użytkownik widzi błąd w UI; alarm jest opóźniony, a nie żaden), OB-266 (`prod-verify` jest w procedurze deployu). Odpowiedź zmieniłaby się, gdyby deploye szły bez agenta uruchamiającego verify albo portal miał innych użytkowników.
- **Liczenie „naprawione”:** ustalenia „naprawione, z lukami” (OB-224, OB-232) liczę jako zamknięte, bo spełniono to, o co prosił poprzedni raport. Luki dostały nowe id.

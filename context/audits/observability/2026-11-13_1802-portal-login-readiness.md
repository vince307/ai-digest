---
type: observability-audit
date: 2026-11-13 18:02
mode: audit
commit: 673076f
branch: docs/observability-audit-2026-11-13-obsfix2
dirty_tree: false
areas: [owner-login-readiness, portal-stop-trail]
area_source: arguments
runtime_proof: not-run
error_tracker: none (kody wyjścia → systemd OnFailure= → ai-digest-alert@ → notify-failure mail z dziennikiem; piątkowa ai-digest-check z portal_line + portal_ready; journald; ad-ops status|runs; prod-verify po deployu)
previous_report: audyt 2026-11-13 16:03 „portal-supervision-owner-login-link” (PR #65, niezmergowany; commit 72a0e4b)
findings: { critical: 0, high: 5, medium: 8, low: 7 }
---

# Audyt obserwowalności: gotowość logowania i ślad zatrzymania portalu (2026-11-13)

Zamknięcie runu `2026-11-13-obsfix2` (slice naprawczy `portal-login-readiness`, PR #66, merge `673076f`, wdrożony). Obszary z argumentów kroku zamykającego:

- **owner-login-readiness:** prośba o link na `/login` → mail z jednorazowym linkiem → `/login/verify` → sesja → bramka `proxy`. Do tego `/api/health/ready` (konfiguracja, `portal.db`, opcjonalnie SMTP) i wiersz startowy z `instrumentation.ts`. Kod: `src/core/portal/{login,log,readiness,startup,config}.ts`, `src/app/api/health/ready/route.ts`, `src/instrumentation.ts`, `src/proxy.ts`, `src/core/db/{open,portal-auth}.ts`, `src/core/mail/smtp.ts`, `deploy/caddy/`.
- **portal-stop-trail:** od zatrzymania lub zabicia jednostki portalu przez zdrowie do dziennika i maila alarmowego, oraz to, jak `ad-ops status|runs` i `prod-verify` czytają gotowość. Kod: `deploy/systemd/ai-digest-run.sh` (`mode_portal`, `health_js`, `mode_portal_stopped`, `portal_line`, `portal_ready`, `mode_alert`, `unit_state_line`), `deploy/systemd/ai-digest-portal.service`, `deploy/ops/ad-ops-root` (`portal_state`, `portal_ready`, `cmd_runs`), `scripts/prod-verify.sh`, `scripts/prod-deploy.sh`, `src/core/run-notify-failure.ts`.

Tryb statyczny (profil `RUN_AUDIT=static`). Nic nie uruchamiano na serwerze, na `data/`, w Dockerze ani przeciw prawdziwemu SMTP.

## 1. TL;DR

- **Krytyczna ślepota OB-39 zeszła do high.** Jest dynamiczny `/api/health/ready`, czytany przez `ad-ops status`, piątkową kontrolę (z SMTP) i `prod-verify`. `ad-ops runs` czyta tag `ai-digest-portal`. Zostaje opóźnienie: między piątkami nic nie zamienia martwego logowania w alarm. Kopia SMTP w `portal.env` jest sprawdzana raz w tygodniu (OB-39, OB-45 częściowo).
- **Sonda gotowości ma skutki uboczne i źle przypisuje winę (OB-63).** `checkDb` otwiera bazę przez `openDatabase`, a ta wykonuje `mkdir` i migracje. Zepsuty SQL migracji w nowym obrazie daje `db=SQLITE_ERROR`. `prod-verify` traktuje to jako EXTERNAL (exit 3, bez rollbacku), choć winny jest obraz. Gałąź `version_mismatch` nigdy nie zadziała.
- **Słowniki stałych słów kończą się przed kodami, które naprawdę występują (OB-64, OB-68).** Błąd bez kodu (natywny binding, `EACCES`/`ENOSPC` z `mkdirSync`) to `Error`/`db=other`, a `other` znaczy dla `prod-verify` „obraz, rollback”. `cmd_runs` ucina wszystko po ` |`, więc w `ad-ops runs` znika każdy `<name> <code>`.
- **Klasyfikacja „kto naprawi” (exit 1/3) obejmuje tylko tokeny gotowości (OB-66, OB-67).** Rollback do obrazu sprzed PR #66 (np. `72a0e4b`) przy włączonym portalu daje `portal_ready=unknown`, a więc exit 1: rollback „nie przechodzi”, choć stary obraz działa. Jednostka `failed` z powodu `portal.env` też kończy się exit 1.
- **Przyczyna zabicia już przeżywa (OB-40, OB-25 zamknięte).** Są wiersze `portal: health-kill`, `portal: stopped exit= oom= health_streak=` i `run: mode=alert … active= result= nrestarts=`. Stan `start-limit-hit` nadal nie dochodzi mailem, bo kolejne żądania `OnFailure=` scalają się z trwającym alarmem (OB-49 częściowo).
- **Błędy Nexta poza `catch` nadal giną (OB-23, teraz high).** Brak `error.tsx`, `global-error.tsx` i `onRequestError`. Wiersze `⨯` nie pasują do filtra `cmd_runs` (OB-69).

## 2. Model przechwytywania

Bez trackera. Ścieżka do człowieka jest jak w `2026-11-12_2342` § 2 i w raporcie z PR #65 § 2. Zmiany z PR #66:

- **Logi portalu:** `src/core/portal/log.ts` `portalLog` pisze jeden wiersz `portal: <event> [detail] [| <name> <code>]` na stderr. Ten sam klucz pisze najwyżej raz na 60 s na proces (`WINDOW_MS`). `describeDbError` bierze tylko nazwę i poprawny kod, nigdy komunikat. `logConfigProblems` wypisuje same nazwy zmiennych. Każdy `catch` w `login.ts` (`confirmLoginLink`, `hasSession`, `endSession`, `requestLoginLink`, `open`) loguje przez `portalLog`.
- **Start:** `src/instrumentation.ts` `register` (tylko `nodejs`) → `startup.ts` `logStartup`: `portal: start config=ok|invalid` plus nazwy. Nigdy nie rzuca i nie kończy procesu. `Dockerfile` kopiuje `src/instrumentation.ts`.
- **Gotowość:** `src/app/api/health/ready/route.ts` `GET` (`connection()`, `no-store`) → `readiness.ts` `checkReadiness`. Zwraca `ready=yes|no`, `config=`, `db=`, `smtp=`, z kodem 200 albo 503. SMTP jest sprawdzane tylko z `?smtp=1`, a wynik (także porażka) jest cache'owany 10 min (`SMTP_CACHE_MS`). Ścieżka jest w `proxy.ts` `OPEN_PATHS`. Caddy `@health path /api/health*` odpowiada 404 publicznie.
- **Czytelnicy gotowości:**
  - wrapper `portal_ready`: `?smtp=1`, tylko w `portal_line` piątkowej `mode_check`, alarm przy `ready≠yes`;
  - `ad-ops-root` `portal_ready`: bez SMTP, pola `portal_ready=`/`portal_problems=` w `ad-ops status`;
  - `prod-verify.sh`: exit 1 dla tokenów obrazu i `unknown`, exit 3 dla nazw konfiguracji, `db=not_configured|busy|SQLITE_*`.
  Dwa parsery są utrzymywane w zgodzie ręcznie.
- **Ślad zatrzymania:**
  - kontener bez `--rm`;
  - `health_js` przed SIGKILL pisze `portal: health-kill pid= failures=` na `/proc/1/fd/2`;
  - `ExecStopPost=-… portal-stopped` (`mode_portal_stopped`) robi jeden `docker inspect` (timeout 5 s), wypisuje `portal: stopped exit= oom= health_streak= result=` i dopiero potem `docker rm -f`;
  - `mode_alert` dopisuje `unit_state_line` (`active= result= nrestarts=`).
- **`ad-ops runs`:** dodatkowo `journalctl -t ai-digest-portal --since -14d`, filtr `^portal: (start|stopped|health-kill|config|login_link|login_confirm|db=|session_check|logout)`, `sed 's/ |.*$//'`, `tail -n 20`.
- **Tożsamość wdrożenia:** `portal: start tag=<sha>` przy starcie (wrapper), `portal_tag=` w `ad-ops status`.

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Właściciel | Journald / ad-ops | Mail / kontrola / verify | Werdykt |
|---|---|---|---|---|
| Brak lub zła zmienna w `portal.env` | „nie jest skonfigurowane” | `start config=invalid` + nazwy; `portal_problems=<NAMES>` | piątek: alarm; verify exit 3 | widoczne, diagnozowalne; opóźnienie do 7 dni (OB-39) |
| Hasło SMTP w `portal.env` przeterminowane | „Nie udało się wysłać linku” | `send failed code= response= command=` (kod ucięty w `runs`, OB-68) | piątek: `smtp=<code>`; `ad-ops status` i verify nie sprawdzają SMTP | widoczne raz w tygodniu (OB-45 częściowo) |
| `portal.db` niezapisywalny lub pełny dysk (`SQLITE_READONLY`/`FULL`) | redirect na `/login` / „spróbuj ponownie” | `db=unavailable \| SqliteError SQLITE_…` (w `runs` bez kodu) | `ad-ops status` `db=SQLITE_…`; piątek alarm; verify exit 3 | widoczne, z opóźnieniem |
| `EACCES`/`ENOSPC` z `mkdirSync`, natywny binding nie ładuje się | jak wyżej | `db=unavailable \| Error` | `db=other` → verify exit 1 (rollback) | **niediagnozowalne, zła klasa** (OB-64) |
| Zepsuty SQL migracji w nowym obrazie | wylogowany | `db=unavailable \| SqliteError SQLITE_ERROR` | `db=SQLITE_ERROR` → verify exit 3, bez rollbacku | **zła klasa: wina obrazu jako zewnętrzna** (OB-63) |
| Rollback poniżej `673076f` przy włączonym portalu | działa | — | `portal_ready=unknown` → verify exit 1 | **fałszywa porażka rollbacku** (OB-66) |
| Zawieszony Next po pierwszym sukcesie | kill → restart | `health-kill`, `stopped exit=137 health_streak=` | mail z `result=`/`nrestarts=` | naprawione (OB-40) |
| Pętla crashy do limitu startów | `failed` na stałe | `stopped …` | 1 mail ze stanem z pierwszej porażki; `start-limit-hit` tylko w piątek | częściowo (OB-49) |
| Wyjątek poza `catch` (Server Action, render) | angielska strona 500 Nexta | ` ⨯ …` poza filtrem `runs` | nic | **ślepe** (OB-23, OB-69) |
| `die` w `mode_portal` (brak `portal.env`, brak obrazu) | portal nie wstaje | `run: mode=portal …` poza filtrem `runs` | mail `OnFailure=` | widoczne mailem, nie w `runs` (OB-69) |

## 4. Systemowe przyczyny źródłowe

1. **Gotowość jest podpięta do deployu i do piątku, nie do ścieżki alarmu.** Health zabija tylko przy martwej żywotności. Martwe logowanie między piątkami widzi tylko ktoś, kto sam uruchomi `ad-ops status`. Wyjaśnia: OB-39 (reszta), OB-45 (reszta), OB-49.
2. **Sonda dzieli ścieżkę zapisu z aplikacją.** `checkDb` używa `openDatabase` (mkdir, WAL, migracje), więc pomiar zmienia stan i błędy migracji udają błędy dysku. Wyjaśnia: OB-63, OB-79.
3. **Bezpieczna sanityzacja przez cięcie.** `describeDbError`/`dbWord` (`other`), `sed 's/ |.*$//'`, `unknown`, `none` chronią sekrety, ale usuwają jedyny token potrzebny osobie reagującej, a słowniki nie obejmują `E*`, statusu HTTP ani odpowiedzi SMTP. Wyjaśnia: OB-64, OB-68, OB-71, OB-74, OB-76.
4. **„Kto naprawi” (exit 1/3) tylko dla tokenów gotowości.** Brak trasy na starym obrazie, stan jednostki i błędy systemu plików wpadają do domyślnego „obraz, rollback”. Wyjaśnia: OB-64, OB-66, OB-67.
5. **Okno `ad-ops runs` filtrowane po słowach, przycinane liczbą wierszy.** Wiersze `die`, `docker:` i `⨯` nie pasują do filtra. Powtarzające się błędy (dedup tylko 60 s) wypychają wiersze cyklu życia. Wyjaśnia: OB-69, OB-70, OB-23.

## 5. Ustalenia według obszaru

Sprawdzone ręcznie oznaczono ✔ (patrz § 8).

### owner-login-readiness

| # | Lokalizacja (plik + symbol) | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-39 ✔ (reszta) | `ai-digest-run.sh` `portal_line`/`portal_ready` (tylko `mode_check`, piątek 09:15); brak alarmu na wiersze `portal: … result=failed\|db error` | coverage-gap | high (było critical) | Pełny dysk, `portal.db` tylko do odczytu albo zrotowane hasło SMTP: właściciel nie może się zalogować do 7 dni, a jedynym sygnałem jest ręczne `ad-ops status`. | Dzienny odczyt gotowości (bez SMTP) w `mode_daily` jako powód alarmu albo licznik wierszy `result=failed\|db error` z 24 h. |
| OB-63 ✔ | `readiness.ts` `checkDb` → `portal-auth.ts` `openPortalDb` → `open.ts` `openDatabase` (`mkdirSync`, `migrate`); `prod-verify.sh` (`db=SQLITE_*` = EXTERNAL) | flattened-response | high | Sonda tworzy katalog i migruje bazę, także z `ad-ops status`. Błędny SQL migracji w nowym obrazie daje `db=SQLITE_ERROR`, a verify kończy się exit 3 „EXTERNAL” bez rollbacku: osoba reagująca szuka winy w dysku lub `portal.env`. `version_mismatch` to martwa gałąź. | Otwierać bazę w sondzie bez migracji (readonly, porównać `user_version` z `migrationCount`). Błąd wewnątrz `migrate` owijać jako `MIGRATION_FAILED` z `cause`. |
| OB-64 ✔ | `log.ts` `describeDbError`; `readiness.ts` `dbWord` (`other`); `prod-verify.sh` (`db=other` = obraz) | identity-lost | high | Błąd bez poprawnego kodu (natywny `better-sqlite3`, `Error` z `mkdirSync`) to `db=unavailable \| Error` i `db=other`. `EACCES`/`ENOSPC`/`EROFS` (właściciel katalogu stanu, pełny dysk) też dają `other`, więc verify robi rollback, który nic nie naprawi. | Mapować `E*` z systemu plików na stałe słowa klasy zewnętrznej; dla błędów bez kodu raz wypisać pierwszy wiersz komunikatu (bez ścieżek i wartości). |
| OB-23 ✔ | brak `src/app/**/error.tsx`, `global-error.tsx`, `instrumentation.ts` `onRequestError` | coverage-gap | high (było medium) | Wyjątek poza `catch` (`cookies().set`, `composeLoginMail`, render) to domyślna strona 500 Nexta i wiersz ` ⨯`, którego nie czyta nic (OB-69). | `onRequestError` z wierszem `portal: request_error route= digest= \| <name> <code>`; polskie `error.tsx` według `designs/` (DESIGN-GAP, jeśli brak). |
| OB-71 | `login.ts` `open` (`portalLog("db=unavailable")` bez operacji; klucz dedup = wiersz) | missing-context | medium | Błąd w `hasSession` z `proxy` tłumi przez 60 s ten sam wiersz z `login_confirm`/`logout`. Nie wiadomo, który krok padł. | Detal `op=session_check\|login_link\|login_confirm\|logout`. |
| OB-72 | `readiness.ts` `smtpVerdict` (cache 10 min także porażek, bez znacznika) | swallowed | medium | Maintainer poprawia hasło i ponawia kontrolę: przez 10 min dalej widzi `smtp=failed`, bez informacji, że to z cache. | Cache'ować tylko `ok` albo dopisać `cached_age=<s>`. |
| OB-73 | `proxy.ts` `proxy` / `session.ts` `requireSession` (błąd bazy → 307 na `/login`) | flattened-response | medium | Niedostępna baza wygląda dla właściciela jak wygasła sesja; w dzienniku jest tylko zdeduplikowany `db=unavailable`. Ciąg dalszy OB-52 (UI nadal nie rozróżnia `unavailable` od `busy`). | Wiersz `session_check result=unavailable` i strona 503 zamiast redirectu przy trwałym błędzie. |
| OB-79 | `startup.ts` `logStartup` (tylko konfiguracja) | coverage-gap | low | `DB_TOO_NEW` po rollbacku pojawia się dopiero przy pierwszym żądaniu lub sondzie. | Przy starcie jeden wiersz `portal: start db=<word>` (po naprawie OB-63, bez migracji). |
| OB-80 | `login.ts` `requestLoginLink` (`redact(\`${name}: ${message}\`.slice(0, 200))`) | config (prywatność) | low | Najpierw cięcie, potem redakcja: sekret przecięty na znaku 200 zostawia prefiks, którego `redactor` (dokładne dopasowanie) nie rozpozna. | Najpierw redagować, potem ciąć. |

### portal-stop-trail

| # | Lokalizacja (plik + symbol) | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-66 ✔ | `prod-verify.sh` (`p_ready == unknown` → `image_fault=1`); `ad-ops-root` `portal_ready` | flattened-response | high | Rollback do sha sprzed `673076f` (np. `72a0e4b`) przy `portal=enabled`: stary obraz nie ma trasy (401 z `proxy`), więc `unknown` i exit 1. Rollback wygląda na nieudany, choć obraz działa. To samo co follow-up F2 z impl-review. | Osobne `portal_ready=absent` (status ≠ 200/503 lub brak `ready=`); verify traktuje je jak brak wiersza (notice). |
| OB-67 | `prod-verify.sh` (gałąź active/tag/health); `ad-deploy-root` `portal_restart` (nie startuje jednostki nieaktywnej) | flattened-response | medium | Jednostka `failed` po `die` w `mode_portal` (brak `portal.env`) albo `start-limit-hit`: verify exit 1, więc rollback, który nie naprawi konfiguracji. | `portal_active=failed\|inactive` jako exit 3 albo `reset-failed` i start w deployu. |
| OB-68 ✔ | `ad-ops-root` `cmd_runs` (`sed 's/ \|.*$//'`) | identity-lost | medium | `login_link db error \| SqliteError SQLITE_READONLY` w `ad-ops runs` to tylko `login_link db error`. Jedyna przyczyna znika, a osoba reagująca ma tylko `ad-ops`. | Przepuszczać ogon pasujący do `^[A-Za-z]+( [A-Z][A-Z0-9_]+)?$` albo przenieść kod do `detail`. |
| OB-69 | `cmd_runs` (filtr `^portal: (…)` dla tagu `ai-digest-portal`) | coverage-gap | medium | Pod tym samym tagiem nie widać: `run: mode=portal …` z `die`/`wrapper error`, `docker: Error response…` (exit 125, konflikt nazwy), ` ⨯`/`uncaughtException` (OB-57). | Dopasować też `^run: mode=portal(-stopped)? ` i `^docker: ` (do stałych słów) oraz `⨯` jako sam znacznik. |
| OB-70 | `cmd_runs` (`tail -n 20` z 14 dni); `log.ts` `portalLog` (bez licznika stłumionych) | logged-not-captured | medium | Trwały `session_check db error` (dedup tylko 60 s) zapełnia 20 wierszy w ~20 min i wypycha `start`/`stopped`/`health-kill`. Sto porażek i jedna wyglądają tak samo. | Osobny ogon wierszy cyklu życia; `repeated=<n>` na następnym wypisanym wierszu. |
| OB-49 (reszta) | `ai-digest-run.sh` `unit_state_line` (stan z chwili pierwszego alarmu); `ai-digest-alert@.service` (oneshot, scalanie) | identity-lost | medium | Mail ma `active=activating nrestarts=1`; późniejsze `OnFailure=` scalają się z trwającym alarmem, więc `start-limit-hit` nie przychodzi mailem, tylko w piątek. | W `mode_alert` odczekać lub odczytać stan ponownie przed wysłaniem; alarm w piątek przy `Result=start-limit-hit`. |
| OB-74 | `ai-digest-run.sh` i `ad-ops-root` `portal_ready` (wszystko → `unknown`) | flattened-response | low | Nieudany `docker exec`, timeout, 401/404 i puste ciało dają ten sam `ready=unknown problems=unknown`. | Stałe słowa `exec_failed`, `timeout`, `no_route`, z kodem HTTP. |
| OB-75 | dwa parsery `portal_ready` (wrapper: `?smtp=1`, 45/50 s; `ad-ops-root`: 10/15 s) | config | low | Wolny `BEGIN IMMEDIATE` daje `unknown` w `ad-ops` i w verify (rollback), a w piątek `yes`. Zgodność utrzymywana ręcznie. | Test porównujący obie funkcje albo wspólny helper. |
| OB-76 | wrapper `portal_ready` (gałąź `smtp=`: bierze `code=`, gubi `response=`) | missing-context | low | `smtp=failed code=other response=535` staje się `smtp=other`; odrzucone AUTH nie do odróżnienia od sieci. | Zachować `response=<3 cyfry>`. |
| OB-77 | `ai-digest-run.sh` `mode_portal` (`run docker rm -f ai-digest-portal >/dev/null 2>&1 \|\| true`) | swallowed | low | Gdy `portal-stopped` nie zadziałał (dockerd w dół przy restarcie `PartOf=`), następny start po cichu kasuje stary kontener z `OOMKilled`/`ExitCode`. | `inspect` przed `rm` i wiersz `portal: stale exit= oom=`. |
| OB-78 | `ai-digest-run.sh` `unit_state_line` (bez tagu obrazu) | missing-context | low | `portal: start tag=` leży na początku długiego wywołania i wypada z 500-wierszowego ogona `notify-failure`; mail nie mówi, który obraz padł. | `app_tag=` w `unit_state_line`. |

## 6. Rekomendowana kolejność poprawek

1. **OB-63 + OB-64 + OB-66 + OB-67: sonda bez skutków ubocznych i poprawna klasa „kto naprawi”.** Otwarcie readonly bez migracji, słownik `E*` jako zewnętrzne, `absent` dla starego obrazu, stan jednostki jako exit 3. Zamyka fałszywe rollbacki i fałszywe „EXTERNAL”. Ograniczenie: tylko stałe słowa i kody, nigdy wartości ani ścieżki (test-plan ryzyko #7). Każda zmiana słownika dotyka obu parserów (OB-75).
2. **OB-39 (reszta) + OB-45 (reszta): gotowość w ścieżce alarmu codziennie.** Odczyt bez SMTP w `mode_daily` jako powód alarmu. SMTP kopii portalu częściej niż raz w tygodniu, np. codzienne `?smtp=1` z cache. Ograniczenie: alarm tylko przy `portal=enabled`; częstotliwość kontroli to decyzja ownera (FU-2).
3. **OB-68 + OB-69 + OB-70: `ad-ops runs` niesie przyczynę.** Kod po ` |`, wiersze `die`/`docker:`/`⨯`, osobny ogon cyklu życia.
4. **OB-23: `onRequestError` i `error.tsx`.** Wiersz w dzienniku zawsze, strona według `designs/`.
5. **OB-49 (reszta), OB-71, OB-72, OB-73:** stan końcowy jednostki, `op=` w `db=unavailable`, cache SMTP, 503 zamiast redirectu.
6. Reszta (low) przy najbliższej edycji danego pliku.

## 7. Zmiany od ostatniego audytu

Poprzedni raport: audyt 2026-11-13 16:03 „portal-supervision-owner-login-link” (PR #65, gałąź `docs/observability-audit-2026-11-13-obsfix-s01`, niezmergowany; commit `72a0e4b`). Status 11 ustaleń, które slice `portal-login-readiness` miał zamknąć:

| Poprzednie id | Status | Dowód (plik + symbol) |
|---|---|---|
| OB-39 | **partly** (critical → high) | `src/app/api/health/ready/route.ts` `GET` (`connection()`, `no-store`), `readiness.ts` `checkReadiness`, wrapper `portal_line`/`portal_ready`, `ad-ops-root` `portal_state`/`portal_ready`/`cmd_runs` (tag `ai-digest-portal`), `prod-verify.sh` (blok gotowości). Reszta: alarm tylko w piątkowej `mode_check`; brak alarmu na wiersze `portal:` (OB-39 reszta w § 5). |
| OB-43 | closed | `instrumentation.ts` `register` → `startup.ts` `logStartup` (`portal: start config=…` + nazwy); `log.ts` `logConfigProblems` w `requestLoginLink`, `confirmLoginLink`, `hasSession`. |
| OB-45 | **partly** | `readiness.ts` `verifySmtp`/`smtpVerdict` (`smtp=failed code= response=`), czytane z `?smtp=1` tylko przez wrapper `portal_ready` w piątek. `ad-ops-root` `portal_ready` i `prod-verify` nie sprawdzają SMTP. Wrapper gubi `response=` (OB-76), porażka jest cache'owana 10 min (OB-72). |
| OB-41 | closed | `login.ts` `confirmLoginLink`: `catch (e)` → `portalLog("login_confirm db error")`, `result=unavailable\|busy`. |
| OB-42 | closed | `login.ts` `hasSession`: `portalLog("session_check db error")`, `logConfigProblems` przy złej konfiguracji. Reszta UI w OB-73. |
| OB-44 | closed | `open.ts` `coded` + `migrate`: `DB_TOO_NEW`, `MIGRATION_GAP`, `MIGRATION_NAME`, `MIGRATIONS_MISSING`. Błędy bez kodu poza `migrate` to nowe OB-64. |
| OB-51 | closed | `login.ts` `endSession`: `portalLog("logout db error")`. |
| OB-53 | closed | `login.ts` `requestLoginLink`: `login_link db error \| <name> <code>` (`describeDbError`), `send failed code= response= command=`. Reszta: redakcja po cięciu (OB-80). |
| OB-40 | closed | `ai-digest-run.sh` `health_js` (`portal: health-kill pid= failures=` na `/proc/1/fd/2`), `mode_portal_stopped` (`exit= oom= health_streak= result=`), brak `--rm`; `scripts/image-smoke.sh` sprawdza, że wiersz dociera do `docker logs`. Reszta (low): zapis w `catch{}`, brak wiersza przy zerze dopasowanych procesów. |
| OB-25 | closed | `mode_portal_stopped`: `timeout 5 docker inspect` (`State.ExitCode`, `OOMKilled`, `Health.FailingStreak`) przed `timeout 10 docker rm -f`. |
| OB-49 | **partly** | `unit_state_line` w `mode_alert` (`active= result= nrestarts=`), ale stan z chwili pierwszego alarmu; scalone `OnFailure=` gubią `start-limit-hit` (OB-49 reszta w § 5). |

Razem: **8 closed, 3 partly, 0 open.**

Pozostałe ustalenia z PR #65, sprawdzone przy okazji:

| Id | Status | Dowód |
|---|---|---|
| OB-46 | still open | `health_js`: `catch{process.exit(1)}` przed pierwszym sukcesem, `AbortSignal.timeout(4000)` przy `--health-timeout 5s`. |
| OB-47 | partly | `deploy/README.md` § 16 poprawiony (restart 143 bez maila); `NRestarts` nadal nie ma w `portal_state`. |
| OB-48 | still open | `portal_line`: `return 0` przy każdym stanie poza `enabled`. |
| OB-50 | still open | `cmd_runs`: `tail -n 30` dla wszystkich trybów, wiersze `timer=` poza `^run: mode=`. |
| OB-52 | partly | Rozróżnienie jest w dzienniku (`result=unavailable`), w UI nadal `busy`/`failed` (OB-73). |
| OB-54, OB-58 | still open | `requestLoginLink` liczy prośbę przed `sendMail`; wysyłka logowania bez całkowitego limitu czasu (tylko sonda ma 10/10/20 s). |
| OB-55 | partly | Jest `portal: start tag=<sha>`; brak `APP_TAG` w env portalu. |
| OB-57 | still open | ` ⨯`/`uncaughtException` poza filtrem `cmd_runs` (OB-69). |
| OB-59 | latent, zabezpieczone | Wrapper `open` zostaje, `proxy` nie rzuca na ścieżce bazy. |
| OB-19, OB-21, OB-22 | still open | Brak `NRestarts`; `ad-deploy-root` `portal_restart` nadal `health=none` po nieudanym restarcie; `health=none`/`active=other` spłaszczają przyczyny. |
| OB-33 | still open, zakres rośnie | `run-notify-failure.ts` `INTRO["ai-digest-check.service"]` mówi tylko o digeście, a alarm kontroli może być teraz `portal … ready=no`. |
| OB-56, OB-60, OB-61, OB-62 | not re-checked | Poza obszarem; kod (`deploy/caddy`, log driver, wersja Dockera, `ad-backup`) bez zmian dotyczących tych ustaleń. |

## 8. Metoda i ograniczenia

- **Agenci.** Dwóch audytorów równolegle, tylko do odczytu: strona aplikacji (logowanie i gotowość) oraz strona ops (jednostka, wrapper, `ad-ops-root`, `prod-verify`). Każdy dostał listę ustaleń z PR #65 do ponownego sprawdzenia. Diff slice'a (`72a0e4b..673076f`, 33 pliki) przeczytałem sam w części: `log.ts`, `readiness.ts`, `startup.ts`, `instrumentation.ts`, trasę `ready`, diff `login.ts`, `cmd_runs`, `portal_line`, wrapper `portal_ready`, `unit_state_line`.
- **Sprawdzone ręcznie** (✔ w § 5, wszystkie potwierdzone):
  - `open.ts` `openDatabase`: `mkdirSync` i `migrate` w każdym otwarciu; `readiness.ts` `checkDb` woła `openPortalDb` → `openDatabase` (OB-63).
  - `prod-verify.sh`: `db=SQLITE_*` → EXTERNAL; `unknown`/`other` → `image_fault=1` (OB-63, OB-64, OB-66).
  - `log.ts` `describeDbError` i `readiness.ts` `dbWord`: bez kodu → nazwa / `other` (OB-64).
  - `ad-ops-root` `cmd_runs`: `sed 's/ |.*$//'`, `tail -n 20`, filtr słów (OB-68).
  - `ai-digest-check.timer`: `OnCalendar=Fri … 09:15`, jedyne wywołanie `portal_line` (OB-39 reszta).
  - Brak `error.tsx`/`global-error.tsx`/`onRequestError` (OB-23).
  - `mode_portal`: `run docker rm -f ai-digest-portal >/dev/null 2>&1 || true` (OB-77).
- **Korekty ważności.**
  - OB-39 obniżone do high, zgodnie z warunkiem zapisanym w PR #65 („endpoint gotowości czytany przez kontrolę albo wiersze `portal:` w `ad-ops runs`”). Oba warunki są spełnione.
  - Uwagi audytorów o „redakcji” i „dedup” połączone w OB-80 i OB-70.
  - N2 audytora aplikacji i ustalenie 3 audytora ops złączone w OB-64.
  - OB-66 to ten sam mechanizm co follow-up F2 impl-review, opisany tu jako ustalenie, bo dotyczy ścieżki rollbacku.
- **Nieudowodnione (tylko statycznie):**
  - że zepsuta migracja faktycznie daje `SQLITE_ERROR`, a nie inny kod;
  - zachowanie `portal_ready` na obrazie `72a0e4b` (401 z `proxy` wnioskowane z kodu i follow-upu F2);
  - scalanie `OnFailure=` przy pętli startów (OB-49);
  - dotarcie wiersza `health-kill` do journald na serwerze (smoke dowodzi go tylko w `docker logs`);
  - doręczenie maila logowania i alarmu przez prawdziwy SMTP;
  - wszystko, co wymaga włączonego portalu, Caddy i DNS (kroki maintainera, runbook § 16). Portal na produkcji nie jest jeszcze włączony.
- **Dowód w runtime:** nieuruchomiony, brak harnessu sond. Nie dotykano `data/`, `.env`, `designs/` ani serwera.

## Autonomous decisions

- **Obszary.** Wzięte z argumentów kroku zamykającego (`area_source: arguments`), bez AskUserQuestion.
  - Odrzucono: rotację z dokumentów bazowych.
  - Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4).** Nieuruchomiony; tryb statyczny z polecenia i profilu (`RUN_AUDIT=static`).
  - Zmieniłoby to: `--runtime`. Kandydaci: sonda z `portal.db` w katalogu tylko do odczytu, migracja z błędnym SQL (OB-63), stary obraz `72a0e4b` czytany przez `portal_ready` (OB-66).
- **Fan-out.** Dwóch audytorów (aplikacja, ops) zamiast obszar + osobny audytor infrastruktury. Infrastrukturę (Caddy, Dockerfile, `instrumentation.ts` w standalone) objęli obaj w swoich zakresach.
  - Zmieniłoby to: pojawienie się trackera błędów.
- **Ważność.** 0 CRITICAL. Każda realistyczna awaria logowania ma teraz co najmniej jeden sygnał dla osoby reagującej: `ad-ops status`, piątkowy alarm albo exit `prod-verify`.
  - Zmieniłoby to: dowód, że piątkowy `portal_ready` nie dochodzi do alarmu, albo włączony portal bez żadnego odczytu gotowości.
- **Numeracja.** Nowe id zaczynają się od OB-63, kontynuując PR #65 (OB-39–OB-62), choć tamten raport nie jest zmergowany.
- **Krok 7.** Zastąpiony opisem PR. Ustalenia idą do okresowego slice'a poprawek (zasada „audit findings batched”).

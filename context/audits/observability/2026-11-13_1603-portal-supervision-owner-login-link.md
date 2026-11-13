---
type: observability-audit
date: 2026-11-13 16:03
mode: audit
commit: 72a0e4b
branch: docs/observability-audit-2026-11-13-obsfix-s01
dirty_tree: false
areas: [portal-supervision, owner-login-link]
area_source: arguments
runtime_proof: not-run
error_tracker: none (kody wyjścia → systemd OnFailure= → ai-digest-alert@ → notify-failure mail z dziennikiem; piątkowa ai-digest-check z portal_line i backup/pull; journald; ad-ops status|runs; prod-verify po deployu)
previous_report: context/audits/observability/2026-11-12_2342-portal-db-backup.md
findings: { critical: 1, high: 6, medium: 12, low: 5 }
---

# Audyt obserwowalności: nadzór portalu i logowanie właściciela (2026-11-13)

Obszary (z argumentów), zamknięcie runu `2026-11-13-obsfix-s01`:

- **portal-supervision** (fix `portal-backup-watch`, PR #62, i fix `portal-proc-lookup`, PR #63): ścieżki restartu i zabicia jednostki portalu, komenda zdrowia `health_js`, wiersze `portal=` i `backup=` piątkowej kontroli, pola `portal_*` w `ad-ops status`, wiersze `pull:` konta `ad-backup` w `ad-ops runs`. Kod: `deploy/systemd/ai-digest-portal.service`, `deploy/systemd/ai-digest-run.sh` (`mode_portal`, `portal_line`, `mode_check`, `mode_alert`), `deploy/ops/ad-ops-root` (`portal_state`, `cmd_runs`), `deploy/ops/ad-backup` (`note`), `scripts/image-smoke.sh`, `src/core/run-notify-failure.ts`.
- **owner-login-link** (S-01, PR #64, merge `72a0e4b`): prośba o link → mail logowania → potwierdzenie i zużycie kodu → sesja → bramka `proxy` → wylogowanie, z throttlingiem, stanem „nie skonfigurowano”, błędami otwarcia `portal.db` i błędami SMTP w kontenerze portalu wystawionym do internetu. Kod: `src/core/portal/login.ts`, `src/core/portal/config.ts`, `src/core/db/portal-auth.ts`, `src/core/db/open.ts`, `src/core/mail/smtp.ts`, `src/core/mail/login-mail.ts`, `src/app/login/`, `src/app/session.ts`, `src/app/logout.ts`, `src/proxy.ts`.

Tryb statyczny (polecenie kroku zamykającego, profil `RUN_AUDIT=static`). Nic nie było uruchamiane na serwerze, na `data/`, w Dockerze ani przeciw prawdziwemu SMTP. Portal na produkcji (`72a0e4b`) jest zainstalowany, ale jednostka nie jest jeszcze włączona (runbook `deploy/README.md` § 16).

## 1. TL;DR

- **Logowanie może być całkiem martwe, a każdy sygnał świeci na zielono (CRITICAL, OB-39).** `/api/health` to prerenderowany statyczny plik. `health_js`, `portal_line` i `prod-verify` pytają tylko o niego, o `is-active` i o tag obrazu. Nic nie dotyka `portal.db`, `portal.env` ani SMTP. Wiersze `portal: …` z dziennika (`SyslogIdentifier=ai-digest-portal`) nie trafiają ani do `ad-ops runs`, ani do żadnego alarmu. Zły `portal.env`, niezapisywalny lub „nowszy” `portal.db` po rollbacku, odrzucone hasło SMTP: właściciel widzi „Spróbuj ponownie za chwilę”, osoba reagująca nie widzi nic.
- **Fail-closed zrealizowane jako fail-silent.** `hasSession` (`catch {}` → `false`), `confirmLoginLink` (`catch {}` → `busy`) i `endSession` (pusty `catch`) połykają błędy bazy bez wiersza. Brak konfiguracji sesji wylogowuje każdego bez logu. `readPortalConfig` liczy `problems`, ale nikt ich nie wypisuje (OB-41, OB-42, OB-43, OB-51).
- **Przyczyna jest kasowana razem z kontenerem.** Zabicie przez `health_js` daje mail `exit 137` bez słowa o zdrowiu, nie do odróżnienia od OOM i ręcznego `docker kill` (OB-40). `open` loguje tylko `name` i `code`, więc „database version N is newer than the code” po rollbacku staje się `db=unavailable | Error` (OB-44).
- **Druga kopia sekretów SMTP bez kontroli.** Portal czyta `SMTP_*` z własnego `portal.env`. Codzienny `check-mail` sprawdza tylko `secrets.env`. Rotacja hasła w jednym pliku po cichu psuje logowanie (OB-45).
- **OB-15, OB-16 i OB-28 naprawione, OB-29 prawie.** Zostają luki: zdrowie nie uzbraja się przed pierwszym sukcesem (OB-46), runbook obiecuje mail przy `docker stop`, którego nie ma (OB-47), wyłączony portal nie jest alarmem (OB-48), okno `ad-ops runs` (30 wierszy) gubi piątkową kontrolę przed poniedziałkiem (OB-50).

## 2. Model przechwytywania

Bez zmian względem `2026-11-12_2342` § 2 (brak trackera, ścieżka kod wyjścia → `OnFailure=` → `notify-failure`, journald jako jedyny magazyn logów, piątkowa `ai-digest-check` jako watchdog). Zmiany z tego runu:

- **Jednostka portalu** (`ai-digest-portal.service`): `PartOf=docker.service`, `RestartForceExitStatus=143` (zewnętrzny SIGTERM restartuje), `SuccessExitStatus=130 143`, `StartLimitBurst=5`/`StartLimitIntervalSec=3600`, `OnFailure=` jak dotąd. Na systemd 255 `OnFailure=` odpala przy każdym nieudanym przebiegu, także przed auto-restartem (`context/archive/2026-11-13-portal-backup-watch/research.md` § 2). Zewnętrzny SIGTERM z `RestartForceExitStatus` daje restart bez `OnFailure=` (tamże, przypadek 2: `marks 0`).
- **Komenda zdrowia** (`ai-digest-run.sh` `mode_portal` `health_js`): `fetch http://127.0.0.1:3000/api/health` z `AbortSignal.timeout(4000)`, licznik w `/tmp/hc`. Po pierwszym sukcesie trzy porażki z rzędu wysyłają SIGKILL do każdego procesu o `ppid` 1 (poza PID 1). Kontener startuje z `--init` (`PORTAL_FLAGS`). Lookup przez `/proc/*/stat` (fix `portal-proc-lookup`), bo Next natywnie nadpisuje `process.title`. Natywny dowód na amd64 to smoke w jobie `build` Deploy (`scripts/image-smoke.sh` `stop_js` i asercja 137).
- **Piątkowa kontrola** (`mode_check`): `backup=not-enabled after-setup` (alarm, gdy istnieje stempel kopii lub pulla przy wyłączonym timerze), `portal_line` (`portal=not-enabled` bez alarmu albo `portal=enabled active= health= image=`, alarm, jeśli nie `active`+`healthy`+`current`; do 12 odczytów co 5 s).
- **`ad-backup`** loguje `note` (`pull: list|get|ack|store …`) dla każdego czasownika. `ad-ops-root` `cmd_runs` czyta tag `ai-digest-run` (`^run: mode=(daily|friday|check|backup|alert) `, `tail -n 30`) i `ad-backup` (`^pull: `, `tail -n 10`). Tagu `ai-digest-portal` nie czyta.
- **Logowanie (S-01).** Next 16.4.6 standalone w kontenerze, `NODE_ENV=production` i `AI_DIGEST_ROOT=/srv/ai-digest` z `Dockerfile`, `--env-file portal.env` (siedem nazw: `SMTP_*`, `MAIL_FROM`, `PORTAL_LOGIN_EMAIL`, `PORTAL_PUBLIC_URL`), stan w `portal-state` → `/srv/ai-digest/data/portal/portal.db` (osobny tor migracji `portal-migrations/`). `src/proxy.ts` działa w runtime Node (domyślny w v16) na każdej ścieżce poza statyką. Bazy dotyka tylko przy obecnym ciasteczku sesji. Każde wywołanie otwiera i zamyka `portal.db` (`openDatabase`, migracje). Wiersze na stdout/stderr: `portal: login_link result=sent|throttled|not_configured|failed|busy`, `portal: login_confirm result=ok|invalid|not_configured|busy`, `portal: db=unavailable | <name> <code>`, `portal: login_link db error | <name>`, `portal: login_link send failed | <redacted name: message, 200 znaków>`. Brak `src/instrumentation.ts`, `error.tsx`, `global-error.tsx`. Nieobsłużony wyjątek w Server Action lub `proxy` Next loguje ze stosem na stderr (`lib/router-server.js` `logErrorWithOriginalStack`) i zwraca 500. Proces nie kończy się przy `uncaughtException`/`unhandledRejection` (`node-environment-extensions/process-error-handlers.js`), więc nie ma `OnFailure=`.
- **Tożsamość wdrożenia portalu:** tylko `docker inspect` (`portal_tag=` w `ad-ops status`, `image=` w kontroli). Żaden wiersz dziennika portalu nie niesie sha.

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Odpowiedź / jednostka | Journald / ad-ops | Mail / kontrola | Werdykt |
|---|---|---|---|---|
| Brak lub zła zmienna w `portal.env` (`SMTP_PASS`, `PORTAL_PUBLIC_URL`) | „nie jest skonfigurowane” albo cichy redirect na `/login` | `result=not_configured` bez nazw; przy złym `PORTAL_PUBLIC_URL` nic | brak; `health=healthy` | **ślepe** (OB-39, OB-43) |
| `portal.db` niezapisywalny, pełny dysk, uszkodzony | redirect na `/login`, „Spróbuj ponownie za chwilę” | `db=unavailable \| SqliteError SQLITE_…` (poza `ad-ops`) | brak; `health=healthy` | **ślepe dla osoby reagującej** (OB-39) |
| Rollback obrazu przez migrację portalu (`portal.db` nowszy) | jak wyżej, na zawsze | `db=unavailable \| Error` (komunikat zgubiony) | brak | **ślepe i niediagnozowalne** (OB-39, OB-44) |
| Błąd bazy po udanym otwarciu (`findSession`, `consumeLoginToken`) | wylogowanie / „busy” | brak wiersza / `result=busy` | brak | **połknięte** (OB-41, OB-42) |
| SMTP odrzuca (hasło w `portal.env` przeterminowane) | „Nie udało się wysłać linku”, po 3 próbach „Zbyt wiele próśb” | `send failed \| …` bez `responseCode` | brak; `check-mail` zielony (patrzy na `secrets.env`) | ślepe (OB-45, OB-54) |
| Zawieszony Next po pierwszym sukcesie | kill 137 → restart | `ai-digest-portal` (poza `ad-ops`) | 1 mail `exit 137` bez przyczyny | widoczne, niediagnozowalne (OB-40) |
| Next zawieszony od startu lub probe zabity timeoutem dockera | `unhealthy`, jednostka `active` | `portal_health=unhealthy` na żądanie | dopiero piątek (`portal_line`) | do 7 dni ciszy (OB-46) |
| `docker stop` z zewnątrz | restart (143) | brak | brak (runbook twierdzi, że mail jest) | ciche (OB-47) |
| Pętla crashy do limitu startów | `failed` na stałe | — | 1–N maili, bez „start-limit-hit” | widoczne, bez stanu końcowego (OB-49) |
| Portal wyłączony (`disable --now`) po wdrożeniu | — | `portal=not-enabled` | brak alarmu | **ślepe** (OB-48) |
| Wyłączony timer kopii po pierwszym stemplu | — | `backup=not-enabled after-setup` | alarm w piątek | naprawione (OB-28) |
| `get`/`ack` z Pi kończy się błędem | — | `pull: get|ack … rc=` w `ad-ops runs` | piątek (`pull_ok` stale) | prawie naprawione (OB-29; luki OB-62) |

## 4. Systemowe przyczyny źródłowe

1. **Mierzona jest żywotność, nie funkcja.** Statyczna trasa zdrowia, zgodność tagu i świeżość stempli mówią „ok”, gdy logowanie, baza portalu albo publiczna ścieżka Caddy nie działają. Wyjaśnia: OB-39, OB-43, OB-45, OB-18, OB-24.
2. **Fail-closed jako fail-silent.** Każdy błąd bazy lub konfiguracji portalu staje się kodem wyniku dla UI (`false`, `busy`, `not_configured`). Wiersz logu powstaje tylko na części gałęzi i gubi `code` lub komunikat. Wyjaśnia: OB-41, OB-42, OB-43, OB-44, OB-51, OB-52, OB-53.
3. **Dziennik portalu leży poza ścieżką alarmu i oknem `ad-ops`.** Silnik ma wiersze `run:` filtrowane do `ad-ops runs` i alarmów. Wiersze `portal:` nie idą nigdzie, a Next kończy się tylko przy SIGKILL. Okno `runs` jest dodatkowo przycinane liczbą wierszy, nie przydatnością. Wyjaśnia: OB-39, OB-50, OB-57, OB-20.
4. **Przyczyna znika razem z kontenerem.** `--rm` i `ExecStopPost=-docker rm -f` kasują `State.Health.Log` i `OOMKilled`, zanim ktokolwiek je przeczyta. Mail niesie liczbę, nie przyczynę. Wyjaśnia: OB-40, OB-49, OB-25.
5. **Natychmiast alarmuje tylko stan `failed`.** Wszystko, co zostawia jednostkę `active` lub `inactive (success)`, czeka do piątkowej kontroli albo nie jest alarmem wcale. Wyjaśnia: OB-46, OB-47, OB-48, FU-2.

## 5. Ustalenia według obszaru

Sprawdzone ręcznie oznaczono ✔ (patrz § 8).

### owner-login-link

| # | Lokalizacja (plik + symbol) | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-39 ✔ | `src/app/api/health/route.ts` (statyczne „ok”, prerender przy `cacheComponents`); `deploy/systemd/ai-digest-run.sh` `health_js`, `portal_line`; `scripts/prod-verify.sh`; `deploy/ops/ad-ops-root` `cmd_runs` (bez tagu `ai-digest-portal`) | coverage-gap | **critical** | Logowanie może być martwe (zły `portal.env`, `portal.db` niezapisywalny, pełny dysk, nowszy po rollbacku, SMTP odrzuca), a zdrowie, piątkowa kontrola i `prod-verify` są zielone. Wiersze `portal: …` lądują tylko w journald pod tagiem, którego nie czyta `ad-ops` ani żaden alarm. Właściciel jest zamknięty poza portalem z komunikatem „spróbuj ponownie”, osoba reagująca nie dostaje nic. To jedyny przepływ portalu z danymi i pierwszy, który pisze do bazy i wysyła mail z kontenera internetowego. | Dynamiczny endpoint gotowości na loopbacku (`readPortalConfig`, otwarcie `portal.db`, `user_version`; odpowiedź = nazwy problemów, nigdy wartości), czytany przez `portal_line` i `prod-verify`. Do `cmd_runs` wiersze `^portal: ` z tagu `ai-digest-portal`. W kontroli liczba `result=(failed|not_configured|busy)` i `db=unavailable` z 7 dni jako alarm. |
| OB-41 ✔ | `src/core/portal/login.ts` `confirmLoginLink` (`catch {` → `busy`) | swallowed | high | `consumeLoginToken` z `SQLITE_READONLY`/`FULL`/`IOERR`/`CORRUPT` daje tylko `login_confirm result=busy`. Właściciel w kółko widzi „Spróbuj ponownie za chwilę”, nikt nie zna przyczyny. | Zbindować błąd, wypisać `portal: login_confirm db error \| <name> <code>`, na `busy` mapować tylko `SQLITE_BUSY`/`LOCKED`. |
| OB-42 ✔ | `login.ts` `hasSession` (`catch {` → `false`; wczesny `return false` przy złej `readSessionConfig`); `src/proxy.ts` `proxy` | swallowed | high | Błąd `findSession` albo zły `PORTAL_PUBLIC_URL` wylogowuje właściciela przy każdym żądaniu, bez żadnego wiersza. Wygląda to jak wygasła sesja. | Wiersz `portal: session_check db error \| <name> <code>` i `portal: session config invalid: <NAMES>`, z deduplikacją (np. raz na minutę). |
| OB-43 ✔ | `src/core/portal/config.ts` `readPortalConfig` / `readSessionConfig` (`problems`); `login.ts` `requestLoginLink` (`done("not_configured")`); brak `src/instrumentation.ts` `register`; `mode_portal` sprawdza tylko istnienie `portal.env` | missing-context / config | high | Brak `SMTP_PASS` albo zły `PORTAL_PUBLIC_URL`: właściciel widzi „nie jest skonfigurowane”, dziennik ma `result=not_configured` bez nazwy. Zła konfiguracja startuje, jest `healthy` i czeka na pierwszą próbę logowania. | Wypisać `portal: config missing or invalid: <NAMES>` (jak `send`/`check-mail`); walidacja przy starcie w `instrumentation.ts` (jeden wiersz, opcjonalnie wyjście ≠ 0 → `OnFailure=`). |
| OB-44 ✔ | `src/core/db/open.ts` `migrate` (`throw new Error("database version … newer than the code")`, `migration gap`, bez `code`); `login.ts` `open` (loguje `name` + `code`) | identity-lost | high | Po rollbacku przez przyszłą migrację portalu każde żądanie loguje `db=unavailable \| Error`, a właściciel jest po cichu wylogowany. Przyczyna („newer than the code”) jest zgubiona. To samo dla brakującego katalogu migracji w śladzie standalone (`Error ENOENT`). | Stałe kody błędów migracji (`DB_TOO_NEW`, `MIGRATION_GAP`, `MIGRATIONS_MISSING`) i ich wypisanie; ewentualnie stały słownik klas przyczyn. |
| OB-45 ✔ | `deploy/README.md` § 16 krok 5 (`portal.env` z własną kopią `SMTP_*`, `MAIL_FROM`); `ai-digest-run.sh` `mode_daily` → `check-mail` z `secrets.env` | coverage-gap | high | Rotacja hasła SMTP albo zmiana nadawcy w `secrets.env` bez `portal.env` (lub odwrotnie): silnik zielony, `check-mail` zielony, logowanie po cichu zwraca `failed`. | Kontrola SMTP także dla kopii portalu (np. `check-mail` z `--env-file portal.env` w piątkowej kontroli albo przez endpoint gotowości z OB-39). |
| OB-51 ✔ | `login.ts` `endSession` (pusty `catch` z komentarzem; wczesny `return` przy braku bazy) | swallowed | medium | Wylogowanie czyści ciasteczko, ale sesja po stronie serwera może przetrwać 30 dni bez śladu. Ma to znaczenie przy skradzionym ciasteczku. | `portal: logout db error \| <name> <code>`. |
| OB-52 | `login.ts` `open` (`busy`/`unavailable`) → `confirmLoginLink` (`reason: "busy"`), `requestLoginLink` (`failed`) | flattened-response | medium | Trwały błąd (EACCES, nowsza wersja, uszkodzenie) daje właścicielowi „Spróbuj ponownie za chwilę”, więc ponawianie jest bezcelowe. | Rozdzielić `unavailable` od `busy`, z osobnym tekstem. |
| OB-53 | `login.ts` `requestLoginLink` (`login_link db error \| <name>` bez `code`; `send failed` bez `code`/`responseCode`/`command`, cięcie do 200 znaków) | missing-context | medium | `SqliteError` nie rozróżnia `FULL`/`READONLY`/`CORRUPT`. Przyczyna SMTP zależy od treści komunikatu nodemailera. | Dopisać `code=` i, dla SMTP, `responseCode=`, `command=` jako stałe pola (zredagowane). |
| OB-54 | `login.ts` `requestLoginLink` (`recordLinkRequest` i `issueLoginToken` przed `sendMail`) | flattened-response | medium | Po trzech nieudanych wysyłkach właściciel widzi „Zbyt wiele próśb” przez 15 minut. Awaria SMTP wygląda jak throttling. | Nie liczyć prośby przy pewnej porażce wysyłki albo pokazać `failed` przed `throttled`. |
| OB-55 | `mode_portal` (bez `APP_TAG` w env, bez wiersza startu), `next.config.ts` (bez `deploymentId`), brak `instrumentation.ts` | identity-lost | medium | Dziennika portalu nie da się powiązać z sha obrazu inaczej niż przez znaczniki czasu i historię deployów. | `-e APP_TAG=$TAG` i wiersz `portal: start tag=<sha>` przy starcie. |
| OB-56 | `login.ts` `done()` (bez kontekstu klienta); `deploy/caddy/sites/ai-digest-portal.caddy` (bez `log`) | missing-context | medium | Portal jest w internecie, a throttling (3/15 min, 10/doba) jest globalny. Seria `throttled` albo `invalid` (skaner, próba blokady właściciela) jest nie do przypisania. | Rotowany log dostępu Caddy albo zahashowana klasa IP z `X-Forwarded-For` w wierszach logowania. |
| OB-57 | Next `lib/router-server.js` i `node-environment-extensions/process-error-handlers.js` (tylko log przy `uncaughtException`/`unhandledRejection`) | logged-not-captured | medium | Błąd poza żądaniem (np. przyszły adapter czatu) zostawia wiersz ` ⨯ uncaughtException` i nic więcej. Bez `OnFailure=`, zdrowie zielone. | Objęte skanem dziennika z OB-39 (wzorzec `⨯\|uncaughtException\|unhandledRejection`). |
| OB-58 | `src/core/mail/smtp.ts` `createTransport` (tylko limity bezczynności 30/30/60 s) | config | low | Powolny serwer SMTP trzyma Server Action i „Wysyłanie…” przez minuty. | Całkowity limit czasu wokół `sendMail` (~45 s) i wiersz `timeout`. |
| OB-59 | Next `server/next-server.js` (błąd z `code === "ENOENT"` w proxy → cichy 404) | swallowed | low (utajone) | Dziś nieosiągalne, bo `open` łapie wszystko. Jeśli wrapper kiedyś zniknie, brak katalogu migracji da 404 na każdej stronie bez logu. | Zachować wrapper `open`; test, że `proxy` nigdy nie rzuca. |
| OB-60 | `mode_portal` (domyślny sterownik logów `json-file`), brak limitów journald w repo | config | low | Historia portalu zależy od domyślnych ustawień hosta, a kopia `json-file` rośnie bez rotacji przez cały czas życia kontenera. | `--log-driver none` lub `journald` w `docker run` portalu; udokumentować limity journald. |

### portal-supervision

| # | Lokalizacja (plik + symbol) | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-40 | `ai-digest-run.sh` `mode_portal` `health_js` (cichy `process.kill(…,"SIGKILL")`), `--rm`; `ai-digest-portal.service` `ExecStopPost=-docker rm -f`; `mode_alert` | missing-context | high | Zabicie przez zdrowie daje mail `exit 137` z ogonem stdout Nexta. Tak samo wygląda OOM przy `--memory 512m`, ręczny `docker kill` czy obcy SIGKILL. `State.Health.Log` i `OOMKilled` znikają z kontenerem. `ad-ops` nie pokazuje nic. | `health_js` przed zabiciem pisze jeden wiersz na `/proc/1/fd/2` (`portal: health-kill failures=3 pid= matched=`, także `matched=0`); `ExecStopPost` loguje `OOMKilled`/`ExitCode` przed `rm` (zamyka też OB-25). |
| OB-46 ✔ | `health_js` (`try{n=+fs.readFileSync(f)+1}catch{process.exit(1)}` przed pierwszym sukcesem); `--health-timeout 5s` przy `AbortSignal.timeout(4000)` | coverage-gap | medium | (a) Serwer, który wisi od startu (po reboocie, restarcie `PartOf=`, restarcie po zabiciu), nigdy nie jest zabity. (b) Gdy docker zabije próbę na 5 s (start node pod `--cpus 1`, presja pamięci), licznik nie rośnie, więc `unhealthy` trwa bez zabicia. W obu przypadkach jednostka jest `active`, bez maila, widać to dopiero w piątek o 09:15. | Uzbroić licznik także bez wcześniejszego sukcesu po `start-period`; krótszy abort fetch (~2,5 s) lub dłuższy `--health-timeout`. |
| OB-47 ✔ | `deploy/README.md` § 16 „Nadzór portalu” („`docker stop` … restartuje … i mailuje raz (`OnFailure=`)”) wobec `research.md` przypadek 2 (`marks 0`) | config (dokumentacja) | medium | Zewnętrzny stop restartuje portal po cichu. Maintainer w drillu 4.11 będzie czekał na mail, który nie przyjdzie, i może „naprawiać” coś, co działa. `NRestarts` nie jest nigdzie pokazany (OB-19). | Poprawić § 16; `portal_restarts=` (`systemctl show -p NRestarts`) w `ad-ops status` i w wierszu kontroli. |
| OB-48 | `ai-digest-run.sh` `portal_line` (`return 0` przy każdym stanie poza `enabled`) | coverage-gap | medium | § 16 każe w razie problemu wykonać `systemctl disable --now ai-digest-portal.service`. Potem `portal=not-enabled` kończy się kodem 0 na zawsze, a portal leży po cichu. Portal uruchomiony bez `enable` albo w stanie `enabled-runtime`/`linked` jest publiczny i nienadzorowany. Asymetria względem poprawionego OB-28. | Reguła `after-setup` jak przy kopii (istniejący `portal-state`/`portal.db` = portal był skonfigurowany); alarm, gdy `not-enabled`, a jednostka lub kontener są aktywne. |
| OB-49 | `ai-digest-portal.service` `StartLimitBurst=5`/`3600`; `ai-digest-alert@.service` (oneshot, `TimeoutStartSec=10min`) | identity-lost | medium | Przy szybkiej pętli (exit 125 albo `die` 3 co ~5 s) kolejne żądania `OnFailure=` trafiają na instancję alarmu, która jeszcze działa, i są scalane. Właściciel dostaje mail z dziennikiem pierwszej porażki, bez informacji, że jednostka trafiła w limit i jest `failed` na stałe. Scalanie nie było mierzone. | `mode_alert` dopisuje `systemctl show -p ActiveState,Result,NRestarts <unit>` do treści lub tematu (`Result=start-limit-hit`). |
| OB-50 ✔ | `deploy/ops/ad-ops-root` `cmd_runs` (`tail -n 30` po filtrze `^run: mode=`) | missing-context | medium | Daily pisze ~7 wierszy dziennie, kopia ~4 na noc. Piątkowe wiersze `portal=`/`backup=`/`daily_ok=` znikają z okna do poniedziałku. Wiersze `run: timer=… enabled= active=` nie pasują do `^run: mode=`, więc nawet w oknie widać `mode=check exit=1` bez nazwy timera. | Ogon per tryb (np. 10 na tryb) albo 7 dni dla `check` i `alert`; przedrostek `run: mode=check` dla wierszy timerów. |
| OB-61 | `mode_portal` (`--health-start-interval` wymaga Docker ≥ 25; wersja serwera niezapisana, runbook § 16 wiersz 4.10) | config | low | Na starszym dockerd `docker run` kończy się kodem 125, a jednostka wpada w pętlę do `failed` z jednym scalonym mailem (OB-49). Przyczyna widoczna tylko w błędzie klienta. | Zapisać wersję (follow-up #3) albo sprawdzić `docker version` w `mode_portal` z wierszem `die`. |
| OB-62 | `deploy/ops/ad-backup` `note`, `get`; `deploy/home/ai-digest-pull.service` (bez `OnFailure=`) | logged-not-captured | low | `get` przerwany przez rozłączenie ssh (SIGHUP) umiera przed `note`. Cofnięty klucz albo niezgodny klucz hosta nie dochodzi do wymuszonej komendy (zero wierszy, nie do odróżnienia od wyłączonego Pi). Porażki Pi widać dopiero przez przeterminowany `pull_ok` (72 h) w piątek. | `note get name=… started` przed `tar`; `OnFailure=` lub powiadomienie po stronie Pi (OB-10). |

## 6. Rekomendowana kolejność poprawek

1. **OB-39 + OB-43 + OB-45: gotowość logowania widoczna dla kontroli i `ad-ops`.** Jeden loopbackowy endpoint gotowości (konfiguracja, otwarcie `portal.db`, wersja, opcjonalnie `verify()` SMTP z kopii portalu), czytany przez `portal_line` i `prod-verify`, oraz wiersze `^portal: ` w `cmd_runs`. Zamyka krytyczną ślepotę i większość niewiadomych z § 3. Ograniczenie: odpowiedź i wiersze tylko z nazw zmiennych i stałych słów, nigdy wartości, tokenu ani linku (test-plan ryzyko #7). Endpoint nie może być publiczny (Caddy już odpowiada 404 dla `/api/health*`, nowa ścieżka musi być objęta tą samą regułą).
2. **OB-41 + OB-42 + OB-51 + OB-44 + OB-53: każdy `catch` w `login.ts` pisze `<name> <code>`, migracje dostają kody.** Tanie, jeden plik plus `open.ts`. Ograniczenie: deduplikacja w `hasSession` (wywoływany przy każdym żądaniu).
3. **OB-40 + OB-25 + OB-49: przyczyna w mailu.** Wiersz `health-kill` przed zabiciem, `OOMKilled`/`ExitCode` przed `rm`, `Result=` w `mode_alert`.
4. **OB-48 + OB-47 + OB-50: nadzór tego, co skonfigurowano, i okno `ad-ops`.** Reguła `after-setup` dla portalu, poprawka § 16, ogon `runs` per tryb.
5. **OB-46: uzbrojenie zdrowia przed pierwszym sukcesem i margines timeoutu.**
6. **OB-54, OB-52, OB-55, OB-56, OB-57: tekst i kontekst.** Przy najbliższym slice'ie portalu.
7. Reszta (low) przy najbliższej edycji danego pliku.

Częstotliwość kontroli (tylko piątek, FU-2) zostaje decyzją ownera; bez niej punkty 1, 4 i 5 mają opóźnienie do 7 dni.

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-12_2342-portal-db-backup.md` (commit `011d6a7`). Obszar portalu jest objęty ponownie; kopia bazy częściowo (wiersze `backup=` kontroli i `pull:`).

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-15 | fixed (z lukami) | `--init` w `PORTAL_FLAGS`, zabicie w `health_js`, `portal_line` jako zabezpieczenie w piątek. Luki: OB-46 (nieuzbrojone przed pierwszym sukcesem, wyścig timeoutu), OB-40 (bez przyczyny). |
| OB-16 | fixed | `RestartForceExitStatus=143`, `PartOf=docker.service`. Luka: `systemctl stop docker` i potem `start docker` zostawia portal `inactive` (research przypadek 5), widać to tylko w piątek. Runbook błędnie obiecuje mail (OB-47). |
| OB-17 | changed (częściowo naprawione) | `portal_line` alarmuje przy nie `active`/`healthy`/`current`. Nadal tylko w piątek, bez sygnału „start-limit-hit” (OB-49). |
| OB-18 | still open, ważność rośnie | `deploy/caddy` bez zmian: brak sondy ścieżki publicznej, brak `log` (OB-56). Od S-01 za Caddy jest logowanie. |
| OB-19 | still open | Brak `NRestarts` w `portal_state` i `portal_line` (OB-47). Pytanie o mail przy każdym restarcie rozstrzygnięte w research. |
| OB-20 | still open | Brak wiersza `run: mode=portal`, `mode=alert` bez jednostki, `cmd_runs` bez portalu (wchłonięte przez OB-39). |
| OB-21 | still open | `ad-deploy-root` `portal_restart` nadal drukuje `portal=restarted health=none` po nieudanym restarcie. |
| OB-22 | still open, zduplikowane | To samo spłaszczenie (`health=none`, `active=other`) w nowym `portal_line`. |
| OB-23 | still open, ważność rośnie (medium) | Brak `error.tsx`, `global-error.tsx`, `instrumentation.ts` `onRequestError`. Przyszły błąd renderu lub akcji pokaże angielską stronę Nexta z digestem, którego nie ma w wierszu stosu. |
| OB-24 | changed → OB-39 | Statyczne zdrowie stało się częścią krytycznej ślepoty logowania. |
| OB-25 | still open, gorzej | Zabicie przez zdrowie dokłada kolejną przyczynę dzielącą exit 137 (OB-40). |
| OB-26 | still open | `prod-verify.sh` bez zmian; ta sama luka w kontroli (OB-48). |
| OB-27 | still open | Nowy krok zabicia w smoke'u ma tę samą lukę (`fail` bez `docker logs`). |
| OB-28 | fixed | `mode_check`: `backup=not-enabled after-setup` alarmuje, gdy istnieje stempel kopii lub pulla. |
| OB-29 | fixed (z lukami) | `note` dla `list`, `get` z rc, `ack`, błędnego kroku `ack`, braku magazynu; `cmd_runs` czyta `^pull: `. Luki: OB-62. |
| OB-30, OB-31, OB-32, OB-34, OB-35, OB-36, OB-37, OB-38 | still open (kod bez zmian) | `run-backup.ts`, `db/backup.ts`, `cleanup`, `ai-digest-pull.sh`, `publish_backup`, regex `cmd_runs` dla wierszy `backup:` bez zmian. |
| OB-33 | still open, zakres rośnie | `run-notify-failure.ts` `INTRO["ai-digest-check.service"]` nadal mówi tylko o digeście; alarm kontroli może teraz pochodzić z `portal=` lub `backup=… after-setup`. |
| OB-1, OB-10 | still open | Alarmy portalu idą tym samym SMTP; Pi bez własnej ścieżki alarmu. |

## 8. Metoda i ograniczenia

- **Agenci.** Dwóch audytorów równolegle, tylko do odczytu: obszar `portal-supervision` (z listą OB-15–OB-38 do ponownego sprawdzenia) oraz audytor infrastruktury, który objął też okablowanie S-01 w kontenerze (zachowanie Next 16.4.6 z `node_modules/next/dist`, `portal.env`, migracje, SMTP, sweep `catch`). Obszar `owner-login-link` przeczytałem sam w całości (`login.ts`, `config.ts`, `portal-auth.ts`, `open.ts`, `actions.ts`, `session.ts`, `logout.ts`, `proxy.ts`, strony logowania).
- **Sprawdzone ręcznie** (✔ w § 5, wszystkie potwierdzone):
  - `login.ts`: `catch {` bez wiązania w `confirmLoginLink`, `hasSession`, `endSession`; `done("not_configured")` bez `problems`; `open` loguje tylko `name` i `code`.
  - `open.ts` `migrate`: `throw new Error("database version … is newer than the code …")` bez `code`.
  - `ad-ops-root` `cmd_runs`: tylko tagi `ai-digest-run` (`tail -n 30`) i `ad-backup`; brak `ai-digest-portal`.
  - `mode_portal`: `health_js` z `catch{process.exit(1)}` przed pierwszym sukcesem, `AbortSignal.timeout(4000)` przy `--health-timeout 5s`, `--env-file portal.env`.
  - `portal_line`: `return 0` przy `not-enabled`. `mode_check`: reguła `after-setup` dla kopii.
  - `deploy/README.md` § 16 „Nadzór portalu” obiecuje mail przy `docker stop`; `research.md` przypadek 2 mierzy `marks 0`.
  - `deploy/README.md` § 16 krok 5: `portal.env` ma własne `SMTP_*`; `check-mail` w `mode_daily` używa `secrets.env`.
  - `smtp.ts` `createTransport`: `connectionTimeout`/`greetingTimeout` 30 s, `socketTimeout` 60 s.
  - `Dockerfile`: `NODE_ENV=production`, `AI_DIGEST_ROOT=/srv/ai-digest`.
- **Ocena ważności (korekty względem audytorów).**
  - Audytor infrastruktury dał dwa CRITICAL: statyczne zdrowie i nieczytany dziennik portalu. Połączyłem je w jedno OB-39, bo krytyczność wynika z ich sumy: każde z osobna zostawia drugi sygnał.
  - „Brak walidacji przy starcie” scalony z OB-43.
  - F2 audytora nadzoru („medium-high”) zapisany jako medium (OB-46): kontrola piątkowa w końcu go wykrywa.
  - F6 audytora nadzoru wchłonięty przez OB-39, OB-41 i OB-42.
  - Brak `error.tsx`/`global-error.tsx` zapisany jako zmiana ważności OB-23, nie nowe id.
- **Sweep (bez testów).** W `src/app`, `src/proxy.ts`, `src/core/portal`, `src/core/db/portal-auth.ts`, `src/core/db/open.ts`, `src/core/mail` jest 9 bloków `catch`. 5 bez wiązania: 2 nieszkodliwe (parsowanie URL w `config.ts` `parsePublicUrl` i `login.ts` `safeNextPath`), 3 istotne (OB-41, OB-42, OB-51). 6 zamienia błąd na wartość domyślną, w tym 3 bez wiersza logu.
- **Nieudowodnione (tylko statycznie):**
  - Natywne zachowanie zabicia przez zdrowie na serwerze poza smoke'iem Deploy.
  - Scalanie `OnFailure=` przy szybkiej pętli (OB-49).
  - Wersja Dockera na serwerze (OB-61).
  - Zachowanie sprawdzania `Origin` w Server Actions za Caddy.
  - Doręczenie maila logowania i maila alarmu przez prawdziwy SMTP (OB-1).
  - Wszystko, co wymaga włączonej jednostki portalu, Caddy i DNS (runbook § 16, kroki maintainera).
- **Dowód w runtime:** nieuruchomiony; brak harnessu sond. Nie dotykano `data/`, `.env`, `designs/` ani serwera (bez `ssh ad-ops status`).

## Autonomous decisions

- **Obszary.** Wzięte z argumentów polecenia kroku zamykającego (`area_source: arguments`), bez AskUserQuestion.
  - Odrzucono: rotację z dokumentów bazowych.
  - Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4).** Nieuruchomiony; tryb statyczny zgodnie z poleceniem i profilem (`RUN_AUDIT=static`).
  - Odrzucono: `--runtime`.
  - Zmieniłoby to: `--runtime`. Kandydaci: portal standalone z `portal.db` w katalogu tylko do odczytu i z `user_version` 99 (OB-39, OB-44), zły `PORTAL_PUBLIC_URL` (OB-42), lokalny `smtp-server` odrzucający AUTH (OB-45, OB-54).
- **Fan-out (Krok 3).** Jeden audytor obszaru (`portal-supervision`) i jeden audytor infrastruktury z rozszerzonym zakresem okablowania S-01. Obszar `owner-login-link` (ok. 600 wierszy) przeczytałem sam, zamiast uruchamiać trzeciego agenta.
  - Zmieniłoby to: większy kod logowania albo pojawienie się trackera.
- **Ważność.** 1 CRITICAL (OB-39). Logowanie to pierwszy przepływ portalu z zapisem do bazy i wysyłką maila z kontenera internetowego, a jego awaria nie ma żadnego sygnału poza przeglądarką właściciela. Poprzedni raport zapowiadał podniesienie OB-18, OB-23 i OB-24 od S-01.
  - Zmieniłoby to na high: endpoint gotowości czytany przez kontrolę albo wiersze `portal:` w `ad-ops runs`. Każde z nich daje osobie reagującej jeden sygnał.
- **Ważność portalu niewłączonego.** Portal nie jest jeszcze włączony na serwerze. Ważności są oceniane na stan po krokach § 16, bo to one są następnym krokiem maintainera.
- **Krok 7 (kolejne kroki).** Zastąpiony opisem PR. Ustalenia trafiają do okresowego slice'a poprawek (zasada „audit findings batched”), bez poprawek w tym runie.

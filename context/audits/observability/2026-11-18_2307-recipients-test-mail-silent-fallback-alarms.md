---
type: observability-audit
date: 2026-11-18 23:07
mode: audit
commit: 89b3b8e
branch: docs/observability-audit-2026-11-18-silent-fallbacks-s09
dirty_tree: false
areas: [digest-recipients-test-mail-s09, silent-fallback-alarms]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, OnFailure= mail, ad-ops status/runs, prod-verify, Friday check, runs.db on the dashboard)
previous_report: context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md
findings: { critical: 0, high: 4, medium: 8, low: 9 }
---

# Audyt obserwowalności: adresy digestu i mail testowy (S-09), ciche awarie i alarmy (2026-11-18)

Audyt zamyka run `2026-11-18-silent-fallbacks-s09`. Run wydał dwa slice'y:
- `silent-fallback-alarms` (PR #99, `ff14951`): poprawki OB-165, OB-176, OB-189 i alarm nieudanego pobrania na Pi;
- S-09 `digest-recipients-test-mail` (PR #100, `89b3b8e`): lista adresów digestu w `settings.db`, mail testowy, karta „Adresy digestu” i piątkowe powody `recipients-store`/`recipients-rejected`.

Produkcja działa na `89b3b8e`. Po każdym z dwóch deployów `deploy/` zostało przeinstalowane (dziennik runu), więc nowe linie kontroli i `ad-ops` działają na serwerze.

Audyt jest statyczny: bez sond w runtime i bez dostępu do serwera. Poprzedni raport skończył się na OB-209, więc nowe ustalenia mają numery od OB-210.

## 1. TL;DR

- **Nowe alarmy mówią „co”, ale nie „dlaczego”.**
  - Codzienny alarm `settings-store` (OB-212), piątkowe `send: recipients=env … store=unreadable` (OB-211) i mail testowy `test_mail=uncertain|refused reason=store` (OB-210, OB-217) niosą samo słowo, bez ` | Name CODE`.
  - Kod błędu istnieje w obiekcie (`readSettingsState` ma teraz `fault`), ale wynik typu `{result, store}` gubi go przed logiem.
- **Mail testowy, narzędzie diagnostyczne SMTP, sam jest nie do zdiagnozowania (OB-210).**
  - Odrzucone połączenie, timeout albo TLS bez kodu odpowiedzi dają `test_mail=uncertain recipients=<n>`. Właściciel czyta „może doszło”.
  - Cztery takie próby i piąta wyczerpują dzienny limit, a limit dotyczy też CLI (OB-218).
- **Rollback do obrazu sprzed S-09 po cichu zawęża odbiorców do `MAIL_TO` (OB-213).** Stary `send` nie zna listy i kończy się exit 0, a `friday_alerts` z założenia milczy. Ślad zostawia tylko linia kontroli `deploy=older`.
- **Powody piątkowe trafiają tylko do `runs.db` (OB-215).** Dziennik ma `run: mode=friday exit=1`, a `ssh ad-ops runs` i mail nie podają słowa.
- **Alarmy doradcze nie eskalują (OB-221).** `settings-store` i `pull-stamp` wysyłają co rano ten sam mail „błąd: ai-digest-daily.service”, stempel zostaje świeży, a kontrola piątkowa jest zielona.
- **Poprzednie ustalenia:**
  - OB-176 naprawione.
  - OB-165 i OB-189 naprawione z lukami.
  - OB-166 częściowo naprawione: S-09 dodało trzy nowe miejsca, które gubią kod.
  - OB-177, OB-190, OB-192, OB-193 i OB-163 nadal otwarte (§ 7).

## 2. Model przechwytywania (zmiany od 2026-11-18 17:59)

1. **Brak trackera.** Portal loguje przez `src/core/portal/log.ts` `portalLog` do journald.
   - `describeDbError` przechodzi teraz jeden poziom `cause`, ale tylko gdy na wierzchu jest goły `Error` bez kodu (`describeOne`).
   - `StoreFault` z `guards.ts` jest przez to czytelny.
2. **Silnik:** `deploy/systemd/ai-digest-run.sh`.
   - **daily:** `daily_alerts` łapie `settings=(too_new|unreadable)` w nagłówku `summarise:` także przy exit 0. `mode_daily` dodaje `pull-stamp`, gdy `last-pull-ok` ma ponad 30 h, a timer backupu jest włączony. Oba powody są „doradcze” (`only_advisory_reasons`): run kończy się exit 2 i mailem, ale `last-daily-ok` jest zapisywany.
   - **friday:** `friday_alerts` (wewnątrz `step`) dopisuje `recipients-store` i `recipients-rejected` do `RUN_REASONS`. Te słowa trafiają tylko do `record_run`, czyli do `runs.db` i na dashboard. O mailu decyduje exit 1 z `send`, bo piątkowa jednostka nie ma `SuccessExitStatus=1`.
   - **check:** nowa linia `manual_path=… active=… result=… orphan=…` i powód `manual-path` (`manual_path_line`).
3. **Ludzie widzą sygnał przez:**
   - mail (`OnFailure` → `run-notify-failure.ts`, intro generyczne dla daily i friday);
   - `ssh ad-ops status`: nowe klucze `manual_path*`, `backup_timer`, `backup_ok_age`, `pull_ok_age`;
   - `ssh ad-ops runs`: lista prefiksów portalu z `test_mail=` i `prompt_image=`; linie `send:` silnika nie przechodzą;
   - `prod-verify.sh`, bez zmian.
4. **Gotowość:** bez zmian. Linii `settings_db=` nadal nie ma, a lista adresów i limit maili testowych nie są nigdzie raportowane.
5. **Tożsamość wdrożenia:** bez zmian (OB-55, OB-205).

## 3. Co dociera do człowieka (statycznie)

| Kształt awarii | Użytkownik | Dziennik / ops | Alarm | Werdykt |
|---|---|---|---|---|
| `settings.db` nieczytelny w nocy | digest z promptem z obrazu | `summarise: … settings=unreadable`, bez kodu | mail daily exit 2 (powód `settings-store`) | **widoczne, nie do zdiagnozowania** (OB-212) |
| `settings.db` znika po skonfigurowaniu | prompt z obrazu | `settings=absent` | nic | **niewidoczne** (OB-219) |
| Lista adresów nieczytelna w piątek | digest tylko na `MAIL_TO`, tydzień oznaczony jako wysłany | `send: recipients=env count=1 store=unreadable` | mail friday exit 1, słowo tylko w `runs.db` | **widoczne bez przyczyny** (OB-211, OB-214, OB-215) |
| Serwer odrzuca jeden adres | reszta dostaje | `sent … rejected=1` | mail friday exit 1 | **widoczne, bez wskazania pozycji** (OB-222) |
| Rollback do obrazu sprzed S-09 | digest tylko na `MAIL_TO` | brak linii `recipients=` | tylko `deploy=older` w kontroli | **cicha zmiana odbiorców** (OB-213) |
| Mail testowy: ECONNECTION / timeout / TLS | „może doszło” | `test_mail=uncertain recipients=<n>` | nic | **nie do zdiagnozowania** (OB-210) |
| Mail testowy: błąd zapisu limitu (READONLY, FULL) | „niedostępne” | `test_mail=refused reason=store` | nic | **połknięte** (OB-217) |
| Odczyt listy pada na `/settings` | karta „Niedostępne” | nic | nic | **połknięte** (OB-216) |
| Pi offline albo celowo wyłączone | — | `run: mode=daily pull_ok=<n>h stale`, `reasons=pull-stamp` | ten sam mail co rano | **szum, bez eskalacji** (OB-221) |
| Jednostka path aktywna, ale nie podejmuje prośby | „Serwer nie podjął żądania.” | `orphan=yes` | nic (aktywna = OK) | **niewidoczne dla odpowiadającego** (OB-220) |

## 4. Systemowe przyczyny źródłowe

1. **Unie wyników gubią obiekt błędu.**
   - Mechanizm: `{result, smtp?}`, `{list, source, store}` i `guardStore` zamieniają błąd na słowo, zanim dotrze do `portalLog` albo do linii CLI.
   - Skąd się wzięło: rozsądna ostrożność, żeby nie logować treści. Kod i nazwa są jednak bezpieczne, a `share/operations.ts` `logSend` już przekazuje `error`.
   - Wyjaśnia: OB-210, OB-211, OB-212, OB-216, OB-217, OB-166.
2. **Powody alarmu żyją w `runs.db`, a nie w kanale człowieka.**
   - Mechanizm: `check_fail` i `RUN_REASONS` w trybie friday nie mają linii `run:`. Mail ma generyczne intro.
   - Wyjaśnia: OB-215, OB-221.
3. **Fallbacki, które dalej działają, i listy znanych złych słów.**
   - Przykłady: lista → `MAIL_TO`, ustawienia → obraz, `absent` traktowane jako zdrowe, alarm „stary obraz milczy”.
   - Wyjaśnia: OB-213, OB-214, OB-219, OB-172.
4. **Alarm doradczy bez stanu między dniami.**
   - Mechanizm: codzienny mail jest jedyną eskalacją, a kontrola piątkowa nie czyta tokenów z `runs.db`.
   - Wyjaśnia: OB-221, OB-228.
5. **Dwa słowniki synchronizowane ręcznie** (słowa z `src` wobec allow-listy `ad-ops-root`) i `deploy/` bez tożsamości wersji.
   - Wyjaśnia: OB-163 (przy zmianie nazwy `prompt_image=`), OB-205.

## 5. Ustalenia według obszaru

### Adresy digestu i mail testowy (S-09)

| # | Lokalizacja | Kategoria | Waga | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-210 | `src/core/settings/test-mail.ts` `sendTestMail` (catch wokół `transport.sendMail`); `src/app/settings/actions.ts` `sendTestMailAction`; `src/core/run-test-mail.ts` `runTestMail` | identity-lost / flattened-response | **high** | ECONNECTION, ESOCKET i ETIMEDOUT bez `responseCode` nie są w `CERTAIN_CODES` (`smtp.ts`), więc wynikiem jest `uncertain` bez `smtp=`. Linia dziennika to `test_mail=uncertain recipients=<n>`, bez nazwy i kodu, a na ekranie właściciel widzi „może doszło”. Test w `actions.test.ts` utrwala linię bez przyczyny. | Zwracać `error` z rdzenia i logować `error: e`, jak `share_send`. W CLI `describeError` z redaktorem. |
| OB-211 | `src/core/settings/recipients.ts` `effectiveRecipients` (catch); `src/core/run-send.ts` `runSend` (linia `send: recipients=`) | identity-lost | **high** | Każdy błąd magazynu daje `store=unreadable|too_new`. Piątkowy mail przychodzi, ale nie da się odróżnić CORRUPT, NOTADB, EACCES, READONLY ani migracji. Silnik otwiera `settings.db` przez `openDatabase`, więc migruje plik utworzony przez portal. Rozszerza OB-166. | `fault` w wyniku i ` \| Name CODE` (`describeDbError`) na linii `send: recipients=`. |
| OB-213 | `deploy/systemd/ai-digest-run.sh` `friday_alerts` (komentarz „An old image prints no `recipients=` line, so it stays quiet”) | coverage-gap | **high** | Po `prod-deploy.sh rollback` do obrazu sprzed S-09 `send` ignoruje listę, wysyła tylko na `MAIL_TO` i kończy się exit 0. Zespół po cichu przestaje dostawać digest. Jedyny sygnał to `deploy=older` w kontroli, który mówi o obrazie, a nie o odbiorcach. | Gdy `settings.db` ma `digest_recipients`, a w wyjściu `send` brak `recipients=data`, dodać powód `recipients-ignored`. Alarm starszego obrazu jest już planowanym follow-upem. |
| OB-214 | `run-send.ts` `runSend` / `sendOneWeek` (fallback przy błędzie magazynu) | flattened-response | medium | Przy błędzie magazynu tydzień idzie na `MAIL_TO` i dostaje `sent_at`. Lista nigdy go nie dostanie, a runbook nie opisuje ponownej wysyłki do listy. Exit 1 daje mail, ale bez instrukcji. | `list_missed=yes` w linii `sent` i krok runbooka: `send <week>` po naprawie magazynu. |
| OB-216 | `src/app/settings/settings-props.ts` `recipientsView` (`catch {}`) | swallowed | medium | Gdy `readSettingsState` się udał, a `readRecipientsRow` rzucił (BUSY bez ponowienia albo błąd zapytania), karta mówi „Niedostępne” i nie ma żadnej linii. Komentarz „journaled by the caller” nie jest prawdziwy dla tej ścieżki. | `portalLog("settings_db=recipients", { error: e })`. |
| OB-217 | `test-mail.ts` `sendTestMail` (odmowa po `effectiveRecipients`; catch wokół `claimTestMailSlot` dla błędu innego niż BUSY) | swallowed | medium | READONLY, FULL albo EACCES przy zapisie limitu dają `test_mail=refused reason=store` bez kodu. | Przenosić `fault` i logować `error:`. |
| OB-218 | `src/core/db/settings.ts` `claimTestMailSlot`; `TEST_MAILS_PER_DAY` w `test-mail.ts` | coverage-gap | medium | Limit liczy też nieudane wysyłki i jest wspólny dla portalu i CLI. Gdy SMTP nie działa, pięć prób w portalu (każda bez przyczyny, OB-210) blokuje `pnpm run test-mail`, czyli jedyne narzędzie do sprawdzenia piątkowej konfiguracji `secrets.env`. | Zwolnić CLI z limitu albo liczyć tylko wysyłki, które wyszły od klienta. |
| OB-222 | `run-send.ts` `sendOneWeek` (` rejected=<n>`) | missing-context | low | Celowo nie ma adresów w logach, ale powód `recipients-rejected` nie mówi, która pozycja listy została odrzucona. | `rejected_idx=2,5`: same pozycje, bez adresów. |
| OB-223 | `ai-digest-run.sh` `friday_alerts` (regex `sent .* rejected=`) | config | low | Linia `sent rejected=1` bez `message_id` i bez `response` nie pasuje, więc powodu brak. Rzadkie, bo nodemailer zwykle zwraca `messageId`. | `sent( .*)? rejected=`. |
| OB-224 | `actions.ts` `sendTestMailAction` (catch: `recipients=0`); `test-mail.ts` (`refused reason=smtp_config`) | missing-context | low | Wyjątek loguje fałszywe `recipients=0`. Brak konfiguracji SMTP nie nazywa zmiennych, choć gotowość je nazywa. | Prawdziwa liczba albo jej brak. `missing=<NAMES>` z `readTransportConfig`. |
| OB-230 | `src/core/run-notify-failure.ts` (maskuje tylko wartości env) | config | low | Mail awarii nie maskuje adresów z listy zapisanej w `settings.db`. Dziś każda linia `send:` jest redagowana wcześniej, więc wycieku nie znaleziono. Brak drugiej linii obrony. | Maskować też listę z `effectiveRecipients`. |

### Ciche awarie i alarmy (`silent-fallback-alarms`)

| # | Lokalizacja | Kategoria | Waga | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-212 | `src/core/settings/effective.ts` `effectiveSummariseConfig` (wyrzuca `state.fault`); nagłówek w `src/core/run-summarise.ts` (`settings=`) | missing-context | **high** | Alarm `settings-store` przychodzi co noc, ale silnik nigdzie nie wypisuje kodu. CORRUPT, NOTADB, EACCES, MIGRATION_FAILED i długi BUSY wyglądają tak samo. Kod widać tylko w linii portalu `settings_db=`, po otwarciu `/settings`, w innym procesie. To reszta OB-165. | `settings_fault=<Name CODE>` w nagłówku albo w osobnej linii stderr. |
| OB-215 | `ai-digest-run.sh` `friday_alerts` → `check_fail` → `record_run`; `finish`; `run-notify-failure.ts` (generyczne intro) | logged-not-captured | medium | `recipients-store` i `recipients-rejected` widać tylko w `runs.db` (dashboard „Powód”). Dziennik ma `run: mode=friday exit=1`, więc `ssh ad-ops runs` nie pokazuje przyczyny. Mail ma przyczynę tylko w surowych liniach `send:`. | `run: mode=friday reasons=<list>` przed `finish` i intro maila zależne od powodu. |
| OB-219 | `ai-digest-run.sh` `daily_alerts` (regex `settings=(too_new\|unreadable)`) | config | medium | Lista znanych złych słów: nowe słowo `SettingsStore` milczy. `absent` po wcześniejszej konfiguracji (utracony `data/`, odtworzenie bez pliku) wraca po cichu do promptu z obrazu. | Alarm na wszystko poza `ok\|absent`, plus znacznik „magazyn był skonfigurowany”, żeby `absent` też alarmowało. |
| OB-220 | `ai-digest-run.sh` `manual_path_line` (gdy jednostka jest `enabled`, wynik zależy tylko od `active`) | coverage-gap | medium | Sprawna jednostka path podejmuje prośbę w kilka sekund, więc prośba starsza niż 60 s przy `active` oznacza zepsuty wyzwalacz. Kontrola jest wtedy zielona, a właściciel zbiera „Serwer nie podjął żądania.”. | `orphan=yes` alarmuje zawsze, z dłuższym progiem, bo kontrola trzyma blokadę. |
| OB-221 | `ai-digest-run.sh` `only_advisory_reasons` / `mode_daily`; `run-notify-failure.ts`; `mode_check` (nie czyta tokenów `runs.db`) | noise | medium | `settings-store` i `pull-stamp` dają co rano ten sam mail „błąd: ai-digest-daily.service (exit 2)”. Pi offline albo nienaprawiony magazyn uczą ignorować prawdziwe awarie daily. Stempel jest świeży, więc kontrola piątkowa jest zielona. | Osobny temat maila dla powodów doradczych i powód w kontroli piątkowej, gdy token powtarza się w tygodniu. |
| OB-225 | `effective.ts` `BUSY_RETRIES`; `src/core/db/open.ts` `openDatabase` (`busy_timeout = 5000`) | config | low | Każde „ponowienie bez snu” to kolejne 5 s czekania, więc realny budżet to około 15 s. Nic nie loguje, że ponowienie się odbyło. | `settings_retry=<n>` w nagłówku i budżet opisany w komentarzu. |
| OB-226 | `ai-digest-run.sh` `daily_alerts` (powrót przy `rc >= 2` przed grepem `settings=`) | missing-context | low | Gdy summarise kończy się exit 2 albo 124 po wypisaniu nagłówka, w zapisie przebiegu brakuje `settings-store`. | Grep przed powrotem dla `rc >= 2`. |
| OB-227 | `manual_path_line`; `mode_daily` (`systemctl is-enabled ai-digest-backup.timer`) | coverage-gap | low | Gdy zawiedzie samo `systemctl`, wszystkie słowa to `unknown`: kontrola path milczy bez sieroty, a `pull-stamp` milczy, bo timer „nie jest włączony”. | `unknown` jako osobny powód. |
| OB-228 | `deploy/home/ai-digest-pull.sh` (ack najnowszego posiadanego snapshotu); `mode_daily` (sprawdza tylko `pull-stamp`) | coverage-gap | low | Gdy backup na serwerze stanie, Pi potwierdza stary snapshot i `pull_ok` jest świeże. Łapie to dopiero kontrola (48 h) i `OnFailure` jednostki backupu. | Wiek najnowszego snapshotu w linii `pull_ok` albo `backup-stamp` w daily. |
| OB-229 | `deploy/ops/ad-ops-root` `cmd_runs` (`daily:20`) | noise | low | Daily ma teraz dodatkową linię `pull_ok=`, więc 20 linii obejmuje mniej niż 3 noce. | `daily:30` albo jedna linia podsumowania na przebieg. |

### Infrastruktura przekrojowa

- `cmd_runs` przepuszcza dziś każde słowo `portalLog` z `src`, także `test_mail=`, `prompt_image=` i `settings_save … kind=recipients*`. Zgadza się to jednak ręcznie: testu parzystości nadal nie ma (OB-163).
- Zmiana nazwy `settings_db=default_prompt` na `prompt_image=missing` pokazuje ryzyko: stary `ad-ops-root` przepuściłby stare słowo, a nowe by zgubił. Po reinstalacji z tego runu dziś działa.
- Przegląd repo: § 8.

## 6. Zalecana kolejność poprawek

1. **OB-210, OB-211, OB-212, OB-216, OB-217 i reszta OB-166:** jeden wzorzec, czyli `fault` w wynikach i ` | Name CODE` w linii (`describeDbError`). Tanie, bez `deploy/`. Prywatność: tylko nazwa i kod, nigdy adres ani komunikat.
2. **OB-215 i OB-221:** linia `run: mode=friday reasons=` i intro maila zależne od powodu. Osobny temat maila dla powodów doradczych. Zmiana w `deploy/`, więc potrzebna reinstalacja.
3. **OB-213:** alarm `recipients-ignored` albo alarm starszego obrazu produkcji (już w kolejce z poprzedniego runu). Zamyka cichą zmianę odbiorców po rollbacku.
4. **OB-218:** CLI `test-mail` bez limitu, żeby diagnoza SMTP była zawsze możliwa.
5. **OB-219 i OB-220:** alarmy na wszystko poza zdrowym zbiorem słów (`settings=`, `orphan=yes`).
6. **OB-214:** słowo `list_missed=yes` i krok runbooka.
7. Wcześniejsze: OB-177 (linia `settings_db=` w gotowości, teraz także dla listy adresów), OB-190 (ręczny przebieg exit 0), OB-163 (test parzystości).

## 7. Zmiany od ostatniego audytu (`4eebd99` → `89b3b8e`)

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-165 (critical) | **naprawione z lukami** | `daily_alerts` łapie `settings=(too_new\|unreadable)` także przy exit 0, powód `settings-store`. `effectiveSummariseConfig` ponawia BUSY do 2 razy. Luki: brak kodu (OB-212), `absent` i nowe słowa (OB-219), brak eskalacji (OB-221). Nie jest już niewidoczne, więc nie ma critical. |
| OB-166 | **częściowo naprawione, rozszerzone** | `readSettingsState` zwraca `fault`, a `settings-props.ts` loguje `settings_db=… \| SqliteError CODE`. `operations.ts` `guardStore` nadal wymyśla `SETTINGS_UNREADABLE`/`DB_TOO_NEW`, teraz także dla `setRecipients`/`resetRecipients`. S-09 dodało nowe miejsca gubiące kod (OB-211, OB-216, OB-217). |
| OB-176 | **naprawione** | `log.ts` `describeDbError`/`describeOne`: jeden poziom `cause` dla gołego `Error` bez kodu. Test w `log.test.ts`. Nazwane błędy (TypeError, SqliteError) nie są rozwijane. |
| OB-189 | **naprawione z lukami** | `status.ts` `notPickedUp`, `request.ts` (busy pomija prośbę niepodjętą przez 60 s), `manual-copy.ts` `actionsDisabled`. Wrapper wybiera najnowszą prośbę. `manual_path_line` i powód `manual-path`, klucze `ad-ops status`, wspólne `MANUAL_PATH_FIXTURES`. Luki: OB-220 i OB-227. |
| OB-177 | still open, rozszerzone | Nadal brak linii `settings_db=` w gotowości. Uszkodzony `settings.db` przekierowuje teraz także odbiorców digestu, a `ready=yes`. |
| OB-185 | still open | `chat-props.ts` `usageView`: `readPoolSizes` bez `fault("settings")`. Ogon ma już kod (OB-176), ale słowo magazynu nadal jest złe. |
| OB-172 | still open, większa stawka | Zapisany model spoza `SUMMARY_MODELS` wraca po cichu do modelu z obrazu przy `settings=ok`. Nowy obraz z krótszą listą modeli cofa wybór właściciela bez alarmu. |
| OB-184 | still open | Backup nie zmieniony. `settings.db` trzyma teraz także listę adresów. |
| OB-190 | still open | `mode_manual` nadal kończy się `finish 0`. Nieudany ręczny `fetch` nie daje maila. |
| OB-192, OB-193 | still open | Gołe `catch` w `request.ts` i `status.ts` `readManualStatus`, bez kodu. |
| OB-196 | still open, rozszerzone | Wybór najnowszej prośby usuwa starsze bez pliku stanu: zawieszony `fetch` znika z UI. |
| OB-197 | częściowo naprawione | Linie wrappera mają `id=`. Linia portalu `manual_request` nadal nie ma. |
| OB-163 | still open | Brak testu parzystości słów `portalLog` z allow-listą `cmd_runs`. Przypadek zmiany nazwy `prompt_image=` w § 5. |
| OB-205, OB-209 | still open | Brak `ops_sha=`. `prod-deploy-local.sh` i `docker-space.sh` nadal wyrzucają wyjście do `/dev/null`. |
| OB-146 | still open | `throw new …Error(`: 49 → 49, z `cause` 0. |
| Alarm pobierania na Pi (nowy w runie) | działa, z luką | `pull-stamp` przy ponad 30 h i włączonym timerze backupu. Luki: OB-227 i OB-228. |

Pozostałe wcześniejsze ustalenia (pomiar zużycia, wizytówka, czat, podsumowanie) dotyczą obszarów spoza tego audytu: not re-checked.

## 8. Metoda i ograniczenia

- **Agenci:** 3 równoległych audytorów tylko do odczytu:
  - obszar S-09 (`ff14951..89b3b8e`);
  - obszar `silent-fallback-alarms` (`4eebd99..ff14951`, ze statusem poprzednich ustaleń);
  - infrastruktura przekrojowa (`4eebd99..89b3b8e`).

  Z około 40 surowych pozycji po scaleniu zostało 21 nowych ustaleń. Przykłady scaleń:
  - `guardStore` z trzech raportów to OB-166 (§ 7);
  - „powody piątkowe tylko w `runs.db`” z dwóch raportów to OB-215;
  - catch SMTP maila testowego z dwóch raportów to OB-210;
  - „model spoza listy” to wcześniejsze OB-172, bez nowego numeru.
- **Zmiany wag:**
  - Audytor infrastruktury dał catch SMTP maila testowego `medium`, a tu jest `high`, bo to narzędzie diagnostyczne SMTP i myli „odrzucone” z „może doszło”.
  - Audytor alarmów dał OB-172 `high`, a tu zostaje pod starym numerem.
- **Sprawdzone ręcznie:**
  - `smtp.ts` `CERTAIN_CODES` nie zawiera ECONNECTION ani ESOCKET, a `isCertainlyUndelivered` bez `responseCode` zwraca false: potwierdzone (OB-210).
  - `settings-props.ts` `recipientsView`: goły `catch` zwracający `unavailable` bez `portalLog`: potwierdzone (OB-216).
  - `ai-digest-run.sh` `record_run` bierze `RUN_REASONS` dla friday, a `finish` wypisuje tylko `run: mode=$MODE exit=`: potwierdzone (OB-215).
  - `effective.ts` `useStored` wymaga `isSummaryModel(state.model)`, a w przeciwnym razie bierze `SUMMARY_MODEL` bez osobnego słowa: potwierdzone (OB-172).
  - `open.ts` `openDatabase` ustawia `busy_timeout = 5000`: potwierdzone (OB-225).
- **Nie udowodnione:**
  - zachowanie nodemailer na prawdziwym ECONNREFUSED i TLS (kod i `command`) w mailu testowym;
  - wynik `send` po prawdziwym rollbacku do obrazu sprzed S-09 (OB-213 tylko statycznie);
  - działanie `friday_alerts` w pierwszym piątkowym przebiegu (2026-11-20) i pierwsza linia `pull_ok` w daily 2026-11-19;
  - stan jednostki `ai-digest-manual.path` na serwerze po reinstalacji, poza tym, co podał dziennik runu;
  - treść maila `notify-failure` dla powodów doradczych na produkcji;
  - wyjście `ssh ad-ops status|runs` na produkcji.
- **Przegląd repo (`src/`, bez testów):**

  | Wzorzec | `4eebd99` | `89b3b8e` |
  |---|---|---|
  | `catch {` | 89 | 90 |
  | `catch (` | 132 | 139 |
  | `.catch(() =>` | 10 | 10 |
  | `console.error` | 22 | 23 |
  | `throw new …Error(` | 49 | 49, z `cause` 0 |

- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** wzięte z argumentów kroku (dwa obszary), bez pytania. Rotacji nie było, bo oba obszary to kod wydany w tym runie. Zmieniłoby to polecenie audytu innych przepływów.
- **Dowód w runtime:** nie uruchomiony, bo polecenie kroku ustalało tryb statyczny (`--runtime` odrzucone, tak jak domyślnie). Zmieniłaby to decyzja maintainera o sondzie OB-210 (prawdziwy ECONNREFUSED przez nodemailer) albo OB-213 (rollback).
- **Brak critical:**
  - OB-213 (rollback) dostało high, nie critical, bo kontrola alarmuje `deploy=older`, a digest nadal dochodzi do `MAIL_TO`.
  - OB-211 i OB-212 dostały high, bo alarm istnieje, tylko bez przyczyny.
  - Zmieniłoby to: rollback, który nie uruchamia `deploy=older`, albo dowód, że piątkowy mail nie zawiera linii `send:`.
- **Numeracja:** nowe ustalenia od OB-210. Wcześniejsze id zostają pod starym numerem (§ 7) i nie są liczone we `findings`.

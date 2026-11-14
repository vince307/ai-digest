---
type: observability-audit
date: 2026-11-14 02:06
mode: audit
commit: f78356f
branch: docs/observability-audit-2026-11-13-obsfix3-s02
dirty_tree: false
areas: [portal-readiness-classify, dashboard-run-and-source-status, item-browse-and-page]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, OnFailure= mail, ad-ops status/runs, prod-verify)
previous_report: context/audits/observability/2026-11-13_1802-portal-login-readiness.md  # na gałęzi PR #67, nie na main
findings: { critical: 0, high: 7, medium: 15, low: 8 }
---

# Audyt obserwowalności: gotowość portalu, „Przegląd” i materiały (2026-11-14)

Zamknięcie runu `2026-11-13-obsfix3-s02`. W runie weszły: fix `portal-readiness-classify` (#69), S-02 `run-and-source-status` (#70) i S-03 `item-browse-and-page` (#71). S-08 jest zaparkowany (draft #72) i nie był audytowany. Audyt jest statyczny, nic nie zostało uruchomione. Numeracja ustaleń jest kontynuacją raportu z PR #67, który kończył się na OB-80.

## 1. TL;DR

- **Fix #69 działa w swoim zakresie.** Sonda gotowości nie migruje już bazy (OB-63 naprawione), kody `E*`, `ERR_*` i `SQLITE_*` przechodzą do słownika (OB-64 w większości naprawione), a stary obraz daje `ready=unsupported` z rozstrzygnięciem przez git (OB-66 naprawione). Klasa „kto naprawi” zależy jednak od tego, jakie tokeny pojawiły się po deployu, a nie od tego, co ten deploy zmienił. Obraz, który doda wymaganą zmienną albo zmieni właściciela katalogu stanu, kończy się exit 3 „EXTERNAL” bez rollbacku (OB-81).
- **Stan silnika, który pokazują S-02 i S-03, leży poza każdym kanałem alarmu.** Readiness sprawdza tylko `portal.db`, konfigurację i SMTP. `ai-digest.db` i `runs.db` czytane przez portal nie wchodzą ani do `prod-verify`, ani do piątkowej kontroli. Po deployu z migracją silnika dashboard i `/items` pokazują „Stan jest niedostępny” (`DB_TOO_OLD`) aż do najbliższego dziennego `fetch`, a wszystkie kontrole są zielone (OB-83).
- **Porażka odczytu silnika zostawia najwyżej jeden wiersz dziennika, niewidoczny dla `ad-ops runs`.** Deduplikacja `lastLogged` w `report` nie ma okna czasowego. Prefiks `portal: engine_db=` nie przechodzi przez filtr `cmd_runs`. Odczyt `runs.db` i stan `not_configured` w ogóle nie są logowane (OB-95).
- **Błędy w kodzie wyglądają jak awaria bazy.** `withReadPass` łapie wszystko, także `TypeError`, `SyntaxError` z `JSON.parse` i `RangeError`, a `classifyDbError` zamienia to na `unavailable code=UNKNOWN` bez nazwy i stosu (OB-96).
- **Zapis przebiegów może stanąć po cichu, a ekran wygląda zdrowo.** Wynik `record-run` trafia do `/dev/null`, `record=failed` nie jest powodem alarmu, a `die` przed `RUN_STARTED` i ścieżka `cleanup` w ogóle nie zapisują wiersza. Dashboard pokazuje ostatni zapisany przebieg bez reguły świeżości (OB-93, OB-94).
- **OB-23 się pogorszył.** Pod Cache Components wyjątek renderowania w `/`, `/items` i `/items/[id]` (wszystkie strony renderują w `<Suspense>`) to strumieniowane **200** z ogólnym „Application error”. Zostaje tylko wiersz ` ⨯`, którego nie czyta nic.

## 2. Model przechwytywania

Nie ma trackera błędów. Awaria dociera do człowieka czterema drogami.

1. **E-mail.** `OnFailure=` uruchamia `ai-digest-alert@.service`, a ta `notify-failure` z ogonem dziennika. Dotyczy jednostek silnika (daily, friday, check, backup) i portalu (`deploy/systemd/*.service`, `ai-digest-run.sh`). Wrapper sam decyduje `alert=yes|no` dla daily. Piątkowy `mode_check` czyta stemple, timery oraz `portal_line` i `portal_ready` (`?smtp=1`).
2. **`ssh ad-ops status` i `runs`.** `deploy/ops/ad-ops-root`: status wypisuje `portal_ready=` i `portal_problems=`. `cmd_runs` dla tagu `ai-digest-portal` przepuszcza tylko `^portal: (start|stopped|health-kill|config|login_link|login_confirm|db=|session_check|logout)` i ucina ogon po ` |`.
3. **Deploy.** `deploy.yml`, krok `Verify`, sprawdza tylko `app_tag=` i `image_present=yes`. Klasyfikacja gotowości (`scripts/prod-verify.sh`, exit 0/1/3/4/5) działa tylko wtedy, gdy agent woła `prod-deploy.sh wait|rollback`.
4. **Dziennik portalu.** Jedynym loggerem jest `src/core/portal/log.ts` `portalLog`: wiersz `portal: <event> <detail> | <tail>`, deduplikacja 60 s na klucz, nigdy nie rzuca. `src/instrumentation.ts` `register` loguje tylko konfigurację startową. Nie ma `error.tsx`, `global-error.tsx` ani `onRequestError`.

Nowy kod w tym runie:

- **Odczyty silnika.** `src/core/db/read-only.ts` udostępnia `openReadOnly`, `readOnlyHandle` (jeden uchwyt na ścieżkę), `withReadPass` (jedna transakcja, łapie wszystko) i `classifyDbError` (`busy` albo `unavailable` z kodem lub `UNKNOWN`). Czytają przez nie `src/core/status/dashboard.ts` `readEngineStatus`, `src/core/status/items.ts` `openPass`/`itemExists` i `src/core/status/runs.ts` `readRunStatus`. Dashboard i materiały logują `portal: engine_db=<state> code=<code>` przez `report` z własnym `lastLogged`. `runs.ts` nie loguje nic.
- **`runs.db`.** Zapisuje go wyłącznie `run-record-run.ts` wywołany z `record_run` we wrapperze. Wyjście idzie do `/dev/null`, wrapper wypisuje tylko `run: mode=<m> record=ok|failed record_exit=<n>`. Nie wpływa to ani na exit, ani na alarm.
- **Proxy.** `src/proxy.ts` `proxy` woła `hasSession`, a dla zalogowanego `/items/<id>` także `itemExists`. Wynik `no` jest przepisywany na `/items/missing.nf/x` (404). Wynik `unknown` przechodzi do strony. Turbopack buduje proxy jako osobny entry z własną kopią modułów.

Tożsamość wdrożenia: tag obrazu to sha (`portal: start tag=`, `runs.app_tag`). Sam proces portalu swojego tagu nie zna (OB-55 bez zmian). Prywatność: wszędzie tylko nazwy, stałe słowa i kody, nigdy wartości.

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Odpowiedź / UI | Dziennik | Alarm / verify | Werdykt |
|---|---|---|---|---|
| Deploy z migracją silnika 0009 | dashboard i `/items`: „Stan jest niedostępny” do najbliższego `fetch` | jeden `engine_db=unavailable code=DB_TOO_OLD`, poza `runs` | `ready=yes`, verify 0, piątek zielony | **niewidoczne dla osoby reagującej** (OB-83, OB-95) |
| Zły mount `/srv/engine` albo brak `AI_DIGEST_ENGINE_ROOT` | „niedostępny” bez kodu; przebiegi „jeszcze nie było” | `engine_db=unavailable code=sources` raz; `runs.db` nic | jak wyżej | **niewidoczne, mylące** (OB-83, OB-97, OB-100) |
| Błąd w kodzie odczytu (`TypeError`, `JSON.parse`) | „niedostępny” | `code=UNKNOWN` raz, bez nazwy | nic | **zła klasa: bug jako awaria bazy** (OB-96) |
| `record-run` pada (gramatyka, `DB_TOO_NEW`, `SQLITE_FULL`) | ostatni przebieg „Zakończono” z dawną datą | `record=failed record_exit=2`, przyczyna w `/dev/null` | nic | **cicha stagnacja** (OB-93, OB-94) |
| `die "lock busy"` przed `RUN_STARTED` | stary przebieg jako bieżący | `run: mode=daily lock busy` | mail `OnFailure=` | mail tak, dashboard nie (OB-93) |
| Wyjątek renderowania (np. `formatWarsaw` przy złej dacie) | **200** + „Application error” | ` ⨯` poza filtrem `runs` | nic | **ślepe** (OB-23, OB-104) |
| Nowy obraz wymaga nowej zmiennej w `portal.env` | logowanie martwe | `start config=invalid` + nazwy | verify exit 3 `EXTERNAL`, bez rollbacku | **zła klasa: wina obrazu jako zewnętrzna** (OB-81) |
| Deploy przez merge maintainera (ścieżka `ci-local`), portal `ready=no` | logowanie martwe | `portal_unhealthy` tylko w audycie `ad-deploy` | workflow zielony; do piątku nic | **opóźnione do 7 dni** (OB-82) |
| Regresja trasy gotowości (401 z proxy) | — | — | `ready=unsupported`, piątek bez alarmu | **trwale neutralne** (OB-85) |
| Prawdziwy materiał uznany za „no” (regresja formatu id) | 404 „Nie ma takiego materiału” | nic | nic | **ślepe** (OB-107) |

## 4. Systemowe przyczyny źródłowe

1. **Readiness znaczy „można się zalogować”, a nie „portal działa”.** Sonda (`readiness.ts` `checkReadiness`) obejmuje konfigurację, `portal.db` i SMTP. S-02 i S-03 dodały zależność od `ai-digest.db` i `runs.db` przez read-only openery, ale nie dodały jej do sondy, `prod-verify` ani `mode_check`. Wyjaśnia: OB-83, OB-95, OB-100.
2. **Kontrakt „store nigdy nie rzuca” zamienia każdą porażkę w stan UI.** Log jest efektem ubocznym z doraźną deduplikacją, bez licznika i bez eskalacji. `classifyDbError` i gołe `catch {}` scalają błędy kodu, konfiguracji i bazy w `unavailable`, `UNKNOWN` albo `sources`, a UI ukrywa nawet to słowo za uspokajającym zdaniem. Wyjaśnia: OB-95, OB-96, OB-97, OB-99, OB-108, OB-109.
3. **Cisza wygląda jak zdrowie.** Ostatni wiersz `runs` i `source_health` są pokazywane bez reguły świeżości. Każda porażka zapisu (record failed, `die` przed startem, timeout, wyłączony timer) zamraża ostatni dobry stan na ekranie. Wyjaśnia: OB-93, OB-98, OB-102.
4. **Klasa „kto naprawi” liczona z tokenu, nie ze zmiany.** `prod-verify` nie zna stanu gotowości sprzed deployu. Każda zmiana obrazu, która objawia się słowem „ze świata” (nazwa zmiennej, `EACCES`, `EROFS`, `DB_TOO_NEW`), trafia do złego właściciela. Na dodatek tylko ścieżka agenta w ogóle tę klasę liczy. Wyjaśnia: OB-81, OB-82, OB-84, OB-85.
5. **Filtr `cmd_runs` jako lista dozwolonych prefiksów i boczne kanały wrappera do `/dev/null`.** Każdy nowy prefiks trzeba ręcznie dopisać do filtra, co się nie stało (`engine_db=`, ` ⨯`). Wyjście `record-run` ma stałą gramatykę i można je bezpiecznie zachować, a mimo to jest wyrzucane. Wyjaśnia: OB-94, OB-95 oraz wcześniejsze OB-69 i OB-68.

## 5. Ustalenia według obszaru

### portal-readiness-classify (fix #69)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-81 ✔ | `scripts/prod-verify.sh` lista zewnętrznych tokenów (`^[A-Z][A-Z0-9_]*$`, `db=E(ACCES\|…)`, `db=SQLITE_(CANTOPEN\|…)`) | flattened-response | high | Nowy obraz dodaje wymaganą zmienną, zaostrza `readPortalConfig`/`readSessionConfig`, zmienia `USER` w Dockerfile (`db=EACCES`) albo przenosi `portalDbPath` (`EROFS`/`ENOENT`). Wynik: exit 3 `EXTERNAL:` bez rollbacku, a osoba reagująca szuka winy w `portal.env` lub dysku, choć poprzedni obraz działałby. | Przed deployem zapisać `portal_ready`/`portal_problems`. Token, którego wcześniej nie było, jest winą obrazu (albo „obie strony”). |
| OB-82 ✔ | `.github/workflows/deploy.yml` krok `Verify` (tylko `app_tag=`, `image_present=`); `deploy/ops/ad-deploy-root` `portal_restart` („REPORTS and never dies”, `audit "portal_unhealthy …"`) | coverage-gap | high | Deploy po merge'u maintainera kończy się na zielono przy niezdrowym portalu albo `ready=no`. Klasyfikacja #69 działa tylko w ścieżce agenta. Logowanie leży do piątku. | W kroku `Verify` uruchomić tę samą bramkę gotowości i health (albo `prod-verify`), albo alarmować z `portal_restart`. |
| OB-83 ✔ | `src/core/portal/readiness.ts` `checkReadiness`/`checkDb` (tylko `portal.db`); `src/core/db/read-only.ts` `versionFailure` (dokładna równość `user_version`) | coverage-gap | high | Wspólne dla trzech obszarów. Po deployu z migracją silnika dashboard i `/items` są „niedostępne” (`DB_TOO_OLD`) do następnego dziennego `fetch`, nawet do 24 h. Zły mount silnika nie mija nigdy. Readiness `yes`, verify 0, piątek zielony. | W readiness dodać `engine=ok\|<state>:<code>` i `runs=` przez read-only openery, z `DB_TOO_OLD` jako osobnym słowem przejściowym (bez rollbacku). Albo migrować silnik jako krok deployu. |
| OB-84 | `src/core/db/open.ts` `migrate` (`DB_TOO_NEW`); `prod-verify.sh` (`db=DB_TOO_NEW` = obraz); komentarz w `read-only.ts` | flattened-response | medium (high od `portal-migrations/0002`) | Po rollbacku z dwiema migracjami portalu stary obraz odmawia `portal.db`. Verify celu rollbacku daje exit 1, czyli sugeruje kolejny rollback. Naprawą jest skasowanie jednorazowego `portal.db`. | `DB_TOO_NEW` na `portal.db` jako zewnętrzne z nazwanym remedium, albo odtworzenie nowszego `portal.db` przez portal. |
| OB-85 | wrapper `portal_line` (akceptuje `unsupported`); `ad-ops-root` `portal_ready` | flattened-response | medium | Regresja w nowym obrazie (proxy daje 401 na `/api/health/ready`, usunięta trasa) jest co tydzień neutralnym `unsupported`. Tylko `prod-verify` rozstrzyga to przez git. | Etykieta lub env obrazu (`AI_DIGEST_READINESS=1`), żeby parsery mogły zwrócić `missing` (alarm). |
| OB-86 | `open.ts` `probeDatabase` (zawsze ROLLBACK; brak pliku → tylko `access`) | coverage-gap | medium | Zapis próbny jest za mały, żeby wykryć `SQLITE_FULL`/`ENOSPC`. Przy pełnym dysku readiness mówi `yes`, a `recordLinkRequest` pada. Wniosek z kodu, nieudowodniony. | Ograniczony zatwierdzony zapis albo próg wolnego miejsca (`statfs`). |
| OB-87 | `open.ts` `probeDatabase` vs `openDatabase` (bez `journal_mode=WAL` i `foreign_keys=ON` przed migracjami) | missing-throw | medium (ukryte) | Migracja przebudowy tabeli padająca tylko z FK przechodzi sondę (`ready=yes`), a pada przy prawdziwym otwarciu (`db=unavailable \| Error MIGRATION_FAILED`). Logowanie martwe przy zielonej gotowości. | Wspólne ustawienie pragm dla sondy i otwarcia; test sondy na każdym torze. |
| OB-88 | wrapper `portal_line` (`en != enabled` → `return 0`); `prod-verify.sh` (portal nie `enabled` → notice, exit 0) | coverage-gap | medium | Portal wyłączony po uruchomieniu albo czkawka `is-enabled` (`other`) wycisza na stałe i piątkowy alarm, i kontrolę verify. Backup ma alarm `after-setup`, portal nie. | `portal=not-enabled after-setup` (stempel z pierwszego `portal: start`); `other` traktować jako `unknown`. |
| OB-89 | `prod-verify.sh` `ships_ready_route` (stałe `ROUTE_PATH`) | config | low | Przeniesienie pliku trasy (np. do grupy tras) sprawia, że git mówi „brak”, więc zepsuta trasa w nowym obrazie przechodzi jako „obraz sprzed trasy”, exit 0. | Szukać znacznika, nie ścieżki pliku, albo failować, gdy `<want>` jest nowszy od `673076f`. |
| OB-90 | `prod-verify.sh` (`db=busy` = zewnętrzne) | noise | low | Przejściowe `busy` z 3-sekundowego `BEGIN IMMEDIATE` daje exit 3 „napraw ręcznie” bez ponowienia. | Jedno ponowienie `ad-ops status` przy samym `busy`. |
| OB-91 | `readiness.ts` `checkDb` catch; `src/app/api/health/ready/route.ts` `GET` | missing-context | low | Readiness nigdy nie loguje. `db=other` nie ma nazwy ani komunikatu nigdzie, a piątkowa porażka nie zostawia nic w dzienniku portalu. | `portalLog("ready=no", { detail: tokens, error: e, dedupKey: "ready" })`. |
| OB-92 | `scripts/image-smoke.sh` (wzorzec `db=ok version=0/1`) | coverage-gap | low | Smoke ćwiczy tylko gałąź „brak pliku”. Gałąź istniejącego pliku z oczekującą migracją, którą trafia każdy prawdziwy deploy, nie jest uruchamiana w CI. | Zasiać `portal.db` w wersji n-1 i oczekiwać `db=ok version=n-1/n`. |

### dashboard „Przegląd” (S-02)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-93 ✔ | `deploy/systemd/ai-digest-run.sh` `record_run` (tylko z `die`/`finish` po `RUN_STARTED`; `die "lock busy"` i `resolve_tag` przed nim; `cleanup` „wrapper error” bez zapisu); `src/core/status/runs.ts` `readRunStatus` (najnowszy wiersz na tryb, bez wieku); `src/app/dashboard/run-summary.tsx` `RunLine` | coverage-gap | high | Przebieg zakończony przez `die` przed startem, przez SIGTERM na `TimeoutStartSec` albo z `record=failed` nie zostawia wiersza. Właściciel widzi poprzedni przebieg jako zielony „Dzienny · Zakończono” z dawną datą. Mail `OnFailure=` przychodzi tylko przy `die`, a przy samym `record=failed` nic. Waga obniżona z critical: data jest widoczna, a awaria jednostki i tak daje mail. | Reguła świeżości w UI (daily ponad 26 h, friday/check ponad 7 d + zapas). `record_run` także z pułapki `cleanup`; `RUN_STARTED` przed blokadą. |
| OB-94 ✔ | `ai-digest-run.sh` `record_run` (`>/dev/null 2>&1`); `src/core/run-record-run.ts` `runRecordRun` (usage i błąd bazy, oba exit 2) | identity-lost | high | `record=failed record_exit=2` może oznaczać regresję gramatyki (nowy token powodu pada na `TOKEN` w każdym przebiegu), `DB_TOO_NEW` po rollbacku, `SQLITE_FULL` albo `EACCES`. Przyczyna ginie, `mode_check` tego nie czyta, historia staje po cichu. | Osobny kod dla usage; zachować pierwszy wiersz `record-run: failed \| <name> <code>` (stała gramatyka); alarm piątkowy przy `record=failed` w 7 dniach lub przy najnowszym wierszu starszym niż 48 h. |
| OB-95 ✔ | `src/core/status/dashboard.ts` `report`/`lastLogged` i `src/core/status/items.ts` `report`/`lastLogged` (bez okna, reset tylko po sukcesie); `runs.ts` `readRunStatus` (bez logu); ścieżki `not_configured` w `readEngineStatus` i `openPass` (bez logu); `deploy/ops/ad-ops-root` `cmd_runs` (filtr bez `engine_db=`) | logged-not-captured | high | Wielodniowa niedostępność silnika to jeden wiersz na proces, który nie pojawia się w `ad-ops runs`. Porażka `runs.db` i brak korzenia nie zostawiają żadnego wiersza. Dla osoby reagującej z samym `ad-ops` dashboard jest martwy bez śladu. | `report` przez `portalLog` z `dedupKey` (okno czasowe) i `repeated=<n>`; logować `runs_db=` i `not_configured`; dopisać `engine_db=` i `runs_db=` do filtra `cmd_runs`. |
| OB-96 ✔ | `src/core/db/read-only.ts` `withReadPass` → `classifyDbError` (wszystko bez kodu → `UNKNOWN`); `fn` obejmuje `build`/`classify`/`summaries.get` (`JSON.parse`) | flattened-response | high | Błąd kodu po deployu (`TypeError` w store, `SyntaxError` z JSON, `RangeError`) to `unavailable code=UNKNOWN`. Nazwa, komunikat i stos giną, a uchwyt jest zrzucany przy każdym żądaniu. Wygląda jak awaria dysku, a readiness tego nie widzi, więc nie ma sygnału do rollbacku. | Klasyfikować tylko błędy z kodem SQLite, `coded` albo `E*`. Resztę rzucać dalej (do `onRequestError` po OB-23) albo logować `engine_read=bug \| <Name>` z `op=`. |
| OB-97 | `dashboard.ts` `readEngineStatus` (`catch {}` wokół `loadSources` → `code=sources`); `items.ts` `yamlSources` (`catch { return [] }`); `src/core/summarise/channel-label.ts` `channelLabels` (`catch { map.clear() }`) | swallowed | medium | ENOENT (zły mount), EACCES, zły YAML i błąd schematu to jedno słowo `sources`, opisane jako błąd bazy. W `/items` filtry źródeł pustoszeją albo pokazują surowe id kanałów („Brak materiałów dla tych filtrów”), bez logu. | `sources=ENOENT\|EACCES\|parse\|schema`, `channels_cache=unreadable` (raz na okno). |
| OB-98 | `src/app/dashboard/source-list.tsx` (pomija `lastCheckedAt`/`lastOkAt`); `src/core/run-fetch.ts` (zapis zdrowia dopiero po obu kolektorach) | flattened-response | medium | Gdy `fetch` przestaje zapisywać `source_health` (exit 2, wyłączony timer, `record=failed`), każde źródło dalej ma „OK” bez daty. Dashboard przeczy mailowi o awarii. | „sprawdzono <data>” i stan przeterminowany przy `lastCheckedAt` starszym niż 36 h. |
| OB-99 | `src/components/reading-desk/engine-state.tsx` `EngineState` (tekst „niedostępny”) | identity-lost | medium | Zdanie „Przebiegi z harmonogramu działają bez zmian” pada także wtedy, gdy nie da się ich odczytać. Kod przyczyny nie jest wyświetlany, więc właściciel nie przekaże osobie reagującej, czy to `DB_TOO_NEW`, `SQLITE_CORRUPT` czy `sources`. | Usunąć zapewnienie, pokazać stałe słowo kodu (mono). DESIGN-GAP. |
| OB-100 | `runs.ts` `readRunStatus` (`!existsSync(path)` → `none`) | flattened-response | medium | Zły korzeń silnika, usunięty `runs.db` i EACCES na `data/` wyglądają jak pierwszy start: „Brak zapisanych przebiegów”. Brak logu. | `none` tylko przy czytelnym `data/` z istniejącym `ai-digest.db`; inaczej `unavailable` z kodem i wpisem w log. |
| OB-101 | `read-only.ts` `versionFailure` stosowane także do `runs.db`; komentarz nagłówkowy | config (ukryte) | medium | Na razie ukryte, póki tor ma jeden plik. Przy `runs-migrations/0002` po deployu portal czyta `DB_TOO_OLD` do najbliższego `record-run`. Po rollbacku stary `record-run` pada na każdym przebiegu, po cichu (OB-94). | Dla `runs.db` akceptować `user_version >= expected` (tor addytywny); poprawić komentarz. |
| OB-102 | `src/core/status/schedule.ts` `SCHEDULE`/`nextDigestAt`; `src/app/page.tsx` „Następny digest” | config | medium | „Piątek, 20 listopada · 06:00” wyświetla się niezależnie od tego, czy `ai-digest-friday.timer` jest włączony (włączenie to krok maintainera). Właściciel widzi obietnicę przebiegu, który nie nastąpi. | Zapisywać stan timerów (enabled, next) do `runs.db` z `mode_check` lub przebiegu; bez danych pokazywać „wg repo”. |
| OB-103 | `run-summary.tsx` `KINDS` (bez `backup`); `runs.ts` `runOutcome` | coverage-gap | low | Przebiegi backupu są zapisywane, ale nigdy pokazywane. Piątek z exit 1 (digest nie wyszedł, mail był) ma bursztynowe „Częściowo”. | Wiersz „Kopia”; friday z niezerowym exit jako `failed`. |
| OB-104 | `src/core/status/format.ts` `formatWarsaw`/`formatWarsawDate` (`formatToParts` rzuca `RangeError` przy złej dacie) | missing-throw | low | Jedna zła data w wierszu kładzie cały `/items` albo dashboard jako 200 „Application error” (OB-23). Ukryte, bo zapis normalizuje daty. | Zwracać „—” przy niepoprawnej dacie. |
| OB-105 | `ai-digest-run.sh` `finish` (`record_run` przed `run: mode= exit=`); `portal_line` (`docker inspect`/`systemctl` bez `timeout`) | config | low | Timeout `mode_check` (budżet 580 z 600 s) po decyzji daje fałszywy „alarm kontroli” bez wiersza `exit=`. Fałszywie pozytywny, nie przegapiony. | Wypisać `exit=` przed `record_run`; `timeout` wokół inspektów. |

### item-browse-and-page (S-03)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-106 | `src/proxy.ts` `proxy` → `itemExists` (osobny entry Turbopacka z własnymi `handles`, `lastLogged` i mapą `seen`) | missing-context | medium | Proxy trzyma drugi uchwyt `ai-digest.db` (wbrew regule „jeden na ścieżkę na proces”). Proxy i strona piszą identyczne `engine_db=` bez pochodzenia, z niezależną deduplikacją. Decyzja `unknown → pass` nie jest logowana. Odczyt bazy idzie przy każdym `/items/<id>`, także przy prefetchu do 50 linków. | `op=proxy\|list\|detail` w wierszu; `item_route=unknown` raz na okno; pomijać prefetch (`next-router-prefetch`); `try` na szczycie `proxy()` z `portal: proxy_error` i przejściem dalej. |
| OB-107 | `proxy.ts` gałąź `missing`; `src/core/status/item-route.ts` `itemRouteDecision`; `src/app/items/[id]/page.tsx` `notFound()` (200) | coverage-gap | medium | Decyzja 404 nigdy nie jest logowana ani liczona. Regresja, przez którą prawdziwe materiały dają „no” (zmiana formatu `postId` nie powiązana z regexem `ID`, zmiana `filter_status`), daje właścicielowi „Nie ma takiego materiału”, a osoba reagująca nie widzi nic. | `portal: item_missing reason=malformed\|no_row\|page` z licznikiem; test budujący id przez `postId()` i `itemIdFromParam`. |
| OB-108 | `items.ts` `build` (`ItemDetail.invalidReason` nigdy nie renderowane); `src/app/items/[id]/item-detail.tsx` `Body`; `src/components/reading-desk/item-row.tsx` `stateLine` | flattened-response | medium | Nieważne zapisane podsumowanie ma ten sam tekst wiersza co trwała porażka streszczenia, a werdykt `none`. Zaostrzenie `summarySchema` po cichu zdejmuje werdykty z archiwum. `build-digest` patrzy tylko na nieprzypisane, więc żaden kod wyjścia tego nie zgłasza. | Liczyć nieważne wiersze (`items invalid=<n>` w logu), pokazać ścieżkę schematu na stronie materiału, osobny tekst wiersza. |
| OB-109 | `items.ts` `stateOf` (`held` → `waiting`, `cls.reason` porzucone); `item-row.tsx` „W kolejce — … w toku” | flattened-response | medium | `no_row`, `no_summary`, `blocked`/`error` pod limitem, `no_captions_young` i `pending` to jedno „w toku” bez wieku. Zatrzymany etap transkryptów lub streszczeń wygląda jak zdrowa kolejka. | Przenieść `heldReason` i wiek do `ItemView`; „czeka od <data>”, oznaczenie po N dniach. |
| OB-110 | `src/core/db/item-browse.ts` (`filter_status = 'accepted'`) vs `src/core/db/digests.ts` `createDigestStore` (`IN ('pending','accepted')`) | config | low | Licznik „bez werdyktu” na dashboardzie obejmuje filmy `pending`, których `/items` nie pokazuje i które po id dają 404. Liczby się nie zgadzają. | Albo pokazać `pending` jako `waiting`, albo wyłączyć z licznika; test zgodności. |

### Platforma / instalacja

Tu nie ma nowych ustaleń poza OB-82, OB-95 i OB-105. Status OB-23, OB-69, OB-70 i OB-77 jest w § 7.

## 6. Rekomendowana kolejność poprawek

1. **OB-95 + OB-83: odczyty silnika widoczne dla osoby reagującej.** `report` przez `portalLog` z oknem i `repeated=`, logowanie `runs_db=` i `not_configured`, `engine_db=`/`runs_db=` w filtrze `cmd_runs`. Do readiness słowa `engine=` i `runs=` z `DB_TOO_OLD` jako przejściowym (bez rollbacku). Ograniczenie: tylko stałe słowa i kody, oba parsery (`deploy/readiness-fixtures.ts`).
2. **OB-96 + OB-23: błędy kodu jako błędy kodu.** Zawęzić `withReadPass` do kodów SQLite i systemu plików. Dodać `onRequestError` z wierszem `portal: request_error route= type= digest= <Name>` w filtrze `cmd_runs` oraz polskie `error.tsx` według `designs/` (DESIGN-GAP, jeśli brak). Zamyka też OB-104 (lub zrobić `formatWarsaw` totalnym).
3. **OB-93 + OB-94 + OB-98: świeżość zamiast ciszy.** Reguła wieku dla przebiegów i zdrowia źródeł. Zachować przyczynę `record-run`. Piątkowy alarm przy nieświeżym `runs.db`.
4. **OB-81 + OB-82: „kto naprawi” liczone ze zmiany, w każdej ścieżce deployu.** Zapis gotowości przed deployem, ta sama bramka w kroku `Verify` workflow. Zastrzeżenie: rollback po merge'u maintainera to decyzja ownera (PR #68: wspólny rollback silnika i portalu).
5. **Przed `portal-migrations/0002`: OB-84, OB-87, OB-101.** Pragmy sondy, `DB_TOO_NEW` na jednorazowym `portal.db`, tor `runs.db` addytywny.
6. **Reszta:** OB-97, OB-99, OB-100, OB-102, OB-106–OB-110, OB-85, OB-88, OB-86 i drobne.

## 7. Zmiany od ostatniego audytu

Bazą jest raport `2026-11-13_1802-portal-login-readiness.md` (PR #67, nie na main). Starszy `2026-11-13_1603-portal-supervision-owner-login-link.md` (PR #65) jest zawarty w nim przez § 7 tamtego raportu.

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-63 | fixed | `open.ts` `probeDatabase` (próba z ROLLBACK, `fileMustExist`); `applyMigrationFile` owija błąd semantyczny jako `MIGRATION_FAILED`; verify liczy `SQLITE_ERROR`/`MIGRATION_FAILED` jako obraz. Reszta: OB-87. |
| OB-64 | mostly fixed | `readiness.ts` `dbWord` przepuszcza `E*`/`ERR_*`/`SQLITE_*`; verify: `db=E(ACCES\|…)` zewnętrzne. Błąd bez kodu nadal `other`, bez logu (OB-91). `log.ts` `describeDbError` bez zmian. |
| OB-66 | fixed (changed) | `ready=unsupported` dla `http=401\|404` w obu parserach, `prod-verify.sh` `ships_ready_route` (exit 5). Nowe słabości: OB-85, OB-89. |
| OB-39 | still open (high) | Gotowość czyta tylko `mode_check`; `mode_daily` nie. OB-82 poszerza lukę. |
| OB-45 | still open (partly) | SMTP tylko w wrapperze `portal_ready` (`?smtp=1`) w piątek. |
| OB-67 | still open | `prod-verify.sh`: `active≠active` → exit 1; `ad-deploy-root` `portal_restart` nie startuje jednostki nieaktywnej. W `follow-ups/review-fixes.md`. |
| OB-68 | still open | `cmd_runs`: `sed 's/ \|.*$//'`. |
| OB-69 | still open, zakres rośnie | Filtr nie obejmuje też `portal: engine_db=` (OB-95). |
| OB-70 | still open, zaostrzone | `portalLog` bez licznika; nowe `lastLogged` tłumi trwale (OB-95). |
| OB-72 | still open | `smtpVerdict` cache'uje porażki 10 min bez znacznika. |
| OB-74 | partly fixed | Dodano `unsupported`; nieudany exec, timeout, 502 i puste ciało nadal `unknown`, co przy obrazie z trasą daje exit 1 (rollback). |
| OB-75 | partly fixed | Wspólne `deploy/readiness-fixtures.ts`; limity czasu (10/15 vs 45/50 s) i `?smtp=1` nadal się różnią z założenia. |
| OB-76 | still open | Wrapper `portal_ready` gubi `response=`. |
| OB-23 | still open, pogorszone | Brak `error.tsx`, `global-error.tsx`, `onRequestError`. Pod Cache Components wyjątek w `<Suspense>` to **200** (`node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/loading.md` „Status codes”). |
| OB-55 | still open | Portal nie zna swojego tagu (brak `APP_TAG`); jest tylko `portal: start tag=` z wrappera i `runs.app_tag` silnika. |
| OB-77 | still open | `mode_portal`: `docker rm -f ai-digest-portal >/dev/null 2>&1 \|\| true`. |
| OB-79 | still open, zakres rośnie | Start nie podaje ani stanu bazy, ani korzenia silnika. |
| OB-46–OB-62 (reszta), OB-71, OB-73, OB-78, OB-80 | not re-checked | Poza obszarami tego runu. |

## 8. Metoda i ograniczenia

- **Agenci.** Czterech równoległych audytorów tylko do odczytu: po jednym na każdy obszar i jeden na infrastrukturę. Dostali wspólny model przechwytywania i raport z PR #67 jako znane problemy. Duplikaty scalone: OB-83 łączy ustalenia trzech agentów, OB-95 czterech.
- **Sprawdzone ręcznie.**
  - `ai-digest-run.sh`: `die "lock busy"` wypada przed `RUN_STARTED=`, a `cleanup` nie woła `record_run` (OB-93; waga obniżona z critical na high, bo data jest widoczna, a `die` daje mail).
  - `record_run` kieruje wyjście do `>/dev/null 2>&1` (OB-94).
  - `deploy.yml` `Verify` sprawdza tylko `app_tag=`/`image_present=` (OB-82).
  - Lista tokenów zewnętrznych w `prod-verify.sh` (OB-81).
  - Filtr `cmd_runs` w `ad-ops-root` nie obejmuje `engine_db=` (OB-95).
  - `lastLogged = null` jest resetowane tylko po sukcesie w `dashboard.ts` i `items.ts` (OB-95).
  - `withReadPass`/`classifyDbError` (OB-96).
  - `readRunStatus` z `existsSync` → `none` (OB-100).
  - Dokumentacja Nexta: status 200 dla strumienia pod Cache Components (OB-23).
- **Nie udowodnione (tylko statycznie).** Brak dowodu w runtime (`runtime_proof: not-run`). W szczególności:
  - OB-86 (zapis próbny nie wykryje pełnego dysku) wymaga ćwiczenia na tmpfs;
  - OB-106 (osobny bundle proxy z drugim uchwytem) oparty jest na zbudowanym `.next/server/middleware.js`, a nie na działającym procesie;
  - zachowanie produkcyjnego dziennika i filtrów `ad-ops` nie było obserwowane, bo zgodnie z kontraktem nie było kontaktu z serwerem.
- **Przegląd repo** (`git grep`, bez testów, 673076f → f78356f): `catch {` 23 → 31, `.catch(() =>` 5 → 5, `|| true` 53 → 55, `>/dev/null 2>&1` 23 → 26, `2>/dev/null` 28 → 28.
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** wybór z argumentów kroku (trzy obszary runu), bez pytania o dostosowanie. Odrzucono rotację na niezaudytowane przepływy, bo krok zamykający audytuje to, co run wydał. Zmieniłoby to polecenie maintainera.
- **Dowód w runtime:** nie uruchomiono (krok i profil § 11 mówią: statyczny). Odrzucono `--runtime`, bo wymagałby postawienia portalu z bazą silnika, a kontrakt nie przewiduje tego w kroku audytu. Zmieniłoby to `--runtime` w poleceniu.
- **Poprzedni raport:** za bazę porównania wzięto raport z PR #67 (otwarty, nie na main), a nie najnowszy na main (`2026-11-12_2342-portal-db-backup.md`), bo to on zawiera ustalenia, które fix #69 adresował. Numeracja jest kontynuowana od OB-81.
- **Wagi:** żadnego critical. Każda opisana awaria jest widoczna co najmniej dla właściciela w UI albo mailem `OnFailure=`. Najostrzejsze kandydatury (OB-93 critical według agenta; OB-81 „critical, gdy winny jest obraz”) obniżono do high, bo osoba reagująca dostaje sygnał, tylko zły lub opóźniony. Zmieniłby to dowód, że któraś z nich jest całkiem cicha (np. `record=failed` przy wyłączonym piątkowym timerze).

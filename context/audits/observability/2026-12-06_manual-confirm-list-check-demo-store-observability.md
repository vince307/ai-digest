---
type: observability-audit
date: 2026-12-06 19:18
mode: audit
commit: 1ab0cabd
branch: docs/observability-audit-2026-12-06-audit-165-fixes
dirty_tree: false
areas: [manual-confirm-list-check, demo-store-observability]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line with faults/door_failed/origin_mismatch, engine and wrapper `run:` lines → journald, OnFailure= → notify-failure mail, 09:15 check with CHECK_SENTENCE, ad-ops status/runs, readiness, prod-verify)
previous_report: context/audits/observability/2026-12-06_verify-manual-send-and-list-demo-account.md
findings: { critical: 0, high: 0, medium: 7, low: 9 }
---

# Audyt po runie 2026-12-06-audit-165-fixes: potwierdzenie → lista → kontrola 09:15, obserwowalność sklepu demo (2026-12-06)

Obszary z argumentów kroku: (1) ręczne `send --confirm` → przebieg listy → `newsletter check` o 09:15 (OB-433/OB-434:
`sent_at` = czas potwierdzenia, odmowa przy aktywnym przebiegu, `result=partial`, powód `newsletter-partial`);
(2) obserwowalność sklepu demo (`demo_db` w kontroli, powody `demo-db`/`demo-lost`, stempel `demo-configured`,
`portal_demo_db=`, grupa w `prod-verify.sh`, linie `demo_db=` w propsach właściciela, `door_failed=` z `demo_request=failed`,
`faults=` z `demo_sample=refused reason=config|file|compose`; OB-436/OB-437). Zakres: kod PR #166 (`f185e03..1ab0cab`)
i to, co woła. Tryb statyczny. Nowe id OB-451–OB-466 (najwyższe wcześniej: OB-450). Drzwi demo w produkcji **zamknięte**,
`demo.db` nie istnieje — ustalenia demo działają po `PORTAL_DEMO=1`.

## 1. TL;DR

- **Brak critical i high.** Poprawki #166 robią to, co obiecują (raport weryfikacji tego samego dnia), ale zostawiają
  krawędzie na granicy „jedno wydanie / jedno słowo”.
- **Kontrola i lista patrzą tylko na najnowsze wysłane wydanie (OB-451):** potwierdzone późno wydanie, po którym zdąży
  wyjść nowsze, nigdy nie trafia do listy i nic nie alarmuje — nowe okno 36 h z OB-433 działa tylko bez następcy.
- **`partial reason=started` nie ma wyjścia (OB-452), a powód ginie w `run:` (OB-453):** zgubiona odpowiedź SMTP daje
  trzy maile, żadne polecenie nie rozstrzyga wiersza `started`, a `ssh ad-ops runs` nie odróżnia `left` (uruchom listę)
  od `started` (nie wysyłaj ponownie).
- **Zamknięty słownik parserów z cichym `unknown` (OB-456):** między deployem a reinstalem `deploy/` stary wrapper czyta
  `result=partial` jako `unknown` (bez alarmu); każde przyszłe słowo wyniku też.
- **Demo: kod błędu sklepu gubiony (OB-454),** a `DB_TOO_OLD` jest cichy w kontroli, lecz liczony w `faults=` przy każdym
  wczytaniu strony właściciela (OB-455); `readiness-names.test.ts` wiąże tylko zewnętrzne ramię `case` (OB-457).
- **Co działa dobrze:** brak fałszywego `partial` (wypisani znikają z oczekiwanych, ten sam `subscriberKey`, `rejected`
  liczony jako zakończony); wycofanie do `f185e03` bezpieczne (`demo_db=` już drukowane); budżet kontroli 670 s / 780 s
  bez zmian; grupa demo w `prod-verify.sh` zgodna z grupą M-3; brak nowych `catch {}`/`|| true` w diffie.

## 2. Model przechwytywania

- **Brak trackera.** Silnik: stałe linie CLI → `step` wrappera (`deploy/systemd/ai-digest-run.sh`, przechwycenie do
  `OUT_FILE`) → `check_alerts` → `run: mode=<m> …` w journald; `check_fail <reason>` → `run: mode=check alert=… reasons=…`
  → `OnFailure=` → `notify-failure` (`src/core/run-notify-failure.ts` `CHECK_SENTENCE`, `CHECK_REASONS_LINE_RE`);
  `record_run` → `pnpm run record-run` (`src/core/run-record-run.ts`, `MAX_REASONS`).
- **Portal:** `portalLog` → journald; `portal_errors_line` liczy kopie `PORTAL_ERROR_EREs` (`deploy/engine-line-fixtures.ts`)
  → doradczy `portal-errors`. Readiness (`src/core/portal/readiness.ts`) → `portal_ready` wrappera i `ad-ops-root`
  (`portal_state`) → `scripts/prod-verify.sh` (`chat_class`).
- **Wersje:** obraz i `deploy/` instalowane osobno (`scripts/prod-deploy-local.sh`, potem `scripts/prod-reinstall-local.sh`);
  prod-verify przy deployu widzi jeszcze stary `ad-ops-root`.
- **Nowe w #166:** `runConfirm` (`src/core/run-send.ts`) z `runActiveMarker`; `runCheck` (`src/core/newsletter/check.ts`)
  z `deliveryStates`; `portal_line`/`mode_check` `demo_db`; `portal_lost_store demo`; `deploy/readiness-names.test.ts`.

**Założenia (poza repozytorium):** journald i `OnFailure=` działają; `deploy/` przeinstalowany na `1ab0cab` (run-log:
tree d891640164c4); `portal.env` bez `PORTAL_DEMO`.

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Dziennik | Alarm |
|---|---|---|
| Piątek uncertain, potwierdzony w poniedziałek bez startu listy, wtorek wysyła W+1-2 | kontrola widzi tylko W+1-2 | **nigdy** (OB-451) |
| Zgubiona odpowiedź SMTP na jednym adresie listy | `uncertain=1`, wiersz `started` | mail jednostki + `newsletter-partial` 2 ranki; brak polecenia rozstrzygnięcia (OB-452) |
| `partial reason=left` vs `reason=started` | `run: mode=check newsletter_check=partial` (bez reason) | ten sam powód, zdanie obejmuje oba (OB-453) |
| Nowy obraz, stary `deploy/`: lista częściowa | `newsletter_check=unknown` | **nigdy** do reinstalu (OB-456) |
| `demo.db` uszkodzony vs za stary | `portal: demo_db=unavailable` (bez kodu) | `faults=` przy ≥3 wczytaniach; kontrola rozróżnia (OB-454, OB-455) |
| Nowy sklep dodany tylko do zewnętrznego ramienia `case` | słowo nadpisuje `usage_db` | test zielony (OB-457) |
| `demo-lost` po odtworzeniu (sklep bez kopii, D16) | `reasons=demo-lost` | mail z gołym tokenem (OB-458) |
| Zły dzień: > 16 powodów kontroli | `record-run` odrzuca | `record-failed` następnego dnia (OB-462) |

## 4. Systemowe przyczyny źródłowe

1. **Strażnik pyta o jedną rzecz.** `editions.ts` `latestSent` (`ORDER BY label DESC LIMIT 1`) w `check.ts` `runCheck` i
   `deliver.ts` (w. 50); `check_alerts` zostawia tylko `BASH_REMATCH[2]`. Gdy stanów jest kilka (wydania, powody), reszta
   znika z alarmu i z `ssh ad-ops runs`. Wyjaśnia OB-451, OB-453.
2. **Zamknięte słowniki z cichym `unknown`.** `check_alerts` (domyślne `unknown`, `WORST` przywracany wokół kroku w
   `mode_check`), `case` sklepów w `mode_check` (ciche `unknown`), domyślne ramię `*) PORTAL_USAGE_DB=` / `*) usage_db=`.
   Każde nowe słowo silnika lub sklep otwiera ciche okno albo trafia do złej zmiennej. Wyjaśnia OB-456, OB-457, OB-463.
3. **Odczyty sklepów spłaszczają `OpenFailure.code` do `busy|unavailable`.** `src/core/db/demo.ts` `withDemoRead` (typ
   `DemoRead` bez `code`) → `demoTileFor`, `contactsProps`. Ten sam stan klasyfikowany inaczej przez kontrolę (readiness ma
   kod) i przez `faults=` (propsy go nie mają). Wyjaśnia OB-454, OB-455, OB-464.
4. **Alarm bez ścieżki wyjścia i bez zdania.** Brak polecenia rozstrzygnięcia wiersza `started`, brak opcji „potwierdź bez
   listy”, `CHECK_SENTENCE` bez `*-lost`; żaden test nie wiąże `check_fail` z `CHECK_SENTENCE`. Wyjaśnia OB-452, OB-458,
   OB-459.

## 5. Ustalenia

### Potwierdzenie → lista → kontrola 09:15

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-451 | `src/core/newsletter/check.ts` `runCheck` i `src/core/newsletter/deliver.ts` (w. 50) przez `src/core/db/editions.ts` `latestSent` | coverage-gap | medium | Wydanie potwierdzone późno (np. piątkowe w poniedziałek po 09:15) bez startu listy, a potem wtorek wysyła nowsze: lista i kontrola widzą tylko nowsze; potwierdzone wydanie nigdy nie trafia do subskrybentów, żaden powód. Przed #166 było „stale”; teraz okno jest świeże, ale niesprawdzane. | Kontrola pyta o każde wydanie z `sent_at` w oknie 36 h (nie tylko `latestSent`); lista nazywa pominięte wydanie. |
| OB-452 | `deliver.ts` (wiersz `started` po niepewnej wysyłce, OB-421), `src/core/run-newsletter.ts` (brak polecenia rozstrzygnięcia), `CHECK_SENTENCE["newsletter-partial"]`, `INTRO["ai-digest-newsletter.service"]` | noise | medium | Jedna zgubiona odpowiedź SMTP: mail jednostki („następne uruchomienie wznowi” — nie wznowi, wiersz jest trzymany), potem `newsletter-partial` na dwa ranki. Jedyne „wyjście” to `newsletter remove <adres>`. Zdanie odsyła do `detail started=`, który istnieje tylko po ponownym przebiegu. | `newsletter resolve <wydanie> sent\|forget` (bez adresu w linii) albo `started` liczony jako zakończony po jednym alarmie; warunkowy wstęp. |
| OB-453 | `deploy/systemd/ai-digest-run.sh` `check_alerts` (`NEWSLETTER_CHECK="${BASH_REMATCH[2]}"`), `mode_check` (`run: mode=check newsletter_check=…`) | flattened-response | medium | `ssh ad-ops runs` i linia `run:` mówią `partial` bez `reason=left\|started` ani liczb; dwa powody wymagają przeciwnych działań (uruchom listę / nie wysyłaj ponownie). Pełna linia tylko w ogonie dziennika w mailu. Siostra OB-440. | `newsletter_check=partial reason=<w> confirmed=<n> rows=<n>` na linii `run:`. |
| OB-456 | `ai-digest-run.sh` `check_alerts` (domyślne `unknown`), `mode_check` (`WORST="$worst_before"`), `NEWSLETTER_CHECK_ERE` (zamknięta lista `result=`) | coverage-gap | medium | Między `prod-deploy-local.sh` a reinstalem stary wrapper czyta `result=partial` jako `unknown` i wyrzuca exit 1 kroku — lista częściowa bez alarmu. To samo dla każdego przyszłego słowa wyniku. (Nie gorzej niż przed #166, ale cicho.) | ERE z `result=[a-z]{1,20}`; nierozpoznane słowo albo exit ≠ 0 bez linii → powód `newsletter-check-unparsed`. |
| OB-459 | `src/core/run-send.ts` `runConfirm` (`const at = deps.now()`), `LIST_STALE_MS` | noise | low | Potwierdzenie kilkudniowego wydania, żeby uciszyć `edition-uncertain`, zawsze otwiera nowe okno: albo stare „piątkowe” wydanie idzie do listy, albo `newsletter-missing` przez dwa ranki. Wyjście mówi o liście, nie o tej konsekwencji. | `--no-list` (zapis bez okna) albo zostawić czas startu, gdy starszy niż 36 h. |
| OB-460 | `src/core/status/run-active.ts` `runActiveMarker` wołane z `runConfirm` | swallowed | low | Błąd odczytu/statu znacznika → `null` → potwierdzenie przechodzi (fail open). Znacznik po SIGKILL wrappera blokuje do ~3 h z „run active (mode=…)” bez wieku. Linia `run_active=stale` z CLI niesie prefiks `portal:`. Odmowa ma exit 1 jak `not uncertain`. | Wiek i start znacznika w odmowie; błąd odczytu jako własne słowo (fail closed); prefiks `send:`. |
| OB-461 | `src/core/digest/edition.ts` `orphanedEditions` / `ORPHAN_WEEKDAYS`, `createWeekMirror.sent` | coverage-gap | low | Wtorkowe wydanie potwierdzone w piątek–niedzielę lub w następnym tygodniu kopiuje ten czas do `digests.sent_at`; po odtworzeniu bez `editions.db` reguła dnia tygodnia czyta je jako tydzień legacy — sierota niepoliczona. Nowy fałszywy negatyw w rodzinie OB-414. | Reguła dnia tygodnia na `send_started_at`. |

### Obserwowalność sklepu demo

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-454 | `src/core/db/demo.ts` `withDemoRead` (zwraca `{ ok: false, state: handle.state }`, `DemoRead` bez `code`) → `src/app/dashboard/demo-tile.tsx` `demoTileFor`, `src/app/guests/guests-props.ts` `contactsProps` | identity-lost | medium | `portal: demo_db=unavailable` bez ` \| <code>`: właściciel nie odróżni uszkodzenia od rozjazdu wersji po deployu/wycofaniu. | `code` w `DemoRead`, linia `demo_db=unavailable \| <CODE>`. |
| OB-455 | `mode_check` (`ok \| absent \| unknown \| DB_TOO_OLD` ciche) vs `PORTAL_ERROR_EREs.fault` (`demo_db=unavailable`) | noise | medium | Po deployu z migracją demo czytnik tylko-do-odczytu mówi `unavailable` do pierwszego zapisu (drzwi, próbka, `demo-prune` — do ~24 h); każde wczytanie pulpitu lub `/guests` dodaje błąd w `faults=`; 3 wczytania → doradczy mail o stanie, który kontrola uznaje za łagodny. (Statycznie; nie odtworzono.) | Z kodem (OB-454) logować `DB_TOO_OLD` jako słowo stanu poza ERE `fault`. |
| OB-457 | `deploy/readiness-names.test.ts` (`NAMES` z regexu `line\("([a-z]+_db)"`, `armOf` tylko zewnętrzne ramię); `ai-digest-run.sh` `portal_ready` `*) PORTAL_USAGE_DB="$item"`; `deploy/ops/ad-ops-root` `portal_ready` `*) usage_db="$item"` | coverage-gap | medium | Przyszły sklep dodany tylko do zewnętrznego ramienia nadpisze słowo `usage_db` (alarm wskaże zły sklep), a test zostanie zielony; nazwa z dwoma podkreśleniami lub zawinięte wywołanie `line(` wypadnie z listy po cichu. Nie sprawdza też deklaracji `local …=unknown` (pod `set -u` przerwałaby `ssh ad-ops status`). | Asercja wewnętrznych ramion `${name}=*) …=`, domyślne `*)` → `other`, nazwy z listy sond readiness zamiast regexu. |
| OB-458 | `src/core/run-notify-failure.ts` `CHECK_SENTENCE` (jest `demo-db`, brak `demo-lost`, `guests-lost`, `newsletter-lost`); `ai-digest-run.sh` `portal_lost_store` | missing-context | low | `demo.db` nie jest w kopii (D16), więc każde odtworzenie daje `demo-lost` codziennie; mail pokazuje goły token, a sposób wyjścia (usunąć `demo-configured`) jest tylko w runbooku. | Zdania `*-lost` z nazwą stempla; test: każdy `check_fail` ma zdanie albo jest na liście wyjątków. |
| OB-462 | `src/core/run-record-run.ts` `MAX_REASONS = 16` vs `ai-digest-run.sh` `record_run` (bez limitu; `mode_check` zna ~35 powodów) | identity-lost | low | W zły dzień (dysk/uprawnienia na wielu sklepach) zapis przebiegu odrzucony → `record-failed` następnego dnia, a historia tego przebiegu ginie. #166 dodaje 3 tokeny. | Przycięcie w `record_run` z tokenem `overflow` albo wyższy limit. |
| OB-463 | `scripts/prod-verify.sh` grupa demo (brak klucza → notatka) uruchamiana przed reinstalem `ad-ops-root` | config | low | Przy deployu wprowadzającym nowy klucz statusu błąd sklepu wywołany obrazem omija bramkę wycofania; wychodzi dopiero w verify reinstalu (bez automatycznego wycofania) albo o 09:15. | Gdy `<sha>` niesie klucz (jak `ships_ready_route`), brak klucza = wynik obrazu; albo reinstal przed verify. |
| OB-464 | `src/core/demo/sample.ts` `catch` wokół `readFileSync`/`composeDemoSampleMail` (bez `e` w `done()`) | identity-lost | low | `demo_sample=refused reason=file\|compose` jest teraz liczone w `faults=`, ale bez ` \| Name CODE`: `ENOENT`/`EACCES`/`EISDIR` wyglądają tak samo. | Przekazać `e` w obu gałęziach. |
| OB-465 | `mode_check` `case "$PORTAL_DEMO_DB"` (alarmuje `busy`, `other`) vs `prod-verify.sh` `chat_class` (`busy` zewnętrzne); `CHECK_SENTENCE["demo-db"]` | noise | low | `demo-prune` lub zapis drzwi o 09:15 → mail „magazyn jest nieczytelny … nie działają”. Spójne z M-3, niespójne z prod-verify. | `busy` ciche w kontroli dla sklepów opcjonalnych albo zdanie dla `busy`. |
| OB-466 | `src/core/demo/door.ts` `handleDemoRequest` → `demo_request=unavailable reason=store\|config` (503) | coverage-gap | low | Odesłany odwiedzający (sklep zajęty, zły `portal.env`) nie liczy się w `door_failed=` ani `fault`; `ready=no` łapie tylko konfigurację, bez wskazania drzwi demo. Odwiedzający widzi błąd, więc nic nie ginie po cichu. | `reason=config` w `fault`; `reason=store` w `doorFailed` albo w `STATE_WORDS` z uzasadnieniem. |

## 6. Zalecana kolejność poprawek

1. **OB-453 + OB-456** — jedna edycja `check_alerts`: powód i liczby na linii `run:`, otwarte słowo wyniku z alarmem
   `newsletter-check-unparsed` (razem z OB-440 i OB-435, ten sam kod).
2. **OB-451** — kontrola po wszystkich wydaniach z oknem 36 h; jedyna ścieżka cichej utraty listy po #166.
3. **OB-452 + OB-459** — polecenie rozstrzygnięcia `started` i `--no-list`; poprawione zdania.
4. **OB-454 + OB-455 przed `PORTAL_DEMO=1`** — kod w `withDemoRead`, `DB_TOO_OLD` jako stan.
5. **OB-457 + OB-458** — test wiązania ramion i test „każdy powód ma zdanie”.
6. Pozostałe low przy okazji.

Ograniczenia: zmiany wrappera/`ad-ops-root` wymagają reinstalu `deploy/`; nowe słowa bez adresów i tokenów; migracja
`editions.db` odrzucona w #166 z powodu `DB_TOO_NEW` przy wycofaniu.

## 7. Zmiany od ostatniego audytu

Stany ustaleń z 2026-12-05 są w raporcie weryfikacji `2026-12-06_verify-manual-send-and-list-demo-account.md`
(OB-433, OB-434, OB-436, OB-437 fixed; OB-443, OB-401 changed; reszta still open). Nowe powiązania: OB-453 to siostra
OB-440; OB-456 rozszerza OB-435; OB-461 dokłada fałszywy negatyw do rodziny OB-414; konsekwencja OB-443 (czas
potwierdzenia pokazywany jako czas doręczenia w `src/core/status/dashboard.ts` i `check-sent`) — nie osobne ustalenie.

## 8. Metoda i ograniczenia

- **Agenci:** trzech audytorów tylko do odczytu (potwierdzenie → lista → kontrola; sklep demo; przekrojowa instalacja
  diffu `f185e03..1ab0cab`). Pominięto pozycje z `follow-ups/review-fixes.md` zarchiwizowanej zmiany i ustalenia OB-435–OB-450.
- **Sprawdzone ręcznie:** `editions.ts` `latestSent` (`ORDER BY label DESC LIMIT 1`) i jego użycie w `deliver.ts` w. 50
  i `check.ts`; `check_alerts` (tylko `BASH_REMATCH[2]`); `demo.ts` `withDemoRead` (brak `code`); `ai-digest-run.sh`
  `portal_ready` domyślne `*) PORTAL_USAGE_DB`; `readiness-names.test.ts` (`NAMES`, `armOf`); `run-record-run.ts`
  `MAX_REASONS = 16` i `record_run` bez limitu; `CHECK_SENTENCE` bez `*-lost`. Wszystkie potwierdzone.
- **Obniżone przy syntezie:** OB-451 z „medium-high” audytora do medium (wymaga niepewnej wysyłki, późnego potwierdzenia
  i zignorowania wskazówki `list:`); „uncertain” drzwi demo (audytor uznał za poprawne) — nie ustalenie.
- **Nie udowodniono:** brak sond runtime; czy `readOnlyHandle` dla `DB_TOO_OLD` daje `unavailable` w propsach (OB-455,
  wywnioskowane z kodu, nie odtworzone); pierwszy prawdziwy `newsletter_check=partial`, `demo-db`, `demo-lost` na
  produkcji jeszcze nie wystąpił; drzwi demo zamknięte.

## Autonomous decisions

- **Obszary:** z argumentów kroku, bez pytania (rotacja pominięta — prompt kroku je narzuca).
- **Dowód w runtime:** nie (prompt kroku: static).
- **Brak high:** każda nowa cicha ścieżka wymaga rzadkiego splotu (niepewna wysyłka + późne potwierdzenie + nowsze wydanie)
  albo dotyczy zamkniętych drzwi demo. Zmieniłoby się, gdyby niepewne wysyłki stały się częste albo właściciel otworzył
  drzwi bez OB-454/OB-455.
- **Konsekwencja OB-443 w panelu i `check-sent`** dołączona do OB-443, nie jako nowe id.

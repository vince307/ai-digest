---
type: observability-audit
date: 2026-12-05 00:55
mode: audit
commit: f185e038
branch: docs/observability-audit-2026-12-04-audit-batch
dirty_tree: false
areas: [manual-send-and-list, demo-account]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line with faults/door_failed/origin_mismatch, engine and wrapper `run:` lines → journald, OnFailure= → notify-failure mail, 09:15 check with CHECK_SENTENCE, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-05_verify-newsletter-delivery-list-run-one-click-unsubscribe.md
findings: { critical: 0, high: 1, medium: 6, low: 11 }
---

# Audyt po runie 2026-12-04-audit-batch: ręczna wysyłka wydania i lista, konto demo (2026-12-05)

Obszary z argumentów kroku: (1) ręczna wysyłka wydania i lista — `newsletter check` o 09:15, `send --confirm`, przebieg
listy (`db=`, `dead=`, linia `detail`), `portal_url` w kontroli (PR #163); (2) konto demo — publiczne drzwi
`/api/demo/request` z linkiem mailem, sesja demo i widoki tylko do odczytu z redakcją, próbka wydania, kontakty demo
właściciela i `demo-prune` (PR #164). Zakres: kod `3562af8..f185e038` i ścieżki, które woła. Tryb statyczny. Nowe id
OB-433–OB-450 (najwyższe wcześniej użyte: OB-432). Drzwi demo są w produkcji **zamknięte** (`PORTAL_DEMO` nieustawione),
więc ustalenia demo działają dopiero po ich otwarciu przez właściciela.

## 1. TL;DR

- **Brak critical. Jeden high (OB-433):** po `send --confirm` (albo spóźnionym ręcznym `send`) nikt nie startuje listy, a
  okno 36 h liczy się od *startu* wysyłki (`runConfirm` cofa `sent_at` do `send_started_at`). Potwierdzenie po upływie okna
  daje w liście i w kontroli `skipped reason=stale` z kodem 0 — subskrybenci nie dostają wydania, nikt się o tym nie dowiaduje.
- **Strażnik listy sprawdza „czy coś się stało”, a nie „czy się skończyło” (OB-434):** `newsletter check` zwraca `ok` przy
  jednym wierszu dostawy; przerwany przebieg 07:30 daje jeden mail i potem codzienne `ok`.
- **Słowa „nie wiem” nie mają wieku (OB-435, OB-442):** `newsletter_check=unknown|busy|unavailable` (także crash i timeout
  kroku) i `portal_url=unknown` nigdy nie alarmują i nie eskalują — strażnik może być martwy tygodniami.
- **Nowy sklep `demo.db` nie wszedł do trójki status/kontrola/verify (OB-436),** a jego odczyty po stronie właściciela nie
  logują błędu; zgubiony link demo nie jest liczony w `door_failed=` jak tester i wypis (OB-437).
- **Kontrola drukuje linię powodów dopiero na końcu (OB-438):** zabicie jednostki przez `TimeoutStartSec` gubi wszystkie
  zebrane powody; mail ma tylko ogólny wstęp.
- **Co działa dobrze:** EREy wrappera zgadzają się dosłownie z liniami silnika (`NEWSLETTER_*_ERE`, `NEWSLETTER_CHECK_ERE`);
  `demo-prune` mapuje się na doradczy powód, nie `-exit<rc>`; żadna linia demo nie niesie adresu ani tokenu; słowa demo
  są w `cmd_runs` i w ERE `fault`; `originMismatch` liczy `demo_request`.

## 2. Model przechwytywania

- **Brak trackera.** Portal: `portalLog` stałe słowa `portal: <word>=…[ | Name CODE]` → journald; `request_error` z
  `src/instrumentation.ts` i `src/core/portal/process-handlers.ts`; błędy klienta przez `/api/client-error`
  (`caller=owner|anon|demo`). Dzienny krok `portal_errors_line` (`deploy/systemd/ai-digest-run.sh` w. 939–973) liczy EREy
  `PORTAL_ERROR_EREs` (`deploy/engine-line-fixtures.ts` w. 98–106) → doradczy `portal-errors` (mail).
- **Silnik:** linie CLI przechwytywane przez `step` wrappera (`2>&1` do `OUT_FILE`) i przepisywane do `run: mode=<m> …`;
  tylko linie `run:` i wybrane słowa portalu widać w `ssh ad-ops runs` (`deploy/ops/ad-ops-root` `cmd_runs`, w. 522–544).
- **Ludzie:** kod ≠ 0 → `OnFailure=` → `notify-failure` (`src/core/run-notify-failure.ts` `INTRO`, `FRIDAY_SENTENCE`,
  `CHECK_SENTENCE`, `ADVISORY_SENTENCE`); kontrola 09:15 `mode_check` kończy się `run: mode=check alert=… reasons=…`
  (w. ~1919) i mailem „Powody:”; `ssh ad-ops status` (klucze `portal_*_db=`), `scripts/prod-verify.sh`.
- **Nowe w #163:** krok kontroli `newsletter-check` (`check_alerts` w. 759–772; WORST zapisany/przywrócony, tylko `missing`
  → `check_fail newsletter-missing`), `portal_url_line` (w. 1490–1576; tylko `mismatch` alarmuje), `run: mode=newsletter
  detail` (w. 1109–1113), `send --confirm` (`src/core/run-send.ts` `runConfirm`, tylko stdout).
- **Nowe w #164:** drzwi `src/core/demo/door.ts` `handleDemoRequest` (202 przed wysyłką w `after()`), sklep
  `src/core/db/demo.ts` (`withDemoRead` przez `withReadPass` z `src/core/db/read-only.ts`), logowanie demo w
  `src/core/portal/login.ts` (`demoFailed`), próbka `src/core/demo/sample.ts`, readiness `demo_db=`/`demo=`
  (`src/core/portal/readiness.ts` w. 169, 185), krok dzienny `demo-prune` (doradczy).

**Założenia (poza repozytorium):** journald i `OnFailure=` działają; `deploy/` przeinstalowany po `f185e03` (run-log:
reinstall, verify exit 0); `portal.env` kompletny; brak limitów zapytań przed portalem w Caddy (nie czytano `deploy/caddy/`
pod tym kątem).

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Dziennik | Alarm |
|---|---|---|
| Niepewna wysyłka potwierdzona `send --confirm` po > 36 h od startu | stdout operatora; lista: `skipped reason=stale` | **nigdy** (OB-433) |
| Lista 07:30 przerwana po części adresów | `stopped=…`/`uncertain=` | jeden mail `OnFailure=`; potem kontrola `ok` codziennie (OB-434) |
| `newsletter check` rzuca / timeout / `newsletter-sends.db` uszkodzony | `run: mode=check newsletter_check=unknown\|unavailable` | **nigdy**, bez stempla wieku (OB-435) |
| `demo.db` uszkodzony / za nowy / utracony | readiness `demo_db=<w>`; widoki właściciela „Niedostępne” bez linii | **nigdy** w kontroli, status, verify (OB-436) |
| SMTP linku demo zawodzi po 202 | `demo_request=failed stage=… \| Name CODE` | tylko przy `faults>=3`/dobę (OB-437) |
| Jednostka kontroli zabita po 13 min | `wrapper error (exit 143)` (prawdopodobnie) | mail bez „Powody:” (OB-438) |
| Globalny limit demo wyczerpany skryptem | `demo_request=capped reason=global` | **nigdy** (OB-439) |

## 4. Systemowe przyczyny źródłowe

1. **Strażnicy mierzą „czy”, nie „ile i kiedy”.** `src/core/newsletter/check.ts` (w. 46: okno od `sentAt`; w. 69: tylko
   `rows === 0`) i `run-send.ts` `runConfirm` (`editions.markSent(label, new Date(at))`, `at = sendStartedAt`): naprawa
   ręczna dzieje się później niż okno, a częściowa dostawa wygląda jak pełna. Wyjaśnia OB-433, OB-434, OB-443.
2. **Słowa stanu bez eskalacji.** `check_alerts` (w. 762: domyślne `unknown`), `portal_url_line` (`unknown cause=…`),
   `withReadPass` (`read-only.ts` w. 136–143: sklasyfikowany błąd → `unavailable` bez linii), krok `demo-prune` (ten sam
   powód dla „obraz starszy” i „sklep uszkodzony”). Tylko `portal-errors-unknown-since` i `settings-store-since` mają
   stempel wieku; wzorca nie użyto ponownie. Wyjaśnia OB-435, OB-436 (część), OB-442, OB-448.
3. **Nowy sklep i nowe drzwi podłącza się ręcznie w kilku miejscach, a żaden test nie wylicza brakujących.**
   `readiness.ts` `optionalStoreLines` vs parser wrappera (w. 1630), linia kontroli (w. 1463), `ad-ops-root` `cmd_status`
   (kończy się na `portal_editions_db`), `prod-verify.sh`; ERE `doorFailed` (w. 102) wymienia drzwi z ręki.
   `deploy/readiness-fixtures.ts` w. 336 zamraża `demo_db=SQLITE_CORRUPT` → `checkReasons: []`. Wyjaśnia OB-436, OB-437.
4. **Linia podsumowania kontroli tylko na końcu; wywołania `docker rm -f` bez limitu czasu.** `ai-digest-run.sh` w. 473,
   496, ~1919. Wyjaśnia OB-438.
5. **Przepisanie do `run:` gubi tożsamość błędu.** `check_alerts` w. 769 zostawia tylko `busy|unavailable`;
   `NEWSLETTER_STORE` (w. 541) gubi ` | Name CODE`; `NEWSLETTER_OUTCOME` gubi `edition=`. Wyjaśnia OB-440, OB-441.

## 5. Ustalenia

### Ręczna wysyłka wydania i lista

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-433 | `src/core/run-send.ts` `runConfirm` (`mirror.sent(week, new Date(at)…)`, `editions.markSent(label, new Date(at))`); `src/core/newsletter/check.ts` w. 46 (`LIST_STALE_MS`); `src/core/newsletter/deliver.ts` `LIST_STALE_MS`; `run-notify-failure.ts` `FRIDAY_SENTENCE["edition-uncertain"]` | coverage-gap | **high** | Lista startowana przez piątkowy/wtorkowy przebieg po niepewnej wysyłce widzi poprzednie wydanie (`stale`, kod 0). Gdy właściciel potwierdzi wysyłkę po 36 h od startu (np. piątek 06:00 → sobota po 09:15), `sent_at` jest cofnięty do startu: kontrola mówi `skipped reason=stale`, ręczny start listy też `stale` z kodem 0. Subskrybenci po cichu nie dostają wydania. Zdanie `edition-uncertain` nie mówi „potem uruchom listę” (w przeciwieństwie do `send-error`/`send-not-built`). | Zapisać osobny czas potwierdzenia i liczyć okno listy od niego (albo `newsletter send <label>`); dopisać „potem uruchom listę” do zdania `edition-uncertain`. |
| OB-434 | `src/core/newsletter/check.ts` w. 65–73 (`rows === 0` jedynym testem); `src/core/db/newsletter-sends.ts` `deliveryRowCount` (liczy też `started`, `rejected`); `run-notify-failure.ts` `INTRO["ai-digest-newsletter.service"]` | flattened-response | medium | Przebieg 07:30 przerwany po części adresów (`stopped=conn\|throttle\|deadline`, `uncertain>0`, crash) daje jeden mail, którego wstęp obiecuje „ponowienie 07:30” — po 07:30 żadnego nie ma. Od następnego dnia kontrola mówi `ok`; wiersze `started` nie są nigdy rozstrzygnięte. | Porównywać `sent+rejected` z `confirmed`, `result=partial` (alarm) przy `left>0` lub wierszach `started`; wstęp warunkowy. |
| OB-435 | `deploy/systemd/ai-digest-run.sh` `check_alerts` w. 759–772, krok w. 1886–1890; `newsletter-sends.ts` `head: "newsletter_sends_db=error"` | swallowed | medium | `newsletter_check=unknown` obejmuje rzut w `runCheck` (exit 2 bez linii sklepu), timeout (rc 124) i nierozpoznaną linię; `busy\|unavailable\|predates` też nie alarmują. Brak stempla wieku. `newsletter-sends.db` nie ma żadnej innej powierzchni zdrowia (readiness, status, verify). Martwy strażnik OB-426 wyłącza siatkę `missing` bez sygnału. | Rozdzielić `timeout`/`error` od `unknown`; stempel `newsletter-check-unknown-since` alarmujący po 48 h; `newsletter_sends_db=` w readiness i status. |
| OB-438 | `ai-digest-run.sh` `mode_check` (linia `alert=` ~w. 1919 po wszystkich krokach), `docker rm -f` w. 473, 496 bez `timeout` | missing-context | medium | Gdy jednostka kontroli przekroczy `TimeoutStartSec=13min` (np. zawieszony dockerd), wszystkie zebrane powody (`portal`, `portal-url`, `*-db`) przepadają; mail `OnFailure=` ma tylko ogólny wstęp bez „Powody:”, brak zapisu przebiegu. Ścieżka alarmu sama idzie przez dockera. | Drukować pośrednią linię powodów przed krokami dockerowymi (czytaną przez notify) albo przesunąć kroki; `timeout 10` na `docker rm -f`. |
| OB-440 | `ai-digest-run.sh` w. 769 (`check_alerts` gubi `db=` i kod), w. 541 (`NEWSLETTER_STORE` gubi ` \| Name CODE`), `NEWSLETTER_OUTCOME` gubi `edition=` | identity-lost | low | Z `ssh ad-ops runs` `newsletter_check=unavailable` nie mówi, który z trzech sklepów i jaki kod; pełna linia tylko w surowym dzienniku. | Przenieść `db=<w>` i oczyszczony `code=<UPPER>` do obu linii `run:`. |
| OB-441 | `deliver.ts` w. 125–131 (`stopped = smtpStage(e) === "auth" ? "auth" : "conn"`, bez `smtp=` i Name CODE); `ai-digest-run.sh` `step check-mail` (tylko transport `secrets.env`) | flattened-response | low | TLS, DNS, odmowa powitania 5xx — wszystko `stopped=conn` bez kodu. Transport `portal.env` listy nie jest nigdy sprawdzany zawczasu. | `stage=<w> \| Name CODE` przy porażce `verify()`; opcjonalnie `check-mail` z `portal.env` w dni listy. |
| OB-442 | `ai-digest-run.sh` `portal_url_line` w. 1494–1576 | coverage-gap | low | `ok` porównuje pliki na dysku z env kontenera, nie z załadowaną konfiguracją Caddy (edycja bez reload → `ok`). Adres `http://`, wildcard, snippet `(name) {` jako pierwsza linia → `unknown cause=parse` na zawsze, bez wieku. `cause=exec` miesza nieaktywny portal, porażkę `docker exec` i nieparsowalny URL. | `cause=inactive` osobno; stempel wieku dla trwałego `unknown`; normalizator akceptuje `http://` i wildcard. |
| OB-443 | `run-send.ts` `runConfirm` (tylko stdout; `sent_at = send_started_at`) | identity-lost | low | Potwierdzone wydanie wygląda po fakcie jak normalnie dostarczone; nie wiadomo kiedy i czy potwierdzono. Ta sama ślepota zasila OB-433. | Kolumna `confirmed_at` w wierszu wydania i stała linia przez `logger -t ai-digest-run` (albo w komendzie runbooka). |
| OB-444 | `deliver.ts` w. 221–225 (`catch {}` wokół `store.deadCount`); `src/core/demo/sample.ts` w. 131–134, 141–144 (`catch {}` wokół `settleSample`) | swallowed | low | Nieudany odczyt `dead` = „0 martwych” (brak słowa). Nieudane rozliczenie próbki zostawia slot zajęty; następne kliknięcie widzi `capped reason=contact`, wyglądające na zwykły limit. | `dead=unknown`; `demo_db=error op=settle \| Name CODE` (liczone) w obu `catch`. |

### Konto demo

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-436 | `src/core/db/demo.ts` `withDemoRead` w. 82–90 przez `read-only.ts` `withReadPass` w. 136–143; `src/app/guests/guests-props.ts` w. 113; `src/app/dashboard/demo-tile.tsx` w. 16; brak `demo_db` w parserze wrappera (w. 1630), linii kontroli (w. 1463), `ad-ops-root` `cmd_status`, `prod-verify.sh`; `deploy/readiness-fixtures.ts` w. 336 | coverage-gap | medium | Uszkodzony, za nowy lub utracony `demo.db` (kontakty ze zgodą): „Kontakty demo” i kafel pokazują „Niedostępne” bez linii w dzienniku; kontrola zielona; utrata po odtworzeniu (sklep nie jest w kopii z decyzji) wraca jako `absent` = „0 kontaktów”. ERE `demo_db=unavailable` nie ma emitera. Widoczne dopiero, gdy gość trafi w ścieżkę zapisu. | Jak `newsletter_db`: `portal_demo_db=`, słowo w linii kontroli i powód `demo-db`, stempel `demo-configured`, grupa w `prod-verify`; logować `demo_db=<state>` w propsach właściciela; odwrócić oczekiwanie fixture dla nowego `deploy/`. |
| OB-437 | `src/core/demo/door.ts` `handleDemoRequest` w. 119–142 (202 przed wysyłką w `after()`); `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` w. 102 i kopia wrappera w. 969; `run-notify-failure.ts` `DOOR_FAILED_CLAUSE` | logged-not-captured | medium | Gość widzi „wysłano”, link nie dochodzi, a żądanie zużywa jego dzienny i globalny limit. `demo_request=failed` liczy się tylko w `faults=` (próg 3/dobę); drzwi testera o tym samym kształcie alarmują od 1. | Dodać `demo_request=failed` do `doorFailed` (fixture, wrapper, wiersz seam) i do `DOOR_FAILED_CLAUSE`; reinstal `deploy/`. |
| OB-439 | `door.ts` w. 106–114 (`capped reason=window\|global`); `sample.ts` w. 113, `db/demo.ts` w. 107, 166 | coverage-gap | medium | Skrypt z 10 adresami (Origin łatwo podrobić) wyczerpuje dzienny globalny limit linków; każdy prawdziwy zainteresowany widzi „Demo chwilowo pełne” przez dobę. Żadne pole dziennej linii nie liczy `capped`. | Informacyjne `demo_capped=` w linii dziennej i doradczy powód przy `reason=global`. |
| OB-445 | `sample.ts` w. 67, 81, 90, 101–106, 118 | missing-context | low | `demo_sample=failed reason=store` obejmuje brak roota, błąd `demo.db` i błąd `editions.db` (ten bez ogona); brak pliku wydania to `refused reason=file` bez nazwy błędu i bez licznika (follow-up #7 S-10 dotyczy liczenia, nie rozróżnienia sklepu). | `reason=store db=<demo\|editions\|root>` z kodem w ogonie. |
| OB-446 | `src/core/portal/login.ts` `demoFailed` w. 143–147 | noise | low | Zajęty `demo.db` (np. podczas `demo-prune`) loguje `demo_db=error op=session` przy każdym żądaniu gościa demo i podbija `faults=`; drzwi logują busy jako stan `demo_db=busy`. | `demo_db=busy op=<w>` dla kodów busy. |
| OB-447 | `src/core/portal/client-error.ts` w. 12; `PORTAL_ERROR_EREs.clientOwner`/`requestAnon`; `src/app/session.ts` w. 29–34, 72–79; `src/core/portal/caller.ts` w. 27–31 | logged-not-captured | low | Błędy klienta `caller=demo` (liście tylko dla demo: `ExampleChat`, `DemoSample`) nie liczą się nigdzie (decyzja planu); odmowy zapisu dla demo (redirect, 403) bez linii; podrobione ciasteczko `ai_digest_demo` przenosi `request_error` skanera z `anon` do liczonych. | Informacyjne `client_demo=`; jedna deduplikowana linia `role_refused caller=demo`; klasyfikować demo po udanym `sessionRole`. |
| OB-448 | `ai-digest-run.sh` w. 723–726 (`demo-prune`) + `run-demo` exit 2 | flattened-response | low | „Obraz sprzed `demo`” (po wycofaniu) i „`demo.db` uszkodzony” dają ten sam doradczy powód co dzień. | Rozpoznać tekst użycia starego obrazu (jak `NEWSLETTER_CHECK_PREDATES_ERE`): `demo_prune=predates\|store_fault`. |
| OB-449 | `src/core/db/demo.ts` w. 195–216 (`entries > 0`); `src/core/run-demo.ts` w. 42 | identity-lost | low | Kontakty, które poprosiły o link i nie weszły, są niewidoczne; właściciel nie porówna „poprosili” z „weszli” — jedyna liczba, która zdradziłaby zepsuty mail linku. | `pending=` w `demoCounts`, linii CLI i opcjonalnie karcie właściciela. |
| OB-450 | `src/app/landing/demo-entry.tsx` w. 22–29 (`.catch(() => undefined)`), ~w. 54; `door.ts` w. 58–61 (`refused reason=disabled`, `dedup:false`) | swallowed / noise | low | Po `PORTAL_DEMO=1` nieudany GET stanu chowa blok demo bez raportu klienta — nic nie dowodzi, że landing go pokazuje. Przy zamkniętych drzwiach każdy POST skanera to linia, która wypycha użyteczne z 20-liniowego ogona portalu w `ssh ad-ops runs`. | `reportClientError` raz na wczytanie; deduplikacja linii `disabled`; sonda `GET /api/demo/request` → `{"open":true}` gdy readiness `demo=enabled`. |

## 6. Zalecana kolejność poprawek

1. **OB-433 + OB-443** — czas potwierdzenia w wierszu wydania i okno listy od niego, jedno zdanie w `edition-uncertain`.
   Zamyka jedyną drogę, na której subskrybenci po cichu tracą wydanie.
2. **OB-436 + OB-437 przed otwarciem drzwi demo** — dopisanie `demo_db` do trójki status/kontrola/verify i `demo_request`
   do `doorFailed`; najlepiej z testem, który wylicza linie `*_db=` readiness i nazwy drzwi względem parserów (przyczyna 3).
3. **OB-435 + OB-442** — jeden mechanizm stempla „since” dla słów `unknown` kontroli (wzorzec `portal-errors-unknown-since`).
4. **OB-434** — `result=partial` w `newsletter check`.
5. **OB-438** — pośrednia linia powodów i `timeout` na `docker rm -f`.
6. Pozostałe low według okazji (OB-439 razem z OB-449 przed otwarciem demo).

Ograniczenia: każda zmiana wrappera/`ad-ops-root` wymaga reinstalu `deploy/`; nowe słowa bez adresów i tokenów.

## 7. Zmiany od ostatniego audytu

Obszary częściowo pokrywają się z raportem weryfikacji `2026-12-05_verify-newsletter-delivery-list-run-one-click-unsubscribe.md`
(ten sam commit). Stany z tamtego raportu:

| Wcześniejsze id | Stan | Dowód |
|---|---|---|
| OB-424 | changed | sygnał `dead=` w linii `detail`, bez alarmu z decyzji; odczyt `dead` sam bywa połykany (OB-444). |
| OB-426 | fixed (z zastrzeżeniem) | krok `newsletter-check` + `newsletter-missing`; luki: OB-433, OB-434, OB-435. |
| OB-427, OB-428 | fixed | linia `detail started=`, `store=… db=`; kod błędu gubiony w `run:` (OB-440). |
| OB-416 | fixed (z zastrzeżeniem) | `portal_url_line`; luki: OB-442. |
| OB-392 | fixed (z zastrzeżeniem) | `send --confirm`; brak śladu (OB-443) i wpływ na okno listy (OB-433). |
| OB-414, OB-401, OB-409, OB-410 | still open (odroczone) | `context/archive/2026-12-04-audit-batch-2026-12/follow-ups/review-fixes.md` §§ 1–4. |

## 8. Metoda i ograniczenia

- **Agenci:** trzech audytorów tylko do odczytu (ręczna wysyłka i lista; konto demo; przekrojowa instalacja w diffie
  `3562af8..f185e038`). Pominięto pozycje z `follow-ups/review-fixes.md` obu zarchiwizowanych zmian.
- **Sprawdzone ręcznie:** `check.ts` w. 36–75 (okno od `sentAt`, test `rows === 0`); `run-send.ts` `runConfirm`
  (`markSent(label, new Date(at))`, `at = sendStartedAt`); `engine-line-fixtures.ts` w. 98–106 (`doorFailed` bez
  `demo_request`, `fault` z `demo_db=unavailable`); `ad-ops-root` (słowa demo w `cmd_runs`, brak `portal_demo_db`);
  `prod-verify.sh` (brak `demo`); `check_alerts` w. 755–772 (domyślne `unknown`); `door.ts` w. 115–142; `sample.ts`
  w. 128–146 (`catch {}`). Wszystkie potwierdzone.
- **Obniżone przy syntezie:** demo „high” audytora (OB-436, OB-437) → medium, bo drzwi są w produkcji zamknięte, a
  `demo_request=failed` i `demo_db=error` są liczone w `faults=`.
- **Nie udowodniono:** brak sond runtime, prawdziwego SMTP i dziennika produkcji; zachowanie basha na SIGTERM przy
  `TimeoutStartSec` (czy pułapka EXIT drukuje `wrapper error`); czy `docker rm -f` faktycznie wisi przy zawieszonym dockerd;
  czy Caddy ogranicza zapytania do drzwi demo; rzeczywista ścieżka pliku witryny Caddy na serwerze (`portal_url` może
  czytać `unknown cause=site_file`); pierwszy wtorek/piątek z `newsletter_check=` na produkcji jeszcze nie minął.

## Autonomous decisions

- **Obszary:** z argumentów kroku, bez pytania. **Dowód w runtime:** nie (prompt kroku: static).
- **Waga OB-433 high, nie critical:** wymaga niepewnej wysyłki i potwierdzenia po 36 h — rzadkie, ale całkowicie ciche.
  Zmieniłoby się, gdyby właściciel uznał niepewne wysyłki za częste.
- **Demo obniżone do medium:** drzwi zamknięte (`PORTAL_DEMO` nieustawione). Wraca do high w dniu otwarcia drzwi, jeśli
  OB-436/OB-437 nie będą naprawione.
- **Pominięte jako już śledzone:** follow-upy S-10 #7, #8 i `.immediate()` (wiersz 1.5); follow-up audit-batch § 7
  (`--confirm` w trakcie wysyłki). Test równości `CHECK_SENTENCE` działa w jedną stronę z założenia — nie ustalenie.

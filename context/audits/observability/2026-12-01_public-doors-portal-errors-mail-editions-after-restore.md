---
type: observability-audit
date: 2026-12-01 23:45
mode: audit
commit: eb619b5
branch: docs/observability-audit-2026-12-01-audit-s09-fixes
dirty_tree: false
areas: [public-doors-origin-counting, portal-errors-line-and-alarm-mails, editions-after-restore]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault, door_failed and origin_mismatch EREs, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-01_verify-tester-request-form.md
findings: { critical: 0, high: 0, medium: 1, low: 3 }
---

# Audyt po runie 2026-12-01-audit-s09-fixes: drzwi publiczne, linia dzienna i maile alarmów, wydania po odtworzeniu (2026-12-01)

Obszary z argumentów kroku: (1) drzwi publiczne — prośba testera i zapis/potwierdzenie/wypis newslettera: obsługa
`Origin`, liczenie `door_failed=` i `origin_mismatch=`; (2) dzienna linia `portal_errors=` i maile alarmów
(`portal-errors`, `verdict-skew`, piątkowe `edition-orphaned`); (3) wydania po odtworzeniu kopii: reguła sieroty na
`sent_at` i powód kontroli `edition-orphaned`. Zakres: kod zmiany `audit-s09-fixes` (PR #149, `350d342..eb619b5`) i
ścieżki, które ten kod woła. Tryb statyczny. Nowe id OB-412–OB-415 (najwyższe użyte: OB-411). Stan wcześniejszych
ustaleń: raport weryfikacji z tego samego kroku (`2026-12-01_verify-tester-request-form.md`).

## 1. TL;DR

- **Brak critical i brak high.** Trzy obszary mają teraz sygnał tam, gdzie raport z 2026-11-30 go nie widział: zgubiona
  prośba testera i nieudany/zajęty wypis (`door_failed=`, próg 1), obcy `Origin` (`origin_mismatch=`, próg 1), utracony
  magazyn wydań po odtworzeniu (`orphanedEditions` na `sent_at`, powód kontroli `edition-orphaned`). ERE w fixtures i
  kopie we wrapperze są równe; słowa są stałe, bez wartości nagłówka i adresu.
- **`origin_mismatch=` liczy każdego klienta z obcym `Origin`, nie tylko błąd konfiguracji (OB-413, medium).** Próg 1 i
  kontrola `Origin` przed honeypotem sprawiają, że jeden skrypt z dowolnym `Origin` daje mail „porównaj
  `PORTAL_PUBLIC_URL`”, czyli fałszywy trop i zmęczenie tym samym powodem `portal-errors`, który niesie `door_failed=`.
- **Drzwi potwierdzenia i wypisu odrzucają obcy `Origin` bez przyczyny i bez licznika (OB-412, low).**
- **Reguła sieroty nie odróżnia „Piątek przepadł” od „oba wydania wyszły, tylko zapis zniknął” (OB-414, low), a mail
  kontroli podaje sam token `edition-orphaned` pod ogólnym wstępem (OB-415, low).**

## 2. Model przechwytywania

- **Drzwi publiczne:** `src/app/api/tester-request/route.ts` → `src/core/tester/door.ts` `handleTesterRequest`;
  `src/app/api/newsletter/{subscribe,confirm,unsubscribe}/route.ts` → `src/core/newsletter/door.ts` `handleSubscribe`,
  `handleDoor`. Bramka `src/core/portal/gate.ts` `newsletterOpen`, `testerRequestOpen`. Reguła `Origin`:
  `src/core/portal/public-form.ts` `originCause` (`ok|absent|null|mismatch`) i `originAllowed` (`required: true` dla
  zapisu i testera, `false` dla potwierdzenia i wypisu).
- **Dziennik:** `portalLog` (`src/core/portal/log.ts`) → stderr → journald (tag `ai-digest-portal`), stałe słowa, ogon
  tylko `Name CODE`; drzwi logują z `dedup: false`.
- **Alarm dzienny:** `deploy/systemd/ai-digest-run.sh` `portal_errors_line` (jeden `journalctl --since -24h`, 14 pól,
  `portal_count` wlicza `suppressed=`/`repeats=`), progi `PORTAL_*_MAX`, doradczy powód `portal-errors` → kod 2 →
  `OnFailure=` → `src/core/run-notify-failure.ts` (`ADVISORY_SENTENCE`, `portalErrorClauses` z ostatniej linii dziennej).
- **Wydania:** `src/core/digest/edition.ts` `orphanedEditions(week, rows, files, weekSentAt)` w `run-build-digest.ts`,
  `run-send.ts` `sendOne`, `run-check-sent.ts`; piątek/wtorek: `friday_alerts` (`FRIDAY_OUTCOME_EREs`,
  `FRIDAY_SENTENCE`); kontrola: `check_alerts` (`CHECK_ORPHANED_ERE`) → `check_fail edition-orphaned`.

**Założenia (poza repozytorium):** journald i `OnFailure=` działają; `deploy/` przeinstalowany po wdrożeniu `eb619b5`
(run-log: „deployed + reinstalled, verify 0”); Caddy serwuje portal pod jedną domeną równą `PORTAL_PUBLIC_URL`.

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Journald | Alarm |
|---|---|---|
| `PORTAL_PUBLIC_URL` ≠ publiczny origin, formularz zapisu/testera | `…=refused reason=origin cause=mismatch` | `origin_mismatch=` ≥ 1 → `portal-errors` + zdanie O |
| Skrypt z obcym `Origin` na tych samych drzwiach | to samo słowo | to samo, z tym samym zdaniem (OB-413) |
| Ten sam rozjazd na potwierdzeniu/wypisie (link z maila na inny host) | `newsletter_<kind>=refused reason=origin` | **nigdy** (OB-412) |
| Zgubiona prośba testera, wypis `failed`/`busy` | `tester_request=failed\|uncertain`, `newsletter_unsubscribe=failed\|busy` | `door_failed=` ≥ 1 → zdanie D |
| Odtworzenie kopii po wysłanym wtorku, przed piątkiem | `build-digest:`/`send:` `… by=week orphaned=1` | piątek `edition-orphaned` (zdanie poprawne) |
| Odtworzenie po wysłanym piątku | `check: … sent at <wt> by=week orphaned=1` | kontrola `edition-orphaned` do 6 razy (sob.–czw.), zdanie piątkowe nieprawdziwe (OB-414) |
| Odtworzenie w tygodniu bez wysłanego wtorku | nic | **nigdy** (historia wydań znika; OB-401 nadal otwarte) |

## 4. Systemowe przyczyny źródłowe

1. **Jedno słowo dla dwóch przyczyn o różnej wadze.** `cause=mismatch` łączy błąd naszej konfiguracji i dowolnego
   klienta spoza przeglądarki, a `sent_at` w pn–czw łączy „piątek przepadł” i „zapis przepadł po obu wysyłkach”. Licznik
   z progiem 1 dziedziczy szum gorszej z nich. Wyjaśnia: OB-413, OB-414.
2. **Nowe liczniki objęły tylko część drzwi.** `originCause` jest używane w dwóch z czterech wywołań `originAllowed`;
   `handleDoor` loguje `refused` bez przyczyny. Wyjaśnia: OB-412.
3. **Mail kontroli nie ma zdań per powód.** `run-notify-failure.ts` dla `ai-digest-check.service` dopisuje tylko
   „Powody: <tokeny>.”; zdania istnieją tylko dla trybu dziennego (`ADVISORY_SENTENCE`) i piątku (`FRIDAY_SENTENCE`).
   Wyjaśnia: OB-415.

## 5. Ustalenia

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-412 | `src/core/newsletter/door.ts` `handleDoor` (`originAllowed(…, { required: false })` → `doorLog(kind, "refused", "origin")`); `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.originMismatch` (tylko `newsletter_signup\|tester_request`) | coverage-gap | low | Gdy link z maila prowadzi na host inny niż ten, który przeglądarka podaje w `Origin` (zmiana domeny między wysyłką a kliknięciem, proxy, `www`), kliknięcie „Wypisz” lub „Potwierdź” kończy się 403 i stroną błędu. Linia `newsletter_unsubscribe=refused reason=origin` nie ma przyczyny i nie wchodzi ani do `origin_mismatch=`, ani do `door_failed=`, choć to niedotrzymane prawo wypisu, które `door_failed=` miało łapać. | `cause=${originCause(…)}` także w `handleDoor` i `newsletter_(confirm\|unsubscribe)=refused reason=origin cause=mismatch` w `originMismatch` (fixtures, wrapper, szew). |
| OB-413 | `src/core/tester/door.ts` `handleTesterRequest` i `src/core/newsletter/door.ts` `handleSubscribe` (kontrola `Origin` przed `honeypotFilled`); `public-form.ts` `originCause` (`mismatch` = każdy obecny, inny nagłówek); wrapper `PORTAL_ORIGIN_MISMATCH_MAX=1`; `run-notify-failure.ts` `ORIGIN_MISMATCH_CLAUSE` | noise | medium | Dowolny klient spoza przeglądarki (skaner, skrypt kopiujący żądanie z innej strony, narzędzie testowe) z nagłówkiem `Origin` innym niż portal daje jedną linię `cause=mismatch`, a ta jedna linia daje rano mail „ostrzeżenie: portal-errors” ze zdaniem „porównaj `PORTAL_PUBLIC_URL` w portal.env”. Konfiguracja jest dobra, więc właściciel szuka błędu, którego nie ma. Kilka takich poranków uczy ignorować powód `portal-errors`, który od tej zmiany niesie też `door_failed=` (zgubiona prośba testera, nieudany wypis). Prawdziwy rozjazd daje dziesiątki linii z wielu żądań; bot daje jedną lub kilka. | Rozróżnić konfigurację od szumu: próg wyższy niż 1 albo liczenie dopiero przy co najmniej N `mismatch` na dobę bez żadnego `accepted`; ewentualnie kontrola `Origin` po honeypocie, tak by boty wypełniające `website` dawały `reason=bot`. Zdanie O z „może to być skrypt” przy małej liczbie. |
| OB-414 | `src/core/digest/edition.ts` `orphanedEditions` (`ORPHAN_WEEKDAYS` pn–czw, `sent_at` w tym samym tygodniu ISO); `src/core/db/digests.ts` `createWeekMirror` (piątek nie nadpisuje `sent_at` wtorku); `run-check-sent.ts`; `run-notify-failure.ts` `FRIDAY_SENTENCE["edition-orphaned"]` | missing-context | low | Odtworzenie kopii w sobotę–niedzielę po tygodniu, w którym wyszły oba wydania, zostawia `sent_at` z wtorku i brak wierszy wydań. `check-sent` drukuje `by=week orphaned=1` i kończy się 1, kontrola alarmuje `edition-orphaned` w sobotę, niedzielę i w pn–czw (`--previous`), czyli do sześciu maili kontroli o tygodniu, który dotarł w całości. Gdyby to samo wyszło w piątkowym przebiegu (ręczny `build-digest` po odtworzeniu), zdanie mówi „wydanie piątkowe nie zostanie zbudowane”, co wtedy nie jest prawdą. Odwrotny przypadek (ręczne ponowienie wtorku przesuwa `sent_at`) zmiana sama zapisała jako follow-up 4. Martwa gałąź: `check_previous` `elif CHECK_ORPHANED == yes` (`previous=orphaned`) nie wykona się, bo sierota zawsze ma kod 1. | Odróżnić w linii, czy piątek tego tygodnia jest jeszcze przed nami (`by=week orphaned=<n> friday=<pending\|past>`), i nie alarmować kontrolą dla tygodnia minionego, albo jednorazowy stempel „po odtworzeniu” wyciszający powód; zdanie piątkowe zależne od tego słowa. |
| OB-415 | `src/core/run-notify-failure.ts` gałąź `ai-digest-check.service` (`INTRO["ai-digest-check.service"]` + „Powody: <tokeny>.”) | missing-context | low | Mail kontroli po odtworzeniu ma wstęp „wydanie digestu nie wyszło, brak udanego codziennego runu…” i „Powody: edition-orphaned.” Zdanie wyjaśniające (magazyn wydań zniknął, sprawdź skrzynkę, runbook § 7) istnieje w `FRIDAY_SENTENCE`, ale gałąź kontroli go nie używa, więc właściciel musi znać token albo czytać runbook. To samo dotyczy innych tokenów kontroli. | W gałęzi kontroli dopisywać zdania dla znanych tokenów (co najmniej `edition-orphaned` z `FRIDAY_SENTENCE`), jak tryb dzienny i piątkowy. |

## 6. Zalecana kolejność poprawek

1. **OB-413:** przed tym, jak powód `portal-errors` straci wiarygodność; zmiana progu lub reguły w wrapperze, fixtures i
   zdaniu O. Przy okazji OB-412 (ten sam ERE i ten sam helper).
2. **OB-415:** jedna gałąź w `run-notify-failure.ts`, zdania już istnieją.
3. **OB-414:** razem z follow-upem 4 zmiany (sygnał wydania, który przeżywa ponowienie i odróżnia miniony piątek).

## 7. Zmiany od ostatniego audytu

Stan OB-407–OB-411 i starszych ustaleń objętych zmianą (OB-386, OB-389, OB-391, OB-396, OB-402, OB-404) jest w raporcie
weryfikacji z tego samego kroku: OB-407, OB-408, OB-411 i wszystkie starsze objęte — `fixed`; OB-409, OB-410 —
`still open` (decyzja właściciela H-253). Związki z nowymi: OB-412 i OB-413 dotyczą nowego licznika z OB-408; OB-414
dotyczy nowej reguły z OB-389. Nadal otwarte i istotne dla obszaru 3: OB-401 (brak stempla `editions-configured`, więc
utrata `editions.db` w tygodniu bez wysłanego wtorku nie daje żadnego sygnału) — `not re-checked` w kodzie, plik bez
zmian w `350d342..eb619b5`. OB-392 (niepewne wydanie listowane w nieskończoność) i OB-403 (zdanie
`edition-uncertain`, przyjęte przez właściciela) bez zmian.

## 8. Metoda i ograniczenia

- **Metoda:** pełny diff kodu zmiany (`git diff 350d342..eb619b5 -- src deploy`), odczyt wszystkich wywołań
  `originAllowed`/`originCause` (cztery), kolejności kroków w `handleTesterRequest` i `handleSubscribe`, `handleDoor`
  (`doorLog`), `portal_errors_line` i `check_alerts`/`mode_check`/`check_previous` we wrapperze, `portalErrorClauses` i
  gałęzi intro w `runNotifyFailure`, trzech wołających `orphanedEditions` i ich obsługi niedostępnego `editions.db`.
- **Sprawdzone ręcznie:** równość nowych ERE (`doorFailed`, `originMismatch`, `CHECK_ORPHANED_ERE`) z kopiami we
  wrapperze; `check-sent` przy `editions.db` zajętym lub nieczytelnym kończy się 2, nie fałszywą sierotą
  (`withEditionsRead`, `read.state !== "none"`); `run-send` przy braku pliku `editions.db` przekazuje pustą listę, więc
  sierota po odtworzeniu jest widoczna także w `send`; linia dzienna czternastu pól mieści się w limicie 330 znaków
  `ssh ad-ops runs`.
- **Pozytywnie sprawdzone:** `originCause` nie loguje wartości nagłówka; `cause=absent|null` poza licznikiem;
  `portalErrorClauses` czyta tylko linię dzienną tego wywołania (pomija `portal_errors=unknown`); zdanie `verdict-skew`
  wskazuje „⭐ Wybór automatyczny”.
- **Czego nie udowodniono:** brak sond w runtime; nie czytano dziennika produkcji (ile linii `refused reason=origin`
  bez przyczyny było przed zmianą, czyli jak głośny będzie OB-413); nie odtworzono kopii, by zobaczyć linie sieroty; nie
  wysłano maili ostrzeżenia ani kontroli z nowymi zdaniami; nie sprawdzono, czy Caddy podaje inny host niż
  `PORTAL_PUBLIC_URL` (OB-412).
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** z argumentów kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Zmieniłoby się na życzenie
  właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono (prompt kroku: static, bez `--runtime`). Zmieniłoby się przy `--runtime`.
- **Bez podagentów (Krok 3):** kod zmiany to kilkanaście krótkich hunków w znanych plikach; jeden czytelnik wystarczył,
  przekrojowe miejsca (ERE, wrapper, notify) sprawdzono bezpośrednio. Zmieniłoby się przy szerszym zakresie.
- **OB-413 medium, nie high:** to szum, nie utrata sygnału; prawdziwy rozjazd nadal alarmuje. Zmieniłoby się, gdyby
  dziennik produkcji pokazał codzienne `cause=mismatch` od skanerów.
- **OB-414 low:** alarm nadmiarowy po świadomym odtworzeniu, które właściciel sam robi i zna. Zmieniłoby się, gdyby
  odtworzenie było automatyczne.
- **Numeracja:** OB-412–OB-415 bez luk.

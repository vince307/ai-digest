---
type: observability-audit
date: 2026-12-02 17:05
mode: audit
commit: eb7a678
branch: docs/observability-audit-2026-12-02-origin-mismatch-threshold
dirty_tree: false
areas: [public-doors-origin-order, origin-mismatch-threshold-and-clause-o, check-mail-edition-orphaned]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault, door_failed and origin_mismatch EREs, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-02_verify-public-doors-portal-errors-mail-editions-after-restore.md
findings: { critical: 0, high: 0, medium: 1, low: 2 }
---

# Audyt po runie 2026-12-02-origin-mismatch-threshold: kolejność drzwi, próg `origin_mismatch=`, mail kontroli `edition-orphaned` (2026-12-02)

Obszary z argumentów kroku: (1) drzwi publiczne — kolejność honeypot → `Origin` w zapisie na newsletter i prośbie
testera, słowo `cause=` na potwierdzeniu/wypisie; (2) dzienny licznik `origin_mismatch=` (próg 3, cztery drzwi) i
klauzula O w mailu ostrzeżenia; (3) mail kontroli z powodem `edition-orphaned`. Zakres: kod zmiany
`origin-mismatch-threshold` (PR #152, `2a01213..eb7a678`) i ścieżki, które ten kod woła. Tryb statyczny. Nowe id
OB-416–OB-418 (najwyższe użyte: OB-415). Stan wcześniejszych ustaleń: raport weryfikacji z tego samego kroku
(`2026-12-02_verify-public-doors-portal-errors-mail-editions-after-restore.md`).

## 1. TL;DR

- **Brak critical i brak high.** Zmiana zrobiła to, co obiecała: bot z pułapką nie wchodzi do licznika, pojedynczy
  skrypt nie budzi właściciela, mail kontroli ma zdanie dla `edition-orphaned`. ERE w fixtures i kopia we wrapperze są
  równe, stała progu w `run-notify-failure.ts` jest związana testem z wrapperem.
- **Próg 3 na dobę ucisza też prawdziwy błąd konfiguracji przy małym ruchu (OB-416, medium).** Rozjazd
  `PORTAL_PUBLIC_URL` odrzuca 403 każdego odwiedzającego, ale przy 1–2 próbach na dobę licznik nigdy nie dojdzie do 3,
  a innego sygnału („zero przyjętych zapisów”) nie ma (OB-410 otwarte). Świadoma cena decyzji H-301.
- **Zdanie `edition-orphaned` w mailu kontroli opisuje sytuację piątkową, której w kontekście kontroli prawie nigdy nie
  ma (OB-417, low).**
- **Licznik na potwierdzeniu i wypisie mierzy klientów spoza przeglądarki, nie przeglądarki (OB-418, low).**

## 2. Model przechwytywania

- **Drzwi wymagające `Origin`:** `src/core/tester/door.ts` `handleTesterRequest`, `src/core/newsletter/door.ts`
  `handleSubscribe`; kolejność: type, size, body, config, `honeypotFilled` (→ `reason=bot`, 202), `originAllowed(…,
  { required: true })` (→ `reason=origin cause=<absent|null|mismatch>`, 403), consent, adres… Przeglądarka wysyła
  prawdziwy `Origin` przy `fetch()` POST, więc `mismatch` to albo rozjazd konfiguracji, albo klient spoza przeglądarki.
- **Drzwi z linku w mailu:** `handleDoor` (`required: false`), strony `GET /newsletter/confirm|unsubscribe` dostają z
  `src/proxy.ts` `Referrer-Policy: no-referrer`, pod którą natywny POST formularza niesie `Origin: null` (przechodzi).
  `doorLog` → `newsletter_<kind>=refused reason=origin cause=mismatch`.
- **Dziennik → alarm:** `portalLog` (`dedup: false` na drzwiach) → journald → `deploy/systemd/ai-digest-run.sh`
  `portal_errors_line` (`origin_mismatch="$(portal_count …)"`, `PORTAL_ORIGIN_MISMATCH_MAX=3`) → doradczy powód
  `portal-errors`, kod 2 → `OnFailure=` → `src/core/run-notify-failure.ts` `portalErrorClauses` (klauzula O przy
  `Number(…) >= ORIGIN_MISMATCH_MAX`).
- **Kontrola:** `check_alerts` (`CHECK_ORPHANED_ERE`) → `check_fail edition-orphaned` → mail
  `ai-digest-check.service`: `INTRO` + „Powody: …” + `FRIDAY_SENTENCE["edition-orphaned"]`.

**Założenia (poza repozytorium):** journald i `OnFailure=` działają; `deploy/` przeinstalowany po `eb7a678` (run-log:
reinstall tree `fcfd1cd1a433`, verify 0); Caddy serwuje portal pod jedną domeną równą `PORTAL_PUBLIC_URL`; ruch
publicznych formularzy jest mały (osobista strona, limit 50 subskrybentów).

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Journald | Alarm |
|---|---|---|
| Bot z pułapką, dowolny `Origin` | `…=refused reason=bot` | nigdy (zamierzone) |
| Skrypt z obcym `Origin`, 1–2 na dobę | `…=refused reason=origin cause=mismatch` | nigdy (zamierzone, H-301) |
| Rozjazd `PORTAL_PUBLIC_URL`, ≥ 3 próby na dobę | to samo słowo | `portal-errors` + klauzula O |
| Ten sam rozjazd, 1–2 odwiedzających na dobę | to samo słowo | **nigdy**, dzień po dniu (OB-416) |
| Rozjazd hosta na stronie potwierdzenia/wypisu (przeglądarka) | nic (`Origin: null` przechodzi) | nigdy, i nie trzeba: akcja się udaje (OB-418) |
| Zły host w linku z maila (link nie trafia w portal) | nic w portalu | nigdy; jedyny ślad to `newsletter: prune deleted=` po 7 dniach (OB-418) |
| Kontrola po odtworzeniu tygodnia z obu wysłanymi wydaniami | `check: … by=week orphaned=1` | mail kontroli z nieprawdziwym zdaniem (OB-417, znane z OB-414) |

## 4. Systemowe przyczyny źródłowe

1. **Próg liczony w jednej dobie bez punktu odniesienia.** `portal_errors_line` porównuje liczbę `mismatch` z 24 h
   ze stałą 3 i nie widzi ani wielodniowej powtarzalności, ani liczby przyjętych żądań. Szum i stały błąd przy małym
   ruchu wyglądają tak samo. Wyjaśnia: OB-416.
2. **Zdania alarmów pisane dla jednego trybu, używane w innym.** `FRIDAY_SENTENCE` zakłada piątek przed nami; gałąź
   kontroli w `runNotifyFailure` pożycza je bez słowa o tym, czy piątek tygodnia już minął. Wyjaśnia: OB-417.
3. **Licznik objął drzwi, których przeglądarki nie mogą trafić.** `handleDoor` loguje `mismatch` tylko dla
   niepustego, nie-`null` `Origin`, a pod `no-referrer` przeglądarka wysyła `null`. Wyjaśnia: OB-418.

## 5. Ustalenia

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-416 | `deploy/systemd/ai-digest-run.sh` `PORTAL_ORIGIN_MISMATCH_MAX=3` i `portal_errors_line`; `src/core/run-notify-failure.ts` `ORIGIN_MISMATCH_MAX`, `portalErrorClauses`; brak licznika `accepted` (OB-410) | coverage-gap | medium | Po zmianie domeny, dodaniu `www` albo literówce w `PORTAL_PUBLIC_URL` (ścieżka i końcowy `/` nie szkodzą, bo `ownOrigin` bierze `new URL(…).origin`; inny schemat, host lub port tak) każdy zapis i każda prośba testera z przeglądarki kończy się 403 i komunikatem błędu na stronie. Przy ruchu 1–2 prób na dobę linia dzienna pokazuje `origin_mismatch=1` lub `2`, nie ma powodu `portal-errors` ani klauzuli O, i tak codziennie. Ani `newsletter: counts`, ani linia dzienna nie mówi „0 przyjętych od N dni”, więc formularz jest martwy, a właściciel dowiaduje się od odwiedzającego. | Liczyć powtarzalność, nie tylko dobę: stempel „pierwszy `mismatch`” jak `settings-store-since` i powód po 72 h z `mismatch` > 0 każdego dnia; albo alarm od 1 przy zerze `accepted` w tej samej dobie (wymaga pola z OB-410). |
| OB-417 | `src/core/run-notify-failure.ts` `runNotifyFailure`, gałąź `ai-digest-check.service` (`FRIDAY_SENTENCE["edition-orphaned"]`); `deploy/systemd/ai-digest-run.sh` `check_previous`, `check_alerts` | missing-context | low | Kontrola alarmuje `edition-orphaned` w sobotę–czwartek, czyli po piątkowym slocie tygodnia, o który pyta. Jeśli piątek nie wyszedł, piątkowy przebieg już zaalarmował własnym mailem; jeśli wyszedł, alarm jest fałszywy (runbook § 7 (a)). W obu przypadkach mail kontroli mówi „wydanie piątkowe nie zostanie zbudowane”, co jest albo spóźnione, albo nieprawdziwe; właściciel musi wiedzieć z runbooka, że ma sprawdzić skrzynkę zamiast budować. | Osobne zdanie dla gałęzi kontroli („tydzień <w> stracił zapis wydań; sprawdź w skrzynce, czy wyszły oba wydania, runbook § 7 (a)”), razem z sygnałem `friday=past` z OB-414. |
| OB-418 | `src/core/newsletter/door.ts` `handleDoor` (`required: false`); `src/proxy.ts` `Referrer-Policy: no-referrer`; `PORTAL_ERROR_EREs.originMismatch` (`newsletter_(confirm\|unsubscribe)`) | noise | low | Przeglądarka pod `no-referrer` wysyła na potwierdzeniu i wypisie `Origin: null`, który przechodzi, więc `cause=mismatch` na tych drzwiach daje wyłącznie klient spoza przeglądarki z jawnie ustawionym obcym nagłówkiem. Poszerzenie ERE (OB-412) dokłada więc do licznika tylko szum, przybliżając próg 3 dla skryptów. Właściwa awaria tych drzwi z punktu widzenia `Origin` (zły host w linku z maila, wynikający z błędnego `PORTAL_PUBLIC_URL`) w ogóle nie trafia do portalu; jedyny ślad to `newsletter: prune deleted=<n>` po 7 dniach, bez alarmu. | Zostawić słowo `cause=` w dzienniku, ale liczyć w `origin_mismatch=` tylko drzwi wymagające `Origin`; zły host w linku łapać przez OB-416 (ten sam błędny `PORTAL_PUBLIC_URL` psuje oba). |

Obserwacje bez ustalenia: klauzula O ma liczbę „3” wpisaną w tekst, nie z `ORIGIN_MISMATCH_MAX` (test i tak wymusza
zmianę obu); honeypot przed `Origin` oznacza, że obcy `Origin` z wypełnionym `website` dostaje 202 zamiast 403 — bez
zapisu i bez maila, więc bez skutku dla bezpieczeństwa.

## 6. Zalecana kolejność poprawek

1. **OB-416** razem z OB-410 (licznik `accepted` testera i zapisu w linii dziennej): jedna zmiana we wrapperze, która
   daje punkt odniesienia dla wszystkich liczników drzwi.
2. **OB-417** razem z OB-414 (sygnał `friday=<pending|past>`), bo zdanie zależy od tego słowa.
3. **OB-418**: jednolinijkowe zawężenie ERE w fixtures, wrapperze i szwie; niska pilność.

## 7. Zmiany od ostatniego audytu

Szczegóły w raporcie weryfikacji z tego samego kroku: OB-412, OB-413, OB-415 — `fixed`; OB-414 — `still open`
(udokumentowane w runbooku § 7 (a)). Związki z nowymi: OB-416 to cena poprawki OB-413 (próg 3), OB-417 to skutek
poprawki OB-415 przy otwartym OB-414, OB-418 to skutek poprawki OB-412. Bez zmian i `not re-checked`: OB-401, OB-392,
OB-403, OB-409, OB-410.

## 8. Metoda i ograniczenia

- **Metoda:** diff kodu PR #152 bez testów; odczyt `originCause`/`originAllowed` (`src/core/portal/public-form.ts`),
  kolejności kroków w obu drzwiach wymagających `Origin`, `handleDoor`/`doorLog`, nagłówków stron z `src/proxy.ts`,
  `portal_errors_line` i progów, `portalErrorClauses`, gałęzi kontroli w `runNotifyFailure`, `INTRO` kontroli,
  `FRIDAY_SENTENCE["edition-orphaned"]`, `check_previous`, runbooka § 7 (a).
- **Sprawdzone ręcznie:** równość nowego ERE `originMismatch` z kopią w `portal_errors_line`; `doorLog` składa
  dokładnie `reason=origin cause=mismatch`; test `ORIGIN_MISMATCH_MAX equals the wrapper's PORTAL_ORIGIN_MISMATCH_MAX`
  czyta wrapper.
- **Czego nie udowodniono:** brak sond w runtime; nie czytano dziennika produkcji (ile `cause=mismatch` na dobę
  faktycznie przychodzi, czyli czy próg 3 jest za wysoki, OB-416); zachowanie `Origin: null` pod `no-referrer`
  przyjęte z komentarza w `public-form.ts` i ze specyfikacji Fetch, nie sprawdzone w przeglądarce (OB-418); nie wysłano
  maila kontroli z `edition-orphaned`; nie odtworzono kopii.
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** z argumentów kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Zmieniłoby się na życzenie
  właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono (prompt kroku: static, bez `--runtime`). Zmieniłoby się przy
  `--runtime`.
- **Bez podagentów (Krok 3):** zmiana to pięć krótkich hunków w znanych plikach; jeden czytelnik wystarczył.
  Zmieniłoby się przy szerszym zakresie.
- **OB-416 medium, nie high:** prawdziwy rozjazd nadal alarmuje przy ≥ 3 próbach na dobę, a próg to świadoma decyzja
  właściciela (H-301). `[human-review]`: czy stały, cichy rozjazd przy małym ruchu jest akceptowalny. Zmieniłoby się na
  high, gdyby dziennik produkcji pokazał, że prób jest zwykle mniej niż 3 na dobę.
- **OB-418 low:** szum, nie utrata sygnału. Zmieniłoby się, gdyby test w przeglądarce pokazał, że `Origin` nie jest
  `null` pod `no-referrer` (wtedy licznik byłby prawdziwym sygnałem i ustalenie odpada).
- **Numeracja:** OB-416–OB-418 bez luk.

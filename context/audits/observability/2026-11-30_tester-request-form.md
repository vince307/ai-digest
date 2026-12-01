---
type: observability-audit
date: 2026-11-30 23:30
mode: audit
commit: 2bbc66d
branch: docs/observability-audit-2026-11-30-s09
dirty_tree: true
areas: [tester-request-form]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault and door_failed EREs, readiness with ?smtp=1 in the daily check, ad-ops status/runs)
previous_report: context/audits/observability/2026-11-30_verify-newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md
findings: { critical: 0, high: 1, medium: 1, low: 3 }
---

# Audyt drzwi „chcę testować” (S-09 `tester-request-form`) (2026-11-30)

Obszar z argumentów kroku: odwiedzający wysyła ze strony startowej zgłoszenie „chcę testować” (`POST /api/tester-request`),
które trafia mailem na stałą skrzynkę właściciela w stałym szablonie, z ochroną jak zapis na newsletter (okno godzinowe,
honeypot, Origin, zgoda); dziennik `tester_request=` i jego liczenie w dziennym alarmie. Zakres: kod S-09
(`git diff a2257af..2bbc66d`, PR #146) i ścieżki, które ten kod woła (`public-form.ts`, `mail/smtp.ts`, `portal/log.ts`,
ERE `fault` w `deploy/engine-line-fixtures.ts` i `ai-digest-run.sh`, `ad-ops-root` `cmd_runs`, readiness). Tryb statyczny.
Nowe id OB-407–OB-411 (najwyższe użyte: OB-406). `dirty_tree: true` oznacza tylko nieskomitowane pliki raportów.

## 1. TL;DR

- **Brak critical.** Drzwi są spójne: każda gałąź `handleTesterRequest` loguje jedno stałe słowo, ogon błędu to tylko
  `Name CODE` (`describeDbError`), adres i notatka nie trafiają do dziennika, a `tester_request=(failed|uncertain)` jest w
  ERE `fault` (fixtures i wrapper, test szwu) i w `ad-ops-root` `cmd_runs`.
- **Zgubione zgłoszenie nie alarmuje i nie da się go odzyskać (OB-407, high).** Drzwi nie mają magazynu, a mail jest
  jedynym zapisem prośby. Przy `uncertain` odwiedzający widzi „Prośba wysłana”, a linia wchodzi tylko do `faults=` z
  progiem 3. Jedna zgubiona prośba nie daje maila do właściciela, a adresu nie ma nigdzie.
- **Drzwi testera dziedziczą ślepe miejsca drzwi newslettera (OB-408).** Rozjazd `PORTAL_PUBLIC_URL` z publicznym
  originem (OB-386) zamyka teraz oba formularze naraz, a `refused reason=origin` nie jest liczone.
- **Konfiguracja i SMTP są pokryte poza drzwiami.** `unavailable reason=config` nie jest liczone, ale readiness
  (`readPortalConfig`, `readSessionConfig`) i dzienna kontrola z `?smtp=1` alarmują przy braku zmiennych albo złym AUTH.

## 2. Model przechwytywania

- **Wejście:** `src/app/api/tester-request/route.ts` `POST` → `src/core/tester/door.ts` `handleTesterRequest`; bramka
  `src/core/portal/gate.ts` `testerRequestOpen` (tylko `POST` tej ścieżki), `src/proxy.ts` `decide`.
- **Dziennik:** `door.ts` `testerLog` → `portalLog("tester_request=<word>", { detail, error, dedup: false })`
  (`src/core/portal/log.ts`) → stderr → journald (tag `ai-digest-portal`). Słowa: `accepted`, `refused reason=…`,
  `capped reason=window`, `unavailable reason=config`, `failed [smtp=] stage= | Name CODE` (502),
  `uncertain [smtp=] stage= | Name CODE` (202).
- **Alarm:** `ai-digest-run.sh` `portal_errors_line` liczy `tester_request=(failed|uncertain)` w `faults=` (próg 3,
  powód doradczy `portal-errors`); `door_failed=` (próg 1) liczy tylko `newsletter_unsubscribe=failed`.
- **Poza drzwiami:** wyjątek w trasie → `onRequestError` → `request_error caller=anon` (`anon_errors=`, próg 5);
  readiness `config=invalid problems=` i `smtp=failed` (codziennie z `?smtp=1`) → kontrola `ready=no` → alarm.
- **Klient:** `src/app/landing/tester-form.tsx` mapuje status przez `src/lib/tester-request.ts` `statusFor`; nie zgłasza
  błędów do `/api/client-error` (wiersze `caller=anon` i tak nie są liczone).

**Założenia (poza repozytorium):** journald i `OnFailure=` działają; przekaźnik SMTP po `250` dostarcza do
`hello@ariom.cloud` (odbicia idą na `MAIL_FROM`, którego repo nie czyta); `portal.env` ma `PORTAL_PUBLIC_URL` równy
publicznemu originowi.

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Odpowiedź / ekran | Journald | Alarm |
|---|---|---|---|
| Zgubiona odpowiedź serwera po DATA (timeout, reset) | 202, „Prośba wysłana” | `tester_request=uncertain stage=conn \| Error ETIMEDOUT` | tylko przy ≥ 3 `faults` w 24 h (OB-407) |
| Pewna odmowa przekaźnika (5xx, AUTH) | 502, „Nie udało się…” | `tester_request=failed smtp=<k> stage=<s>` | ≥ 3 `faults`; AUTH także kontrola `smtp=failed` |
| `PORTAL_PUBLIC_URL` ≠ publiczny origin | 403, „Nie udało się…” | `refused reason=origin` | **nigdy** (OB-408) |
| Brak zmiennej SMTP / URL | 503 | `unavailable reason=config` | kontrola `ready=no` (pokryte) |
| 5 zgłoszeń skryptu na godzinę | 429 dla prawdziwych osób | `capped reason=window` | **nigdy**; właściciel widzi spam w skrzynce (OB-409) |
| Przekaźnik przyjął (250), skrzynka nie dostała | 202 | `accepted` | **nigdy**; brak licznika do uzgodnienia (OB-410) |
| Wyjątek w trasie | 500 | `request_error caller=anon` | `anon_errors` próg 5 |

## 4. Systemowe przyczyny źródłowe

1. **Mail jest jedynym zapisem prośby.** Drzwi celowo nie mają magazynu i nie logują adresu (`door.ts`, komentarz „no
   store”), więc każda utrata po stronie transportu jest nieodwracalna, a sygnał to tylko linia liczona progiem
   wspólnym dla całego portalu. Wyjaśnia: OB-407, OB-410.
2. **Odmowy drzwi publicznych to „stany”, nie błędy, także gdy przyczyną jest nasza konfiguracja.** `refused
   reason=origin` i `capped` są poza `fault` dla obu drzwi (`newsletter/door.ts`, `tester/door.ts`, ERE `fault`). Wyjaśnia:
   OB-408, OB-409 (i starsze OB-385, OB-386).
3. **Zdanie maila doradczego jest ogólne.** `run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]` nie nazywa,
   które drzwi zawiodły. Wyjaśnia: OB-411 (i OB-402).

## 5. Ustalenia

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-407 | `src/core/tester/door.ts` `handleTesterRequest` (gałąź `uncertain` → `accepted()`, gałąź `failed` → 502); `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault`/`doorFailed`; `ai-digest-run.sh` `portal_errors_line` | logged-not-captured | **high** | Zgubiona odpowiedź SMTP daje odwiedzającemu „Prośba wysłana”, a właścicielowi jedną linię `uncertain`, która liczy się do `faults=` z progiem 3 wspólnym dla całego portalu. Przy niskim ruchu pojedyncza zgubiona prośba nie wywoła maila. Drzwi nie zapisują adresu ani w magazynie, ani w dzienniku (słusznie), więc nawet przy przeglądzie `ssh ad-ops runs` nie ma czego odtworzyć. `failed` jest mniej groźne (odwiedzający widzi błąd i adres `hello@`), ale ma ten sam próg. Drzwi wypisu dostały własny licznik z progiem 1 (`door_failed=`, OB-345) z tego samego powodu. | `tester_request=(failed\|uncertain)` do osobnego licznika z progiem 1 (np. `door_failed=` albo nowe pole `tester_lost=`) i zdanie maila nazywające drzwi testera; rozważyć odpowiedź „niepewne” zamiast „wysłane” przy `uncertain`. |
| OB-408 | `src/core/tester/door.ts` (`originAllowed(…, { required: true })` → `refused reason=origin`); `src/core/portal/public-form.ts` `originAllowed`; ERE `fault` (bez `refused`) | config | medium | Rozszerza OB-386: zmiana domeny, `www`, schematu albo proxy sprawia, że oba publiczne formularze (newsletter i tester) odpowiadają 403 każdemu odwiedzającemu. Readiness zostaje `yes`, kontrola zielona, klient pokazuje ogólny błąd i nie wysyła raportu. Właściciel dowie się dopiero od kogoś, kto napisze bezpośrednio. | Jedna poprawka dla obu drzwi: liczyć `refused reason=origin` (np. ≥ 3 na dobę jako powód doradczy) albo samosprawdzenie originu w readiness wobec `PORTAL_PUBLIC_URL`. |
| OB-409 | `door.ts` (`windowAllows("tester", …)` → `capped reason=window`); `public-form.ts` `TABLE.tester` (5 / 60 min); `testerLog` z `dedup: false` | coverage-gap | low | Skrypt z poprawnym `Origin` i pustym `website` zużywa okno 5 próśb na godzinę i blokuje prawdziwych odwiedzających (429, „Za dużo próśb…”). `capped` nie jest liczone. Właściciel widzi tylko 5 maili spamu na godzinę w skrzynce, nie odmowy. Odmowy bez dedupu wypychają też prawdziwe linie z ogona `ssh ad-ops runs` (OB-348). | Liczba `tester_request=capped` w linii dziennej (informacyjnie) albo powód doradczy przy kilku godzinach z limitem; dedup słów `refused`/`capped`. |
| OB-410 | `door.ts` (`accepted` bez licznika); `ai-digest-run.sh` `portal_errors_line`; `ad-ops-root` `cmd_runs` (ostatnie 20 linii) | missing-context | low | Mail przyjęty przez przekaźnik, a niedostarczony (spam, odbicie na `MAIL_FROM`) jest niewidoczny w repo z założenia. Bez dziennej liczby `accepted` właściciel nie porówna „ile próśb przyjął portal” z „ile maili dostałem”. | Pole informacyjne `tester=<accepted>` w linii dziennej albo w `ssh ad-ops status`. |
| OB-411 | `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]` | missing-context | low | Mail doradczy po trzech `tester_request=failed` mówi ogólnie o błędach portalu. Bez `ssh ad-ops runs` nie wiadomo, że chodzi o zgubione prośby testerów, a nie o czat czy magazyn. | Zdanie wymieniające drzwi (tester, wypis), gdy ich słowa są w `faults`; razem z OB-402. |

## 6. Zalecana kolejność poprawek

1. **OB-407:** osobny próg 1 dla `tester_request=(failed|uncertain)` (wzór `door_failed=`), jedna zmiana w ERE, wrapperze,
   teście szwu i `ADVISORY_SENTENCE`; przy okazji OB-411.
2. **OB-408 + OB-386:** jeden sygnał rozjazdu originu dla obu drzwi publicznych.
3. **OB-409, OB-410:** liczniki informacyjne w linii dziennej.

## 7. Zmiany od ostatniego audytu

Obszar jest nowy (kod S-09). Stan 18 ustaleń poprzedniego raportu (OB-389–OB-406) jest w raporcie weryfikacji z tego
samego kroku (`2026-11-30_verify-…-edition-alarm-reasons.md`): 0 naprawionych, 1 częściowo (OB-402), 17 otwartych.
Nowe ustalenia, które poszerzają stare: OB-408 (OB-386), OB-409 (OB-348, OB-385), OB-411 (OB-402).

## 8. Metoda i ograniczenia

- **Metoda:** odczyt całego kodu S-09 (`door.ts`, trasa, `tester-mail.ts`, `tester-form.tsx`, `lib/tester-request.ts`)
  i wołanych ścieżek: `portalLog`/`describeDbError` (ogon tylko `Name CODE`), `smtpStage`, `isCertainlyUndelivered`,
  ERE `fault` w fixtures i wrapperze, `cmd_runs` w `ad-ops-root`, readiness (`readPortalConfig` woła
  `readTransportConfig`; kontrola czyta `?smtp=1`).
- **Sprawdzone ręcznie:** równość ERE `fault` w `engine-line-fixtures.ts` i `ai-digest-run.sh` (oba z
  `tester_request=(failed|uncertain)`); `doorFailed` bez słowa testera; `dedup: false` w `testerLog`; brak
  `reportClientError` w `tester-form.tsx`.
- **Pozytywnie sprawdzone:** brak adresu i notatki w dzienniku (test `ad-ops.test.ts` odcina wolny tekst ogona);
  przeniesienie `stageOf` → `smtpStage` wierne; `windowAllows` liczy tylko przyjęte żądania; honeypot odpowiada 202 bez
  wysyłki; brak konfiguracji jest widoczny w readiness.
- **Czego nie udowodniono:** brak sond w runtime; zachowanie realnego przekaźnika przy zgubionej odpowiedzi po DATA;
  czy `hello@ariom.cloud` dostaje mail z `From: MAIL_FROM` i obcym `Reply-To` poza folderem spamu; dziennika produkcji nie
  czytano.
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszar:** z argumentów kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Zmieniłoby się na życzenie
  właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono (prompt kroku: static; profil § 11). Zmieniłoby się przy `--runtime`.
- **Bez podagentów (Krok 3):** kod S-09 to ok. 300 wierszy w pięciu plikach plus znane moduły wspólne; jeden czytelnik
  wystarczył, a przekrojowy kod (ERE, `cmd_runs`, readiness) sprawdzono bezpośrednio. Zmieniłoby się przy szerszym zakresie.
- **Waga OB-407 high, nie critical:** odwiedzający przy `failed` widzi błąd i adres zapasowy; ciche jest tylko
  `uncertain`, rzadkie i liczone (choć z progiem 3). Zmieniłoby się, gdyby formularz był jedyną drogą kontaktu.
- **Odziedziczone ustalenia z nowym id:** OB-408 i OB-409 dostały nowe id, bo dotyczą nowych drzwi, z odnośnikiem do
  OB-386/OB-348/OB-385.
- **Numeracja:** OB-407–OB-411 bez luk.

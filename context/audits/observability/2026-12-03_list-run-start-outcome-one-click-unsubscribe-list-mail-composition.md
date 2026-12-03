---
type: observability-audit
date: 2026-12-03 23:20
mode: audit
commit: 3562af8
branch: docs/observability-audit-2026-12-03-newsletter-audit-fixes
dirty_tree: false
areas: [list-run-start-and-outcome, one-click-unsubscribe, list-mail-composition]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line with door_failed, engine and wrapper `run:` lines → journald, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-03_verify-newsletter-delivery-list-run-one-click-unsubscribe.md
findings: { critical: 0, high: 0, medium: 1, low: 6 }
---

# Audyt po runie 2026-12-03-newsletter-audit-fixes: start i wynik przebiegu listy, jednoklikowy wypis, skład maila listy (2026-12-03)

Obszary z argumentów kroku: (1) start i wynik przebiegu listy po mailu właściciela (piątek/wtorek): alarm wrappera
`newsletter-start`, `result=none`, słowa `held`/`uncertain`/stan odczytu w `newsletter send`; (2) jednoklikowy
`List-Unsubscribe` od dostawcy poczty: `503` przy `busy`/`failed`, słowo `via=`, licznik `door_failed=`; (3) skład maila
listy bez sekcji tylko dla właściciela. Zakres: kod po `newsletter-delivery-audit-fixes` (`dba2468..3562af8`, PR #159) i
ścieżki, które woła. Tryb statyczny. Nowe id OB-426–OB-432 (najwyższe użyte: OB-425).

## 1. TL;DR

- **Brak critical i high.** Poprawki #159 zamknęły obie drogi, którymi lista ginęła bez śladu w przebiegu wrappera
  (nieudany start → powód `newsletter-start`, kod 1, mail; przebieg bez linii wyniku → `result=none`, kod 1, mail).
- **Medium (OB-426):** lista startuje tylko z piątkowego/wtorkowego przebiegu. Gdy `send` właściciela zawiedzie o 06:00 i
  07:30, a właściciel wyśle wydanie ręcznie, listy nikt nie uruchamia i nic o tym nie mówi — kontrola 09:15 nie pyta, czy
  wydanie poszło do subskrybentów, a zdania `send-error`/`send-not-built` nie wspominają listy.
- Sześć low: ponowienie z wierszem `started` kończy się kodem 0, a linia `run:` nie ma tego słowa (OB-427); linia błędu
  sklepu nie mówi, który z trzech sklepów (OB-428); odmowy jednokliku nie mają `via=`, a jednoklik z nietypowym body jest
  logowany jako `via=page` + `unknown` (OB-429); `door_failed=` liczy też próby, które dostawca po `503` ponowił skutecznie
  (OB-430); runbook § 15 nadal mówi, że start listy niczego nie zmienia (OB-431); wycięcie sekcji właściciela jest ciche
  (OB-432).
- **Co działa dobrze:** każda porażka przed i w pętli wysyłki daje stałe słowo i kod ≠ 0 → `OnFailure=` → mail z
  `INTRO["ai-digest-newsletter.service"]`; wrapper kopiuje liczby oraz `skipped|refused reason=` do `run: mode=newsletter`
  (`2>&1` w `step`, więc stderr też); `via=` nie łamie ERE `doorFailed` (`( |$)`); mail listy jest składany raz na
  próbę przed pętlą (`refused reason=compose|no_file`, kod 2).

## 2. Model przechwytywania

- **Start:** `deploy/systemd/ai-digest-run.sh` `mode_friday` (też `MODE=tuesday`): po kroku `send` (`send_ran=1`, także gdy
  `send` zawiódł albo odpowiedział „already sent” o 07:30) `systemctl start --no-block ai-digest-newsletter.service` →
  `run: mode=<m> newsletter=started|start_failed`; `start_failed` → `check_fail newsletter-start` przed linią `alert=`
  (`FRIDAY_SENTENCE["newsletter-start"]`, DESIGN-GAP). `--no-block` zwraca 0 po zakolejkowaniu zadania; porażka już po
  starcie to sprawa jednostki listy.
- **Przebieg listy:** `ai-digest-newsletter.service` (`OnFailure=ai-digest-alert@%n.service`) → `mode_newsletter`: brak
  `portal.env` → `skipped reason=no_portal_env` (0); `lock 600`; `step newsletter-send … newsletter send`; stary obraz →
  `skipped reason=image_predates` (0); linia liczb (`NEWSLETTER_SEND_ERE`) albo `skipped|refused reason=`
  (`NEWSLETTER_OUTCOME_ERE`) albo, przy kodzie 0 i braku obu, `result=none` i kod 1. Bez `record-run`, bez stempla.
- **Silnik:** `src/core/newsletter/deliver.ts` `deliverEdition`: `latestSent()` (`editions.db`) → `stale|no_edition`;
  `confirmedSubscribers` (`newsletter.db`) → `no_store|no_subscribers`; konfiguracja → `refused reason=config` (2); próbny
  `composeListMail` → `refused reason=compose|no_file` (2); `verify()`; `openNewsletterSendsWriter` (`newsletter-sends.db`);
  pętla: `isConfirmed` (nieudany odczyt → `stopped=store`, `store=<busy|unavailable>[ | CODE]`) → `begin`
  (`sent|rejected|started` → `heldSent|heldRejected|heldStarted`) → `sendMail` → `markSent`. Linia
  `newsletter: send held edition= sent= rejected= started=` przed linią liczb, gdy coś trzymane. Kod: 2 przy
  `stopped=store`, 1 przy innym stopie albo `uncertain > 0`, inaczej 0 (`held started` ani `rejected` kodu nie podnoszą).
- **Wypis:** `src/core/newsletter/door.ts` `handleDoor`: typ → rozmiar → konfiguracja (`page("error")`, 303) → `Origin`
  (403) → jednoklik (`token` w query + pole `List-Unsubscribe=One-Click` w body) → operacja → okno dla `unknown|expired`
  (429) → `doorLog(..., via=one_click|page)` → jednoklik `503` przy `busy|failed`, inaczej `200`; formularz → 303 na stronę.
  Dzienne `door_failed=` liczy `newsletter_unsubscribe=(failed|busy)` (próg 1, doradczy `portal-errors`).
- **Skład:** `src/core/mail/list-mail.ts` `composeListMail` → `stripOwnerSections` (wycina bloki `## ⚠️ Bez transkryptu`
  i `## ⚠️ Źródła z błędami` po stałych z `src/core/digest/render.ts`) → `composeDigestMail` + stopka i nagłówki
  `List-Unsubscribe`, `List-Unsubscribe-Post`.

**Założenia (poza repozytorium):** journald i `OnFailure=` działają; `deploy/` przeinstalowany po `3562af8` (run-log:
reinstall exit 0, verify 0); `portal.env` kompletny; dostawcy wysyłają jednoklik zgodnie z RFC 8058.

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Dziennik | Alarm |
|---|---|---|
| Jednostka listy nie startuje | `run: mode=<m> newsletter=start_failed` | mail piątku/wtorku (`newsletter-start`) |
| Lista kończy 0 bez linii wyniku | `run: mode=newsletter result=none` | mail `OnFailure=` |
| `send` właściciela zawiódł 06:00 i 07:30, ręczne `send` później | nic o liście | **nigdy** (OB-426) |
| Ponowienie z wierszem `started` | `newsletter: send held … started=1` (nie-`run:`), `run: … uncertain=0` | nigdy, kod 0 (OB-427) |
| Sklep zajęty/uszkodzony przed pętlą | `newsletter: send store=busy` (bez nazwy sklepu), brak słowa w `run:` | mail `OnFailure=` (OB-428) |
| Jednoklik przy `busy`/`failed` | `newsletter_unsubscribe=busy via=one_click`, odpowiedź 503 | `door_failed=` rano, także gdy ponowienie się udało (OB-430) |
| Jednoklik z nierozpoznanym body | `newsletter_unsubscribe=unknown via=page`, 303 | nigdy (OB-429) |
| Jednoklik odrzucony (`bad_type`, `origin`, `config`) | `newsletter_unsubscribe=refused reason=…` bez `via=` | `refused=`/`origin_mismatch=` progi, bez rozróżnienia drogi (OB-429) |
| Sekcja właściciela nie wycięta (zmiana nagłówka) | nic | nigdy (OB-432) |

## 4. Systemowe przyczyny źródłowe

1. **Start listy jest przyklejony do jednej ścieżki (`mode_friday`), a nikt nie sprawdza, czy wydanie doszło do listy.**
   Ręczna wysyłka i każda inna droga omija `systemctl start`; kontrola nie ma pytania o wynik listy. Wyjaśnia: OB-426.
2. **Linia `run:` przebiegu listy niesie tylko część stanu, który silnik zna.** `NEWSLETTER_SEND_ERE` i
   `NEWSLETTER_OUTCOME_ERE` kopiują liczby i powód, ale nie `held started` ani `store=`; `ssh ad-ops runs` widzi tylko
   `run:`. Wyjaśnia: OB-427, OB-428.
3. **Słowo `via=` jest doklejane tylko na końcu `handleDoor`, a jednoklik jest rozpoznawany po body.** Odmowy wcześniej
   w funkcji i jednoklik z nietypowym body nie mają poprawnego `via=`; licznik `door_failed=` nie łączy porażki z
   ponowieniem. Wyjaśnia: OB-429, OB-430.

## 5. Ustalenia

### Start i wynik przebiegu listy

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-426 | `deploy/systemd/ai-digest-run.sh` `mode_friday` (jedyny `systemctl start … ai-digest-newsletter.service`); brak pytania o listę w trybie kontroli; `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["send-error"\|"send-not-built"]` | coverage-gap | medium | SMTP leży o 06:00 i 07:30 → mail `send-error`. Właściciel naprawia i wysyła wydanie ręcznie (`send --tuesday`/`send <etykieta>`); lista nie startuje, bo startuje ją tylko przebieg z timera. Za 36 h wydanie jest `stale`. Subskrybenci tracą wydanie, a ani zdanie maila, ani kontrola 09:15, ani `ssh ad-ops runs` tego nie mówią (brak linii `run: mode=newsletter` dla tej etykiety wygląda tak samo jak „nie było wydania”). | Pytanie kontroli: wydanie wysłane w ostatnich 36 h ma linię `run: mode=newsletter edition=<etykieta>` albo `skipped reason=` (powód `newsletter-missing`); i/lub zdanie `send-error` z „po ręcznym `send` uruchom `systemctl start ai-digest-newsletter.service`”. |
| OB-427 | `src/core/newsletter/deliver.ts` `deliverEdition` (`heldStarted`, `code()`); `ai-digest-run.sh` `step` (kopiuje tylko `NEWSLETTER_SEND_ERE`) | missing-context | low | Po przebiegu z `uncertain=1` ponowienie (07:30 albo ręczne) drukuje `run: mode=newsletter … uncertain=0 left=0` i kończy się kodem 0; liczba `started=` jest tylko w linii silnika `newsletter: send held …`, której `ssh ad-ops runs` nie pokazuje. Agent sprawdzający wynik wydania widzi „czysto”, choć adres nigdy tego wydania nie dostanie. | Dodać ` held_started=<n>` do linii liczb silnika (i ERE) albo skopiować linię `held` do `run:`. |
| OB-428 | `deliverEdition` `storeFault` i linie `store=<busy\|unavailable>` (trzy sklepy: `editions.db`, `newsletter.db`, `newsletter-sends.db`); `mode_newsletter` | missing-context | low | Błąd sklepu przed pętlą daje `newsletter: send store=busy` (kod 2, mail) bez nazwy sklepu i bez kodu dla `editions.db` (`storeFault(ed.state)` bez `code`); linia `run: mode=newsletter` nie powstaje wcale (ani liczby, ani `skipped`, a `result=none` tylko przy kodzie 0). Z maila nie wiadomo, czy to `busy` sklepu zapisów, czy uszkodzony magazyn wydań. | ` store=<editions\|newsletter\|sends>:<busy\|unavailable>` w linii silnika; wrapper kopiuje `store=` do `run: mode=newsletter`. |
| OB-431 | `deploy/README.md` § 15 (akapit „Piętnasta jednostka”: „ani kod wyjścia, ani linia alarmu, ani powody piątku się od tego nie zmieniają”) | missing-context | low | Runbook przeczy kodowi i § 7 tego samego pliku (`newsletter-start` podnosi kod do 1). Operator czytający § 15 przy mailu `newsletter-start` może uznać go za fałszywy alarm. | Poprawić zdanie w § 15 na zgodne z § 7. |

### Jednoklikowy wypis

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-429 | `src/core/newsletter/door.ts` `handleDoor` (`doorLog(kind, "refused", …)` bez `via`; `oneClick` = `queryToken` **i** pole w body) | missing-context | low | Dostawca, którego body door nie rozpoznaje (brak pola, inna wielkość liter, `text/plain`), dostaje 303/415 i uznaje wypis za zrobiony albo nieudany bez ponowienia. Dziennik: `newsletter_unsubscribe=unknown via=page` (żadne zliczenie) albo `refused reason=bad_type` bez `via=` — nie da się odróżnić od śmieciowego żądania przeglądarki, a osoba dalej dostaje listę. | `via=one_click` dla każdego POST z `token` w query (także odmów), i osobne słowo dla „token w query, brak pola” (`reason=no_one_click_field`). |
| OB-430 | `ai-digest-run.sh` `portal_errors_line` `door_failed=` (ERE `doorFailed`); `run-notify-failure.ts` `DOOR_FAILED_CLAUSE` | noise | low | Jednoklik przy `busy` → 503 → dostawca ponawia i wypis się udaje. Rano i tak `door_failed=1` i zdanie „wypis z newslettera nie przeszedł … sprawdź skrzynkę”; nic w linii nie mówi, że ponowienie przeszło, więc właściciel szuka problemu, którego nie ma (a przy częstym `busy` uczy się ignorować to zdanie). | Liczyć osobno `door_failed_one_click=` i nie wliczać do progu `busy via=one_click`, albo w zdaniu rozróżnić `via=` i odesłać do następnej linii `ok via=one_click`. |

### Skład maila listy

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-432 | `src/core/mail/list-mail.ts` `stripOwnerSections` (`line.startsWith("## ")` + dokładny tytuł); `list-mail.test.ts` buduje markdown sam, nie przez `renderDigest` | coverage-gap | low | Zmiana poziomu nagłówka sekcji albo prefiksu w `render.ts` `section` (np. `### `) sprawia, że wycięcie po cichu nic nie robi: subskrybenci dostają listę niedziałających źródeł i pozycji bez transkryptu, a linia przebiegu tego nie pokazuje. Stałe tytułów są wspólne, więc ryzyko jest małe. | Test na wyjściu `renderDigest` (oba nagłówki znikają), opcjonalnie ` stripped=<n>` w linii liczb. |

Obserwacje bez ustalenia: `result=none` nie przykrywa porażki z kodem ≠ 0 (wtedy `WORST` już alarmuje); 07:30 ponownie
startuje listę także po udanym 06:00 (`send_ran=1` przy „already sent”), a lista jest idempotentna (`held`); linie
`— nie udało się streścić` i `streszczenie nieczytelne` w sekcjach „📝 Blogi”/„⏭ Pomiń” zostają w mailu listy — decyzja
H-328 objęła tylko dwie sekcje, to sprawa treści, nie obserwowalności; OB-416 (błędny `PORTAL_PUBLIC_URL` psuje
`List-Unsubscribe` po cichu) nadal otwarte.

## 6. Zalecana kolejność poprawek

1. **OB-426** — pytanie kontroli o wynik listy dla wydania z ostatnich 36 h (jeden powód, zamyka też każdą przyszłą drogę
   startu spoza `mode_friday`) albo przynajmniej zdanie w `send-error`.
2. **OB-427 + OB-428** — dwa słowa w linii liczb i kopia we wrapperze (ten sam test równości ERE).
3. **OB-429 + OB-430** — `via=` dla wszystkich POST z tokenem w query i rozróżnienie w `door_failed=`.
4. **OB-431, OB-432** — poprawka runbooka i test na wyjściu `renderDigest`.

## 7. Zmiany od ostatniego audytu

Szczegóły w raporcie weryfikacji z tego kroku (`2026-12-03_verify-newsletter-delivery-list-run-one-click-unsubscribe.md`):
OB-419, OB-420, OB-421, OB-423, OB-425 `fixed`; OB-422 `changed` (pozostałość = OB-427); OB-424 `still open`; starsze
OB-416, OB-417, OB-418, OB-414, OB-410, OB-392, OB-401, OB-403, OB-409 `still open`.

## 8. Metoda i ograniczenia

- **Metoda:** diff `dba2468..3562af8`; pełny odczyt `deliverEdition`, `handleDoor`, `mode_friday`, `mode_newsletter`, `step`
  (przechwycenie `2>&1`), `stripOwnerSections`, `render.ts` `section`, `list-mail.test.ts`, `deploy/README.md` § 7/§ 15,
  ERE `doorFailed` i wiersze `journal-seam.test.ts`.
- **Sprawdzone ręcznie:** `newsletter-start` przed linią `alert=` i w `FRIDAY_SENTENCE`; `result=none` tylko przy
  `WORST == 0`; `heldStarted` nie wchodzi do `code()`; `storeFault(ed.state)` bez `code`; `doorLog` dla odmów bez `via`;
  jedyny `systemctl start ai-digest-newsletter.service` w wrapperze (grep); test składu nie używa `renderDigest`.
- **Czego nie udowodniono:** brak sond runtime i prawdziwego SMTP; zachowanie dostawców (Gmail, Outlook) przy `503` i
  format ich body jednokliku; dziennik produkcji nie czytany (pierwsza lista po `3562af8` jeszcze nie wyszła).
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** z argumentów kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Zmieniłoby się na życzenie
  właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono (prompt kroku: static, bez `--runtime`). Zmieniłoby się przy `--runtime`.
- **Bez podagentów (Krok 3):** zmiana to ~400 linii w kilku znanych plikach, wszystkie przeczytane w kroku weryfikacji;
  jeden czytelnik wystarczył. Zmieniłoby się przy szerszym zakresie.
- **OB-426 medium, nie high:** wymaga podwójnej porażki `send` właściciela (już zaalarmowanej) i ręcznej wysyłki; lista ma
  najwyżej 50 osób. Zmieniłoby się na high, gdyby ręczna wysyłka była rutyną (np. wtorek bez timera).
  `[human-review]`: czy właściciel chce nowego powodu kontroli, czy wystarczy zdanie w mailu `send-error`.
- **OB-431 jako ustalenie (dokument, nie kod):** runbook to instrukcja reakcji na alarm, a jego sprzeczność z kodem
  zmienia reakcję. Zmieniłoby się, gdyby runbook nie był używany przy alarmach.
- **Numeracja:** OB-426–OB-432 bez luk.

---
type: observability-audit
date: 2026-12-03 01:34
mode: verify
commit: dba2468
branch: docs/observability-audit-2026-12-02-s08-newsletter-delivery
dirty_tree: false
areas: [public-doors-origin-order, origin-mismatch-threshold-and-clause-o, check-mail-edition-orphaned]
area_source: verified-report
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-02_public-doors-origin-order-origin-mismatch-threshold-check-mail-edition-orphaned.md
findings: { critical: 0, high: 0, medium: 1, low: 2 }
---

# Weryfikacja audytu 2026-12-02 (drzwi publiczne, próg `origin_mismatch=`, mail kontroli `edition-orphaned`) po runie 2026-12-02-s08-newsletter-delivery (2026-12-03)

Weryfikowany raport: `2026-12-02_public-doors-origin-order-origin-mismatch-threshold-check-mail-edition-orphaned.md`
(commit `eb7a678`). Ten raport: commit `dba2468` (merge #156, S-08 `newsletter-delivery`). Tryb statyczny: ponowny
odczyt cytowanego kodu i diff `eb7a678..dba2468` w `src/`, `deploy/`, `scripts/`. Brak harnessu sond w raporcie
źródłowym, więc nie ma tabeli przed/po z runtime.

## 1. TL;DR

- **Żadne ustalenie nie zostało naprawione** — run S-08 nie miał ich w zakresie (wysyłka do subskrybentów).
- **OB-418 zmienione:** S-08 dodał do drzwi wypisu jednoklikowy `POST` (RFC 8058) wysyłany przez serwer dostawcy poczty.
  Licznik `cause=mismatch` na wypisie może teraz łapać coś realnego (dostawca z obcym `Origin` → 403 i wypis nie działa),
  choć nadal statycznie nie wiadomo, czy jakikolwiek dostawca ten nagłówek wysyła.
- OB-416 i OB-417 bez zmian w kodzie; starsze OB-392, OB-401, OB-403, OB-409, OB-410, OB-414 bez zmian w plikach.

## 2. Zmiany od ostatniego audytu

| # | Waga | Stan | Dowód |
|---|---|---|---|
| OB-416 | medium | **still open** | `deploy/systemd/ai-digest-run.sh` `PORTAL_ORIGIN_MISMATCH_MAX=3`, `portal_errors_line` bez zmian w logice progu (diff dodał tylko kroki newslettera); nadal brak pola `accepted` (OB-410), więc stały rozjazd `PORTAL_PUBLIC_URL` przy 1–2 próbach na dobę nie alarmuje. S-08 poszerza skutek: ten sam błędny `PORTAL_PUBLIC_URL` trafia teraz także do linku `List-Unsubscribe` w każdym mailu listy (`src/core/mail/list-mail.ts`). |
| OB-417 | low | **still open** | `src/core/run-notify-failure.ts` `runNotifyFailure`, gałąź kontroli nadal dokleja `FRIDAY_SENTENCE["edition-orphaned"]`; wrapper `check_fail edition-orphaned` w `check_previous`/kontroli bieżącego tygodnia bez zmian. |
| OB-418 | low | **changed** | `src/core/newsletter/door.ts` `handleDoor`: nowa gałąź `oneClick` (token z query, pole `List-Unsubscribe=One-Click`, `multipart/form-data` dopuszczone tylko dla wypisu, odpowiedź 200), nadal `required: false` dla `Origin`. `src/core/portal/gate.ts` `newsletterOpen` otwiera `GET|HEAD /api/newsletter/unsubscribe` (`unsubscribeGet`, 303 z `no-referrer`). ERE `originMismatch` w `deploy/engine-line-fixtures.ts` i kopia we wrapperze bez zmian (dalej liczy `newsletter_(confirm\|unsubscribe)`). Dla przeglądarki szum zostaje jak był; dla jednoklikowego `POST` od dostawcy `mismatch` oznaczałby realnie odrzucony wypis — wtedy licznik ma wartość, ale próg 3 na dobę go przy jednym subskrybencie ukryje (ta sama przyczyna co OB-416). Kierunek: zostawić wypis w liczniku, wyjąć tylko potwierdzenie; albo liczyć jednoklikowe odrzucenia osobnym słowem. |
| OB-414 | low | **still open** (not re-checked w treści) | `src/core/digest/edition.ts` `orphanedEditions` nietknięte; `editions.ts` zyskał tylko `latestSent()` (S-08); brak sygnału `friday=<pending\|past>`. |
| OB-410 | low | **still open** | Brak `accepted=` w `portal_errors_line` i `ssh ad-ops status`. |
| OB-392, OB-401, OB-403, OB-409 | medium/low | **still open** (not re-checked) | Pliki `run-send.ts`, `public-form.ts` i `portal_lost_store` bez zmian w `eb7a678..dba2468`. |

## 3. Metoda i ograniczenia

- **Metoda:** `git diff --stat eb7a678..dba2468 -- src deploy scripts`; pełny diff `door.ts`, `unsubscribe/route.ts`,
  `gate.ts`, `proxy.ts`, `run-notify-failure.ts`, `editions.ts`; grep progu, ERE i `edition-orphaned` we wrapperze.
- **Czego nie udowodniono:** czy dostawcy poczty (Gmail, Outlook) wysyłają `Origin` przy jednoklikowym `POST` (OB-418);
  brak sond runtime; dziennik produkcji nie czytany.

## Autonomous decisions

- **Zakres weryfikacji:** trzy ustalenia raportu źródłowego plus jednolinijkowy stan starszych otwartych, które ten raport
  wymieniał. Zmieniłoby się, gdyby właściciel chciał pełnego ponownego audytu starszych.
- **OB-418 jako `changed`, nie `still open`:** mechanizm ten sam, ale zmienił się sens licznika na wypisie (nowy klient
  spoza przeglądarki z realnym skutkiem). Zmieniłoby się na `still open`, gdyby test u dostawców pokazał brak `Origin`.
- **Dowód w runtime:** nie (prompt kroku: static).

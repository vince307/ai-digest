---
type: observability-audit
date: 2026-12-05 00:29
mode: verify
commit: f185e038
branch: docs/observability-audit-2026-12-04-audit-batch
dirty_tree: false
areas: [newsletter-delivery-list-run, one-click-unsubscribe]
area_source: verified-report
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line, engine and wrapper `run:` lines → journald, OnFailure= → notify-failure mail, 09:15 check with CHECK_SENTENCE, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md
findings: { critical: 0, high: 0, medium: 0, low: 5 }
---

# Weryfikacja audytu S-08 (przebieg listy, wypis jednym kliknięciem) po runie 2026-12-04-audit-batch (2026-12-05)

Weryfikowany raport: `2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md` (commit `dba2468`, OB-419–OB-425)
wraz ze starszymi otwartymi ustaleniami, które poprzednia weryfikacja (`2026-12-03_verify-…`, commit `3562af8`) przeniosła
dalej. Ten raport: commit `f185e038` (main po #163 `fix:audit-batch-2026-12`, merge `ce38697`, i #164 `demo-account`;
oba wdrożone i przeinstalowane). Tryb statyczny: ponowny odczyt cytowanego kodu w `f185e038`. Raport źródłowy nie miał
harnessu sond, więc nie ma tabeli przed/po z runtime.

## 1. TL;DR

- **OB-419–OB-425:** sześć `fixed` już przy `3562af8` pozostaje naprawionych (bez regresji w czytanym kodzie);
  OB-422 `changed` → **fixed** (linia `run: mode=newsletter detail started=`); OB-424 → **changed** (sygnał `dead=`
  jest, alarmu brak — decyzja planu).
- **Starsze otwarte:** OB-416 (medium), OB-417, OB-392, OB-403 → **fixed**; OB-418 → **changed** (licznik zawężony,
  `Origin` nadal nieobowiązkowy z decyzji).
- **Nadal otwarte (świadomie odroczone, `follow-ups/review-fixes.md` §§ 1–4):** OB-414, OB-401, OB-409, OB-410.
- Brak otwartych critical, high i medium.

## 2. Zmiany od ostatniego audytu

| # | Waga | Stan | Dowód |
|---|---|---|---|
| OB-419 | high | **fixed** (bez zmian) | `deploy/systemd/ai-digest-run.sh` `mode_friday` `check_fail newsletter-start` (w. 1067); `mode_newsletter` `result=none` + `WORST=1` (w. 1103–1106). Dodatkowo kontrola 09:15 pyta o listę: `newsletter_check=` i `check_fail newsletter-missing` (w. 1889–1890) — zamyka też przypadek ręcznego `send` (dawne OB-426). |
| OB-420 | medium | **fixed** (bez zmian) | `src/core/newsletter/door.ts` `handleDoor`: jednoklik `503` przy `busy\|failed`; `via=` teraz na każdej linii wypisu (OB-429). |
| OB-421 | low | **fixed** (bez zmian) | `src/core/newsletter/deliver.ts` `deliverEdition`: `catch` wokół `store.forget` (w. 197) liczy `uncertain` i drukuje linię sklepu z `db=`. |
| OB-422 | low | **fixed** | `mode_newsletter` dokleja `run: mode=newsletter detail started=<n>[ dead=<n>][ store=… db=…]` (w. 1109–1113), więc przetrzymany wiersz `started` jest w `ssh ad-ops runs`. Kod wyjścia bez zmian (świadomie; sygnał to linia, nie alarm). |
| OB-423 | low | **fixed** (bez zmian) | `NEWSLETTER_OUTCOME_ERE` + `run: mode=newsletter skipped\|refused reason=`. |
| OB-424 | low | **changed** | `deliverEdition` liczy `store.deadCount(..., DEAD_EDITIONS)` (w. 222) i drukuje `newsletter: send dead=<n> editions=3` (w. 114); wrapper przenosi to do linii `detail dead=` (`NEWSLETTER_DEAD_ERE`, w. 166). Trwale odrzucany adres jest teraz widoczny w `ssh ad-ops runs`, ale nie podnosi kodu i nie daje maila — świadoma decyzja planu („signal, no auto-removal”, `[human-review]`). Pozostaje: nikt nie zostaje powiadomiony bez czytania dziennika. |
| OB-425 | low | **fixed** (bez zmian) | `stopped = "store"` + linia `store=<busy\|unavailable> db=<editions\|newsletter\|sends>[ \| CODE]` (w. 44). |
| OB-416 | medium | **fixed** | Kontrola 09:15 `portal_url_line` (wrapper w. 1490–1574): `portal_url=ok\|mismatch\|unknown cause=…`, `mismatch` → powód `portal-url` i `CHECK_SENTENCE["portal-url"]` (mówi wprost o linku wypisu w mailu listy). Stały rozjazd `PORTAL_PUBLIC_URL` alarmuje niezależnie od ruchu. Zastrzeżenie: ścieżka pliku Caddy wzięta z runbooka, nieobserwowana na serwerze (wiersz `[human]` 4.6); zła ścieżka daje `unknown cause=site_file`, które nie alarmuje. |
| OB-417 | low | **fixed** | `src/core/run-notify-failure.ts` `CHECK_SENTENCE["edition-orphaned"]` — własne zdanie kontroli (bez „wtorku”), gałąź kontroli dokleja zdania z `CHECK_SENTENCE`, nie z `FRIDAY_SENTENCE` (w. 242–243). |
| OB-418 | low | **changed** | `handleDoor` nadal `originAllowed(..., { required: false })` (w. 197, z decyzji: przeglądarka wysyła `Origin: null`). ERE `originMismatch` (`deploy/engine-line-fixtures.ts` w. 104, kopia wrappera w. 970) liczy już tylko drzwi JSON (`newsletter_signup\|tester_request\|demo_request`), więc POST-y strony potwierdzenia nie dają fałszywych alarmów. Słowo `cause=` zostaje w dzienniku. |
| OB-392 | medium | **fixed** | `src/core/run-send.ts` `runConfirm` (`send --confirm <label>`, w. 176–237): niepewne wydanie można zamknąć bez ponownej wysyłki; linia `uncertain:` (w. 331) wskazuje obie drogi. |
| OB-403 | low | **fixed** | `FRIDAY_SENTENCE["edition-uncertain"]` mówi „bieżące lub wcześniejsze” i podaje `send --confirm`. |
| OB-414 | low | **still open** (odroczone) | `follow-ups/review-fixes.md` § 1; `orphanedEditions` bez zmian; złagodzone przez prawdziwe zdanie kontroli (OB-417). |
| OB-401 | low | **still open** (odroczone) | § 2; `portal_lost_store` nadal tylko guests i newsletter. |
| OB-409 | low | **still open** (odroczone) | § 3; `tester_request=capped` poza licznikami. |
| OB-410 | low | **still open** (odroczone) | § 4; brak pola `accepted` w linii dziennej. |

## 3. Metoda i ograniczenia

- **Metoda:** odczyt `mode_newsletter`, `portal_url_line`, kroku `newsletter check` w `ai-digest-run.sh`; `deliver.ts`
  (`deadCount`, `forget`, linia sklepu); `run-notify-failure.ts` (`FRIDAY_SENTENCE`, `CHECK_SENTENCE`); `door.ts`
  `handleDoor`; `run-send.ts` `runConfirm`; ERE `originMismatch`; `context/archive/2026-12-04-audit-batch-2026-12/follow-ups/review-fixes.md`.
- **Czego nie udowodniono:** brak sond runtime, prawdziwego SMTP i dziennika produkcji; pierwszy wtorek/piątek z
  `newsletter_check=` i `portal_url=` na produkcji jeszcze nie minął, więc nie wiadomo, czy `portal_url` na serwerze
  czyta `ok` czy `unknown cause=site_file`.

## Autonomous decisions

- **Zakres:** OB-419–OB-425 plus starsze otwarte, które poprzednia weryfikacja przeniosła. Ustalenia OB-426–OB-432
  (raport `2026-12-03_list-run-start-outcome-…`) nie są tu oceniane osobno; OB-426 wspomniane przy OB-419, OB-429 przy
  OB-420. Zmieniłoby się na życzenie weryfikacji tamtego raportu.
- **OB-424 `changed`, nie `fixed`:** sygnał istnieje, ale bez alarmu z decyzji planu. Zmieniłoby się, gdyby właściciel
  uznał linię `detail dead=` za wystarczającą.
- **OB-416 `fixed` mimo nieobserwowanej ścieżki Caddy:** mechanizm w kodzie jest; ryzyko „cichego `unknown`” to wiersz
  `[human]` 4.6, nie nowe ustalenie kodu.
- **Dowód w runtime:** nie (prompt kroku: static).

---
type: observability-audit
date: 2026-12-02 16:55
mode: verify
commit: eb7a678
branch: docs/observability-audit-2026-12-02-origin-mismatch-threshold
dirty_tree: false
areas: [public-doors-origin-counting, portal-errors-line-and-alarm-mails, editions-after-restore]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault, door_failed and origin_mismatch EREs, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-01_public-doors-portal-errors-mail-editions-after-restore.md
findings: { critical: 0, high: 0, medium: 0, low: 0 }
verify_result: { fixed: 3, partial: 0, still_open: 1, total: 4 }
---

# Weryfikacja audytu z 2026-12-01 (drzwi publiczne, linia dzienna i maile, wydania po odtworzeniu) po runie 2026-12-02-origin-mismatch-threshold

Ten raport sprawdza ponownie cztery ustalenia (OB-412–OB-415) raportu
`2026-12-01_public-doors-portal-errors-mail-editions-after-restore.md` (napisanego na `eb619b5`). Między nimi wszedł run
`2026-12-02-origin-mismatch-threshold`: jedna zmiana `origin-mismatch-threshold`, PR #152, merge `eb7a678`, wdrożona,
`deploy/` przeinstalowany (run-log). Zmiana celowała we wszystkie cztery (follow-upy 5–8 zarchiwizowanej
`audit-s09-fixes`, decyzje właściciela z 2026-12-02, H-301). Tryb statyczny, bez sond w runtime. Nowe ustalenia są
w osobnym raporcie z tego samego kroku, więc ten raport nie liczy nowych ustaleń.

Zakres zmian w kodzie (`git diff 2a01213..eb7a678 -- src deploy`, kod bez testów): `src/core/tester/door.ts`
`handleTesterRequest` i `src/core/newsletter/door.ts` `handleSubscribe` (honeypot przed `Origin`), `handleDoor`
(`origin cause=<w>`), `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.originMismatch` (cztery drzwi),
`deploy/systemd/ai-digest-run.sh` (`PORTAL_ORIGIN_MISMATCH_MAX=3`, kopia ERE w `portal_errors_line`),
`src/core/run-notify-failure.ts` (`ORIGIN_MISMATCH_MAX=3`, klauzula O od 3, zdanie `edition-orphaned` w gałęzi
`ai-digest-check.service`), `deploy/README.md` §§ 7, 16, AGENTS.md.

## 1. TL;DR

- **Trzy z czterech naprawione: OB-412, OB-413 (medium), OB-415.** Obcy `Origin` na potwierdzeniu i wypisie ma słowo
  przyczyny i wchodzi do licznika; boty wypełniające pułapkę dają `reason=bot`, nie `origin`; próg 3 na dobę i klauzula O
  od 3; mail kontroli wyjaśnia `edition-orphaned`.
- **OB-414 still open, jako znane ryzyko.** Kod reguły sieroty bez zmian; runbook § 7 opisuje fałszywy alarm (a) i
  przyznaje, że zdanie maila („wydanie piątkowe nie zostanie zbudowane”, także w mailu kontroli) jest wtedy nieprawdziwe.
- **Starsze otwarte bez zmian w kodzie:** OB-401, OB-392, OB-403, OB-409, OB-410 (pliki nietknięte w `2a01213..eb7a678`).

## 2. Model przechwytywania

Bez zmian względem raportu z 2026-12-01 § 2, poza dwoma punktami: kolejność kroków drzwi wymagających `Origin` to teraz
type, size, body, config, honeypot, `Origin`, consent (`handleTesterRequest`, `handleSubscribe`); `handleDoor` loguje
`newsletter_<kind>=refused reason=origin cause=<w>` (`doorLog`), a dla `required: false` przechodzą `absent` i `null`,
więc jedyne osiągalne słowo to `mismatch`.

## 3. Zmiany od ostatniego audytu

| # | Waga | Stan | Dowód |
|---|---|---|---|
| OB-412 | low | **fixed** | `src/core/newsletter/door.ts` `handleDoor`: `doorLog(kind, "refused", \`origin cause=${originCause(…)}\`)`; `doorLog` składa `reason=origin cause=mismatch`, co pasuje do `PORTAL_ERROR_EREs.originMismatch` `^portal: (newsletter_(signup\|confirm\|unsubscribe)\|tester_request)=refused reason=origin cause=mismatch( \|$)` i do kopii w `portal_errors_line` (równe znak w znak). Do `door_failed=` nie weszło (decyzja planu: odrzucenie `Origin` to konfiguracja, nie zgubione żądanie). |
| OB-413 | medium | **fixed** | `handleTesterRequest` i `handleSubscribe`: `honeypotFilled` przed `originAllowed` (bot z obcym `Origin` → `reason=bot`, 202, nic nie liczy). Wrapper `PORTAL_ORIGIN_MISMATCH_MAX=3`; `run-notify-failure.ts` `ORIGIN_MISMATCH_MAX=3`, klauzula O tylko przy `origin_mismatch` ≥ 3 (porównanie liczbowe), test w `run-notify-failure.test.ts` wiąże stałą z wrapperem. Szum pojedynczego skryptu nie daje już maila; cena tej decyzji to nowe OB-416 w raporcie audytu. |
| OB-414 | low | **still open** (udokumentowane) | `src/core/digest/edition.ts` `orphanedEditions` i `createWeekMirror` bez zmian; `deploy/README.md` § 7 „Znane fałszywe alarmy: (a)…” opisuje do 6 alarmów kontroli po odtworzeniu tygodnia z obu wysłanymi wydaniami i nieprawdziwe zdanie. Sygnał w linii (`friday=<pending\|past>`) nie powstał. |
| OB-415 | low | **fixed** | `runNotifyFailure`, gałąź `ai-digest-check.service`: po „Powody: …” dopisuje `FRIDAY_SENTENCE["edition-orphaned"]`, gdy token jest na liście. Zdanie jest tym samym tekstem co w piątek, więc w kontekście kontroli dziedziczy nieprawdę z OB-414 (nowe OB-417). |

**Starsze ustalenia, `not re-checked` w treści, pliki bez zmian:** OB-401 (brak stempla `editions-configured`),
OB-392 (niepewne wydanie listowane w nieskończoność), OB-403 (zdanie `edition-uncertain`, przyjęte), OB-409 (`capped`
testera bez licznika, H-253), OB-410 (`accepted` testera bez pola). Uwaga do opisu OB-414 z 2026-12-01: gałąź
`check_previous` `elif [[ "$CHECK_ORPHANED" == yes ]]` (`previous=orphaned`) nie jest martwa, wykonuje się przy
`LAST_RC=1` z sierotą, po wcześniejszym `check_fail edition-orphaned`; drukuje dodatkową linię, alarm już jest.

## 4. Przed / po

| Kształt awarii | Przed (`eb619b5`) | Po (`eb7a678`) |
|---|---|---|
| Jeden skrypt z obcym `Origin` na zapisie | `origin_mismatch=1` → mail „porównaj `PORTAL_PUBLIC_URL`” | `origin_mismatch=1`, brak powodu i klauzuli |
| Bot wypełnia `website`, obcy `Origin` | `cause=mismatch` (liczone) | `reason=bot` (nieliczone) |
| Obcy `Origin` na potwierdzeniu/wypisie | `refused reason=origin`, poza licznikiem | `cause=mismatch`, w `origin_mismatch=` |
| Prawdziwy rozjazd domeny, ≥ 3 żądania na dobę | alarm od 1 | alarm od 3, klauzula O |
| Mail kontroli z `edition-orphaned` | sam token | token + zdanie piątkowe |
| Odtworzenie po wysłanym piątku | do 6 alarmów kontroli | to samo, opisane w runbooku § 7 (a) |

## 5. Metoda i ograniczenia

- **Metoda:** pełny diff kodu PR #152 bez testów; odczyt `doorLog`, `FRIDAY_SENTENCE`, `portalErrorClauses`,
  `check_previous`, testu wiążącego `ORIGIN_MISMATCH_MAX` z wrapperem i zdania § 7 (a) runbooka.
- **Czego nie udowodniono:** brak sond w runtime i odczytu dziennika produkcji; nie uruchomiono wrappera ani
  notify-failure (impl-review zmiany zrobił to lokalnie: 4 → alarm, 2 → brak, zdanie orphan w mailu kontroli; tutaj
  tylko przeczytane).

## Autonomous decisions

- **Tryb verify najpierw, bez pytania:** prompt kroku. Zmieniłoby się na polecenie właściciela.
- **Dowód w runtime:** nie uruchomiono (prompt: static). Zmieniłoby się przy `--runtime`.
- **OB-414 „still open”, nie „changed”:** kod bez zmian, sam runbook to dokumentacja ryzyka, nie poprawka. Zmieniłoby
  się, gdyby właściciel formalnie przyjął ryzyko i zamknął ustalenie.
- **Bez podagentów:** pięć krótkich hunków w znanych plikach.

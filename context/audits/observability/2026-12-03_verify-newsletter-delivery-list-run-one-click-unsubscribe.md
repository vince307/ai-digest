---
type: observability-audit
date: 2026-12-03 23:08
mode: verify
commit: 3562af8
branch: docs/observability-audit-2026-12-03-newsletter-audit-fixes
dirty_tree: false
areas: [newsletter-delivery-list-run, one-click-unsubscribe]
area_source: verified-report
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line with door_failed, engine and wrapper `run:` lines → journald, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md
findings: { critical: 0, high: 0, medium: 1, low: 7 }
---

# Weryfikacja audytu S-08 (przebieg listy, wypis jednym kliknięciem) po runie 2026-12-03-newsletter-audit-fixes (2026-12-03)

Weryfikowany raport: `2026-12-03_newsletter-delivery-list-run-one-click-unsubscribe.md` (commit `dba2468`, OB-419–OB-425).
Ten raport: commit `3562af8` (merge #159, `newsletter-delivery-audit-fixes`, wdrożony i przeinstalowany). Tryb
statyczny: ponowny odczyt cytowanego kodu i diff `dba2468..3562af8` w `src/`, `deploy/`, `scripts/`. Raport źródłowy
nie miał harnessu sond, więc nie ma tabeli przed/po z runtime.

## 1. TL;DR

- **Naprawione 6 z 7:** OB-419 (high), OB-420 (medium), OB-421, OB-423, OB-425 `fixed`; OB-422 `changed` (rozbicie
  `held` istnieje, ale tylko w linii silnika, nie w linii `run:`).
- **Otwarte z tej serii:** OB-424 (trwale odrzucany adres bez sygnału) — poza zakresem runu, czeka na decyzję właściciela.
- **Starsze otwarte bez zmian w plikach:** OB-416 (medium), OB-417, OB-418, OB-414, OB-410, OB-392, OB-401, OB-403, OB-409.
- Brak otwartych critical i high.

## 2. Zmiany od ostatniego audytu

| # | Waga | Stan | Dowód |
|---|---|---|---|
| OB-419 | high | **fixed** | `deploy/systemd/ai-digest-run.sh` `mode_friday`: blok `send_ran` przeniesiony przed linię `alert=`, `start_failed` → `check_fail newsletter-start` (kod 1, mail); `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["newsletter-start"]` (DESIGN-GAP, akceptacja właściciela w wierszu `[human]`). Druga połowa ustalenia (przebieg listy bez linii liczb): `mode_newsletter` drukuje `run: mode=newsletter result=none` i podnosi `WORST` do 1, gdy kod 0 i nie ma ani linii liczb, ani `skipped|refused`. Kontrola 09:15 nadal nie pyta o listę — to była „wersja mocniejsza”, nie wymagana; luka, którą to zostawia, opisuje nowy OB-426 w raporcie audytu z tego kroku. |
| OB-420 | medium | **fixed** | `src/core/newsletter/door.ts` `handleDoor`: `if (oneClick) return result === "busy" \|\| result === "failed" ? answer(503) : answer(200)`; `doorLog` dokleja ` via=one_click\|page` dla `unsubscribe`. ERE `doorFailed` (`( \|$)`) nadal łapie linie z `via=` (wiersze w `src/core/portal/journal-seam.test.ts`). Pozostałości (odmowy bez `via=`, ponowienia liczone w `door_failed=`) — nowe OB-429/OB-430. |
| OB-421 | low | **fixed** | `deliverEdition`: `catch (f)` wokół `store.forget` robi `uncertain++` i drukuje `newsletter: send store=unavailable \| <Name CODE>`. |
| OB-422 | low | **changed** | `src/core/db/newsletter-sends.ts` `begin` zwraca `sent\|rejected\|started` zamiast `exists`; `deliverEdition` liczy `heldSent/heldRejected/heldStarted` i drukuje `newsletter: send held edition= sent= rejected= started=`. Linia `run: mode=newsletter …` (jedyna w `ssh ad-ops runs`) nadal ma tylko `uncertain=`, a ponowienie z `started>0` kończy się kodem 0 — nowe OB-427. Odczytu sklepu poza przebiegiem (`newsletter deliveries`) nie dodano. |
| OB-423 | low | **fixed** | `deploy/engine-line-fixtures.ts` `NEWSLETTER_OUTCOME_ERE` + kopia we wrapperze (test równości); `mode_newsletter` drukuje `run: mode=newsletter skipped\|refused reason=<słowo>` (stderr jest w `OUT_FILE`, `2>&1` w `step`). |
| OB-424 | low | **still open** | Gałąź `rcpt` 550–554 w `deliverEdition` bez zmian: `markRejected`, `rejected++`, kod bez zmian, brak licznika kolejnych odrzuceń. |
| OB-425 | low | **fixed** | `still.ok === false` → `stopped = "store"`, linia `store=<busy\|unavailable>[ \| CODE]`; `withNewsletterRead` przekazuje `code`. |
| OB-416 | medium | **still open** | `PORTAL_ORIGIN_MISMATCH_MAX=3`, brak `accepted=`; błędny `PORTAL_PUBLIC_URL` nadal psuje link `List-Unsubscribe` (`composeListMail`) po cichu. |
| OB-417, OB-418 | low | **still open** | `run-notify-failure.ts` gałąź kontroli i `originAllowed(..., { required: false })` w `handleDoor` bez zmian. |
| OB-414, OB-410, OB-392, OB-401, OB-403, OB-409 | low/medium | **still open** (not re-checked) | Pliki `edition.ts` `orphanedEditions`, `portal_errors_line` (poza nowymi słowami), `run-send.ts`, `public-form.ts`, `portal_lost_store` bez zmian w `dba2468..3562af8`. |

## 3. Metoda i ograniczenia

- **Metoda:** `git diff --stat dba2468..3562af8 -- src deploy scripts`; pełny diff `ai-digest-run.sh`, `engine-line-fixtures.ts`,
  `door.ts`, `unsubscribe/route.ts`, `deliver.ts`, `newsletter-sends.ts`, `newsletter.ts`, `list-mail.ts`, `render.ts`,
  `run-notify-failure.ts`; odczyt `mode_newsletter`, `step` (przechwycenie `2>&1`), ERE `door_failed`.
- **Czego nie udowodniono:** brak sond runtime i prawdziwego SMTP; nie sprawdzono, czy dostawcy poczty ponawiają jednoklik
  po `503`; dziennik produkcji nie czytany (pierwszy piątek z listą po wdrożeniu `3562af8` jeszcze nie minął).

## Autonomous decisions

- **Zakres:** OB-419–OB-425 plus jednolinijkowy stan starszych otwartych z raportu weryfikacji `dba2468`. Zmieniłoby się
  na życzenie pełnego ponownego audytu starszych.
- **OB-419 `fixed`, choć kontrola nie pyta o listę:** obie drogi z ustalenia (nieudany start, przebieg bez linii) alarmują;
  przypadek spoza ustalenia (ręczne `send` właściciela) idzie jako nowe OB-426. Zmieniłoby się, gdyby właściciel uznał
  pytanie kontroli za część OB-419.
- **OB-422 `changed`, nie `fixed`:** dane są, ale nie w linii czytanej przez `ssh ad-ops runs`. Zmieniłoby się po dodaniu
  `held_started=` do linii `run:`.
- **Dowód w runtime:** nie (prompt kroku: static).

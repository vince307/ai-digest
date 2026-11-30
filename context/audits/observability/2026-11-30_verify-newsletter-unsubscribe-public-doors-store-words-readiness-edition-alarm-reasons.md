---
type: observability-audit
date: 2026-11-30 23:15
mode: verify
commit: 2bbc66d
branch: docs/observability-audit-2026-11-30-s09
dirty_tree: false
areas: [newsletter-unsubscribe-public-doors, store-words-readiness, edition-alarm-reasons]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault and door_failed EREs, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-11-29_newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md
findings: { critical: 0, high: 0, medium: 0, low: 0 }
verify_result: { fixed: 0, partial: 1, still_open: 17, total: 18 }
---

# Weryfikacja audytu `audit-m3-fixes` po runie 2026-11-30-s09 (2026-11-30)

Ten raport sprawdza ponownie 18 ustaleń (OB-389–OB-406) raportu
`2026-11-29_newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md` (napisanego na `9069473`,
PR #145). Między nimi wszedł run `2026-11-30-s09`: jedna zmiana `tester-request-form` (S-09), PR #146, merge `2bbc66d`,
na produkcji. Run nie był poprawką audytu, więc oczekiwany wynik to „bez zmian”. Tryb statyczny, bez sond w runtime.
Nowe ustalenia dotyczące kodu S-09 są w osobnym raporcie z tego samego kroku
(`2026-11-30_tester-request-form.md`), więc ten raport nie liczy nowych ustaleń.

Zakres zmian w kodzie od `9069473` (`git diff --stat 9069473..2bbc66d -- src deploy scripts`, 29 plików): nowe
`src/core/tester/door.ts`, `src/core/mail/tester-mail.ts`, `src/app/api/tester-request/route.ts`,
`src/app/landing/tester-form.tsx`, `src/lib/tester-request.ts`; przeniesienie klasyfikatora etapu SMTP z
`newsletter/operations.ts` (`stageOf`) do `mail/smtp.ts` (`smtpStage`, `smtpCommand`); `public-form.ts` okno `tester`;
ERE `fault` z `tester_request=(failed|uncertain)` (fixtures i wrapper); `ad-ops-root` `cmd_runs` z `tester_request=`;
nowe wiersze w `journal-emitters-scan.test.ts` `TEMPLATES` i `journal-seam.test.ts`.

## 1. TL;DR

- **Brak regresji i brak poprawek.** Żaden plik wskazany w ustaleniach OB-389–OB-406 nie został zmieniony w sposób, który
  dotyka mechanizmu ustalenia. Jedyny ruch: AGENTS.md opisuje teraz trzynaście pól linii dziennej (połowa OB-402).
- **OB-389 (high) nadal otwarte.** `run-backup.ts` `WEEK_FILE = /^\d{4}-W\d{2}\.md$/` i `edition.ts`
  `orphanedEditions` bez zmian; odtworzenie z kopii nadal ukrywa utracony wtorek.
- **Przeniesienie `stageOf` → `smtpStage` jest wierne** (ten sam kod, ten sam porządek warunków); OB-383/`stageOf` z
  poprzednich raportów nie zmienia stanu.
- **Skan emiterów (OB-390) urósł o dwa wiersze `TEMPLATES` dla testera**, nadal ręcznie; fantomowy wiersz
  `newsletter_signup=failed reason=store` został.

## 2. Model przechwytywania

Bez zmian względem raportu źródłowego § 2. Jedyna zmiana kanału: ERE `PORTAL_ERROR_EREs.fault`
(`deploy/engine-line-fixtures.ts`) i kopia w `ai-digest-run.sh` `portal_errors_line` liczą teraz także
`tester_request=(failed|uncertain)`; `ad-ops-root` `cmd_runs` przepuszcza `tester_request=`.

## 3. Zmiany od ostatniego audytu

| # | Waga | Stan | Dowód (2bbc66d) |
|---|---|---|---|
| OB-389 | high | still open | `src/core/run-backup.ts` `WEEK_FILE` nadal tylko `YYYY-Www.md`; `src/core/digest/edition.ts` `orphanedEditions` bez zmian; brak diffu w obu plikach. |
| OB-390 | medium | still open | `journal-emitters-scan.test.ts` `TEMPLATES` nadal ręczne (dodano 2 wiersze `core/tester/door.ts`); wiersz `newsletter_signup=failed reason=store` nadal fantomowy; `CALL` bez zmian. |
| OB-391 | medium | still open | `ai-digest-run.sh` `mode_check`: grep `by=week orphaned=` jest tylko w `friday_alerts` (wiersze z `^(build-digest\|send):`), kontrola nadal nie nazywa `edition-orphaned`. |
| OB-392 | medium | still open | `src/core/db/editions.ts` `unsentBefore` bez granicy; `run-send.ts` bez ścieżki potwierdzenia (`uncertain: … then run send <name>`). |
| OB-393 | medium | still open | `src/core/usage/plan.ts` `parsePlanEvent`: `OTHER_WINDOWS` ustawia `recognised`, `unparsed = 1` tylko gdy `!recognised`. |
| OB-394 | medium | still open | brak konsumenta `plan_unparsed>0` ani `plan_db=unparsed` w wrapperze, `ADVISORY_REASONS` bez nowego powodu. |
| OB-395 | medium | still open | `settings/actions.ts` `removeSubscriberAction`, `run-newsletter.ts` `remove`, `settings-props.ts` bez zmian. |
| OB-396 | low | still open | `doorFailed` ERE nadal tylko `newsletter_unsubscribe=failed`. |
| OB-397 | low | still open | `newsletter/door.ts` bez diffu. |
| OB-398 | low | still open | `src/core/portal/login.ts` `guestsFailed` nadal loguje `guests_db=error` także dla busy. |
| OB-399 | low | still open | `chat/agent.ts` `failedSuccess` bez zmian. |
| OB-400 | low | still open | `src/core/db/usage.ts` `withUsageRead` woła `withReadPass(handle, fn)` bez `head`. |
| OB-401 | low | still open | `ad-ops-root` bez wieku stempli `*-configured`; brak stempla `editions-configured`. |
| OB-402 | low | partial | AGENTS.md mówi teraz „thirteen fields”; `run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]` nadal ogólne, nie nazywa `door_failed` (ani nowego `tester_request`). |
| OB-403 | low | still open | `FRIDAY_SENTENCE["edition-uncertain"]` bez zmian. |
| OB-404 | low | still open | `deploy/engine-line-fixtures.ts` `FRIDAY_OUTCOME_LINES["edition-orphaned"].current` nadal z `edition=2026-W47-5`. |
| OB-405 | low | still open | `friday_alerts` `send-error` bez zmian (akceptowalne). |
| OB-406 | low | still open | kontrola `<name>-db` nadal cicha dla `DB_TOO_OLD`. |

## 4. Tabela przed/po

Brak harnessu sond (oba raporty statyczne), więc nie ma tabeli wyników sond. Porównanie jest odczytem kodu na `9069473`
i `2bbc66d`.

## 5. Metoda i ograniczenia

- **Metoda:** `git diff 9069473..2bbc66d` dla plików przekrojowych (ERE, wrapper, `ad-ops-root`, skan i szew dziennika,
  `smtp.ts`, `newsletter/operations.ts`, `public-form.ts`, `gate.ts`, `proxy.ts`) oraz ponowny odczyt symboli
  wskazanych w każdym ustaleniu (`WEEK_FILE`, `guestsFailed`, `withUsageRead`, `parsePlanEvent`, `unsentBefore`,
  fixture `edition-orphaned`, `ADVISORY_SENTENCE`). Bez podagentów: zakres zmian mały i rozłączny z ustaleniami.
- **Czego nie udowodniono:** brak sond w runtime; dziennika produkcji nie czytano; odtworzenie z § 17 nie ćwiczone.

## Autonomous decisions

- **Weryfikacja bez podagentów:** diff od `9069473` dotyka tylko kodu S-09 i dwóch wspólnych modułów; każde ustalenie
  sprawdzone przez odczyt symbolu. Zmieniłoby się, gdyby diff dotykał plików ustaleń.
- **Dowód w runtime:** nie uruchomiono (prompt kroku: static; profil § 11). Zmieniłoby się przy `--runtime`.
- **OB-402 jako partial, nie fixed:** opis pól poprawiony, zdanie maila nadal ogólne.

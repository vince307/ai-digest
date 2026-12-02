---
type: observability-audit
date: 2026-12-01 23:30
mode: verify
commit: eb619b5
branch: docs/observability-audit-2026-12-01-audit-s09-fixes
dirty_tree: false
areas: [tester-request-form]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault, door_failed and origin_mismatch EREs, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-11-30_tester-request-form.md
findings: { critical: 0, high: 0, medium: 0, low: 0 }
verify_result: { fixed: 3, partial: 0, still_open: 2, total: 5 }
---

# Weryfikacja audytu S-09 `tester-request-form` po runie 2026-12-01-audit-s09-fixes (2026-12-01)

Ten raport sprawdza ponownie pięć ustaleń (OB-407–OB-411) raportu `2026-11-30_tester-request-form.md` (napisanego na
`2bbc66d`). Między nimi wszedł run `2026-12-01-audit-s09-fixes`: jedna zmiana `audit-s09-fixes`, PR #149, merge
`eb619b5`, na produkcji, `deploy/` przeinstalowany. Zmiana (`context/archive/2026-12-01-audit-s09-fixes/change.md`,
tabela „Findings checked against the repo”) celowała w OB-407 (tylko strona alarmu), OB-408 (razem z OB-386), OB-411
(razem z połową OB-402), a ze starszego raportu w OB-389, OB-391, OB-396, OB-404 i follow-up 4 (zdanie `verdict-skew`).
OB-409 i OB-410 zostały poza zakresem decyzją właściciela H-253. Tryb statyczny, bez sond w runtime. Nowe ustalenia są w
osobnym raporcie z tego samego kroku (`2026-12-01_public-doors-portal-errors-mail-editions-after-restore.md`), więc ten
raport nie liczy nowych ustaleń.

Zakres zmian w kodzie od `2bbc66d` (`git diff 350d342..eb619b5 -- src deploy`, kod bez testów):
`src/core/portal/public-form.ts` (`originCause`, wspólne `answer`/`accepted`/`JSON_TYPE`/`NO_STORE`),
`src/core/tester/door.ts` i `src/core/newsletter/door.ts` `handleSubscribe` (`reason=origin cause=<w>`),
`deploy/engine-line-fixtures.ts` (`doorFailed` poszerzone, nowe `originMismatch`, `CHECK_ORPHANED_ERE`, poprawiony
fixture `edition-orphaned`), `deploy/systemd/ai-digest-run.sh` (`portal_errors_line` czternaście pól,
`PORTAL_ORIGIN_MISMATCH_MAX=1`, `check_alerts`, powód kontroli `edition-orphaned`), `src/core/run-notify-failure.ts`
(`portalErrorClauses`, zdania `verdict-skew` i `edition-orphaned`), `src/core/digest/edition.ts` `orphanedEditions`
(argument `weekSentAt`) i jego trzech wołających (`run-build-digest.ts`, `run-send.ts`, `run-check-sent.ts`),
`deploy/README.md` §§ 7, 16, AGENTS.md.

## 1. TL;DR

- **Trzy z pięciu naprawione: OB-407 (high), OB-408 (medium), OB-411 (low).** Zgubiona prośba testera
  (`tester_request=failed|uncertain`) liczy się teraz do `door_failed=` z progiem 1; obecny, obcy `Origin` na dwóch
  wymaganych drzwiach jest osobnym słowem `cause=mismatch` z własnym licznikiem `origin_mismatch=` (próg 1); mail
  ostrzeżenia dopisuje do `portal-errors` zdanie nazywające drzwi, czytane z linii dziennej.
- **Dwa otwarte z decyzji właściciela: OB-409, OB-410 (low).** `capped` i `accepted` testera nadal bez licznika (H-253).
- **Strona odwiedzającego OB-407 bez zmian, celowo.** Przy `uncertain` nadal „Prośba wysłana” i brak magazynu adresu
  (H-254). Ustalenie uznane za naprawione po stronie alarmu, którą raport wskazał jako główny kierunek.
- **Starsze ustalenia objęte zmianą:** OB-386, OB-389, OB-391, OB-396, OB-404 naprawione; OB-402 domknięte (druga połowa).
  Nowa reguła sieroty ma znane luki (fałszywy negatyw po ręcznym ponowieniu wtorku, follow-up 4 zmiany) i jedną
  nieścisłość zdania, opisaną w raporcie audytu (OB-414).

## 2. Model przechwytywania (różnica wobec raportu z 2026-11-30)

- `door.ts` (tester) i `newsletter/door.ts` `handleSubscribe` → `portalLog("…=refused", "reason=origin cause=<absent|null|mismatch>")`
  (`public-form.ts` `originCause`, stałe słowa, nigdy wartość nagłówka).
- `ai-digest-run.sh` `portal_errors_line` drukuje czternaście pól, ostatnie `door_failed=` i `origin_mismatch=`; oba z
  progiem 1 dodają doradczy powód `portal-errors` (mail „ostrzeżenie”, kod 2, stempel zapisany).
- `run-notify-failure.ts` `portalErrorClauses` czyta OSTATNIĄ linię `run: mode=daily portal_errors=` ze stdin alarmu i
  dopisuje zdanie D (`door_failed=` > 0) i O (`origin_mismatch=` > 0).
- Kontrola (`mode_check`, `check_previous`) zamienia wyjście 1 `check-sent` z linią `… sent at <ts> by=week orphaned=<n>`
  na powód `edition-orphaned` (`check_alerts`, grep równy `CHECK_ORPHANED_ERE`).

## 3. Zmiany od ostatniego audytu

| # | Waga | Status | Dowód (symbol) |
|---|---|---|---|
| OB-407 | high | **fixed** (strona alarmu; kopia dla odwiedzającego bez zmian decyzją H-254) | `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` = `^portal: (newsletter_unsubscribe=(failed\|busy)\|tester_request=(failed\|uncertain))( \|$)`; wrapper `portal_errors_line` ten sam wzorzec, `PORTAL_DOOR_FAILED_MAX=1`; wiersze szwu w `journal-seam.test.ts`. `tester/door.ts` `handleTesterRequest` nadal `testerLog("uncertain", …)` → `accepted()` (H-254). |
| OB-408 | medium | **fixed** (dla dwóch drzwi z `required: true`) | `public-form.ts` `originCause` rozróżnia `absent`/`null`/`mismatch`; `tester/door.ts` i `newsletter/door.ts` `handleSubscribe` logują `reason=origin cause=…`; `PORTAL_ERROR_EREs.originMismatch` i wrapper liczą tylko `cause=mismatch`, `PORTAL_ORIGIN_MISMATCH_MAX=1`; runbook § 16. Drzwi potwierdzenia i wypisu (`required: false`) logują nadal `refused` bez przyczyny i poza licznikiem: nowe OB-412 w raporcie audytu. |
| OB-409 | low | **still open** (poza zakresem, H-253) | `public-form.ts` `TABLE.tester` 5 / 60 min; `testerLog("capped", "reason=window")` bez licznika. |
| OB-410 | low | **still open** (poza zakresem) | `accepted` bez pola w linii dziennej ani w `ssh ad-ops status`. |
| OB-411 | low | **fixed** | `run-notify-failure.ts` `portalErrorClauses` + `DOOR_FAILED_CLAUSE` nazywa wypis i prośbę testera, `ORIGIN_MISMATCH_CLAUSE` nazywa `PORTAL_PUBLIC_URL`; testy w `run-notify-failure.test.ts`. Zdania oznaczone DESIGN-GAP do akceptacji właściciela. |

### Starsze ustalenia objęte tą samą zmianą (raport 2026-11-29, verify 2026-11-30)

| # | Waga | Status | Dowód (symbol) |
|---|---|---|---|
| OB-386 | medium | **fixed** (razem z OB-408) | jw. |
| OB-389 | high | **fixed**, z luką | `src/core/digest/edition.ts` `orphanedEditions(week, rows, files, weekSentAt)`: tydzień bez wierszy wydań, którego `sent_at` wypada pn–czw (Warsaw) w tym samym tygodniu ISO, liczy się jako sierota także bez pliku `-2.md`; zestaw plików kopii bez zmian. Luka zapisana przez zmianę: ręczne ponowienie wtorku przesuwa `sent_at` (follow-up 4 w `follow-ups/review-fixes.md`). Zdanie runbooka § 7 poprawione. |
| OB-391 | medium | **fixed** | `ai-digest-run.sh` `check_alerts` (grep `by=week orphaned=[1-9]` w wyjściu kroku) → `check_fail edition-orphaned` w `mode_check` i `check_previous` zamiast `check-sent[-previous]-exit1`. |
| OB-396 | low | **fixed** | `newsletter_unsubscribe=busy` w `doorFailed` (fixtures i wrapper). |
| OB-402 | low | **fixed** (druga połowa) | zdanie `portal-errors` nazywa drzwi (jak OB-411). |
| OB-404 | low | **fixed** | `FRIDAY_OUTCOME_LINES["edition-orphaned"].current` to prawdziwa linia `send:` bez `edition=`. |

Pozostałe otwarte ustalenia raportu 2026-11-29 (OB-390, OB-392–OB-395, OB-397–OB-401, OB-403, OB-405, OB-406) nie były
w zakresie zmiany i nie zostały ponownie sprawdzone w tym kroku (`not re-checked`); `git diff 350d342..eb619b5` nie
dotyka ich plików poza `run-notify-failure.ts`, gdzie zmiana dotyczy tylko zdań `verdict-skew`, `edition-orphaned` i
klauzul `portal-errors`.

## 4. Metoda i ograniczenia

- **Metoda:** pełny `git diff 350d342..eb619b5 -- src deploy` (kod bez testów), ponowny odczyt symboli z tabeli
  ustaleń, porównanie ERE w `engine-line-fixtures.ts` z kopiami w `ai-digest-run.sh` (oba nowe wzorce identyczne),
  odczyt trzech wołających `orphanedEditions` i ścieżki `withEditionsRead` w `run-check-sent.ts` (sklep `busy`/nieczytelny
  daje wyjście 2, nie fałszywą sierotę).
- **Czego nie udowodniono:** brak sond w runtime; nie czytano dziennika produkcji (czy pierwsza dzienna linia po
  reinstalacji ma czternaście pól); nie wysłano maila ostrzeżenia z klauzulami.
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Tryb i zakres:** `--verify` raportu S-09 z promptu kroku; AskUserQuestion pominięte zgodnie z kontraktem runu.
  Zmieniłoby się na życzenie właściciela.
- **OB-407 jako `fixed`, nie `partial`:** raport wskazywał alarm jako główny kierunek, a odpowiedź „niepewne” tylko do
  rozważenia; właściciel ją odrzucił (H-254). Zmieniłoby się, gdyby właściciel cofnął H-254.
- **Starsze ustalenia w osobnej tabeli:** zmiana celowała w nie wprost, więc ich stan jest tu, a nie tylko w raporcie
  audytu. Zmieniłoby się, gdyby orkiestrator chciał verify ograniczony do OB-407–OB-411.
- **Dowód w runtime:** nie uruchomiono (prompt kroku: static). Zmieniłoby się przy `--runtime`.

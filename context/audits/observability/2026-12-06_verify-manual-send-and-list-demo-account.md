---
type: observability-audit
date: 2026-12-06 19:11
mode: verify
commit: 1ab0cabd
branch: docs/observability-audit-2026-12-06-audit-165-fixes
dirty_tree: false
areas: [manual-send-and-list, demo-account]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, daily portal_errors line, engine and wrapper `run:` lines → journald, OnFailure= → notify-failure mail, 09:15 check with CHECK_SENTENCE, ad-ops status/runs, readiness)
previous_report: 2026-12-05_manual-send-and-list-demo-account.md (on the head branch of PR #165, docs/observability-audit-2026-12-04-audit-batch; not merged to main)
findings: { critical: 0, high: 0, medium: 2, low: 12 }
---

# Weryfikacja audytu z 2026-12-05 (ręczna wysyłka i lista, konto demo) po PR #166 (2026-12-06)

Weryfikowany raport: 2026-12-05_manual-send-and-list-demo-account.md z gałęzi PR #165
(docs/observability-audit-2026-12-04-audit-batch), nie z `main`. Poprawka: zmiana `audit-165-newsletter-demo-fixes`
(PR #166, merge `1ab0cab`, wdrożona i przeinstalowana 2026-12-06, prod-verify exit 0). Tryb statyczny: każde ustalenie
sprawdzone ponownym czytaniem kodu na `1ab0cabd`; raport nie miał harnessu sond, więc nie ma tabeli sond przed/po.
Liczby we frontmatter to ustalenia raportu z 2026-12-05 **wciąż otwarte** po weryfikacji: 2 medium (OB-435, OB-439)
i 12 low (OB-438, OB-440–OB-450, w tym OB-443 jako `changed`).

## 1. TL;DR

- **Cztery ustalenia z zakresu PR #166 naprawione:** OB-433 (high), OB-434, OB-436, OB-437 (medium). Dowody w § 7.
- **OB-443 zmienione:** `sent_at` niesie teraz czas potwierdzenia, ale potwierdzenie nadal nie zostawia śladu w dzienniku
  ani kolumny `confirmed_at` (świadomie: migracja odrzucona, `DB_TOO_NEW` przy wycofaniu).
- **Otwarte bez zmian:** OB-435, OB-439 (medium) i dziesięć low (OB-438, OB-440–OB-442, OB-444–OB-450) — wszystkie z
  wpisem `Trigger:` w `follow-ups/review-fixes.md` zarchiwizowanej zmiany.
- **Starsze odroczone:** OB-414, OB-409, OB-410 bez zmian; OB-401 zawężone (doszedł `demo`), reszta otwarta.

## 2. Model przechwytywania

Bez zmian względem raportu z 2026-12-05 (§ 2 tamtego raportu). Nowe elementy po #166: linia
`run: mode=check demo_db=<w>` (`deploy/systemd/ai-digest-run.sh` `portal_line`), powody `demo-db`, `demo-lost`,
`newsletter-partial` (`mode_check`), klucz `portal_demo_db=` (`deploy/ops/ad-ops-root` `portal_state`), grupa demo w
`scripts/prod-verify.sh`, linie `portal: demo_db=busy|unavailable` z propsów właściciela, test wiązania nazw
`deploy/readiness-names.test.ts`.

## 3. Co trafia do dziennika i do alarmu (statycznie, przed → po)

| Kształt awarii | Przed (#165) | Po (#166) |
|---|---|---|
| `send --confirm` po > 36 h od startu wysyłki | `sent_at` = start → lista i kontrola `stale`, cisza | `sent_at` = czas potwierdzenia; linia `list: systemctl start … (within 36 h)`; zdanie `edition-uncertain` mówi „uruchom listę” |
| `send --confirm` w trakcie wysyłki | możliwy `sent_at` na niedoręczonym wydaniu | odmowa `not confirmed: run active (mode=…)`, exit 1 |
| Lista przerwana po części adresów | kontrola `ok` | `newsletter_check=partial reason=left\|started` → `newsletter-partial` (alarm) |
| `demo.db` uszkodzony / za nowy | nigdzie | `demo-db` w kontroli, `portal_demo_db=` w status, prod-verify exit 1/3, linia `demo_db=unavailable` (liczona w `faults=`) |
| `demo.db` utracony po `ok` | „0 kontaktów” | `demo-lost` (stempel `demo-configured`) |
| Link demo nie wyszedł po 202 | tylko `faults=` (próg 3) | `door_failed=` (próg 1) + zdanie |
| Odmowa próbki `reason=config\|file\|compose` | nigdzie | `faults=` |

## 4. Systemowe przyczyny źródłowe — stan

1. **Strażnicy „czy”, nie „ile i kiedy”** — usunięta dla listy (OB-433, OB-434). Zostaje ślad potwierdzenia (OB-443).
2. **Słowa stanu bez eskalacji** — bez zmian (OB-435, OB-442, OB-448).
3. **Ręczne podłączanie nowego sklepu** — złagodzona: `deploy/readiness-names.test.ts` wiąże nazwy sklepów readiness z
   wrapperem, `ad-ops-root` i `prod-verify.sh`. Lista drzwi w `doorFailed` nadal ręczna.
4. **Linia powodów kontroli tylko na końcu** — bez zmian (OB-438).
5. **Przepisanie do `run:` gubi tożsamość** — bez zmian (OB-440, OB-441).

## 5. Ustalenia

Brak nowych ustaleń w trybie weryfikacji; stany w § 7.

## 6. Zalecana kolejność poprawek

Bez zmian względem § 6 poprzedniego raportu, pozycje 1, 2 i 4 zamknięte. Następne: OB-435 + OB-442 (stempel „since”),
OB-439 + OB-449 przed `PORTAL_DEMO=1`, OB-438.

## 7. Zmiany od ostatniego audytu

| Wcześniejsze id | Stan | Dowód |
|---|---|---|
| OB-433 (high) | **fixed** | `src/core/run-send.ts` `runConfirm`: `const at = deps.now()`; `editions.markSent(label, at)`, `mirror.sent(week, at, …)`, `store.markSent(week, at)` (czas potwierdzenia, nie `sendStartedAt`); odmowa przy `runActiveMarker` ≠ null; linia `list: systemctl start ai-digest-newsletter.service (within 36 h)`; `src/core/run-notify-failure.ts` `FRIDAY_SENTENCE["edition-uncertain"]` kończy się „Po `send --confirm` albo ręcznym `send` uruchom listę w ciągu 36 h”. Okno listy (`check.ts`, `deliver.ts` `LIST_STALE_MS`) liczy od `sent_at`, więc od potwierdzenia. Testy w `run-send.test.ts`. |
| OB-434 | **fixed** | `src/core/newsletter/check.ts` `runCheck`: oczekiwani = `confirmedTokensAtOrBefore` → `subscriberKey`, stany = `deliveryStates`; brak wiersza → `result=partial reason=left`, wiersz `started` → `reason=started`, exit 1; `ai-digest-run.sh` `mode_check` `check_fail newsletter-partial`; `CHECK_SENTENCE["newsletter-partial"]`; `INTRO["ai-digest-newsletter.service"]` nie obiecuje już ponowienia 07:30 w każdym przypadku. ERE w obu kopiach zna `partial`. |
| OB-435 | still open | `check_alerts` i `mode_check`: `unknown\|busy\|unavailable\|predates` nadal bez alarmu i bez stempla; follow-up „Not taken”. Słowo `newsletter_sends_db=error` nazwane w `STATE_WORDS` (`journal-emitters-scan.test.ts`) z uzasadnieniem — to zamyka część #8 z audit-batch, nie OB-435. |
| OB-436 | **fixed** | `ai-digest-run.sh`: `portal_ready` czyta `demo_db=*`, `portal_line` drukuje `run: mode=check demo_db=…`, `mode_check` `check_fail demo-db` (poza `ok\|absent\|unknown\|DB_TOO_OLD`), `portal_lost_store demo`; `ad-ops-root` `portal_state` `portal_demo_db=`; `prod-verify.sh` grupa `dkeys=(portal_demo_db)` (`chat_class`); `src/app/guests/guests-props.ts` `contactsProps` i `src/app/dashboard/demo-tile.tsx` `demoTileFor` logują `demo_db=busy\|unavailable`; fixture `deploy/readiness-fixtures.ts` odwrócony (`checkReasons: ["demo-db"]`); `CHECK_SENTENCE["demo-db"]`. Produkcja po reinstalu: `portal_demo_db=absent` (run-log). |
| OB-437 | **fixed** | `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.doorFailed` i kopia `door_failed=` w `portal_errors_line` zawierają `demo_request=failed`; `DOOR_FAILED_CLAUSE` nazywa link demo. |
| OB-438 | still open | `ai-digest-run.sh` w `step`: `run docker rm -f "ai-digest-run-$name"` nadal bez `timeout` (dwa miejsca); linia `alert=` nadal na końcu `mode_check`. |
| OB-439 | still open | `src/core/demo/door.ts` `capped reason=window\|global` bez pola w linii dziennej; follow-up trigger: `PORTAL_DEMO=1`. |
| OB-440 | still open | `check_alerts` bez `db=`/kodu; follow-up trigger: następna edycja `check_alerts`. |
| OB-441 | still open | `src/core/newsletter/deliver.ts`: `stopped = smtpStage(e) === "auth" ? "auth" : "conn"` bez `smtp=`/Name CODE. |
| OB-442 | still open | `portal_url_line` nietknięte. |
| OB-443 | changed | `sent_at` = czas potwierdzenia (część OB-433); nadal brak `confirmed_at` i linii `logger` — tylko stdout operatora. Decyzja zmiany: bez migracji (wycofanie dałoby `DB_TOO_NEW`). |
| OB-444 | still open | `deliver.ts` `catch {}` wokół `deadCount`; `src/core/demo/sample.ts` trzy `catch {}` wokół rozliczenia slotu. |
| OB-445 | still open | `sample.ts` `reason=store` bez `db=`. |
| OB-446 | still open | `src/core/portal/login.ts` `demoFailed`: `demo_db=error` także dla busy (propsy właściciela logują już `demo_db=busy`, ścieżka logowania nie). |
| OB-447 | still open | `caller=demo` nadal nieliczony; bez zmian w `client-error.ts`/`caller.ts`. |
| OB-448 | still open | `ai-digest-run.sh` `demo-prune`: `if ((rc != 0)); then add_reason demo-prune; fi` bez rozróżnienia `predates`. |
| OB-449 | still open | `src/core/db/demo.ts` liczy tylko `entries > 0`; brak `pending=`. |
| OB-450 | still open | `src/app/landing/demo-entry.tsx` `.catch(() => undefined)`; brak deduplikacji `refused reason=disabled`. |
| OB-414 | still open | `src/core/digest/edition.ts` `orphanedEditions` / `ORPHAN_WEEKDAYS` bez zmian; follow-up audit-batch § 1 (trigger nieodpalony). |
| OB-401 | changed | `portal_lost_store` obejmuje teraz guests, newsletter **i demo**; brak wieków stempli w status i słowa `absent` w prod-verify dla starszych sklepów — reszta otwarta (follow-up audit-165 „#2 rest”). |
| OB-409 | still open | `tester_request=capped` nadal poza linią dzienną (14 pól bez zmian). |
| OB-410 | still open | brak liczby `accepted` testera; jak OB-409. |

## 8. Metoda i ograniczenia

- Ponowne czytanie: diff `f185e03..1ab0cab` (39 plików) oraz bieżący kod każdej cytowanej lokalizacji; follow-upy
  zmian `2026-12-04-audit-batch-2026-12` i `2026-12-06-audit-165-newsletter-demo-fixes`.
- **Nie udowodniono:** brak sond runtime; pierwszy prawdziwy `newsletter_check=partial`, `demo-db`, `demo-lost` na
  produkcji jeszcze nie wystąpił (dowody z fałszywego dockera i testu instalatora; impl-review F7); drzwi demo w
  produkcji zamknięte, więc OB-437 nie widziało prawdziwego `demo_request=failed`.

## Autonomous decisions

- **Plik do weryfikacji** z gałęzi PR #165 (prompt kroku), nazwany w treści, nie jako ścieżka w repozytorium.
- **Dowód w runtime:** nie (prompt kroku: static; poprzedni raport nie miał harnessu sond).
- **OB-443 jako `changed`, nie `fixed`:** główny skutek (okno listy) usunięty, ale ślad potwierdzenia nadal tylko na
  stdout. Zmieniłoby się, gdyby właściciel uznał stdout za wystarczający ślad.
- **OB-401 jako `changed`:** zakres zawężony o demo, rdzeń (wieki stempli) otwarty.

---
type: observability-audit
date: 2026-11-29 23:40
mode: audit
commit: 9069473
branch: docs/observability-audit-2026-11-29-audit-fixes
dirty_tree: true
areas: [newsletter-unsubscribe-public-doors, store-words-readiness, edition-alarm-reasons]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault and door_failed EREs, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-11-29_verify-plan-usage-meter-guest-access-action-messages-item-chat-below-two-weekly-editions-newsletter-signup.md
findings: { critical: 0, high: 1, medium: 6, low: 11 }
---

# Audyt wąski kodu poprawki `audit-m3-fixes` (wypis i drzwi publiczne, słowa magazynów i gotowość, powody alarmu wydań) (2026-11-29)

Ten audyt zamyka run `2026-11-29-audit-fixes`. Obejmuje tylko kod, który dodała albo zmieniła zmiana `audit-m3-fixes`
(`git diff a6743ad..9069473`, 58 plików), i ścieżki, które ten kod bezpośrednio woła. Ustalenia raportu źródłowego
(OB-345–OB-388) nie są tu powtarzane; ich stan jest w raporcie weryfikacji z tego samego kroku. Tryb statyczny. Nowe id
OB-389–OB-406 (najwyższe użyte: OB-388).

## 1. TL;DR

- **Brak nowych critical.** Poprawka jest spójna tam, gdzie test szwu pilnuje równości: kopie ERE, `FRIDAY_SENTENCE`
  vs wrapper, parsery readiness w `ad-ops-root` i wrapperze, klasy słów w `prod-verify.sh`.
- **Wykrywanie utraty wydań nie przetrwa odtworzenia (OB-389, high).** `orphanedEditions` szuka `digest/<w>-2.md`,
  a kopia (`run-backup.ts` `WEEK_FILE`) nigdy nie zawiera plików wydań. Po odtworzeniu (§ 17) tydzień znowu czyta się
  jako zwykły „wysłany”, exit 0.
- **Liczone, ale niediagnozowalne (OB-395, OB-390).** Poprawka dopisała do `fault` linie, które nie niosą przyczyny
  (`newsletter_admin=remove result=failed`, `newsletter_db=unavailable` z `/settings`). Skan emiterów nie widzi słów
  budowanych w szablonach, a jeden jego wiersz opisuje linię, której kod nie drukuje.
- **Nowe liczniki bez konsumenta (OB-393, OB-394).** `plan_unparsed=` i `plan_db=unparsed` nie trafiają do żadnego
  alarmu. Zmiana nazw okien `five_hour`/`seven_day` przy zachowanych innych oknach daje `plan_unparsed=0`.
- **Słownik busy/error nierówny (OB-396, OB-398, OB-399).** Busy wypisu nie jest liczony wcale, a busy `guests.db`,
  ucięte i odmówione odpowiedzi czatu liczą się jako błędy.

## 2. Model przechwytywania

Jak w raporcie weryfikacji § 2 (`9069473`): `portalLog` → journald; dzienny `portal_errors_line` (13 pól, `fault` próg 3,
`door_failed` próg 1); readiness `optionalStoreLines` → `ssh ad-ops status` `portal_*_db` → `prod-verify.sh` i kontrola
(`<name>-db`, `portal_lost_store`); piątek i wtorek: `friday_alerts`/`mode_friday` → `run: mode=<m> alert= reasons=` →
`notify-failure` (`FRIDAY_REASONS_LINE_RE`, `FRIDAY_SENTENCE`).

**Założenia (poza repozytorium, niepotwierdzone):** journald i `OnFailure=` działają; timer wtorkowy wyłączony;
`backup_people=disabled`; `guests.db` i `newsletter.db` na produkcji `absent` (więc stemple `*-configured` nieuzbrojone).

## 3. Co trafia do dziennika i do alarmu (statycznie)

| Kształt awarii | Odpowiedź / ekran | Journald | Alarm |
|---|---|---|---|
| Odtworzenie z kopii po wysłanym wtorku | piątek „already sent” | zwykła linia | **nigdy** (OB-389) |
| Wpis zablokowany przez zawieszonego pisarza (busy > 5 s) | „Spróbuj ponownie” | `newsletter_unsubscribe=busy` | **nigdy** (OB-396) |
| Błąd magazynu przy usunięciu subskrybenta przez właściciela | błąd w formularzu | `newsletter_admin=remove result=failed` bez przyczyny | `portal-errors`, bez przyczyny (OB-395) |
| SDK zmienia nazwy okien planu | kafle „nieaktualny” → „brak odczytu” | `plan_unparsed=0` | **nigdy** (OB-393) |
| Kształt zdarzeń planu nieczytelny | jw. | `plan_unparsed=<n>` | **nigdy** (OB-394) |
| Tydzień osierocony, kontrola w poniedziałek | — | `missed: … run build-digest and send by hand` | `check-sent-previous-exit1`, błędna instrukcja (OB-391) |
| Niepewne wydanie, mail jednak doszedł | — | `uncertain:` co przebieg | `edition-uncertain` co przebieg, bez wyjścia (OB-392) |

## 4. Systemowe przyczyny źródłowe

1. **Liczniki i słowa dochodzą szybciej niż konsumenci.** `plan_unparsed`, `plan_db=unparsed` (`usage/record.ts`
   `bindPlan`), `by=week orphaned=` w `mode_check` i stemple `*-configured` w `ad-ops status` nie mają odbiorcy.
   Wyjaśnia: OB-391, OB-393, OB-394, OB-401.
2. **Kanał przyczyny podłączony tylko do drzwi publicznych.** `onFault`/`onReason` z `withWriter` dostaje `door.ts`, a nie
   `removeSubscriberAction`, CLI `remove` ani `subscriberCounts`. `head` z `withReadPass` jest podawany magazyn po
   magazynie, więc `usage.db` został pominięty. Wyjaśnia: OB-395, OB-400.
3. **Testy sprawdzają przykładowe linie, nie unie słów, które kod emituje.** `journal-emitters-scan.test.ts` `CALL`
   pomija nagłówki z `$`, `TEMPLATES` jest ręczny; fixture `edition-orphaned` to linia, której `send` nie drukuje.
   Wyjaśnia: OB-390, OB-404.
4. **Słownik busy/error ustalany per magazyn.** `newsletter_db=busy` jest stanem, `guests_db=error` dla
   `SQLITE_BUSY` jest błędem, a busy na drzwiach wypisu nie jest niczym. Wyjaśnia: OB-396, OB-397, OB-398, OB-399.
5. **Wykrywanie oparte na pliku, który procedura odtworzenia usuwa.** `orphanedEditions` wymaga `digest/<w>-2.md`,
   a `run-backup.ts` `WEEK_FILE` i runbook § 17 go pomijają. Wyjaśnia: OB-389.

## 5. Ustalenia według obszarów

### 5.1 Wypis z newslettera i drzwi publiczne

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-390 | `src/core/portal/journal-emitters-scan.test.ts` `CALL` (nagłówki z `$` pomijane), `TEMPLATES` (ręczna lista; wiersz `newsletter_signup=failed reason=store`, którego kod nie drukuje, prawdziwa linia to `newsletter_signup=unavailable reason=store`); `journal-seam.test.ts` wiersz FAULT `newsletter_db=error \| SqliteError SQLITE_BUSY` (po poprawce niemożliwy) | coverage-gap | medium | Skan, który miał gwarantować, że każdy emiter porażki jest liczony, nie widzi `doorLog(kind, word)`, `signupLog`, `settings_preview=${outcome}` (`settings/preview.ts`), `share_generate=${outcome}` (`chat/share.ts`), `engine_db=${state} code=`, `settings_db=${state.state}`. Nowe słowo porażki w szablonie przejdzie niezauważone, a `failed reason=auth\|limit` podglądu i udostępnienia już dziś nie są liczone. | Eksportować unie słów (`as const`) i testować każde `head+word` wobec `fault` albo `STATE_WORDS`; zastąpić fantomowy i nieaktualny wiersz prawdziwymi liniami. |
| OB-395 | `src/app/settings/actions.ts` `removeSubscriberAction`, `src/core/run-newsletter.ts` `remove` (bez `onFault`/`onReason`); `src/app/settings/settings-props.ts` `subscribersView` (`newsletter_db=${c.state}`), `newsletter/operations.ts` `subscriberCounts` (gubi `code`) | identity-lost | medium | Poprawka uczyniła te linie liczonymi (`fault`), ale nie dała im przyczyny. Właściciel dostaje `portal-errors` i nie odróżni CORRUPT od READONLY. `DB_TOO_OLD` po wdrożeniu nowej migracji liczy się jako błąd przy każdym renderze `/settings` (dedup 60 s), choć kontrola traktuje to słowo jako ciche. | Podać `onFault` i `onReason` z obu wywołań; `code` w `CountsView`, `newsletter_db=unavailable code=<C>`, bez liczenia `DB_TOO_OLD`. |
| OB-396 | `src/core/newsletter/door.ts` `onStoreFault` + `doorLog(kind, "busy")`; `doorFailed` ERE (`deploy/engine-line-fixtures.ts`, wrapper) | coverage-gap | low | Busy (blokada pisarza > 5 s, `open.ts` `busy_timeout`) daje `newsletter_unsubscribe=busy` i stronę błędu. Nie liczy go ani `fault`, ani `door_failed`. Zawieszony pisarz (CLI, prune) odrzuca każdy wypis po cichu; przed poprawką był to liczony `newsletter_db=error \| SQLITE_BUSY`. | `door_failed` liczy też `newsletter_unsubscribe=busy` (albo ≥ 2 dziennie). |
| OB-397 | `door.ts` `handleDoor` (linia magazynu + linia drzwi) | noise | low | Jeden błąd magazynu przy potwierdzeniu albo wypisie daje dwie liczone linie, więc dwa kliknięcia jednej osoby przekraczają `faults` 3. Zapis liczy ten sam błąd raz. | Liczyć jedną z dwóch linii albo opisać podwójne liczenie przy progu. |
| OB-402 | `src/core/run-notify-failure.ts` `ADVISORY_SENTENCE["portal-errors"]`; AGENTS.md „twelve fields” | missing-context | low | Nieudany wypis daje ogólne „ostrzeżenie” `portal-errors`, które nie nazywa drzwi, najpóźniej po 24 h. AGENTS.md opisuje 12 pól, a linia ma 13 (`door_failed=`). | Zdanie wskazujące `door_failed>0`; aktualizacja opisu pól. |

### 5.2 Słowa magazynów i gotowość portalu

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-393 | `src/core/usage/plan.ts` `parsePlanEvent` (`OTHER_WINDOWS`, `recognised`); wywołania w `summarise/agent.ts`, `chat/agent.ts`, `settings/preview-agent.ts`; `run-summarise.ts` (`planEvents` liczy tylko zdarzenia przekazane do `onPlan`) | coverage-gap | medium | Gdy SDK zmieni nazwy `five_hour`/`seven_day`, ale zachowa `seven_day_opus` lub `overage`, zdarzenie jest „rozpoznane”, `readings=[]`, `unparsed=0`, a `onPlan` nie jest wołany. Linia nocna drukuje `plan_events=0 plan_unparsed=0`, jak przy braku zdarzeń. To ten sam tryb awarii co OB-354. | `unparsed` zawsze, gdy żadne z dwóch okien planu nie dało odczytu; `planEvents` dla każdego `rate_limit_event`. |
| OB-394 | `run-summarise.ts` (`plan_unparsed=`); `src/core/usage/record.ts` `bindPlan` (`loggedUnparsed`, raz na wiązanie; pomija `note.unparsed`, gdy są odczyty) | logged-not-captured | medium | Nowe sygnały zmiany SDK czyta tylko człowiek. Żadne ERE, powód doradczy ani klucz statusu nie czyta `plan_unparsed>0` ani `plan_db=unparsed` (zadeklarowany stan w skanie). Kafle przechodzą do „brak odczytu” bez maila. | Doradczy powód dzienny przy `plan_unparsed>0`; `bindPlan` loguje także częściowe odczyty. |
| OB-398 | `src/core/portal/login.ts` `guestsFailed` | noise | low | `guests_db=error` także dla `SQLITE_BUSY`, a to słowo jest w `fault`. Chwile busy (np. CLI `pnpm run guests` przy logowaniu gościa) liczą się do progu 3. Ta sama poprawka nazywa `newsletter_db=busy` stanem. | `guests_db=busy op=<w>` dla `isBusy(e)`. |
| OB-399 | `src/core/chat/agent.ts` `failedSuccess` → `turn.ts` (`finish("error","error")`) → `chat/status-copy.ts` `GENERIC_ERROR` | noise | low | `stop_refusal`, `stop_max_tokens` i `empty` to wynik treści, nie błąd, a liczą się jako `chat_turn=error` (próg 3). W panelu wszystkie trzy mają „Nie udało się dokończyć odpowiedzi.”, choć częściowy tekst zostaje. | Wyłączyć te przyczyny z `fault` (osobny licznik informacyjny); kopia dla uciętej odpowiedzi jako DESIGN-GAP. |
| OB-400 | `src/core/db/usage.ts` `withUsageRead` (`withReadPass` bez `head`, `code` gubiony); `status/usage.ts` `readUsageStatus` | identity-lost | low | Nieklasyfikowany błąd `usage.db` jest logowany jako `engine_db=error`; sklasyfikowany daje „Niedostępne” bez linii. Plan ma `plan_db=<state> \| CODE`, a usage nie. | `head: "usage_db=error"`, `code` i jedna linia z dedupem; `head` obowiązkowy w `withReadPass`. |
| OB-401 | `deploy/systemd/ai-digest-run.sh` `portal_lost_store` (tylko guests i newsletter, uzbrajane tylko przez kontrolę 09:15); `deploy/ops/ad-ops-root` (brak wieku stempli `*-configured`); `scripts/prod-verify.sh` (`absent` cicho) | coverage-gap | low | Magazyn utworzony i utracony przed kolejną kontrolą nie alarmuje. Agent nie widzi, czy alarm jest uzbrojony. Wdrożenie, które gubi `guests.db` (zły montaż), przechodzi `prod-verify` i wychodzi dopiero rano. `editions.db` nie ma stempla wcale. | Wiek stempli w `ad-ops status`; notatka `prod-verify` dla `absent` przy stemplu; stempel `editions-configured`. |
| OB-406 | `ai-digest-run.sh` kontrola `<name>-db` (`DB_TOO_OLD` cicho dla `plan_db`/`guests_db`) | config | low | Czytniki tylko do odczytu odpowiadają „niedostępne” dla innej wersji. Jeśli żaden pisarz nie migruje pliku, kafle planu i logowanie gościa degradują bez alarmu. | `DB_TOO_OLD` cicho tylko przez N h po wdrożeniu, potem alarm. |

### 5.3 Piątkowe i wtorkowe wydania: powody alarmu

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-389 | `src/core/digest/edition.ts` `orphanedEditions` (wymaga `digest/<week>-2.md`); `src/core/run-backup.ts` `WEEK_FILE = /^\d{4}-W\d{2}\.md$/`; `deploy/README.md` § 17 (odtworzenie odsuwa `digest/`) i zdanie „wydania odtwarza się z plików `digest/<etykieta>.md`” | coverage-gap | **high** | Odtworzenie z kopii zastępuje `digest/` snapshotem bez plików `-2.md`/`-5.md`. Rollback jest wyłączony decyzją H-145, więc wykrywanie działa tylko przy usunięciu `editions.db` na miejscu. Po odtworzeniu tydzień z wysłanym wtorkiem znowu czyta się jako jedno wydanie „już wysłane”: piątek `already sent; nothing added`, exit 0, `check-sent` zielony. To cicha utrata z OB-376, bez zmian dla jej głównej ścieżki. Runbook wskazuje pliki, których kopia nie zawiera. Sprawdzone ręcznie. | Sygnał przetrwający odtworzenie: `sent_at` wiersza tygodnia we wtorek (Warszawa) bez wierszy wydań, albo pliki wydań w kopii (z `SNAP_FILE_RE` skryptu pull), albo stempel poza `root/data`; poprawić zdanie runbooka. |
| OB-391 | `src/core/run-check-sent.ts` (osierocony → exit 1); `ai-digest-run.sh` `mode_check` `check_previous` | flattened-response | medium | Exit 1 dla osieroconego tygodnia jest w kontroli `check-sent-exit1`, a w poniedziałek `check-sent-previous-exit1` z linią „previous week not sent; run build-digest and send by hand”. Tydzień był wysłany; ręczne `send` znowu drukuje `orphaned`. Brak grepa `by=week orphaned=`, alarm co dzień do końca tygodnia ISO. `check-sent --tuesday` w tej samej sytuacji daje exit 0. | Grep `^check: .* by=week orphaned=[1-9]` → powód `edition-orphaned` w kontroli; osobna linia zamiast `missed`; krok czyszczenia w runbooku. |
| OB-392 | `src/core/run-send.ts` `refuse` (uncertain); `src/core/db/editions.ts` `unsentBefore` (bez granicy daty); `FRIDAY_SENTENCE["edition-uncertain"]` | noise | medium | Niepewne wydanie zostaje w `unsentBefore` na zawsze, więc każdy kolejny wtorek i piątek mailuje `edition-uncertain`. Jeśli mail jednak doszedł, jedynym wyjściem jest duplikat wysyłki; nie ma odpowiednika `confirmUncertain` z udostępniania. | `send --confirm <etykieta>` (oznacz bez wysyłki) albo granica N tygodni; zdanie wskazuje tę ścieżkę. |
| OB-403 | `FRIDAY_SENTENCE["edition-uncertain"]` („Wcześniejsze wydanie…”) vs `run-send.ts` `refuse` | missing-context | low | Powtórka 07:30 po wysyłce 06:00, która zgubiła odpowiedź, drukuje `uncertain:` dla bieżącego wydania, a mail mówi o „wcześniejszym”. Porażka 06:00 sama poszła bez powodu (OB-337), więc to pierwsza nazwana linia i jest myląca. | „wydanie (bieżące lub wcześniejsze)” albo osobne `older-uncertain`. |
| OB-404 | `deploy/engine-line-fixtures.ts` `FRIDAY_OUTCOME_LINES["edition-orphaned"].current` vs `run-send.ts` (sufiks tylko dla celu tygodniowego) | config | low | Fixture ma `edition=2026-W47-5 … orphaned=1`, a `send` drukuje sufiks tylko bez `edition=`. Dziś `.*` dopasowuje oba; zawężenie ERE zepsuje się po cichu, a test dowodzi linii niemożliwej. | Prawdziwa linia jako fixture plus fixture linii `build-digest`. |
| OB-405 | `friday_alerts` `send-error` | missing-context | low | `send-error` łączy `cannot start the send` (słowa poprzedniego obrazu) z nieoczekiwanym `error:` bieżącego obrazu. Z `reasons=` nie da się ich odróżnić; przyczyna jest na końcu linii `send:`. | Akceptowalne; ewentualnie osobne tokeny. |

## 6. Zalecana kolejność poprawek

1. **OB-389:** sygnał utraty wydań odporny na odtworzenie (najtańszy: `sent_at` tygodnia we wtorek bez wierszy wydań),
   razem z poprawką zdania runbooka. Ograniczenie: bez nowego alarmu dla poprzedniego obrazu po rollbacku (H-145).
2. **OB-391 + OB-392:** kontrola nazywa `edition-orphaned`; ścieżka potwierdzenia niepewnego wydania bez wysyłki.
3. **OB-390:** skan emiterów po uniach słów; zamyka też resztę OB-346.
4. **OB-395 + OB-400:** przyczyna na liczonych liniach właściciela i `usage.db` (`head` obowiązkowy).
5. **OB-393 + OB-394:** licznik nieodczytanych zdarzeń planu z konsumentem.
6. **OB-396–OB-399:** jeden słownik busy/error/treść dla wszystkich magazynów i czatu.
7. Reszta drobnych (OB-401–OB-406).

## 7. Zmiany od ostatniego audytu

Obszary to kod nowy w tym runie. Stan wszystkich 44 ustaleń raportu źródłowego (PR #141) jest w raporcie weryfikacji
`2026-11-29_verify-plan-usage-meter-…-newsletter-signup.md` z tego kroku: 8 naprawionych, 12 częściowo, 24 otwarte. Nowe
ustalenia, które poszerzają stare: OB-389 i OB-391 (OB-376), OB-392 i OB-403 (OB-377), OB-390 (OB-346), OB-393 i OB-394
(OB-354), OB-395 (OB-387, OB-388).

## 8. Metoda i ograniczenia

- **Agenci:** trzej audytorzy obszarowi, tylko odczyt, równolegle, ograniczeni do `git diff a6743ad..9069473` i ścieżek
  wołanych. Audytor przekrojowy nie był uruchomiony: przekrojowy kod tej zmiany (ERE, readiness, `withReadPass`) jest
  w obszarze 2. Ustalenia przekrojowe weryfikatorów (skan emiterów, busy gości, `DB_TOO_OLD`) scalono tutaj.
- **Sprawdzone ręcznie:** `run-backup.ts` `WEEK_FILE` i `orphanedEditions` (OB-389); regex `CALL` i `TEMPLATES` skanu
  (OB-390); bajtowa równość `fault` ERE w fixtures i wrapperze oraz `PORTAL_DOOR_FAILED_MAX=1`.
- **Scalone duplikaty:** słabość skanu zgłosili weryfikator 5.6–5.7 i audytor obszaru 1 (jeden wpis OB-390); busy
  `guests.db` weryfikator 5.1–5.3 i audytor obszaru 2 (OB-398); liczniki planu bez konsumenta dwóch agentów (OB-394);
  ucięte odpowiedzi czatu jako błąd dwóch agentów (OB-399); kontrola i osierocony tydzień dwóch agentów (OB-391).
- **Pozytywnie sprawdzone:** kopie ERE pilnowane bajtowo (`ai-digest-run.test.ts`); zbiory `check_fail` i
  `FRIDAY_SENTENCE` równe; `portalLog` nie rzuca, więc `onStoreFault` nie psuje odpowiedzi drzwi; ogony tylko
  `Name CODE` (`describeDbError`), bez adresu i tokenu; `stageOf` zgodne z nodemailer; readiness nie tworzy plików
  (`existsSync` przed `openReadOnly`, uchwyt zamykany w `finally`); `prod-verify.sh` brak kluczy = notatka; reguła
  osierocenia nie daje fałszywych alarmów przy wyłączonym wtorku i po roll-forward.
- **Czego nie udowodniono:** brak sond w runtime; zachowanie realnego przekaźnika SMTP przy odmowie polityki na RCPT;
  rzeczywisty kształt `rate_limit_event` po aktualizacji SDK; czy odtworzenie z § 17 przebiega dokładnie jak w runbooku
  (nie ćwiczone na serwerze); dziennika produkcji nie czytano.
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** z argumentów kroku („wypis z newslettera i drzwi publiczne”, „słowa magazynów i gotowość portalu”,
  „piątkowe i wtorkowe wydania: powody alarmu”); AskUserQuestion pominięte zgodnie z kontraktem runu. Zmieniłoby się
  na życzenie właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono (prompt kroku: static; profil § 11 `RUN_AUDIT=static`). Zmieniłoby się
  przy `--runtime`.
- **Audytor przekrojowy pominięty:** zakres wąski, przekrojowy kod zmiany mieści się w obszarze 2, a weryfikatorzy
  przejrzeli `fault` ERE i skan. Zmieniłoby się przy pełnym audycie.
- **Waga OB-389 high, nie critical:** potrzebna sekwencja wtorek wysłany → piątek nieudany (który alarmuje) →
  odtworzenie z kopii, a wtorkowy timer jest na produkcji wyłączony. Zmieniłoby się po włączeniu wtorku i pierwszym
  odtworzeniu.
- **OB-383 (odmowa RCPT całego przekaźnika):** zostawione jako reszta starego ustalenia w raporcie weryfikacji, nie jako
  nowe id.
- **Numeracja:** OB-389–OB-406 bez luk.

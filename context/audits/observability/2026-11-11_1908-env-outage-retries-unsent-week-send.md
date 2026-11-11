---
type: observability-audit
date: 2026-11-11 19:08
mode: audit
commit: c14c7a5
branch: docs/observability-audit-2026-11-11-fix-env-unsent
dirty_tree: false
areas: [env-outage-retries, unsent-week-send]
area_source: arguments
runtime_proof: not-run
error_tracker: none (exit codes, stdout/stderr, wiersze w tabelach transcripts/summary_failures/digests; GitHub Actions tylko dla deployu)
previous_report: context/audits/observability/2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md
findings: { critical: 0, high: 1, medium: 5, low: 3 }
---

# Audyt obserwowalności — awaria środowiska w transcripts/summarise, zaległe tygodnie w send (2026-11-11)

Obszary (z argumentów), zamknięcie runu `2026-11-11-fix-env-unsent` (zmiana `env-failures-and-unsent-week`, PR #39, merge `c14c7a5`):

- **env-outage-retries**: `transcripts` i `summarise` przy awarii środowiska (blokada IP YouTube, 529/5xx Claude, sieć): próby nie są zużywane, partia staje, awaria jest widoczna. Kod: `src/core/pending-failures.ts` `createPendingFailures` (reguła R), `src/core/run-transcripts.ts` `runTranscripts` (`settle`, `pending`, `uncounted=`), `src/core/db/transcripts.ts` `recordAttempt` (`count: false`) i `countAttempt`, `src/core/run-summarise.ts` `runSummarise` (`klass`, `settle`), `src/core/summarise/agent.ts` `createAgentSummariser` → `attempt` (`environment`, `ENVIRONMENT_SUBTYPES`, `ITEM_TERMINAL_REASONS`).
- **unsent-week-send**: automatyczny `send` — starsze pewnie niewysłane tygodnie wysyłane najpierw (od najstarszego), tydzień niepewny (znacznik `kept`) daje alarm i kod 1. Kod: `src/core/run-send.ts` `runSend` (pętla `unsentOlder`, `worst`), `sendOneWeek`, `refuse`, `failureLine`; `src/core/db/digests.ts` `unsentOlder`.

Tryb statyczny, bez `--runtime`. Żadna komenda nie była uruchamiana na `data/`, na serwerze ani przeciw prawdziwemu SMTP.

## 1. TL;DR

- **RT-1 i SE-1 z poprzedniego audytu są zamknięte w swoim głównym mechanizmie.** Pełna awaria środowiska (każdy film pada) nie zużywa już prób: porażka jest zapisywana bez licznika, partia staje po 3 z rzędu, podsumowanie mówi `uncounted=N`, kod 1. Zaległy pewny tydzień jest wysyłany automatycznie przed bieżącym, niepewny daje wiersz `uncertain: …` i kod 1 w każdym runie.
- **Reguła R zależy od tego, co w partii liczy się jako „przeszło”, i jedna gałąź liczy źle (EF-1).** Film, którego zapis porażki padł (`record=failed`, np. `SQLITE_BUSY`), trafia do gałęzi `else` i jest traktowany jak sukces: wcześniejsze porażki środowiskowe w tej partii zostają policzone.
- **Częściowa awaria nadal zjada limit (EF-3).** Gdy pośrednik blokuje co drugie żądanie albo 529 przeplatają się z sukcesami, reguła R widzi „środowisko działa” i liczy porażki. `exhausted` nie mówi, czy powodem był film, czy środowisko.
- **Odwrotna strona reguły R: film utknięty sam nigdy się nie wyczerpuje (EF-2, znane jako follow-up #3).** Kolejka z jednym zepsutym filmem daje codziennie kod 1 i `uncounted=1`, bez wieku; `build-digest` trzyma go w `held:` z kodem 0 (DG-1 bez zmian).
- **Zapis-po-fakcie i stop partii poza catch per film (EF-5).** `settle` (oba runnery) i cała pętla `runSummarise` (RT-2) nie mają catcha per film: błąd bazy w `countAttempt`/`recordFailure` kończy run kodem 2 bez podsumowania.
- **Send: kody wyjścia są teraz sygnałem, ale nie wszystkie mówią prawdę (SE-7, SE-6).** Starszy tydzień z brakującym plikiem daje kod 2 („konfiguracja”) w każdym automatycznym runie na zawsze; po porażce starszego tygodnia bieżący nie jest próbowany i nic tego nie mówi. Bez zmian: nic nie działa z harmonogramu (PL-1).

## 2. Model przechwytywania

Bez zmian względem poprzedniego raportu (§ 2 tam), poza poniższymi granicami w obszarach:

- **Środowisko.** Jednorazowy proces CLI `tsx src/core/cli.ts` (`package.json`, `Dockerfile` `ENTRYPOINT`); dziś ręcznie na Macu, serwer ma tylko `help`, `status`, `probe-transcripts` (`deploy/ops/ad-ops-root`, dispatcher). Harmonogram to S-07 (nie istnieje: brak `*.timer` w `deploy/`).
- **Tracker błędów:** brak. Granica globalna: `cli.ts` `installFatalHandlers` + `main().then(…, fatalLine)` → kod 2, `fatal.ts` `describeError` (nazwa, `code`/`syscall` z łańcucha `cause`, bez stacka).
- **Granice w obszarach.**
  - `runTranscripts`: catch per film wokół `attempt` (zapis `error` bez licznika, `record=failed` gdy zapis padł); wiersz filmu z sufiksem `counted=pending` dla `blocked`/`error`; `settle` poza catchem (`countAttempt` → `video=… counted attempts=N`, `exhausted`); `stopped:` po 3 z rzędu z rozbiciem `blocked=/error=`; podsumowanie `… degraded= exhausted= uncounted=`.
  - `runSummarise`: brak catcha per film (pętla `for (const video of waiting)`); wiersz `failed attempts=N class=environment|item reason="…"`; `settle` → `recordFailure` → `video=… counted failures=N`; `stopped:` (auth, limit, 3 z rzędu) z `not_tried=`; podsumowanie `… exhausted= uncounted=`.
  - `agent.ts` `attempt`: podtyp wyniku (`ENVIRONMENT_SUBTYPES`: `error_during_execution`, `error_max_budget_usd`) albo status (`null` lub ≥ 500 → środowisko, poza `ITEM_TERMINAL_REASONS`); wyjątek `query` i brak wyniku → środowisko; ostatnia z 2 prób decyduje o klasie.
  - `runSend`: pętla po `store.unsentOlder(week)` → `sendOneWeek(…, "auto")`, potem bieżący tydzień; kod = maksimum (2 > 1 > 0); `stop` po porażce `verify`/`sendMail`/`markSent` kończy run bez próby kolejnych tygodni; `refuse` drukuje `uncertain` / `already sent` na stdout.
- **Trwały ślad.** `transcripts.attempts` (teraz tylko policzone porażki; `last_attempt_at`, `detail` także dla niepoliczonych), `summary_failures` (wiersz powstaje dopiero przy policzeniu — niepoliczona porażka streszczenia nie zostawia żadnego śladu w bazie), `digests.send_started_at`/`sent_at`.
- **Logi.** `console.log/err`; nic do pliku, nic nie staje się alertem. Sygnał dla człowieka to wyłącznie kod wyjścia + wiersze.
- **Tożsamość wdrożenia.** Nadal brak `APP_SHA` (`Dockerfile`, PL-3).

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Wynik | Logi | Sygnał dla człowieka | Werdykt |
|---|---|---|---|---|
| Pełna blokada IP YouTube (każdy film `blocked`) | exit 1 | `… counted=pending` ×3, `stopped: 3 videos failed in a row (blocked=3 error=0)`, `uncounted=3`; `attempts` bez zmian | widoczne, przyczyna nazwana, limit nietknięty | **dobre (RT-1 zamknięte)** |
| 529/5xx Claude na każdym filmie | exit 1 | `failed attempts=2 class=environment reason="api error status=529 …"`, `stopped: 3 summaries failed in a row`, `uncounted=3` | widoczne; brak wiersza w `summary_failures` | dobre |
| Blokada przerywana (co drugi film `blocked`) | exit 1 | `counted attempts=N` po każdym sukcesie, z czasem `exhausted … status=blocked` | wygląda jak „film bez transkryptu” | **mylące (EF-3)** |
| Jeden zepsuty film jako jedyny w kolejce | exit 1 codziennie | `failed … uncounted=1` | stały kod 1, bez wieku; nigdy w digeście | zagłuszające (EF-2) |
| `SQLITE_BUSY` przy zapisie porażki filmu | exit 1 | `record=failed`, potem `counted attempts=` dla wcześniejszych filmów | porażka bazy liczona jako „przeszło” | **mylące (EF-1)** |
| `SQLITE_BUSY` w `settle` / pętli summarise | exit 2 | `fatalLine`, brak podsumowania | „nic nie poszło” po wykonanej pracy | mylące (EF-5, RT-2) |
| Pewna porażka SMTP w tygodniu W, potem run w W+1 | W: exit 1; W+1: exit 0 | W+1: `send: week=W sent`, `send: week=W+1 sent` | nadrobione | **dobre (SE-1 zamknięte)** |
| Niepewna wysyłka (znacznik `kept`) w tygodniu W | exit 1 w każdym kolejnym runie | `send: week=W uncertain: … check the inbox, then run send W` (stdout) | alarm, dopóki ktoś nie wyśle ręcznie | dobre (SE-8 drobne) |
| Starszy tydzień bez pliku digestu | exit 2 w każdym automatycznym runie | `cannot compose the mail: … ENOENT` | wygląda jak błąd konfiguracji, na zawsze | zagłuszające (SE-7) |
| Porażka starszego tygodnia, bieżący nietknięty | exit 1 | tylko wiersz porażki starszego | brak informacji, że W+1 nie poszedł | niepełne (SE-6) |

## 4. Systemowe przyczyny źródłowe

1. **„Środowisko działa” jest wnioskowane z sąsiedztwa w partii, a nie z klasy błędu.** Reguła R liczy porażkę, gdy ktoś inny w partii przeszedł. To świadomy kompromis (bez nieskończonych ponowień, bez nowej kolumny), ale sygnał „przeszło” jest zbyt szeroki (EF-1: porażka zapisu = sukces) i zbyt słaby dla awarii częściowych (EF-3), a sam film nie dostaje klasy porażki, więc `exhausted` nie odróżnia środowiska od filmu. Wyjaśnia: EF-1, EF-2, EF-3.
2. **Księgowanie po fakcie działa poza granicą per film.** `settle` dopisuje próby po przejściu kolejnego filmu, ale poza catchem; `runSummarise` w ogóle nie ma catcha per film. Błąd bazy w środku partii zamienia częściowy sukces w kod 2 bez podsumowania. Wyjaśnia: EF-5, RT-2.
3. **Kod wyjścia `send` jest teraz jedynym kanałem alarmu, a jego znaczenia się nakładają.** Kod 2 znaczy „konfiguracja/nic nie poszło”, a dostaje go też trwale uszkodzony starszy tydzień; `stop` kończy run bez wiersza o pominiętych tygodniach; alarm `uncertain` idzie na stdout. Wyjaśnia: SE-6, SE-7, SE-8 (+ follow-up #6: zewnętrzny catch gubi `worst`).
4. **Bez zmian: nic nie trafia do człowieka bez harmonogramu i bez progów wieku** (PL-1, DG-1). Reguła R przenosi część ciężaru z „wyczerpania” na „trwałe czekanie”, które dziś nie ma wieku ani alertu.

## 5. Ustalenia według obszaru

### env-outage-retries (transcripts, summarise)

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| EF-1 | `src/core/run-transcripts.ts` `runTranscripts` (`if (failing(status) && !unrecorded) pending.add(video.id); else { hadPass = true; settle(pending.pass()); }`) | flattened-response | medium | Gdy zapis porażki filmu pada (`record=failed`, np. `SQLITE_BUSY` przy równoległym `fetch`), warunek jest fałszywy i run idzie gałęzią sukcesu: `hadPass = true`, a porażki środowiskowe wcześniejszych filmów w tej partii zostają policzone (`counted attempts=N`). Awaria bazy, czyli też środowiska, zużywa limit innych filmów — dokładnie klasa RT-1. Rzadkie (wymaga błędu zapisu), ale niewidoczne jako takie: wiersze wyglądają jak normalne liczenie. | Rozdzielić „nie dodawaj do pending” od „przeszło”: `unrecorded` nie ustawia `hadPass` ani nie wywołuje `settle`. |
| EF-2 | `src/core/pending-failures.ts` `end(hadPass)`; `runTranscripts`/`runSummarise` (`uncounted +=`); `src/core/db/digests.ts` `eligible` (licznik `held`) | noise | medium | Znane (follow-up `env-failures-and-unsent-week` #3, `[human]` 4.7): kolejka z jednym filmem, który pada z własnej winy, nigdy go nie liczy — codziennie kod 1 i `uncounted=1`, film nigdy nie trafia do „⚠️ Bez transkryptu”, a `build-digest` drukuje `held: blocked=1` z kodem 0, bez wieku. Stały kod 1 przyzwyczaja do ignorowania i zagłusza prawdziwą awarię. Podnosi wagę DG-1. | Wiek w wierszu porażki (`since=<last counted or first seen>`) i w `held:`; próg (np. 7 dni) jako warunek alertu S-07 albo liczenie po N niepoliczonych runach. |
| EF-3 | `runTranscripts` / `runSummarise` `settle(pending.pass())`; wiersze `exhausted` (`status=blocked` w transcripts, sam `failures=N` w summarise) | flattened-response | medium | Pośrednik blokuje część żądań albo 529 przeplatają się z sukcesami: każdy sukces liczy wcześniejsze porażki środowiskowe. Po kilku runach filmy z samymi `blocked`/529 są `exhausted` i trafiają na stałe do „⚠️ Bez transkryptu” / „— nie udało się streścić” (claim jednorazowy, brak resetu). Reszta RT-1: główny przypadek naprawiony, częściowa awaria nie. | Dla porażek z jawną klasą środowiska (`blocked`, `class=environment`) liczyć tylko, gdy w partii przeszedł film tą samą drogą i nie było kolejnej porażki środowiskowej po sukcesie; `exhausted reason=env|item`; komenda resetu limitu dla wskazanych filmów. |
| EF-4 | `src/core/summarise/agent.ts` `attempt` (catch `query failed` → `environment: true`) | missing-context | low | 429/limit użycia rzucony jako wyjątek procesu (nie jako wynik `is_error`) jest teraz klasyfikowany jako środowisko: nie zużywa prób (dobrze), ale partia staje dopiero po 3 filmach × 2 próby, a wiersz `stopped:` mówi „3 summaries failed in a row”, nie „usage or rate limit”. Częściowo znane (follow-up #5, `[human]` 4.8). | Rozpoznać `rate_limit`/`429` w tekście wyjątku lub ogonie stderr i zwrócić `limit`. |
| EF-5 | `runTranscripts` `settle` (`store.countAttempt` poza catchem per film); `runSummarise` pętla `for (const video of waiting)` bez `try` i `settle` → `store.recordFailure` | flattened-response | medium | Błąd bazy przy dopisaniu odłożonej próby albo przy `recordFailure`/`save` w summarise wychodzi do `cli.ts`: kod 2 („nic nie poszło”), brak podsumowania i brak `uncounted=`, choć wcześniejsze filmy zapisano (a w summarise za wywołania zapłacono). RT-2 bez zmian, plus nowe miejsce rzutu w obu runnerach. | Catch per film w `runSummarise` (wzorzec `runTranscripts`), catch wokół `settle` z wierszem `video=… count=failed <describeError>`, podsumowanie zawsze drukowane, kod 1. |

Pozytywnie (bez ustalenia): `stopped:` z rozbiciem klas; `uncounted=` w obu podsumowaniach; `class=environment|item` w każdym wierszu porażki streszczenia; jawne `transcripts <id>` / `summarise <id>` nigdy nie liczą porażki środowiskowej; testy łamane celowo (run-log: p1–p3 breaks red).

### unsent-week-send

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| SE-6 | `src/core/run-send.ts` `runSend` (`if (r.stop) return worst;` w pętli starszych tygodni) | missing-context | low | Porażka starszego tygodnia (verify, SMTP, `markSent`) kończy run bez próby bieżącego tygodnia. Wyjście ma tylko wiersz porażki starszego; nic nie mówi, że `week=<bieżący>` nie poszedł. Kolejny run nadrobi, ale czytelnik alarmu S-07 nie wie, ile tygodni czeka. | Przed `return` wiersz `send: week=<bieżący> not attempted (older week <label> failed)`. |
| SE-7 | `sendOneWeek` (`cannot compose the mail` → `{ code: 2, stop: false }`) wywołane z pętli `unsentOlder` | noise | medium | Starszy, niewysłany tydzień, którego plik digestu zniknął albo stracił wiersz podsumowania, daje kod 2 w każdym automatycznym runie, na zawsze (nie ma sposobu porzucenia tygodnia poza ręcznym `send <week>`, które też padnie). Kod 2 znaczy w dokumentacji „konfiguracja/nic nie poszło”, choć bieżący tydzień wyszedł; S-07 mapujące kody nie odróżni tego od braku `SMTP_PASS`. | Dla starszego tygodnia w trybie auto: kod 1 z wierszem `older week … cannot compose`; komenda/flaga porzucenia tygodnia (np. `sent_at` z adnotacją). |
| SE-8 | `refuse` (`uncertain: …` przez `deps.out`) | logged-not-captured | low | Alarm niepewnego tygodnia idzie na stdout, porażki na stderr. Przy S-07 przechwytującym tylko stderr do maila porażki kod 1 przyjdzie bez powodu. Znane: follow-up #4 (S-07 ma zmapować ten wiersz). | Wiersz `uncertain` na stderr albo zasada S-07 „mail niesie stdout+stderr”. |

Znane i nie liczone jako nowe: follow-up #6 (zewnętrzny catch `runSend` zwraca 2 i gubi `worst`, wiersz bez tygodnia), #7 (`unsentOlder().sendStartedAt` bez czytelnika). Pozytywnie: jeden `verify` na run, leniwie (run bez wysyłki nie otwiera połączenia); kolejność od najstarszego; `stop` po możliwej dostawie chroni przed wysyłką kolejnych tygodni nad niepewnym; jawne `send <week>` bez zmian.

### Platforma / infrastruktura

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| PL-1 | `deploy/ops/ad-ops-root` (dispatcher: `help`, `status`, `probe-transcripts`); brak timera | coverage-gap | high (critical po S-07 bez alertu) | Bez zmian: `transcripts`, `summarise`, `send` działają tylko ręcznie. Wszystkie sygnały tego runu (`uncounted=`, `stopped:`, `uncertain`, kod 1) wymagają, by ktoś przeczytał wyjście. | S-07: journald + `OnFailure=` przy kodzie ≠ 0, mail porażki niesie stdout i stderr. |

## 6. Rekomendowana kolejność poprawek

1. **EF-1** — jedna zmiana warunku w `runTranscripts`; usuwa jedyną ścieżkę, w której awaria (bazy) jest jawnie liczona jak sukces.
2. **EF-5 + RT-2 + RT-3 + SE-4** — przegląd catchów: catch per film w `runSummarise`, catch wokół `settle`, `describeError` w `record=failed`/restore. Podsumowanie zawsze drukowane.
3. **SE-7 + SE-6 + SE-8** — zanim S-07 zmapuje kody `send` (follow-upy #4, #6 mają ten sam wyzwalacz): kod 1 dla zepsutego starszego tygodnia, wiersz „not attempted”, alarm na stderr.
4. **EF-2 + DG-1** — wiek czekających pozycji (`since=`) w `transcripts`/`summarise`/`held:`; podstawa progu alertu S-07. Rozstrzyga też `[human]` 4.7.
5. **EF-3 + EF-4** — klasa porażki przy `exhausted`, ostrzejsze „przeszło” dla awarii częściowych, 429 z wyjątku jako `limit`. Ograniczenie: nie wrócić do nieskończonych ponowień.
6. **PL-1, PL-3 w S-07.**

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-11_1440-weekly-digest-failed-item-retries-digest-email.md` (commit `d7e4907`). Ponownie objęte: S-08 (limit prób) i S-06 (wysyłka); S-05 tylko w części `held:`.

| Poprzednie id | Status | Dowód |
|---|---|---|
| RT-1 | **fixed** (główny mechanizm), reszta jako EF-3 | `db/transcripts.ts` `recordAttempt` (`initial`/`step` = 0 przy `count: false`), `run-transcripts.ts` `attempt` (`count: !failing(result.status)`), `pending-failures.ts` (`drop` przy `stopped:`, `end(false)` bez liczenia); `run-summarise.ts` `summariseOne` (`outcome.environment ? 0`); `agent.ts` `attempt` (529/5xx, wyjątek, brak wyniku → `environment: true`). Pełna awaria: 0 zużytych prób, `stopped:`, `uncounted=`, kod 1. Częściowa awaria nadal liczy (EF-3); EF-1 to nowa dziura w tej samej regule. |
| SE-1 | **fixed** | `run-send.ts` `runSend`: `for (const older of store.unsentOlder(week)) await sendWeek(older.week, "auto")` przed bieżącym tygodniem, `worst = Math.max(…)`; `refuse` → niepewny tydzień `uncertain: …`, kod 1, bez wysyłki; `db/digests.ts` `unsentOlder` od najstarszego (`ORDER BY week`). Kod 0 przy niewysłanym starszym tygodniu nie jest już możliwy. |
| RT-2 | still open (szerszy zasięg) | `runSummarise` pętla bez `try`; dochodzi `settle` → `recordFailure` (EF-5). |
| RT-3 | still open | `runTranscripts` `catch { note = " record=failed"; … }` bez przyczyny. |
| SE-2 | still open | `await transport.sendMail(…)` w `sendOneWeek` — wynik (`messageId`) odrzucony. |
| SE-3 | still open | `sendOneWeek` catch `markSent` → `failureLine(…, "kept")`. |
| SE-4 | still open | `sendOneWeek` `catch { cleared = false; }` przy `restoreSendStarted`. |
| SE-5 | not re-checked | `markSent` bez zmian w diffie. |
| DG-1 | still open, wyższa waga | reguła R sprawia, że filmy w długiej awarii czekają bez końca zamiast się wyczerpać (EF-2). |
| DG-2, DG-3, DG-4 | not re-checked | poza obszarami (`run-build-digest.ts` bez zmian w diffie `7acf013..c14c7a5`). |
| PL-1 | still open | allowlista `ad-ops-root` bez zmian; brak timera. |
| PL-3 | still open | `Dockerfile` bez `APP_SHA`. |

Follow-upy z poprzednich zmian zamknięte przez ten run (wg run-log): `failed-item-retries` #1 (429 jako wyjątek liczony — teraz środowisko), #6, #9; `digest-email-delivery` #4, #5.

## 8. Metoda i ograniczenia

- **Agenci.** Brak fan-outu: diff `7acf013..c14c7a5` w `src/` to ~390 zmienionych linii kodu produkcyjnego w 7 plikach (`pending-failures.ts`, `run-transcripts.ts`, `db/transcripts.ts`, `run-summarise.ts`, `summarise/agent.ts`, `run-send.ts`, `db/digests.ts`), przeczytany w całości; infrastruktura bez zmian (zob. Autonomous decisions).
- **Sprawdzone ręcznie:**
  - EF-1: gałąź `else` w `runTranscripts` przy `unrecorded = true` i `status = "error"` (`failing("error")` prawdziwe, więc `failing && !unrecorded` fałszywe → `hadPass = true; settle(pending.pass())`);
  - RT-1 fixed: `@initial`/`@step` w upsercie, `countRow` tylko dla `blocked`/`error`, `pending.drop()` przy każdym `stopped:`;
  - SE-1 fixed: `refuse` dla `sendStartedAt != null` zwraca kod 1 bez wysyłki; pętla starszych tygodni przed bieżącym;
  - EF-5: `settle` wywoływany poza blokiem `try` w obu runnerach; brak `try` w pętli `runSummarise`;
  - PL-1/PL-3: `ad-ops-root` dispatcher (`help | status`, `probe-transcripts`), `grep APP_SHA Dockerfile` pusty.
- **Nieudowodnione (tylko statycznie):**
  - jak SDK/CLI faktycznie raportuje 529, 5xx i 429 (wynik `is_error` z podtypem vs wyjątek procesu) — z typów i testów jednostkowych, nie z przebiegu; od tego zależy EF-4 i klasa `environment`;
  - zachowanie reguły R na prawdziwej awarii częściowej (EF-3) i na prawdziwym `SQLITE_BUSY` (EF-1, EF-5);
  - catch-up starszego tygodnia przeciw prawdziwemu serwerowi SMTP (tylko lokalny `smtp-server` w testach; wysyłka produkcyjna nieaktywna);
  - żaden przebieg na `data/` ani na serwerze (zakaz kontraktu). Run-log odnotowuje jedną żywą kontrolę z martwym proxy (impl-review: `stopped`, `uncounted=3`, `attempts 0`) na kopii bazy — nie powtarzana tutaj.
- **Sweep obszarów:** 2× gołe `catch {` (`run-transcripts.ts` record, `run-send.ts` restore — RT-3, SE-4), 1× `err instanceof Error ? err.message : String(err)` w `agent.ts` `attempt` (przycięte do 300 znaków, ogon stderr dołączony).
- **Dowód w runtime:** nieuruchomiony (`--runtime` niepodane). Brak harnessu sond i worktree.

## Autonomous decisions

- **Obszary:** wzięte z argumentów (env-outage-retries, unsent-week-send), bez pytania (`area_source: arguments`). Odrzucono rotację z dokumentów bazowych. Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4):** nieuruchomiony; tryb statyczny zgodnie z poleceniem i profilem (§ 11: closing audit static). Odrzucono `--runtime`. Zmieniłoby to: `--runtime` z izolowanym worktree, tymczasowym `AI_DIGEST_ROOT` i fałszywym `smtp-server` (np. przerywana blokada dla EF-3, zablokowana baza dla EF-1, usunięty plik starszego tygodnia dla SE-7).
- **Fan-out (Krok 3):** pominięty. Powód: ~390 zmienionych linii w 7 plikach, przeczytanych w całości, infrastruktura bez zmian od poprzedniego audytu (tego samego dnia). Odrzucono równoległych audytorów jako koszt bez nowych źródeł. Zmieniłoby to: obszar z nowym kodem infrastruktury albo > ~3 000 linii.
- **Ważność:** 0 CRITICAL. PL-1 high (przeniesione). EF-1, EF-3 medium, nie high: awaria jest widoczna (kod 1, `counted attempts=`), mylący jest powód liczenia; EF-1 wymaga rzadkiego błędu zapisu. EF-2 i SE-7 medium jako szum, który przy S-07 może zagłuszyć prawdziwe awarie. Zmieniłoby to: włączenie S-07 bez alertu (PL-1 critical) albo obserwacja na serwerze filmów `exhausted` przez blokadę przerywaną (EF-3 high).
- **Ustalenia znane z follow-upów:** EF-2 (follow-up #3), EF-4 (częściowo #5), SE-8 (#4) oznaczone jako znane; #6 i #7 nie liczone jako ustalenia.
- **Krok 7 (kolejne kroki):** zastąpiony opisem PR; poprawki nie są robione w tym runie (kontrakt: ustalenia audytu poza RT-1/SE-1 nie są naprawiane, audyt zamykający otwiera PR i nic więcej).

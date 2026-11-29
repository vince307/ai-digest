---
type: observability-audit
date: 2026-11-29 11:40
mode: audit
commit: a6743ad
branch: docs/observability-audit-2026-11-28-m3
dirty_tree: false
areas: [plan-usage-meter, guest-access, action-messages, item-chat-below, two-weekly-editions, newsletter-signup]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault ERE, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-11-29_verify-verdict-assignment-summarise-failures-digest-mail.md
findings: { critical: 1, high: 10, medium: 23, low: 10 }
---

# Audyt obserwowalności po runie 2026-11-28-m3 (licznik planu, goście, komunikaty akcji, czat pod materiałem, dwa wydania, newsletter) (2026-11-29)

Ten audyt zamyka run `2026-11-28-m3`. Run wydał sześć slice'ów M-3: S-01 `plan-usage-meter` (#135), S-02 `guest-access` (#136), S-04 `portal-feedback-overview` (#137), S-05 `item-chat-below` (#138), S-06 `two-weekly-editions` (#139) i S-07 `newsletter-signup` (#140). Wszystkie są na produkcji.

Audyt jest statyczny, bez sond w runtime (profil § 11 `RUN_AUDIT=static`). Nowe id zaczynają się od OB-345 (najwyższe użyte: OB-344). W tym samym kroku powstał raport weryfikacji `2026-11-29_verify-verdict-assignment-summarise-failures-digest-mail.md`.

## 1. TL;DR

- **Wypis z newslettera może się po cichu nie udać (OB-345, critical).** `withWriter` zamienia wyjątek magazynu na `failed` i go wyrzuca. Drzwi logują `newsletter_unsubscribe=failed` bez przyczyny, a tego słowa nie ma w liście błędów dziennego alarmu. Osoba zostaje zapisana, a właściciel się nie dowie. PRD mówi „wypis zawsze działa”.
- **Lista błędów alarmu nie nadąża za kodem (OB-346).** Nowe słowa porażek nie są liczone w `faults=`: `plan_db=error`, `guest_admin=… result=failed`, `newsletter_confirm|unsubscribe=failed`, `newsletter_admin=… failed`, `newsletter_signup=rejected`, `login_link result=failed role=guest`, `source_add|source_remove result=failed`. Test szwu dopisuje je do listy stanów, więc je zatwierdza.
- **„Brak magazynu” wygląda jak „pusto” (OB-359, OB-382, OB-353, OB-376, OB-380).** Brak `guests.db` daje zero linii, a każdy gość ląduje na `/login`. Brak `newsletter.db` sprawia, że wypis odpowiada „Adres usunięty”. Zepsuty `plan.db` pokazuje „brak odczytu”. Utracony `editions.db` czyta tydzień jako „już wysłany”.
- **Cztery nowe magazyny nie mają słowa w readiness (OB-347).** Chodzi o `plan.db`, `guests.db`, `newsletter.db` i `editions.db`. `prod-verify.sh` i `ssh ad-ops status` nie widzą `DB_TOO_NEW` po rollbacku.
- **Wydania poszerzają OB-337 (OB-377).** Nowe wyjścia exit 1 i 2 w trybie wtorkowym i piątkowym nie mają słowa `reasons=`. Niepewne wydanie wtorkowe sprawia, że każdy kolejny przebieg alarmuje bez nazwy.
- **Ucięta odpowiedź czatu jest zapisana jako kompletna (OB-369).** Wynik `success` jest przyjmowany bez czytania `stop_reason` i wcześniejszego `assistantError`.

## 2. Model przechwytywania

1. **Brak trackera.** Portal pisze stałe słowa `portal: …` przez `src/core/portal/log.ts` `portalLog` do journald. Ma dedup na `globalThis` (` suppressed=`) i opróżnienie przy `exit`.
   - `src/instrumentation.ts` `onRequestError` daje `request_error caller=owner|guest|anon tag=` (`src/core/portal/caller.ts`).
   - `process-handlers.ts` obsługuje `uncaught` i `rejection`.
   - Przeglądarka wysyła błędy na `/api/client-error` (`src/core/portal/client-error.ts` `acceptClientError`, zbiorniki owner 60, guest 30, anon 20).
   - Akcje Server Actions przechodzą przez `src/lib/guard-action.ts` `guardAction`, który zgłasza `action_reject` albo `action_skew`.
2. **Alarm dzienny.** `deploy/systemd/ai-digest-run.sh` `portal_errors_line` liczy wyrażenia `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs` w 24 h dziennika portalu.
   - Pole `fault` to ręcznie trzymana lista słów (kopia w wrapperze, l. 844).
   - Progi dają doradczy powód `portal-errors`, a ten mail przez `OnFailure=` i `notify-failure`.
   - `client_owner`, `capped` i `refused` liczą tylko `caller=owner`.
3. **Silnik.** `step` w wrapperze łapie wyjście i greppuje stałe słowa (`daily_alerts`, `summarise_alerts`, `friday_alerts`; `newsletter-prune` jest doradczy). W trybach `friday` i `tuesday` każde exit > 0 to mail. Kontrola dzienna (`mode_check`) pyta `check-sent` i `check-sent --tuesday` (tylko gdy `tuesday_enabled`).
4. **Readiness i agent.** `src/core/portal/readiness.ts` drukuje `engine_db`, `runs_db`, `chat_db`, `share_db`, `usage_db`, `settings_db`. `ssh ad-ops runs` (`deploy/ops/ad-ops-root` `cmd_runs`) trzyma ostatnie 20 linii portalu z listy słów.
5. **Prywatność.** Linie mają stałe słowa, liczby i ogon ` | Name CODE`, nigdy adres. Publiczne drzwi (newsletter, logowanie gościa) celowo odpowiadają jednakowo, więc dziennik jest jedynym kanałem diagnozy.

**Założenia (poza repozytorium, niepotwierdzone):**
- journald i `OnFailure=` działają;
- timer wtorkowy jest jeszcze wyłączony (`tuesday_timer=disabled` w `ad-ops status` z 2026-11-29);
- `backup_people=disabled`.

## 3. Co trafia do dziennika i do alarmu (statycznie, bez sond)

| Kształt awarii | Odpowiedź / ekran | Journald | Alarm |
|---|---|---|---|
| Błąd zapisu `newsletter.db` przy wypisie | 303 `?state=error` | `newsletter_unsubscribe=failed` bez przyczyny | **nigdy** (OB-345) |
| Brak `newsletter.db` przy wypisie | „Adres usunięty” | `newsletter_unsubscribe=unknown`, tak samo jak śmieciowy token | **nigdy** (OB-382) |
| SMTP 553/554 dla każdego zapisu | „Sprawdź skrzynkę” | `newsletter_signup=rejected smtp=<n>` | **nigdy** (OB-383) |
| Brak `guests.db` | gość przekierowany na `/login` | nic | **nigdy** (OB-359) |
| Mail logowania gościa nie wyszedł (`after()`) | „Wysłano” | `login_link result=failed role=guest` | **nigdy** (OB-361, OB-290) |
| Zapis `plan.db` niemożliwy (dysk, `DB_TOO_NEW`) | kafel „brak odczytu” | `plan_db=error \| Name CODE` | **nigdy** (OB-346) |
| SDK zmienia kształt `rate_limit_event` | kafel „brak odczytu” | nic | **nigdy** (OB-354) |
| Ucięta odpowiedź czatu (`max_tokens`) | „Odpowiedź gotowa.” | `chat_turn=complete cause=none` | **nigdy** (OB-369) |
| Utrata `editions.db` po wysłanym wtorku | piątek „already sent” | linia zwykłego wysłanego tygodnia | **nigdy**, `check-sent` zielony (OB-376) |
| `editions.db` nieczytelny w piątek | brak maila | `send: … error:` | mail `alert=yes` bez `reasons=` (OB-377) |
| Zdrowie źródeł przestało się zapisywać | „Wszystkie działają poprawnie” | zależnie od przyczyny | brak w portalu (OB-367) |

## 4. Systemowe przyczyny źródłowe

1. **Alarm liczy ręczną listę słów.** `PORTAL_ERROR_EREs.fault` (`engine-line-fixtures.ts`), jego kopia w `portal_errors_line` i lista `STATE` w `src/core/portal/journal-seam.test.ts` muszą być zmieniane razem. Każdy slice dodał emitery `*=failed`, ale nie dopisał ich do `fault`, a test szwu jawnie klasyfikuje je jako stany. Wyjaśnia: OB-345, OB-346, OB-350, OB-356, OB-383, OB-385, OB-386.
2. **Operacje zamieniają wyjątek na słowo wyniku i go wyrzucają.** Tak robią `newsletter/operations.ts` `withWriter`, `guests/operations.ts` `fault(e)`, `db/plan.ts` `withPlanRead` i `status/plan.ts` `readPlanStatus` (`catch {}`), a także `run-summarise.ts` `planFor` (`catch { planFailed = true }`). Czy przyczyna trafi do dziennika, zależy od tego, czy wywołujący wstrzyknął `onFault`. Wyjaśnia: OB-345, OB-355, OB-356, OB-362, OB-387, OB-388.
3. **„Brak” i „nieczytelny” są stanem normalnym, bez słowa.** Wynika to z rozsądnych decyzji: fail-closed dla gości, bezpieczny rollback bez `editions.db`, czytniki, które nigdy nie rzucają. W żadnym z tych miejsc nie ma linii mówiącej, którą ścieżkę wybrano. Dotyczy: `login.ts` `openGuests`, `newsletter/operations.ts` `fileExists`, `run-build-digest.ts` `legacyState`, `status/dashboard.ts` (odczyt wydań), `usage-card.tsx` `PlanTiles`, `problem-sources.tsx` `problemSources`. Wyjaśnia: OB-353, OB-359, OB-367, OB-376, OB-380, OB-382.
4. **Readiness i kontrola mają stałe listy.** Nowy tor migracji (lista w `next.config.ts`, `image-smoke.sh`) niczego nie wymusza w `readiness.ts`. Jednostki opcjonalne (`tuesday_enabled`) nie pamiętają, że były skonfigurowane. Wyjaśnia: OB-347, OB-359, OB-378.
5. **„Gotowe” oznacza, że SDK powiedział `success`.** Strumień nie sprząta drugiej strony, a granica błędu jest tylko na poziomie strony. Dotyczy: `chat/agent.ts` gałąź `result`, `run-stream.ts` `runStream`, brak `src/app/items/[id]/error.tsx`. Wyjaśnia: OB-369, OB-370, OB-372, OB-373, OB-375.
6. **Wspólne słowa i wspólne zbiorniki dla różnych źródeł.** `withReadPass` loguje każdy nieznany błąd jako `engine_db=error`. Słowa logowania (`session_check db error`) służą obu magazynom. Publiczne drzwi i aplikacja dzielą ogon `cmd_runs` i zbiornik `anon_errors`. Wyjaśnia: OB-348, OB-349, OB-352, OB-360.

## 5. Ustalenia według obszarów

### 5.1 Licznik planu (`plan.db`, kafle, przechwytywanie w czacie, udostępnianiu i podglądzie)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-353 | `src/app/dashboard/usage-card.tsx` `PlanTiles`/`planDetail` (czyta tylko `plan.windows`) | flattened-response | **high** | `readPlanStatus` zwraca `state: busy\|unavailable`, ale kafle mówią „brak odczytu”, tak samo jak przy świeżej instalacji. Zepsuty albo zbyt nowy `plan.db` wygląda jak „jeszcze brak danych”. Kafel użycia ma do tego mapę `PLACEHOLDER`, kafle planu nie. | Tekst z `plan.state` i atrybut `data-plan-store`. |
| OB-354 | `src/core/usage/plan.ts` `planReadingsOf`; wywołania w `chat/agent.ts`, `summarise/agent.ts`, `settings/preview-agent.ts` | coverage-gap | **high** | Zmiana kluczy albo typów `unifiedWindows` (pole nieudokumentowane) daje `[]`, a `onPlan` jest pomijany bez słowa. `plan=0` w nocnej linii znaczy i „brak zdarzeń”, i „nie umiemy ich odczytać”. | Liczniki `plan_events=` i `plan_unparsed=` w linii summarise i w turach portalu. |
| OB-355 | `src/core/status/plan.ts` `readPlanStatus` (`catch {}`); `src/core/db/plan.ts` `withPlanRead` | swallowed | medium | `OpenFailure` jest mapowany na sam `state`, a `code` (`DB_TOO_NEW`, `SQLITE_NOTADB`) przepada. Odczyt nie zostawia żadnej linii. | Zachować `code`, jedna linia `plan_db=<state> \| CODE` z dedupem. |
| OB-356 | `src/core/run-summarise.ts` `planFor` (`catch { planFailed = true }`) | swallowed | medium | `plan=record_failed` nie ma nazwy ani kodu, a `summarise_alerts` go nie czyta. Na stałe niezapisywalny `plan.db` silnika widać tylko w surowym wyjściu kroku. Por. OB-333. | `plan=record_failed \| Name CODE` i doradczy powód. |
| OB-357 | `planReadingsOf` (`finite(resetsAt)`, tylko `utilization < 0`); `recordPlanReadings` `.toISOString()` | missing-throw | medium | Zmiana jednostki czasu daje `Invalid Date`, a `toISOString` rzuca `RangeError`. Zmiana SDK wygląda wtedy jak błąd magazynu (`plan_db=error \| RangeError`). Przejście z ułamka na procent daje kafel „4200 %” oznaczony jako świeży. | Odrzucać nieprawidłowe daty i `utilization > 1.5` jako nieodczytane. |
| OB-358 | `latestPlanReadings` → `classifyPlanReading` (NaN); `db/plan.ts` `handles` | missing-throw | low | Data NaN klasyfikuje się jako `fresh`. Uchwyt zapisu przeżywa usunięcie pliku: zapisy idą w próżnię, czytniki mówią `none` aż do restartu. | `getTime()` NaN → `unknown`; ponowne otwarcie, gdy plik zniknął. |

### 5.2 Dostęp gościa (`guests.db`, logowanie adresem, bramka ról, `/guests`)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-359 | `src/core/portal/login.ts` `openGuests`, `sessionRole`, `confirmLoginLink`, `requestLinkForAddress`; `guests/operations.ts` `listGuestsView` | coverage-gap | **high** | Gdy `guests.db` nie istnieje (odtworzenie bez pliku zgody, zły `AI_DIGEST_ENGINE_ROOT`, usunięcie), każdy gość trafia na `/login` bez linii. Wpisany adres daje `result=ignored role=none` jak u obcego, link z maila `result=invalid`, a `/guests` pokazuje pustą listę. Sprawdzone ręcznie (`openGuests` zwraca `null`). | Słowo `guests_db=absent\|ok\|<w>` w readiness i alarm, gdy magazyn znika po `ok` (jak `settings-lost`). |
| OB-360 | `login.ts`: `session_check`/`login_link`/`login_confirm`/`logout db error` dla obu magazynów; `confirmLoginLink` → `failed(e)` | identity-lost | **high** | Błędy `guests.db` i `portal.db` mają te same słowa i ten sam klucz dedupu. `confirmLoginLink` przy błędzie magazynu gości zamyka uchwyt **portalu**, a uchwyt gości nie jest zwalniany po błędzie innym niż busy. | ` store=guests` albo `guests_db=error`; osobne `failed()` dla gości. |
| OB-361 | `src/app/login/actions.ts` `requestLink` (`after()` bez `catch`) | coverage-gap | medium | Wpisany adres zawsze odpowiada `sent`. Linie `login_link result=failed\|not_configured\|busy role=guest` nie są nigdzie liczone. Rzut wewnątrz `after()` idzie przez `console.error` Next (swobodny tekst bez `portal:`), poza `onRequestError` i filtrem `cmd_runs`. | `.catch` → `portal: login_link=error`; `result=failed` w `fault`. |
| OB-362 | `src/core/guests/operations.ts` `fault(e)`, `writer()`, `sendInvite` | identity-lost | medium | Błąd magazynu przy zaproszeniu daje `{result:"failed"}` i tekst „Nie udało się wysłać zaproszenia”, czyli to samo co porażka SMTP. ECONNREFUSED/TLS nie mają `smtp=` ani kodu. CLI drukuje te same gołe słowa. | Wynik `store_failed` z `describeDbError`, `code=` transportu. |
| OB-363 | `src/core/db/guests.ts` `guestLinkAllowed` (jeden boolean dla trzech limitów) | flattened-response | medium | Obcy, który wpisze adresy trzech gości, może wyczerpać globalny limit 30/24 h i zablokować logowanie wszystkim gościom. Jedyny ślad: `result=throttled role=guest`. | `limit=guest15\|guest24\|global`; `global` jako błąd. |
| OB-364 | `login.ts` `requestLinkForAddress` (`result=ignored role=none`) | flattened-response | medium | Jedno słowo dla pięciu przypadków: zły adres, obcy, brak magazynu, wyłączony gość, wygasłe zaproszenie. „Mój gość nie dostaje maila” jest nie do zdiagnozowania. | `reason=invalid\|unknown\|absent\|disabled\|expired` (stałe słowa, bez adresu). |
| OB-365 | `src/app/guests/guests-props.ts` (busy/unavailable); `src/app/session.ts` `shellRole` | coverage-gap | low | Lista „niedostępne” bez linii. Rzut w `shellRole` po cichu daje rolę `guest` (dziś maskowany przez `sessionRole`). | Jedna linia `guests_db=<w> \| Name CODE`. |

### 5.3 Komunikaty akcji i karta „Źródła z problemem”

Sprawdzone pozytywnie: porażka nigdy nie kończy się toastem sukcesu ani nie znika po 5 s. Tylko `tone:"ok"` ma wygaśnięcie (`src/lib/action-message.ts` `expiryOf`). Karta problemów renderuje się tylko przy `engine.state === "ok"`.

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-366 | `src/lib/settle-action.ts` `settledBy`/`settledFailBy`; `src/lib/confirm-outcome.ts` `runConfirm` → `callGuarded` | identity-lost | medium | Strażnik obejmuje też kod klienta po zatwierdzonej akcji serwera. Błąd klienta jest zgłaszany jako `action_reject`, a użytkownik widzi „Nie udało się”, choć serwer zalogował `result=ok`. Ponowienie może wysłać drugie zaproszenie. | Strażnik tylko wokół wywołania serwera; błąd po nim jako osobny rodzaj klienta. |
| OB-367 | `src/app/dashboard/problem-sources.tsx` `problemSources`; `dashboard-view.tsx` `SourcesTile` | coverage-gap | medium | Problem jest liczony tylko ze `state`, a `lastCheckedAt` jest ignorowany. Gdy `fetch` przestaje zapisywać zdrowie (exit 2, `source_health: record=failed`, wyłączony timer), stare `ok` dają „Wszystkie działają poprawnie” bez końca. | `lastCheckedAt` starsze niż ~36 h → słowo `stale`. |
| OB-368 | `src/core/status/dashboard.ts` `readEngineStatus` (`root === null`, błąd `sources.yaml`) | coverage-gap | low | Brak korzenia daje „Niedostępne” bez linii. Błąd `sources.yaml` jest logowany jako `engine_db=unavailable code=sources_<w>`, czyli wskazuje złe źródło. | Jedna linia `engine_db=unavailable code=not_configured`; błąd źródeł pod `sources=`. |

### 5.4 Czat pod materiałem

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-369 | `src/core/chat/agent.ts` gałąź `result` (`record(usage, "ok")` → `kind: "complete"`) → `turn.ts` `case "complete"` | coverage-gap | **high** | `subtype:"success"` jest przyjmowany bez `stop_reason` i bez wcześniejszego `assistantError` (np. `max_output_tokens`). Odpowiedź ucięta w pół zdania ma ramkę `done` i „Odpowiedź gotowa.”, wiersz `complete` i linię `chat_turn=complete cause=none`. Sprawdzone ręcznie. | `stop_reason` inny niż `end_turn` albo `assistantError` → `cause=max_tokens\|refusal`. |
| OB-370 | `src/app/items/[id]/chat/run-stream.ts` `runStream` (ClientFault bez `reader.cancel()`/abort) | swallowed | medium | Serwer generuje dalej do `complete`, a użytkownik czyta „Połączenie przerwane.”. Po odświeżeniu wiersz jest nadal `streaming` bez „Wygeneruj ponownie”, a kolejne pytanie dostaje `busy`. | Anulować czytnik i fetch przy ClientFault. |
| OB-371 | `chat/status-copy.ts` `errorText`; `chat-pane.tsx` `liveLine`; `turn.ts` `refuse` | flattened-response | medium | Odmowy `unavailable`, `no_context`, `invalid` i `disabled` w ramce `error` pokazują „Nie udało się dokończyć odpowiedzi.”, czyli ten sam tekst co awaria agenta. | Słowa odmowy przez kopię `stateBlock`. |
| OB-372 | `src/app/api/items/[id]/chat/route.ts` `.catch`; `turn.ts` `finish` | missing-context | medium | Gdy `finishAssistantMessage` rzuci (np. `SQLITE_BUSY`), `logTurn` nie biegnie. W dzienniku jest `chat_turn=error reason=error \| Name CODE` bez `cause=` i `tokens=`. Wiersz zostaje `streaming` do `settleStale`. | `catch` wokół `finish` w `execute`, `chat_db=error` i linia tury z tokenami. |
| OB-373 | tylko `src/app/error.tsx`/`global-error.tsx`; brak granicy panelu | coverage-gap | medium | Rzut w `ChatPane`, `MessageList` albo `useAnswerFollow` zastępuje całą stronę, razem z materiałem. Zasada F6 („nigdy strona pozycji”) jest pilnowana tylko po stronie serwera. Zgłoszenie ma `route=/items/[id]` bez wskazania panelu. | Granica błędu panelu z własnym słowem. |
| OB-374 | `run-stream.ts` raport; `turn.ts` `logTurn` | identity-lost | low | `kind=stream reason=cut` i `chat_turn=…` nie mają wspólnego id. Parowanie jest możliwe tylko po czasie, a przy dedupie jest niejednoznaczne. | Nieprzezroczyste `turn=<uuid8>` w obu liniach. |
| OB-375 | `run-stream.ts` (`fault="bad_frame"` nadpisuje `cut`); `agent.ts` (`text = m.result`) | flattened-response | low | Ucięty strumień z jedną złą ramką nie raportuje `cut`. Pusta odpowiedź jest zapisana jako `complete` i pokazana jako pusty blok. | Oba słowa; pusty tekst → `error cause=empty`. |

### 5.5 Dwa wydania w tygodniu (`editions.db`, wtorek i piątek, `check-sent`, wrapper)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-376 | `src/core/run-build-digest.ts` `runBuildDigest` (`legacyState(weekRow)`); `db/digests.ts` `createWeekMirror.sent`; `run-send.ts` `refuse`; `run-check-sent.ts` | identity-lost | **high** | Wysyłka wtorkowa kopiuje `sent_at` do wiersza tygodnia. `editions.db` nie wchodzi do kopii z założenia (`deploy/README.md` § 17). Po odtworzeniu, usunięciu albo rollbacku tydzień czyta się jako jedno wydanie, „już wysłane”. Pozycje odebrane przez nieudany piątek nie należą wtedy do żadnego wysłanego wydania i nikt ich nie odbierze ponownie, a pozycje nieodebrane czekają do przyszłego tygodnia. Build, send i check drukują linie zwykłego wysłanego tygodnia (exit 0). Sprawdzone ręcznie. Waga high, nie critical: wymaga sekwencji wtorek wysłany → piątek nieudany (który alarmuje) → odtworzenie. | Słowo `by=week orphaned=<n>` i exit 1 albo powód. |
| OB-377 | `run-send.ts` (`editions store`, `has no edition row`, `cannot start the send`), `editions.ts` `unsentBefore`; wrapper `mode_friday`, `friday_alerts` | flattened-response | **high** | Nowe wyjścia exit 1 i 2 we wtorek i piątek mają `alert=yes` bez `reasons=`. Niepewne wydanie wtorkowe zostaje w `unsentBefore`, więc każdy następny automatyczny przebieg kończy się exit 1 bez nazwy. Poszerza OB-337. | Powody `editions-store`, `edition-uncertain`, `send-not-built`, `build-failed` w `friday_alerts`. |
| OB-378 | `deploy/systemd/ai-digest-run.sh` `tuesday_enabled` | coverage-gap | medium | Każde słowo inne niż `enabled` (`masked`, `disabled`, pusta odpowiedź) wyłącza po cichu kontrolę timera, `guardian-timer` i `check-sent --tuesday`. Nie ma alarmu „wyłączony po ustawieniu”, a pusta odpowiedź nie ustawia `SYSTEMCTL_UNKNOWN`. | Stempel `tuesday-configured` i powód `tuesday-after-setup`. |
| OB-379 | `mode_check` (`check-sent-tuesday-exit1`); `cmd_runs` | flattened-response | medium | `not built`, `built, not sent` i `uncertain` sprowadzają się do `-exit1`. Z `ssh ad-ops` nie da się odróżnić niezbudowanego wydania od zgubionej odpowiedzi SMTP. | `run: mode=check edition=<l> state=<w>`. |
| OB-380 | `src/core/status/dashboard.ts` (odczyt wydań, fallback do wiersza tygodnia, `latest()`) | swallowed | medium | Błąd `editions.db` (busy/unavailable) daje fallback do wiersza tygodnia bez linii. Po wtorku pulpit pokazuje tydzień jako „wysłany”, choć piątek nie wyszedł. Niepewny wtorek znika, gdy powstaje piątek. | `portal: editions_db=<state>`, „niedostępne”, każde niewysłane wydanie widoczne. |
| OB-381 | wrapper (wt.–czw. bez `check_previous`; `Persistent=true` + `weekday_gate` exit 1); `record_run` (wtorek jako `friday`); `runBuildDigest` (pliki przed `recordBuild`) | noise | low | Piątek poprzedniego tygodnia jest sprawdzany dopiero w poniedziałek. Nadrobiony slot wtorkowy w pt.–pon. alarmuje „run by hand”, choć piątek i tak bierze te pozycje. Plik digestu zostaje bez wiersza po błędzie `editions.db`. | `check_previous` także wt.–czw.; `missed=covered-by-friday` exit 0; pliki po commicie. |

Stan znanych: **OB-338 pogorszone.** Puste albo całe wstrzymane wydanie wtorkowe też wychodzi z „Brak nowych pozycji”, więc mogą być dwa takie maile w tygodniu. **OB-344 zmniejszone** tylko przy włączonym wtorku.

### 5.6 Newsletter (publiczne drzwi, potwierdzenie, wypis, retencja, „Subskrybenci”, kopia osób)

Sprawdzone pozytywnie: `cmd_runs` trzyma wszystkie pięć słów newslettera. `newsletter prune` drukuje `store=<w> | fault` i daje codzienny doradczy mail, dopóki pada.

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-345 | `src/core/newsletter/operations.ts` `withWriter` (`return isBusy(e) ? "busy" : "failed"`); `src/core/newsletter/door.ts` `handleDoor` (`doorLog(kind, result === "busy" ? "failed" : result)`, bez `onFault`) | swallowed | **critical** | Błąd magazynu przy wypisie (albo potwierdzeniu) jest połykany. Linia `newsletter_unsubscribe=failed` nie ma `\| Name CODE`, busy i trwały błąd mają to samo słowo, a `fault` ERE (`engine-line-fixtures.ts` l. 100, wrapper l. 844) go nie liczy. Osoba widzi „Spróbuj ponownie” i zostaje zapisana. Właściciel nie dostaje alarmu, a PRD mówi „wypis zawsze działa”. Sprawdzone ręcznie. | Przekazać `onFault` → `newsletter_db=error \| Name CODE`; `newsletter_(confirm\|unsubscribe)=failed` w `fault` (wypis z progiem 1) i w seam FAULTS. |
| OB-382 | `operations.ts` `fileExists`, `withWriter` (`absent`); `door.ts` `STATE` (`unknown → done`) | flattened-response | **high** | Gdy `newsletter.db` nie ma (utracony, odtworzony bez zgody) albo `newsletterDbPath` jest `null` (zły korzeń), wypis odpowiada „Adres usunięty” i loguje `unknown`, tak samo jak śmieciowy token. Prawdziwy plik, jeśli leży gdzie indziej, zostawia osobę zapisaną. | `null` → `failed`; `reason=no_store`, gdy pliku brak. |
| OB-383 | `operations.ts` `signup` `send` (tylko `responseCode`); `door.ts` gałąź `rejected` | coverage-gap | **high** | ECONNREFUSED, timeout, EAUTH i TLS dają gołe `newsletter_signup=failed`. Odmowa 550–554 całego serwera (zły `MAIL_FROM`, blokada dostawcy) to `newsletter_signup=rejected smtp=<n>`, czego nic nie liczy. Każdy zapis pada po cichu za „Sprawdź skrzynkę”. | `\| Name CODE` transportu; `rejected` w `fault` albo próg dzienny. |
| OB-384 | `src/core/db/newsletter.ts` `recordSignup` (wiersz `signup_mails` i `last_mail_at` przed wysyłką) | swallowed | medium | Po nieudanej wysyłce ponowienie w 24 h to `accepted reason=quiet` bez maila. 20 porażek wyczerpuje globalny limit, a wtedy `capped reason=global` dla wszystkich przez dobę, bez liczenia. Krótka awaria SMTP zamienia się w dobową blokadę. | Cofnąć wpis przy porażce albo `quiet after_failure`. |
| OB-385 | `door.ts` (`full_pending` → `capped reason=global`); `operations.ts` | noise | medium | Limit oczekujących (50 wierszy, blokada do 7 dni, np. zalew botów) ma to samo słowo co limit maili. `capped` nie jest liczone, więc tygodniowa odmowa usługi nie alarmuje. | `reason=pending`; doradczy powód przy trwałych `capped`. |
| OB-386 | `door.ts` (origin); `src/core/portal/public-form.ts` `originAllowed` | config | medium | `PORTAL_PUBLIC_URL` różny od publicznego originu (`www`, schemat) daje 403 `refused reason=origin` dla każdego zapisu. Readiness zostaje `yes` i nic tego nie liczy. | Liczyć `refused reason=origin` albo samosprawdzenie w readiness. |
| OB-387 | `src/app/settings/settings-props.ts` `subscribersView`; `operations.ts` `subscriberCounts`; `newsletter.ts` `confirm` (`full`) | missing-context | medium | Karta odróżnia „niedostępne” od pustej listy, ale linia `newsletter_db=busy\|unavailable` nie ma przyczyny i nie jest liczona (ERE zna tylko `=error`). Po osiągnięciu `SUBSCRIBER_CAP` (50) potwierdzenia są odrzucane `confirm=full` bez sygnału. | Przyczyna w `CountsView`; liczyć `unavailable`; flaga „pełno”. |
| OB-388 | `settings/actions.ts` `removeSubscriberAction`; `door.ts` `onFault` (busy jako `error`); `door.ts` `reason=config`; `run-backup.ts` (`newsletter_db=not_requested`) | missing-context | low | `newsletter_admin=remove result=failed` bez ogona. `SQLITE_BUSY` przy zapisie liczy się jako błąd. Zła konfiguracja jest nazwana odmową klienta. Plik zgód bez kopii jest widoczny tylko w `meta`. | Ogon przyczyny, `newsletter_db=busy`, `failed reason=config`, powód `backup-people-off`. |

### 5.7 Przekrojowe (lista alarmu, readiness, zbiorniki)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-346 | `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault`; `ai-digest-run.sh` `portal_errors_line` (l. 844); `src/core/portal/journal-seam.test.ts` `STATE` | logged-not-captured | **high** | Nie są liczone: `plan_db=error` (alternatywa `(chat\|share\|settings\|usage\|engine)_db`), `guest_admin=<op> result=failed`, `newsletter_confirm\|unsubscribe=failed`, `newsletter_admin=… failed`, `newsletter_db=unavailable`, `newsletter_signup=rejected`, `login_link result=failed role=guest`, `source_add\|source_remove result=failed`, `test_mail=uncertain`. Właściciel widzi błąd w formularzu, ale dzienny `portal-errors` nigdy nie przychodzi. Sprawdzone ręcznie. | Dopisać w obu kopiach i w seam FAULTS; test, że każdy emiter `*=failed`/`result=failed` jest dopasowany. |
| OB-347 | `src/core/portal/readiness.ts` (linie tylko dla `engine`, `runs`, `chat`, `share`, `usage`, `settings`) | coverage-gap | medium | `plan.db`, `guests.db`, `newsletter.db` i `editions.db` są niewidoczne dla `/api/health/ready`, `ssh ad-ops status`, `prod-verify.sh` i linii kontroli. `DB_TOO_NEW` po rollbacku nie jest wykrywany przy wdrożeniu. Sprawdzone ręcznie. | Informacyjne `*_db=` z tą samą regułą słów i klucze `portal_*_db`. |
| OB-348 | `door.ts` (`dedup:false` przy odmowach); `ad-ops-root` `cmd_runs` (ostatnie 20 linii portalu) | noise | medium | Seria odmów botów wypycha z `ssh ad-ops runs` każdą prawdziwą linię portalu. | Dedup słów `refused`/`capped` albo osobny ogon dla `newsletter_*`. |
| OB-349 | `public-form.ts` `readBoundedBody` (`reader.read()` bez `catch`) | noise | low | Klient przerywający wysyłkę ciała daje nieobsłużone `request_error caller=anon`. 5 takich w 24 h wyzwala `portal-errors`, a boty i prawdziwe błędy drzwi dzielą ten jeden zbiornik. | Złapać przerwanie, `refused reason=aborted`. |
| OB-350 | wrapper `clientOwner`/`capped`/`refused` (tylko `caller=owner`) | coverage-gap | low | `client_error … caller=guest` nie trafia do żadnego licznika, więc awarie przeglądarki gościa nigdy nie alarmują. AGENTS.md mówi, że linie gościa liczą się w `portal_errors`, ale dotyczy to tylko `request_error`. | Pole `client_guest=`. |
| OB-351 | wrapper `newsletter-prune` (każde rc doradcze); `run-notify-failure.ts` INTRO (brak `ai-digest-backup.service`) | config | low | Timeout 124 i 137 kroku retencji są ukryte jako doradcze, a na starszym obrazie zdanie „baza zapisów jest nieczytelna” jest fałszywe. Mail `backup-too-new` ma ogólne intro. | Osobne `newsletter-prune-exit124`; intro dla backupu. |
| OB-352 | `src/core/db/read-only.ts` `withReadPass` (nieznany błąd → `engine_db=error`) | identity-lost | medium | Błędy `plan.db` i `guests.db` bez kodu są zapisywane jako błąd bazy silnika. Osoba reagująca szuka w złym pliku. | Nazwa magazynu jako parametr `withReadPass`. |

## 6. Zalecana kolejność poprawek

1. **OB-345 + OB-346:** dopisać brakujące słowa do `fault` w obu kopiach i w seam FAULTS. Do drzwi newslettera przekazać `onFault`. Dodać test, że każdy emiter `*=failed` jest dopasowany. Mała zmiana, zamyka jedyne critical i połowę „nigdy” z § 3. Ograniczenie: progi i `ADVISORY_REASONS` bez zmian.
2. **OB-382 + OB-359 + OB-347 (+ OB-380):** brak i nieczytelność magazynu ma mieć swoje słowo. Słowa `*_db=` dla czterech nowych magazynów w readiness, `reason=no_store` przy wypisie, `guests_db=absent` z alarmem „zniknął po ok”.
3. **OB-376 + OB-377 (+ OB-337, OB-379):** słowa powodów wydań w `friday_alerts`, `by=week orphaned=<n>`, stan wydania w linii kontroli. Ograniczenie: wrapper i `FRIDAY_REASONS_LINE_RE` muszą się zgadzać (seam).
4. **OB-369 + OB-370 + OB-372:** jakość zakończenia tury czatu (`stop_reason`, anulowanie, zapis końca).
5. **OB-383 + OB-384 + OB-385:** przyczyna transportu, kolejność limitu i wysyłki, rozróżnienie limitów. Ograniczenie prywatności: tylko kody i słowa.
6. **OB-353 + OB-354 + OB-355 + OB-356:** stan magazynu planu na kaflach, liczniki odczytanych i nieodczytanych zdarzeń.
7. **OB-360 + OB-361 + OB-362 + OB-363 + OB-364:** tożsamość magazynu gości i słowa powodu przy logowaniu adresem.
8. Reszta: OB-366, OB-367, OB-373, OB-378, OB-386, OB-348, potem drobne.

## 7. Zmiany od ostatniego audytu

Obszary tego audytu powstały w tym runie i nie były wcześniej audytowane. Weryfikacja raportu 2026-11-26 jest osobnym plikiem (`2026-11-29_verify-…`): 13 z 29 naprawionych, 3 częściowo, 13 otwartych. Starsze ustalenia, których dotyczą nowe obszary:

| Poprzednie id (raport) | Status | Dowód |
|---|---|---|
| OB-337 (2026-11-26) | otwarte, poszerzone | Wydania dodają wyjścia bez `reasons=`: OB-377. |
| OB-338 (2026-11-26) | otwarte, pogorszone | Puste wydanie wtorkowe też mailuje „Brak nowych pozycji” (`render.ts`). |
| OB-344 (2026-11-26) | zmienione | Przy włączonym wtorku pozycje czekają najwyżej do wtorku. |
| OB-290 (2026-11-25_2039) | otwarte | `login_link send failed` nadal poza `fault`; dotyczy też `role=guest` (OB-361). |
| OB-288 (2026-11-25_2039) | otwarte | Dedup opróżniany tylko przy `exit`. |
| OB-333 (2026-11-26) | otwarte, powtórzone | Ten sam wzorzec `catch` bez przyczyny w `planFor` (OB-356). |

## 8. Metoda i ograniczenia

- **Agenci:** sześciu audytorów obszarowych i jeden przekrojowy (tylko odczyt, równolegle) z modelem przechwytywania z § 2.
- **Sprawdzone ręcznie:**
  - `newsletter/operations.ts` `withWriter` i `door.ts` `handleDoor`/`STATE` oraz `fault` ERE w `engine-line-fixtures.ts` (OB-345, OB-346, OB-382);
  - `login.ts` `openGuests`/`sessionRole` i `login/actions.ts` `after()` (OB-359, OB-361);
  - `chat/agent.ts` gałąź `result` (OB-369);
  - `run-build-digest.ts` `legacyState` i `deploy/README.md` o `editions.db` poza kopią (OB-376);
  - `readiness.ts` lista `*_db=` (OB-347).
- **Obniżone po sprawdzeniu:**
  - utrata `editions.db` (audytor: critical) → high: wymaga sekwencji z alarmującym piątkiem i odtworzenia;
  - brak `guests.db` (audytor: critical) → high: właściciel widzi pustą listę `/guests`, a dotyczy najwyżej 10 gości.
- **Scalone duplikaty:** brak słów w `fault` zgłosiło pięciu audytorów, jest jeden wpis OB-346. Przyczynę wypisu podali audytor newslettera i przekrojowy, jest jeden wpis OB-345. Porażka maila zapisu i odmowa 550–554 to jeden wpis OB-383.
- **Przegląd przekrojowy:** w 133 zmienionych plikach źródłowych 130 miejsc `catch`. Około 45 nic nie loguje (głównie celowo: zamknięty strumień, rejestrator). Około 11 zamienia błąd na wartość domyślną bez przyczyny. Około 9 rzuca bez `cause`.
- **Czego nie udowodniono:**
  - brak sond w runtime, każde ustalenie jest statyczne;
  - czy SDK zwraca `success` z `stop_reason=max_tokens` w czacie (OB-369 wynika z typów);
  - realny kształt `unifiedWindows` po aktualizacji SDK (OB-354, OB-357);
  - czy `after()` w standalone Next 16 przerywa się przy SIGTERM wdrożenia (OB-361);
  - czy publiczny origin produkcji zgadza się z `PORTAL_PUBLIC_URL` (OB-386); dziennika produkcji nie czytano.
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Obszary:** z argumentów kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Rotacja nie dotyczy, bo obszary to slice'y tego runu. Zmieniłoby się na życzenie właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono; prompt kroku i profil § 11 mówią `static`. Zmieniłoby się przy `--runtime`.
- **Audytor przekrojowy:** uruchomiony (domyślna ścieżka skilla), ograniczony do zmian `1eecf49..a6743ad`. Zmieniłoby się przy pełnym audycie infrastruktury.
- **Wagi:** OB-345 zostaje critical, bo łamie niezmiennik PRD („wypis zawsze działa”), a osoba reagująca nie dostaje nic poza niezliczaną linią bez przyczyny. Dwa critical audytorów obniżone do high (§ 8). Zmieniłoby się, gdyby wypisy były obsługiwane także innym kanałem albo `editions.db` wchodził do kopii.
- **Numeracja:** nowe id OB-345–OB-388. Numery, które audytorzy nadali we własnych raportach, przenumerowano bez luk.
- **`previous_report`:** wskazuje raport weryfikacji z tego samego kroku (najnowszy w katalogu). Obszary są nowe, więc § 7 opiera się na starszych raportach.

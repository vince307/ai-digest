---
type: observability-audit
date: 2026-11-23 19:23
mode: audit
commit: 7d9cfa9
branch: docs/observability-audit-2026-11-23-audit-fixes
dirty_tree: false
areas: [portal-client-errors, engine-store-smtp-faults]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, onRequestError, client channel POST /api/client-error, OnFailure= mail, ad-ops status/runs, prod-verify, Friday check)
previous_report: context/audits/observability/2026-11-23_0104-signal-landing-portal-sources-settings.md
findings: { critical: 0, high: 0, medium: 5, low: 10 }
---

# Audyt obserwowalności: błędy klienta portalu oraz ogony błędów magazynu i SMTP (2026-11-23)

Audyt zamyka run `2026-11-23-audit-fixes`. Run wydał dwie zmiany naprawcze:

- `fix:portal-client-errors` (#109, merge `c37fc20`): kanał błędów klienta, prawdziwa strona błędu, ochrona przed rozjazdem wersji Server Actions i powody w strumieniach czatu, udostępniania i podglądu.
- `fix:engine-store-faults` (#110, merge `7d9cfa9`): ogony ` | Name CODE` dla błędów magazynu i SMTP, CLI `test-mail` bez dziennego limitu, linia `run: mode=friday … reasons=`, łagodniejszy temat maila dla powodów doradczych, regex `rejected=` i okno `cmd_runs`.

Obie zmiany są wdrożone (verify 0) i `deploy/` zostało przeinstalowane (run-log § RUN COMPLETE).

Audyt jest statyczny, bez sond w runtime. Poprzednie raporty skończyły się na OB-231, więc nowe ustalenia mają numery od OB-232. Numery ustaleń powtarzają się między raportami, dlatego starsze ustalenia cytujemy zawsze z datą raportu.

## 1. TL;DR

- **Krytyczne OB-210 z 2026-11-23 jest naprawione.**
  - Przeglądarka ma teraz kanał błędów: `src/instrumentation-client.ts` i `src/lib/client-error.ts` `reportClientError` wysyłają do `POST /api/client-error`.
  - Strona błędu mówi, że zgłoszenie trafiło do dziennika, tylko gdy serwer odpowiedział 2xx. Pokazuje też „Kod błędu: <digest>”.
  - Rozjazd wersji Server Actions jest wykrywany i zgłaszany (`src/lib/guard-action.ts`).
  - W tym audycie nie ma ustaleń krytycznych ani wysokich.
- **Błędy trafiają do dziennika, ale żaden z nich nie wywołuje alarmu (OB-232).** Linii `request_error` ani `client_error` nie czyta piątkowa kontrola, gotowość, `prod-verify` ani żaden mail. Seria 500 albo `action_skew` po deployu jest widoczna tylko wtedy, gdy ktoś ręcznie uruchomi `ssh ad-ops runs`.
- **Reporter gubi zgłoszenia akurat wtedy, gdy są najbardziej potrzebne (OB-233, OB-234).**
  - Klucz zgłoszenia jest oznaczany jako wysłany przed `fetch`. Zgłoszenie z czasu restartu portalu albo 502 z Caddy przepada i nie wraca.
  - Każde zgłoszenie ze strumienia ma `name=NonError`, bo `runStream` nie przekazuje błędu.
- **Ogony błędów silnika istnieją, ale `ssh ad-ops runs` ich nie pokazuje (OB-238).**
  - Agent operacyjny widzi `reasons=settings-store`, ale kod błędu (`SQLITE_NOTADB` itp.) jest tylko w mailu i w surowym journalu.
  - Doradcze `settings-store` przychodzi co rano jako łagodniejszy mail i nigdy nie eskaluje (OB-235).
- **Zgłoszeń nie da się przypiąć do wersji (OB-236).** Linie `request_error` i `client_error` nie niosą tagu obrazu, a `cmd_runs` wypisuje je bez znaczników czasu.

## 2. Model przechwytywania

Model jest ten sam co w raporcie 2026-11-23_0104 § 2. Doszły do niego zmiany z #109 i #110.

1. **Nie ma zewnętrznego trackera.** Portal loguje przez `src/core/portal/log.ts` `portalLog` do journald (tag `ai-digest-portal`): stałe słowa plus ` | Name CODE` z `describeDbError`. `src/instrumentation.ts` `onRequestError` zapisuje linię `portal: request_error … digest=`.
2. **Klient ma teraz drogę do serwera (#109).**
   - `src/instrumentation-client.ts` nasłuchuje `error` i `unhandledrejection`.
   - `ErrorView` (`src/components/reading-desk/error-view.tsx`, używany przez `error.tsx` i `global-error.tsx`) zgłasza raz.
   - `guardAction`/`callGuarded` zgłaszają `action_skew` i `action_reject`, a `runStream` zgłasza `stream reason=<fault>`.
   - Trasa `src/app/api/client-error/route.ts` jest otwarta bez sesji (`gate.ts` `clientErrorOpen`). Przyjmuje tylko słowa z list dozwolonych (`acceptClientError` w `src/core/portal/client-error.ts`), z limitem 20 zgłoszeń anonimowych i 60 właściciela na 10 minut na proces.
   - Linie mają postać `portal: client_error kind= route= name= digest= caller=`.
   - Prywatność jest zachowana: nie ma komunikatu, query ani stosu (sprawdzone w `validate` i `routePattern`).
3. **Silnik:** linie CLI trafiają do journald przez wrapper `deploy/systemd/ai-digest-run.sh`. `OnFailure=` uruchamia `run-notify-failure.ts`, a ten wysyła mail z journalem. #110 dodał:
   - ` | Name CODE` na `summarise: … settings=`, `send: recipients=env … store=` i `test_mail=`;
   - linię `run: mode=friday alert= reasons=`;
   - temat „ostrzeżenie” dla czysto doradczych powodów.
4. **Ludzie widzą błędy przez:**
   - maile `OnFailure` i alarmy kontroli;
   - `ssh ad-ops runs`: `cmd_runs` w `deploy/ops/ad-ops-root` przepuszcza listę prefiksów portalu (z `client_error` w osobnym ogonie 10 linii) i z tagu `ai-digest-run` tylko linie `^run: mode=`;
   - `ssh ad-ops status`;
   - `scripts/prod-verify.sh`.
5. **Tożsamość wdrożenia** jest tylko na linii wrappera `portal: start tag=`.

## 3. Co trafia do dziennika (statycznie, bez sond)

| Kształt awarii | Odpowiedź / UI | Journald | Widoczne w `ssh ad-ops runs` | Alarm |
|---|---|---|---|---|
| Crash renderu klienta | `ErrorView` z kodem | `client_error kind=boundary` | tak (ogon 10) | nie (OB-232) |
| Błąd serwera w handlerze | strona błędu z „Kod błędu” | `request_error … digest=` | tak | nie (OB-232) |
| Server Action po deployu (skew) | `StalePageNotice` | `client_error kind=action_skew` | tak | nie (OB-232) |
| 502 z Caddy w strumieniu czatu | „Nie udało się dokończyć…” | `client_error kind=stream reason=http_502 name=NonError`, o ile zgłoszenie dojdzie (OB-233, OB-234) | tak | nie |
| Strumień ucięty bez ramki końca | „Połączenie przerwane” | nic po stronie klienta (OB-240) | — | nie |
| Odrzucona akcja Stop | nic | nic (OB-239) | — | nie |
| `settings.db` NOTADB w nocy | mail „ostrzeżenie: settings-store” | `summarise: … settings=unreadable \| SqliteError SQLITE_NOTADB` | tylko `reasons=settings-store`, bez kodu (OB-238) | mail codziennie, bez eskalacji (OB-235) |
| SMTP ECONNECTION przy test-mail | „może doszło” | `test_mail=uncertain … \| Error ECONNECTION` | tak | nie (z założenia) |

## 4. Systemowe przyczyny źródłowe

1. **Dziennik nie jest alarmem.** System ma dobre słowa w journalu, ale tylko kod wyjścia jednostek i stała lista tokenów kontroli zamieniają się w mail. Nowe słowa (`client_error`, `request_error`, ogony kodów) nie zostały podłączone do żadnej reguły. Wyjaśnia: OB-232, OB-235, OB-238.
2. **Reporter klienta optymalizuje „nie zapętlaj się” kosztem „nie gub”.** Deduplikacja przed wysłaniem, brak ponowienia i brak przekazanego błędu ze strumieni. Wyjaśnia: OB-233, OB-234, OB-239, OB-240.
3. **Ograniczanie bez licznika.** Deduplikacja 60 s w `portalLog`, limit w `acceptClientError` i `MAX_SENDS` w kliencie tną po cichu: jedna linia `capped` na okno, bez liczby. Jeden błąd i 500 wyglądają tak samo. Wyjaśnia: OB-237.
4. **Brak tożsamości wydania w liniach błędu.** Wyjaśnia: OB-236 i utrudnia diagnozę `action_skew`.
5. **`describeDbError` spłaszcza nietypowe błędy.** Schodzi tylko jeden poziom `cause`, pomija `AggregateError`, a błąd nie będący `Error` zapisuje jako `Error`. Wyjaśnia: OB-241.

## 5. Ustalenia według obszarów

### 5.1 Błędy klienta portalu (#109)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-233 | `src/lib/client-error.ts` `reportClientError` (`sent.add(key)` przed `fetch`, `catch` → `false`, bez ponowienia i bez `sendBeacon`) | swallowed | medium | Zgłoszenie wysłane w trakcie restartu portalu albo przy 502 z Caddy przepada. To dokładnie ta chwila, w której `runStream` zgłasza `http_502`, a `ThreadPicker`/`ManualRun` zgłaszają `action_reject`. Klucz jest już oznaczony, więc to samo zgłoszenie nie wraca do końca życia strony, a utrata nie zostawia śladu. | Oznaczać klucz dopiero po 2xx. Jedno ponowienie albo kolejka wysyłana przy następnym udanym zgłoszeniu lub na `pagehide`. |
| OB-234 | `src/app/items/[id]/chat/run-stream.ts` `runStream` (`report({kind:"stream", reason: fault})` bez `error`; jeden goły `catch` → `fault="client"`); `client-error.ts` `errorName` | identity-lost | medium | Każde zgłoszenie strumienia (czat, udostępnianie, podgląd ustawień) ma `name=NonError`. Reset sieci (`TypeError`), błąd w `onFrame` i awaria czytnika dają tę samą linię `reason=client name=NonError`. | Przekazywać złapany błąd do `report`. Rozdzielić `network` (TypeError z fetch/read) od `client`. |
| OB-237 | `src/core/portal/client-error.ts` `acceptClientError` (jeden wspólny kubeł `anon`, jedna linia `capped` na okno, bez liczby); `route.ts` (odmowy 413/415 przed `acceptClientError` bez linii); `log.ts` `portalLog` (deduplikacja 60 s bez licznika); `MAX_SENDS` | noise / missing-context | low | `POST /api/client-error` jest publiczne. Dowolny klient z internetu wysyła 20 poprawnych linii `caller=anon` na okno i zużywa limit, więc prawdziwe błędy wizytówki przepadają z jedną linią `capped`. Ogon właściciela jest osobny (`cmd_runs`), więc jego zgłoszenia nie giną z widoku. | `dropped=<n>` na linii `capped`, `suppressed=<n>` przy zamknięciu okna deduplikacji, `client_error=refused cause=bad_type\|too_large` dla 413/415. |
| OB-239 | `use-chat-stream.ts`, `share/use-share-stream.ts`, `settings/use-preview-stream.ts` `stop` (`catch` wokół `stopTurnAction`); `src/app/dashboard/manual-run.tsx` `poll` (`if (!res.ok) return;` i goły `catch`) | swallowed | low | Stop odrzucony przy rozjeździe wersji albo przy 502 nie zostawia zgłoszenia. Trwałe 5xx na `/api/manual-run` zamraża „Ręczny przebieg” na starym stanie, a odpytywanie co 2 s trwa dalej bez zgłoszenia. Abort fetch nadal kończy turę na serwerze. | `reportActionFailure(e)` w trzech `stop`. Jedno zgłoszenie `http_<n>` na ładowanie strony z `poll`. |
| OB-240 | `run-stream.ts` (`end ??= "interrupted"` przy `fault` null); test „ends interrupted without a fault…” w `run-stream.test.ts` utrwala to zachowanie | coverage-gap | low | Strumień ucięty bez ramki końca (timeout bezczynności proxy, zabity portal) pokazuje „Połączenie przerwane” i nie wysyła zgłoszenia. Serwer zwykle zapisuje `chat_turn … cause=disconnected`, ale strona klienta jest ślepa. | `reason=cut` w `STREAM_REASON`, zgłoszenie i zmiana testu. |
| OB-246 | `src/app/items/[id]/share/share-composer.tsx` (rozjazd wersji przy autozapisie → `DRAFT_NOT_SAVED`, przy wysyłce → „lost”); `src/app/sources/remove-source.tsx` (`unavailable` → `CONFIRM_FAILED`) | flattened-response | low | Rozjazd wersji przy udostępnianiu jest zgłoszony, ale właściciel nie dostaje prośby o odświeżenie i ponawia na starej karcie. Brak roota silnika przy „Usuń” wygląda w UI jak zwykła porażka, choć dziennik mówi `result=unavailable`. | `StalePageNotice` w `share-composer.tsx`. Osobne zdanie dla `unavailable` w oknie. |

### 5.2 Ogony błędów magazynu i SMTP silnika (#110)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-235 | `deploy/systemd/ai-digest-run.sh` `mode_check` (eskaluje tylko `pull_ok` po 72 h); `src/core/run-notify-failure.ts` `ADVISORY_INTRO` | noise | medium | Zepsuty `settings.db` daje co rano mail „ostrzeżenie: settings-store (dzienny run wykonany)”. Stempel jest świeży, kontrola piątkowa nie liczy powtórzeń, więc nienaprawiony magazyn staje się łagodnym mailem, który uczy się ignorować. `pull-stamp` eskaluje, `settings-store` nie. | W `mode_check` alarm, gdy `settings-store` jest w N z ostatnich 7 rekordów daily (`runs.db`), albo stempel pierwszego dnia ostrzeżenia. |
| OB-243 | `deploy/README.md` § 15 („`alert=no reasons=recipients-store` … więc bez maila”); komentarz nad linią reasons w `mode_friday` | config (rozjazd dokumentacji) | low | `src/core/run-send.ts` `runSend` ustawia `floor = storeFault ? 1 : 0` i zwraca `Math.max(…, floor)`, więc ten przypadek zawsze daje `alert=yes` i mail. Runbook opisuje stan, który nie istnieje, i myli czytającego. | Poprawić runbook i komentarz albo usunąć gałąź `alert=no reasons=`. |
| OB-244 | `src/core/settings/test-mail.ts` `sendTestMail` (odmowa przez błąd magazynu przed ścieżką `fallback:"env"`) | coverage-gap | low | CLI `test-mail` odmawia z `reason=store`, gdy `settings.db` jest nieczytelny. To dokładnie sytuacja, w której `send` wraca do `MAIL_TO`, więc CLI nie sprawdzi piątkowej ścieżki awaryjnej. `check-mail` nadal sprawdza SMTP. | Dla `source:"cli"` wrócić do `MAIL_TO` i wypisać `store=<słowo> \| Name CODE`. |
| OB-245 | `src/core/settings/recipients.ts` `effectiveRecipients` (`settingsDbPath===null` → `fallback(env,"unreadable")` bez błędu) | missing-context | low | Brak roota wypisuje `store=unreadable` bez ogona i wygląda jak nieczytelny plik, choć to błąd wrappera albo konfiguracji. Rzadkie. | Osobne słowo `store=no_root`. |

### 5.3 Platforma i infrastruktura

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-232 | `src/core/portal/request-error.ts` `logRequestError`, `src/core/portal/client-error.ts` `acceptClientError` wobec `deploy/systemd/ai-digest-run.sh` (kontrola) i `ad-ops-root` `cmd_status` | logged-not-captured | medium | Seria 500, crashy granic albo `action_skew` po deployu nie zmienia żadnego maila, tokenu gotowości ani `prod-verify`. Grep znajduje oba słowa tylko w `src/`. Widać je wyłącznie przy ręcznym `ssh ad-ops runs`. | W przebiegu kontroli liczyć `request_error` i `client_error caller=owner` z 24 h i alarmować powyżej progu, a także przy każdym `action_skew` po deployu. |
| OB-236 | `src/lib/client-error.ts` `reportClientError`, `log.ts` `portalLog`, `ad-ops-root` `cmd_runs` (`-o cat`, ogony rozdzielone) | identity-lost | medium | Błędu nie da się przypiąć do wydania. Linie nie mają tagu obrazu, klient nie wysyła id builda, a `cmd_runs` wypisuje bez czasu i w dwóch rozdzielonych ogonach, więc kolejność względem `portal: start tag=` ginie. `action_skew` nie mówi, który build był stary. | Tag obrazu w env kontenera i `tag=` na `request_error`/`client_error`. Id builda od klienta. `-o short-iso` w `cmd_runs`. |
| OB-238 | `deploy/ops/ad-ops-root` `cmd_runs` (z tagu `ai-digest-run` tylko `^run: mode=`); `src/core/run-send.ts`, `run-summarise.ts` | logged-not-captured | low | Ogony ` \| Name CODE` dodane przez #110 na `summarise: … settings=` i `send: recipients=env … store=` nie docierają do `ssh ad-ops runs`. Agent operacyjny widzi powód, ale nie kod. Kod jest tylko w mailu właściciela i w surowym journalu. Linia piątkowa `alert=no` nie wysyła maila, więc tam kodu nie widać nigdzie poza journalem. | Wrapper przepisuje kod na własną linię `run:` (np. `store_fault=SQLITE_CORRUPT`) albo `cmd_runs` przepuszcza te dwa nagłówki obcięte do kształtu `Name CODE`. |
| OB-241 | `src/core/portal/log.ts` `describeOne`/`describeDbError` (też dla SMTP w `run-test-mail.ts` i `actions.ts` `sendTestMailAction`) | flattened-response | low | Opakowanie z własną nazwą ukrywa przyczynę: łańcuch `cause` głębszy niż jeden poziom ginie, wnętrze `AggregateError` znika, rzucona wartość nie będąca `Error` czyta się jako `Error`. Błąd SMTP bez kodu daje sam ogon ` \| Error`. | Schodzić po `cause` (z limitem) do pierwszego błędu z kodem, `errors[0]` dla `AggregateError`, słowo `NonError`. |
| OB-242 | `src/core/chat/query-source.ts` (`portal: chat_fake=refused`) wobec listy dozwolonych `cmd_runs` | coverage-gap | low | Przełącznik fałszywego czatu E2E, który wyciekł do produkcyjnego `portal.env`, jest logowany, ale nigdy pokazany. Gotowość mówi `chat=fake` tylko wtedy, gdy przełącznik został przyjęty. | Dodać `chat_fake=` do listy dozwolonych. |

## 6. Zalecana kolejność poprawek

1. **OB-232 + OB-236:** licznik `request_error`/`client_error` w przebiegu kontroli i `tag=` na obu liniach. Jedna poprawka we wrapperze plus jedna zmienna env kontenera zamienia dziennik w alarm i łączy go z wydaniem. Prywatność: tylko liczby i słowa, które już są w liniach.
2. **OB-233 + OB-234 + OB-239 + OB-240:** reporter klienta. Oznaczanie po 2xx, `sendBeacon` na `pagehide`, przekazany błąd w `runStream`, `reason=cut`, `reportActionFailure` w `stop`. Same zmiany w `src/lib` i `src/app`, testy Vitest już istnieją. Ograniczenie: nie wprowadzić pętli zgłoszeń, czyli zachować `MAX_SENDS`.
3. **OB-235 + OB-238:** eskalacja powtarzającego się `settings-store` i kod błędu na linii `run:`. Zmiana w `deploy/`, więc po deployu trzeba przeinstalować `deploy/` (runbook § 15).
4. **OB-237:** liczniki `dropped=`/`suppressed=` i linia dla 413/415.
5. Drobne: OB-243 (runbook), OB-241, OB-242, OB-244, OB-245, OB-246.

## 7. Zmiany od ostatniego audytu

Wszystkie ustalenia, które dwie zmiany obiecały zamknąć, sprawdzono ponownie w kodzie przy `7d9cfa9`.

### Audyt 2026-11-23_0104 (`fix:portal-client-errors`, #109)

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-210 (critical) | naprawione, z lukami | `src/instrumentation-client.ts` (`error`, `unhandledrejection`), `ErrorView` zgłasza raz i mówi „Zgłoszenie trafiło do dziennika serwera” tylko po 2xx; `client_error` jest na liście `cmd_runs`. Luki: OB-232, OB-233, OB-237. |
| OB-211 | naprawione, z lukami | `src/lib/guard-action.ts` `guardAction`/`callGuarded` (`unstable_isUnrecognizedActionError` → `action_skew`), `StalePageNotice`, `guard-action-scan.test.ts` sprawdza każde `useActionState`. Luka: `share-composer.tsx` bez prośby o odświeżenie (OB-246). |
| OB-220 | naprawione | `errorCodeLine` pokazuje „Kod błędu: <digest>”, ten sam regex `DIGEST` co `request_error`. Błąd klienta nie ma kodu (`digest=none`). |
| OB-221 | naprawione | `thread-picker.tsx` `run` i `manual-run.tsx` `start` idą przez `callGuarded` i pokazują `TRANSPORT_FAILED` / `REQUEST_REFUSAL_COPY.io`. |
| OB-222 | naprawione, z lukami | `runStream` ustawia `fault=http_<n>` i zgłasza, więc 5xx z proxy zostawia `client_error`. UI dostaje nadal `reason` null (ten sam tekst), a zgłoszenie ma `name=NonError` i może przepaść (OB-233, OB-234). |
| OB-222 (luka ↔ OB-174 podglądu) | naprawione | `use-preview-stream.ts` używa tego samego `runStream`. |
| OB-223 | naprawione | `sse-frames.ts` `takeFrames` liczy zniekształcone ramki i nieznane `event` w `bad` → `fault=bad_frame`. Blok bez linii `event:` nadal pomijany bez liczenia (pomijalne). |
| OB-225 | naprawione | `queue-copy.ts` `invalidWords` i `queue-sentences.tsx` pokazują `counts.invalid > 0`. |
| OB-227 | naprawione | `confirm-delete.tsx` przez `runConfirm` (`src/lib/confirm-outcome.ts`): wyjątek daje `CONFIRM_FAILED` albo komunikat o rozjeździe, nigdy `e.message`. |
| OB-228 | naprawione, z lukami | `removeSourceAction` loguje `result=unavailable`. UI nadal pokazuje „Nie udało się usunąć” (OB-246). |
| OB-229 | naprawione | `settings-props.ts`: `recipientsView` → `settings_db=recipients`, `poolView` → `settings_db=error`, odczyt zużycia → `usage_db=error`. |
| OB-231 | naprawione | `copy.ts` `NEUTRAL_TEXT` jako zastępczy tekst, `partial` bez pustej listy, `nav.test.ts` sprawdza zdanie dla każdego słowa z core. |

### Audyt 2026-11-18_2307 (`fix:engine-store-faults`, #110)

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-210 | naprawione | `test-mail.ts` przekazuje błąd SMTP jako `fault`. `actions.ts` loguje `{error: fault}`, a `run-test-mail.ts` dopisuje `describeDbError`. Pusty ogon `\| Error`: OB-241. |
| OB-211 | naprawione | `recipients.ts` `fallback(..., e)`; `run-send.ts` wypisuje `store=… \| Name CODE`. Luki: OB-238, OB-245. |
| OB-212 | naprawione, z lukami | `effective.ts` zwraca `fault`; `run-summarise.ts` `settingsFaultTail` dopisuje go do nagłówka. Kod nie jest widoczny w `ssh ad-ops runs` (OB-238). |
| OB-215 | naprawione | `mode_friday` wypisuje `run: mode=friday alert=<yes\|no>[ reasons=]`; `cmd_runs` `friday:12`; mail dopisuje `FRIDAY_SENTENCE`. Rozjazd dokumentacji: OB-243. |
| OB-216 | naprawione (przez #109) | `settings-props.ts` `recipientsView` loguje `settings_db=recipients` z `error: e`. |
| OB-217 | naprawione | Catch `claimTestMailSlot` zwraca `fault: e`, odmowa magazynu niesie `eff.fault`. |
| OB-218 | naprawione | `claimTestMailSlot` tylko dla `source === "portal"`. Pozostałość: OB-244. |
| OB-221 | naprawione, z lukami | Temat i wstęp „ostrzeżenie” w `run-notify-failure.ts` tylko przy kodzie 2 i samych tokenach doradczych (powody mieszane zostają przy „błąd”). Brak eskalacji powtarzającego się `settings-store`: OB-235. |
| OB-223 | naprawione | Wrapper używa `sent( .*)? rejected=` (= `SENT_REJECTED_ERE`), test obejmuje `sent rejected=1`. |
| OB-224 | naprawione | `recipients=0` usunięte z catch; `missing=` niesie tylko nazwy zmiennych (`readTransportConfig`). |
| OB-229 | naprawione | `cmd_runs` `daily:30`. |
| OB-166 (reszta) | naprawione | `operations.ts` `guardStore` zwraca `failed(state.fault)`; w `src` nie ma już wymyślonych `SETTINGS_UNREADABLE`/`DB_TOO_NEW`; `readSettingsState` zwraca `fault` w obu catch. |

## 8. Metoda i ograniczenia

- **Agenci:** trzech audytorów tylko do odczytu, uruchomionych równolegle:
  - obszar #109 (`git diff 4d3af82 c37fc20`);
  - obszar #110 (`git diff c37fc20 7d9cfa9`);
  - infrastruktura.
- **Sprawdzone ręcznie:**
  - `client-error.ts`: `sent.add(key)` przed `fetch` i `catch` (OB-233);
  - `run-stream.ts`: `report({ kind: "stream", reason: fault })` bez błędu (OB-234);
  - `ad-ops-root` `cmd_runs`: lista dozwolonych bez `chat_fake`, ogon `client_error` 10 linii (OB-242, OB-237);
  - `run-send.ts`: `floor` wobec zdania w `deploy/README.md` (OB-243);
  - wrapper: `settings-store` tylko jako powód doradczy, bez eskalacji (OB-235).
- **Duplikaty scalone:**
  - ogony kodów poza `cmd_runs` zgłosiło dwóch audytorów (OB-238);
  - catche `stop` zgłosiło dwóch audytorów (OB-239);
  - limity bez licznika z obu stron (OB-237);
  - `describeDbError` dla DB i SMTP (OB-241).
- **Hak E2E crash:** wymaga jednocześnie `AI_DIGEST_E2E_CRASH=1`, `AI_DIGEST_E2E_DIR` z rootem silnika wewnątrz i nagłówka `x-ai-digest-e2e-crash` (`src/core/portal/e2e-crash.ts` `crashMode`). Żadnej z tych zmiennych nie ma w `portal.env`. Nie da się go uruchomić na produkcji.
- **Przegląd repo (pliki nie-testowe):**
  - `src/app` + `src/components`: 48 miejsc `catch` (`grep -rnE 'catch *(\(|\{)' … | grep -v '\.test\.' | wc -l`).
  - Skrypt dopasowujący klamry nad `src/app`, `src/components`, `src/lib` znalazł 42 bloki, z czego 26 nie rzuca dalej ani nie zgłasza, a 11 jest pustych lub ma tylko komentarz.
  - Większość z tych 26 jest zamierzona: parse JSON → 400, `enqueue`/`close` SSE po anulowaniu, `sessionStorage`/`localStorage`, skrypt motywu.
  - Prawdziwie ciche są 3 catche `stop` i `poll` (OB-239).
- **Czego nie udowodniono:**
  - Brak sond w runtime: każde ustalenie jest tylko statyczne.
  - Nie sprawdzono na serwerze, że przeinstalowane `ad-ops-root` faktycznie pokazuje `client_error` i `friday:12` (opieramy się na run-logu).
  - Nie sprawdzono, ile anonimowych zgłoszeń przychodzi naprawdę.
  - Nie sprawdzono, czy `sendBeacon`/`fetch keepalive` przetrwa zamknięcie karty.
  - Nie sprawdzono rzeczywistego wyglądu maila „ostrzeżenie” w skrzynce.
- **Harness sond:** brak (tryb statyczny, bez `--runtime`).

## Autonomous decisions

- **Wybór obszarów:** wzięto z argumentów kroku. Pytania AskUserQuestion pominięto zgodnie z kontraktem runu. Odpowiedź zmieniłaby się, gdyby właściciel chciał rotacji na nieaudytowane przepływy.
- **Dowód w runtime (Krok 4):** nie uruchomiono, bo krok prompt wyłącza `--runtime`, a nie ma ustaleń krytycznych. Odrzucono sondy w izolowanym worktree. Odpowiedź zmieniłaby się przy ustaleniu krytycznym albo fladze `--runtime`.
- **Numeracja:** nowe id od OB-232, bo najwyższe użyte w `context/audits/observability/` to OB-231.
- **Wagi:** OB-232 i OB-236 ocenione jako medium, a nie high, bo błąd serwera nadal jest w journalu z kodem, a portal jest jednoosobowy. Odpowiedź zmieniłaby się, gdyby portal miał więcej użytkowników albo zewnętrzny SLA.

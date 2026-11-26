---
type: observability-audit
date: 2026-11-26 02:06
mode: audit
commit: eb42cc2
branch: docs/observability-audit-2026-11-26-verdict-skim
dirty_tree: false
areas: [verdict-assignment, summarise-item-vs-environment, verdict-to-digest-mail]
area_source: arguments
runtime_proof: not-run
error_tracker: none (engine stdout/stderr → journald via ai-digest-run.sh step classifier, run: lines, OnFailure= → notify-failure mail, ad-ops runs, usage.db, summary_failures)
previous_report: context/audits/observability/2026-11-26_verify-daily-guardian-portal-error-counting-deploy-reinstall.md
findings: { critical: 0, high: 5, medium: 12, low: 12 }
---

# Audyt obserwowalności: werdykt w nocnym summarise, błędy pozycji i środowiska, droga werdyktu do piątkowego digestu i maila (2026-11-26)

Ten audyt zamyka run `2026-11-26-verdict-skim`. Run wydał jedną zmianę: `fix:verdict-skim-narrowing` (#126, merge `eb42cc2`). Zawęża ona „👀 Przejrzeć” (`skim`) w `src/core/prompts/summarise.md` i `summarise-post.md`. Dlatego audyt pyta przede wszystkim, czy ktoś zobaczy, że zmiana promptu przesunęła rozkład werdyktów za daleko, i czy błędy streszczania są klasyfikowane tak, by alarm i digest mówiły prawdę.

Audyt jest statyczny, bez sond w runtime. Nowe id zaczynają się od OB-316 (najwyższe użyte: OB-315). Starsze id cytujemy z nazwą raportu, bo prefiksy (`EF-`, `DG-`, `SU-`) powtarzają się między raportami.

## 1. TL;DR

- **Rozkład werdyktów nie ma żadnego sygnału (OB-316, OB-340).** Linia `summarise:` mówi `ok=`, ale nie `watch= skim= skip=`. Po #126 noc „wszystko `skip`” kończy się exit 0 i `alert=no`, a `ssh ad-ops runs` nic nie pokaże. Pierwszy sygnał to chudy digest w piątek. Ryzyko, które #126 wprowadził, nie jest monitorowane.
- **Błąd systemowy oznaczony jako błąd pozycji spala próby całej kolejki (OB-324, OB-325).** `agent.ts` nie zna `model_not_found`, `invalid_request`, `verification_required`, `cloud_credential_error`; status 4xx daje `class=item`. Próby są liczone przed decyzją o serii, więc wycofany model albo zmiana SDK wyczerpuje po 3 pozycje na noc, aż cała kolejka trafi na stałe do „nie udało się streścić”. Alarm `summarise-stopped` przychodzi, ale z błędną klasą.
- **Piątkowy alarm jest wszystko-albo-nic (OB-335, OB-336, OB-337).** Zapisane streszczenie, które przestało przechodzić schemat, nigdy nie jest odebrane ani ponownie streszczone, więc `build-digest` co piątek kończy się exit 1, a mail się powtarza. Tylko gałąź odbiorców daje `reasons=`, a pominięta pozycja odebrana wcześniej nie ma linii z id.
- **„Nic nowego” i „nic nie przeszło” wyglądają tak samo (OB-338).** Pusty digest przy `held>0` mówi „Brak nowych pozycji” i temat „0 warto obejrzeć”.
- **Przyczyna błędu jest spłaszczana wcześnie (OB-317, OB-327, OB-330, OB-331).** Pierwszy problem zod bez ścieżki, `err.message` zamiast `describeError`, „ostatnia próba decyduje”, błąd bazy nadpisuje prawdziwy powód.
- Ustaleń krytycznych brak: każda z tych awarii kończy się albo alarmem (z błędną treścią), albo widocznym digestem, który czyta właściciel.

## 2. Model przechwytywania

1. **Silnik.** Bez trackera. Każdy krok to osobny kontener; stdout/stderr idą do journald przez `deploy/systemd/ai-digest-run.sh` `step`, który zapisuje wyjście do pliku tymczasowego i klasyfikuje je stałymi grepami (`daily_alerts`, `settings_alerts`, `friday_alerts`).
2. **Nocny summarise.** `src/core/run-summarise.ts`: nagłówek `summarise: … model= prompt=<data|image>/<sha8> post_prompt=… settings=`, linia na pozycję `video|post=<id> verdict=… model=… prompt=…` albo `failed class=item|environment …`, podsumowanie `summarise: ok= failed= exhausted= uncounted= posts_deferred= tokens= cost_usd= usage=` (`summaryLine`). `src/core/summarise/agent.ts` klasyfikuje błędy (`AUTH_ERRORS`, `ENVIRONMENT_SUBTYPES`, `ITEM_TERMINAL_REASONS`, heurystyka statusu), waliduje wynik `summarySchema` (`schema.ts`, `VERDICTS`). Wiersz `summaries` trzyma `verdict`, `model`, `prompt_sha256`; SQL `CHECK` na `verdict` (`0003_summaries.sql`). Porażki: `summary_failures`, `ATTEMPT_LIMIT` 3, reguła R dla `environment`.
3. **Alarm dzienny.** `daily_alerts`: exit 2/124, linia `^stopped: `, `record|count=failed`, słowo `settings=` (`settings_alerts`). Exit 1 to sukces (`SuccessExitStatus=1`). Alarm → `OnFailure=` → `notify-failure` przez ten sam SMTP co digest.
4. **Piątek.** `mode_friday`: `build-digest`, potem `send`; każde exit > 0 to mail. `friday_alerts` czyta tylko wyjście `send` (odbiorcy). `build-digest:` drukuje `watch= skim= skip=` (tylko wideo), `posts=`, `held:`; `src/core/digest/render.ts` `renderDigest` wybiera sekcję przez `verdictOf` (JSON, a przy nieczytelnym JSON kolumna `verdict`, domyślnie `skim`).
5. **Widoczność dla agenta.** `ssh ad-ops runs` pokazuje tylko linie `run:`; linie pozycji są wyłącznie w journald.

**Założenia (poza repozytorium, niepotwierdzone):** journald na serwerze trzyma linie silnika co najmniej tydzień; SMTP alarmów działa (por. OB-277 z 2026-11-25).

## 3. Co trafia do dziennika i do alarmu (statycznie, bez sond)

| Kształt awarii | Journald | `ssh ad-ops runs` | Alarm |
|---|---|---|---|
| Prompt daje same `skip` (lub zero `skim`) | linie `video=… verdict=skip` | nic | **nigdy**; piątkowy temat „0 warto obejrzeć” (OB-316) |
| Wycofany model / `model_not_found` 404 | `failed class=item` × 3, `stopped:` | `alert=yes reasons=summarise-stopped` | codziennie, ale pozycje tracą próby (OB-324, OB-325) |
| Limit subskrypcji z `terminal_reason=blocking_limit` | `class=environment`, ogólne `stopped: 3 … in a row` | `summarise-stopped` | tak, bez `limit_type`/`until` (OB-326) |
| 1–2 pozycje padają, `ok=0` | `class=item` | nic | **nigdy** (OB-167, 2026-11-18_1759, otwarte) |
| Pozycja wyczerpana | `exhausted failures=3` | nic | **nigdy**; tylko piątkowy digest (OB-328) |
| Zapisane streszczenie przestało przechodzić schemat | `item=<id> skipped reason=` w piątek | `mode=friday alert=yes` bez powodu | co tydzień, bez końca (OB-335) |
| Odebrana pozycja z nieczytelnym JSON | `skipped=1` bez id | `alert=yes` bez powodu | mail bez id (OB-336) |
| Cały tydzień wstrzymany (`held>0`, `listed=0`) | linia `held:` | nic | **nigdy**; digest „Brak nowych pozycji” (OB-338) |

## 4. Systemowe przyczyny źródłowe

1. **Sprawdzana jest poprawność werdyktu, nigdy wynik.** zod, SQL `CHECK` i `validateSummary` pytają „czy werdykt jest legalny?”. Nic nie pyta „czy rozkład jest wiarygodny?” ani nie porównuje go z poprzednim tygodniem. `run-summarise.ts` `summaryLine` nie liczy werdyktów, wrapper nie ma słowa dla rozkładu. Wyjaśnia: OB-316, OB-340, OB-323, OB-318.
2. **Słownik błędów SDK zmapowany częściowo, reszta przez heurystykę statusu.** `agent.ts` `AUTH_ERRORS` i warunek `status == null || status >= 500` sprawiają, że każde nowe słowo SDK z 4xx staje się `class=item`. Adapter czatu nauczył się `rate_limit_event` (OB-111), summarise nie. Wyjaśnia: OB-324, OB-326, OB-332, OB-334.
3. **Liczenie per pozycja przed wnioskiem o serii.** `run-summarise.ts` `summariseOne` woła `recordFailure` dla `class=item` od razu; reguła R chroni tylko `environment`. Jedna zła etykieta jest nieodwracalna. Wyjaśnia: OB-325, OB-327, OB-328, OB-167 (2026-11-18_1759).
4. **Przyczyna i klasa żyją tylko w journald.** `summary_failures` trzyma ostatni powód, `usage.db` nie trzyma pól błędu, wrapper alarmuje tylko na `stopped:`, exit ≥ 2 i `record|count=failed`; piątek ma powody tylko dla odbiorców. Wyjaśnia: OB-328, OB-329, OB-337, OB-340.
5. **Dwa źródła werdyktu.** `render.ts` `verdictOf` przy nieczytelnym JSON bierze kolumnę `verdict` (albo `skim`), więc zły wiersz nadal decyduje o sekcji i liczbie w temacie, zamiast trafić do kwarantanny. Wyjaśnia: OB-335, OB-339, OB-341.
6. **Błąd spłaszczany do napisu przy pierwszym `catch`.** `agent.ts` `attempt` (`issues[0]?.message`, `err.message`), „ostatnia próba decyduje”, `databaseFailure` zastępuje prawdziwy powód. `describeError` (`fatal.ts`) i format `validateSummary` (`at <path>:`) istnieją, ale nie są tu użyte. Wyjaśnia: OB-317, OB-327, OB-330, OB-331.

## 5. Ustalenia według obszarów

### 5.1 Przypisanie werdyktu (prompty, `agent.ts`, `run-summarise.ts`, `effective.ts`)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-316 | `src/core/run-summarise.ts` `summaryLine`; `ai-digest-run.sh` `daily_alerts` | coverage-gap | **high** | Werdykty są tylko w liniach pozycji. Po #126 „wszystko `skip`” albo „zero `skim`” daje exit 0, `alert=no`, a w `ssh ad-ops runs` nic. Pierwszy sygnał to chudy piątkowy digest. Sprawdzone ręcznie. | `watch= skim= skip=` (i `post_watch=…`) w linii podsumowania; doradczy powód `verdict-skew`, gdy `ok≥N` i jeden werdykt ma 100%. |
| OB-317 | `src/core/summarise/agent.ts` `attempt` (`invalid structured output: ${parsed.error.issues[0]?.message}`) | identity-lost | medium | Brak ścieżki: brakujące `verdict_reason`, `tldr` czy zły `highlights[3].t` wyglądają tak samo. Dryf schematu po zmianie promptu jest niediagnozowalny z linii. Sprawdzone ręcznie. | Format `validateSummary` (`digests.ts`): `at <path>: <message>` i liczba problemów. |
| OB-318 | `run-summarise.ts` linia sukcesu wobec `agent.ts` prób | missing-context | medium | Sukces po jednej nieważnej próbie wygląda jak czysty. Prompt, który psuje połowę pierwszych prób, podwaja koszt po cichu; ślad tylko w `usage.db` `outcome='invalid'`, którego `pnpm run usage` nie rozbija. | `attempts=<n>` w linii sukcesu, `retried=<n>` w podsumowaniu, `invalid=` w `usage:`. |
| OB-319 | `run-summarise.ts` gałąź `--force`; `src/core/db/summaries.ts` `upsert` | swallowed | medium | `--force` nadpisuje `verdict`, `model`, `prompt_sha256` bez historii; przejście `verdict X → Y` idzie na stderr terminala. Wymuszone ponowne streszczenie pozycji z wysłanego tygodnia rozjeżdża portal z mailem bez śladu. | Poprzedni wiersz do `summary_history` (lub `previous_verdict`, `forced_at`). |
| OB-320 | `summaries.ts` `save` + `0003_summaries.sql` `CHECK`; `run-summarise.ts` `databaseFailure` | flattened-response | low | Gdy `VERDICTS` dostanie wartość, której `CHECK` nie zna, zapis rzuca `SQLITE_CONSTRAINT_CHECK` → `class=environment record=failed`; opłacony wynik przepada, a dryf wygląda jak awaria bazy. | `SQLITE_CONSTRAINT*` przy zapisie → `class=item reason=schema_drift`; test równości enum zod i listy `CHECK`. |
| OB-321 | `agent.ts` (`model = m.model` z `init`) wobec skonfigurowanego `model` | missing-context | low | Ciche rozwiązanie aliasu lub fallback modelu różni się od nagłówka i nic tego nie flaguje. | `model_mismatch=<configured>`, gdy `init` różni się od konfiguracji. |
| OB-322 | wiersz `summaries` (tylko `prompt_sha256`) | missing-context | low | „Który prompt dał ten werdykt” wymaga hashowania starych promptów z gita; brak źródła `data|image` i id wersji (SU-7, 2026-11-11_0029, otwarte). | `prompt_source` i `prompt_version_id` (lub tag obrazu) w wierszu. |
| OB-323 | `src/core/prompts/summarise.md` (reguła `skim`: `verdict_reason` cytuje `mm:ss`); `schema.ts` | missing-throw | low | Nowy wąski kontrakt `skim` z #126 nie jest sprawdzany. `skim` bez znacznika czasu zapisuje się jako poprawny; powrót do szerokiego `skim` jest niewidoczny. | Licznik `skim_no_ts=<n>` w podsumowaniu. |

### 5.2 Błędy pozycji a błędy środowiska (`agent.ts`, `run-summarise.ts`, wrapper)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-324 | `agent.ts` `AUTH_ERRORS` i warunek `environment` (`status == null \|\| status >= 500`) | flattened-response | **high** | `verification_required`, `cloud_credential_error` (auth w SDK 0.3.322 `SDKAssistantMessageError`), `model_not_found`, `invalid_request` nie są mapowane; z 4xx dają `class=item`. Wycofany `SUMMARY_MODEL` albo model zapisany w `/settings`, prośba o weryfikację konta, albo `json_schema` odrzucony po aktualizacji CLI liczy się przeciw każdej pozycji. Sprawdzone ręcznie (typy SDK i warunek). | Jawne mapowanie `assistantError`: auth → `auth`, `model_not_found`/`invalid_request`/`overloaded`/`server_error` → `environment`; `error=<assistantError>` w powodzie. |
| OB-325 | `run-summarise.ts` `summariseOne` (`store.recordFailure` przed decyzją o serii) | coverage-gap | **high** | Trzy porażki, które dają `stopped: 3 … in a row`, już wydały próby. Błąd systemowy oznaczony jako pozycja (OB-324, zmiana kształtu `structured_output`, `error_max_turns`) zjada 3 pozycje na noc; kolejność „najmniej prób najpierw” przepuszcza całą kolejkę, aż wszystko trafi na stałe do „nie udało się streścić”. Rozszerza OB-167 (2026-11-18_1759). Sprawdzone ręcznie. | Trzymać porażki `class=item` w bieżącej serii jak `environment`; liczyć po przerwaniu serii sukcesem, porzucać przy `stopped:`. |
| OB-326 | `agent.ts` (brak gałęzi `rate_limit_event`, brak `blocking_limit`/`rapid_refill_breaker`) | flattened-response | medium | Limit subskrypcji z `terminal_reason` i pustym statusem idzie jako `environment`: 3 pozycje × 2 próby i ogólne `stopped: 3 summaries failed in a row`, bez `limit_type`/`until`. Ostrzeżenie `allowed_warning` przed limitem tygodniowym nie jest logowane. EF-4 (2026-11-11_1908) nadal otwarte. | Obsługa `rate_limit_event` z adaptera czatu: `rejected` → `limit … until=`, ostrzeżenie → ` limit_warning=<type>` w podsumowaniu. |
| OB-327 | `run-summarise.ts` `databaseFailure` (z `summariseOne`) | identity-lost | medium | Gdy `recordFailure` rzuca przy błędzie pozycji, prawdziwy wynik (`class=item`, powód) nie jest drukowany; linia mówi `class=environment record=failed`. Gdy `save` rzuca po opłaconym sukcesie, werdykt przepada. W obu przypadkach `settle` zapisze później „database write failed” jako powód i wyda próbę za awarię bazy. | Drukować wynik przed zapisem; awarii zapisu nie dodawać do `pending`. |
| OB-328 | `ai-digest-run.sh` `daily_alerts` (brak powodu dla wyczerpania) | coverage-gap | medium | Linie `exhausted failures=N` i `exhausted=` w podsumowaniu nigdy nie alarmują. Pozycja stracona na zawsze widać dopiero w piątkowym digeście (EF-3, 2026-11-11_1908, otwarte). | Doradczy powód `summarise-exhausted` przy `exhausted>0`; `last_class=` w linii `exhausted`. |
| OB-329 | `run-summarise.ts` (nieliczone `environment` bez wiersza); `usage.db` `calls` bez pól błędu | missing-context | medium | Nieliczone porażki środowiska nie zostawiają śladu poza journald (komentarz „stored without spending an attempt” jest dla summarise nieprawdziwy). Po rotacji dziennika kilka nocy `class=environment` jest nie do odtworzenia. | Kolumny `terminal_reason`, `api_status`, `error` w `calls` albo `summary_failures.last_env_*` bez liczenia. |
| OB-330 | `agent.ts` pętla prób („ostatnia próba decyduje”) | identity-lost | medium | Powód i klasa pierwszej próby giną: 529, potem nieważny wynik → `class=item`, 529 niewidoczne. `failed attempts=2` to próby SDK, nie licznik porażek; nic nie mówi, jak blisko limitu jest pozycja. | `try1=…; try2=…`; `failures=<n>` w każdej liczonej linii. |
| OB-331 | `agent.ts` gałąź wyjątku (`err.message`) | identity-lost | low | `spawn ENOENT` binarki Claude czy `AbortError` tracą `name`/`code`, choć `describeError` (`fatal.ts`) istnieje. | `describeError(err)` przez `oneLine`. |
| OB-332 | `agent.ts` `AUTH_ERRORS` → `stopped: authentication failure` | identity-lost | low | `billing_error`, `account_on_hold`, `oauth_org_not_allowed` i wygasły token wyglądają tak samo. | `stopped: auth error=<assistantError>`. |
| OB-333 | `run-summarise.ts` `poolTokens(u)` poza `try`; `agent.ts` `catch {}` przy rejestratorze | swallowed | low | Rzut w rejestratorze jest połykany: brak wiersza w `usage.db`, linia mówi `usage=ok`. OB-179 (2026-11-18_1759) nadal otwarte; ścieżka silnika nie zasila `write-faults`. | Jeden `try` wokół rejestratora i ogon ` \| Name CODE`. |
| OB-334 | `agent.ts` (ogon stderr tylko dla `thrown`/`no_result`) | missing-context | low | `error_during_execution` z pustym `errors[]` nie ma przyczyny. | `tailSuffix()` także dla wyników błędu. |

### 5.3 Droga werdyktu do piątkowego digestu i maila

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-335 | `src/core/db/digests.ts` `classifyVideo`/`classifyPost` (`invalid`); `summaries.ts` `waitingForSummary`/`waitingPosts` (`s.item_id IS NULL`); `mode_friday` | noise | **high** | Zapisane streszczenie, które przestało przechodzić `summarySchema` (zaostrzony schemat, ręczna edycja), nie jest ani odebrane, ani ponownie streszczone. `build-digest` co piątek exit 1, `mode_friday` podnosi `WORST`, właściciel dostaje ten sam mail co tydzień bez końca, a pozycja nie trafia do żadnego maila. Prawdziwe nowe exit 1 tonie w szumie. DG-2 (2026-11-11_1440), otwarte i pogłośnione. Sprawdzone ręcznie. | Wiersz nieprzechodzący walidacji traktować w `waiting*` jak brak streszczenia, albo odebrać go do „Bez transkryptu … nie udało się streścić”. |
| OB-336 | `src/core/run-build-digest.ts` (`skipped = eligible.invalid.length + counts.unreadable`) | identity-lost | **high** | `item=<id> skipped reason=` jest drukowane tylko dla `eligible.invalid`. Streszczenie odebrane, a potem nieczytelne, daje exit 1 i `skipped=1`, a dziennik w mailu awarii nie ma id ani powodu. | `renderDigest` zwraca id nieczytelnych z powodem; linia `item=<id> skipped reason=… claimed=yes`. |
| OB-337 | `ai-digest-run.sh` `friday_alerts` (tylko `send`, tylko odbiorcy), `mode_friday`; `src/core/run-send.ts` (compose → exit 2) | logged-not-captured | medium | Build exit 1, `send: … not built`, `uncertain`, starszy tydzień `skipped: cannot compose`, porażka SMTP i porażka compose kończą się `run: mode=friday alert=yes` bez `reasons=`. Agent przez `ssh ad-ops runs` ich nie odróżni. | Grep wyjścia także `build-digest` i tokeny `digest-skipped`, `send-uncertain`, `send-not-built`, `send-failed`, `send-compose`, `older-skipped`. |
| OB-338 | `src/core/digest/render.ts` (`listed.length === 0` → „Brak nowych pozycji…”); `run-build-digest.ts` linia `held:` | missing-context | medium | Gdy wszystko jest odrzucone lub wstrzymane, digest wychodzi z exit 0 i mówi „nic nowego”, co jest fałszem przy `held>0`. `held:`/`oldest=` to tylko stdout bez progu (DG-1, 2026-11-11_1440, częściowo). | „Czeka: N pozycji (najstarsza od …)” przy `held>0`; piątkowy powód `digest-empty-held`. |
| OB-339 | `render.ts` `renderDigest` (`counts[v]++` także dla nieczytelnych); `src/core/mail/compose.ts` temat | flattened-response | medium | Odebrana pozycja z nieczytelnym JSON liczy się w temacie po kolumnie `verdict`: „1 warto obejrzeć”, a w treści „streszczenie nieczytelne”. Sprawdzone ręcznie. | Nieczytelne tylko w `unreadable`; `unreadable=` w linii buildu. |
| OB-340 | `run-build-digest.ts` linia `build-digest:` (`posts=` bez werdyktów); `mode_friday` | logged-not-captured | medium | Tygodniowy rozkład werdyktów wpisów jest zwinięty do `posts=`, a linia nie staje się linią `run:`. Po #126 (wpisy wychodziły wszystkie jako `skim`) jedyną liczbą dla człowieka jest temat. | Rozbić werdykty wpisów; `run: mode=friday verdicts=w/s/k posts=w/s/k` z wrappera. |
| OB-341 | `render.ts` `verdictOf` (`e.verdict ?? "skim"`), `groups[v].push` | missing-throw | low | Nieznana wartość kolumny `verdict` daje `TypeError` i exit 2 bez id. Dziś chroni to SQL `CHECK`, a silnik odmawia nowszej bazy przy cofnięciu, więc ścieżka jest obronna. | `VERDICTS.includes(v)`, nieznane → linia nieczytelnych z id. |
| OB-342 | `src/core/status/verdict.ts` `readyEntryVerdict` / `dashboard.ts` wobec `render.ts` liczników | missing-context | low | „Warto obejrzeć” w portalu liczy wpisy, temat maila tylko wideo; właściciel nie uzgodni panelu z mailem. | Jedna funkcja liczenia w `verdict.ts`, wpisy w osobnym polu. |
| OB-343 | `render.ts` sekcja „⚠️ Bez transkryptu” | missing-context | low | Wyczerpane `blocked`/`error` (awaria proxy) wygląda jak zwykły brak napisów. | Przyczyna w nawiasie albo liczniki per przyczyna w linii buildu. |
| OB-344 | `run-build-digest.ts` (zamknięty tydzień → 0, „nothing added”) | missing-context | low | Pozycje streszczone między piątkowymi slotami 06:00 i 07:30 czekają tydzień i nic ich nie liczy. | `deferred=<n>` w linii zamkniętego tygodnia. |

## 6. Zalecana kolejność poprawek

1. **OB-316 + OB-340:** liczniki werdyktów w liniach `summarise:` i `build-digest:` oraz jedna linia `run:` z rozkładem; doradczy `verdict-skew`. Mała zmiana, zamyka jedyne nowe ryzyko #126. Prywatność bez zmian (same liczby).
2. **OB-324 + OB-325 (+ OB-167):** jawne mapowanie `SDKAssistantMessageError` i liczenie porażek pozycji dopiero po przerwaniu serii. Zatrzymuje nieodwracalne wyczerpywanie kolejki przy zmianie modelu lub SDK.
3. **OB-335 + OB-336 + OB-339:** kwarantanna nieczytelnych streszczeń (ponowne streszczenie albo jednorazowe wpisanie do „Bez transkryptu”) i id w linii pominięcia. Kończy cotygodniowy szum.
4. **OB-337 + OB-338 + OB-328:** powody piątkowe dla buildu i wysyłki, `digest-empty-held`, `summarise-exhausted`. Ograniczenie: `ADVISORY_REASONS` i listy wrappera muszą się zgadzać (seam).
5. **OB-326 + OB-332:** obsługa `rate_limit_event` jak w czacie, słowo `error=` przy auth.
6. **OB-317 + OB-330 + OB-331 + OB-327:** zachowanie przyczyny (ścieżka zod, obie próby, `describeError`, wynik przed zapisem).
7. Reszta: OB-318, OB-319, OB-329, OB-333, potem drobne.

## 7. Zmiany od ostatniego audytu

Obszary tego audytu nie były objęte raportem 2026-11-25_2039 (jego weryfikacja: `2026-11-26_verify-daily-guardian-portal-error-counting-deploy-reinstall.md`, wszystkie 39 ustaleń otwarte). Ponownie sprawdzono starsze ustalenia dotyczące summarise i digestu:

| Poprzednie id (raport) | Status | Dowód |
|---|---|---|
| OB-167 (2026-11-18_1759) | otwarte, rozszerzone | `ok=0 failed≥1` daje exit 1 bez alarmu; mechanizm szerszy: OB-325. |
| OB-168 (2026-11-18_1759) | otwarte | Linie porażek i `summary_failures` bez `prompt=`/`model=`. |
| OB-172 (2026-11-18_2307) | otwarte, po stronie silnika | `effective.ts` `useStored`: model spoza listy dozwolonych wraca do `SUMMARY_MODEL`, nagłówek nadal `settings=ok`, brak słowa źródła modelu. |
| OB-173 (2026-11-23_0104) | otwarte, po stronie silnika | `effective.ts` `promptOf`: wiszący wskaźnik `active` daje `prompt=image/<sha8> settings=ok`, nie do odróżnienia od resetu. |
| OB-179 (2026-11-18_1759) | otwarte | `catch { usageFailed = true }` bez przyczyny; zob. OB-333. |
| SU-7 (2026-11-11_0029) | otwarte | Brak sha obrazu przy streszczeniu; zob. OB-322. |
| EF-2 (2026-11-11_2203) | otwarte | Pojedyncza wstrzymana pozycja nigdy nie jest liczona. |
| EF-3 (2026-11-11_1908) | otwarte | Częściowe awarie wyczerpują pozycje; zob. OB-328. |
| EF-4 (2026-11-11_1908) | otwarte | Rzucone 429 nadal `environment: true`; zob. OB-326. |
| EF-5 (2026-11-11_1908) | naprawione | `try` na pozycję w pętli `run-summarise.ts`. |
| DG-1 (2026-11-11_1440) | częściowo | `oldest=` istnieje, progu brak; zob. OB-338. |
| DG-2 (2026-11-11_1440) | otwarte, pogorszone | Piątkowy exit 1 teraz co tydzień mailuje; OB-335. |
| DG-3, DG-4 (2026-11-11_1440) | naprawione | `describeError` w buildzie; osobna linia „not confirmed”. |
| SE-2, SE-3, SE-4 (2026-11-11_1908) | naprawione | `message_id` i `response`, „sent but not recorded”, `marker restore failed`. |
| SE-7 (2026-11-11_1908) | częściowo | Starszy tydzień bez compose: exit 1 i pominięcie, ale powtarza się co tydzień. |

## 8. Metoda i ograniczenia

- **Agenci:** trzech audytorów obszarowych tylko do odczytu, równolegle (przypisanie werdyktu; błędy pozycji a środowiska; droga do digestu i maila). Bez osobnego audytora infrastruktury: wrapper i kanał alarmu objęła weryfikacja raportu 2026-11-25_2039 tego samego dnia.
- **Sprawdzone ręcznie:**
  - `run-summarise.ts` `summaryLine` bez liczników werdyktów; werdykt tylko w linii pozycji (OB-316);
  - `agent.ts` `attempt`: `issues[0]?.message` bez ścieżki (OB-317); `AUTH_ERRORS` bez `verification_required`/`cloud_credential_error`, warunek `status == null || status >= 500`, a `sdk.d.ts` `SDKAssistantMessageError` zawiera `model_not_found`, `invalid_request` (OB-324);
  - `summariseOne`: `store.recordFailure` dla `class=item` przed decyzją o serii (OB-325);
  - `summaries.ts` `waitingForSummary`/`waitingPosts` z `s.item_id IS NULL` i `digests.ts` `classifyVideo` → `invalid` (OB-335);
  - `render.ts` `renderDigest`: `counts[v]++` przed `counts.unreadable++` dla nieczytelnych (OB-339); `verdictOf` z domyślnym `skim` (OB-341).
- **Obniżone po sprawdzeniu:** OB-341 z medium do low: silnik odmawia nowszej `ai-digest.db` (`src/core/db/read-only.ts` polityka tolerancji), więc cofnięcie obrazu nie dociera do renderera z nowym werdyktem.
- **Duplikaty scalone:** porażka compose i brak powodów piątkowych (OB-337); OB-167 i liczenie przed serią (OB-325); OB-172/OB-173/OB-168 zostały jako otwarte stare id, bez nowych numerów.
- **Czego nie udowodniono:**
  - Brak sond w runtime: każde ustalenie jest statyczne.
  - Jaki rozkład werdyktów daje prompt po #126 na produkcji: pierwszy nocny summarise na nowym obrazie i piątkowy digest W48 (2026-11-27) nie były czytane.
  - Czy SDK 0.3.322 przy wycofanym modelu rzeczywiście zwraca `assistantError=model_not_found` z 404 (OB-324 wynika z typów, nie z obserwacji).
  - Czy limit subskrypcji przychodzi jako `rate_limit_event`, `terminal_reason=blocking_limit` czy 429 (OB-326).
  - Retencja journald na serwerze (od niej zależy OB-329).
- **Harness sond:** brak (tryb statyczny, bez `--runtime`).

## Autonomous decisions

- **Obszary:** z promptu kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Rotacja nie dotyczy: obszary dotyczą tego, co run zmienił. Zmieniłoby się na życzenie właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono; prompt kroku mówi „static, no --runtime”, a ustaleń krytycznych brak. Zmieniłoby się przy `--runtime` albo ustaleniu krytycznym.
- **Audytor infrastruktury:** pominięty jako osobny agent; przekrojowy wrapper i kanał alarmu sprawdziła weryfikacja z tego samego dnia. Zmieniłoby się przy nowym procesie lub trackerze.
- **Wagi high zamiast critical:** OB-316 (właściciel czyta digest co tydzień), OB-324/OB-325 (alarm `summarise-stopped` przychodzi, choć z błędną klasą), OB-335/OB-336 (mail przychodzi, brak treści). Zmieniłoby się, gdyby digest nie był czytany albo alarm nie wychodził (OB-277).
- **Numeracja:** nowe id od OB-316 (najwyższe użyte: OB-315); stare `OB-167`, `OB-168`, `OB-172`, `OB-173`, `OB-179` raportowane w § 7 bez nowych numerów.
- **`previous_report`:** wskazuje raport weryfikacji z tego samego runu (najnowszy w katalogu); obszary są nowe, więc § 7 opiera się na starszych raportach summarise/digest.

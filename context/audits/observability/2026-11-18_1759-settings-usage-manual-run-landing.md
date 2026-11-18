---
type: observability-audit
date: 2026-11-18 17:59
mode: audit
commit: 4eebd99
branch: docs/observability-audit-2026-11-17-landing-obs-s07-s08
dirty_tree: false
areas: [settings-s07, usage-metering, manual-run-s08, landing-and-blog-fetch-classes]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, OnFailure= mail, ad-ops status/runs, prod-verify, Friday check)
previous_report: context/audits/observability/2026-11-16_2147-item-chat-team-share-portal-sources.md (branch docs/observability-audit-2026-11-16-chat-share-fixes, PR #84)
findings: { critical: 1, high: 9, medium: 21, low: 14 }
---

# Audyt obserwowalności: ustawienia, pomiar zużycia, ręczny przebieg, wizytówka (2026-11-18)

Audyt zamyka run `2026-11-17-landing-obs-s07-s08`. Run wydał pięć slice'ów: `portal-landing-page` (#89), `audit-fixes-ob158` (#90), S-07 `filters-prompts-model` (#91), `usage-metering` oraz S-08 `manual-run-with-log` (#72). Produkcja działa na `4eebd99`.

Audyt jest statyczny. Wyjątek: audytor obszaru „wizytówka + klasyfikacja błędów” uruchomił w scratchpadzie dwie sondy na prawdziwym `createGuardedFetch` z podstawionym `lookup` i lokalnymi serwerami, bez sieci zewnętrznej i bez zmian w repo (§ 8).

Poprzedni raport skończył się na OB-164, więc nowe ustalenia mają numery od OB-165.

## 1. TL;DR

- **CRITICAL (OB-165): gdy `settings.db` jest nieczytelny albo za nowy, nocne streszczanie po cichu wraca do promptu i modelu z obrazu.**
  - Jedynym śladem jest słowo `settings=unreadable|too_new` w nagłówku `summarise:`. Nie czyta go `daily_alerts`, `cmd_runs` ani kontrola piątkowa.
  - Prompt właściciela przepada na wiele nocy, a digest wychodzi normalnie.
  - Realistyczny wyzwalacz: rollback po przyszłej migracji `settings.db`. Chwilowy `SQLITE_BUSY` też daje `unreadable`.
- **Wrappery i enumy gubią tożsamość błędu.**
  - `StoreFault` (`guards.ts`) zapisuje błąd tylko w `cause`, a `describeDbError` nie czyta `cause`. Każda awaria bramki puli daje `usage_db=error | Error` albo `settings_db=error | Error` (OB-176).
  - `readSettingsState` i `readUsageStatus` zamieniają błąd na słowo stanu bez kodu.
  - Nadal 0 z 49 `throw new …Error(` ma `cause`.
- **Nowe magazyny mają tylko słowa informacyjne.**
  - `usage_db=` jest w gotowości, ale nie czyta go nikt. Linii `settings_db=` w gotowości nie ma wcale (OB-177).
  - Uszkodzony `usage.db` albo `settings.db` wyłącza czat, podsumowanie i podgląd (bramka puli jest fail-closed), a mimo to `ready=yes`, verify jest zielone i alarmu nie ma.
  - Awaria tylko zapisu do `usage.db` sprawia, że bramka puli **przepuszcza wszystko** (OB-178).
- **Ręczny przebieg traktuje ekran właściciela jako jedyny kanał alarmu.**
  - Wyłączona albo zablokowana jednostka `ai-digest-manual.path` sprawia, że po pierwszym kliknięciu każde następne daje `busy` na zawsze, bez alarmu (OB-189).
  - Nieudany ręczny `fetch` kończy się `exit 0` bez maila, a jego log żyje tylko w `state/<id>.log` (OB-190).
- **Fixy z `audit-fixes-ob158`:**
  - OB-147: naprawione.
  - OB-149: naprawione w repo, ale działa dopiero po reinstalacji `deploy/`.
  - OB-158: naprawione częściowo. Błędy odczytu ciała odpowiedzi i odmowy samego guarded fetch (pętla przekierowań, schemat) nadal dają `cause=other`, co sonda potwierdziła.

## 2. Model przechwytywania (bez zmian od 2026-11-16; pełny opis w raporcie 2026-11-16_0609, § 2)

1. **Brak trackera.**
   - Portal loguje przez `src/core/portal/log.ts` `portalLog` do journald (tag `ai-digest-portal`): stałe słowa plus ` | Name CODE` z `describeDbError`. `describeDbError` czyta tylko zewnętrzne `name` i `code`, bez przechodzenia po `cause`.
   - `src/instrumentation.ts` `onRequestError` widzi tylko błędy, które wyciekną z handlera.
2. **Silnik** to CLI w kontenerze uruchamiany przez `deploy/systemd/ai-digest-run.sh`.
   - Exit różny od 0 (poza `SuccessExitStatus=1` dla daily) → `OnFailure=` → mail `notify-failure`.
   - `daily_alerts` szuka w wyjściu tylko `0/N channels ok`, `blogs: 0/N`, `stopped:` i `(record|count)=failed`.
   - Tryb `manual` zawsze kończy się `finish 0`. `OnFailure=` odpala tylko po `die`.
3. **Ludzie widzą sygnał trzema drogami:**
   - mail (`OnFailure` i alarmy `mode_check`);
   - `ssh ad-ops status|runs` (`deploy/ops/ad-ops-root` `cmd_runs`, ręczna lista prefiksów; wszystkie nowe słowa przechodzą, `chat_fake=refused` nie przechodzi, testu parzystości nadal brak);
   - `scripts/prod-verify.sh`. Od OB-149 czyta też `portal_chat*`, ale tylko po reinstalacji.
4. **Gotowość:** `src/core/portal/readiness.ts` `checkReadiness`. `ready` zależy od configu, `portal.db` i SMTP.
   - Informacyjne linie: `chat=`, `chat_db=`, `share_db=`, `usage_db=`, `sources_channels=`.
   - Linii `settings_db=` nie ma.
5. **Tożsamość wdrożenia:** tag obrazu to sha. Portal nie zna własnego tagu (OB-55). Wersja zainstalowanego `deploy/` nie jest nigdzie widoczna (OB-205).

## 3. Co dociera do człowieka (statycznie, plus 2 sondy)

| Kształt awarii | UI | Dziennik | Alarm / verify | Werdykt |
|---|---|---|---|---|
| `settings.db` too_new / unreadable / busy w nocy | brak (digest wychodzi z domyślnym promptem) | słowo `settings=` w nagłówku, poza `cmd_runs` | nic | **niewidoczne** (OB-165) |
| Zły zapisany prompt, 1–2 materiały na noc | „nie udało się streścić” w digeście po 3 nocach | `failed … reason=` bez `prompt=` | nic (exit 1 = sukces daily) | **niewidoczne do piątku** (OB-167) |
| `settings.db` / `usage.db` uszkodzony → bramka puli | czat/podsumowanie/podgląd „niedostępne” | `usage_db=error \| Error` (bez kodu) | `ready=yes`, verify zielone | **nie do zdiagnozowania** (OB-176, OB-177) |
| Zapis do `usage.db` pada, odczyt działa | nic | `usage_db=error` przy każdym wywołaniu | `usage_db=ok` | **bramka fail-open** (OB-178) |
| `recordCall` pada w nocy | karta „Brak wywołań” | ` usage=record_failed` na końcu linii `summarise:` | nic | **zalogowane, nieprzechwycone** (OB-179) |
| Tura przerwana przed `result` | „0” zamiast „—” | `tokens=0` | nic | **fałszywe zero** (OB-181) |
| `ai-digest-manual.path` wyłączona / trigger-limit-hit | „Serwer nie podjął żądania.”, potem zawsze `busy` | `manual_request result=ok`, potem `busy` | nic | **trwała blokada bez alarmu** (OB-189) |
| Ręczny `fetch` exit 2 | log w UI (tylko najnowszy przebieg) | `run: mode=manual step=fetch exit=2` | brak maila | **tylko ekran** (OB-190) |
| Zmiana JSON `list-timers` | „nie udało się odczytać harmonogramu” | `refused reason=schedule-unknown` | nic | **bez przyczyny** (OB-191) |
| `portal.db` nieczytelny przy GET `/` z ważnym cookie | wizytówka, 200, „Zaloguj” | jedna linia `session_check db error` na 60 s | `db=` w gotowości | **awaria wygląda jak wylogowanie** (OB-201) |
| Regresja `hasSession` zawsze false | właściciel zawsze ląduje na wizytówce | nic | smoke i verify zielone | **niewidoczne w bramkach** (OB-200) |
| DNS / refused / reset / TLS / timeout przy dodawaniu feedu | „chwilowo nie odpowiada” | `cause=dns\|refused\|reset\|tls\|timeout` | — | **dobre** (OB-158, sonda) |
| Pętla przekierowań / 302 na `ftp:` / reset w trakcie ciała | „chwilowo nie odpowiada” | `cause=other` | — | **spłaszczone** (OB-203, OB-204, sonda) |
| Timeout tury czatu / podsumowania / podglądu | „Nie udało się…” | `cause=timeout` (`deadline` dla zawieszonego generatora) | — | **dobre** (OB-147) |

## 4. Systemowe przyczyny źródłowe

1. **Czytniki, które „nigdy nie rzucają”, nie mają kanału na błąd.**
   - `readSettingsState`, `effectiveSummariseConfig`, `readPreviewInput`, `readUsageStatus`, `withUsageRead` i `requestManualRun` zamieniają awarię na słowo stanu (`unreadable`, `unavailable`, `io`, `not_installed`) i wyrzucają obiekt błędu.
   - Wrappery (`StoreFault`, `guardStore`) chowają albo wymyślają kod, a `describeDbError` nie przechodzi po `cause`.
   - Wyjaśnia: OB-166, OB-170, OB-171, OB-176, OB-183, OB-192, OB-193, OB-204, OB-146.
2. **Bezpieczne fallbacki nie mają własnego alarmu.**
   - Trzy zachowania chronią użytkownika: powrót do domyślnego promptu, fail-closed bramki puli i `exit 0` ręcznego przebiegu.
   - Stan zdegradowany widać tylko w UI albo w słowie, którego nikt nie parsuje.
   - Wyjaśnia: OB-165, OB-167, OB-177, OB-179, OB-189, OB-190, OB-201.
3. **Parsery to ręczne listy, które nie rosną razem z kodem.**
   - Gotowość jest czytana przez `mode_check`, `ad-ops status` i `prod-verify`, a dziennik przez `cmd_runs` i `daily_alerts`. Żadna z tych par nie ma testu parzystości.
   - Każdy nowy magazyn, nowe słowo i nowa jednostka (`usage_db`, `settings`, `ai-digest-manual.path`, `usage=record_failed`, `chat_fake=refused`) ląduje poza nimi.
   - Zmiany w `deploy/` działają dopiero po reinstalacji, której stanu nie widać.
   - Wyjaśnia: OB-177, OB-179, OB-189, OB-205, OB-163, OB-150, OB-81.
4. **„Nieznane, nigdy 0” obowiązuje tylko w wyświetlaniu.**
   - Agregacja (`COALESCE 0`, `?? 0`) i bramka liczą nieznane jako zero, a wiersz `partial` może mieć same nulle.
   - Część najbardziej wrażliwa na zmianę kształtu wiadomości SDK to właśnie bramka puli.
   - Wyjaśnia: OB-180, OB-181, OB-182.
5. **Bramki sprawdzają tylko gałąź niezalogowaną i tylko odczyt.**
   - Smoke sprawdza wizytówkę, a nie Przegląd z sesją.
   - Sondy magazynów otwierają je tylko do odczytu, nigdy nie sprawdzają zapisu.
   - `image-smoke` nie otwiera migracji dołączonych do portalu.
   - Wyjaśnia: OB-178, OB-188, OB-200.

## 5. Ustalenia według obszaru

### Ustawienia `/settings` (S-07)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-165 ✔ | `src/core/settings/effective.ts` `effectiveSummariseConfig`; `src/core/db/settings.ts` `readSettingsState`; nagłówek w `src/core/run-summarise.ts` (`settings=`); `deploy/systemd/ai-digest-run.sh` `daily_alerts` | coverage-gap | **critical** | Przy `too_new`, `unreadable` albo chwilowym `SQLITE_BUSY` każda noc idzie na prompcie i modelu z obrazu. Digest wychodzi, prompt właściciela przepada. Słowo jest tylko w surowym journalctl. | Powód alertu `settings-store` w `daily_alerts`, gdy `settings=` nie jest `ok\|absent`. To samo słowo w kontroli piątkowej. BUSY ponawiać, a nie degradować. |
| OB-166 | `src/core/db/settings.ts` `readSettingsState` (dwa `catch`); `src/core/settings/operations.ts` `guardStore`; `src/app/settings/settings-props.ts` `settingsProps` | identity-lost | high | Strona loguje `settings_db=unreadable` bez ogona. `guardStore` wymyśla `Error SETTINGS_UNREADABLE` / `DB_TOO_NEW`. CORRUPT, NOTADB, BUSY i EACCES wyglądają tak samo. | `readSettingsState` zwraca `{state, code: describeDbError(e)}`, a oba miejsca logowania przekazują kod. |
| OB-167 | `src/core/run-summarise.ts` `summariseOne` / `recordFailure`, `FAILURE_STREAK_LIMIT` | coverage-gap | high | Zły prompt albo model daje `class=item`. Przy 1–2 materiałach na noc exit 1 (sukces daily, brak maila). Po 3 nocach materiały są wyczerpane na stałe i cofnięcie promptu ich nie wraca. Zapis promptu nie wymaga udanego podglądu. | Alert, gdy `ok=0 failed≥1` przy `prompt=data`. Albo nie liczyć prób pod wersją promptu, która nigdy się nie udała. |
| OB-168 | `run-summarise.ts` (linia `failed attempts=… reason=`); `store.recordFailure` | missing-context | medium | `prompt=<sha8> model=` jest tylko w liniach sukcesu, a `summary_failures` nie przechowuje sha promptu. Nie da się powiązać serii porażek z zapisem promptu. | `prompt=<sha8> model=<id>` w liniach porażek, `prompt_sha256` w wierszu. |
| OB-169 | `src/app/settings/actions.ts` `journal` / `finish` | missing-context | medium | `settings_save=ok kind=prompt` nie mówi, która wersja jest aktywna. Bez otwierania `settings.db` nie da się dopasować tego do `prompt=data/<sha8>` w nocy. | `version=<id> sha8=<…>` / `model=<id>` w liniach `ok`. |
| OB-170 | `src/core/settings/preview.ts` `execute`, `readPreviewInput` (`{ log: undefined }`) | flattened-response | medium | Cztery różne awarie (settle, otwarcie bazy silnika, dostępność, `beginPreview`) dają jedno `settings_preview=refused reason=unavailable`. BUSY w trakcie nocnego przebiegu wygląda jak awaria. | `cause=<code>` z `readPreviewInput`, a busy mapować na `busy`/`paused`. |
| OB-171 | `settings-props.ts` `candidatesFor` | swallowed | medium | Gdy baza silnika jest nieczytelna albo zajęta, lista materiałów do podglądu jest pusta, co wygląda jak „brak materiałów”. W logu nie ma linii `engine_db=`. | Jedna linia `engine_db=<code>` i „niedostępne” zamiast pustej listy. |
| OB-172 | `settings-props.ts` `modelView` wobec `effective.ts` | flattened-response | low | Zapisany model, którego nie ma już w `SUMMARY_MODELS`: silnik używa modelu z obrazu, a strona mówi „Wybrany w portalu.”. | Słowo nagłówka `model_ignored=<id>` i ostrzeżenie na stronie. |
| OB-173 | `effective.ts` `promptOf`, `promptView` | swallowed | low | Wskaźnik na nieistniejącą wersję daje `prompt=image/…`, czego nie da się odróżnić od świadomego resetu. | `prompt_pointer=dangling`. |
| OB-174 | `src/app/settings/use-preview-stream.ts` `start` | flattened-response | low | Odpowiedzi 400, 413, 415 i 500 stają się gołym `error`, a słowo z ciała odpowiedzi przepada. | Czytać `error` z JSON do `reason`. |
| OB-175 | `preview.ts` `execute` (`catch {}` wokół `withDeadline` → `cause=query_failed`; `cause=none` w liniach `done`) | identity-lost / noise | low | Błąd w adapterze albo wrapperze nie ma nazwy. `cause=none` na udanych liniach to szum. | `thrownCause(e)` plus ` \| Name CODE`. Bez `cause=` na `done`. |

### Pomiar zużycia (`usage-metering`)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-176 ✔ | `src/core/chat/guards.ts` `StoreFault` / `fault` / `faultWord`; `src/core/portal/log.ts` `describeDbError` | identity-lost | high | Każda awaria bramki puli (`DB_TOO_NEW`, `SQLITE_BUSY`, `ENOENT`) to `portal: usage_db=error \| Error` albo `settings_db=error \| Error`. Czat, podsumowanie i podgląd są odrzucane bez czytelnej przyczyny. | `describeDbError` przechodzi jeden poziom `cause`, albo `StoreFault` kopiuje `name` i `code`. |
| OB-177 | `src/core/portal/readiness.ts` `optionalStoreLines` (brak linii `settings_db=`); `ai-digest-run.sh` `portal_ready` / `mode_check`; `deploy/ops/ad-ops-root` `portal_state`; `scripts/prod-verify.sh` `chat_class` | coverage-gap | high | Uszkodzony albo za nowy `usage.db` lub `settings.db` (także z winy obrazu, np. brak migracji) wyłącza czat dla każdej tury, a `ready=yes`, `portal_chat=enabled` i verify są zielone. Nie ma rollbacku ani maila. Rozszerza OB-150 i OB-81. | Linia `settings_db=`, klucze `portal_usage_db=` i `portal_settings_db=`, alarm piątkowy `usage-db` / `settings-db`, klasyfikacja w verify. Te same fixtures. |
| OB-178 | `src/core/usage/record.ts` `bindUsage`; `readiness.ts` `optionalStoreLines` (tylko odczyt) | coverage-gap / missing-throw | high | Przy ROFS, EACCES albo SQLITE_FULL na zapisie każdy INSERT jest połykany, a odczyty w `sumTokensSince` działają. Suma puli przestaje rosnąć i bramka przepuszcza wszystko. Gotowość mówi `usage_db=ok`. | Licznik kolejnych porażek zapisu → odmowa i problem w gotowości. Albo sonda zapisu przy `?smtp=1`. |
| OB-179 | `src/core/run-summarise.ts` `recorderFor` (`catch { usageFailed = true }`), `usageWords` | logged-not-captured | medium | ` usage=record_failed` stoi na końcu linii `summarise:`. `cmd_runs` pokazuje z tego taga tylko `run:`, a `daily_alerts` tego nie szuka. Nocne wiersze mogą brakować tygodniami. Runbook § 15 każe „patrzeć”, ale żadne narzędzie tego nie pokazuje. | Linia `summarise: usage record=failed n=<k> \| Name CODE` i token `usage-record` w `reasons=`. |
| OB-180 | `src/core/db/usage.ts` `TOKENS` / `AGG` (`COALESCE 0`); `src/core/usage/extract.ts` `poolTokens` | flattened-response | medium | Wiersz `measured='none'` dodaje do puli 0. Po zmianie kształtu SDK, gdy każde wywołanie jest `none`, pula nigdy się nie zamyka. W dzienniku słowo ` tokens=` po prostu znika. | ` tokens=unknown` w linii i próg wywołań `none` na dzień → odmowa. |
| OB-181 ✔ | `extract.ts` `accumulateStream` (zwraca `{...sample ?? {}}` dla każdego zdarzenia) + `usageOfStream`; `src/core/chat/agent.ts` (`sample ? usageOfStream(sample) : NO_USAGE`) | flattened-response | medium | Po dowolnej wiadomości `sample` jest `{}`, a nie null. Tura przerwana przed `message_start` zapisuje `partial` z samymi nullami. Licznik `unmeasured` jej nie widzi, dziennik mówi `tokens=0`, a miernik i karta „0” zamiast „—”. | `usageOfStream` zwraca `none`, gdy wszystkie cztery liczniki są null. |
| OB-182 | `run-summarise.ts` `recorderFor` (`usageCost += u.costUsd ?? 0`) | missing-context | medium | Mieszana partia drukuje `tokens=` i `cost_usd=`, które wyglądają na dokładne, a pomijają próby niezmierzone, także `no_result` i `thrown`, które zużyły tokeny. | ` unmeasured=<n> cost_unknown=<n>`. |
| OB-183 | `src/core/status/usage.ts` `readUsageStatus` (zewnętrzny `catch {}`, `readWeekCost` → null, `readPoolSizes`); `db/usage.ts` `withUsageRead`; `src/core/run-usage.ts` (`usage: unavailable`) | swallowed | medium | Karta mówi „Niedostępne” albo „—” i nie ma żadnej linii w dzienniku. CLI awaryjne też nie podaje przyczyny. | `portalLog("usage_db=<word>", { error })` z deduplikacją. CLI dopisuje ` \| Name CODE`. |
| OB-184 | `src/core/run-backup.ts` (wspólny `catch`); `src/core/db/backup.ts` (komunikaty bez ścieżki) | identity-lost / config | medium | Uszkodzony albo za nowy `settings.db` lub `usage.db` (opt-in) wywraca cały nocny backup, razem z `ai-digest.db`. Mail mówi `integrity_check failed`, ale nie mówi, której bazy dotyczy. Plus: to dziś jedyny alarm na zepsuty `settings.db`. | `store=<name>` w błędzie. Rozważyć, czy awaria bazy pobocznej ma zachować snapshot silnika (`meta` `…_db=failed`). |
| OB-185 | `src/app/items/[id]/chat-props.ts` `usageView` | identity-lost | low | `readPoolSizes` i `sumTokensSince` nie są owinięte w `fault()`. Awaria `settings.db` loguje się jako `usage_db=error`. | `fault("settings")` / `fault("usage")`. |
| OB-186 | `src/core/settings/pool.ts` `readPoolSizes` | swallowed / config | low | Wiersz puli poza zakresem po cichu staje się wartością domyślną, a `source` nadal mówi `data`. | `settings_db=pool_invalid`. |
| OB-187 | `readiness.ts` `optionalStoreLines` | noise | low | `usage_db=ok version=<v>/<v>`: wersja pliku powtórzona dwa razy, a nie para wersja/cel. Dryfu nie da się odczytać. | `version=<v>/<migrationCount>`. |
| OB-188 | `scripts/image-smoke.sh` (sprawdza tylko ścieżki `/app/src/...`); `next.config.ts` `outputFileTracingIncludes` | config | medium | Smoke portalu biegnie z `usage_db=absent` i nigdy nie otwiera dołączonych `settings-migrations` ani `usage-migrations`. Usunięty include przechodzi smoke. Pierwszy `recordCall` daje wtedy `usage_db=error \| Error ENOENT`, a verify jest zielone. | Smoke `/app/portal` z zasianymi `settings.db` i `usage.db`, z asercją `usage_db=ok`. |

### Ręczny przebieg z dziennikiem (S-08)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-189 ✔ | `src/core/manual/request.ts` `requestManualRun` (reguła `busy`: `requestPresent && !hasStateFile`); `src/app/dashboard/manual-copy.ts` `actionsDisabled`; `deploy/systemd/ai-digest-manual.path` (`TriggerLimitBurst=5`); `ai-digest-run.sh` `mode_check`; `ad-ops-root` `cmd_status` | coverage-gap | high | `install-ops.sh` zakłada spool, ale nie włącza jednostki path, więc portal uważa funkcję za zainstalowaną. Pierwsze kliknięcie zostawia osieroconą prośbę: po 60 s „Serwer nie podjął żądania.”, a potem każde kliknięcie daje `busy` na zawsze. Ten sam stan po `trigger-limit-hit` (5 maili z `die`, potem cisza). Kontrola i `ad-ops status` nie znają jednostki path. | `manual_path=<enabled\|disabled> active=` w `status` i w linii kontroli. Reguła `busy` ignoruje prośbę starszą niż `NOT_PICKED_UP_MS`. |
| OB-190 | `ai-digest-run.sh` `mode_manual` (`finish 0`), `step` (`outfd=7` → /dev/null w trybie manual), `manual_prune` (10 par, odmowy też się liczą) | logged-not-captured | high | Ręczny `fetch` albo `build-digest` z exit 1 lub 2 nie wysyła maila. Dziennik ma tylko `step=fetch exit=2`, bez stanu i bez id. Log istnieje tylko w `state/<id>.log`, a dziesięć kliknięć w cooldownie go usuwa. UI pokazuje tylko najnowszy przebieg, więc jedna odmowa ukrywa porażkę. | Terminalna linia `run: mode=manual kind= id= state= exit= reason=`, kopia stałych linii silnika do journala, odmowy przycinane osobno. Exit 2 kroku → powód alertu. |
| OB-191 | `ai-digest-run.sh` `mode_manual` (`systemctl show -P ActiveState`, `systemctl list-timers --output=json`, oba `2>/dev/null`, regex `"next":([0-9]{7,19})`) | flattened-response | high | Zmiana wyjścia systemd odrzuca każdą prośbę jako `schedule-unknown`, bez nazwy jednostki i bez informacji, czy padło wywołanie, czy parsowanie. Raz już się zdarzyło (fix `0323ab0`). | `reason=schedule-unknown unit=<n> cause=<exit\|parse>`. Kontrola piątkowa robi ten sam parse na żywych timerach. |
| OB-192 | `request.ts` `requestManualRun` (trzy gołe `catch`, `finish` bez `error`); `src/core/manual/status.ts` | missing-context | medium | `statSync` z EACCES albo ENOTDIR (np. dryf właściciela po reinstalacji) daje `not_installed`, tak jak ENOENT. EROFS i ENOSPC przy zapisie dają gołe `io`. | `error: e` → ` \| Name CODE`. `not_installed` tylko dla ENOENT. |
| OB-193 | `status.ts` `readManualStatus` (`catch` wokół `listRuns`) | flattened-response | medium | Nieczytelny `state/` wygląda jak „brak przebiegów” albo „Czeka na serwer”, a polling co 2 s trwa bez końca. W logu jest tylko `result=io`, raz na 60 s, bez kodu. | Jawny stan `unreadable` w odpowiedzi i errno w linii. |
| OB-194 | `status.ts` `listRuns` (`readSmall`, `parseStateLine` → null), `view` | swallowed | medium | Nowy format wrappera (z `deploy/`, który ma inny cykl niż obraz) czytany przez starszy portal daje „Stan nieznany” dla każdego przebiegu, bez linii w dzienniku. Rozszerza OB-163. | `manual_state=unparsed` z deduplikacją, bez treści. |
| OB-195 | `ai-digest-run.sh` `manual_abort`, `cleanup` | identity-lost | medium | Awaria `manual_log` albo `mv` po udanym kroku nadpisuje wynik: `failed exit=- reason=wrapper`, choć fetch się zapisał. Timeout jednostki (143) też daje `wrapper`. | `LAST_RC` w linii `manual_abort`, a 143 mapować na `timeout`. |
| OB-196 | `mode_manual` (usuwanie duplikatów); `request.ts` (sprawdzenie, potem zapis, bez atomowości); `manual-copy.ts` `isNonTerminal` | swallowed | medium | Przy dwóch kartach druga prośba jest usuwana bez pliku stanu, a jej karta czeka bez końca. Dziennik ma tylko `duplicate=1`. | Stan `refused reason=duplicate` dla każdej usuniętej prośby. |
| OB-197 | `request.ts` `finish`; `ai-digest-run.sh` `finish` | identity-lost | low | `manual_request … result=ok` nie ma `id=`, więc nie da się go dopasować do `run: mode=manual`. `manual:10` w `cmd_runs` to około 3 przebiegi. | `id=<epoch-hex>` w obu liniach. |
| OB-198 | `src/app/dashboard/manual-run.tsx` `poll` (`if (!res.ok) return;`, pusty `catch`); `manual-actions.ts` `startManualRun` (zły `kind` → `io` bez linii) | swallowed | low | Odpowiedź 500 albo długa przerwa zostawia na ekranie „W toku”. | Po N porażkach „brak połączenia”. `result=bad_kind`. |
| OB-199 | `src/core/manual/config.ts` `RUNNING_STALE_MS` wobec `ai-digest-manual.service` `TimeoutStartSec` i budżetu `step` | config | low | Dziś się zgadzają, ale nic tego nie sprawdza. Wydłużenie kroku pokaże zdrowy przebieg jako „nieznany” i odblokuje `busy` w trakcie biegu. | Test parzystości między jednostką a stałą TS. |

### Wizytówka `/` i klasyfikacja błędów pobierania (landing + audit-fixes)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-200 | `scripts/portal-local.sh` `smoke`; `scripts/image-smoke.sh` („root 200 landing” z fałszywym cookie); brak joba E2E w `scripts/ci-local.sh` | coverage-gap | high | Regresja, przez którą `hasSession` zawsze zwraca false (nazwa cookie, `secureCookie` ze schematu `PORTAL_PUBLIC_URL`, błąd w `findSession`), przechodzi każdą bramkę. Asercja z fałszywym cookie przechodzi właśnie dzięki tej regresji. Właściciel dostaje `login_confirm` ok i zawsze ląduje na wizytówce. | W image-smoke zasiać sesję w `portal.db` i sprawdzić, że `/` z tym cookie zwraca Przegląd. Albo E2E `setup` w `ci-local`. |
| OB-201 | `src/proxy.ts` `proxy` (`signedIn = … hasSession(…)`); `src/core/portal/login.ts` `hasSession` (`catch` → false) | flattened-response | medium | Nieczytelny, zajęty albo uszkodzony `portal.db` z ważnym cookie daje wizytówkę z 200 i „Zaloguj”. To wygląda jak wygasła sesja, a nie awaria. W logu jedna linia z deduplikacją. Rozszerza OB-39. | `hasSession` → `yes\|no\|unknown`. Dla `unknown` z cookie: 503 ze stałą stroną i `session_check=unknown`. |
| OB-202 | `login.ts` `hasSession` (`findSession` → false); `proxy` (brak cookie o oczekiwanej nazwie) | identity-lost | medium | Wygaśnięcie, odtworzony `portal.db` i niezgodność nazwy cookie wyglądają tak samo i nic nie logują. Przez to OB-200 nie da się zdiagnozować z `ssh ad-ops runs`. | `session_check=miss reason=no_row\|other_cookie_name` z deduplikacją. |
| OB-203 ✔ | `src/core/blogs/guarded-fetch.ts` (pętla hopów: `too many redirects`, `(scheme)`); `src/core/blogs/feed-check.ts` `checkFeed`; `src/core/sources/operations.ts` `sourceCause` | flattened-response | medium | Sonda: pętla przekierowań i 302 na `ftp:` dają `{"status":"temporary","detail":"feed request failed (Error)","cause":"other"}`. Błędy trwałe są pokazywane jako chwilowe, a powód przepada. | Typowany błąd odmowy (jak `BlockedAddressError`) → `refused reason=redirects\|scheme`. |
| OB-204 ✔ | `src/core/blogs/http.ts` `readBody` (`catch { throw new Error("request failed (body read)") }`) | swallowed | medium | Sonda: reset w trakcie ciała daje `cause=other`. W nocnym `fetch` i na stronie fallback `source_health.last_reason` traci kod. Timeout sygnału w trakcie ciała przychodzi jako `ECONNRESET`. | `request failed (body read ${transportTags(err)})`, a `signal.aborted` → `TimeoutError`. |
| OB-205 | `deploy/ops/install-ops.sh`; `ad-ops-root` `cmd_status`; archiwum `2026-11-17-audit-fixes-ob158` (wiersze `[human]` 4.8/4.9); `prod-verify.sh` (notice, exit 0) | config | medium | Do reinstalacji klucze OB-149 nie istnieją, a jedynym sygnałem jest notice w verify przy każdym deployu. Nic nie mówi, która wersja `deploy/` jest zainstalowana. Jednostki S-08 mają tę samą zależność. | `install-ops.sh` zapisuje sha, `ad-ops status` drukuje `ops_sha=`, a kontrola alarmuje, gdy `deploy/` zmienił się po tym sha. |
| OB-206 | `scripts/prod-verify.sh` `chat_class` (gałąź magazynów) | flattened-response | low | `portal_chat_db=other` (błąd bez kodu) jest traktowane jako wina obrazu → rollback. `busy` na `chat.db` daje exit 3 bez ponowienia. Rozszerza OB-81. | `other` jako notice, a przy `busy` jedno ponowienie. |
| OB-207 | `src/core/sources/operations.test.ts` (TLS jako rzucony obiekt), `http.test.ts` (sam kształt abort) | coverage-gap | low | Dziś działa (sonda: `DEPTH_ZERO_SELF_SIGNED_CERT` → `tls`, `ABORT_ERR` → `timeout`), ale zmiana kodów w Node nie wywróci żadnego testu. | Przypadki self-signed `https.createServer` i zawieszonego serwera w bloku prawdziwego transportu. |
| OB-208 | `src/core/collect-blogs.ts` `collectBlogs` (`${url}: failed: ${reason}`), `src/core/blogs/page.ts` `fetchPostText` | missing-context | low | Ta sama awaria to `cause=dns` w portalu i `request failed (TypeError ENOTFOUND getaddrinfo)` w `fetch` i `source_health`. | ` cause=${sourceCause(err)}` w linii feedu i w `last_reason`. |

### Infrastruktura przekrojowa

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-209 | `scripts/prod-deploy-local.sh` (`"$SMOKE" "$IMG" >/dev/null 2>&1`); `scripts/docker-space.sh` (prune `>/dev/null 2>&1 \|\| true`) | missing-context | low | Nieudany smoke przy deployu nie podaje powodu. Nieudany prune widać tylko jako `freed_gb=0`. | Ogon wyjścia smoke przy porażce, `prune=failed` w linii `docker-space:`. |

`chat_fake=refused` (`src/core/chat/query-source.ts`) nadal nie przechodzi przez `cmd_runs`, a test parzystości nadal nie istnieje. To pozostaje OB-163, bez nowego numeru.

## 6. Zalecana kolejność poprawek

1. **OB-165 i OB-179** (jedna zmiana w `daily_alerts`, wymaga reinstalacji `deploy/`): powody alertu `settings-store` i `usage-record` z nagłówka i linii `summarise:`. Tanie i usuwa jedyny CRITICAL. Prywatność: same słowa, bez treści promptu.
2. **OB-176** (jedna funkcja): `describeDbError` przechodzi jeden poziom `cause`. Od razu naprawia ogony `usage_db=` i `settings_db=` we wszystkich miejscach bramki. Razem z tym OB-166: `readSettingsState` zwraca kod.
3. **OB-177 i OB-188:** linia `settings_db=` w gotowości, klucze w `ad-ops status`, alarm piątkowy i klasyfikacja w verify (te same fixtures co `chat_db=`), plus smoke portalu z zasianymi magazynami. Zmiana w `deploy/`, więc reinstalacja.
4. **OB-189 i OB-190:** stan jednostki path w `status` i kontroli, starzenie osieroconej prośby, terminalna linia `run: mode=manual … state=`. Bez tego S-08 może być martwy i nikt się nie dowie.
5. **OB-200:** asercja sesji w `image-smoke`. Chroni główną ścieżkę właściciela po zmianach w proxy.
6. **OB-178, OB-180, OB-181:** bramka puli nie może się otwierać przy nieznanych liczbach (licznik porażek zapisu, `none` dla pustego `partial`, próg `none`).
7. **OB-167:** alarm „wszystkie próby padły przy `prompt=data`” przed szerszym strojeniem promptów.
8. **OB-205:** `ops_sha=`, żeby każda przyszła zmiana w `deploy/` miała widoczny stan instalacji.
9. **Reszta** (medium/low) idzie do okresowego slice'a poprawek audytów, zgodnie z zasadą zbierania ustaleń.

## 7. Zmiany od ostatniego audytu (PR #84, `6b1ff9e` → `4eebd99`)

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-158 (high) | **partly fixed** | `http.ts` `transportTags` czyta `code`/`syscall` z poziomu 0. Test „through the production guarded transport” w `operations.test.ts` biegnie na prawdziwym `node:http` (ENOTFOUND, EAI_AGAIN, refused, reset). Sonda: TLS i timeout też działają. Zostają: odczyt ciała (OB-204) i odmowy guarded fetch (OB-203). |
| OB-149 | **fixed (w repo), nie działa przed reinstalacją** | `ad-ops-root` `portal_state` drukuje `portal_chat`, `portal_chat_reason`, `portal_chat_bin`, `portal_chat_db` i `portal_share_db`. `prod-verify.sh` `chat_class` je klasyfikuje. Na serwerze czeka to na reinstalację (`[human]` 4.8/4.9). Zob. OB-205. |
| OB-147 | **fixed** | `turn.ts` i `share.ts` mapują `turn.end.reason` przez `END_CAUSE` (`timeout`, `run_active`, `disconnected`, `stopped`; `deadline` dla zawieszonego generatora). Testy przypinają wszystkie pięć. `settings/preview.ts` korzysta z tego samego wzorca. |
| OB-163 | still open | `chat_fake=refused` poza `cmd_runs`. Brak testu parzystości: `ad-ops.test.ts` sprawdza ręcznie napisane linie. |
| OB-146 | still open, worse | `throw new …Error(`: 45 → 49, nadal 0 z `cause`. Jedyne nowe `cause` (`StoreFault`) nikt nie czyta (OB-176). |
| OB-150 | still open, extended | Do `DB_TOO_OLD` dla `chat.db` doszły `usage.db` (czytnik read-only przyjmuje tylko dokładną wersję) i `settings.db`. Zob. OB-177. |
| OB-81 | still open, extended | Lista EXTERNAL bez zmian. Nowe `chat_class` traktuje `other` jako winę obrazu (OB-206). |
| OB-39 | still open, extended | Awaria sesji daje teraz wizytówkę zamiast przekierowania na `/login` (OB-201). |
| Pozostałe otwarte z #84 (OB-118–124, 129, 131–134, 139, 140, 144, 145, 150–157, 159–162, 164, OB-55) | not re-checked | Poza obszarami tego runu. Kod czatu, podsumowania i `/sources` zmienił się tylko w zakresie OB-147, OB-149 i OB-158. |

## 8. Metoda i ograniczenia

- **Agenci:** 5 równoległych audytorów tylko do odczytu: S-07, pomiar zużycia, S-08, wizytówka z fixami, infrastruktura przekrojowa (zakres `6b1ff9e..4eebd99`). Z około 60 surowych pozycji po scaleniu zostało 45 ustaleń.
  - Duplikaty zostały scalone, np. „StoreFault” z trzech raportów to OB-176, „usage_db nie czytany” z dwóch to OB-177, „path unit” z dwóch to OB-189, „ręczny exit 0” z dwóch to OB-190, a „preview catch” z trzech to OB-175.
  - Audytor S-08 dał jednostce path `critical`, a tu jest ona obniżona do `high`, bo właściciel widzi komunikat „Serwer nie podjął żądania.” (sygnał istnieje, tylko nie dla odpowiadającego).
- **Sprawdzone ręcznie:**
  - `guards.ts` `StoreFault` (`super(msg, { cause })`, bez `name` i `code`) i `log.ts` `describeDbError` (czyta tylko `e.name`/`e.code`): potwierdzone (OB-176).
  - `ai-digest-run.sh` `daily_alerts`: szuka tylko `channels ok`, `blogs: 0/`, `stopped:` i `(record|count)=failed`. Nagłówek `summarise:` kończy się `settings=${deps.settings.store}`: potwierdzone (OB-165, OB-179).
  - `request.ts` reguła `busy` (`requestPresent && !hasStateFile`); `install-ops.sh` zakłada `manual/requests` i niczego nie włącza: potwierdzone (OB-189).
  - `extract.ts` `accumulateStream` zwraca `{...(sample ?? {})}` dla każdego zdarzenia, a `agent.ts` wywołuje go dla każdej wiadomości i potem `sample ? usageOfStream(sample) : NO_USAGE`: potwierdzone (OB-181).
- **Sondy (audytor wizytówki):** dwa skrypty w scratchpadzie sesji (`probe.mts`, `probe2.mts`), prawdziwy `createGuardedFetch` z podstawionym `lookup` i lokalnymi serwerami `http`/`https`. Wyniki: ENOTFOUND, refused i reset → słowa poprawne; self-signed → `tls`; zawieszony serwer → `timeout`; pętla przekierowań, 302 na `ftp:` i reset w trakcie ciała → `cause=other`. Poza repo, bez sieci zewnętrznej.
- **Nie udowodnione:**
  - zachowanie `effectiveSummariseConfig` na prawdziwym `settings.db` z nowszą wersją (OB-165 tylko statycznie);
  - fail-open bramki puli przy awarii tylko zapisu (OB-178 tylko statycznie);
  - stan `ai-digest-manual.path` na serwerze (włączona? trigger-limit?) i to, czy reinstalacja `deploy/` po S-08 i OB-149 już się odbyła;
  - wyjście `ssh ad-ops status|runs` na produkcji;
  - kształt wiadomości strumienia SDK na prawdziwej przerwanej turze (OB-181);
  - regresja sesji (OB-200) i wizytówka przy uszkodzonym `portal.db` (OB-201) w uruchomionym portalu.
- **Przegląd repo (`src/`, bez testów):**

  | Wzorzec | `6b1ff9e` | `4eebd99` |
  |---|---|---|
  | `catch {` | 63 | 89 |
  | `catch (` | 109 | 132 |
  | `.catch(() =>` | 9 | 10 |
  | `console.error` | 20 | 22 |
  | `throw new …Error(` | 45 | 49, z `cause` 0 |

## Autonomous decisions

- **Obszary:** wzięte z argumentów kroku (cztery obszary), bez pytania. Rotacji nie było, bo wszystkie cztery to nowy kod tego runu. Zmieniłoby to polecenie audytu innych przepływów.
- **Dowód w runtime:** nie uruchomiony w trybie runu, bo polecenie kroku ustalało tryb statyczny (`--runtime` odrzucone). Sondy audytora wizytówki w scratchpadzie zostały zostawione jako dowód OB-158, OB-203 i OB-204. Zmieniłaby to decyzja maintainera o sondzie OB-165 lub OB-178 przed następnym slice'em poprawek.
- **Wagi:**
  - OB-165 dostało critical: dotyczy głównej pętli wartości i jest niewidoczne dla wszystkich czytników.
  - OB-189 obniżone do high (uzasadnienie w § 8).
  - OB-178 dostało high, nie critical, bo awaria tylko zapisu jest mało prawdopodobna bez innych objawów (pełny dysk zatrzyma też silnik).
  - Zmieniłoby to: zmiana `daily_alerts` przed kolejnym runem (OB-165 spada) albo dowód, że ROFS występuje osobno dla `data/` (OB-178 rośnie).
- **Numeracja:** nowe ustalenia od OB-165. Wcześniejsze otwarte id zostają pod starym numerem (§ 7) i nie są liczone we `findings` we frontmatterze.

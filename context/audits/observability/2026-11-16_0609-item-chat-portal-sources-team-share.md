---
type: observability-audit
date: 2026-11-16 06:09
mode: audit
commit: 8603f6f
branch: docs/observability-audit-2026-11-15-obsfix4-s04-s06-s05
dirty_tree: false
areas: [item-chat, portal-sources, team-summary-share]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, OnFailure= mail, ad-ops status/runs, prod-verify, Friday check)
previous_report: context/audits/observability/2026-11-14_0206-portal-readiness-dashboard-items.md
findings: { critical: 2, high: 13, medium: 16, low: 5 }
---

# Audyt obserwowalności: czat o materiale, źródła z portalu, podsumowanie dla zespołu (2026-11-16)

Ten audyt zamyka run `2026-11-15-obsfix4-s04-s06-s05`. W runie weszły: fix `portal-audit-fixes` (#77), S-04 `item-chat` (#78), S-06 `portal-sources` (#79) i S-05 `team-summary-share` (#80). Audyt jest statyczny: nic nie zostało uruchomione. Numeracja ustaleń kontynuuje raport z 2026-11-14, który kończył się na OB-110.

**Ważne zastrzeżenie.** Czat i podsumowanie działają na produkcji w trybie „dark”, bo w `portal.env` nie ma tokenu, więc `chat.db` i `share.db` nie powstają. Ustalenia z obszarów czatu i podsumowania (w tym oba CRITICAL) są ukryte: ujawnią się w dniu, w którym właściciel włączy token. Dziś działają już ustalenia o `/sources` i o znaczniku run-active (OB-118, OB-119).

## 1. TL;DR

- **Diagnoza jest liczona, a potem wyrzucana na granicy warstwy.** Adapter SDK liczy `reason` (status HTTP, `deadline`, `no result message`), operacje źródeł liczą `detail` (`ENOTFOUND`, `HTTP 503`, powód z YouTube), a `describeDbError` jest gotowy do użycia. Mimo to `turn.ts` `logTurn`, `share.ts` `logShare`, `sources/actions.ts` i większość nowych `catch {}` logują same stałe słowa (`reason=error`, `result=failed`, `reason=unavailable`). Każda awaria SDK, bazy lub pliku daje w dzienniku jedno nieodróżnialne słowo (OB-112, OB-115, OB-125, OB-126).
- **CRITICAL 1: ostrzeżenie limitu wstrzymuje czat na wiele dni po cichu.** `agent.ts` uznaje za limit każdy `rate_limit_event` ze statusem innym niż `allowed`, czyli także `allowed_warning`. Pauza trwa do `resetsAt` (przy limicie 7-dniowym do 8 dni), a w dzienniku widać tylko `chat_turn=paused reason=limit` bez statusu i typu (OB-111).
- **CRITICAL 2: częściowe odrzucenie adresatów wygląda jak sukces.** `sendShare` czyta z wyniku nodemailera tylko `messageId`. Odbiorca odrzucony przez RCPT 5xx nie dostaje maila, a właściciel widzi „Przekazano do wysyłki” i w logu jest `share_send=sent recipients=<n>` (OB-135).
- **Funkcje w trybie dark omijają bramki.** Gotowość, `prod-verify`, kontrola piątkowa i backup traktują `chat.db`, `share.db` i binarkę Claude jako informacyjne albo opcjonalne. `chat=disabled` znaczy jednocześnie „brak tokenu”, „ustawiony `ANTHROPIC_API_KEY`” i „obraz bez binarki”. W dniu włączenia nic nie odróżni „wyłączony” od „zepsuty” (OB-113, OB-114, OB-143).
- **Stany trwałe bez alarmu.** Pauza limitu, odrzucony token, nieaktualny znacznik run-active i wiersz udostępnienia zawieszony w `sending` są widoczne najwyżej w okienku czatu. Linia `run_active=stale` nie przechodzi nawet przez filtr `ad-ops runs` (OB-116, OB-119, OB-121, OB-136).
- **Fix #77 działa.** OB-23, OB-82, OB-93, OB-94, OB-95, OB-96, OB-68, OB-69, OB-50, OB-97 i OB-104 są naprawione. OB-83 i OB-100 są naprawione częściowo. Nowa strona `/sources` powtarza jednak dokładnie wzorzec OB-97 (OB-128).

## 2. Model przechwytywania

Nie ma trackera błędów. Awaria dociera do człowieka czterema drogami.

1. **E-mail.** `OnFailure=` uruchamia `ai-digest-alert@.service`, a ta `notify-failure` z ogonem dziennika. Dotyczy jednostek silnika i portalu (`deploy/systemd/*.service`, `ai-digest-run.sh`). Piątkowy `mode_check` czyta stemple, timery, `portal_line` i `portal_ready` (`?smtp=1`), w tym `engine_db=` i `runs_db=` (fix #77).
2. **`ssh ad-ops status|runs`.** Filtr `cmd_runs` w `deploy/ops/ad-ops-root` przepuszcza stałą listę prefiksów `portal: …`, teraz także `chat_turn=`, `chat_db=`, `share_generate=`, `share_send=`, `share_db=`, `source_add`, `source_remove` i `request_error`. Ogon ` | Name CODE` zostaje (OB-68 naprawione). Okno portalu to 20 ostatnich linii, wspólne dla wszystkich zdarzeń.
3. **Deploy.** `deploy.yml` (job `portal` failuje przy niezdrowym portalu, OB-82) oraz `prod-verify.sh` z klasyfikacją gotowości. `readiness.ts` `checkReadiness`: `ready = config && portal.db && smtp`. Linie `engine_db=`, `runs_db=`, `chat=` i `sources_channels=` są informacyjne. `chat=` i `sources_channels=` nie czyta żaden parser.
4. **Dziennik portalu.** Jedynym loggerem jest `src/core/portal/log.ts` `portalLog`: deduplikacja 60 s, nigdy nie rzuca, nigdy nie wypisuje treści komunikatu. `src/instrumentation.ts` `onRequestError` → `request-error.ts` `logRequestError` łapie błędy renderu, route handlerów, akcji i proxy, ale **tylko te, które wyciekną z handlera**. Nie widzi błędów wewnątrz `ReadableStream` SSE ani niczego, co kod sam złapał. Do tego `src/app/error.tsx` i `global-error.tsx`.

Nowe w tym runie:

- **Czat.** Trasa SSE `src/app/api/items/[id]/chat/route.ts`, `src/core/chat/{agent,turn,guards,active-turn,deadline,claude-bin}.ts`, store `src/core/db/chat.ts` (własny tor migracji). Znacznik run-active zapisuje wrapper (`write_marker`, best effort), czyta go `guards.ts` `runActiveMarker` (fail-open).
- **Podsumowanie.** Trasa SSE `.../share/route.ts`, `src/core/chat/share.ts`, `src/core/share/{operations,rules}.ts`, store `src/core/db/share.ts`. Limity: 10 adresatów, 10 wysyłek dziennie. Stan `uncertain` po zerwaniu połączenia SMTP. `settleStaleShares` uruchamia się tylko przy wejściu na stronę.
- **Źródła.** `src/app/sources/actions.ts` → `src/core/sources/operations.ts` (blokada + atomowy rename `<root>/data/sources.yaml` z fallbackiem do roota), strażnik SSRF `src/core/blogs/guarded-fetch.ts`, CLI `run-remove-source.ts`.
- **Backup.** `run-backup.ts` robi snapshot `chat.db` i `share.db`, jeśli istnieją. Ich brak jest zapisywany tylko w `meta`.

Tożsamość wdrożenia: tag obrazu = sha (`portal: start tag=`). Prywatność: wszędzie tylko nazwy, stałe słowa, liczby i kody. Żaden audytor nie znalazł adresu, pytania ani odpowiedzi w dzienniku.

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Odpowiedź / UI | Dziennik | Alarm / verify | Werdykt |
|---|---|---|---|---|
| `rate_limit_event status=allowed_warning` | czat „wstrzymany do …” na wiele dni | `chat_turn=paused reason=limit` | nic | **błędne i niewidoczne** (OB-111) |
| SDK 529 / crash CLI / brak `result` / termin | „Nie udało się dokończyć odpowiedzi” | `chat_turn=error reason=error` | nic | **nie do zdiagnozowania** (OB-112) |
| OOM-kill dziecka `claude`, ENOSPC na tmpfs `/home/node` | jak wyżej | jak wyżej, stderr CLI nie jest zbierany | brak `stopped oom=` (kontener żyje) | **niewidoczne** (OB-113) |
| Obraz bez rozwiązywalnej binarki Claude przy ustawionym tokenie | „brak dostępu do subskrypcji” | `chat=disabled` (informacyjne) | `ready=yes`, verify 0 | **zła klasa** (OB-114) |
| `chat.db`/`share.db` uszkodzony, nowszy albo `BUSY` w turze | „niedostępne” | `chat_turn=refused reason=unavailable`, bez kodu | nic | **spłaszczone** (OB-115) |
| Token odwołany (401/403) | ogólny błąd przy każdym pytaniu | `chat_turn=error reason=auth` | `chat=enabled` | **bez eskalacji** (OB-116) |
| Wrapper zabity `kill -9` / reboot | czat wstrzymany do 3,5 h | `run_active=stale` **odfiltrowane** z `runs` | nic | **niewidoczne** (OB-119) |
| Nieudany zapis znacznika | czat działa w trakcie streszczania | nic | nic | **ciche (fail-open)** (OB-118) |
| RCPT 5xx dla części adresatów | „Przekazano do wysyłki” | `share_send=sent recipients=<n>` | nic | **niewidoczne** (OB-135) |
| Wyjątek po `beginSend` | „Nie udało się wysłać”, wiersz `sending` → `uncertain` po 10 min | `share_send=failed`, czasem z błędem SQLite zamiast SMTP | nic | **zła przyczyna** (OB-136) |
| EACCES/EROFS przy zapisie `data/sources.yaml` | „Nie udało się wykonać operacji” | `source_add result=failed kind=unknown` | `ready=yes` | **nie do zdiagnozowania** (OB-125, OB-133) |
| Unieważniony `YOUTUBE_API_KEY` / quota | „Źródło chwilowo nie odpowiada” | `result=temporary kind=channel` | `sources_channels=enabled` | **zła klasa** (OB-127) |
| Zepsuty `data/sources.yaml` przy otwarciu `/sources` | stan „niedostępny” | nic | nocny `fetch` exit 2 → mail | portal ślepy, silnik widzi (OB-128) |
| Błąd renderu komponentu klienckiego (czat, notatka) | „Błąd został zapisany w dzienniku serwera” | nic | nic | **fałszywa obietnica** (OB-145) |

## 4. Systemowe przyczyny źródłowe

1. **Przyczyna jest liczona, a potem wycinana na granicy.** Zasada „żadnych wartości w logu” została wykonana przez wycięcie przyczyny, a nie przez zamianę jej na stałe słowo albo kod. `describeDbError` i `transportTags` już to robią, ale nie są przekazywane do `portalLog`. Brakuje jednego helpera „złap → `portalLog(event, { error })` → słowo dla UI”. Wyjaśnia: OB-112, OB-115, OB-120, OB-125, OB-126, OB-128, OB-139, OB-140, OB-141, OB-146.
2. **Funkcje w trybie dark nie mają bramek.** Czat i podsumowanie są wyłączone, więc gotowość, `prod-verify`, piątek i backup traktują ich zależności jako informacyjne. „Wyłączony” i „zepsuty” dają to samo słowo. Wyjaśnia: OB-113, OB-114, OB-116, OB-143, OB-144.
3. **Stan trwały bez sygnału.** Pauza, odrzucony token, znacznik i zawieszony wiersz `sending` żyją tylko w bazie lub w pliku i w UI. Nic nie liczy ich wieku ani nie podnosi ich w `status`, w gotowości czy w piątkowej kontroli. Wyjaśnia: OB-111, OB-116, OB-118, OB-119, OB-121, OB-136.
4. **Klient spłaszcza wynik.** Serwer wysyła stałe słowa (`reason`, `until`, status HTTP), ale `use-chat-stream.ts` i `use-share-stream.ts` ich nie czytają. Wywołania Server Actions `void …then` nie mają `.catch`, a `catch` przy wysyłce twierdzi „nie wysłano”. Wyjaśnia: OB-117, OB-137, OB-138, OB-142, OB-145.
5. **Ręcznie utrzymywane listy i wspólne okno.** Filtr `cmd_runs` nie ma testu „każdy `portalLog("…")` z `src/` przechodzi”. Dlatego `run_active=stale` wypadło. Zdarzenia sukcesu (`chat_turn=ok`, `share_send=sent`, `source_add`) mają losowy `dedupKey` i dzielą jedno 20-liniowe okno z `request_error` i `stopped`. Wyjaśnia: OB-119, OB-123.
6. **Kubeł „chwilowo”.** W `/sources` awarie konfiguracji (klucz, quota, CA, DNS kontenera), błędy użytkownika (literówka w hoście) i trwałe blokady (403, strona challenge) trafiają do `temporary` albo `not_feed`. Wyjaśnia: OB-126, OB-127, OB-129, OB-130.

## 5. Ustalenia według obszaru

### Rozmowa o materiale (czat, S-04, #78)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-111 ✔ | `src/core/chat/agent.ts` gałąź `rate_limit_event` (`status !== "allowed"` → `limit(…, resetsAt)`); `sdk.d.ts` `status: 'allowed' \| 'allowed_warning' \| 'rejected'`; test `agent.test.ts` utrwala to zachowanie | missing-context / config | **critical** (ukryte do włączenia) | Samo ostrzeżenie (`allowed_warning`) przerywa odpowiedź i wpisuje pauzę do `resetsAt`, przy limicie 7-dniowym do 8 dni (`MAX_RESET_MS`). Dziennik: `chat_turn=paused reason=limit`, bez statusu, typu i daty. Fałszywej pauzy nie da się odróżnić od prawdziwej i nie ma jak jej zdjąć. | Pauzować tylko przy `rejected`. Logować `limit_status=`, `limit_type=`, `until=`. Pokazać pauzę w `ad-ops status`. |
| OB-112 ✔ | `src/core/chat/turn.ts` `execute` + `logTurn` (tylko `reason=<8 słów>`); `agent.ts` `ChatOutcome.reason` („for the journal”, nigdy nie logowane); to samo w `src/core/chat/share.ts` `execute`/`logShare` (`outcome.reason` porzucane, `deadline`, `TURN_MAX_MS` i pusta odpowiedź → `error`) | identity-lost | high | Przeciążenie (529), crash CLI, brak `result`, upłynięcie terminu i pusta odpowiedź modelu dają w czacie i w notatce jedno słowo `reason=error`. Nie ma statusu HTTP ani klasy błędu w dzienniku ani w bazie. | Stała klasa przyczyny: `cause=deadline\|max_turn\|no_result\|empty_reply\|query_failed\|api_status=<n>`. |
| OB-113 | `agent.ts` (brak opcji `stderr`, `catch` → `query failed`); `ai-digest-run.sh` `mode_portal_stopped` (tylko gdy kontener staje); `PORTAL_FLAGS` (`--memory 1g` „guess”, tmpfs `/home/node` 64m) | logged-not-captured | high (ukryte) | OOM-kill dziecka `claude`, ENOSPC na tmpfs i `pids-limit` dają tylko `chat_turn=error reason=error`. Linia `stopped oom=` nie powstaje, bo kontener żyje dalej. | Ograniczony bufor `stderr`, sygnał i kod wyjścia CLI jako słowo (`killed signal=SIGKILL`). Piątek czyta `memory.events oom_kill` cgroupy. |
| OB-114 | `src/core/chat/guards.ts` `chatAvailability`/`chatMode`; `claude-bin.ts` `resolveClaudeExecutable` (każdy błąd → null); `readiness.ts` `chatLine` (wyjątek → `chat=disabled`) | flattened-response | high (ukryte) | Brak tokenu, ustawiony `ANTHROPIC_API_KEY` i obraz bez binarki dają ten sam `disabled`. Właściciel ustawia token i dalej widzi „brak dostępu”. `prod-verify` przepuszcza zepsuty obraz. | `disabled:<no_token\|api_key\|no_binary\|error>` w odmowie, w logu i w linii `chat=`. `no_binary` przy tokenie oznacza problem obrazu (rollback). Smoke rozwiązuje binarkę z `/app/portal`. |
| OB-115 | `turn.ts` `execute`: `catch {}` wokół `settleStale`, `chatAvailability`, `readThread`; `found.state !== "ok"`; to samo w `share.ts` `execute` | swallowed | high (ukryte) | Uszkodzony albo zbyt nowy `chat.db`/`share.db`, `SQLITE_BUSY` i niedostępna baza silnika dają `refused reason=unavailable` bez nazwy i kodu. Strona (`chat-props.ts`) loguje `chat_db=error \| Name CODE`, tura nie loguje nic. | `portalLog("chat_db=error"\|"share_db=error", { error: e })` w tych `catch`. Przekazać stan `readItem` (`busy`/`unavailable`). |
| OB-116 | `turn.ts` `case "auth"`; `src/app/items/[id]/chat/status-copy.ts` `statusLine` | missing-throw | high (ukryte) | Odwołany token daje przy każdym pytaniu `chat_turn=error reason=auth` i ogólny komunikat. Nie ma pauzy, alarmu ani problemu w gotowości, a `chat=enabled` dalej świeci. | Stan `auth` z komunikatem „token odrzucony”. Problem `chat_auth` w gotowości albo w piątkowej kontroli. |
| OB-117 | `src/app/items/[id]/chat/use-chat-stream.ts` `start` (ignoruje `data.reason`, `until`, status 401/413/415/400); `src/app/items/[id]/share/use-share-stream.ts` `start` (to samo) | flattened-response | high (ukryte) | `busy`, `auth`, `invalid`, `unavailable` i wygasła sesja wyglądają jak „Nie udało się…”. Odmowy 4xx trasy nie są logowane, a błąd sieci po stronie klienta nie zostawia śladu. | Mapować `reason` na tekst, 401 przekierowuje do `/login`. Trasa loguje 4xx jednym stałym słowem. |
| OB-118 | `deploy/systemd/ai-digest-run.sh` `write_marker`/`cleanup` (best effort, bez linii `run:`); `guards.ts` `runActiveMarker` (`catch { return null }`, fail-open) | swallowed | medium | Nieudany zapis albo odczyt znacznika oznacza, że czat działa w trakcie przebiegu silnika i może zjeść limit subskrypcji potrzebny nocnemu streszczaniu. Nie zostaje ślad. | `marker=written\|failed` w linii `run: … start`. Odczyt: `portalLog("run_active=error", { error })` i fail-closed. |
| OB-119 ✔ | `guards.ts` `runActiveMarker` (`portal: run_active=stale`); `deploy/ops/ad-ops-root` `cmd_runs` (brak `run_active=`); `mode_check` nie patrzy na znacznik | coverage-gap | medium | Po `kill -9`, OOM albo reboocie znacznik blokuje czat do 3,5 h (`STALE_AGE_MS`). Jedyna linia jest odfiltrowana. Pliki `.run-active.tmp.<pid>` w `root/data` nie są sprzątane. | `run_active=` do filtra. Piątek alarmuje na znacznik starszy niż `TimeoutStartSec` trybu. Sprzątanie tmp w `lock`. |
| OB-120 | `turn.ts` `maxTimer` + `deadline.ts` `withDeadline` | identity-lost | medium (ukryte) | `TURN_MAX_MS` i twardy termin zapisują `error/error`. Gdy generator ignoruje przerwanie, slot zostaje zwolniony, a proces `claude` może działać dalej bez śladu. | Osobny powód `timeout`. `chat_turn=deadline orphan=yes`. |
| OB-121 | `src/core/db/chat.ts` `settleStale`; `src/core/db/share.ts` `settleStaleShares` (liczba ignorowana; wołane tylko przy wejściu na stronę albo operacji) | identity-lost / coverage-gap | medium (ukryte) | Wiersze `streaming`/`generating`/`sending` po crashu są po cichu zmieniane na `interrupted`/`uncertain` z przyczyną „połączenie przerwane”. Bez wejścia na stronę wiersz może wisieć w nieskończoność. | `chat_settle n=` / `share_settle uncertain= interrupted=`, gdy n>0. Osobny powód `orphaned`. Settle przy starcie portalu. |
| OB-122 | `use-chat-stream.ts` `stop`; `src/app/items/[id]/chat/actions.ts` `stopTurnAction` (`catch {}`, `ok:false` ignorowane); `route.ts` `cancel` | identity-lost | medium (ukryte) | Stop przed ramką `meta` albo nieudane `stopTurnAction` kończy się jako `interrupted reason=disconnected`. Zatrzymania nie da się odróżnić od zerwanego połączenia. | Logować `chat_stop=miss`. Przy przerwaniu z klienta wysłać powód. |
| OB-123 | `turn.ts` `logTurn`, `share.ts` `logShare`, `share/operations.ts` `logSend`, `sources/actions.ts` `logEvent` (`dedupKey: randomUUID()`); `ad-ops-root` `cmd_runs` (`tail -n 20` portalu) | noise | medium | Każda tura, odmowa, notatka i zmiana źródła to osobna linia. Kilka rozmów wypycha z `ad-ops runs` linie `request_error`, `stopped` i `health-kill`. | Osobne ogony per rodzina zdarzeń (jak OB-50). Deduplikacja odmów po `outcome+reason`. |
| OB-124 | `src/app/items/[id]/chat-props.ts` `chatProps` (`countGenerationsSince` z `share.db` w tym samym `try`) | identity-lost | low | Awaria `share.db` jest logowana jako `chat_db=error`, a pane mówi „nie można odczytać zapisanych rozmów”. Znane z implementacji S-05. | Osobny `try` albo `db=share` w linii. |

### Zarządzanie źródłami z portalu (S-06, #79)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-125 ✔ | `src/app/sources/actions.ts` `addSourceAction`/`removeSourceAction` (`catch {}` → `result=failed kind=unknown`); `src/core/sources/operations.ts` `fail` (`detail` liczony i porzucany), `removeSource` catch | swallowed / identity-lost | high | Zepsuty `data/sources.yaml`, EACCES/EROFS/ENOSPC przy `writeFileAtomic` i wyjątek z `withSourcesLock` dają `source_add result=failed` bez ` \| Name CODE`. Właściciel widzi „Nie udało się wykonać operacji”, dziennik nie mówi dlaczego. Także bug w kodzie ląduje tutaj zamiast w `request_error`. | `failed` niesie `error`, a akcja woła `portalLog(…, { error })`. Dodać `stage=read\|lock\|write`. |
| OB-126 | `actions.ts` `addState` case `temporary`; `operations.ts` `addSource` (`transportTags` w `detail`, nielogowane) | missing-context | high | Trwała przyczyna (brak CA w obrazie, blokada egressu, DNS kontenera) daje „Źródło chwilowo nie odpowiada” w nieskończoność i `result=temporary kind=blog`. Nie da się jej odróżnić od chwilowej awarii feedu. | `cause=dns\|timeout\|tls\|http-<status>` (tagi już są bez wartości). |
| OB-127 | `operations.ts` `addSource` gałąź kanału; `src/core/youtube/client.ts` `YouTubeError.reason`; `readiness.ts` `sourcesChannelsLine` (tylko obecność klucza) | flattened-response / config | high | `keyInvalid`, `quotaExceeded` i `accessNotConfigured` stają się `temporary`. Problem konfiguracji `portal.env` wygląda jak chwilowa awaria kanału, a gotowość mówi `sources_channels=enabled`. | `unavailable reason=key_invalid`, `quota`. Logować `youtube_reason=`. |
| OB-128 | `src/core/status/sources.ts` `readSourceStates`; `src/app/sources/page.tsx` `Sources` (porzuca `reason`); `withReadPass` bez `log` | swallowed | high | Nowa strona powtarza wzorzec OB-97. Nieczytelny `data/sources.yaml` i awaria otwarcia bazy dają stan „niedostępny” bez żadnej linii w dzienniku. Silnik zauważy zepsuty plik dopiero w nocnym `fetch` (exit 2 → mail). | Jedna wspólna funkcja „wczytaj źródła albo zaloguj `sources=<word>`” dla `dashboard`, `items` i `sources`. Przekazać `log` do `withReadPass`. |
| OB-129 | `src/core/blogs/guarded-fetch.ts` `guardedLookup` (pusta lista DNS → `BlockedAddressError`); `feed-check.ts` `checkFeed` (`ENOTFOUND` → `temporary`) | flattened-response | medium | Pusta odpowiedź DNS wygląda jak odmowa SSRF („nie jest publicznym adresem”, `result=blocked`). Literówka w hoście wygląda jak chwilowa awaria. | Osobny błąd `dns-empty`. `ENOTFOUND` → `refused reason=host_not_found`. `stage=literal\|resolved` w odmowie SSRF. |
| OB-130 | `feed-check.ts` `checkFeed` + `http.ts` `classifyFeedStatus` | flattened-response | medium | 403 (blokada botów) daje zawsze `temporary`. Strona challenge (200 z HTML) daje `not_feed` „Pod tym adresem nie ma kanału RSS”, czyli awaria zdalna wygląda jak błąd użytkownika. Status HTTP nie trafia do dziennika. | `http=<status>`, `root=<html\|…>` w logu. Osobne komunikaty dla 403 i dla HTML. |
| OB-131 | `src/core/sources/lock.ts` `withSourcesLock` (`statSync` ≠ ENOENT połykany → `busy`; ciche usunięcie przeterminowanego locka; `finally rmSync` nadpisuje wynik) | swallowed / missing-context | medium | EACCES/EIO na `data/` wygląda jak współbieżność: „Lista źródeł jest właśnie zmieniana”. Martwy pisarz nie zostawia śladu. Udany zapis z nieudanym zwolnieniem locka pokazuje „Nie udało się”, choć źródło jest już na liście. | Rzucać błąd stat inny niż ENOENT. Logować `lock=stale_removed age_s=`, `lock_age_s=` przy `busy` i `lock=release_failed` bez nadpisania wyniku. |
| OB-132 | `src/core/paths.ts` `resolveSources`; `src/core/run-fetch.ts` `runFetch` | missing-context / config | medium | Pierwszy zapis z portalu po cichu przełącza silnik z `root/sources.yaml` na `data/sources.yaml`. Ręczna edycja roota jest od tej chwili ignorowana. Tylko `meta` backupu mówi, który plik obowiązuje. | `fetch` wypisuje `sources: store=data\|root`. `source_add` dopisuje `store=` i `seeded=root`. Ostrzeżenie `root-ignored`, gdy root jest nowszy. |
| OB-133 | `readiness.ts` `checkReadiness` (brak sprawdzenia magazynu źródeł) | coverage-gap | medium | Zła montownia (`data/` tylko do odczytu) przechodzi `prod-verify` z `ready=yes`, a każde dodanie kończy się `result=failed`. Silnik tylko czyta plik, więc niezapisywalnego `data/` nie zauważy nigdy. | Informacyjna linia `sources_store=ok\|invalid\|<CODE> writable=yes\|no`, raportowana w piątek. |
| OB-134 | `operations.ts` `findAlias`/`safeSet` (ostrzeżenia bez przyczyny i poza logiem); `actions.ts` `removeSourceAction` (`engineRoot === null` → `failed`, a w `add` → `unavailable`); `src/core/run-backup.ts` (`existsSync` przy EACCES → „no sources.yaml”) | swallowed / noise | low | Drobne: utracony kod błędu cache, niespójne słowo dla tego samego stanu, EACCES widoczny jako brak pliku (mail i tak idzie). | `warnings=` i `cache=<CODE>` w linii. `unavailable cause=not_configured` w obu akcjach. `statSync` z kodem. |

### Podsumowanie dla zespołu i wysyłka (S-05, #80)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-135 ✔ | `src/core/share/operations.ts` `sendShare` (wynik `transport.sendMail` czytany tylko jako `{ messageId }`); nodemailer `_actionRCPT` (częściowe odrzucenie RCPT kończy się sukcesem z `info.rejected`) | swallowed | **critical** (ukryte do włączenia) | Adresat odrzucony przez serwer nie dostaje maila. Właściciel widzi „Przekazano do wysyłki” z pełną listą, a dziennik `share_send=sent recipients=<n>` liczy wpisanych, nie przyjętych. Nikt się nie dowie. | Czytać `info.accepted`/`info.rejected`. Wynik `partial`, odrzuceni zapisani w wierszu i pokazani w UI. Log `share_send=partial accepted=<n> rejected=<n>`, bez adresów. |
| OB-136 | `operations.ts` `sendShare`: zewnętrzny `catch` i `finishSend(draft)` po `beginSend` | missing-throw | high (ukryte) | Wyjątek po `beginSend` (`createTransport`, `finishSend`) zwraca `failed`, ale wiersz zostaje w `sending`. Edytor jest zablokowany, a po 10 min wiersz zmienia się na `uncertain` „SMTP urwało się” i liczy się do dziennego limitu. Gdy rzuci `finishSend`, log ma błąd SQLite, a pierwotny błąd SMTP przepada. | Każda ścieżka po `beginSend` kończy się jawnym przejściem stanu (try/finally). Osobno `share_send=failed` i `share_db=error`. |
| OB-137 | `src/app/items/[id]/share/share-composer.tsx` `send` (`catch` → „Nie udało się wysłać”) | flattened-response | high (ukryte) | Zerwane połączenie z akcją, restart portalu albo wygasła sesja: UI twierdzi „nie wysłano”, choć serwer mógł wysłać. Brak `router.refresh()`, więc właściciel ponawia. Na serwerze nie ma śladu tej rozbieżności. | Stan „nie wiadomo” i `router.refresh()`, żeby odczytać prawdziwy status. |
| OB-138 | `share-composer.tsx` autosave (`void saveDraftAction(...).then` bez `.catch`); `operations.ts` `saveShareDraft` (błąd store → `closed`) | swallowed | high (ukryte) | SQLITE_BUSY/FULL albo DB_TOO_NEW: edycje nie są zapisane, a status po prostu znika. Padnięcie akcji to nieobsłużone odrzucenie w przeglądarce. Po przeładowaniu edycje przepadają. | Wynik `error` (nie `closed`), komunikat „Nie zapisano szkicu”, `.catch`. Log `share_db=error op=save`. |
| OB-139 | `src/app/api/items/[id]/share/route.ts` `POST` `.catch`; `share.ts` `fail`/`createShare` | missing-context | medium (ukryte) | Rzut `finishGeneration`/`setPause` po `createShare` jest logowany jak porażka modelu, bez `share=<id>`. Wiersz wisi w `generating`, potem dostaje `interrupted` „Połączenie przerwane”, czyli złą przyczynę. | `share_db=error op=finish`. Od razu `generation_failed reason=store`. |
| OB-140 | `operations.ts` `done`/`logSend` (odmowy bez przyczyny), `sourceOf` (błąd `ai-digest.db` → `not_found`) | missing-context / flattened-response | medium (ukryte) | Wszystkie odmowy to `share_send=refused recipients=<n>`. Awaria bazy silnika wygląda jak zniknięty materiał. `cap` i `busy` bez kontekstu. | `reason=<status>[:field]`, `share=<id>`. W `sourceOf` `engine_db=error` z `describeDbError`. |
| OB-141 | `operations.ts` `sendShare` (`describeDbError` gubi `responseCode`; `try { finishSend(uncertain) } catch {}`) | identity-lost | medium (ukryte) | W linii jest tylko `Error ECONNECTION`/`EENVELOPE`. Kod 421, 550 czy 554 (chwilowy błąd, odrzucony adres, polityka) przepada. Nieudany zapis `uncertain` nie zostawia śladu. | `smtp=<responseCode>` (liczba). `record=failed`, gdy zapis `uncertain` padnie. |
| OB-142 | `share-composer.tsx` podgląd (`void previewAction(...).then` bez `.catch`) i `copy` (jeden `catch` dla konwersji i schowka); `share/actions.ts` `context` | swallowed | low (ukryte) | Podgląd zostaje przy starej treści bez komunikatu, więc można wysłać coś innego, niż się widzi. Błąd konwersji do formatu Slacka wygląda jak „Schowek jest niedostępny”. | `.catch` z komunikatem. Rozdzielić konwersję i zapis do schowka. |

### Infrastruktura przekrojowa

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-143 | `readiness.ts` `checkReadiness` (brak sondy `chat.db`/`share.db`); `ai-digest-run.sh` `portal_ready` i `ad-ops-root` `portal_ready` nie parsują `chat=` ani `sources_channels=` | coverage-gap | medium (high po włączeniu) | Nieudana migracja `chat.db`/`share.db` w nowym obrazie jest widoczna dopiero, gdy właściciel otworzy materiał (`chat_db=error`). Nie ma rollbacku ani alarmu piątkowego. | Informacyjne `chat_db=`/`share_db=` (sonda read-only jak `engine_db=`), parsowane i alarmowane w piątek, gdy czat jest włączony. |
| OB-144 | `src/core/run-backup.ts` (snapshot `chat.db`/`share.db`, linia `backup: name=… files=`); `src/core/db/backup.ts` `SnapshotVerifyError` | missing-context / coverage-gap | medium | Problem `share.db` albo `chat.db` (integralność, nowsza wersja) przerywa cały nocny backup, także `ai-digest.db`. Linia błędu nie mówi, której bazy dotyczy. Brak `chat.db` przy włączonym czacie widać tylko w `meta`. | `db=engine\|chat\|share` w błędzie. `chat=present\|absent share=…` na stdout. Opcjonalny store nie blokuje kopii głównej bazy. |
| OB-145 | `src/app/error.tsx`, `src/app/global-error.tsx` | logged-not-captured | low | Błąd renderu komponentu klienckiego (czat, notatka) pokazuje „Błąd został zapisany w dzienniku serwera”, ale nic nie trafia na serwer. | Beacon z `digest`/nazwą (bez message) albo inny tekst dla błędu bez `digest`. |
| OB-146 | `src/core/config/sources.ts` `parseSources`; `src/core/config/write-sources.ts` `SourceEditError` (re-throw bez `cause`; 16 nowych `throw new …Error`, żaden z `cause`) | identity-lost | low | Kod i stack błędu parsera YAML przepadają, więc `sourcesFailureWord` daje `invalid`. | `{ cause: e }`. `describeError` wypisuje `cause.name/code`. |

## 6. Zalecana kolejność poprawek

1. **Helper „złap i zaloguj z przyczyną”** (OB-112, OB-115, OB-125, OB-126, OB-128, OB-139, OB-140, OB-141, OB-146). Jedna funkcja, która przyjmuje `error` i stałe słowo `cause=`, a do UI zwraca słowo, plus wspólna funkcja wczytywania źródeł dla trzech czytników. Prywatność: tylko nazwy, kody, liczby (`describeDbError`, `transportTags`). To najtańsze usunięcie największej ślepoty.
2. **Przed włączeniem tokenu czatu (twarda bramka): OB-111 i OB-135.** Oba są małymi zmianami (`=== "rejected"`, odczyt `info.rejected`), a oba ukrywają realny skutek przed właścicielem. Do tego OB-114 i OB-143: rozróżnione `chat=disabled reason=` oraz sondy `chat_db=`/`share_db=`, żeby dzień włączenia miał bramkę. Pasuje do istniejących wierszy [human] S-04 1.8 i S-05 2.7 (reinstall przed włączeniem).
3. **Filtr i okno `ad-ops runs`** (OB-119, OB-123): `run_active=` w filtrze, test „każdy `portalLog("…")` przechodzi przez filtr”, osobne ogony dla zdarzeń sukcesu. Zmiana w `deploy/ops/` trafia na serwer dopiero po reinstalacji przez maintainera (runbook § 15).
4. **Stany trwałe** (OB-116, OB-118, OB-121, OB-136): przejście stanu po `beginSend` w try/finally, settle przy starcie z licznikiem, `marker=` w linii `run:`.
5. **Klient** (OB-117, OB-137, OB-138, OB-142, OB-145): czytać `reason`/status, `router.refresh()` po niepewnej wysyłce, `.catch` przy autosave.
6. **Źródła, mapowanie przyczyn** (OB-127, OB-129, OB-130, OB-131, OB-132, OB-133): działa już na produkcji, więc warto włączyć do najbliższego slice'a poprawek audytu (pamięć: poprawki audytów są zbierane w jeden slice).

## 7. Zmiany od ostatniego audytu

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-23 | fixed | `src/instrumentation.ts` `onRequestError` → `request-error.ts` `logRequestError`; `src/app/error.tsx`, `global-error.tsx`. Zostają błędy klienckie (OB-145) i błędy w strumieniach SSE (obsłużone ręcznym `.catch` w trasach). |
| OB-82 | fixed | `deploy.yml` job `portal` failuje przy `health≠healthy`; `prod-deploy.sh` weryfikuje „a later job failed”. |
| OB-83 | partly fixed | Linie `engine_db=`/`runs_db=` w gotowości, alarm tylko w `mode_check`, nie w `ready`/verify. `chat.db`/`share.db` poza zakresem (OB-143). |
| OB-93 | fixed | `ai-digest-run.sh` `record_run 3 wrapper` w `cleanup`, `lock-busy`; `runs.ts` `isStale`. |
| OB-94 | fixed | `record=failed record_exit= cause=`, stempel `last-record-failed`, `record_failed_line` w `mode_check`. |
| OB-95 | fixed | `report` w `dashboard.ts`/`items.ts` przez `portalLog` (60 s); `engine_db=` w filtrze. |
| OB-96 | fixed | `read-only.ts` `withReadPass`: błąd bez kodu jest logowany i rzucany dalej (`request_error`). |
| OB-97 | fixed (wzorzec wraca) | `sourcesFailureWord`, `items.ts` `sources=`, `dashboard.ts` `sources_<w>`. Nowe `status/sources.ts` go nie używa (OB-128). |
| OB-100 | partly fixed | `runs_db=missing` w logu, UI nadal „brak przebiegów”. |
| OB-104 | fixed | `format.ts` strażnik `invalid`. |
| OB-68 | fixed | `cmd_runs` zachowuje ` \| Name CODE`. |
| OB-69 | fixed | `run: mode=portal`, `docker:`, ` ⨯ Name` przechodzą. Nowa luka: `run_active=` (OB-119). |
| OB-50 | fixed | Ogon per tryb. Okno portalu nadal wspólne (OB-123). |
| OB-70 | still open, zaostrzone | Nowe zdarzenia mają losowy `dedupKey`, czyli zero deduplikacji (OB-123). |
| OB-81 | still open | `prod-verify.sh` lista EXTERNAL bez zmian; w tym runie nie dodano nowych wymaganych zmiennych (ryzyko ukryte). |
| OB-55 | still open | Portal nadal nie zna swojego tagu. |
| pozostałe OB-39–OB-110 | not re-checked | Poza obszarami tego runu. Odroczone pozycje są w `context/archive/2026-11-15-portal-audit-fixes/change.md`. |

## 8. Metoda i ograniczenia

- **Agenci:** 4 równoległych audytorów tylko do odczytu (czat, źródła, podsumowanie, infrastruktura przekrojowa z zakresem `682c8ce..8603f6f`). Ustalenia scalone: 53 surowe pozycje → 36 ustaleń.
- **Sprawdzone ręcznie:**
  - `agent.ts` gałąź `rate_limit_event` (`status !== "allowed"`) i `sdk.d.ts` (`'allowed' | 'allowed_warning' | 'rejected'`): potwierdzone (OB-111).
  - `turn.ts` `logTurn` loguje tylko `reason=`: potwierdzone (OB-112).
  - `share/operations.ts` `sendShare` czyta tylko `messageId`: potwierdzone (OB-135). Zachowanie nodemailera przy częściowym RCPT przyjęte za źródłem cytowanym przez audytora (`smtp-connection/index.js` `_actionRCPT`), nie uruchomione.
  - `sources/actions.ts` `catch {}` bez błędu w logu: potwierdzone (OB-125).
  - Brak `run_active` w `ad-ops-root`: potwierdzone, `grep -c` = 0 (OB-119).
- **Wagi:** CRITICAL OB-111 i OB-135 to luki ukryte. Czat i podsumowanie są na produkcji wyłączone (brak tokenu w `portal.env`, `chat.db`/`share.db` nie istnieją). Waga dotyczy chwili włączenia. Audytor czatu dał CRITICAL także dla OB-112. Obniżone do high, bo awaria jest widoczna (`reason=error`), tylko nie da się jej zdiagnozować (rubryka).
- **Nie udowodnione (tylko statycznie):** żadna sonda w runtime. Nie sprawdzono, czy SDK faktycznie emituje `allowed_warning` w trakcie tury przy planie subskrypcji ani jak często. Nie sprawdzono zachowania nodemailera na prawdziwym serwerze SMTP przy częściowym odrzuceniu. Nie sprawdzono OOM dziecka `claude` pod `--memory 1g` ani zapełnienia tmpfs 64m. Nie sprawdzono renderowania linii dziennika na serwerze ani wyjścia `ad-ops runs` na produkcji.
- **Przegląd repo (`src/`, bez testów):** `catch {` 71 (40 nowych w zakresie), `.catch(() =>` 7 (2 nowe), `console.error` 19 (3 nowe), `throw new …Error(` 45 (16 nowych, 0 z `cause`).
- **Decyzje autonomiczne:** poniżej.

## Autonomous decisions

- **Obszary:** wzięte z argumentów kroku (trzy obszary), bez pytania. Rotacja nie miała zastosowania, bo wszystkie trzy obszary są nowe.
- **Dowód w runtime:** nie uruchomiony (tryb statyczny ustalony w poleceniu kroku). Odrzucona opcja: `--runtime` w izolowanym worktree. Odpowiedź zmieniłaby decyzja maintainera o sondzie przed włączeniem tokenu czatu (OB-111, OB-135 nadają się do dowodu z fałszywym `query` i lokalnym `smtp-server`).
- **Wagi CRITICAL dla luk ukrytych:** zachowane jako critical z adnotacją „ukryte do włączenia”, bo rubryka mówi o realistycznej awarii w krytycznym przepływie, a włączenie tokenu jest zaplanowanym krokiem właściciela. Odpowiedź zmieniłaby decyzja, że czat i podsumowanie pozostaną wyłączone na stałe.
- **Numeracja:** kontynuacja od OB-111 (poprzedni raport kończył się na OB-110).

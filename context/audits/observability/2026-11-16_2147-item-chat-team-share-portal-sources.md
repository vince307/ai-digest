---
type: observability-audit
date: 2026-11-16 21:47
mode: audit
commit: 6b1ff9e
branch: docs/observability-audit-2026-11-16-chat-share-fixes
dirty_tree: false
areas: [item-chat, team-summary-share, portal-sources]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, OnFailure= mail, ad-ops status/runs, prod-verify, Friday check)
previous_report: context/audits/observability/2026-11-16_0609-item-chat-portal-sources-team-share.md (branch docs/observability-audit-2026-11-15-obsfix4-s04-s06-s05, PR #81)
findings: { critical: 0, high: 1, medium: 8, low: 9 }
---

# Audyt obserwowalności: czat o materiale, podsumowanie dla zespołu, źródła z portalu (ponowny, 2026-11-16)

Ten audyt zamyka run `2026-11-16-chat-share-fixes`. Run miał jeden slice: fix `chat-share-obs-fixes` (PR #83, merge `6b1ff9e`). Fix zamykał oba ustalenia CRITICAL i wszystkie HIGH z audytu `2026-11-16_0609` (PR #81, commit `8603f6f`).

Ten raport sprawdza ponownie te same trzy obszary. Wynik:

- **Zamknięte:** wcześniejsze ustalenia według `OB-id`, z dowodem w § 7.
- **Nowe ustalenia:** od OB-147 wzwyż. Poprzedni raport skończył się na OB-146.

Audyt jest statyczny: nic nie zostało uruchomione w runtime. Jedynym wyjątkiem jest sonda jednego audytora (OB-158, opis w § 8).

Czat i podsumowanie są na produkcji nadal wyłączone, bo w `portal.env` nie ma tokenu. Strona `/sources` działa na produkcji.

## 1. TL;DR

- **Oba CRITICAL z #81 są zamknięte.**
  - **OB-111:** `agent.ts` zatrzymuje turę tylko przy `status === "rejected"`. `allowed_warning` jest zapamiętywane, a w linii trafia do `limit_status=`.
  - **OB-135:** `sendShare` czyta `info.accepted` i `info.rejected`. Częściowa wysyłka zwraca wynik `partial`, a dziennik dostaje linię `share_send=partial accepted= rejected=`.
  - Nowych CRITICAL nie ma. **Nic nie blokuje włączenia tokenu czatu.**
- **Przyczyny są teraz liczone w zamkniętym słowniku i nie wyciekają.** `cause=` w `chat_turn=` i `share_generate=` to słowa enum, `status_<n>`, `exited_<n>` albo `signal_<SIG>`. Wolny tekst (`outcome.reason`, `detail`, odpowiedź SMTP) nie trafia do linii. Wyjątek to wcześniejszy `login_link` (OB-164).
- **HIGH (nowe): słowa przyczyny `/sources` nie działają w produkcji.**
  - `sourceCause` nie zwraca `dns`, `tls`, `refused` ani `reset` dla prawdziwego `createGuardedFetch` opartego na `node:http`. Takie awarie zawsze dają `cause=other` (OB-158).
  - Testy przechodzą, bo udają kształt błędu z undici. OB-126 jest więc zamknięte na papierze, a w produkcji tylko częściowo.
- **Bramki czatu działają tylko w jednym z trzech czytników.**
  - Kontrola piątkowa w wrapperze czyta `chat_db=`, `share_db=` i `chat=… reason= bin=`.
  - `ssh ad-ops status` i `prod-verify` ich nie czytają (OB-149). Runbook każe po włączeniu tokenu sprawdzić `portal_ready=yes`, a to słowo nie zależy od czatu.
  - `DB_TOO_OLD` jest tolerowane bez końca (OB-150).
  - Zmiana w `deploy/` dociera na serwer dopiero po reinstalacji.
- **Przyczyny zakończeń decydowanych przez nas, nie przez agenta, są nadal gubione.** Po `TURN_MAX_MS` linia mówi `chat_turn=error reason=error cause=none` (OB-147). `thrownCause` opiera się na polach SDK, których nie ma w typach (OB-148).
- **Ręcznie utrzymywana lista `cmd_runs` nadal nie ma testu parzystości.** `run_active=stale` i `chat_fake=refused` są odfiltrowane (OB-119, OB-163).

## 2. Model przechwytywania (krótko; pełny opis w raporcie z 2026-11-16_0609, § 2)

1. **Brak trackera.**
   - Portal loguje przez `src/core/portal/log.ts` `portalLog` do journald: stałe słowa plus ` | Name CODE` z `describeDbError`. Bez wartości.
   - Nowe w fixie: opcja `dedup: false` zastąpiła losowy `dedupKey`.
   - `src/instrumentation.ts` `onRequestError` widzi tylko błędy, które wyciekną z handlera. Błędów wewnątrz strumienia SSE nie widzi.
2. **Człowiek dostaje sygnał trzema drogami.**
   - **Mail:** `OnFailure=` oraz piątkowy `mode_check` w `deploy/systemd/ai-digest-run.sh`. Nowe w fixie: `portal_ready` parsuje `chat_db=`, `share_db=` i `chat=… reason= bin=`. Alarmy `chat-db`, `share-db` i `chat-config` biorą wspólne dane testowe z `deploy/readiness-fixtures.ts`.
   - **`ssh ad-ops status|runs`:** `deploy/ops/ad-ops-root` nie zmienił się w tym runie, więc nie zna linii czatu.
   - **Deploy:** `scripts/prod-verify.sh` jest bez zmian i czyta tylko `ready=` oraz `problems=`.
3. **Gotowość.**
   - `src/core/portal/readiness.ts` `checkReadiness` liczy `ready = config && portal.db && smtp`.
   - Linie `chat=<mode> [reason=api_key|no_token|no_binary] bin=found|missing` (`chatLine`) oraz `chat_db=` i `share_db=` (`optionalStoreLines`, odczyt samego `user_version`) są informacyjne.
   - `scripts/image-smoke.sh` sprawdza całą linię `chat=`.

Tożsamość wdrożenia: tag obrazu to sha (`portal: start tag=`). Portal nadal nie zna własnego tagu w gotowości (OB-55).

## 3. Co dociera do człowieka (statycznie)

| Kształt awarii | UI | Dziennik | Alarm / verify | Werdykt (było → jest) |
|---|---|---|---|---|
| `rate_limit_event allowed_warning` | odpowiedź idzie dalej | `chat_turn=complete … limit_status=allowed_warning limit_type=` | nic (słusznie) | błędne → **dobre** |
| `rejected` (prawdziwy limit) | „wstrzymany (do HH:MM)” | `chat_turn=paused reason=limit limit_type= until=` | nic | niewidoczne → **diagnozowalne** |
| SDK 529 / 5xx / brak `result` | „Nie udało się dokończyć…” | `cause=status_529` / `no_result` / `query_failed` | nic | nie do zdiagnozowania → **dobre** |
| crash dziecka `claude` | jak wyżej | `cause=exited_<n>` / `signal_<SIG>` (pola nieotypowane, OB-148) | nic | → **częściowe** |
| `TURN_MAX_MS` (5 min) | „Nie udało się…” | `chat_turn=error reason=error cause=none` | nic | → **myląca przyczyna** (OB-147) |
| Odwołany token | „subskrypcja odrzuciła token portalu” | `reason=auth cause=authentication_failed` | nic | → **widoczne, bez eskalacji** (OB-116) |
| Token ustawiony, brak binarki | „brakuje programu Claude” | — | `chat=… bin=missing` → `chat-config` w piątek; `image-smoke` failuje | zła klasa → **dobre (po reinstalacji)** |
| Uszkodzony / nowszy `chat.db` | „niedostępne” | `chat_db=error \| Name CODE` | `chat-db` w piątek; status i verify ślepe (OB-149) | spłaszczone → **częściowe** |
| Nieudana migracja `chat.db` (`DB_TOO_OLD` zostaje) | „niedostępne” | `chat_db=error \| … MIGRATION_FAILED` | nic, bo `DB_TOO_OLD` jest tolerowane (OB-150) | **niewidoczne w bramkach** |
| RCPT 5xx dla części adresatów | „Przekazano do {a} z {n}. Serwer odrzucił: …” | `share_send=partial accepted= rejected=` | nic | niewidoczne → **dobre** |
| Wyjątek po `beginSend` | jawny stan wiersza | `share_send=…` + osobne `share_db=error` | nic | zła przyczyna → **dobre** |
| Akcja wysyłki pada (sieć) przed odświeżeniem | „Nie udało się wysłać” (stare dane) | nic | nic | → **częściowe** (OB-153) |
| Nieprawidłowy adres w szkicu | status znika, temat i treść niezapisane | nic | nic | → **ciche** (OB-155) |
| DNS / TLS / ECONNREFUSED przy dodaniu feedu | „chwilowo nie odpowiada” | `source_add result=temporary cause=other` | nic | → **spłaszczone w produkcji** (OB-158) |
| EACCES / EROFS przy zapisie `sources.yaml` | „Nie udało się…” | `source_add result=failed \| Error EROFS` | `ready=yes` (OB-133) | nie do zdiagnozowania → **diagnozowalne, bez bramki** |
| Zepsuty `data/sources.yaml` | „niedostępny” | `sources=invalid` (dashboard: `engine_db=unavailable code=sources_invalid`, OB-162) | nocny `fetch` → mail | ciche → **dobre** |

## 4. Systemowe przyczyny źródłowe

1. **Atrapy błędów w testach nie odpowiadają błędom produkcyjnym.**
   - Klasyfikator transportu jest testowany na błędach w kształcie undici. Produkcja używa `node:http` w `createGuardedFetch`.
   - Klasyfikator wyjść procesu jest testowany na ręcznie zbudowanych obiektach, a nie na polach z `sdk.d.ts`.
   - Fix przechodzi testy, a w produkcji nie działa albo działa do najbliższego podbicia SDK.
   - Wyjaśnia: OB-158, OB-148.
2. **Przyczyna zakończenia pochodzi od agenta, a nie od tego, kto przerwał.**
   - Przy timeoucie, `run_active` albo rozłączeniu `turn.end` decyduje o statusie, ale `cause` bierze się z wyniku agenta (`none`).
   - To samo dzieje się w akcji `/sources`: wynik niesie zamknięte `reason` i `warnings`, a do linii trafia tylko `cause`.
   - Wyjaśnia: OB-147, OB-152, OB-159, OB-120.
3. **Każdy sygnał trafia tylko do jednego z trzech czytników.**
   - Wrapper (piątek), `ad-ops-root` (`status` i `runs`) oraz `prod-verify` utrzymują słowniki ręcznie.
   - Fix dodał słowa tylko do wrappera. `deploy/readiness-fixtures.ts` wiąże dwa parsery gotowości, ale filtra `cmd_runs` ani verify już nie.
   - Wyjaśnia: OB-149, OB-150, OB-163, OB-119, OB-81.
4. **Przejścia stanu bez śladu.**
   - `settleStale` i `settleStaleShares` ignorują liczbę zmienionych wierszy.
   - `finishSend` ignoruje `.changes`.
   - Klient po nieznanym wyniku czyta stare propsy i podaje pewny komunikat.
   - Wyjaśnia: OB-121, OB-153, OB-154, OB-155, OB-142.

## 5. Ustalenia według obszaru (nowe; stan wcześniejszych w § 7)

### Rozmowa o materiale (czat)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-147 ✔ | `src/core/chat/turn.ts` `maxTimer` (`end(turn, "error", "error")`) i blok `turn.end` w `execute` (`words.cause = outcome.cause`); to samo w `src/core/chat/share.ts` | identity-lost | medium | Upływ `TURN_MAX_MS` daje `chat_turn=error reason=error cause=none`, czyli linię, która mówi „brak przyczyny”. W podsumowaniu jest to samo (`share_generate=failed`). Żaden test nie przypina przyczyny na tej ścieżce. | Gdy o końcu decyduje `turn.end`, `cause` pochodzi z tego końca (`timeout`, `run_active`, `disconnected`). |
| OB-148 ✔ | `src/core/chat/agent.ts` `thrownCause` (`errorClass`, `exitCode`, `signal`); `sdk.d.ts` 0.3.322 nie ma `errorClass`; brak opcji `stderr` | identity-lost | medium | Pola istnieją tylko w zminifikowanym `sdk.mjs`. Po podbiciu SDK każdy crash może przejść w `query_failed` i żaden test tego nie złapie. `exited_1` nie odróżnia ENOSPC na tmpfs od złego tokenu ani od błędu zapisu konfiguracji. | Test kontraktowy z prawdziwym `query` i atrapą binarki (`pathToClaudeCodeExecutable`, exit 137). Ograniczony `stderr` → zamknięty zbiór słów (`enospc`, `eacces`, `enomem`). |
| OB-149 ✔ | `deploy/ops/ad-ops-root` `portal_ready` / `cmd_status`; `scripts/prod-verify.sh`; `deploy/README.md` § 16 (krok po włączeniu tokenu) | coverage-gap / missing-context | medium | `ssh ad-ops status` nie pokazuje `chat=`, `chat_db=` ani `share_db=`. Verify nie cofa obrazu ze zepsutym `chat.db`. Runbook każe sprawdzić `portal_ready=yes`, a ten wynik nie zależy od czatu. Token w złym pliku albo brak restartu wygląda jak sukces aż do następnej kontroli. | `portal_chat=<mode> reason= bin=`, `portal_chat_db=`, `portal_share_db=` w `status` (te same fixtures). Verify exit 1 dla kodów obrazu przy `chat=enabled`. Runbook sprawdza `portal_chat=enabled bin=found`. |
| OB-150 | `deploy/systemd/ai-digest-run.sh` `mode_check` (`case "$PORTAL_CHAT_DB" in ok \| absent \| unknown \| DB_TOO_OLD`); `readiness.ts` `optionalStoreLines` (sam `user_version`), `chatLine` `catch` → `reason=error` | coverage-gap / config | medium (po włączeniu) | Nieudana migracja przy pierwszym zapisie zostawia `DB_TOO_OLD` bez końca, bez alarmu i bez rollbacku. Uszkodzenie poza nagłówkiem czyta się jako `ok`. `chat=disabled reason=error` nie daje `chat-config`. | Przy `chat=enabled` alarm na `DB_TOO_OLD` w dwóch kolejnych kontrolach i na `reason=error`. `quick_check` tylko przy `?smtp=1`. |
| OB-151 | `agent.ts` `limitWords` / `parseResetsAt` | missing-context | low | `limit_status=allowed_warning` jest logowane tylko przy `complete`. `until=` nie mówi, czy to fallback 5 h. Użycie overage (`isUsingOverage`) nie jest logowane, więc płatne zużycie jest niewidoczne. | Słowa ostrzeżenia przy każdym wyniku, `reset=fallback`, `overage=yes`. |
| OB-152 | `turn.ts` `refuse` (`chat_turn=refused reason=disabled`) | flattened-response | low | Odmowa nie mówi, czy to `api_key`, `no_token` czy `no_binary`. Ramka SSE też tego nie niesie, więc UI pokazuje zdanie `no_token` (znany follow-up). | `reason=disabled:<word>` w linii i w ramce. |

### Podsumowanie dla zespołu

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-153 | `src/app/items/[id]/share/share-composer.tsx` `lostAction` + `share/status-copy.ts` `lostSendText` | flattened-response | medium (ukryte) | Akcja pada przez sieć. Zanim przyjdzie `router.refresh()` (albo gdy ono też padnie), UI czyta stary status `draft` i mówi „Nie udało się wysłać… zachowano”, choć mail mógł wyjść. Serwer chroni przed duplikatem (`closed`/`busy`), ale komunikat jest fałszywy. | Neutralne „sprawdzam stan”, aż przyjdzie nowszy wiersz (`updatedAt`). Mapowanie statusu dopiero potem. |
| OB-154 | `src/core/db/share.ts` `finishSend` (trzy `UPDATE … WHERE status='sending'` bez `.changes`) | missing-throw | low | Jeśli `settleStaleShares` zdążył zmienić wiersz na `uncertain`, sukces nie zapisuje nic. Akcja i tak mówi `sent`, a wiersz zostaje `uncertain`. | `changes === 0` → `share_db=lost_transition`. |
| OB-155 | `src/core/share/operations.ts` `saveShareDraft` (`invalid` → nic nie zapisane); composer czyści status | swallowed | medium (ukryte) | Jeden niedokończony adres albo przekroczony limit znaków i temat oraz treść też nie są zapisywane. Nie ma komunikatu ani linii, a po przeładowaniu edycje znikają. | Zapisywać temat i treść niezależnie od adresów. Komunikat „adresy niepoprawne — nie zapisano adresów”. |
| OB-156 | `operations.ts` ścieżka `partial` (`finishSend` nadpisuje `recipients` przyjętymi; brak `rejectedErrors[].responseCode`) | missing-context | low | Po wyjściu ze strony odrzucone adresy znikają (znany follow-up). Tymczasowe 452 i trwałe 550 wyglądają tak samo. | ` rcpt4xx=<n> rcpt5xx=<n>` w linii `partial`. |
| OB-157 | `operations.ts` `sendShare`: `finishSend(sent)` rzuca po przyjęciu maila | flattened-response | low | Linia mówi `share_send=uncertain`, a liczby `accepted` i `rejected` przepadają. | `share_send=sent record=failed accepted=…`. |

### Źródła z portalu

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-158 ✔ | `src/core/blogs/http.ts` `transportTags` (kody tylko z `levels.slice(1)`); `src/core/sources/operations.ts` `sourceCause`; `src/core/blogs/feed-check.ts` `checkFeed` (`feed request failed (Error)`) | flattened-response | **high** (działa na produkcji) | `createGuardedFetch` (`node:http`) rzuca surowy błąd Node z `code` na najwyższym poziomie. Ten kod jest pomijany. DNS, brak CA, blokada egressu i ECONNREFUSED dają `source_add result=temporary cause=other`. Przypadek, który OB-126 miał rozróżnić, dalej jest jednym słowem. Sonda audytora: ENOTFOUND i ECONNREFUSED → `cause:"other"`. | `transportTags` czyta `code` także z poziomu 0 albo `checkFeed` łańcuchuje `{ cause: err }`. Test przez prawdziwy `createGuardedFetch` ze stubem `lookup`. |
| OB-159 | `src/app/sources/actions.ts` `addState` / `removeState` (`refused`) | missing-context | medium | `AddResult.reason` (`not_feed`, `http_status`, `duplicate`, `alias`, `blocked_address`…) i `warnings` nie trafiają do linii. 404, strona challenge i duplikat to jedno `result=refused kind=blog`. Tak samo `not_listed` i `last_channel`. | `reason=<enum>` i `warnings=<a,b>` w linii. |
| OB-160 | `operations.ts` `fail`; `actions.ts` zewnętrzny `catch (e)` | identity-lost | low | Bug w kodzie (`TypeError`) daje `result=failed kind=unknown \| TypeError`, czyli wygląda jak awaria magazynu, a nie jak `request_error`. | `fail` przyjmuje tylko błędy z kodem errno i `SourceEditError`. Resztę rzuca dalej albo loguje jako `result=error`. |
| OB-161 | `src/core/status/sources.ts` `readSourceStates` `catch` → `unavailable reason=engine_error` | flattened-response | low | Nieoczekiwany błąd bazy (np. w wierszach `source_health`) ukrywa listę, formularz i „Usuń”. Właściciel traci jedyną drogę naprawy z portalu. | `statesKnown:false` i zachowana lista. Linia logu bez zmian. |
| OB-162 | `src/core/status/dashboard.ts` `readEngineStatus` (`loadSourcesList(root, { quiet: true })` → `engine_db=unavailable code=sources_invalid`) | noise / identity-lost | low | Ta sama usterka (zły `sources.yaml`) ma dwie nazwy. Grep `sources=` pomija najczęściej odwiedzaną stronę. | Bez `quiet`: loader loguje `sources=`, a `engine_db=` zostaje tylko dla bazy. |

### Infrastruktura przekrojowa

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-163 | `deploy/ops/ad-ops-root` `cmd_runs` (lista prefiksów); `src/core/chat/query-source.ts` `console.error("… chat_fake=refused")`; brak testu parzystości | coverage-gap | medium | `run_active=stale` (OB-119) i `chat_fake=refused` nie przechodzą przez filtr. Każde nowe słowo trzeba dopisać ręcznie i nic tego nie sprawdza. | Vitest: każdy literał `portalLog("…")` i `portal: …` z `src/` przechodzi przez sed z `cmd_runs`. |
| OB-164 | `src/core/portal/login.ts` linia `login_link` przy nieudanej wysyłce (`tail: redact(name: message)`) | config (prywatność) | low | Treść odpowiedzi SMTP trafia do surowego journald. `ad-ops-root` ją ucina, ale journal na serwerze ją trzyma. Zmiana sprzed runu. | Tylko `code=` / `response=<nnn>`. |

## 6. Zalecana kolejność poprawek

1. **Przed włączeniem tokenu (bez kodu):**
   - reinstalacja `deploy/` (runbook § 15). Bez niej piątkowy `chat-db`, `share-db` i `chat-config` nie istnieje na serwerze;
   - po restarcie odczyt linii `chat=` z `/api/health/ready` na serwerze albo z następnej linii `run: mode=check … chat_reason= chat_bin=`, a nie z `portal_ready=yes` (OB-149);
   - jedno pytanie testowe i `chat_turn=complete … cause=none` w `ssh ad-ops runs`.
2. **OB-158** (high, działa na produkcji): jedna linia w `transportTags` plus test przez prawdziwy transport. Tani i usuwa największą ślepotę `/sources`.
3. **Parzystość czytników** (OB-149, OB-163, OB-119): `ad-ops status` dostaje `portal_chat*`, test parzystości `cmd_runs`, `run_active=` w filtrze. To zmiana w `deploy/`, więc wymaga reinstalacji.
4. **Przyczyny zakończeń przerwanych** (OB-147, OB-152, OB-159): `cause` z `turn.end`, `reason=` z wyników operacji.
5. **Klient i szkic** (OB-153, OB-155): stan „sprawdzam” i zapis treści niezależnie od adresów.
6. **Test kontraktu SDK** (OB-148) przed najbliższym podbiciem `@anthropic-ai/claude-agent-sdk`.
7. Reszta (low) i wcześniejsze MEDIUM odroczone w `chat-share-obs-fixes` idą do okresowego slice'a poprawek audytów.

## 7. Zmiany od ostatniego audytu (PR #81, `8603f6f` → `6b1ff9e`)

| Poprzednie id | Status | Dowód |
|---|---|---|
| **OB-111** (CRIT) | **fixed** | `agent.ts` gałąź `rate_limit_event`: `if (info.status === "rejected") return limit(…)`, `allowed_warning` → `limitWarning`; `limitWords` dopisuje `limit_status=`, `limit_type=`, `until=`. Pauzy nie ma w `ad-ops status` (przyjęte). |
| **OB-135** (CRIT) | **fixed** | `share/operations.ts` `sendShare`: `info.rejected` i `info.accepted`, `finishSend(… reason: "partial", recipients: accepted)`, `logSend("partial", … accepted= rejected=)`. W nodemailerze 10.5.0 (`smtp-connection` `_actionRCPT`/`_envelopeError`) odrzucenie wszystkich adresów rzuca `EENVELOPE`, więc pusty `accepted` nie wraca jako sukces. UI: `partialSentence`. |
| OB-112 | fixed (z dziurą OB-147) | `agent.ts` `assistantCause` / `statusCause` / `thrownCause`; `turn.ts` `logTurn` i `share.ts` `logShare` dopisują `cause=`. |
| OB-113 | partly fixed | `thrownCause` → `exited_<n>` / `signal_<SIG>`. Brak `stderr` i pola nieotypowane (OB-148). Odczyt cgroup w piątek odroczony (follow-up). |
| OB-114 | fixed | `guards.ts` `DisabledReason`, `chatMode` z `bin=`; `readiness.ts` `chatLine`; `image-smoke.sh`; wrapper `chat-config`. |
| OB-115 | fixed | `turn.ts` i `share.ts` `execute`: każdy `catch` loguje `chat_db=error` / `share_db=error` z ` \| Name CODE`. |
| OB-116 | partly fixed | UI `TOKEN_REJECTED`, linia `reason=auth cause=`. Bez słowa w gotowości i bez alarmu (follow-up). |
| OB-117 | fixed | `use-chat-stream.ts` czyta `reason` i `until`; 401 → `src/lib/login-redirect.ts` `loginRedirectUrl` (oba hooki); trasy logują `reason=bad_request cause=`. |
| OB-118 | still open | `guards.ts` `runActiveMarker` `catch { return null }`; wrapper bez `marker=`. |
| OB-119 | still open | `run_active=` nadal poza `cmd_runs` (sprawdzone: regex w `ad-ops-root`). Zob. OB-163. |
| OB-120 | still open, teraz mylące | Timeout daje `cause=none` (OB-147). |
| OB-121 | still open | `db/chat.ts` `settleStale` i `db/share.ts` `settleStaleShares`: liczba zmienionych wierszy jest ignorowana. Zawieszone `sending` → `uncertain` nie zostawia linii. |
| OB-122 | still open | `use-chat-stream.ts` `stop` z pustym `catch`; `ok:false` z `stopTurnAction` jest ignorowane. |
| OB-123 | still open | Losowy `dedupKey` zastąpiło `dedup: false`, czyli brak deduplikacji jest teraz celowy. Okno 20 linii w `cmd_runs` bez zmian, a doszły linie odmów trasy. |
| OB-124 | still open | `chat-props.ts` `chatProps`: `countGenerationsSince` (`share.db`) nadal pod `chat_db=error`. |
| OB-125 | fixed (resztki: OB-146, OB-160) | `operations.ts` `fail` / `removeSource` przekazują `error`; `actions.ts` `logEvent(…, error)` → ` \| Name CODE`. |
| OB-126 | partly fixed | `cause=timeout` i `http_<n>` działają. `dns`, `tls`, `refused` i `reset` nie powstają w produkcji (OB-158). |
| OB-127 | dropped (decyzja właściciela) | Brak `YOUTUBE_API_KEY` w portalu. Kanały z portalu zwracają `unavailable no_key`. |
| OB-128 | fixed | `status/sources-list.ts` `loadSourcesList` wspólny dla `sources.ts`, `items.ts` i `dashboard.ts`; `readSourceStates` przekazuje `log` do `withReadPass`. Resztki: OB-161, OB-162. |
| OB-129 | still open | `guarded-fetch.ts` `guardedLookup`: pusty DNS → `BlockedAddressError`. |
| OB-130 | partly fixed | 403 widoczne w dzienniku jako `cause=http_403`. Strona challenge nadal daje `not_feed` bez powodu w linii (OB-159). |
| OB-131 | still open | `lock.ts` `withSourcesLock` bez zmian. |
| OB-132 | still open | `paths.ts` `resolveSources` i `run-fetch.ts` bez `store=`. |
| OB-133 | still open | `readiness.ts` bez `sources_store=`. |
| OB-134 | still open | `removeSourceAction` przy braku roota daje `failed`, a `add` daje `unavailable`. Ostrzeżenia nie są logowane. |
| OB-136 | fixed | Transport tworzony przed `beginSend`; każde wyjście po locku robi `finishSend(draft/uncertain/sent)` w osobnym `try`, `logStore` → `share_db=error`. |
| OB-137 | partly fixed | `send` `catch` → `lostAction` → `router.refresh()` + `lostSendText`. Stare propsy przed odświeżeniem (OB-153). |
| OB-138 | fixed (sąsiad OB-155) | `saveShareDraft` → `error` + `share_db=error`; composer `.catch` → `DRAFT_NOT_SAVED`. |
| OB-139 | still open | `chat/share.ts` `execute`: `fail` / `finishGeneration` po `createShare` bez osłony, bez `share=<id>`. |
| OB-140 | still open | `share_send=refused` bez powodu; `sourceOf` łapie wszystko → `not_found`. |
| OB-141 | fixed | `smtpWord` → ` smtp=<code>`; nieudany zapis `uncertain` → `share_db=error`. |
| OB-142 | partly fixed | Podgląd ma `.catch`, ale tylko czyści panel. `copy` nadal ma jeden `catch` dla konwersji i schowka. |
| OB-143 | partly fixed | `readiness.ts` `optionalStoreLines`; wrapper `portal_ready` / `mode_check` `chat-db` / `share-db`. Brak w `ad-ops status` i verify (OB-149); `DB_TOO_OLD` tolerowane (OB-150). |
| OB-144 | still open | `run-backup.ts` bez zmian. |
| OB-145 | still open | `error.tsx` / `global-error.tsx` bez zmian. |
| OB-146 | still open | 0 z 45 `throw new …Error(` ma `cause`. |
| OB-55 | still open | Portal nie zna swojego tagu. |
| OB-70 | partly fixed | Losowy klucz usunięty, brak deduplikacji jest celowy, nie ma limitu na rodzinę zdarzeń. |
| OB-81 | still open | Lista EXTERNAL w `prod-verify.sh` bez zmian. |
| OB-83 | partly fixed | `chat_db=` i `share_db=` są w kontroli piątkowej, nie ma ich w status ani w verify. |
| OB-100 | not re-checked | `runs.ts` bez zmian. |

**Bilans względem #81:**

- **Fixed (11):** OB-111, OB-135, OB-112, OB-114, OB-115, OB-117, OB-125, OB-128, OB-136, OB-138, OB-141.
- **Partly fixed (9):** OB-113, OB-116, OB-126, OB-130, OB-137, OB-142, OB-143, OB-70, OB-83.
- **Still open (19):** OB-118–OB-124, OB-129, OB-131–OB-134, OB-139, OB-140, OB-144–OB-146, OB-55, OB-81.
- **Dropped (1):** OB-127.
- **Not re-checked (1):** OB-100.

Z 15 pozycji w zakresie fixu 11 jest zamkniętych w całości. Cztery są zamknięte częściowo: OB-113, OB-116 i OB-143 zgodnie z planem, a OB-126 nieplanowo (OB-158).

## 8. Metoda i ograniczenia

- **Agenci:** 4 równoległych audytorów tylko do odczytu: czat, podsumowanie, źródła i infrastruktura przekrojowa, z zakresem `8603f6f..6b1ff9e`. Z surowych pozycji wyszło 18 nowych ustaleń. Duplikaty zostały scalone: OB-149 to „chat N2” plus „infra F2”; OB-150 to „F1”, „chat N4” i „F6”; OB-121 obejmuje nieudokumentowane `settleStaleShares` z obszaru podsumowania.
- **Sprawdzone ręcznie:**
  - `agent.ts` `rate_limit_event` (`status === "rejected"`): potwierdzone (OB-111 fixed).
  - `share/operations.ts` `accepted` / `rejected` / `partial`: potwierdzone (OB-135 fixed).
  - `ad-ops-root` regex `cmd_runs` bez `run_active=`: potwierdzone (OB-119 open).
  - `http.ts` `transportTags`: kody tylko z `levels.slice(1)`. Potwierdzone w kodzie (OB-158).
  - `turn.ts` `maxTimer` → `end(turn, "error", "error")` i `words.cause = outcome.cause`: potwierdzone (OB-147).
  - `sdk.d.ts` bez `errorClass`: potwierdzone, jedyne `exitCode` w typach dotyczy innej struktury (OB-148).
  - `ai-digest-run.sh` `case … DB_TOO_OLD`: potwierdzone (OB-150).
  - Lista słów `portalLog("…")` w `src/`: wszystkie prefiksy poza `run_active=` przechodzą przez `cmd_runs`.
- **Runtime:** sonda w trybie runu nie była uruchamiana. Jedyny wyjątek: audytor źródeł uruchomił `addSource` z prawdziwym `createGuardedFetch` i podstawionym `lookup` (ENOTFOUND, ECONNREFUSED → `cause:"other"`). Skrypt leżał w scratchpadzie poza repo i nie dotykał sieci zewnętrznej.
- **Nie udowodnione:**
  - częstotliwość `allowed_warning` i `rejected` na planie subskrypcji;
  - pola `errorClass` / `exitCode` / `signal` na prawdziwym crashu `claude` (OB-148);
  - zachowanie prawdziwego serwera SMTP przy częściowym RCPT (fix sprawdzony na lokalnym `smtp-server`);
  - OOM pod `--memory 1g` i ENOSPC na tmpfs 64m;
  - wyjście `ssh ad-ops status|runs` na produkcji;
  - czy reinstalacja `deploy/` już się odbyła (to krok maintainera).
- **Przegląd repo (`src/`, bez testów), `8603f6f` → `6b1ff9e`:**

  | Wzorzec | `8603f6f` | `6b1ff9e` |
  |---|---|---|
  | `catch {` | 71 | 63 |
  | `catch (` | 92 | 109 (głównie wiązane dla `portalLog({ error })`) |
  | `.catch(() =>` | 7 | 9 (dwa nowe w `share-composer.tsx`) |
  | `console.error` | 19 | 20 |
  | `throw new …Error(` | 45 | 45, z `cause` 0 |

## Autonomous decisions

- **Obszary:** wzięte z argumentów kroku (trzy obszary), bez pytania.
  - Rotacja odrzucona, bo to celowy ponowny audyt po fixie (polecenie kroku).
  - Zmieniłoby to: polecenie audytu nowych obszarów.
- **Dowód w runtime:** nie uruchomiony, bo tryb statyczny ustalało polecenie kroku. Odrzucona opcja: `--runtime` w izolowanym worktree.
  - Sonda audytora źródeł (skrypt w scratchpadzie, bez zmian w repo) została zostawiona jako dowód OB-158 i opisana w § 8.
  - Zmieniłaby to: decyzja maintainera o sondzie przed włączeniem tokenu.
- **Numeracja:** nowe ustalenia od OB-147. Wcześniejsze id, które nadal są otwarte, zostają pod starym numerem (§ 7) i nie są liczone we `findings` frontmatter.
- **Wagi:**
  - OB-158 dostało high, bo działa na produkcji i unieważnia cel OB-126.
  - OB-149 i OB-150 dostały medium, nie high: kontrola piątkowa (po reinstalacji) widzi stan czatu, a `image-smoke` łapie brak binarki.
  - Zmieniłoby to: rezygnacja maintainera z reinstalacji przed tokenem. Wtedy OB-149 i OB-150 dostają high, a bramka zostaje tylko w UI.
- **„Czy coś blokuje token”: nie.** Nie ma żadnego CRITICAL. Warunkiem jest kolejność z § 6 punkt 1 (reinstalacja, odczyt linii `chat=` poza `portal_ready`).
  - Zmieniłoby to: dowód, że `allowed_warning` dalej pauzuje, albo że częściowa wysyłka czyta się jako pełna.

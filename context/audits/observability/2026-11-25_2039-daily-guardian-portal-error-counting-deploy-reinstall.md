---
type: observability-audit
date: 2026-11-25 20:39
mode: audit
commit: d0d4f63
branch: docs/observability-audit-2026-11-24-audit-fixes-3
dirty_tree: false
areas: [daily-guardian, portal-error-counting, deploy-reinstall-path]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, onRequestError, process handlers, client channel POST /api/client-error, daily portal_errors line, daily 09:15 check, OnFailure= mail, ad-ops status/runs, prod-verify, prod-reinstall-local)
previous_report: context/audits/observability/2026-11-24_0510-scheduled-alarms-portal-errors-landing-deploy-checks.md
findings: { critical: 0, high: 6, medium: 21, low: 12 }
---

# Audyt obserwowalności: strażnik dzienny, liczenie błędów portalu, ścieżka deployu i reinstalacji (2026-11-25)

Ten audyt zamyka run `2026-11-24-audit-fixes-3`. Run wydał trzy zmiany, wszystkie wdrożone (verify 0), a `deploy/` przeinstalowano:

- `fix:daily-guardian` (#120, merge `5832494`): kontrola codziennie o 09:15, przebieg dzienny pilnuje timerów `check` i `friday`, linia `run: mode=check reasons=`, „pusta odpowiedź `systemctl` = `unknown`”, `stamp=failed`, nowe klucze `ad-ops status`.
- `prod-reinstall-path` (#121, merge `02bd102`, poza roadmapą): `scripts/prod-reinstall-local.sh`, teraz część `DEPLOY_CMD`.
- `fix:portal-error-counting` (#122, merge `d0d4f63`): `faults=`, `anon_errors=`, `refused=`, `restarts=`, `oom=`, `starts=`, `dropped=` w linii dziennej, `caller=` na `request_error`, handlery procesu, deduplikacja i limiter na `globalThis` z opróżnieniem przy wyjściu, linie gotowości `settings_db=`/`usage_db=`, wyłącznik zapisów `usage.db`.

Audyt jest statyczny, bez sond w runtime. Nowe id zaczynają się od OB-277 (najwyższe użyte: OB-276). Id powtarzają się między raportami, więc starsze ustalenia cytujemy z datą raportu.

## 1. TL;DR

- **Run zamknął to, co obiecał.** Z 31 wcześniejszych ustaleń w tych obszarach: 9 naprawionych, 9 częściowo, 13 otwartych (prawie wszystkie spoza zakresu runu: OB-248 częściowo, OB-253, OB-254, OB-263–OB-265, OB-267, OB-269, OB-270, OB-273–OB-276). Ustaleń krytycznych brak.
- **Nowa ścieżka reinstalacji jest ślepa po stronie serwera (OB-300, OB-301, OB-302).** Exit 1 `prod-reinstall-local.sh` znaczy „odmowa, nic nie zmieniono”, „instalacja padła w połowie” i „verify każe cofnąć”, a `DEPLOY_CMD` łączy ją `&&` z deployem. Na serwerze nic nie zapisuje, który `deploy/` jest zainstalowany, więc nowy obraz ze starym wrapperem daje `deploy=current` i `alert=no`. Zepsuty wrapper zabija jednocześnie przebieg dzienny, kontrolę i mail awarii.
- **Każdy alarm ma jedno wyjście: SMTP, i nikt nie zapisuje, że mail nie wyszedł (OB-277, reszta OB-248).** Ślad nieudanego `notify-failure` wypada z ogona `alert:6` po następnym alarmie, a #120 podwoił liczbę maili.
- **Licznik błędów portalu to lista dozwolonych słów, która już się rozjechała z kodem (OB-290, OB-291–OB-293).** `login_link send failed` (właściciel nie może się zalogować), `share_generate|settings_preview=failed reason=auth`, `source_*=failed`, `settings_db=too_new` nie są liczone.
- **Stan oparty na zdarzeniach zamarza w cichym portalu (OB-288, OB-289).** Powtórki połknięte przez deduplikację trafiają do dziennika dopiero przy następnej linii albo przy czystym wyjściu. SIGKILL (stop po 20 s przy otwartym SSE, health-kill, OOM) je gubi, a 5 błędów w minutę liczy się jako 1.
- **Stemple czyści każdy sukces, a nie ustąpienie warunku (OB-278, OB-282).** `last-record-failed` usuwa każdy udany zapis przebiegu, więc obiecany 7-dniowy alarm `record-failed` w praktyce działa tylko dla nie-piątkowego daily.

## 2. Model przechwytywania

Model jest ten sam co w raporcie 2026-11-24_0510 § 2, z tymi zmianami:

1. **Silnik i strażnik.**
   - `deploy/systemd/ai-digest-check.timer` ma `OnCalendar=*-*-* 09:15`, `ai-digest-check.service` ma `TimeoutStartSec=11min`.
   - `mode_daily` woła `timer_line` dla `ai-digest-check.timer` i `ai-digest-friday.timer` (doradcze `guardian-timer`).
   - `mode_check` czyta gotowość (`?smtp=1`) i `portal_landing`, a kończy linią `run: mode=check alert= reasons=`. `run-notify-failure.ts` dopisuje „Powody:” przez `CHECK_REASONS_LINE_RE`.
   - Wspólny helper `unit_enabled` ustawia `SYSTEMCTL_UNKNOWN`. `write_stamp`/`stamp_failed` dają `stamp=failed name=` i `stamp-failed`.
   - Każdy alarm idzie przez `OnFailure=ai-digest-alert@%n.service` → `ai-digest-run alert` → `notify-failure` przez ten sam SMTP co digest.
2. **Portal.**
   - `portalLog` (`src/core/portal/log.ts`): deduplikacja 60 s na `globalThis`, `suppressed=` przy powtórce po oknie, ` repeats=` przy wyjściu (`src/core/portal/process-handlers.ts` `proc.on("exit")`). Nie ma timera.
   - `onRequestError` → `request_error … caller=owner|anon` (`src/core/portal/caller.ts` `callerFromCookieHeader`, sama obecność ciasteczka). Handlery procesu → `request_error route=process path=uncaught|rejection` (bez `caller=`).
   - Licznik dzienny `portal_errors_line`/`portal_count` w wrapperze: 12 pól, EREs w `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs` (lista dozwolonych słów w `fault`), szew `src/core/portal/journal-seam.test.ts`. Doradczy powód `portal-errors`.
   - Gotowość `src/core/portal/readiness.ts` `optionalStoreLines`: `settings_db=`, `usage_db=` (`write_fault` z `src/core/usage/write-faults.ts`, stan w pamięci procesu). Kontrola alarmuje `settings-db`/`usage-db`.
3. **Deploy i reinstalacja.**
   - `DEPLOY_CMD` = `scripts/prod-deploy-local.sh deploy {sha} && scripts/prod-reinstall-local.sh {sha}`.
   - Reinstalacja: stempel `.tree` w katalogu roboczym roota na serwerze (czyta go tylko sam skrypt), `install-ops.sh` pisze `changed:` tylko na stdout wywołującego, na końcu `prod-verify.sh`.
   - Serwer zapisuje deploy (`ad-deploy-root` `audit` → tag `ad-deploy`, `deploy-history`), ale reinstalacji nie zapisuje nigdzie.

## 3. Co trafia do dziennika i do alarmu (statycznie, bez sond)

| Kształt awarii | Journald | `ssh ad-ops runs` | Alarm |
|---|---|---|---|
| Wyłączony `ai-digest-check.timer` | `run: mode=daily timer=…` | tak | doradcze `guardian-timer` następnego ranka (naprawione OB-247) |
| `notify-failure` nie wysłał maila | `step=notify-failure exit=1`, przyczyna bez `run:` | wypada z ogona 6 | **nigdy** (OB-277) |
| Nieudany zapis przebiegu kontroli lub backupu | `record=failed` | tak | stempel czyści daily przed kontrolą: **nigdy** (OB-278) |
| Kontrola zabita po 11 min | `wrapper error (exit 143)` | tak | mail bez „Powody:”, ogólny wstęp (OB-279, OB-280) |
| 5× ten sam błąd w minutę, potem cisza | 1 linia, `repeats=` przy następnej linii lub nigdy (SIGKILL) | 1 linia | poniżej progu 3 (OB-288, OB-289) |
| Mail z linkiem logowania odrzucony | `login_link send failed` | tak | **nigdy** (OB-290) |
| Wygasły token, tylko share/preview | `share_generate=failed reason=auth` | tak | **nigdy** (OB-291) |
| `usage.db` niezapisywalny po restarcie | nic do 3 wywołań czatu | — | `usage_db=ok` w gotowości (OB-296) |
| Reinstalacja odmówiona lub padła w połowie | nic na serwerze | nic | **nigdy**, `deploy=current` (OB-301, OB-303) |
| Zainstalowany wrapper pada przed pierwszą linią | nic | nic | **nigdy**: daily, check i alert idą przez ten plik (OB-302) |
| `deploy-history` nie zapisany | `warning:` tylko w `ad-deploy` | nie (OB-276) | codzienne `older-image` z fałszywą przyczyną (OB-308) |

## 4. Systemowe przyczyny źródłowe

1. **Strażnik i kanał alarmu to jeden plik i jeden SMTP.** `ai-digest-run.sh` jest jednocześnie instalowanym artefaktem, przebiegiem dziennym, kontrolą i nadawcą alarmu, a reinstalacja nie robi żadnego testu tego pliku na serwerze. SMTP jest jedynym wyjściem i nic nie zapisuje, że alarm nie wyszedł. Wyjaśnia: OB-277, OB-302, OB-248 (2026-11-24).
2. **Tożsamość obrazu jest pilnowana, tożsamość ops nie.** `deploy_line` porównuje obraz z `deploy-history`, ale nic nie porównuje zainstalowanego wrappera, jednostek i `ad-ops-root` z obrazem. Wynik reinstalacji istnieje tylko w terminalu wywołującego. Wyjaśnia: OB-301, OB-303, OB-305, OB-306, OB-307, OB-276.
3. **Jeden kod wyjścia, wiele znaczeń.** Exit 1 w obu skryptach lokalnych i `&&` w `DEPLOY_CMD` mieszają „nic nie dotknięte”, „pół-stan” i „cofnij”. Brak ssh to 1 zamiast `EXIT_NO_ACCESS=4`. Wyjaśnia: OB-300, OB-309, OB-310, OB-275.
4. **Licznik to lista dozwolonych słów utrzymywana ręcznie.** Około 70 wywołań `portalLog` i jedna ERE `fault`; każde nowe słowo błędu, które jej nie trafi, jest ciche. Wyjaśnia: OB-290–OB-294, OB-297, OB-298.
5. **Stan zmienia się tylko przy następnym zdarzeniu albo czystym wyjściu.** Opróżnianie deduplikacji, `dropped=`, wyłącznik `usage.db`, stempel `last-record-failed`, okno `--since -24h`. Cichy proces, SIGKILL albo restart je zamrażają lub zerują. Wyjaśnia: OB-278, OB-282, OB-283, OB-288, OB-289, OB-296.
6. **Powody zbierane do końca, drukowane na końcu.** `die`, pułapka `EXIT` i limit czasu systemd gubią zebrane powody, a `set -e` przy niechronionych `rm`/`find` daje anonimowe `wrapper error`. Wyjaśnia: OB-279, OB-280, OB-281.

## 5. Ustalenia według obszarów

### 5.1 Strażnik dzienny (`ai-digest-run.sh` daily/check/alert, `run-notify-failure.ts`)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-277 | `deploy/ops/ad-ops-root` `cmd_runs` (`alert:6`); `ai-digest-run.sh` `mode_alert`; `ai-digest-alert@.service` (bez `OnFailure`) | logged-not-captured | **high** | Połowa OB-248 możliwa bez urządzenia domowego. Jeden alarm to 4–5 linii `run: mode=alert`, więc ogon 6 trzyma około jednego alarmu, a od #120 bywają dwa dziennie. Nieudany `notify-failure` (SMTP padł lub odrzucił) zostawia `step=notify-failure exit=1` i instancję `failed`, której nic nie czyta. Linia przyczyny nie ma prefiksu `run:`. Właściciel nie dostaje maila o piątkowej awarii i nikt mu potem nie powie. | Stempel `last-alert-failed` (jednostka i epoka) w `mode_alert` przy rc≠0, powód kontroli `alert-failed`, `alert_failed_age=` w `status`, ogon alert ~20. |
| OB-278 | `ai-digest-run.sh` `record_run` (`rm -f "$APP_DIR/last-record-failed"` przy `trc == 0`) wobec `record_failed_line` | swallowed | medium | Każdy udany zapis kasuje stempel. Kolejność 03:30 backup, 05:00 daily, piątek 06:00/07:30, 09:15 check sprawia, że nieudany zapis kontroli lub backupu jest zawsze skasowany przed następną kontrolą. Obietnica „alarm przez 7 dni” działa tylko dla nie-piątkowego daily. Historia przebiegów w portalu po cichu traci przebiegi. | Kasować tylko stempel starszy niż 7 dni albo trzymać stempel per tryb. |
| OB-279 | `mode_check` (`RUN_REASONS` drukowane dopiero na końcu); `die`; `TimeoutStartSec=11min` | missing-context | medium | `die` albo zabicie po 11 min nie drukuje linii `reasons=`. Mail nie ma „Powody:”, a ogólny wstęp `INTRO["ai-digest-check.service"]` mówi „digest nie wyszedł / brak udanego codziennego runu” niezależnie od przyczyny. | Drukować linię powodów z `die`/`cleanup` w trybie check; osobny wstęp dla limitu czasu. |
| OB-280 | `mode_check` budżet 595 s; `resolve_tag` `docker image inspect`, `step` `run docker rm -f "ai-digest-run-$name"`, `docker inspect` w `portal_line`, ~9 wywołań `systemctl` | config | medium | Budżet liczy tylko wywołania z `timeout`. Zawieszony dockerd albo wolny PID 1 (przypadek `systemctl-unknown`) i kontrola ginie po 11 min bez wskazania, co wisi. Ten sam nieograniczony `docker rm -f` w `step` może trzymać daily do limitu 3 h. | `timeout N` na każdym `docker`/`systemctl` i linia `run: mode=<m> stalled=<call>`. |
| OB-281 | `cleanup` (pułapka `EXIT`); niechronione `settings_alerts` `rm -f "$since"`, `friday_alerts` `rm -f "$marker"`, `lock_sweep` `find … -delete` | identity-lost | medium | Pod `set -e` każda nieplanowana porażka to `run: mode=<m> wrapper error (exit 1)` bez funkcji i linii. Niekasowalny `settings-store-since` przerywa daily w kroku summarise: pomija backup/pull, `guardian-timer`, `portal_errors_line`, linię `alert=` i stempel `last-daily-ok`. | `|| stamp_failed` na tych trzech miejscach; pułapka `ERR` zapisująca `${FUNCNAME[1]}:${BASH_LINENO[0]}`. |
| OB-282 | `portal_errors_line` (wczesny powrót przy wyłączonym portalu); `mode_check` stempel `portal-errors-unknown-since` | noise | low | Stempel kasuje tylko udany odczyt dziennika. Gdy portal zostanie wyłączony przy istniejącym stemplu, kontrola codziennie alarmuje `portal-errors-unknown` i obwinia dziennik. | Kasować stempel albo pomijać sprawdzenie, gdy portal nie jest włączony. |
| OB-283 | `portal_errors_line` `journalctl --since -24h` | config | medium | Okno liczone od końca daily, którego długość się zmienia (05:00 do ~08:00), plus nadrabianie `Persistent=true`. Okna nachodzą (podwójne liczenie) albo zostawiają dziury (do ~2,5 h błędów nigdy nie liczonych). Zgłoszone przez dwóch audytorów. | `--cursor-file` albo `--since @<epoka ostatniego odczytu>` trzymane w `$APP_DIR`. |
| OB-284 | `daily_alerts` (`add_reason db-write` dwa razy); `src/core/run-record-run.ts` `MAX_REASONS = 16` | flattened-response | low | Powody bez deduplikacji. W szerokiej awarii lista przekracza 16 tokenów, `record-run` odmawia (exit 2) i zapis przebiegu ginie dokładnie w najgorszą noc, a OB-278 potem kasuje ten ślad. | Deduplikacja w `add_reason`/`check_fail`, cięcie do 16 z tokenem `more`. |
| OB-285 | `record_run` zapis `last-record-failed` w `{ …; } 2>/dev/null \|\| true` | swallowed | low | Reszta OB-256: pełny albo tylko do odczytu `/opt` psuje i zapis przebiegu, i stempel. Zostaje sama linia `record=failed`, kontrola nie alarmuje. | `write_stamp` albo `stamp_failed`. |
| OB-286 | `friday_alerts` → `write_stamp "$marker"` → `stamp_failed` (tryb friday); `run-notify-failure.ts` `FRIDAY_SENTENCE` | noise | low | Nieudany zapis znacznika `recipients-configured` po udanej wysyłce podnosi piątkowe exit do 1. Mail „błąd … Piątkowy run zakończył się błędem” bez zdania dla `stamp-failed`, choć digest wyszedł. | Zdanie `FRIDAY_SENTENCE["stamp-failed"]` albo klasa doradcza w piątek. |
| OB-287 | `mode_check`/`mode_daily` `if [[ "$backup_enabled" == unknown ]]; then :` | missing-context | low | Reszta OB-249: brak linii `backup=unknown`, więc `systemctl-unknown` nie wskazuje jednostki. | `run: mode=<m> backup=unknown`. |

### 5.2 Liczenie błędów portalu

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-288 | `src/core/portal/log.ts` `portalLog` (gałąź deduplikacji, pętla wygasłych kluczy; brak timera) | logged-not-captured | **high** | Połknięte powtórki są wypisywane tylko przy następnym `portalLog` po 60 s albo przy `exit`. Właściciel 5 razy przeładowuje zepsutą stronę, potem cisza: doba liczy `portal_errors=1` przy progu 3. `repeats=4` ląduje przy następnej linii, często następnego dnia, w złej dobie. Dotyczy każdego zdeduplikowanego słowa (`session_check db error`, `chat_db=error`). | `setInterval(…).unref()` co ~60 s opróżniający wygasłe klucze albo `suppressed=` przy pierwszej powtórce. |
| OB-289 | `process-handlers.ts` (opróżnianie tylko przy `exit`); `ai-digest-portal.service` `TimeoutStopSec=20`; `src/core/db/chat.ts` `TURN_MAX_MS` | swallowed | medium | `server.close()` czeka na otwarte żądania, a strumień SSE czatu trwa do 5 min, więc systemd po 20 s robi SIGKILL i `exit` nie zachodzi. Health-kill i OOM też go pomijają. Zaległe `suppressed`/`dropped` giną dokładnie w złych chwilach. | Timer z OB-288; ewentualnie opróżnianie przy `SIGTERM`. |
| OB-290 | `src/core/portal/login.ts` `requestLoginLink` (`portalLog("login_link send failed", …)`); `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` | logged-not-captured | **high** | ERE zna `login_link db error`, ale nie `send failed`. Właściciel jest odcięty (mail logowania nie wychodzi) i nic nie rośnie. Gotowość `?smtp=1` sprawdza tylko `verify()`, więc 550 dla odbiorcy albo przerywany AUTH przechodzi. Sprawdzone ręcznie. | `login_link send failed` w ERE, fixtures i wierszach szwu. |
| OB-291 | `src/core/chat/share.ts` `logShare`; `src/core/settings/preview.ts` `logPreview`; ERE `(share_generate\|settings_preview)=failed reason=error` | logged-not-captured | medium | `reason=auth` nie jest liczony (w czacie jest). Wygasły `CLAUDE_CODE_OAUTH_TOKEN` milczy, dopóki właściciel nie użyje czatu. | `reason=(error\|auth)`. |
| OB-292 | `src/app/sources/actions.ts` `logEvent`; `src/core/status/sources-list.ts`, `settings-props.ts` `sources=<word>` | logged-not-captured | medium | `source_add\|source_remove result=failed` (blokada lub zapis `data/sources.yaml`, nieoczekiwany wyjątek) i `sources=<word>` nie są liczone. | `source_(add\|remove) result=failed` w ERE. |
| OB-293 | `src/app/settings/settings-props.ts` (`settings_db=too_new\|unreadable\|recipients\|dangling_active`, `prompt_image=missing`) | logged-not-captured | medium | Żadne z nich nie jest liczone. Przy F7 (`optionalStoreLines` pokazuje `ok` dla magazynu nowszego niż obraz) linia portalu jest jedynym sygnałem. `prompt_image=missing` to błąd obrazu bez alarmu. | Liczyć `settings_db=(too_new\|unreadable\|recipients)` i `prompt_image=missing`; naprawić F7. |
| OB-294 | `portal_errors_line` ERE `restart` `^portal: stopped exit=[0-9]+ ` minus `0\|130\|143` | coverage-gap | medium | `mode_portal_stopped` drukuje `exit=unknown`, gdy `docker inspect` zawodzi, czyli gdy dockerd padł lub wisi, i to nie jest liczone. Zewnętrzne 143 (restart przez `RestartForceExitStatus=143`) też nie. | Liczyć `exit=unknown`; rozróżniać 143 po `result=`. |
| OB-295 | `src/core/portal/request-error.ts` `logProcessError` (bez `caller=`), liczone jako `portal_errors` właściciela | noise | medium | Next sam opisuje wiele `unhandledRejection` jako niegroźne (późne `await`). Każde liczy się do progu 3 właściciela, także wywołane przez anonimowe żądanie. Możliwe podwójne liczenie (`onRequestError` i `route=process` dla tego samego odrzucenia) wymaga sondy. | `caller=process` z osobnym licznikiem i progiem. |
| OB-296 | `src/core/portal/readiness.ts` `optionalStoreLines`; `src/core/usage/write-faults.ts` (stan w pamięci) | flattened-response | medium | Sondy otwierają magazyny tylko do odczytu, więc EROFS, EACCES czy SQLITE_FULL przy zapisie dają `*_db=ok`. Licznik wyłącznika zeruje się z procesem: po restarcie (deploy, health-kill) niezapisywalny `usage.db` jest `ok`, dopóki 3 nowe wywołania nie padną, a czat w tym czasie nie jest mierzony. Przejściowe `busy` z kolei podnosi `settings-db`/`usage-db`. | Sonda zapisu (`BEGIN IMMEDIATE` + rollback) przy `?smtp=1`; przepuszczać `busy`. |
| OB-297 | `src/core/status/dashboard.ts`, `items.ts`, `sources.ts` `report` (`engine_db=unavailable\|busy code=`) | logged-not-captured | low | Nie liczone. Awarię w ciągu dnia widzi tylko migawka gotowości o 09:15. | Liczyć `engine_db=unavailable`. |
| OB-298 | `src/core/share/operations.ts` `logSend` (`share_send=uncertain\|partial`), `test_mail=uncertain\|partial` | logged-not-captured | low | Właściciel widzi je w UI, ale powtarzające się nie alarmują. | Licznik informacyjny. |
| OB-299 | `portalLog` klucz deduplikacji = cała linia | missing-context | low | Różne awarie z tą samą nazwą, ścieżką i `digest=none` (handlery tras) zlewają się w jedną linię z licznikiem. Liczba przetrwa, ale nie wiadomo, które żądanie ani wątek. | Akceptowalne przy OB-288; ewentualnie krótki hash kontekstu w kluczu. |

### 5.3 Ścieżka deployu i reinstalacji

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-300 | `scripts/prod-reinstall-local.sh` (`refuse` → `exit "${2:-1}"`, nieudane `install-ops.sh`, stempel, `run_verify`); `DEPLOY_CMD` w `context/foundation/autonomous-run.md` (`&&`) | flattened-response | **high** | Exit 1 znaczy: odmowa (okno, działająca jednostka, nic nie zmieniono), instalacja padła w połowie, błąd stempla albo verify 1 („cofnij”). Reguła runu „rollback po verify exit 1” nie odróżni ich od exit 1 deployu. Odmowa reinstalacji 15 min przed 05:00 może dać rollback zdrowego obrazu (nowy wrapper pod starym obrazem, czego zakazuje § 15), a prawdziwe verify 1 może zostać zbyte jako „reinstalacja zablokowana”. | Własne kody (np. 6 odmowa, 7 pół-stan, verify przekazywane bez zmian) i końcowe słowo `result=`; dwa osobne kroki zamiast `&&`. |
| OB-301 | `ai-digest-run.sh` `deploy_line`; `ad-ops-root` `cmd_status`; `install-ops.sh` (brak stempla w `/opt/ai-digest`; `.tree` czyta tylko skrypt reinstalacji) | coverage-gap | **high** | Po odmówionej, nieudanej albo pominiętej reinstalacji produkcja działa na nowym obrazie ze starym wrapperem, `ad-ops-root` i jednostkami. Kontrola mówi `deploy=current`, `alert=no`, a nowe alarmy i klucze zmiany po prostu nie istnieją (runbook sam to przyznaje). Trwa do następnego deployu, który przypadkiem przeinstaluje. | Reinstalacja (również przy `already at`) pisze `/opt/ai-digest/ops-installed` `<sha> <tree>`; `deploy_line` drukuje `ops=current\|behind\|unknown` i doradcze `ops-behind` po ~24 h; `ops_installed=` w `status`. |
| OB-302 | `prod-reinstall-local.sh` (kończy się tylko `run_verify`); `install-ops.sh` (instaluje `ai-digest-run` bez `bash -n` ani autotestu) | coverage-gap | **high** | Każde `ExecStart` i `OnFailure` (także `ai-digest-alert@.service`) idzie przez ten jeden plik. Wrapper, który przechodzi testy CI w trybie dry-run, ale pada na serwerze przed pierwszą linią `run:`, wyłącza naraz daily, kontrolę i mail awarii. `prod-verify` czyta tylko `ad-ops status`, więc daje 0. Jedyny sygnał to brak maili. Krytyczne, jeśli się zdarzy; ocenione jako high, bo wymaga błędu, który ominie harness i test instalatora w kontenerze. | `bash -n` przed instalacją i tryb `ai-digest-run selftest` (tag, ścieżki, jedna linia `run: mode=selftest ok`) wołany przed zapisem stempla. |
| OB-303 | `prod-reinstall-local.sh`, `install-ops.sh` (wyjście tylko na stdout wywołującego) | logged-not-captured | medium | Linie `changed:` i porażki istnieją tylko w terminalu. `ssh ad-ops runs`, kontrola i zapis przebiegów nie wiedzą, kiedy była reinstalacja, co zmieniła i czy padła w połowie. | `logger -t ad-deploy "reinstall tree=<12> changes=<n> result=done\|failed step=<word>"` i `ad-deploy` w `cmd_runs` (z OB-276). |
| OB-304 | `prod-reinstall-local.sh` (zapis `$DEST/.tree` przed `after="$(timer_words)"`) | swallowed | medium | Zmiana włączenia timera albo brak odpowiedzi przy sprawdzeniu „po” daje exit 1, ale stempel już jest. Ponowne uruchomienie mówi `already at …`, pomija sprawdzenie timerów i kończy 0, więc jednorazowy sygnał znika. Sprawdzone ręcznie. | Stempel po sprawdzeniu timerów; porównywać też `is-enabled` `ai-digest-portal.service`. |
| OB-305 | `prod-reinstall-local.sh` skrót `already at` | swallowed | medium | Zmiana poza procesem w `/usr/local/sbin/*` albo `/etc/systemd/system/ai-digest-*` (ręczna edycja, ręczna instalacja innego drzewa § 15 przy starym stemplu) nigdy nie jest zgłoszona. | Zawsze uruchamiać idempotentny `install-ops.sh`; `changed:` przy równym stemplu jako uwaga o dryfie. |
| OB-306 | `deploy/ops/install-ops.sh` (kolejność: `ad-ops-root`, sudoers, drop-iny sshd, `ai-digest-run`, jednostki, `daemon-reload`) | coverage-gap | medium | `die` w połowie zostawia nowy `ad-ops-root` ze starym wrapperem albo nowe pliki jednostek niewczytane przez systemd (zadziałają przy jakimś późniejszym `daemon-reload`). Reinstalacja mówi tylko „install-ops.sh failed (exit n)” i 20 linii. | `install-ops: failed step=<word>` z pułapki, zapis w dzienniku (OB-303), walidacja całości (`visudo`, `sshd -t`, `systemd-analyze verify`) przed instalacją czegokolwiek. |
| OB-307 | `prod-reinstall-local.sh` („notice: portal unit changed; takes effect at the next portal restart”) | identity-lost | medium | Nowa jednostka portalu rusza pierwszy raz przy `try-restart` następnego deployu. Jeśli padnie, `prod-verify` obwini obraz tego deployu (exit 1, rollback), a rollback nie naprawi pliku jednostki. | Znacznik `portal-unit-pending` raportowany przez `ad-deploy-root` jako `portal_unit=new` albo restart portalu w reinstalacji w ramach okien. |
| OB-308 | `scripts/prod-deploy-local.sh` (filtr `^(portal=\|app_tag=\|prev_tag=\|result=)`) | swallowed | medium | `warning: deploy-history not updated`, `warning: prune … failed`, `note: revision label absent` giną. Przy nieudanym zapisie historii kontrola codziennie alarmuje `older-image` („produkcja na starszym obrazie”), choć produkcja jest aktualna, a przyczyna leży tylko w dzienniku `ad-deploy` (OB-276). | Przepuszczać `^(warning\|note):`; `ad-deploy-root` drukuje `history=ok\|failed`. |
| OB-309 | `prod-deploy-local.sh`, `prod-reinstall-local.sh` (`states=… \|\| true`, `ad-deploy-root status … \|\| true`, zerwane ssh w trakcie `ad-deploy-root deploy`); `scripts/prod-common.sh` `EXIT_NO_ACCESS=4` | flattened-response | medium | Brak ssh to exit 1 z mylącym tekstem („production runs an unknown sha … deploy first”). Zerwanie po `write_env` (produkcja już przełączona) to „ad-deploy-root failed”. | Zachować 255 → 4; po zerwaniu ponownie czytać status i drukować `result=unknown-switched\|untouched`. |
| OB-310 | `.github/workflows/deploy.yml` (`DEPLOY_ENABLED == 'true'`); `ad-deploy-root` `flock -n` | config | medium | Gdy minuty Actions wrócą, każde scalenie da dwa równoległe deploye. Jeden trafi w blokadę → `die "another deploy is running"` → exit 1 `prod-deploy-local`, czytane jak awaria deployu lub verify. Ścieżka Actions też nie reinstaluje `deploy/`. | `DEPLOY_ENABLED=false` na czas deployów lokalnych albo osobny kod dla odmowy blokady. (Stanu zmiennej repo nie sprawdzono.) |
| OB-311 | `scripts/prod-verify.sh` (`portal` różne od `enabled` → „portal not enabled”, exit 0) | swallowed | medium | `portal=other` z pustego lub zniekształconego `systemctl is-enabled` w `ad-ops-root` `portal_state` pomija wszystkie kontrole portalu (zdrowie, tag, gotowość, magazyny, wizytówka). Zepsuty deploy portalu przechodzi. | Exit 0 tylko dla `disabled`/`not-found`; `other` jako „nie da się odczytać”. |
| OB-312 | `prod-verify.sh` `store_missing` wspólne dla obu kluczy | missing-context | low | Gdy obecny jest tylko jeden z `portal_settings_db`/`portal_usage_db`, oba są zgłaszane jako brakujące, a obecny nie jest klasyfikowany. | Czytać klucze osobno. |
| OB-313 | `deploy/ops/ad-deploy-root` `REASON` (ustawiany tylko przez `die`/`fail_usage`) | identity-lost | low | Porażka przez errexit (np. `mv` `deploy.env`) zapisuje `result exit=1 reason=none`. | Pułapka `ERR` z `REASON=errexit line=$LINENO`. |
| OB-314 | `prod-deploy-local.sh` (sprawdza 4 jednostki, bez `ai-digest-manual.service`) | coverage-gap | low | Deploy może przełączyć `APP_TAG` i zrestartować portal w trakcie ręcznego przebiegu (reinstalacja sprawdza 5). | Ta sama lista pięciu jednostek. |
| OB-315 | `prod-reinstall-local.sh` (`rm -rf $DEST.prev` przed rotacją) | swallowed | low | Po jednej nieudanej instalacji `.prev` staje się drzewem nieudanym, a ostatnia dobra kopia znika. | Rotować `.prev` tylko, gdy `$DEST/.tree` istnieje. |

## 6. Zalecana kolejność poprawek

1. **OB-300 + OB-301 + OB-303 + OB-304:** reinstalacja z własnymi kodami i słowem `result=`, stempel `ops-installed` w `/opt/ai-digest` po pełnym sukcesie (po sprawdzeniu timerów), `ops=` w `deploy_line` i `status`, linia `ad-deploy` w dzienniku. Zamyka przyczynę 2 i 3 dla nowej ścieżki. Zmiana `DEPLOY_CMD` w profilu należy do właściciela.
2. **OB-302:** `bash -n` i `ai-digest-run selftest` przed zapisem stempla. Mała zmiana, usuwa pojedynczy punkt, którego awaria wyłącza wszystkie alarmy.
3. **OB-288 + OB-289:** jeden okresowy tik w procesie portalu opróżniający deduplikację i `dropped=` (także pomaga OB-296, jeśli wyłącznik ma się sam otwierać).
4. **OB-290 + OB-291 + OB-292 + OB-293 + OB-294:** dopisać brakujące słowa do `PORTAL_ERROR_EREs.fault` z wierszami szwu. Docelowo stały znacznik błędu (np. `level=error`) dopisywany przez `portalLog` dla słów błędu, żeby licznik nie musiał śledzić listy (przyczyna 4). Prywatność bez zmian: same słowa i liczby.
5. **OB-277:** stempel `last-alert-failed` i powód kontroli `alert-failed`; nowe zdanie maila to propozycja DESIGN-GAP dla właściciela.
6. **OB-278 + OB-285 + OB-284:** stempel zapisu przebiegu per tryb lub kasowany po 7 dniach, deduplikacja i limit powodów.
7. **OB-279 + OB-280 + OB-281:** `timeout` na każdym `docker`/`systemctl`, linia powodów z `die`/`cleanup`, pułapka `ERR` z funkcją i linią.
8. Reszta: OB-283, OB-296, OB-308–OB-311, OB-306, OB-307, OB-305, potem drobne.

## 7. Zmiany od ostatniego audytu

Bilans dla obszarów objętych ponownie: 31 ustaleń, 9 naprawionych (także „z luką/szumem”), 9 częściowo, 13 otwartych. OB-271 i OB-272 (2026-11-24) nie były ponownie sprawdzane.

### Audyt 2026-11-24_0510

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-247 (high) | naprawione na serwerze | `ai-digest-check.timer` `OnCalendar=*-*-* 09:15`; `mode_daily` `timer_line` dla `check` i `friday` → `guardian-timer` (doradcze, raport proponował niedoradcze; kontrola o 09:15 i tak daje twarde `friday-timer`). Kontrola z urządzenia domowego nie istnieje (follow-up OB-248). |
| OB-248 (high) | otwarte | `ai-digest-alert@.service` bez `OnFailure`, brak `last-alert-failed`. Część na serwerze nie wymaga Pi: OB-277. |
| OB-249 | w większości naprawione | `run: mode=check alert= reasons=` przed `finish`, „Powody:” przez `CHECK_REASONS_LINE_RE`. Reszta: OB-279, OB-287. |
| OB-250 | w większości naprawione | `run: mode=<m> timer=…`; ogony daily 40 / check 48; `daily_ok_age=`, `settings_store_since_age=`, `record_failed_age=`, `portal_errors_unknown_since_age=`, `{daily,check,friday}_timer=`. Reszta: ogon alert 6 (OB-277). |
| OB-251 | naprawione | Helper `unit_enabled` w `portal_line`, `timer_line`, `portal_errors_line`, `manual_path_line`. Znany F4 (puste `is-active`) zostaje. |
| OB-252 | naprawione, z szumem | Stempel `portal-errors-unknown-since` i powód `portal-errors-unknown` po 48 h; `deploy_line` → `deploy-unknown`. Szum: OB-282. Runbook § 16 nadal mówi, że `unknown` „nie dodaje powodu”. |
| OB-253 | otwarte | `step` nie czyta `.State.OOMKilled`, kontenery silnika z `--rm`. |
| OB-254 | otwarte | `friday_alerts` nadal opiera `recipients-ignored` na `-f root/data/settings.db`. |
| OB-255 | częściowo | Runbook ~l. 396 wymienia 8 powodów doradczych. Zostały: komentarz `FRIDAY_REASONS_LINE_RE`, martwa gałąź `alert=no${RUN_REASONS…}` w `mode_friday`, lista 5 powodów w runbooku ~l. 479. |
| OB-256 | naprawione dla `write_stamp` | `stamp=failed name=`, `stamp-failed`. Reszta w `record_run`: OB-285. |
| OB-257 (high) | częściowo | ERE `fault` liczy `chat_turn=error`, `*_db=error`, `db=unavailable`, `share_send=failed`, `test_mail=failed`, `settings_save=failed`, `manual_request result=io` jako `faults=`. Brakujące słowa: OB-290–OB-294. |
| OB-258 (high) | naprawione | Gotowość czytana codziennie o 09:15; `db error` liczone w `faults=`; `caller.ts` `callerFromCookieHeader` bez otwierania magazynu. Znany F5 (sfałszowane ciasteczko → `owner`) zostaje. |
| OB-259 | naprawione, z luką | `restarts=` i `oom=` z progiem 1. Luka: `exit=unknown` i zewnętrzne 143 (OB-294). |
| OB-260 | naprawione, z szumem | `process-handlers.ts` `installProcessHandlers`; zachowanie przy awarii bez zmian (Next sam utrzymuje proces). Szum: OB-295. |
| OB-261 | częściowo | `portal_count` sumuje `suppressed=`, `repeats=`, `dropped=`; opróżnianie nadal zależy od następnej linii lub czystego wyjścia (OB-288, OB-289). |
| OB-262 | częściowo | `caller=` na `request_error`, `anon_errors=` z progiem 5 (nadal może alarmować na skanery); `route=process` bez `caller` (OB-295). |
| OB-263 | otwarte | `src/lib/client-error.ts` `MAX_SENDS=10`, `attempts` się nie odnawia. |
| OB-264 | otwarte | `client_owner` odejmuje tylko `skew` i `thumb`; `reason=network` liczone. |
| OB-265 | otwarte | `portalLog` nie dopisuje `tag=` do słów błędu. |
| OB-266 (high) | naprawione | `mode_check` woła `portal_landing` i `check_fail portal-landing` codziennie. |
| OB-267 | otwarte | `prod-verify.sh` nadal ma `exit 1`/`exit 3` przed blokiem wizytówki. |
| OB-268 | częściowo | Kontrola alarmuje `unknown` przy `ready=yes`; `prod-verify` nadal daje uwagę i 0, a `process.exit(1)` nadal zlewa timeout z „nie uruchomiono”. |
| OB-269 | otwarte | `scripts/portal-local.sh` nadal `>Przegląd<`. |
| OB-270 | otwarte | Nieudane `ops status` i `image_present=unknown` nadal exit 1. |
| OB-273 | otwarte (uśpione przy deployach lokalnych) | `decide` exit 0; `prod-deploy.sh wait` kręci się do limitu przy pominiętym jobie `deploy`. |
| OB-274 | otwarte | `retries: process.env.CI ? 2 : 0` bez licznika flaków; `reuse_from` nie sprawdza zestawu jobów. |
| OB-275 | otwarte, pogorszone | Jedno exit 1 w `prod-deploy-local.sh`, teraz łączone `&&` z reinstalacją (OB-300). |
| OB-276 | otwarte | `cmd_runs` bez tagu `ad-deploy`; reinstalacja nie pisze nic (OB-303). |

### Audyt 2026-11-18_1759

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-177 | częściowo | Linie `settings_db=`/`usage_db=`, powody `settings-db`/`usage-db`, klucze verify. F7: magazyn nowszy niż obraz czyta się `ok` (OB-293). |
| OB-178 (high) | częściowo | Wyłącznik `write-faults.ts` i `usage_db=write_fault`. Stan w procesie zeruje się przy restarcie, a sonda tylko do odczytu mówi `ok` (OB-296). |
| OB-187 | naprawione | `optionalStoreLines` drukuje `version=<v>/<migrationCount(dir)>`. |

## 8. Metoda i ograniczenia

- **Agenci:** trzech audytorów obszarowych tylko do odczytu, równolegle (strażnik dzienny, liczenie błędów portalu, deploy i reinstalacja). Przegląd przekrojowy zrobiony w ramach obszarów i ręcznie, bez czwartego agenta (jak w 2026-11-24).
- **Sprawdzone ręcznie:**
  - `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` nie zawiera `login_link send failed`, a `login.ts` `requestLoginLink` to słowo loguje (OB-290);
  - `log.ts`/`process-handlers.ts`: brak `setInterval`, opróżnianie tylko w `proc.on("exit")` (OB-288);
  - `ai-digest-run.sh` `record_run`: `rm -f "$APP_DIR/last-record-failed"` przy każdym `trc == 0` (OB-278);
  - `ad-ops-root` `cmd_runs` `alert:6` (OB-277); `run-record-run.ts` `MAX_REASONS = 16` (OB-284);
  - `prod-reinstall-local.sh`: zapis `.tree` przed `after="$(timer_words)"`, `refuse` → exit 1 (OB-300, OB-304);
  - `prod-verify.sh`: każda wartość `portal=` poza `enabled` → „portal not enabled” (OB-311);
  - `step`: `run docker rm -f "ai-digest-run-$name"` bez `timeout` (OB-280);
  - jednostki: `ai-digest-check.timer` codziennie 09:15, `TimeoutStartSec=11min`.
- **Duplikaty scalone:** okno `--since -24h` zgłoszone przez audytora strażnika i portalu (OB-283); OB-248 i nieudany alarm (OB-277); OB-275 i kody reinstalacji (OB-300).
- **Wagi:** brak ustaleń krytycznych. OB-302 byłoby krytyczne, gdyby się zdarzyło, ale wymaga błędu wrappera, który ominie harness i test instalatora w kontenerze. OB-300 wymaga pomyłki orkiestratora przy czytaniu exit 1. OB-301 jest widoczne w terminalu deployu i w runbooku.
- **Czego nie udowodniono:**
  - Brak sond w runtime: każde ustalenie jest statyczne.
  - Czy jedno odrzucenie obietnicy w renderze daje i `request_error`, i `route=process` (podwójne liczenie, OB-295).
  - Czy journald na serwerze ogranicza tempo albo traci linie portalu (wtedy `portal_errors=0` nie odróżni się od braku danych).
  - Ile trwa `server.close()` przy otwartym SSE i czy stop rzeczywiście kończy się SIGKILL po 20 s (OB-289).
  - Stan zmiennej repo `DEPLOY_ENABLED` (OB-310) i to, czy kilka `OnFailure` łączy się w jedną instancję `ai-digest-alert@` (znany follow-up).
  - Pierwsza prawdziwa linia dzienna z 12 polami pojawi się 2026-11-26 05:00; nie czytano produkcji.
- **Harness sond:** brak (tryb statyczny, bez `--runtime`).

## Autonomous decisions

- **Obszary:** z argumentów kroku; AskUserQuestion pominięte zgodnie z kontraktem runu. Rotację odrzucono, bo krok zamyka run i ma sprawdzić to, co run zmienił. Zmieniłoby się na życzenie właściciela.
- **Dowód w runtime (Krok 4):** nie uruchomiono; prompt kroku mówi „static”, a ustaleń krytycznych brak. Zmieniłoby się przy `--runtime` albo ustaleniu krytycznym.
- **Audytor infrastruktury:** pominięty jako osobny agent; trzy obszary obejmują całą przekrojową infrastrukturę runu (wrapper, `portalLog`, `ad-ops-root`, skrypty prod). Zmieniłoby się przy nowym trackerze lub nowym procesie.
- **Numeracja:** nowe id od OB-277 (najwyższe użyte: OB-276).
- **Wagi high zamiast critical:** OB-302 (wymaga błędu omijającego dwa testy), OB-300 (wymaga pomyłki czytającego exit), OB-301 (widoczne przy deployu), OB-277 (podwójna awaria), OB-288 i OB-290 (jedyny użytkownik widzi błąd w UI). Zmieniłoby się, gdyby reinstalacje szły bez agenta czytającego wynik albo portal miał innych użytkowników.
- **Liczenie statusów:** „naprawione, z luką/szumem” liczę jako naprawione (spełnia prośbę poprzedniego raportu); luki dostały nowe id.

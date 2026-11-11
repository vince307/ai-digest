---
type: observability-audit
date: 2026-11-11 00:29
mode: audit
commit: 8eea528
branch: docs/observability-audit-2026-11-10-s03-s04
dirty_tree: false
areas: [video-transcripts, video-verdict-summary]
area_source: arguments
runtime_proof: not-run
error_tracker: none (exit codes, stdout/stderr, wiersze w tabelach transcripts/summaries; GitHub Actions tylko dla deployu)
previous_report: context/audits/observability/2026-11-09_2326-deploy-transcript-proxy.md
findings: { critical: 1, high: 4, medium: 8, low: 3 }
---

# Audyt obserwowalności — video-transcripts, video-verdict-summary (2026-11-11)

Obszary (z argumentów), zamknięcie runu `2026-11-10-s03-s04`:

- **S-03 `video-transcripts`** (PR #27, merge `d7feb42`): komenda `transcripts`. Mechanizm podstawowy `youtube-transcript` (`src/core/transcripts/primary.ts` `fetchPrimary`), zapasowy `yt-dlp` (`fallback.ts` `fetchFallback`), scalanie w `chain.ts` `runChain`, zapis w tabeli `transcripts` (`db/transcripts.ts`), pętla w `run-transcripts.ts` `runTranscripts`.
- **S-04 `video-verdict-summary`** (PR #28, merge `8eea528`): komenda `summarise`. Agent SDK w `summarise/agent.ts` `createAgentSummariser`, wejście w `summarise/input.ts`, zapis w tabeli `summaries` (`db/summaries.ts`), pętla w `run-summarise.ts` `runSummarise`.

Tryb statyczny, bez `--runtime`. Żadna komenda nie była uruchamiana na `data/` ani na serwerze.

## 1. TL;DR

- **Status terminalny bez sygnału (jedyny CRITICAL).** `runChain` wybiera „lepszy” wynik według `RANK`, w którym `unavailable` i `age_restricted` (4) wygrywają z `blocked` (3). Te dwa statusy oraz `no_captions` po 48 h wypadają z `waitingVideos` na zawsze, a `runTranscripts` liczy jako porażkę tylko `blocked`/`error`. Błędna klasyfikacja blokady jako „film niedostępny” (regex `UNAVAILABLE` w `fallback.ts` dopasowuje dowolne `Video unavailable`, także komunikat yt-dlp przy limicie IP) usuwa film z digestu na stałe, przy exit 0.
- **Błędy API Claude udają błąd schematu.** Według typów SDK 0.3.322 wynik `subtype: "success"` z `is_error: true` niesie tekst błędu API (wygasły token, limit subskrypcji, 529). `attempt` w `agent.ts` tego nie sprawdza: `structured_output` jest pusty, więc powód brzmi `invalid structured output: …`, a `auth=false`. Wygasły `CLAUDE_CODE_OAUTH_TOKEN` wygląda jak problem z promptem.
- **Przyczyny giną na granicy SDK.** Wyniki błędu tracą `errors[]`, `api_error_status` i `terminal_reason`. Nie ma callbacku `stderr`, więc wyjątek `query` daje sam komunikat procesu, przycięty do 300 znaków.
- **Porażki nie zostawiają śladu w bazie.** `summaries` zapisuje tylko sukces. Trzy najstarsze filmy, które zawsze padają, zatrzymują każdy batch (`FAILURE_STREAK_LIMIT`), a nowsze nigdy nie dostają streszczenia.
- **Oba etapy działają tylko ręcznie na Macu.** Na serwerze nie ma komendy `transcripts`/`summarise` (allowlista `ad-ops-root`: `help`, `status`, `probe-transcripts`), harmonogramu ani zapisu wyjścia. Do S-07 sygnałem jest tylko to, co maintainer zobaczy w terminalu.

## 2. Model przechwytywania

- **Środowisko.** Jednorazowy proces CLI: `pnpm run transcripts|summarise` → `tsx src/core/cli.ts` (`package.json` skrypty `transcripts`, `summarise`); w obrazie `ENTRYPOINT tsx src/core/cli.ts` (`Dockerfile`). `summarise` ładuje `run-summarise` leniwie (`cli.ts` `main`), żeby `fetch`/`transcripts` nie zależały od SDK. Dziś uruchamiane ręcznie na Macu przeciw `data/ai-digest.db`; serwer ich nie uruchamia (`deploy/ops/ad-ops-root`, allowlista), harmonogram to S-07 (`proposed`).
- **Tracker błędów:** brak (bez Sentry/OTel/biblioteki logującej; bez zmian względem poprzedniego audytu).
- **Granice przechwytywania.** Sygnałem jest kod wyjścia plus stdout/stderr:
  - `cli.ts` `main`: odrzucenie obietnicy → `fatalLine` (sam `message`, bez `name`/`cause`/stacka, `scrubUserinfo`), kod 2. Brak `process.on('uncaughtException'|'unhandledRejection')` (sweep: 0 trafień w `src/core`).
  - `runTranscripts`: kody 0 (brak `blocked`/`error`), 1 (któryś `blocked`/`error` albo stop po 3× `blocked` z rzędu), 2 (usage, baza). Wiersz `video=… status=… attempts=… detail="…"` na wideo i podsumowanie `transcripts: ok=… no_captions=… unavailable=… age_restricted=… blocked=… error=…`.
  - `runSummarise`: kody 0/1/2; 2 także przy `ANTHROPIC_API_KEY` w środowisku i przy porażce `auth` bez żadnego sukcesu. Wiersz `video=… verdict=… model=… prompt=<8> … cost_usd=…` albo `video=… failed attempts=N reason="…"`, podsumowanie `summarise: ok=… failed=…`.
  - Wyjątki mechanizmów transkrypcji łapie `chain.ts` `guarded` (status `error`, sam `message`); wyjątki SDK łapie `agent.ts` `attempt` (`query failed: …`, 300 znaków).
- **Trwały ślad.** Tabela `transcripts` trzyma ostatnią próbę (`status`, `attempts`, `last_attempt_at`, `detail` ≤ 200 znaków). Tabela `summaries` trzyma tylko sukcesy (model, `prompt_sha256`, `usage`, `cost_usd`); porażka streszczenia nie zostawia wiersza.
- **Logi.** `console.log/err`; nic nie trafia do pliku (`logs/` nieużywane), nic nie staje się alertem.
- **Czyszczenie danych.** `sanitizeDetail` (`transcripts/types.ts`): `scrubUserinfo`, spłaszczenie, limit 200. `fatalLine` i `agent.ts` używają `scrubUserinfo`. Wartość proxy nigdy nie jest drukowana (`proxyReportFromEnv` zwraca `none|set`).
- **Tożsamość wdrożenia.** Wiersz streszczenia ma `model` i hash promptu; brak sha silnika i wersji SDK/CLI w wyjściu i w tabeli (`Dockerfile` bez `APP_SHA`, poprzednie P-6).

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Wynik | Logi | Sygnał dla człowieka | Werdykt |
|---|---|---|---|---|
| Blokada IP, oba mechanizmy `blocked` | exit 1, stop po 3 z rzędu | wiersze `status=blocked` | terminal maintainera | widoczne |
| Blokada sklasyfikowana jako `unavailable` przez jeden mechanizm | exit 0 | `status=unavailable`, `unavailable=1` w podsumowaniu | brak; film znika z kolejki na zawsze | **niewidoczne (TR-1)** |
| `no_captions` starsze niż 48 h | exit 0 | brak wiersza w kolejnych runach | brak | niewidoczne (TR-6) |
| InnerTube `LOGIN_REQUIRED`, strona watch ratuje | exit 0, `ok` | `detail="innertube LOGIN_REQUIRED; path=watch"` w jednym wierszu | brak w podsumowaniu | wczesny sygnał ginie (TR-3) |
| `SQLITE_BUSY` w środku batcha | exit 2 („nic nie poszło”) | wiersze do miejsca awarii, bez podsumowania | `fatalLine` bez `name`/kodu | mylące (TR-5) |
| Wygasły token / limit subskrypcji / 529 | exit 1 po 3 filmach | `reason="invalid structured output: …"` | zła kategoria | **niediagnozowalne (SU-1)** |
| Proces CLI pada przy starcie | exit 1 | `reason="query failed: Claude Code process exited with code 1"` | bez stderr | niediagnozowalne (SU-2) |
| Trzy najstarsze filmy zawsze padają | exit 1 co run | `stopped: 3 summaries failed in a row` | nowsze filmy nigdy nie są streszczane, czego nic nie mówi | **ukryta konsekwencja (SU-3)** |
| Uruchomienie z crona (S-07) | — | wyjście nigdzie nie zapisane | brak | poza zasięgiem (PL-1) |

## 4. Systemowe przyczyny źródłowe

1. **Klasyfikacja jest decyzją o cyklu życia, a nie tylko etykietą.** Status transkryptu decyduje, czy film wróci do kolejki (`waitingVideos`) i czy zostanie streszczony (`waitingForSummary` wymaga `ok`). Regexy dopasowane na całym wyjściu (`fallback.ts` `UNAVAILABLE`/`BLOCKED`/`AGE_GATE`, `primary.ts` `BLOCK_REASON`) i `RANK` w `chain.ts` mogą zamienić przejściowy błąd na stały, a kod wyjścia traktuje stany stałe jako sukces. Wyjaśnia: TR-1, TR-3, TR-6.
2. **Granica Agent SDK spłaszcza wynik do jednego napisu.** `attempt` mapuje `SDKResultMessage` na `ok | retry | auth` i zostawia tylko `subtype` albo komunikat zod. `is_error`, `result`, `errors[]`, `api_error_status`, `terminal_reason` i stderr procesu nie przechodzą dalej. Lokalnie rozsądne (jeden wiersz, bez sekretów), ale odbiera jedyną diagnozę. Wyjaśnia: SU-1, SU-2.
3. **Brak trwałej historii porażek.** `summaries` zapisuje tylko sukces, `transcripts` tylko ostatnią próbę z detalem ≤ 200 znaków. Diagnoza wymaga wyjścia z terminala, którego przy cronie nikt nie zachowa. Wyjaśnia: SU-3, SU-4, TR-2, TR-4, PL-1.
4. **Wyjątek poza pętlą per-wideo kończy run jako „nic nie poszło”.** `cli.ts` `fatalLine` + kod 2 dla wszystkiego, co wyjdzie z `runTranscripts`/`runSummarise`. Wyjaśnia: TR-5, PL-2.

## 5. Ustalenia według obszaru

### S-03 `video-transcripts`

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| TR-1 | `src/core/transcripts/chain.ts` `RANK` / `runChain`; `fallback.ts` `UNAVAILABLE` / `classifyFailure`; `db/transcripts.ts` `waitingVideos`; `run-transcripts.ts` `failing` | flattened-response | **critical** | Primary daje `blocked`, yt-dlp drukuje `Video unavailable…` (znany komunikat yt-dlp przy limicie IP: „This content isn't available, try again later”; brzmienie nieobserwowane w tym repo) → `unavailable` wygrywa (4 > 3), wiersz wychodzi z kolejki na zawsze, exit 0. Podsumowanie pokazuje `unavailable=1`, co wygląda na prawdziwie usunięty film. Film nie trafi do digestu i nic tego nie zgłosi. Tak samo działa każdy fałszywy `age_restricted`. | Stan terminalny tylko przy zgodzie obu mechanizmów (albo `blocked` wygrywa z terminalnym); `try again later` jako `blocked`; terminalne nowe w tym runie liczone osobno w podsumowaniu (`new_terminal=`). |
| TR-2 | `chain.ts` `runChain` (`sanitizeDetail` na całym `primary: …; fallback: …`) | identity-lost | medium | Długi detal primary (np. `player LOGIN_REQUIRED: <reason>; HTTP 403 on …`) wypycha połowę `fallback:` za limit 200. Zapisany `detail` mówi, dlaczego primary padł, a nie dlaczego padł zwycięski mechanizm. Już na liście (follow-up S-03 #12). | Limit na każdą połowę osobno (np. 2×120) albo osobne kolumny `primary_detail`/`fallback_detail`. |
| TR-3 | `primary.ts` `fetchPrimary` → `innertubeFailure` | logged-not-captured | medium | Poprzednie T-9 przeszło do produkcji: wynik `ok` z `detail="innertube LOGIN_REQUIRED; path=watch"` liczy się jako `ok`. Pierwszy znak oflagowania IP pośrednika ginie w zielonym runie. | `degraded=N` w podsumowaniu `transcripts:`. |
| TR-4 | `db/transcripts.ts` `waitingVideos` (bez limitu `attempts`); `run-transcripts.ts` podsumowanie | missing-context | medium | `blocked`/`error` ponawiane w każdym runie bez końca; podsumowanie nie mówi, ile wierszy utknęło od dawna (`attempts` widać tylko per wiersz). Już na liście (follow-up S-03 #1, S-08). | `stuck=N (attempts>=K)` w podsumowaniu, limit w S-08. |
| TR-5 | `run-transcripts.ts` `runTranscripts` (wyjątek z `recordAttempt` w pętli) → `cli.ts` `main` | flattened-response | medium | `SQLITE_BUSY` (równoległy `fetch`) w środku batcha: część wierszy zapisana, podsumowania brak, exit 2 („nic nie poszło”), komunikat bez `code`. Już na liście (follow-up S-03 #10). | Złapać w pętli, wypisać `video=… status=internal code=…`, podsumowanie i exit 1. |
| TR-6 | `db/transcripts.ts` `waitingVideos` (`no_captions` tylko przez 48 h) | missing-context | medium | Po 48 h `no_captions` staje się stałe bez żadnego wiersza; podsumowanie liczy tylko filmy z bieżącego runu. W połączeniu z TR-1 (`no_captions` > `error` w `RANK`) awaria sieci primary plus pusty plik VTT dają ten sam efekt. | Wiersz `expired video=… status=no_captions` przy wyjściu z okna; S-05 pokazuje takie filmy w digeście. |
| TR-7 | `fallback.ts` `fetchFallback` (`rm(dir).catch(() => undefined)`) | swallowed | low | Poprzednie T-12, teraz w ścieżce produkcyjnej: nieudane sprzątanie tmp nie zostawia śladu; przy częstych runach może zapełnić `/tmp` kontenera z cichą przyczyną. | `rm` → stderr. |

### S-04 `video-verdict-summary`

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| SU-1 | `src/core/summarise/agent.ts` `createAgentSummariser` → `attempt` (gałąź `m.type === "result"`) | flattened-response | high | SDK (typy 0.3.322, opis `SDKResultMessage`): błąd API kończy turę wynikiem `subtype: "success"`, `is_error: true`, tekst błędu w `result`. Kod nie czyta `is_error`, `safeParse(undefined)` daje `invalid structured output: …`, `auth=false`. Wygasły token, limit subskrypcji albo 529 wyglądają jak problem z promptem; batch robi 3 filmy × 2 próby i kończy exit 1 zamiast 2. | Najpierw `is_error` → `reason = "api error <api_error_status>: <result>"` (przycięte, `scrubUserinfo`); 401/403 → `auth`; 429/529 → osobna klasa i natychmiastowy stop. |
| SU-2 | `agent.ts` `attempt` (gałąź `subtype !== "success"`, `catch`); `options` bez `stderr` | identity-lost | high | `error_during_execution` / `error_max_structured_output_retries` dają `result <subtype>` bez `errors[]` i `terminal_reason`. Padnięcie procesu CLI (np. brak zapisywalnego `CLAUDE_CONFIG_DIR` pod `--read-only`, follow-up S-04 #1) daje `query failed: Claude Code process exited with code 1`, a przyczyna była tylko na stderr procesu, którego nikt nie zbiera. | Dołączyć `errors[0]`, `terminal_reason`; `stderr` → bufor ostatnich linii, ogon dopisany do `reason`. |
| SU-3 | `run-summarise.ts` `runSummarise` (`FAILURE_STREAK_LIMIT`); `db/summaries.ts` `waitingForSummary` (`ORDER BY published_at`) | coverage-gap | high | Porażka nie zostawia wiersza, więc te same najstarsze filmy idą pierwsze w każdym runie. Trzy, które zawsze padają (np. transkrypt, na który model nie oddaje poprawnego JSON), dają `stopped: 3 summaries failed in a row` w każdym runie, a wszystkie nowsze filmy nigdy nie są streszczane. Wyjście nie mówi, ile filmów pominięto. Limit prób jest na liście (follow-up S-04 #4, S-08); głodzenie nie. | Zapisywać porażkę (tabela/kolumny `attempts`, `last_error`), kolejność: najpierw nigdy nie próbowane; `not_tried=N` w wierszu `stopped`. |
| SU-4 | `db/summaries.ts` (`save` tylko przy sukcesie) | missing-context | medium | Po runie nie da się sprawdzić, które filmy padły ani dlaczego; jedynym śladem jest wyjście terminala. Po S-07 zniknie i ono. | Jak SU-3: `last_error`, `last_attempt_at`, `attempts`. |
| SU-5 | `db/summaries.ts` `waitingForSummary` (JOIN `t.status = 'ok'`) | coverage-gap | medium | Zaakceptowane filmy bez transkryptu `ok` są dla `summarise` niewidoczne: `summarise: N videos waiting` ich nie liczy. Między etapami nic nie mówi „X zaakceptowanych filmów nie dostanie streszczenia”. | Wiersz `summarise: … no_transcript=N`; S-05 pokazuje takie filmy. |
| SU-6 | `summarise/input.ts` `channelLabels` (`catch { map.clear() }`) | swallowed | low | Uszkodzony `data/channels.json` → prompt dostaje surowe `channelId` zamiast handle, bez ostrzeżenia. | Jedno ostrzeżenie na stderr z nazwą błędu. |
| SU-7 | `run-summarise.ts` wiersz `video=…`; `db/summaries.ts` | config | low | Wiersz ma `model` i hash promptu, ale nie wersję SDK/CLI ani sha silnika; koszt jest per film, bez sumy. Fala gorszych werdyktów po bumpie SDK nie da się przypiąć do wdrożenia. | `sdk=<ver>` w wierszu, `cost_usd=` w podsumowaniu; `APP_SHA` (P-6). |

### Platforma / infrastruktura

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| PL-1 | `deploy/ops/ad-ops-root` (allowlista bez `transcripts`/`summarise`); brak harmonogramu; `logs/` nieużywane | coverage-gap | high (critical po S-07) | Oba etapy działają tylko ręcznie na Macu. Kontynuacja poprzednich T-1, P-7, P-8: gdy S-07 doda cron bez zapisu wyjścia i alertu, TR-1, SU-1 i SU-3 staną się zupełnie niewidoczne. Na liście: follow-upy S-03 #2, S-04 #1/#2. | S-07: journald + `OnFailure=` przy kodzie ≠ 0; plik proxy dla każdego uruchomienia silnika. |
| PL-2 | `src/core/cli.ts` `main` → `src/core/fatal.ts` `fatalLine` | identity-lost | medium | Poprzednie P-3 bez zmian: każdy nieoczekiwany wyjątek z obu komend to sam `message`, kod 2. | `name`, `code`, łańcuch `cause` (bez stacka, `scrubUserinfo`). |

## 6. Rekomendowana kolejność poprawek

1. **SU-1 + SU-2 (jedna mała zmiana w `agent.ts` `attempt`).** Czytać `is_error`/`api_error_status`/`result`, `errors[]`, `terminal_reason`; dodać `stderr` do opcji. Największy zysk na wysiłek: pierwszy run z `CLAUDE_CODE_OAUTH_TOKEN` (S-07, follow-up #2) od razu powie, co padło. Ograniczenie: `result` przyciąć i przepuścić przez `scrubUserinfo`; nie drukować tokenu.
2. **TR-1.** `blocked` ma pierwszeństwo przed stanem terminalnym albo stan terminalny tylko przy zgodzie obu mechanizmów; dopasować `try again later` jako `blocked`; licznik nowych terminalnych w podsumowaniu. Zamyka też część TR-6.
3. **SU-3 + SU-4.** Trwały zapis porażki streszczenia i kolejka „najpierw nigdy nie próbowane”. Łączy się z S-08 (limit prób) — warto zrobić razem.
4. **TR-3, TR-4, SU-5 (podsumowania).** `degraded=`, `stuck=`, `no_transcript=` w liniach podsumowań — kilka linii kodu, podstawa przyszłego alertu S-07.
5. **TR-5 + PL-2.** Łapanie wyjątku w pętli per-wideo, `fatalLine` z `name`/`code`/`cause`.
6. **PL-1 w S-07.** Zapis wyjścia i alert na kod ≠ 0 przed włączeniem harmonogramu.
7. Reszta (TR-2, TR-6, TR-7, SU-6, SU-7) przy najbliższej edycji tych modułów.

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-09_2326-deploy-transcript-proxy.md`. Ponownie objęte: kod transkryptów (F-03 w części silnika).

| Poprzednie id | Status | Dowód |
|---|---|---|
| T-1 | changed | Silnik ma teraz `transcripts`, ale serwer go nie uruchamia; plik proxy nadal tylko w `cmd_probe_transcripts`. Przeniesione do PL-1. |
| T-3 | still open | `proxyReportFromEnv` używane teraz także przez `defaultRunTranscriptsDeps`; nadal tylko `none|set`. |
| T-4 | still open | `primary.ts` `errorDetail` bez zmian, teraz także w `fetchPrimary`. |
| T-5 | still open | `fallback.ts` `classifyFailure` → `blockedDetail` nadal `lastErrorLine ?? "blocked by YouTube"`, `BLOCKED` na całym wyjściu. |
| T-6 | changed | Częściowo naprawione: osobna klasa `age_restricted` (`AGE_REASON`, `AGE_GATE`, testowane przed blokadą). 403 na dowolnej ścieżce nadal daje `blocked`; nowa klasa jest terminalna, co zasila TR-1. |
| T-7 | still open | `primary.ts` `classify`, gałąź `obs.timedOut` — stały napis. |
| T-8 | changed | Limit 200 nadal; teraz obejmuje też złączony detal łańcucha (TR-2). |
| T-9 | changed | W ścieżce produkcyjnej (`fetchPrimary`), nadal liczone jako `ok` (TR-3). |
| T-10 | still open | `observingFetch` `catch {}` bez zmian. |
| T-11 | changed | Ten sam wzorzec w `chain.ts` `guarded` (sam `message`). |
| T-12 | changed | `rm(dir).catch(() => undefined)` teraz też w `fetchFallback` (TR-7). |
| P-3 | still open | `cli.ts` `main` → `fatalLine`, sam `message` (PL-2). |
| P-6 | still open | `Dockerfile` bez `APP_SHA`. |
| P-7, P-8 | still open | Brak harmonogramu i zapisu wyjścia (PL-1). |
| T-2, T-13, D-*, pozostałe P-* | not re-checked | poza obszarami tego audytu |

## 8. Metoda i ograniczenia

- **Agenci.** Brak fan-outu: kod obu obszarów (~1 350 linii: `run-transcripts.ts`, `transcripts/{primary,fallback,chain,types}.ts`, `db/transcripts.ts`, `run-summarise.ts`, `summarise/*`, `db/summaries.ts`, `db/open.ts`, `cli.ts`) przeczytano w całości w jednej sesji; przekrój infrastruktury ograniczono do greps i porównania z poprzednim raportem (zob. Autonomous decisions).
- **Sprawdzone ręcznie:**
  - SU-1/SU-2: `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` (0.3.322): opis `SDKResultMessage` („subtype "success" … with is_error true, the error text when the turn ended on an API error”), pola `is_error`, `api_error_status`, `errors: string[]`, `terminal_reason`, opcja `stderr?: (data: string) => void`; `ApiKeySource` zawiera `'oauth'` i `'none'` (poza denylistą — poprawnie);
  - TR-1: `RANK` w `chain.ts` (`unavailable: 4`, `blocked: 3`), filtr `waitingVideos` (tylko `blocked`, `error`, młode `no_captions`), `failing` w `runTranscripts`;
  - SU-3: `waitingForSummary` (`ORDER BY i.published_at, i.id`, `s.item_id IS NULL`) i brak zapisu porażki w `summariseOne`;
  - pokrycie z follow-upami: S-03 #1, #2, #10, #12 i S-04 #1, #2, #4 opisują część mechanizmów — oznaczone w tabelach.
- **Nieudowodnione (tylko statycznie):**
  - brzmienie komunikatu yt-dlp przy limicie IP (`Video unavailable. This content isn't available, try again later`) — nieobserwowane w tym repo; yt-dlp w obrazie jest binarką i nie dało się go przeszukać; TR-1 jako mechanizm (ranking + stan terminalny + exit 0) stoi niezależnie od brzmienia;
  - co SDK/CLI 2.1.322 faktycznie emituje przy wygasłym `CLAUDE_CODE_OAUTH_TOKEN`, limicie subskrypcji i 529 (wynik `is_error` vs wyjątek procesu) — z typów, nie z przebiegu;
  - zachowanie `summarise` w kontenerze `--read-only` na serwerze (follow-up S-04 #1);
  - żaden przebieg na `data/` ani na serwerze (zakaz kontraktu).
- **Sweep `src/core` (bez testów):** 9× gołe `catch {`, 4× `.catch(() => …)` (2 nowe w `fetchFallback`/`probeFallback`, 2 w `feed-check.ts`), 0× `process.on(`.
- **Dowód w runtime:** nieuruchomiony (`--runtime` niepodane). Brak harnessu sond i worktree.

## Autonomous decisions

- **Obszary:** wzięte z argumentów (S-03 transcripts, S-04 summarise), bez pytania (`area_source: arguments`). Odrzucono rotację z dokumentów bazowych. Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4):** nie uruchomiony; tryb statyczny zgodnie z poleceniem. Odrzucono `--runtime`: polecenie go wyklucza, a kontrakt zabrania uruchamiania CLI na `data/`. Zmieniłoby to: `--runtime` z izolowanym worktree, tymczasowym `AI_DIGEST_ROOT` i fałszywym `query`/`yt-dlp` (np. wynik `is_error` dla SU-1, stderr z `Video unavailable…` dla TR-1).
- **Fan-out (Krok 3):** pominięty; audyt zrobiony w jednej sesji. Powód: dwa obszary mają ~1 350 linii kodu przeczytanego w całości, a przekrój infrastruktury nie zmienił się od audytu z 2026-11-09 (te same `cli.ts`, `Dockerfile`, `ad-ops-root`). Odrzucono trzech równoległych audytorów jako koszt bez nowych źródeł. Zmieniłoby to: obszar obejmujący nowy kod infrastruktury albo > ~3 000 linii.
- **Ważność TR-1 (critical) i PL-1 (high, critical po S-07):** TR-1 to cicha, trwała utrata filmu z digestu przy exit 0 w głównej pętli wartości, więc critical mimo nieobserwowanego brzmienia. PL-1 jak w poprzednim audycie: dziś brak harmonogramu, więc nie ma realnej niewidocznej awarii. SU-1 high, nie critical: run kończy się exit 1, więc awaria jest widoczna, tylko źle opisana. Zmieniłoby to: włączenie S-07 bez poprawek SU-1/PL-1 (wtedy critical).
- **Krok 7 (propozycja kolejnych kroków użytkownikowi):** zastąpiony opisem PR. Kolejne kroki (`/10x-new` dla SU-1+SU-2 i TR-1, `--verify` po poprawkach) zostają w § 6.

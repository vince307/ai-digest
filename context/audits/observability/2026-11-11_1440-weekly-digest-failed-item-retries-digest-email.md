---
type: observability-audit
date: 2026-11-11 14:40
mode: audit
commit: d7e4907
branch: docs/observability-audit-2026-11-11-s05-s08-s06
dirty_tree: false
areas: [weekly-digest-build, failed-item-retries, digest-email-delivery]
area_source: arguments
runtime_proof: not-run
error_tracker: none (exit codes, stdout/stderr, wiersze w tabelach transcripts/summary_failures/digests; GitHub Actions tylko dla deployu)
previous_report: context/audits/observability/2026-11-11_0029-video-transcripts-video-verdict-summary.md
findings: { critical: 0, high: 3, medium: 6, low: 5 }
---

# Audyt obserwowalności — budowa digestu, ponawianie z limitem prób, wysyłka e-mailem (2026-11-11)

Obszary (z argumentów), zamknięcie runu `2026-11-11-s05-s08-s06`:

- **S-05 `markdown-weekly-digest`** (PR #32, merge `57c75ca`): `pnpm run build-digest`. Pętla w `src/core/run-build-digest.ts` `runBuildDigest`, przynależność „od poprzedniego digestu” w `src/core/db/digests.ts` `createDigestStore` (`eligible`, `claim`, `entries`), render w `src/core/digest/render.ts` `renderDigest`.
- **S-08 `failed-item-retries`** (PR #33, merge `6efc7c5`): limit `ATTEMPT_LIMIT = 3` (`src/core/db/attempts.ts`), `transcripts.attempts` (`db/transcripts.ts` `waitingVideos`, `countExhausted`), tabela `summary_failures` (migracja 0005, `db/summaries.ts` `recordFailure`), stop partii na 429/auth (`run-summarise.ts` `runSummarise`, `summarise/agent.ts` `attempt`).
- **S-06 `digest-email-delivery`** (PR #34, merge `d7e4907`): `pnpm run send [<YYYY-Www>]`. `src/core/run-send.ts` `runSend`, `src/core/mail/smtp.ts` (`readMailConfig`, `isCertainlyUndelivered`, `redactor`), `src/core/mail/compose.ts` `composeDigestMail`, znacznik `digests.send_started_at` (migracja 0006, `beginSend`, `restoreSendStarted`, `markSent`).

Tryb statyczny, bez `--runtime`. Żadna komenda nie była uruchamiana na `data/`, na serwerze ani przeciw prawdziwemu SMTP.

## 1. TL;DR

- **Poprzedni audyt jest w większości naprawiony.** `observability-fixes` (PR #30) i S-08 zamknęły TR-1 (CRITICAL), TR-3, TR-4, TR-5, SU-1…SU-5 i PL-2 (szczegóły w § 7). Ten audyt nie znalazł nowego CRITICAL.
- **Awaria całego środowiska zużywa limit prób pojedynczych filmów (RT-1, high).** Blokada IP (`blocked`), brak sieci (`error`), 529/5xx Claude albo 429 rzucone jako wyjątek są liczone per film. Kolejność „najpierw najmniej prób” plus stop po 3 porażkach rozkłada awarię na kolejne filmy, a po 3 runach każdy z nich jest `exhausted`, trafia na stałe do „⚠️ Bez transkryptu” i późniejszy sukces go już nie przywróci (claim jest jednorazowy). Każdy run kończy się kodem 1, więc awaria jest widoczna, ale jej skutek wygląda jak normalne „film bez transkryptu”.
- **Niewysłany tydzień znika przy kodzie 0 (SE-1, high, critical po S-07).** Po pewnej porażce wysyłki znacznik jest czyszczony, a następny automatyczny `send` (kolejny tydzień) drukuje tylko `send: unsent older week=<label>` na stdout i kończy się 0. Przy cotygodniowym cronie jedna porażka SMTP = tydzień, który nigdy nie dotrze, bez żadnego kodu błędu.
- **Utknięcie bez wieku.** `build-digest` liczy wstrzymane pozycje (`held:`) bez informacji, od kiedy czekają (DG-1); nieprawidłowe zapisane streszczenie nigdy nie jest ponawiane i daje kod 1 w każdym kolejnym buildzie (DG-2), co z czasem zagłusza nowe porażki.
- **Wysyłka nie zostawia identyfikatora.** Sukces to `send: week=… sent` bez `messageId` i odpowiedzi serwera (SE-2); zapis `markSent` po dostarczonym liście drukuje ten sam wiersz `failed … marker=kept` co zerwane połączenie (SE-3).
- **Bez zmian: nic nie działa z harmonogramu (PL-1).** Wszystkie pięć komend silnika działa tylko ręcznie; S-07 zdecyduje, czy powyższe sygnały w ogóle gdzieś trafią.

## 2. Model przechwytywania

- **Środowisko.** Jednorazowy proces CLI: `pnpm run <cmd>` → `tsx src/core/cli.ts` (`package.json`), w obrazie `ENTRYPOINT tsx src/core/cli.ts` (`Dockerfile`). `send` i `summarise` ładowane leniwie (`cli.ts` `main`). Dziś ręcznie na Macu; serwer ma tylko `help`, `status`, `probe-transcripts` (`deploy/ops/ad-ops-root`, dispatcher), harmonogram to S-07 (`context/foundation/roadmap.md`, `proposed`). Wysyłka w produkcji nieaktywna do czasu dodania sześciu zmiennych poczty do `/opt/ai-digest/secrets.env` (`deploy/README.md`, sekcja sekretów).
- **Tracker błędów:** brak (bez Sentry/OTel/biblioteki logów).
- **Granice przechwytywania.**
  - `cli.ts`: `installFatalHandlers(process)` (`uncaughtException`, `unhandledRejection` → `fatalLine`, kod 2) i `main().then(…, err => fatalLine(err))`. `fatal.ts` `describeError`: `name: message`, kody `code`/`syscall` z łańcucha `cause`, najgłębsza przyczyna, `scrubUserinfo`, bez stacka.
  - `runBuildDigest`: 0 zbudowany, 1 pozycja pominięta (`item=… skipped reason=…` na stderr), 2 nic nie zapisane (plik jest pisany wewnątrz transakcji `build.immediate()`, więc wyjątek zapisu wycofuje claim). Wiersze `build-digest: week=… added=… held=… skipped=…` i `held: pending=… no_row=… blocked=… error=… no_captions_young=… no_summary=…`.
  - `runTranscripts`: wiersz na film, `exhausted` na filmie, który doszedł do limitu, `stopped:` po 3 porażkach z rzędu, podsumowanie z `degraded=` i `exhausted=`; wyjątek per film łapany (`describeError`, zapis `error`).
  - `runSummarise`: nagłówek `no_transcript=… exhausted=…`, wiersz `failed attempts=… reason=…`, `stopped: … not_tried=N` (auth, limit, 3 z rzędu). `agent.ts` `attempt` czyta `is_error`, `api_error_status`, `errors[]`, `terminal_reason`, ogon stderr (500 znaków).
  - `runSend`: fail-closed `readMailConfig` (kod 2, nazwy zmiennych, nigdy wartości), `verify()` przed znacznikiem, `failureLine` `stage=<command> code=<code> marker=cleared|kept|none | <describeError(redact)>`, `redactor` na każdym wierszu błędu.
- **Trwały ślad.** `transcripts` (ostatnia próba, `attempts`, `detail` ≤ 200), `summary_failures` (`attempts`, `last_attempt_at`, `reason` ≤ 500; czyszczone przy sukcesie), `digests` (`built_at`, `send_started_at`, `sent_at` — ostatnia wysyłka), `digest_items` (claim raz na zawsze).
- **Logi.** `console.log/err`; nic do pliku (`logs/` nieużywane), nic nie staje się alertem.
- **Czyszczenie.** `scrubUserinfo` wszędzie; `redactor` (host, user, pass, from, to) w `send`; nodemailer bez `logger`/`debug` (`smtp.ts` `createTransport`).
- **Tożsamość wdrożenia.** Brak `APP_SHA` w obrazie (`Dockerfile`: tylko `LABEL org.opencontainers.image.source`); wiersz streszczenia ma `model` i `prompt=<8>`; digest i mail nie mają wersji silnika.

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Wynik | Logi | Sygnał dla człowieka | Werdykt |
|---|---|---|---|---|
| Blokada IP przez 3 runy transcripts | exit 1 w każdym runie | `stopped: 3 videos failed in a row (blocked=3 …)`, potem `exhausted` | widać awarię, nie widać, że filmy przepadły na stałe | **mylące (RT-1)** |
| 529 / 5xx Claude w kilku runach summarise | exit 1 | `reason="api error status=529 …"`, `exhausted` | jak wyżej; w digeście „— nie udało się streścić” | **mylące (RT-1)** |
| `SQLITE_BUSY` przy `recordFailure`/`save` w partii summarise | exit 2 | brak podsumowania, `fatalLine` | „nic nie poszło” po płatnych wywołaniach | mylące (RT-2) |
| Pewna porażka SMTP w jedynym piątkowym runie | exit 1 tego dnia; tydzień później exit 0 | `send: unsent older week=…` na stdout | brak, jeśli nikt nie czytał wyjścia | **niewidoczne po S-07 (SE-1)** |
| List przyjęty (250), potem bounce/spam | exit 0 `sent` | brak `messageId` | brak, bez możliwości korelacji | niediagnozowalne (SE-2) |
| `markSent` pada po dostarczeniu | exit 1 | `failed … marker=kept` | sugeruje możliwą niedostawę → duplikat po `send <week>` | mylące (SE-3) |
| Brak zmiennych SMTP | exit 2 | `mail configuration missing or invalid: SMTP_PASS` | widoczne, bez wartości | dobre |
| Pozycja `pending`/`no_summary` wstrzymana tygodniami | exit 0 | `held: pending=1` | wygląda jak świeża pozycja | **niewidoczne (DG-1)** |
| Nieprawidłowe zapisane streszczenie | exit 1 w każdym buildzie | `item=… skipped reason=…` | szum co tydzień, pozycja nigdy w digeście | zagłuszające (DG-2) |

## 4. Systemowe przyczyny źródłowe

1. **Licznik prób nie odróżnia porażki filmu od porażki środowiska.** S-08 świadomie wyłączył z licznika tylko auth i limit użycia; `blocked`, `error`, 5xx/529 i wyjątki procesu zużywają budżet filmu. W połączeniu z jednorazowym claimem w `digest_items` przejściowa awaria staje się trwałą treścią digestu. Lokalnie rozsądne (prosta reguła, kod 1 przy każdej porażce), ale ostatni sygnał to „exhausted”, nie „środowisko padło”. Wyjaśnia: RT-1.
2. **Stan „zaległy” jest drukowany, a nie sygnalizowany kodem wyjścia ani wiekiem.** `unsent older week`, `held:` i powtarzane `skipped` to wiersze stdout/stderr bez progu czasu i bez wpływu na kod (albo z kodem 1 bez końca). Przy cronie bez zapisu wyjścia to zero sygnału. Wyjaśnia: SE-1, DG-1, DG-2, PL-1.
3. **Ścieżka sukcesu i ścieżka „zapis po fakcie” nie mają własnej tożsamości.** `send` nie zachowuje identyfikatora dostawy, a porażka zapisu po dostawie i zerwane połączenie dają ten sam wiersz. Wyjaśnia: SE-2, SE-3, SE-5.
4. **Wzorzec naprawy (łapanie per pozycja, `describeError`) nie został przeniesiony do wszystkich komend.** `runTranscripts` łapie wyjątek per film, `runSummarise` nie; `send` używa `describeError`, a otwarcie bazy w czterech komendach i catch w `build-digest` drukują sam `message`. Wyjaśnia: RT-2, DG-3, RT-3, SE-4.

## 5. Ustalenia według obszaru

### S-05 budowa tygodniowego digestu

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| DG-1 | `src/core/db/digests.ts` `createDigestStore` → `eligible` (licznik `held`); `src/core/run-build-digest.ts` `runBuildDigest` (wiersz `held:`) | missing-context | medium | Pozycja, która nigdy nie wyjdzie z wstrzymania (np. `pending` z kanału usuniętego z `sources.yaml`, bo `collect.ts` sprawdza `pendingIds` tylko dla bieżących źródeł; `no_summary`, gdy summarise od tygodni pada na auth), daje co tydzień `held: pending=1` i kod 0. Liczba nie mówi, czy pozycja czeka godzinę, czy miesiąc. | `oldest_held=<dni>` per powód albo wiersz `held item=… reason=… since=…` po progu (np. 7 dni); próg jako przyszły warunek alertu S-07. |
| DG-2 | `db/digests.ts` `eligible` (gałąź `invalid`, bez claimu); `db/summaries.ts` `waiting` (`s.item_id IS NULL`) | noise | medium | Zapisane streszczenie, które nie przechodzi schematu (zmiana `summarySchema`, ręczna edycja), nie jest claimowane ani ponawiane (`summarise` widzi istniejący wiersz). Każdy kolejny build kończy się kodem 1 z tym samym `item=… skipped`, bez końca. Stały kod 1 przyzwyczaja do ignorowania i zagłusza nową porażkę. | Po pierwszym pominięciu: `summarise` traktuje nieprawidłowy wiersz jak brak streszczenia (albo `build-digest` claimuje go jako `no_transcript` po progu); `first_skipped_at` w wierszu. |
| DG-3 | `run-build-digest.ts` `runBuildDigest` (catch otwarcia bazy i catch zewnętrzny); te same wiersze w `run-send.ts` `runSend`, `run-transcripts.ts` `runTranscripts`, `run-summarise.ts` `runSummarise` (otwarcie bazy) | identity-lost | low | Reszta PL-2: wyjątek budowy (np. `SQLITE_BUSY`, `SQLITE_CONSTRAINT` przy claimie) drukuje sam `message` bez `name`/`code`, choć `describeError` istnieje i jest używany w `send`. | `describeError(err)` zamiast `scrubUserinfo(err.message)`. |
| DG-4 | `run-build-digest.ts` `runBuildDigest` (`existing.sendStartedAt != null` → `already sent; nothing added`) | flattened-response | low | Tydzień z niepotwierdzoną wysyłką (znacznik `kept`) jest opisany jako „already sent”. Kto czyta tylko wyjście buildu, uzna list za dostarczony. `send` mówi prawdę (`uncertain`, kod 1), więc skutek ograniczony. | Osobny wiersz `send in progress or uncertain since=…`. |

### S-08 ponawianie z limitem prób

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| RT-1 | `src/core/db/transcripts.ts` upsert (`attempts = transcripts.attempts + 1` dla `blocked`/`error`), `waitingVideos` (`ORDER BY COALESCE(t.attempts, 0)`); `src/core/run-summarise.ts` `summariseOne` (`outcome.auth \|\| outcome.limit ? 0 : store.recordFailure(…)`); `src/core/summarise/agent.ts` `attempt` (529/5xx i wyjątek `query` → `kind: "retry"`); `db/digests.ts` `eligible` (`attempts >= ATTEMPT_LIMIT` → `no_transcript`, claim raz) | flattened-response | high | Blokada IP pośrednika albo awaria API trwająca kilka runów: każdy run próbuje 3 filmy z najmniejszą liczbą prób, zapisuje im porażkę i staje. Przy N filmach w kolejce po ~N runach wszystkie mają 3 próby, są `exhausted`, a następny `build-digest` claimuje je do „⚠️ Bez transkryptu” (lub „— nie udało się streścić”). Gdy środowisko wróci, jawne `transcripts <id>` / `summarise <id>` naprawia wiersz, ale film jest już claimowany i nie wróci do żadnego digestu. Kod 1 w każdym runie jest widoczny, lecz nic nie mówi, że limit zjada awaria środowiska. Znane częściowo: follow-upy S-08 #1 (429 jako wyjątek), #3 (403 jako `blocked`), #4 (limit liczy runy, nie czas). Nowe: `blocked` i 529/5xx z założenia liczone, plus nieodwracalność po claimie. | Nie liczyć porażek należących do serii zakończonej `stopped:` (albo liczyć tylko, gdy w tym samym runie inny film przeszedł); 529/5xx/`overloaded` jako klasa `limit`; `exhausted` z powodem `env|item`; komenda resetu limitu dla wskazanych filmów przed buildem. |
| RT-2 | `src/core/run-summarise.ts` `runSummarise` (pętla bez `try`; `summariseOne` → `store.recordFailure` / `store.save`) | flattened-response | medium | `SQLITE_BUSY` (równoległy `fetch`/`build-digest`) albo naruszenie CHECK przy `save` w środku partii: wyjątek wychodzi do `cli.ts`, kod 2 („nic nie poszło”), brak podsumowania, choć wcześniejsze filmy zapisano i za wywołania zapłacono. Odpowiednik TR-5, naprawionego tylko w `runTranscripts`. Połowa znana: follow-up S-08 #5 (`save` nie liczony jako porażka). | Ten sam wzorzec co `runTranscripts`: catch per film, `video=… status=internal <describeError>`, podsumowanie, kod 1. |
| RT-3 | `src/core/run-transcripts.ts` `runTranscripts` (catch w catch: `record=failed`) | swallowed | low | Gdy zapis porażki też pada, wiersz mówi `record=failed` bez przyczyny; nie wiadomo, czy to blokada bazy, czy błąd schematu. | `record=failed <describeError>`. |

### S-06 wysyłka digestu e-mailem

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| SE-1 | `src/core/run-send.ts` `runSend` (`if (mode === "auto") for (… store.unsentOlder(week)) deps.out(…)`; kod wyjścia niezależny); `db/digests.ts` `restoreSendStarted` | logged-not-captured | high (critical po S-07) | Pewna porażka (`EAUTH`, 5xx) czyści znacznik, run kończy się 1. Jeśli to był jedyny run tygodnia (S-07: piątek), następny automatyczny `send` wysyła nowy tydzień, drukuje `send: unsent older week=2026-W46` na stdout i kończy się 0. Tydzień, którego pozycje są już claimowane, nigdy nie dotrze, a jedynym śladem jest wiersz, którego nikt nie czyta. Znane: follow-up S-06 #3 (S-07 ma zdecydować, catch-up czy raport) — tu podniesione do high, bo kod 0 przekreśla oba warianty, jeśli S-07 patrzy tylko na kod. | Niewysłany starszy tydzień → kod 1 (albo osobny kod), dopóki nie zostanie wysłany lub jawnie porzucony; wiersz na stderr. |
| SE-2 | `run-send.ts` `runSend` (`await transport.sendMail(…)` — wynik odrzucony; `markSent`) | missing-context | medium | Serwer przyjmuje list (250), potem bounce albo spam. `send` mówi `sent`, `digests` trzyma tylko `sent_at`. Bez `messageId` i odpowiedzi serwera nie da się dopasować listu w logach dostawcy ani w skrzynce `MAIL_FROM` (bounce). | Drukować `message_id=… response="250 …"` (po `redact`), zapisać `message_id` przy `sent_at`. |
| SE-3 | `run-send.ts` `runSend` (catch wokół `store.markSent` → `failureLine(…, "kept")`) | flattened-response | medium | List dostarczony, ale zapis `sent_at` pada (blokada bazy). Wiersz jest identyczny z zerwanym połączeniem: `failed stage=- code=- marker=kept`. Runbook (`deploy/README.md`) każe sprawdzić skrzynkę, potem `send <week>` — przy pośpiechu kończy się to duplikatem. | Osobny wiersz `send: week=… delivered; recording failed …` i osobny kod lub flaga. |
| SE-4 | `run-send.ts` `runSend` (`try { store.restoreSendStarted(…) } catch { cleared = false; }`) | swallowed | low | Gdy przywrócenie znacznika pada po pewnej porażce, wiersz mówi `marker=kept` z przyczyną porażki SMTP, a nie bazy. Tydzień zostaje `uncertain`, choć list na pewno nie wyszedł. | Dopisać `restore=failed <describeError>`. |
| SE-5 | `db/digests.ts` `markSent` (`UPDATE digests SET sent_at = ?`) | missing-context | low | Jawne `send <week>` nadpisuje `sent_at`; nie ma historii pierwszej dostawy ani liczby wysyłek. Pytanie „ile razy ten tydzień wyszedł?” nie ma odpowiedzi. | Kolumna `send_count` albo tabela wysyłek przy najbliższej migracji. |

Pozytywnie (bez ustalenia): konfiguracja fail-closed z nazwami zmiennych, nigdy wartościami (`readMailConfig`); `redactor` na każdym wierszu błędu; `verify()` przed znacznikiem; `isCertainlyUndelivered` nie czyści znacznika przy `ECONNECTION`/`ETIMEDOUT` bez kodu odpowiedzi; nodemailer bez `logger`/`debug`.

### Platforma / infrastruktura

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| PL-1 | `deploy/ops/ad-ops-root` (dispatcher: `help`, `status`, `probe-transcripts`); brak timera; `logs/` nieużywane | coverage-gap | high (critical po S-07) | Kontynuacja PL-1/T-1/P-7/P-8: teraz pięć komend (`fetch`, `transcripts`, `summarise`, `build-digest`, `send`) działa tylko ręcznie. RT-1, SE-1, DG-1 polegają na tym, że ktoś przeczyta wyjście. | S-07: journald + `OnFailure=` przy kodzie ≠ 0, plus SE-1 jako kod ≠ 0. |
| PL-3 | `Dockerfile` (bez `APP_SHA`); `run-summarise.ts` wiersz `video=…`; `run-send.ts` | config | medium | Poprzednie P-6 + SU-7 bez zmian; dochodzi digest i mail bez wersji silnika — fali błędnych digestów nie przypniesz do wdrożenia. | `ARG APP_SHA` → env, w nagłówku każdej komendy. |

## 6. Rekomendowana kolejność poprawek

1. **SE-1** (jedna linia kodu wyjścia + wiersz na stderr). Zanim S-07 włączy piątkowy cron; inaczej jedna porażka SMTP to cicha utrata tygodnia. Zamyka połowę follow-upu S-06 #3.
2. **RT-1.** Porażki w serii zakończonej `stopped:` nie zużywają limitu; 529/5xx jako `limit`. Ograniczenie: nie wolno wrócić do nieskończonych ponowień — film, który pada sam (inne przechodzą), dalej liczy się normalnie. Zamyka też S-08 #1.
3. **RT-2 + DG-3 + RT-3 + SE-4** (jeden przegląd catchów: `describeError` wszędzie, catch per film w `runSummarise`).
4. **SE-2 + SE-3** (identyfikator dostawy, osobny wiersz „delivered; recording failed”).
5. **DG-1 + DG-2** (wiek wstrzymanych pozycji, wyjście z pętli nieprawidłowego streszczenia) — podstawa progów alertu S-07.
6. **PL-1, PL-3 w S-07.**
7. DG-4, SE-5 przy najbliższej edycji tych modułów.

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-11_0029-video-transcripts-video-verdict-summary.md` (commit `8eea528`). Ponownie objęte: transkrypty i streszczenia w części limitu prób (S-08) oraz wspólna granica `cli.ts`/`fatal.ts`.

| Poprzednie id | Status | Dowód |
|---|---|---|
| TR-1 | fixed | `src/core/transcripts/chain.ts` `RANK`: `blocked: 4` > `unavailable: 3`, `age_restricted: 3`; `fallback.ts` `RATE_LIMITED` (`try again later`) testowane przed `UNAVAILABLE`. |
| TR-2 | not re-checked | poza obszarami (limit 200 w `sanitizeDetail` bez zmian). |
| TR-3 | fixed | `run-transcripts.ts` `runTranscripts`: `degraded=` w podsumowaniu. |
| TR-4 | fixed | `ATTEMPT_LIMIT` w `waitingVideos`, `countExhausted`, `exhausted=` w nagłówku i podsumowaniu (S-08). |
| TR-5 | fixed | `runTranscripts`: catch per film, `describeError`, zapis `error`, `record=failed`. Ten sam wzorzec brakuje w `runSummarise` (RT-2). |
| TR-6 | changed | `no_captions` po 48 h nadal bez wiersza w `transcripts`, ale `eligible` claimuje go do „⚠️ Bez transkryptu”: czytelnik digestu go widzi. |
| TR-7 | still open | `fallback.ts` `rm(dir).catch(() => undefined)` (2×). |
| SU-1 | fixed | `agent.ts` `attempt`: `m.is_error` → `api error status=…`; 401/403 → `auth`; 429/`rate_limit` → `limit`. |
| SU-2 | fixed | `attempt`: `errors[]`, `terminal_reason`, callback `stderr` z ogonem 500 znaków. |
| SU-3 | fixed | `summary_failures` (0005), `waiting` `ORDER BY COALESCE(f.attempts, 0)`, `stopped: … not_tried=N`. Nowy efekt uboczny tej kolejności: RT-1. |
| SU-4 | fixed | `summary_failures.reason` (≤ 500, `sanitizeDetail`), `last_attempt_at`. |
| SU-5 | fixed | nagłówek `summarise: … no_transcript=N`. |
| SU-6 | still open, szerszy zasięg | `summarise/input.ts` `channelLabels` `catch { map.clear() }` — teraz także w `build-digest` (`defaultRunBuildDigestDeps`), więc uszkodzony `channels.json` daje surowe id kanałów w digeście i mailu, bez ostrzeżenia. |
| SU-7 + P-6 | still open | `Dockerfile` bez `APP_SHA` (PL-3). |
| PL-1 | still open | allowlista `ad-ops-root` bez zmian; brak timera. |
| PL-2 (+ AS-2, P-3) | fixed w części | `fatal.ts` `describeError`/`fatalLine` + `installFatalHandlers`; reszta: otwarcie bazy i catch w `build-digest` (DG-3). |

Follow-upy już zgłoszone i nie raportowane ponownie jako nowe: S-08 #6 (brak wiersza `exhausted` przy wyjątku w trzeciej próbie), S-08 #7 / S-06 #1 (utrata sufiksu „— nie udało się streścić” po rebuildzie), S-06 #2 (spam/skrzynka, `[human]`), S-06 #4 (stare tygodnie bez znacznika).

## 8. Metoda i ograniczenia

- **Agenci.** Brak fan-outu: ~2 100 linii kodu trzech obszarów (`run-build-digest.ts`, `db/digests.ts`, `digest/render.ts`, `run-transcripts.ts`, `db/transcripts.ts`, `run-summarise.ts`, `db/summaries.ts`, `summarise/agent.ts`, `run-send.ts`, `mail/smtp.ts`, `mail/compose.ts`, `cli.ts`, `fatal.ts`) przeczytano w całości w jednej sesji (zob. Autonomous decisions).
- **Sprawdzone ręcznie:**
  - RT-1: upsert `attempts + 1` w `db/transcripts.ts`, warunek `outcome.auth || outcome.limit ? 0 : recordFailure` w `summariseOne`, test `agent.test.ts` „overloaded (529) is retried once and the reason names 529” (529 → `retry`, więc liczone), `eligible` `NOT EXISTS (… digest_items …)` (claim raz);
  - SE-1: `runSend` zwraca 0 po `sent` niezależnie od `unsentOlder`; `restoreSendStarted(week, previous)` przywraca `null` po pewnej porażce;
  - RT-2: brak `try` w pętli `for (const video of waiting)` w `runSummarise`;
  - TR-1/SU-1/SU-2 fixed: odczyt `RANK`, `RATE_LIMITED`, gałęzi `m.is_error` i callbacku `stderr`.
- **Nieudowodnione (tylko statycznie):**
  - jak szybko RT-1 wyczerpuje kolejkę na prawdziwej bazie serwera (follow-up S-08 #2: liczba `exhausted` tam nieobserwowana);
  - zachowanie prawdziwego serwera SMTP (kody przy blokadzie portu na VPS, bounce, spam) — tylko fałszywy `smtp-server` w testach; żadna wysyłka produkcyjna nie była aktywna;
  - czy SDK/CLI emituje 529 jako wynik `is_error` czy wyjątek procesu — z typów i testów, nie z przebiegu;
  - żaden przebieg na `data/` ani na serwerze (zakaz kontraktu).
- **Sweep `src/core` (bez testów):** 12× gołe `catch {` (nowe: `run-send.ts` restore, `run-transcripts.ts` record, `db/digests.ts` `validate` — to ostatnie poprawne, zwraca powód), 4× `.catch(() => …)` (bez zmian), 6× `err instanceof Error ? err.message : String(err)` w ścieżkach błędów komend (DG-3), `process.on` przez `installFatalHandlers`.
- **Dowód w runtime:** nieuruchomiony (`--runtime` niepodane). Brak harnessu sond i worktree.

## Autonomous decisions

- **Obszary:** wzięte z argumentów (S-05, S-08, S-06), bez pytania (`area_source: arguments`). Odrzucono rotację z dokumentów bazowych. Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4):** nieuruchomiony; tryb statyczny zgodnie z poleceniem. Odrzucono `--runtime`: polecenie go wyklucza, a kontrakt zabrania `data/` i prawdziwego SMTP. Zmieniłoby to: `--runtime` z izolowanym worktree, tymczasowym `AI_DIGEST_ROOT` i fałszywym `smtp-server` (np. pewna porażka w tygodniu W, potem `send` w W+1 dla SE-1; seria 529 dla RT-1).
- **Fan-out (Krok 3):** pominięty, jak w poprzednim audycie. Powód: ~2 100 linii trzech obszarów przeczytane w całości; infrastruktura (`cli.ts`, `Dockerfile`, `ad-ops-root`) zmieniła się tylko o `installFatalHandlers`. Odrzucono czterech równoległych audytorów jako koszt bez nowych źródeł. Zmieniłoby to: obszar z nowym kodem infrastruktury albo > ~3 000 linii.
- **Ważność:** 0 CRITICAL. SE-1 i PL-1 high (critical po S-07): dziś nic nie wysyła z harmonogramu, więc nie ma realnej niewidocznej utraty. RT-1 high, nie critical: każdy run kończy się kodem 1, awaria jest widoczna, mylący jest tylko jej trwały skutek. Zmieniłoby to: włączenie S-07 bez SE-1 (wtedy SE-1 critical) albo obserwacja na serwerze filmów `exhausted` przez blokadę (RT-1 critical).
- **Ustalenia znane z follow-upów:** oznaczone w tabelach jako znane (S-06 #3, S-08 #1/#3/#4/#5) zamiast liczone jako nowe; SE-1 podniesiony do high mimo istniejącego follow-upu, bo follow-up nie wspomina kodu 0.
- **Krok 7 (kolejne kroki):** zastąpiony opisem PR; poprawki nie są robione w tym runie (kontrakt: „Audit findings are not fixed per run”).

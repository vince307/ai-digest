---
type: observability-audit
date: 2026-11-09 23:26
mode: audit
commit: 67d2ae6
branch: docs/observability-audit-2026-11-09-f02-f03
dirty_tree: false
areas: [gated-server-deploy, transcript-home-proxy]
area_source: arguments
runtime_proof: not-run
error_tracker: none (exit codes, stdout/stderr, GitHub Actions run status + failure e-mail, syslog `logger -t ad-ops|ad-deploy`)
previous_report: context/audits/observability/2026-11-07_2250-add-source.md
findings: { critical: 1, high: 14, medium: 12, low: 11 }
---

# Audyt obserwowalności — gated-server-deploy, transcript-home-proxy (2026-11-09)

Obszary (z argumentów), zamknięcie runu `2026-11-09-f02-f03`:

- **F-02:** scalona zmiana trafia na serwer tylko po zielonym `ci-local`. Obejmuje workflow `Deploy` (`.github/workflows/deploy.yml`), `deploy/ops/ad-deploy` / `ad-deploy-root` i `scripts/prod-verify.sh`. PR #19.
- **F-03:** pobieranie transkryptów z serwera przez pośrednika domowego. Obejmuje silnik (`src/core/transcripts`, `run-probe-transcripts`), `ad-ops-root probe-transcripts` z plikiem proxy i `scripts/image-smoke.sh`. PR #20.

Tryb statyczny, bez `--runtime`. Serwer i workflowy nie były dotykane.

## 1. TL;DR

- **Brak sygnału „main wyprzedza produkcję” (jedyny CRITICAL).** Wdrożenie startuje tylko wtedy, gdy ktoś ręcznie wyśle status `ci-local` `success` na dokładną głowę `main`. W każdym z poniższych przypadków nie ma czerwonego przebiegu, maila ani logu, a nic nie porównuje głowy `main` z `APP_TAG`:
  - zapomniany `ci-local`,
  - `ci-local` z kodem 3 (`LEFT PENDING`),
  - czerwony `ci-local` na głowie,
  - głowa przesunięta przed zakończeniem przebiegu.
- **„Skipped” ma trzy znaczenia i wszystkie wyglądają tak samo.** Bramka `DEPLOY_ENABLED` wyłączona albo z literówką, szum statusów, prawdziwy kandydat wyprzedzony przez nowszy commit. Każda z tych decyzji siedzi w `if:` na poziomie zadania i nie zostawia śladu.
- **Przyczyny giną na granicach:**
  - `docker login/pull/smoke >/dev/null 2>&1` plus stały napis `die` w `ad-deploy-root`;
  - `gh api … || rel=""` w `deploy.yml`;
  - limit 200 znaków w `sanitizeDetail`, dopasowanie regexem bez pokazania dopasowanej linii (`fallback.ts`);
  - `cli.ts` wypisuje sam `message`.
  
  Pierwszy prawdziwy deploy i pierwsza sonda przez Pi (oba to kroki `[human]`) trafią właśnie na te ścieżki.
- **Konfiguracja udaje dowód:**
  - `proxy=set` / `proxy_file=set` mówią o zamiarze, nie o trasie ruchu;
  - `Verify` i `prod-verify.sh` czytają `deploy.env`, który deploy zapisał sekundę wcześniej, więc dowodzą zapisu pliku, a nie tego, co działa.
- **Ryzyka na przyszłość (high dziś, krytyczne po S-03/S-07):**
  - plik pośrednika dostaje wyłącznie kontener sondy, więc przyszły cronowy pipeline transkryptów wyjdzie bezpośrednio z zablokowanego IP bez żadnego sygnału;
  - nie ma kontroli zdrowia Pi;
  - wyjście `docker run --rm` z serwera nie jest nigdzie zapisywane;
  - nie ma żadnego alertu.
- **Fałszywa zieleń bramki CI.** `scripts/ci-local/gate.sh:19` `next typegen && tsc` pod `set -e`: gdy `typegen` padnie, `tsc` się nie wykona, a skrypt idzie dalej. Sprawdzone ręcznie: `set -euo pipefail; false && echo; echo continued` daje kod 0.

## 2. Model przechwytywania

- **Środowisko.** Silnik to jednorazowy proces CLI w obrazie Docker:
  - `Dockerfile:31` `ENTRYPOINT tsx src/core/cli.ts`, Node 22.22.3 (`Dockerfile:3,12`);
  - uruchamiany ręcznie albo przez `ssh ad-ops` (`deploy/ops/ad-ops-root`);
  - harmonogramu nie ma (S-07 `proposed`);
  - wdrożenie to workflow GitHub Actions `Deploy` oraz wymuszona komenda `ad-deploy` → `sudo ad-deploy-root`.
- **Tracker błędów:** brak. Nie ma Sentry, OTel ani biblioteki logującej w `package.json` (sweep audytora infrastruktury).
- **Granice przechwytywania.** Sygnałem jest kod wyjścia plus stdout/stderr:
  - `src/core/cli.ts:26-35`: handler odrzucenia wypisuje tylko `err.message`, kod 2. Nie ma `process.on('uncaughtException'|'unhandledRejection')`.
  - `run-probe-transcripts.ts:60-71` `guarded` zamienia wyjątek mechanizmu w wiersz `result=error`. Kody wyjścia sondy to 0/1/2, a `ad-ops-root` mapuje je na 0/1/3 (`cmd_probe_transcripts`, `ad-ops-root:256-273`).
- **Actions.** Adnotacje `::error::`/`::notice::`. Domyślnie GitHub wysyła maila wyzwalającemu tylko przy przebiegu **failed**; przy `on: status` wyzwalającym jest ten, kto wysłał status, czyli maintainer przez `scripts/ci-local.sh`. Przebiegi skipped, cancelled i nieistniejące nie dają żadnego sygnału.
- **Logi serwera.** `logger -t ad-ops|ad-deploy` (`ad-ops-root:56-62`, `ad-deploy-root:53-59`) zapisuje tylko komendę i `result exit=N`, bez powodu, z `|| true`. Wyjście kontenerów z `--rm` nie jest zapisywane. Sonda kasuje `OUT_COPY` w `cleanup`. Katalogu `logs/` nikt nie zapisuje. Nikt nie ma alertów na journald.
- **Czyszczenie danych:**
  - `sanitizeDetail` (`src/core/transcripts/types.ts:17-22`) maskuje `user:pass@`, spłaszcza tekst i tnie go do 200 znaków;
  - `ad-ops-root` `read_proxy_file` nigdy nie wypisuje wartości pliku, tylko `none|set|invalid`;
  - klucz API wycinany przez `redact`/message-only w `youtube/client.ts:116-118`.
- **Tożsamość wdrożenia:**
  - obraz `ghcr.io/vince307/ai-digest:<40-hex sha>` z etykietą `org.opencontainers.image.revision` (`deploy.yml:120`), sprawdzaną w `ad-deploy-root:186-191`;
  - `APP_TAG` i `PREV_TAG` w `/opt/ai-digest/deploy.env`;
  - sha nie istnieje w procesie silnika ani w jego wyjściu (brak `APP_SHA` w `Dockerfile`);
  - przed sondą `app_tag=` wypisuje tylko `ad-ops-root`.

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Wynik | Logi | Sygnał dla człowieka | Werdykt |
|---|---|---|---|---|
| Merge do `main` bez ręcznego `ci-local` / `ci-local` exit 3 / czerwony na głowie | brak przebiegu albo skipped | brak | nic; serwer zostaje na starym sha | niewidoczne (D-1) |
| `DEPLOY_ENABLED` usunięty albo z literówką (`True`) | skipped, jak szum | brak | nic | niewidoczne do ręcznego `prod-verify` (D-2) |
| Status dla starszego sha (głowa się przesunęła) | skipped przez `if:` zadania, bez notice | brak | nic | ciche (D-3) |
| GHCR odrzuca token zadania (login/pull na serwerze) | failed, `registry login failed` | journald `result exit=1` | mail o failed run | widoczne, niediagnozowalne (D-4) |
| Smoke na serwerze pada z innego powodu niż sqlite (125, OOM, arch) | failed, „better-sqlite3 does not load” | `exit=1` | mail | zła kategoria (D-5) |
| Rollback w kolejce wyparty przez nowszy run z grupy `deploy` | cancelled | brak | brak maila | ciche (D-10) |
| Pi wyłączone / tinyproxy padł | — (nikt nie uruchamia sondy) | — | nic do ręcznej sondy | niewidoczne dziś bez skutków; krytyczne po S-07 (T-2) |
| Tinyproxy 403 (Allow/NAT), 407, 5xx | sonda exit 1, `fetch failed: Request was cancelled.` | `exit=1` | wiersze sondy | jeden napis dla trzech przyczyn (T-4) |
| Node ignoruje `NODE_USE_ENV_PROXY` | `proxy=set`, wiersze `blocked` | `exit=1` | błędny wniosek z runbooka: „IP domowe też zablokowane” | zła kategoria (T-3) |
| yt-dlp: zablokowany bez linii `ERROR:` | `detail="blocked by YouTube"` | — | wiersz bez dowodu (4× w § 12) | niediagnozowalne (T-5) |
| `typegen` pada w bramce CI | `ci-local` zielony, `tsc` pominięty | `.ci-local/<sha>/` | zielony status, deploy dopuszczony | fałszywa zieleń (P-1) |

## 4. Systemowe przyczyny źródłowe

1. **Brak zewnętrznej obserwacji stanu produkcji.** Wszystkie sygnały opisują pojedyncze wywołanie: kod wyjścia, przebieg Actions. Żaden nie porównuje stanu oczekiwanego (głowa `main`, pośrednik działa, sha w procesie) z faktycznym. Wynika to z rozsądnego założenia „maintainer uruchamia wszystko sam”. Wyjaśnia D-1, D-2, D-3, D-7, T-2 i P-6.
2. **Decyzje bez śladu.** Bramki są w `if:` na poziomie zadania, klasyfikacje w regexach, którym nie towarzyszy pokazanie dopasowanej linii, a „sukces” liczony jest bez dowodu pracy. Pominięty, anulowany albo zdegradowany wynik wygląda jak normalny. Wyjaśnia D-2, D-3, D-10, T-5, T-9 i P-5.
3. **Bezpieczeństwo sekretów przez wyrzucanie diagnozy.** Ochrona tokenu i adresu pośrednika jest zrobiona przez `>/dev/null 2>&1`, stałe napisy `die`, sam `message` i ucięcie do 200 znaków, zamiast przez celowane maskowanie. Same kody (`ECONNREFUSED`, `401/403`, `Errno 111`) nie zawierają sekretów. Wyjaśnia D-4, D-5, D-6, D-11, T-4, T-7, T-8, P-2 i P-3 (oraz AS-2 i AS-3 z poprzedniego audytu).
4. **Konfiguracja raportowana jako dowód.** `proxy=set`, `proxy_file=set` i `app_tag=` z pliku, który deploy właśnie zapisał. Wyjaśnia T-3, D-7 i D-8.
5. **Proxy i logi przypięte do jednej komendy.** Plik pośrednika trafia tylko do `cmd_probe_transcripts`. Wyjście z serwera ginie razem z `--rm`. Przyszłe S-03 i S-07 nie dziedziczą niczego. Wyjaśnia T-1, P-7 i P-8.

## 5. Ustalenia według obszaru

### F-02 `gated-server-deploy`

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| D-1 | `.github/workflows/deploy.yml:11-13,32`: `on: status`, `jobs.build.if`; `scripts/ci-local.sh` (status tylko na żądanie) | coverage-gap | **critical** | Po merge commit nie ma statusu, dopóki ktoś nie uruchomi `ci-local.sh <merge sha>`. Zapomniany run, exit 3 albo czerwony `ci-local` na głowie daje brak przebiegu albo skipped. Produkcja zostaje na starym sha, nie ma maila ani logu, a nic nie porównuje `main` z `APP_TAG`. Zostaje tak po włączeniu `DEPLOY_ENABLED`. | Kontrola dryfu (ręczna lub cykliczna): `gh api commits/main` kontra `ssh ad-ops status` `app_tag=`, czerwona, gdy różnica trwa dłużej niż N godzin. |
| D-2 | `deploy.yml:32,138` `vars.DEPLOY_ENABLED == 'true'` | config | high | Usunięta, przemianowana albo z literówką (`True`) zmienna daje prawdziwy kandydat „skipped”, identyczny z 2+ przebiegami szumu na każde `ci-local`. Bez kroku nie ma też notice. | Zawsze uruchamiane mini-zadanie: `::warning::deploy gate off for <sha>`, gdy zdarzenie jest kandydatem, a bramka nie jest `'true'`. |
| D-3 | `deploy.yml:32` (`github.event.sha == github.sha`), krok „Resolve commit SHA” `:76-82` | swallowed | high | Przy `status` `github.sha` to bieżąca głowa gałęzi domyślnej. Status starszego sha odpada w `if:` zadania bez `::notice::`; notice z `:79` łapie tylko wąski wyścig w trakcie zadania. Gdy nowa głowa nie dostanie `success`, produkcja zostaje w tyle, a przebiegi są zielone lub skipped. | Decyzja w kroku, który zawsze się wykonuje, z wpisem do summary („X wyprzedzony przez Y; Y bez ci-local success”). |
| D-4 | `deploy/ops/ad-deploy-root:176-179` `cmd_deploy` (login/pull `>/dev/null 2>&1`) | identity-lost | high | 401 i 403 (dostęp do pakietu), DNS lub egress, `manifest unknown`, pełny dysk VPS, limit: wszystko daje `registry login failed` / `pull … failed`. To dokładnie ścieżka znanego ryzyka „GHCR odrzuca token zadania”, a maintainer nie odróżni odmowy od awarii sieci. | Przechwycić stderr do zmiennej i dołączyć 1–3 ostatnie linie do `die` (token nie występuje w wyjściu dockera). |
| D-5 | `ad-deploy-root:105-116` `smoke` | flattened-response | high | Każda awaria `docker run` (125 z cgroup/`--memory`, tmpfs, exec format, OOM) jest raportowana jako „better-sqlite3 does not load”. Druga kontrola podaje `rc`, ale nie `$out`. | Zachować wyjście; w `die` podać rc i krótki ogon wyjścia. |
| D-6 | `ad-deploy-root:53-64,214` `audit`, `die`, trap `EXIT`; krok „Deploy” `deploy.yml:178-183` | logged-not-captured | high | Journald dostaje `result exit=1 deploy <sha>` bez względu na przyczynę (lock, login, pull, etykieta, smoke). Wszystkie błędy mają kod 1. Actions pokazuje samo „Process completed with exit code 1”, bez `::error::`. | `die` woła `audit "fail reason=…"`; osobne kody wyjścia; wywołanie ssh owinięte w `::error::ad-deploy exit <rc>: <ostatnia linia>`. |
| D-7 | krok „Verify” `deploy.yml:185-192`; `scripts/prod-verify.sh:23-27`; `ad-deploy-root:87-100` `cmd_status` | coverage-gap | high | `app_tag=` pochodzi z `deploy.env`, który `write_env` właśnie zapisał, a `image_present=yes` to `inspect` po tagu. Nic nie porównuje digestu ani etykiety z tym, co wypchnął `build`. Zielony Deploy plus `prod-verify` 0 znaczy „plik zapisany”, a nie „produkcja to uruchamia” (harmonogramu i tak jeszcze nie ma). | `status` podaje ID obrazu i etykietę revision; Verify porównuje digest z wyjściem `build`; § 13 nazywa to kontrolą tagu. |
| D-8 | `ad-deploy-root:173` (`if ! image_present`) + `deploy.yml:91-100` (sprawdzenie obrazu tylko przy dispatchu) | coverage-gap | medium | Ścieżka `status` zawsze buduje i wypycha `:<sha>`, nadpisując tag z `Image` lub § 6. Serwer, który ma już obraz o tej nazwie, nie pobiera nowego. Digest po smoke w CI i digest na serwerze mogą się różnić niewykrywalnie. | Wypychać tylko przy braku tagu także na ścieżce `status`, albo przekazywać digest. |
| D-9 | `ad-deploy-root:142-158` `prune` (`2>/dev/null`, `\|\| true`) | swallowed | medium | Nieudane sprzątanie nie zostawia śladu. Obrazy rosną na VPS współdzielonym z CoiledSpring, a w końcu „pull … failed” bez słowa o dysku. | `note: prune failed: …` z licznikiem; linia `df` w `status`. |
| D-10 | `deploy.yml:23-25` `concurrency` (grupa `deploy`, `cancel-in-progress: false`) | swallowed | medium | GitHub trzyma jeden oczekujący przebieg na grupę. Rollback w kolejce może zostać zastąpiony przebiegiem głowy (lub odwrotnie). Przebieg cancelled nie wysyła maila, a produkcja kończy na innym sha, niż zamierzał maintainer. | Osobna grupa dla dispatchu; po każdym rollbacku zawsze `prod-verify`. |
| D-11 | krok „Resolve commit SHA” `deploy.yml:62,68` (`\|\| rel=""`, `\|\| state=""`) | flattened-response | medium | Błąd tokenu, limitu albo 5xx API zamienia się w „not a commit of main” / „ci-local is not success (state: none)”. Awaryjny rollback dostaje mylący powód. | Osobna gałąź `::error::GitHub API failed: <stderr>`. |
| D-12 | `deploy.yml:77` (tip lookup) | missing-context | low | Błąd `gh api commits/main` daje czerwony krok bez `::error::`. Pusta, ale udana odpowiedź skończy się „not tip” i zieloną notką. | `\|\| { echo "::error::cannot read main tip"; exit 1; }`; pusty `tip` traktować jako błąd. |
| D-13 | zadanie `deploy` `deploy.yml:145-175` | config | low | Brakujący `DEPLOY_HOST`/`DEPLOY_SSH_KEY`/`DEPLOY_KNOWN_HOSTS` wychodzi dopiero jako błąd ssh, już po dołączeniu do tailnetu i po wypchnięciu obrazu. | Krok preflight z nazwanym `::error::` dla każdego pustego sekretu. |
| D-14 | `ad-deploy-root:170-171` `flock -n` | missing-context | low | Sesja ssh po timeoucie zadania trzyma lock, a następny deploy dostaje „another deploy is running” bez wskazówki. | Zapisać PID, sha i czas startu w lock-file i wypisać je przy odmowie. |

### F-03 `transcript-home-proxy`

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| T-1 | `deploy/ops/ad-ops-root:212-254` `cmd_probe_transcripts` (jedyne miejsce `--env-file` z proxy) | config (forward) | high (critical po S-03/S-07) | Plik pośrednika dostaje tylko kontener sondy; `ad-deploy-root` i przyszły cron go nie czytają. Pipeline S-03 z crona wyjdzie z IP serwera (8/8 `blocked`), każdy film da `blocked`, a nic nie powie, że pominięto pośrednika. Digest przyjdzie bez transkryptów. | Wspólny helper „plik proxy → env-file” dla każdego uruchomienia silnika; każde uruchomienie wypisuje `proxy=`. Błąd, gdy plik ma `set`, a środowisko nie. |
| T-2 | `ad-ops-root:194-207` `cmd_status`; trap audytu `:289` | coverage-gap | high (critical po S-07) | `status` sprawdza tylko poprawność pliku, nie osiągalność Pi i tinyproxy. Audyt zapisuje tylko `exit=`. Pi wyłączone we wtorek wychodzi dopiero przy ręcznej sondzie. | Tani test w `status` i przed każdym zaplanowanym uruchomieniem: TCP plus jeden CONNECT `www.youtube.com:443`. Linie `summary` przez `logger`. |
| T-3 | `src/core/run-probe-transcripts.ts:15-23` `proxyReportFromEnv` | identity-lost | high | `set` dla dowolnej zmiennej (także samego `HTTP_PROXY`, którego Node nie używa dla https); `NO_PROXY` ignorowane. Gdy Node pominie przełącznik, ruch idzie wprost, a wiersze `blocked` przy `proxy=set` runbook (`deploy/README.md` § 14 krok 6) każe czytać jako „adres domowy też zablokowany”, czyli błędny wniosek prowadzący do płatnego pośrednika. | Dowód trasy per uruchomienie (licznik CONNECT, echo IP źródłowego przez pośrednika): `egress=proxy\|direct\|unknown`. |
| T-4 | `src/core/transcripts/primary.ts:121-130` `errorDetail`; runbook § 14 krok 6 | flattened-response | high | Undici odrzuca każdą odpowiedź CONNECT spoza 2xx przyczyną `Request was cancelled.` bez kodu (asercja w `scripts/image-smoke.sh:108`). Tinyproxy 403 (Allow/NAT), 407 (złe poświadczenia) i 5xx (Pi bez internetu) dają ten sam wiersz. Runbook odsyła do kroku 3 (test TCP), który w każdym z tych przypadków przechodzi. | Prefiks `proxy:` i cały łańcuch `cause` (name/code/message); opcjonalny jawny CONNECT z linią statusu; runbook rozróżnia 403/407/5xx. |
| T-5 | `src/core/transcripts/fallback.ts:95-101` `probeFallback` (`BLOCKED.test` na całym wyjściu, `lastErrorLine ?? "blocked by YouTube"`) | missing-context | high | W § 12 jest 4× `detail="blocked by YouTube"` (sprawdzone, `deploy/README.md:240,250,252`): dopasowana linia nie została pokazana. To samo zadziała przy niezwiązanym `WARNING: … HTTP Error 403` obok innego błędu, więc bug dostanie etykietę `blocked`. | Raportować dopasowaną linię; klasyfikować najpierw po liniach `ERROR:`. |
| T-6 | `primary.ts:16` `BLOCK_REASON`, `:85-87` `classify`; `fallback.ts:25` `BLOCKED` | flattened-response | medium | „Sign in to confirm your age” (film z ograniczeniem wieku) i 403 na dowolnej ścieżce dostają etykietę `blocked`. W S-03 jeden taki film będzie wyglądał na zablokowane IP pośrednika. | Dopasowywać tylko `not a bot`; ograniczenie wieku jako osobna klasa; 403 tylko na ścieżkach player/watch. |
| T-7 | `primary.ts:116` `classify` (gałąź `timedOut`) | identity-lost | medium | Pi zablokowane przez ACL albo `Listen` daje stały napis `timeout: request exceeded…`, bez ścieżki i przyczyny. Wiersz yt-dlp z tego samego przebiegu mówi `Unable to connect to proxy … timed out`. | `timeout on <path>` plus `errorDetail(err)`. |
| T-8 | `src/core/transcripts/types.ts:21` `sanitizeDetail` (limit 200), użyte w `fallback.ts:116` i `run-probe-transcripts.ts:56` | identity-lost | medium | Typowy błąd TCP yt-dlp do pośrednika ma około 240 znaków, a `[Errno 111]` zaczyna się koło 211. Znak (`ECONNREFUSED` czyli Pi wyłączone, `ETIMEDOUT` czyli ACL, `EHOSTUNREACH` czyli trasa) zostaje ucięty, a host:port, czyli znane ryzyko, zostaje. Zmierzone na syntetycznym napisie, nie na prawdziwym wyjściu. | Celowo wyciągać ogon `[Errno N] …` / `Tunnel connection failed: …`; ucinać ze środka. |
| T-9 | `primary.ts:151-156` `innertubeFailure` | logged-not-captured | medium | InnerTube `LOGIN_REQUIRED` z działającym fallbackiem strony watch daje `result=ok` z detalem w wierszu. Podsumowanie liczy to jako `ok`, exit 0. Pierwszy znak, że IP domowe jest oflagowane, ginie w zielonym przebiegu. | `degraded=` w linii `summary`. |
| T-10 | `primary.ts:69-71` `observingFetch` (`catch {}`) | swallowed | low | Strona błędu HTML od pośrednika zamiast JSON znika z obserwacji; `classify` spada do ogólnego `errorDetail`. | `obs.parseError = path + err.name`. |
| T-11 | `run-probe-transcripts.ts:60-71` `guarded` | identity-lost | low | Bug wewnętrzny wychodzi jako `result=error` z samym `message`, bez `name`, `cause` i stacka, i wygląda jak błąd sieci. | Format `name: message (cause.code)`, wiersz oznaczony `internal`. |
| T-12 | `fallback.ts:121` `rm(dir).catch(() => undefined)`; `ad-ops-root:254` `\| tee` pod `pipefail` | swallowed | low | Nieudane sprzątanie tmp nie zostawia śladu (dziś nieszkodliwe przy `--rm`). Błąd `tee` (pełny `/opt`) daje „container exited 1 without a complete summary”, czyli złą przyczynę. | `rm` → stderr; `PIPESTATUS` do rozróżnienia docker od tee. |
| T-13 | `ad-ops-root:194-207` `cmd_status` | missing-context | low | `proxy_file=invalid` bez powodu; powód pokazuje dopiero sonda. | Dodać `proxy_reason=` (stałe napisy, bezpieczne). |

### Platforma / infrastruktura

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| P-1 | `scripts/ci-local/gate.sh:19` (`next typegen && tsc` pod `set -e`) | missing-throw | high | Gdy `typegen` padnie, `tsc` się nie wykona, a `set -e` nie działa na niekońcowym członie `&&` (sprawdzone ręcznie). Jeśli lint, Vitest i build przejdą, `ci-local` jest zielony bez sprawdzenia typów. To jedyna bramka F-02, więc Deploy zostaje dopuszczony. Łagodzi to częściowo `next build`, który sam sprawdza typy. | Dwie osobne linie albo `{ a && b; } \|\| exit 1`. |
| P-2 | `src/core/youtube/client.ts:116-118` `createYouTubeClient` → `get`; `src/core/blogs/feed-check.ts:17-19` | identity-lost | medium | `fetch failed` bez `cause.code`: DNS, reset i timeout są nierozróżnialne, także w cronowym `fetch`. Poprzednie AS-3 i AS-1 nadal otwarte. | Dołączyć `cause.code` jak w `primary.ts` `errorDetail`. |
| P-3 | `src/core/cli.ts:26-35` `main` (handler odrzucenia) | identity-lost | medium | Nieoczekiwany wyjątek daje sam `message`, kod 2. Poprzednie AS-2 nadal otwarte (follow-up #6). | `name` + `message` + `cause.code` zawsze; stack za flagą, po maskowaniu. |
| P-4 | `src/core/cli.ts` (brak `process.on`) | coverage-gap | low | Błąd poza łańcuchem obietnic kończy się kodem 1, który w kontrakcie znaczy „kanał padł” / „para nie ok”. | Globalne handlery: wypisać i wyjść z kodem 2. |
| P-5 | `src/core/run-fetch.ts:62-71` `runFetch` | missing-throw | medium | 0 kanałów („0/0 channels ok”) albo kanał `truncated` dają exit 0. | Exit 2 przy `total === 0`; `truncated` liczone. |
| P-6 | `Dockerfile:22-24` (brak `APP_SHA`) | identity-lost | medium | Linii z `fetch` czy sondy nie da się przypiąć do obrazu. | Build-arg `APP_SHA` → ENV; pierwsza linia `ai-digest <sha> <cmd>`. |
| P-7 | `deploy/README.md:148-151` (`docker run --rm … fetch`) | logged-not-captured | high (forward S-07) | Wyjście uruchomień na serwerze nigdzie nie zostaje. | S-07: unit systemd → journald z `-t`, retencja. |
| P-8 | cały stos | coverage-gap | high (forward S-07) | Żadna awaria nie wywołuje alertu. | `OnFailure=` (mail/ntfy) przy niezerowym kodzie; dead-man ping. |
| P-9 | `scripts/ci-local.sh:192` (`gh … \|\| true`) | flattened-response | low | Błąd autoryzacji `gh` czytany jako „GitHub does not know $sha: push it first”, exit 2 zamiast 3. | Rozróżnić błąd gh, exit 3. |
| P-10 | `src/core/youtube/channel-cache.ts:25-28` | swallowed | low | Przyczyna uszkodzenia cache ginie (poprzednie AS-8). | Dołączyć błąd do ostrzeżenia. |
| P-11 | `ad-ops-root:60`, `ad-ops:17`, `ad-deploy-root:57` (`logger … \|\| true`) | swallowed | low | Linia audytu może zniknąć po cichu. | Fallback na stderr. |

## 6. Rekomendowana kolejność poprawek

1. **P-1: jedna linia w `gate.sh`.** Przywraca pełną bramkę, od której zależy cały F-02. Najmniejszy koszt, zamyka fałszywą zieleń.
2. **Kontrola dryfu `main` ↔ `APP_TAG`.** Zamyka D-1, łagodzi D-2, D-3 i D-10. Może to być skrypt `scripts/prod-drift.sh`, używający `prod-common.sh` i `gh api commits/main`, uruchamiany ręcznie po merge i docelowo w S-07. Ograniczenie: tylko `ssh ad-ops`, bez nowego sekretu.
3. **Przyczyny w `ad-deploy-root` (D-4, D-5, D-6).** Stderr dockera w `die`, `audit "fail reason=…"`, `::error::` w kroku Deploy. Trzeba to zrobić **przed** pierwszym prawdziwym deployem (`[human]` krok 6 w § 13), bo znane ryzyko „GHCR odrzuca token” trafi właśnie tu. Ograniczenie: token nie pojawia się w wyjściu dockera, ale filtr powinien maskować `ghs_…` na wszelki wypadek.
4. **Diagnoza pośrednika (T-4, T-5, T-7, T-8) plus poprawka runbooka § 14 krok 6 (T-3).** Też przed pierwszą sondą przez Pi. Ograniczenie: nie wypisywać host:port pośrednika; kody `Errno` i statusy CONNECT są bezpieczne.
5. **Zawsze wykonywany krok decyzji w `deploy.yml` (D-2, D-3, D-11, D-12, D-13).** Notice lub summary dla każdego kandydata, który nie został wdrożony.
6. **Przy S-03/S-07: wspólne środowisko pośrednika (T-1), kontrola zdrowia Pi (T-2), journald plus `OnFailure=` (P-7, P-8), `APP_SHA` (P-6).** To warunki wstępne harmonogramu, nie poprawki do dzisiejszego kodu.
7. **Reszta (D-7 do D-9, D-14, T-6, T-9 do T-13, P-2 do P-5, P-9 do P-11)** przy okazji dotykania tych plików.

## 7. Zmiany od ostatniego audytu

Poprzedni raport (`2026-11-07_2250-add-source.md`) dotyczył innego obszaru (add-source). Sprawdzone ponownie tylko wspólne miejsca:

| Poprzedni id | Status | Dowód |
|---|---|---|
| AS-2 | still open | `src/core/cli.ts:30-33` nadal `err.message`; ten sam handler obsługuje `probe-transcripts`. Follow-up #6 (impl-review F-03). |
| AS-3 | still open | `src/core/youtube/client.ts:116-118` nadal `err.message` bez `cause.code`. W F-03 wzorzec poprawki już istnieje (`primary.ts` `errorDetail`). |
| AS-8 | still open | `channel-cache.ts:25-28` bez zmiany przyczyny w ostrzeżeniu (P-10). |
| AS-1, AS-4–AS-7, AS-9, AS-10 | not re-checked | poza obszarami tego audytu |

## 8. Metoda i ograniczenia

- **Agenci.** Trzech równoległych audytorów tylko do odczytu: F-02, F-03 i infrastruktura. Model przechwytywania zbudowano ręcznie z odczytu `deploy.yml`, `ad-deploy`, `ad-deploy-root`, `ad-ops-root`, `prod-verify.sh`, `prod-common.sh`, `cli.ts`, `run-probe-transcripts.ts`, `primary.ts`, `fallback.ts` i runbooka § 13–14.
- **Sprawdzone ręcznie:**
  - P-1: odczyt `gate.sh:19` i `bash -c 'set -euo pipefail; false && echo x; echo continued'` → `continued`, kod 0;
  - T-4: asercja `fetch failed: Request was cancelled.` w `scripts/image-smoke.sh:107-108`;
  - T-5: 4× `detail="blocked by YouTube"` w `deploy/README.md` § 12;
  - T-8: długość syntetycznego błędu yt-dlp (243 znaki, `Errno` od 211), **nie** na prawdziwym wyjściu;
  - D-4, D-5: `ad-deploy-root:105-116,176-179` (`>/dev/null 2>&1` plus stały `die`);
  - D-3: semantyka `github.sha` dla `on: status` (głowa gałęzi domyślnej) według dokumentacji GitHub, nie zaobserwowana w przebiegu.
- **Zmiany ważności względem audytorów:**
  - D-2 obniżone z critical na high: wyłączenie bramki jest świadomą akcją maintainera, a pierwszy dispatch z § 13 krok 6 by to ujawnił;
  - T-1, T-2, P-7 i P-8 mają ważność high z adnotacją „critical po S-03/S-07”: dziś nie ma harmonogramu ani pipeline’u transkryptów, więc nie ma realnej awarii produkcyjnej, która byłaby niewidoczna.
- **Nieudowodnione (tylko statycznie):**
  - żadna ścieżka żywa. Deploy z włączoną bramką, odrzucenie tokenu przez GHCR, sonda przez Pi i reakcja undici na 403/407/5xx tinyproxy pochodzą z kodu i smoke'a z fałszywym pośrednikiem, nie z serwera;
  - czy GitHub wysyła maila przy przebiegu cancelled, i czy przy `on: status` mail trafia do autora statusu;
  - czy Node 22.22.3 w obrazie na serwerze honoruje `NODE_USE_ENV_PROXY` (smoke dowodzi tego tylko w CI);
  - retencja journald na VPS.
- **Sweep repo** (src, scripts, deploy; bez testów): 7× gołe `catch {`, 3× `.catch(() => …)`, 35× `|| true`, 40× wyciszenie `/dev/null` (23 w `ci-local`), 5× `console.error`, 9× `throw new Error`, żaden z `cause`.
- **Dowód w runtime:** nieuruchomiony (`--runtime` niepodane; zakaz kontaktu z serwerem i dispatchu). Brak harnessu sond i worktree.

## Autonomous decisions

- **Obszary:** wzięte z argumentów (F-02, F-03), bez pytania (`area_source: arguments`). Odrzucono propozycję rotacji z dokumentów bazowych. Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4):** nie uruchomiony; wybrano domyślny tryb statyczny. Odrzucono `--runtime`: wywołanie go nie podało, a kontrakt runu zabrania kontaktu z serwerem i dispatchu workflowów. Zmieniłoby to: `--runtime` z lokalnym harnessem (np. fałszywy tinyproxy zwracający 403/407/502 dla T-4/T-8), który da się zrobić w izolowanym worktree bez serwera.
- **Ważność D-2, T-1, T-2, P-7, P-8:** obniżona względem audytorów (uzasadnienie w § 8). Zmieniłoby to: włączenie harmonogramu S-07 albo pipeline'u S-03 bez tych poprawek. Wtedy T-1, T-2, P-7 i P-8 stają się critical.
- **Krok 7 (propozycja kolejnych kroków użytkownikowi):** zastąpiony raportem w PR. Kolejne kroki (`/10x-new` dla P-1 + D-1, `--verify` po poprawkach) zostają w § 6.

---
type: observability-audit
date: 2026-11-12 02:39
mode: audit
commit: fcada98
branch: docs/observability-audit-2026-11-11-audit-fixes-s09
dirty_tree: false
areas: [daily-alert-policy, blog-posts]
area_source: arguments
runtime_proof: not-run
error_tracker: none (exit codes → systemd OnFailure= → ai-digest-alert@ → notify-failure mail z dziennikiem; klasyfikator alertów w wrapperze; stempel last-daily-ok czytany przez piątkową kontrolę; journald)
previous_report: context/audits/observability/2026-11-11_2203-scheduled-daily-run-friday-send-check.md
findings: { critical: 0, high: 1, medium: 2, low: 3 }
---

# Audyt obserwowalności — polityka alertów dziennego runu i wpisy blogowe (2026-11-12)

Obszary (z argumentów), zamknięcie runu `2026-11-11-audit-fixes-s09` (fix `audit-fixes-batch`, PR #45; S-09 `blog-post-summaries`, PR #46; `main` = `fcada98`):

- **daily-alert-policy**: „scheduled daily run alert policy: check-mail SMTP readiness, single-item vs stopped-batch alerts, last-daily-ok stamp and Friday check liveness”. Kod: `deploy/systemd/ai-digest-run.sh` (`mode_daily`, `step`, `daily_alerts`, `add_reason`, `cleanup`, `mode_check`, `timer_line`, `stamp_line`, `mode_alert`), `deploy/systemd/ai-digest-daily.service` (`SuccessExitStatus=1`), `src/core/run-check-mail.ts` `runCheckMail`, `src/core/run-notify-failure.ts` (`INTRO`, `HEAD_LINES`, temat kontroli), `deploy/ops/ad-ops-root` `cmd_runs`.
- **blog-posts**: „blog posts collected from feeds, summarised and shown under Blogi in the weekly digest”. Kod: `src/core/run-fetch.ts` `runFetch`, `src/core/collect-blogs.ts` (`collectBlogs`, `collectFeed`, `safePostLink`, `postId`), `src/core/blogs/{http,feed,page,text}.ts`, `src/core/db/post-texts.ts`, `src/core/db/summaries.ts` (`waitingPosts`), `src/core/run-summarise.ts` (`POST_BATCH_CAP`, `kindOf`), `src/core/summarise/input.ts` `buildPostMessage`, `src/core/db/digests.ts` (`postCandidates`, `oldestHeld`), `src/core/digest/render.ts` `renderDigest` (sekcja „📝 Blogi”).

Tryb statyczny (polecenie kroku zamykającego i profil § 11). Nic nie było uruchamiane na `data/`, na serwerze ani przeciw prawdziwemu SMTP lub prawdziwym feedom.

## 1. TL;DR

- **Poprzedni audyt jest w większości zamknięty w kodzie.** OB-2 (kontrola bez żywotności), OB-3 (kod 1 = mail), OB-4 (mylący temat kontroli) i OB-5 (brak nagłówka `run:` w mailu) są naprawione przez `audit-fixes-batch`: `timer_line` i `stamp_line` mają progi, `daily_alerts` rozdziela pozycje od partii, `SuccessExitStatus=1`, `HEAD_LINES`, temat `alarm kontroli (exit N)`.
- **Nowa ślepa plamka wynika wprost z decyzji #16 (OB-6, high).** Jedno trwale martwe źródło (kanał YouTube albo feed bloga — np. przewidziany w follow-upie S-09 #6 `HTTP 403` z serwera) daje `fetch` kod 1 każdego dnia, klasyfikator nie podnosi alarmu, stempel `last-daily-ok` się odświeża, piątkowa kontrola przechodzi, a digest nie mówi, że twórca wypadł. Nic nie agreguje „to samo źródło pada N dni z rzędu”. Twórca znika z digestu bez śladu poza dziennikiem.
- **Feedy „zdrowe, ale puste” są niewidoczne (OB-8, medium).** Feed, który odpowiada 200, ale daje 0 wpisów (`<rss>` bez `<channel>`) albo same wpisy bez daty/linku (`skipped=`), jest `ok` na zawsze; licznik `skipped` żyje tylko w wierszu info feedu.
- **Przyczyna niepełnego tekstu wpisu jest zapisywana i nigdy nie drukowana (OB-7, medium).** `post_texts.detail` („page answered HTTP 403”, „no article found in page”, „page not tried (cap)”) trafia tylko do bazy; `fetch` drukuje sumy `incomplete=`/`page=`. Wyzwalacze follow-upów S-09 #4 i #11 („`detail` … w 2 kolejnych tygodniach”) są więc nieobserwowalne bez `sqlite3` na serwerze.
- **SMTP: wykrywane codziennie, nadal dostarczane tym samym kanałem (OB-1, changed).** `check-mail` łapie zepsuty SMTP każdego ranka, ale alarm idzie przez ten sam SMTP; świadomie poza zakresem (owner, follow-up #7 — kontrola spoza serwera).

## 2. Model przechwytywania

- **Środowisko.** Jednorazowe kontenery silnika uruchamiane przez root wrapper `/usr/local/sbin/ai-digest-run` (`deploy/systemd/ai-digest-run.sh`) z usług `Type=oneshot`; harmonogram żywy od 2026-11-11 (daily 05:00, piątek 06:00/07:30, check pt 09:15 Europe/Warsaw). `APP_TAG` czytany przy każdym starcie (`read_tag`), obraz przez `resolve_tag`.
- **Tracker błędów:** brak. Granica „do człowieka” to `OnFailure=ai-digest-alert@%n.service` (`ai-digest-{daily,friday,check}.service`) → `mode_alert` → `journalctl _SYSTEMD_INVOCATION_ID=…` → kontener `notify-failure` (`runNotifyFailure`: temat `AI Digest — błąd: <unit> (exit N)` / `AI Digest — alarm kontroli (exit N)`, wstęp `INTRO`, do 50 wierszy `run:` z obciętej głowy + ostatnie 500 linii, redakcja sekretów).
- **Klasyfikator dzienny (nowy).** `step` tee'uje wyjście kontenera do `$APP_DIR/.run-out.*`; `daily_alerts` dodaje powód przy: `check-mail` kod 1, dowolnym kroku z kodem ≥ 2 (także 124/137), `fetch` kod 1 z `0/N channels ok` lub `^blogs: 0/[1-9]… feeds ok`, `transcripts`/`summarise` kod 1 z `^stopped: ` lub `(record|count)=failed`, oraz pominiętym `transcripts` (zły plik pośrednika). `alert=yes` → kod ≥ 2 → `OnFailure=`; `alert=no` → stempel `last-daily-ok` (epoch, atomowy `mv`) i kod 0/1, a kod 1 to sukces jednostki (`SuccessExitStatus=1`). Nieplanowany kod wrappera mapuje pułapka `cleanup` na 3, więc nie udaje sukcesu.
- **Żywotność (nowa).** `mode_check` (tylko pt 09:15 i `Persistent=true`): `timer_line` daily/friday (`enabled`+`active`), `stamp_line` (≤ 48 h, właściciel root, jedna linia), potem `check-sent` (pt–nd) lub `check-sent --previous` (pn–czw: `late`/`missed`); każda porażka żywotności → kod ≥ 1 → alarm.
- **Poza granicą:** sam `ai-digest-alert@` (bez `OnFailure=`), timer kontroli, cały VPS i jego SMTP (#7, poza zakresem z decyzji ownera). Kod 1 dziennego runu (pojedyncze pozycje i pojedyncze źródła) z założenia nie dociera do człowieka.
- **Blogi.** `runFetch` → `collect` (YouTube) → `collectBlogs`: per feed `getBounded` (15 s, 5 MiB, UA projektu) → `parseFeed` (RSS/Atom/RDF, wyjątek `NOT_A_FEED`) → wpisy bez linku http(s) lub daty liczone jako `skipped` → tekst z feedu (`htmlToText`), przy niepełnym do 10 GET-ów stron na run (`PAGE_FETCH_CAP`, `fetchPostText` + Readability, porażka nigdy nie psuje feedu, przyczyna w `detail`) → transakcja `items` + `post_texts`. Porażka feedu: wiersz `<url>: failed: <powód>` (stderr) i `failed` w `blogs: X/N feeds ok, …`. `summarise`: najpierw filmy, potem ≤ 15 wpisów (`posts_deferred=`), te same reguły porażek (R, `ATTEMPT_LIMIT`, `counted=age`, `stopped:`). `build-digest`: `postCandidates` → sekcja „📝 Blogi” (wpisy wyczerpane: „— nie udało się streścić”; niepełny tekst: „· tylko fragment wpisu”), `held: … oldest=`.
- **Logi.** stdout+stderr kontenera → journald jednostki; zdalnie `ssh ad-ops runs` pokazuje stan trzech timerów i 30 ostatnich wierszy `^run: mode=…` (bez wierszy silnika).
- **Tożsamość wdrożenia.** `run: mode=… app_tag=<sha> start` w każdym przebiegu i mailu; obraz bez `APP_SHA` (PL-3, follow-up #4 audit-fixes-batch).

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Kod jednostki | Journald | Mail | Werdykt |
|---|---|---|---|---|
| SMTP: złe hasło / host nieosiągalny | daily 2 (`alert=yes reasons=check-mail`) | `check-mail: failed \| …` | alert przez ten sam SMTP — nie dochodzi; stempel nie odświeżony → pt 09:15 alarm — też przez SMTP | wykryte, niedostarczone (OB-1, decyzja #7) |
| Zmienne SMTP brak/niepoprawne | daily 2 (`check-mail-exit2`) | `check-mail: mail configuration missing or invalid: SMTP_…` | `notify-failure` kod 2, brak maila | jw. |
| Wszystkie kanały YouTube padają (klucz, quota) | 2 (`fetch-all-failed`) | `0/N channels ok` | 1× | dobre |
| Wszystkie feedy padają | 2 (`fetch-blogs-failed`) | `blogs: 0/N feeds ok` | 1× | dobre |
| **Jeden kanał / jeden feed pada trwale** (403 z serwera, zmieniony URL) | 1 = sukces | `<url>: failed: HTTP 403, transient` codziennie; `ssh ad-ops runs`: tylko `step=fetch exit=1` | brak; stempel świeży, check zielony, digest bez wzmianki | **niewidoczne (OB-6)** |
| Feed 200, ale 0 wpisów albo same `skipped` | 0 | `<url>: 0 new (0 accepted) … skipped=N` | brak | **niewidoczne (OB-8)** |
| Strona wpisu: 403 / brak artykułu / limit | 0 | tylko sumy `incomplete=`/`page=` | brak; digest: „· tylko fragment wpisu” bez przyczyny | przyczyna tylko w bazie (OB-7) |
| `summarise` 3 porażki z rzędu / limit / auth | 2 (`summarise-stopped` lub `-exit2`) | `stopped: …` | 1× | dobre |
| `transcripts` 3× `blocked` z rzędu | 2 (`transcripts-stopped`) | `stopped: 3 videos failed in a row …` | 1× | dobre |
| Zapis do bazy (porażka) w `summarise`/`transcripts` | 2 (`db-write`) | `record=failed` / `count=failed` | 1× | dobre |
| Zapis do bazy w `collectFeed` (jeden feed) | 1 = sukces | `<url>: failed: <błąd SQLite>` | brak | mieści się w OB-6 |
| Dzienny timer wyłączony | — | pt 09:15: `timer=ai-digest-daily.timer enabled=disabled` | 1× alarm kontroli | dobre (OB-2 fixed); opóźnienie do 6 dni (OB-10) |
| Dzienny run pada od soboty | 2/3 codziennie | `alert=yes` | codziennie 1× (jeśli SMTP żyje) | dobre |
| Wrapper: błąd `mktemp`/`mv` stempla | 3 (`cleanup`) | `stamp … failed` / `wrapper error (exit N)` | 1× | dobre |

## 4. Systemowe przyczyny źródłowe

1. **Kod 1 nie ma pamięci.** Decyzja #16 słusznie wycisza dzienne maile o pojedynczych pozycjach, ale klasyfikator ocenia każdy run osobno, a pozycje i źródła traktuje tak samo. Filmy i wpisy mają własny licznik prób (`ATTEMPT_LIMIT`) i w końcu lądują w digeście („⚠️ Bez transkryptu”, „nie udało się streścić”); źródła nie mają żadnego licznika ani miejsca w digeście. Wyjaśnia: OB-6, częściowo OB-8.
2. **„Zdrowy” znaczy „odpowiedział”, nie „dostarczył”.** `collectFeed` uznaje feed za `ok`, gdy odpowiedź parsuje się jako RSS/Atom/RDF, niezależnie od tego, ile wpisów przeszło. Brak progu „0 użytecznych wpisów” ani „ostatni nowy wpis N dni temu”. Wyjaśnia: OB-8.
3. **Diagnoza w bazie, nie w wyjściu.** S-09 zapisuje przyczynę niepełnego tekstu (`post_texts.detail`) tylko do bazy, a jedyne narzędzie zdalne (`ssh ad-ops runs`) widzi wiersze `run:`. Wyjaśnia: OB-7, część OB-6 (który feed — tylko w journald).
4. **Jeden kanał alarmowy na tym samym hoście** (bez zmian, decyzja ownera). Wyjaśnia: OB-1.

## 5. Ustalenia według obszaru

### daily-alert-policy

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-6 | `deploy/systemd/ai-digest-run.sh` `daily_alerts` (gałąź `fetch`: alarm tylko przy `0/N`), `mode_daily` (stempel przy `alert=no`); `src/core/run-fetch.ts` `runFetch` (`failed.length > 0 \|\| feedsFailed > 0` → 1); `src/core/collect-blogs.ts` `collectBlogs` (catch per feed); `src/core/digest/render.ts` `renderDigest` (brak sekcji o źródłach); `deploy/ops/ad-ops-root` `cmd_runs` (tylko `^run: mode=`) | logged-not-captured | high | Kanał zmienia handle albo feed zaczyna odpowiadać 403 z adresu VPS (follow-up S-09 #6 przewiduje to jako realne — egress serwera do hostów blogów nie był testowany). Codziennie `fetch` kod 1, `alert=no`, stempel świeży, kontrola zielona, digest wychodzi bez tego twórcy i bez słowa o tym. Właściciel zauważy dopiero, że „dawno nic od X”, i musi czytać journald, by znaleźć URL. | Pamięć źródeł: licznik kolejnych porażek per źródło (tabela lub plik w `root/`), alarm (`reasons=source-failing:<n>`) albo linia w digeście „⚠️ Źródła z błędami: X (od N dni)” po ≥ 3 dniach; w `ssh ad-ops runs` wiersz `run: mode=daily sources_failed=<n>`. Bez URL-i z sekretami (feedy ich nie mają; kanały — tylko id). |
| OB-10 | `deploy/systemd/ai-digest-check.timer` (tylko pt 09:15), `ai-digest-run.sh` `stamp_line` (48 h) | coverage-gap | low | Dzienny run, który przestaje startować (timer `active`, ale np. host wstrzymany, `docker` niedostępny przed startem jednostki bez stanu `failed`) w sobotę, jest zauważony dopiero w piątek 09:15 — po digeście z niepełnego tygodnia. Run, który startuje i pada, alarmuje codziennie, więc luka dotyczy tylko „nie startuje”. Sam timer kontroli nie jest pilnowany (#7, znane). | Zgodnie z decyzją #15 to wystarcza; tańsze wzmocnienie: `stamp_line` także na początku `mode_friday` (wiersz w journald i mailu piątku). |
| OB-11 | `ai-digest-run.sh` `daily_alerts` (regex `(^\|[^0-9])0/[0-9]+ channels ok`) | noise | low | Konfiguracja tylko z blogami (`0/0 channels ok`) i jeden padający feed: `fetch` kod 1 dopasowuje `0/0` i alarmuje `fetch-all-failed`, choć YouTube nie ma żadnego źródła. Dziś `sources.yaml` ma kanały, więc tylko ryzyko utajone; tekst follow-upu audit-fixes-batch #11 opisuje regex jako `^0/[1-9][0-9]*`, czyli inaczej niż kod. | `0/[1-9][0-9]* channels ok` (jak dla feedów) + test `0/0 channels ok`. |

### blog-posts

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-8 | `src/core/collect-blogs.ts` `collectFeed` (`report.skipped`, feed `ok` przy 0 wpisów); `src/core/blogs/feed.ts` `parseFeed` (`rss.channel ?? {}` → 0 wpisów bez wyjątku; `iso()` → `""` przy nieparsowalnej dacie) | swallowed | medium | Blog zmienia format daty (np. lokalny format, którego `Date.parse` nie zna) albo serwuje `<rss>` bez `<channel>`: każdy wpis `skipped` albo zero wpisów, feed liczony jako `ok` (`blogs: N/N feeds ok`), kod 0, żaden wiersz na poziomie ostrzeżenia. Blog wypada z digestu na stałe; jedyny ślad to `skipped=N` w wierszu info tego feedu w journald. | Wiersz ostrzeżenia (stderr) i licznik w `blogs:` (`empty=<n>`), gdy feed ma 0 wpisów lub wszystkie `skipped`; traktować jak porażkę źródła w mechanizmie OB-6. |
| OB-7 | `src/core/collect-blogs.ts` `collectFeed` (`texts.set(…, { detail })`); `src/core/db/post-texts.ts` (zapis `detail`); `src/core/run-fetch.ts` `runFetch` (tylko `incomplete=`/`page=`); `src/core/digest/render.ts` `PARTIAL` | identity-lost | medium | Strona wpisu odpowiada 403 albo Readability nie znajduje artykułu: wpis streszczony z fragmentu, w digeście „· tylko fragment wpisu”. Przyczyna (`page answered HTTP 403`, `no article found in page`, `page not tried (cap)`) jest tylko w `post_texts.detail`; journald jej nie ma, `ssh ad-ops` nie ma dostępu do bazy. Wyzwalacze follow-upów S-09 #4 i #11 nie mogą zadziałać. | Wiersz info per wpis niepełny: `post=<id> incomplete detail="<detail>"` (detail nie zawiera URL — `fetchPostText` już go wycina) albo rozbicie w `blogs:` (`page_failed=`, `cap=`). |
| OB-9 | `src/core/collect-blogs.ts` `collectFeed` (`text: feedText ?? ""` przy braku tekstu i nieudanej stronie); `src/core/db/summaries.ts` `waitingPosts` (bez progu długości); `src/core/summarise/input.ts` `buildPostMessage` | flattened-response | low | Wpis bez treści w feedzie i z nieudaną stroną ma pusty `<post>`; model dostaje tytuł, URL i „tylko fragment” i może wydać werdykt `watch`/`skim` z samego tytułu. Digest pokazuje go jako zwykły wpis z dopiskiem „tylko fragment wpisu”, bez sygnału, że tekstu nie było wcale. Koszt: jedno wywołanie modelu na pusty wpis. | Pusty tekst → bez wywołania modelu: sekcja „Blogi” jako link z „— brak tekstu wpisu” (jak „Bez transkryptu” dla filmów) i licznik w `summarise:`. |

### Platforma / infrastruktura

Bez nowych ustaleń. Sprawdzone pozytywnie: `cleanup` mapuje każdy nieplanowany kod na 3 (kod 1 wrappera nigdy nie udaje sukcesu przy `SuccessExitStatus=1`); `step` bierze `PIPESTATUS[0]`, a porażka `tee` → `die`; plik przechwytu tylko grepowany, nigdy wykonywany; sprzątanie `.run-out.*`/`.stamp.*` pod blokadą; `stamp_line` odrzuca dowiązania, obcego właściciela, wiele linii, datę z przyszłości; `notify-failure` zachowuje wiersze `run:` z odciętej głowy (`HEAD_LINES`). Blogi: `transportTags` i `fetchPostText` nie wpuszczają URL do komunikatów; porażka strony nigdy nie psuje feedu; `BodyTooLargeError` ma własny komunikat.

## 6. Rekomendowana kolejność poprawek

1. **OB-6 + OB-8 razem** — jedna „pamięć źródeł” (porażki i puste odpowiedzi per źródło, próg ≥ 3 dni) z wyjściem w digeście i w `ssh ad-ops runs`. Zamyka jedyną trwałą ślepotę głównej pętli wartości wprowadzoną przez decyzję #16, nie przywracając codziennych maili. Ograniczenie: decyzja ownera #16 (bez maila przy pojedynczych pozycjach) — linia w digeście jej nie narusza; alarm po N dniach wymaga zgody ownera.
2. **OB-7** — jeden wiersz na niepełny wpis; tanie, odblokowuje wyzwalacze follow-upów #4 i #11.
3. **OB-11** — jednoznakowa poprawka regexu z testem przy najbliższej edycji `daily_alerts`.
4. **OB-9** — przy najbliższej edycji `buildPostMessage` (wyzwalacz follow-upu S-09 #9).
5. **OB-1, OB-10** — tylko z kontrolą spoza serwera (#7), decyzja ownera.

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-11_2203-scheduled-daily-run-friday-send-check.md` (commit `e445f6a`). Obszary pokryte ponownie: dzienny run i piątkowa kontrola.

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-1 | **changed** (wykrywane, nadal niedostarczane) | `run-check-mail.ts` `runCheckMail` (`verify()`, bez wysyłki, kod 1/2); `ai-digest-run.sh` `mode_daily` `step check-mail` jako pierwszy krok, `daily_alerts` → `check-mail`/`check-mail-exit2`; brak stempla → piątkowa kontrola. Alarm nadal przez ten sam SMTP; kontrola spoza serwera poza zakresem (owner, follow-up #7). |
| OB-2 | **fixed** | `timer_line` zwraca ≠ 0 bez `enabled`+`active`; `stamp_line` (48 h); `mode_check` `live=1` → `WORST ≥ 1`. |
| OB-3 | **fixed** (z nową konsekwencją → OB-6) | `ai-digest-daily.service` `SuccessExitStatus=1`; `daily_alerts`; `mode_daily` `alert=yes` → `WORST ≥ 2`. |
| OB-4 | **fixed** | `run-notify-failure.ts`: temat `AI Digest — alarm kontroli (exit N)`, `INTRO` wymienia trzy przyczyny; `mode_check` pn–czw → `check-sent --previous` (`late`/`missed`) zamiast `weekday_gate`. |
| OB-5 | **fixed** | `run-notify-failure.ts` `HEAD_LINES` (do 50 wierszy `run: ` z odciętej głowy). |
| EF-5 | **fixed** | `run-summarise.ts`: `recordFailure` dla `aged` i `settle` w `try/catch` z wierszem `count=failed`, który klasyfikator czyta (`db-write`). |
| EF-1, SE-7, PL-3, DG-2 | not re-checked | poza obszarami; śledzone w follow-upach `audit-fixes-batch` (#2, #4, #9) i `blog-post-summaries` (#1). |

## 8. Metoda i ograniczenia

- **Agenci.** Brak fan-outu: kod obu obszarów to ~1 400 linii produkcyjnych (`ai-digest-run.sh` 526, `run-check-mail.ts` 49, `run-notify-failure.ts` 114, jednostki, `run-fetch.ts` 94, `collect-blogs.ts` 197, `blogs/*` 345, części `run-summarise.ts`, `render.ts`, diff `db/digests.ts`/`db/summaries.ts`), przeczytany w całości w jednej sesji; do tego follow-upy `context/archive/2026-11-11-audit-fixes-batch/` i `context/archive/2026-11-12-blog-post-summaries/` (by nie liczyć znanych jako nowe).
- **Sprawdzone ręcznie:**
  - OB-6: `daily_alerts` w gałęzi `fetch` dodaje powód tylko dla `0/N channels ok` i `^blogs: 0/[1-9]… feeds ok`; test `deploy/systemd/ai-digest-run.test.ts` („1/3 channels ok does not”, „1/3 … feeds ok do not”) potwierdza brak alarmu; `mode_daily` pisze stempel przy `alert=no`; `cmd_runs` filtruje `^run: mode=`; `renderDigest` nie ma sekcji o źródłach.
  - OB-7: `grep detail src/core` — `detail` posta ustawiany tylko w `collectFeed` i zapisywany przez `postTexts.insert`; żaden wiersz wyjścia go nie drukuje (jedyne drukowane `detail` są w `run-transcripts.ts`).
  - OB-8: `parseFeed` `(rss.channel ?? {})` → `[]`; `collectFeed` zwraca `status: "ok"` niezależnie od `rows.length`.
  - OB-11: regex w `daily_alerts` przepuszcza `0/0`; test „0/0 feeds ok” istnieje tylko dla feedów.
- **Nieudowodnione (tylko statycznie):** egress serwera do hostów blogów (follow-up S-09 #6) i to, czy którykolwiek feed już pada z VPS; zachowanie `check-mail` przeciw prawdziwemu SMTP serwera (stan „SMTP nieaktywne” z poprzednich runów — jeśli nadal, każdy dzienny run kończy się `alert=yes` i nikt tego nie dostaje); pierwszy prawdziwy stempel `last-daily-ok` i piątkowa kontrola na serwerze (wymaga reinstalacji wrappera/jednostek z `[human]` audit-fixes-batch — run jej nie wykonuje); dostawa maila alarmu; zachowanie `SuccessExitStatus=1` + `OnFailure=` w systemd serwera; jakość streszczeń wpisów z pustym tekstem (OB-9).
- **Sweep obszarów:** każde `|| true` i `catch` w nowym kodzie: `docker rm -f` (sprzątanie), `systemctl is-*` (wynik i tak oceniany w `timer_line`), `journalctl || true` w alercie (pusty dziennik ma własny tekst), `reader.cancel().catch` (sprzątanie strumienia), `htmlToText` catch → `null` (wpis niepełny, przyczyna w `detail` → OB-7), `extractPageText` catch → `page parse failed` (OB-7), `safePostLink` catch → `null` (`skipped` → OB-8). Żadne inne nie połyka jedynego sygnału.
- **Dowód w runtime:** nieuruchomiony; brak harnessu sond.

## Autonomous decisions

- **Obszary:** wzięte z argumentów polecenia kroku zamykającego (`area_source: arguments`), bez AskUserQuestion i bez rotacji z dokumentów bazowych. Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4):** nieuruchomiony; tryb statyczny zgodnie z poleceniem i profilem (§ 11). Odrzucono `--runtime`. Zmieniłoby to: `--runtime` — np. `AI_DIGEST_RUN_DRY_RUN=1` z wyjściem `fetch` „1/3 feeds ok” przez 7 dni i stub feedu z `<rss>` bez `<channel>`, by pokazać OB-6/OB-8 bez serwera.
- **Fan-out (Krok 3):** pominięty — ~1 400 linii kodu obu obszarów przeczytane w całości, jeden łańcuch przechwytywania (wrapper → systemd → alert), tak jak w poprzednim audycie. Zmieniłoby to: kod > ~3 000 linii albo wiele niezależnych granic.
- **Ważność:** 0 CRITICAL. OB-6 high, nie critical: digest nadal wychodzi, traci jedno źródło, a właściciel jest jedynym odbiorcą i czyta digest co tydzień; wyciszenie kodu 1 to świadoma decyzja #16. Zmieniłoby to: kilka źródeł padających jednocześnie bez `0/N` albo odbiorca inny niż właściciel (→ critical).
- **Znane z follow-upów:** S-09 #4, #6, #11 i #7 (kontrola spoza serwera) nie liczone jako nowe; OB-6 i OB-7 nazywają nowy aspekt (brak agregacji porażek źródeł; `detail` niedrukowany, więc wyzwalacze #4/#11 nieobserwowalne).
- **Krok 7 (kolejne kroki):** zastąpiony opisem PR; poprawki nie są robione w tym runie (ustalenia audytu zbierane do okresowego slice'a poprawek).

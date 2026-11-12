---
type: observability-audit
date: 2026-11-12 13:17
mode: audit
commit: 7356ece
branch: docs/observability-audit-2026-11-12-source-health-fixes
dirty_tree: false
areas: [source-health, blog-collection, daily-alert-wrapper]
area_source: arguments
runtime_proof: not-run
error_tracker: none (exit codes → systemd OnFailure= → ai-digest-alert@ → notify-failure mail z dziennikiem; klasyfikator alertów w wrapperze; stempel last-daily-ok czytany przez piątkową kontrolę; journald; nowa sekcja digestu „⚠️ Źródła z błędami” z tabeli source_health)
previous_report: context/audits/observability/2026-11-12_0239-daily-alert-policy-blog-posts.md
findings: { critical: 0, high: 0, medium: 0, low: 3 }
---

# Audyt obserwowalności — pamięć źródeł, kolekcja blogów, alert dziennego wrappera (2026-11-12)

Obszary (z argumentów), zamknięcie runu `2026-11-12-source-health-fixes` (fix `source-health-and-blog-fixes`, PR #52, merge `7356ece`, wdrożony):

- **source-health**: „Pamięć źródeł: fetch zapisuje source_health (failed/empty), build-digest pokazuje sekcję „⚠️ Źródła z błędami””. Kod: `src/core/db/migrations/0008_source_health.sql`, `src/core/db/source-health.ts` (`createSourceHealthStore`: `record`, `failing`), `src/core/run-fetch.ts` (`runFetch`, `sourceChecks`, `recordError`), `src/core/db/digests.ts` `previousBuiltAt`, `src/core/run-build-digest.ts` `runBuildDigest`, `src/core/digest/render.ts` `renderDigest` (sekcja „⚠️ Źródła z błędami”).
- **blog-collection**: „Kolekcja blogów: duplikaty enclosure, id wpisów przy kolizji guid, linia incomplete detail, nagłówek wpisu w prompcie”. Kod: `src/core/blogs/feed.ts` (`FeedEntry.enclosure`, `atomEntry`, `rssItem`), `src/core/collect-blogs.ts` (`postId`, `isTwin`, `normTitle`, `titleTail`, `collectFeed`: `empty`, `twins`, `incompleteLines`), `src/core/summarise/input.ts` (`buildPostMessage`, `oneLine`, `neutralisePost`).
- **daily-alert-wrapper**: „Alert daily wrappera: 0/0 channels ok vs 0/N, exit 2 przy błędzie zapisu source_health”. Kod: `deploy/systemd/ai-digest-run.sh` (`daily_alerts`, `step`, `mode_daily`), `deploy/systemd/ai-digest-run.test.ts`.

Tryb statyczny (polecenie kroku zamykającego i profil § 11). Nic nie było uruchamiane na `data/`, na serwerze ani przeciw prawdziwym feedom lub SMTP.

## 1. TL;DR

- **Poprzedni audyt jest zamknięty w obszarach tego runu.** OB-6 (trwale martwe źródło bez śladu) i OB-8 (feed „zdrowy, ale pusty”) są zamknięte przez jedną pamięć źródeł: `fetch` zapisuje wynik każdego źródła do `source_health`, a digest listuje każde źródło, które miało problem przy każdym `fetch` od poprzedniego digestu. OB-7 (przyczyna niepełnego tekstu) jest teraz drukowana per wpis. OB-11 (`0/0 channels ok`) naprawione w repo; na serwerze dopiero po reinstalacji wrappera (`[human]` 4.7).
- **Nowa ścieżka zapisu jest głośna.** Błąd zapisu `source_health` drukuje oba wiersze podsumowania, potem `source_health: record=failed | <przyczyna>` i kończy `fetch` kodem 2 → `fetch-exit2` → alarm (stary i nowy wrapper tak samo).
- **Zostały tylko drobne luki diagnozy (3 × low).** Digest mówi *które* źródło i *od kiedy*, ale nie *dlaczego* (`last_reason` nie ma czytelnika, OB-12); upuszczone bliźniaki enclosure liczone tylko w wierszu feedu (OB-13); źródło padające „prawie codziennie” nie trafia do sekcji (OB-14).
- **Bez zmian, poza zakresem:** OB-1 (alarm przez ten sam SMTP; decyzja ownera #7), OB-9 (pusty `<post>` do modelu — wyzwalacz follow-upu „następna edycja `buildPostMessage`” zadziałał w tym runie, a ustalenie odroczono ponownie), OB-10.

## 2. Model przechwytywania

Bez zmian względem `2026-11-12_0239` (§ 2 tamtego raportu), z trzema dodatkami:

- **Pamięć źródeł (nowa).** `runFetch` po obu kolektorach woła `createSourceHealthStore(db).record(sourceChecks(report, blogs), now)`: jedna transakcja, upsert per kanał (`handle`) i feed (URL), `problem` = `failed` (kanał/feed z `status: "failed"`) albo `empty` (feed z `empty !== null`), `problem_since` zachowywane przez `COALESCE` dopóki problem trwa, `last_ok_at` przesuwane tylko przy `problem IS NULL`; wiersze źródeł spoza `sources.yaml` usuwane. `last_reason` przechodzi przez `scrubUserinfo`. Błąd zapisu łapany w `recordError` i zgłaszany po wierszach `blogs:` i `N/M channels ok` (ostatni wiersz bez zmian) jako `source_health: record=failed | <fatalLine>` na stderr, kod 2.
- **Wyjście w digeście (nowe).** `runBuildDigest` w transakcji budowy: `failing(store.previousBuiltAt(week))` — źródła z `problem IS NOT NULL`, sprawdzone po `built_at` poprzedniego tygodnia i bez sukcesu od tamtej chwili (`last_ok_at IS NULL OR last_ok_at <= prev`); przy braku poprzedniego digestu tylko źródła nigdy nie-ok. `renderDigest` dodaje ostatnią sekcję „⚠️ Źródła z błędami”: `- <handle bez @ | blogLabel(url)> (YouTube|blog) — błąd pobierania|pusty feed od <data>`. Wiersz `build-digest:` kończy się ` sources_failing=<n>`. Brak alarmu mailem (decyzja ownera, follow-up #14 blog-post-summaries).
- **Sygnały feedu (nowe).** Feed bez wpisów (`no entries`) albo z samymi wpisami `skipped` (`all N entries skipped`) → `<url>: empty: <powód>` na stderr, `empty=<n>` w `blogs:`, `fetch` kod 1 (sukces jednostki, bez alarmu). Wpis niepełny → `post=<id> incomplete detail="<detail>"` (info, przed wierszem feedu). Upuszczone bliźniaki enclosure → `twins=<n>` w wierszu feedu.
- **Klasyfikator wrappera.** `daily_alerts` gałąź `fetch`: `(^|[^0-9])0/[1-9][0-9]* channels ok` → `fetch-all-failed`; `^blogs: 0/[1-9][0-9]* feeds ok` → `fetch-blogs-failed`; każdy kod ≥ 2 → `<step>-exit<rc>`. Plik z `deploy/systemd/` dociera na serwer tylko przez reinstalację (`deploy/README.md` § 15).

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Kod `fetch` / jednostki | Journald | Mail / digest | Werdykt |
|---|---|---|---|---|
| Jeden kanał / feed pada trwale (403, zmieniony URL) | 1 / sukces | `<źródło>: failed: <powód>` codziennie | piątkowy digest: „<źródło> (…) — błąd pobierania od <data>” | **widoczne** (OB-6 fixed); przyczyna tylko w journald (OB-12) |
| Feed 200 bez wpisów lub same `skipped` | 1 / sukces | `<url>: empty: no entries` / `all N entries skipped`, `blogs: … empty=1` | digest: „— pusty feed od <data>” | **widoczne** (OB-8 fixed) |
| Część wpisów feedu `skipped` (nie wszystkie) | 0 | `skipped=N` w wierszu feedu | brak | świadomie poza progiem |
| Źródło pada 6 z 7 dni | 1 / sukces | codzienne `failed:` | brak (jeden sukces resetuje) | OB-14 (low) |
| Strona wpisu 403 / brak artykułu / limit | 0 lub 1 | `post=<id> incomplete detail="page answered HTTP 403"` | digest: „· tylko fragment wpisu” | **widoczne w journald** (OB-7 fixed) |
| Enclosure uznany za bliźniaka (też fałszywie) | 0 | `twins=N` tylko w wierszu feedu | brak | OB-13 (low) |
| Zapis `source_health` pada (dysk, schemat, blokada) | 2 / `fetch-exit2` | oba wiersze podsumowania + `source_health: record=failed \| …` | alarm 1× (jeśli SMTP żyje) | dobre |
| Zapis do bazy w `collectFeed` (jeden feed) | 1 / sukces | `<url>: failed: <błąd SQLite>` | digest: „— błąd pobierania” (mylna etykieta, OB-12) | widoczne |
| Odczyt `source_health` w `build-digest` pada | 2 | `<Error>: …` | alarm piątkowy, digest nie powstaje | głośne (nowa zależność ścieżki krytycznej, ale nie ślepa) |
| `0/0 channels ok` + padający feed (tylko blogi) | 1 | — | brak alarmu kanałów (nowy wrapper); stary wrapper: fałszywe `fetch-all-failed` | OB-11 fixed w repo; nieosiągalne dziś (`youtube` `.min(1)`) |
| Wszystkie kanały / wszystkie feedy padają | 1 / 2 | `0/N channels ok` / `blogs: 0/N feeds ok` | alarm 1× | dobre (bez zmian) |

## 4. Systemowe przyczyny źródłowe

1. **Kod 1 ma teraz pamięć — ale tygodniową.** `source_health` zamyka przyczynę #1 poprzedniego raportu (OB-6, OB-8). Świadoma cena: sygnał dociera w piątkowym digeście, nie codziennie, i tylko dla źródeł padających *przy każdym* `fetch` od poprzedniego digestu. Wyjaśnia: OB-14.
2. **Diagnoza w bazie, nie w wyjściu** (częściowo zamknięte). `post_texts.detail` jest już drukowany (OB-7), ale nowa kolumna `source_health.last_reason` powtarza wzorzec: zapisywana, nigdy czytana; digest i `ssh ad-ops runs` jej nie pokazują. Wyjaśnia: OB-12.
3. **Heurystyka bez własnego sygnału.** Reguła bliźniaków (`isTwin`: podciąg tytułu lub wspólny ogon po „ — ”, okno 24 h) upuszcza wpisy, a jedynym śladem jest licznik w wierszu info feedu. Wyjaśnia: OB-13.
4. **Jeden kanał alarmowy na tym samym hoście** (bez zmian, decyzja ownera #7). Wyjaśnia: OB-1.

## 5. Ustalenia według obszaru

### source-health

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-12 | `src/core/db/source-health.ts` `record` (zapis `last_reason`), `failing` (nie zwraca `last_reason`); `src/core/digest/render.ts` `renderDigest` (sekcja „⚠️ Źródła z błędami”: tylko „błąd pobierania”/„pusty feed”); `src/core/collect-blogs.ts` `collectFeed` (błąd SQLite w transakcji feedu → `failed` jak błąd sieci) | identity-lost | low | Feed zaczyna odpowiadać 403 z VPS. Piątkowy digest mówi „X (blog) — błąd pobierania od 14.11.”, ale nie mówi dlaczego. Przyczyna jest w `source_health.last_reason` (brak czytelnika, `ssh ad-ops` nie ma dostępu do bazy) i w codziennym wierszu `failed:` w journald. Właściciel musi przeszukać dziennik z konkretnego dnia; błąd zapisu do bazy w jednym feedzie jest pokazany tą samą etykietą co błąd sieci. | `failing` zwraca też `last_reason`; sekcja dopisuje krótki powód (`HTTP 403`, `not an RSS/Atom feed`, `no entries`), już po `scrubUserinfo`, przycięty np. do 80 znaków. |
| OB-14 | `src/core/db/source-health.ts` `failing` (`last_ok_at IS NULL OR last_ok_at <= @prev`); `record` (sukces czyści `problem_since`) | coverage-gap | low | Feed lub kanał odpowiada co drugi dzień (rate limit, niestabilny hosting). Każdy sukces resetuje `problem_since` i `last_ok_at`, więc źródło nigdy nie trafia do sekcji, mimo codziennych `failed:` w journald i kodu 1. Skutek dla treści jest mały (feed i playlista oddają historię przy następnym sukcesie), ale chroniczna niestabilność jest niewidoczna. Zgodne z decyzją D1/D2 („każdy fetch od poprzedniego digestu”). | Licznik porażek w tygodniu (`failures_since_digest`) i wiersz „niestabilne: N/M dni”, jeśli owner tego zechce po W47 (`[human]` 5.12). |

### blog-collection

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-13 | `src/core/collect-blogs.ts` `collectFeed` (`entries` filtrowane przez `isTwin`, `twins` tylko w wierszu feedu), `isTwin` / `normTitle` / `titleTail`; `src/core/run-fetch.ts` `runFetch` (`blogs:` bez sumy `twins`); `src/core/blogs/feed.ts` `rssItem` (`enclosure: e.enclosure !== undefined` — także obrazki) | swallowed | low | Feed, w którym wpisy mają `<enclosure>` z obrazkiem, a obok jest krótki tytuł artykułu z tego samego dnia (np. „AI” zawiera się w „Episode: AI agents”), albo dwa wpisy z tym samym ogonem po „ — ”: wpis z enclosure znika przed `knownIds`, nigdy nie trafia do bazy ani digestu. Ślad: `twins=1` w wierszu info feedu; tytuł upuszczonego wpisu nigdzie. | Wiersz info per bliźniak (`twin dropped: "<tytuł>" ~ "<tytuł>"`, jak `incomplete detail`), suma `twins=` w `blogs:`; minimalna długość znormalizowanego tytułu dla dopasowania podciągiem. |

### daily-alert-wrapper

Bez nowych ustaleń. Sprawdzone pozytywnie: regex `(^|[^0-9])0/[1-9][0-9]* channels ok` nie łapie `0/0` ani `10/10`, łapie `0/7` bez prefiksu (test „fetch with 0/0 channels ok does not alert; 0/7 unprefixed alerts; 10/10 does not”); `fetch` kod 2 przy błędzie zapisu `source_health` → `fetch-exit2` w każdej wersji wrappera (gałąź `rc >= 2` w `daily_alerts` nie zależy od tekstu); kod 1 przy pustym feedzie → `alert=no`, stempel świeży — zgodnie z decyzją „bez maila, sekcja w digeście”.

## 6. Rekomendowana kolejność poprawek

1. **OB-12** — jedna kolumna w `failing` i kilka znaków w sekcji; daje właścicielowi przyczynę w digeście bez journald. Ograniczenie: tylko po `scrubUserinfo`, bez pełnego URL kanału.
2. **OB-13** — wiersz per upuszczony bliźniak i suma w `blogs:`; tanie, czyni regułę audytowalną zanim ktoś zauważy brakujący wpis.
3. **OB-9** (poprzedni, wyzwalacz zadziałał) — przy najbliższej edycji `buildPostMessage`/`waitingPosts`.
4. **OB-14** — tylko jeśli owner po W47 (20.11) uzna, że niestabilne źródła mają być widoczne.
5. **OB-1, OB-10** — tylko z kontrolą spoza serwera (#7), decyzja ownera.

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-12_0239-daily-alert-policy-blog-posts.md` (commit `fcada98`). Obszary pokryte ponownie: blogi, klasyfikator dziennego wrappera.

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-6 | **fixed** (wg decyzji ownera: sekcja w digeście, bez maila) | `run-fetch.ts` `runFetch` → `createSourceHealthStore(db).record(sourceChecks(report, blogs), …)`; `source-health.ts` `failing`; `run-build-digest.ts` `runBuildDigest` → `failing(store.previousBuiltAt(week.label))`; `render.ts` sekcja „⚠️ Źródła z błędami”; `sources_failing=` w `build-digest:`. Testy: `src/core/db/source-health.test.ts`, `run-fetch.test.ts` („stores one source_health row per handle and feed…”), `run-build-digest.test.ts`. `ssh ad-ops runs` nadal nie pokazuje źródeł (poza zakresem decyzji). Pozostała luka diagnozy → OB-12. |
| OB-7 | **fixed** (journald) | `collect-blogs.ts` `collectFeed`: `incompleteLines.push(\`post=${id} incomplete detail="…"\`)` drukowane przed wierszem feedu; `detail` z `fetchPostText` bez URL. Wiersz identyfikuje wpis tylko przez id (hash), feed przez sąsiedni wiersz. |
| OB-8 | **fixed** | `collectFeed`: `empty = "no entries"` przy 0 wpisach i `all N entries skipped` po pętli → `<url>: empty: …` (stderr), `BlogReport.empty`; `runFetch`: `empty=<n>` w `blogs:` i kod 1; `sourceChecks` → `problem: "empty"` → digest „— pusty feed”. Częściowe `skipped` świadomie bez sygnału. |
| OB-11 | **fixed w repo; na serwerze po reinstalacji** | `ai-digest-run.sh` `daily_alerts`: `(^\|[^0-9])0/[1-9][0-9]* channels ok`; test `ai-digest-run.test.ts` („fetch with 0/0 channels ok does not alert…”). Zainstalowany wrapper zmienia się dopiero po `[human]` 4.7 (`deploy/README.md` § 15); do tego czasu `0/0` jest nieosiągalne (`youtube` `.min(1)` w schemacie źródeł). |
| OB-9 | still open | `collect-blogs.ts` `collectFeed` nadal zapisuje `text: feedText ?? ""`; `input.ts` `buildPostMessage` bez progu długości. Wyzwalacz follow-upu #5 (`context/archive/2026-11-12-source-health-and-blog-fixes/follow-ups/review-fixes.md`: „the next edit of `buildPostMessage`”) zadziałał w tym runie (neutralizacja tytułu/URL) — odroczone ponownie. |
| OB-1, OB-10 | not re-checked | poza obszarami; decyzja ownera #7. |

## 8. Metoda i ograniczenia

- **Agenci.** Brak fan-outu: diff produkcyjny runu to ~230 linii w 10 plikach (`git diff ab76610 7356ece`), przeczytany w całości w jednej sesji, plus kontekst `collect.ts` `collect`, `collect-blogs.ts` (tekst wpisu, `detail`), `digests.ts` `saveDigest`, `run-fetch.ts`, follow-upy i `[human]` wiersze z `context/archive/2026-11-12-source-health-and-blog-fixes/`.
- **Sprawdzone ręcznie:**
  - Zapis i odczyt mają ten sam format czasu: `record(…, deps.now().toISOString())` i `saveDigest` → `now.toISOString()`, więc porównania tekstowe `last_checked_at > @prev` są poprawne; `week < ?` porządkuje etykiety ISO poprawnie także na przełomie roku.
  - `collect` łapie każdy kanał osobno (`channels.push({ handle, status: "failed", reason })`), `collectBlogs` każdy feed — `record` zawsze dostaje pełną listę źródeł, więc usuwanie wierszy „spoza `checks`” nie kasuje pamięci źródła, które w tym runie padło.
  - Gałąź `rc >= 2` w `daily_alerts` (`add_reason "$name-exit$rc"`) — zapis `source_health` nie potrzebuje nowego regexu i działa ze starym wrapperem; test `run-fetch.test.ts` („a failing source_health write still prints both summary lines, then the stderr line, exit 2”).
  - Atom `link` jest zawsze tablicą (`isArray` w `feed.ts`), więc `atomEntry` widzi `rel="enclosure"`; RSS `enclosure` liczy każdy `<enclosure>` (także obrazki) → OB-13.
- **Nieudowodnione (tylko statycznie):** pierwszy dzienny run po wdrożeniu na serwerze (`[human]` 5.11: `empty=`, `twins=`, wiersze `detail`); pierwszy prawdziwy digest z sekcją (W47, 20.11; `[human]` 5.12) i jej wygląd w mailu (`compose` niezmieniony); reinstalacja wrappera z poprawką OB-11 (`[human]` 4.7); czy któryś feed już pada lub jest pusty z adresu VPS; migracja 0008 na produkcyjnej bazie (CI i impl-review na kopii z wypełnieniem, nie na serwerze); trafność reguły bliźniaków na feedach innych niż Latent Space; dostawa maila alarmu (OB-1).
- **Sweep obszarów:** nowe `try/catch`: `runFetch` wokół `record` (błąd przechowany i zgłoszony, kod 2 — dobre); żadnego nowego `|| true` ani pustego `catch`. `isTwin` zwraca `false` przy nieparsowalnej dacie (bezpieczny kierunek: nic nie upuszcza).
- **Dowód w runtime:** nieuruchomiony; brak harnessu sond.

## Autonomous decisions

- **Obszary:** wzięte z argumentów polecenia kroku zamykającego (`area_source: arguments`), bez AskUserQuestion i bez rotacji z dokumentów bazowych. Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4):** nieuruchomiony; tryb statyczny zgodnie z poleceniem i profilem § 11. Odrzucono `--runtime`. Zmieniłoby to: `--runtime` — np. tymczasowy `AI_DIGEST_ROOT` z kopią bazy, stub feedu odpowiadający 403 przez kilka „dni” (`now` przesuwane) i `build-digest`, by pokazać sekcję oraz OB-14.
- **Fan-out (Krok 3):** pominięty — ~230 linii zmienionego kodu produkcyjnego w jednym łańcuchu (fetch → `source_health` → build-digest; wrapper bez zmian logiki poza regexem). Zmieniłoby to: diff > ~3 000 linii albo nowe granice przechwytywania.
- **Ważność:** 0 CRITICAL, 0 HIGH. OB-12/13/14 low: każdy z nich zostawia ślad w journald, a skutek dla treści digestu jest pojedynczym wpisem lub opóźnieniem diagnozy. Zmieniłoby to: reguła bliźniaków upuszczająca artykuły (nie enclosure) albo źródło niestabilne tak, że traci wpisy (feed oddający < 7 dni historii) → medium.
- **Znane z follow-upów:** follow-up #6 (bliźniak zapisany run przed artykułem) i #5 (OB-9) nie liczone jako nowe; OB-13 nazywa inny aspekt (fałszywie dodatni bliźniak bez śladu).
- **Krok 7 (kolejne kroki):** zastąpiony opisem PR; ustalenia zbierane do okresowego slice'a poprawek (zasada „audit findings batched”), bez poprawek w tym runie.

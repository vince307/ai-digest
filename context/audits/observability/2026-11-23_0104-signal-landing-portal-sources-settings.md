---
type: observability-audit
date: 2026-11-23 01:04
mode: audit
commit: a136832
branch: docs/observability-audit-2026-11-22-signal
dirty_tree: false
areas: [signal-landing, signal-portal-overview-items-chat, signal-sources-settings]
area_source: arguments
runtime_proof: not-run
error_tracker: none (journald + portalLog, onRequestError, OnFailure= mail, ad-ops status/runs, prod-verify, Friday check)
previous_report: context/audits/observability/2026-11-18_1759-settings-usage-manual-run-landing.md
findings: { critical: 1, high: 1, medium: 13, low: 7 }
---

# Audyt obserwowalności: wizytówka Signal, portal, Źródła i Ustawienia (2026-11-23)

Audyt zamyka run `2026-11-22-signal`. Run wydał trzy zmiany: `signal-landing` (#103, `b9bfae7`), `signal-portal` (#104, `45e7dab`) i `signal-portal-settings` (#105, `a136832`). Wszystkie trzy są wdrożone, a verify zakończył się kodem 0.

To był run wizualny. W zakresie `89b3b8e..a136832` zmieniły się tylko widoki, komponenty, `src/lib/`, testy E2E i `scripts/ui-literals.test.ts`. Kod `src/core/`, `src/proxy.ts`, `deploy/` i `next.config.ts` się nie zmienił. Przegląd repo pokazuje, że run nie dodał ani jednego `catch` (§ 8).

Audyt jest statyczny, bez sond w runtime. Poprzedni raport skończył się na OB-209, więc nowe ustalenia mają numery od OB-210.

## 1. TL;DR

- **CRITICAL (OB-210): przeglądarka nie ma kanału błędu, a strona błędu mówi, że błąd zapisano.**
  - `src/app/error.tsx` `ErrorPage` i `src/app/global-error.tsx` `GlobalError` pokazują „Błąd został zapisany w dzienniku serwera”.
  - To zdanie jest prawdziwe tylko dla błędów serwera, które widzi `onRequestError`. Crash renderu w komponencie klienckim, błąd hydratacji i odrzucona Server Action nie zostawiają żadnej linii.
  - Dotyczy publicznej wizytówki (`ProductPreview`) i każdego widoku portalu: `ChatPane`, `ThreadPicker`, `ManualRun`, `ThumbImage`, `FilterToggle` i formularzy `/settings`.
  - Odpowiadający szuka w dzienniku i nie znajduje nic.
- **Rozjazd wersji po automatycznym deployu jest realny i niewidoczny (OB-211).**
  - Karta `/settings` albo `/sources` otwarta w trakcie deployu wysyła id akcji, których nowy build nie zna.
  - Next na serwerze robi tylko `console.warn` w `handleUnrecognizedAction`, a `ssh ad-ops runs` tego nie pokazuje.
  - Formularz `useActionState` przechodzi do `error.tsx` i niezapisany szkic promptu przepada. Okno „Usuń” pokazuje angielski tekst Nexta.
- **Bramki sprawdzają wizytówkę tylko po fragmencie tekstu w HTML serwera, zawsze bez poprawnej konfiguracji sesji.**
  - Smoke nie sprawdza `href="/login"` ani pełnego `Cache-Control` (OB-213, OB-216).
  - Żaden smoke nie wchodzi w ścieżkę cookie w proxy (OB-214, rozszerza OB-200 i OB-201).
  - Po deployu nikt nie sprawdza `/` (OB-215).
  - Wszystko, co wymaga przeglądarki, jest w Playwright, a Playwright nie jest jobem `ci-local` (OB-219).
- **Stany zdegradowane są zaprojektowane, ale nieprzetestowane (OB-226).** Restyle przestawił miejsca, w których stoją „niedostępne”, `EngineState` i „—”. Przetrwały, ale żaden test by nie zauważył, gdyby zamieniły się w pustą listę albo w „0”.
- **Restyle nie zepsuł przekazywania wyników.**
  - `FormMessage` i `FormFooter` przekazują słowa serwera bez zmian.
  - `ConfirmDelete` zawsze kończy `busy`.
  - Ramki `paused`/`error` czatu nadal docierają do tekstu.
  - Zmiana `cn` dotyczy tylko rozmiarów fontu.

## 2. Model przechwytywania (bez zmian od 2026-11-18; pełny opis w raporcie 2026-11-16_0609, § 2)

1. **Brak trackera.**
   - Serwer loguje przez `src/core/portal/log.ts` `portalLog` do journald (tag `ai-digest-portal`): stałe słowa plus ` | Name CODE` z `describeDbError`, bez przechodzenia po `cause`.
   - `src/instrumentation.ts` `onRequestError` zapisuje jedną linię `portal: request_error … digest=` dla błędów, które wyciekną z handlera.
   - Next sam loguje część błędów przez `console.warn`/`console.error`. `cmd_runs` przepuszcza z nich tylko ` ⨯ <ErrorName>` i `docker:`.
2. **Klient nie ma żadnej drogi do serwera.**
   - Nie ma `instrumentation-client.ts`, `onCaughtError`/`onUncaughtError`, obsługi `unhandledrejection` ani beacona.
   - Są tylko dwie granice błędów: `error.tsx` i `global-error.tsx`. Brak granic na poziomie segmentów, więc crash zastępuje całą stronę razem z nawigacją `AppShell`.
3. **Ludzie widzą sygnał przez:**
   - mail `OnFailure` z jednostek silnika i alarmy kontroli piątkowej;
   - `ssh ad-ops status|runs` z ręczną listą prefiksów;
   - `scripts/prod-verify.sh`, który czyta gotowość i klucze `portal_*`, ale nie sprawdza `/`;
   - smoke `scripts/portal-local.sh` i `scripts/image-smoke.sh`, oba z niepoprawną konfiguracją sesji;
   - E2E w Playwright, które nie jest częścią bramki `ci-local`.
4. **Tożsamość wdrożenia:** tag obrazu to sha. Portal nie zna własnego tagu (OB-55). Deploy uruchamia się automatycznie na zielonym `ci-local` na `main`, więc między wersjami bywa często rozjazd.

## 3. Co dociera do człowieka (statycznie)

| Kształt awarii | UI | Dziennik | Alarm / verify | Werdykt |
|---|---|---|---|---|
| Crash renderu w komponencie klienckim (wizytówka, czat, ręczny przebieg) | cała strona → karta błędu „zapisany w dzienniku” | nic | nic | **niewidoczne** (OB-210) |
| Server Action z karty sprzed deployu | formularz → `error.tsx`; okno „Usuń” → angielski tekst | `console.warn` od Nexta, poza `cmd_runs` | nic | **niewidoczne** (OB-211) |
| Odrzucona akcja (502 przy restarcie, sieć) w `ThreadPicker` / `ManualRun` | karta błędu | nic | nic | **niewidoczne** (OB-221) |
| 4xx/5xx trasy czatu albo 502 z proxy | „Nie udało się dokończyć odpowiedzi.” | czasem `chat_turn=`, przy 502 z proxy nic | nic | **spłaszczone** (OB-222) |
| Błąd serwera na stronie | karta błędu bez kodu | `request_error … digest=<d>` | nic | **trudne do dopasowania** (OB-220) |
| Link „Zaloguj” zepsuty albo prowadzi gdzie indziej | właściciel nie dostaje się na `/login` | nic | smoke zielony | **niewidoczne w bramkach** (OB-213) |
| Regresja ścieżki cookie w proxy | właściciel zawsze widzi wizytówkę | nic albo `session_check` | smoke i verify zielone | **niewidoczne w bramkach** (OB-214) |
| Wizytówka zepsuta za Caddy po deployu | odwiedzający widzi błąd | nic | verify zielone | **niewidoczne** (OB-215) |
| Wszystkie miniatury padają (URL, CSP, sieć) | same ikony | nic | nic | **niewidoczne, kosmetyczne** (OB-224) |
| Nieważne streszczenia w kolejce | mniejsze liczby na Przeglądzie | nic | `build-digest` exit 1 w piątek | **ukryte w liczbach** (OB-225) |
| `readRecipientsRow` / `readPoolSizes` rzuca | karta „Niedostępne” | nic | nic | **połknięte** (OB-229) |

## 4. Systemowe przyczyny źródłowe

1. **Przeglądarka to czarna skrzynka, a teksty mówią co innego.**
   - Każdy komponent kliencki zamienia awarię na stały polski tekst albo na kartę błędu. Droga logowania istnieje tylko na serwerze.
   - Run dodał trzy nowe komponenty klienckie (`ThumbImage`, `FilterToggle`, logikę fokusu w `ConfirmDelete`) bez żadnej telemetrii.
   - Jeden endpoint błędów klienta ze stałymi słowami zamknąłby OB-210, OB-211, OB-221, OB-222, OB-223, OB-224 i OB-227.
2. **Odrzucenie transportu traktowane jest jako niemożliwe.**
   - Obsługiwane są tylko zwracane obiekty wyników. Rozjazd wersji, restart kontenera i 5xx z proxy lądują na granicy błędu, która twierdzi, że zalogowała.
   - Przy automatycznych deployach to najbardziej prawdopodobna awaria po stronie klienta.
   - Wyjaśnia: OB-211, OB-221, OB-222, OB-227.
3. **Bramki przechodzą ścieżkę szczęśliwą na HTML serwera.**
   - Smoke szuka fragmentu tekstu i nigdy nie renderuje strony.
   - Każda bramka biegnie z niepoprawną konfiguracją, więc „wylogowany” wynika z konfiguracji, a nie z `hasSession`.
   - Playwright jest poza `ci-local`, a stany zdegradowane nie mają testów.
   - Wyjaśnia: OB-213, OB-214, OB-215, OB-216, OB-218, OB-219, OB-226.
4. **„Wywołujący już zalogował” i „nieznane słowo = porażka”.**
   - Komentarze w `recipientsView`, `poolView` i `candidatesFor` zakładają linię, która powstaje tylko dla jednej z przyczyn.
   - Tabele tekstów zamieniają nowe słowa na „nie udało się”.
   - `removeSourceAction` loguje `unavailable` jako `failed`.
   - Wyjaśnia: OB-228, OB-229, OB-231 i rozszerzenie OB-171.
5. **Policzone, ale niewyświetlone.**
   - `counts.invalid` z `readEngineStatus` nie trafia do żadnego widoku.
   - Przebudowa, która decyduje, jakie liczby widać, po cichu decyduje też, co staje się niewidoczne.
   - Wyjaśnia: OB-225 i rozszerzenie OB-108.

## 5. Ustalenia według obszaru

### Publiczna wizytówka `/` (rewrite do `/landing`)

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-212 | brak `src/app/landing/error.tsx`; `src/app/error.tsx` `ErrorPage` (link „Przegląd” → `/`) | coverage-gap | medium | Crash `ProductPreview` zastępuje wizytówkę kartą błędu. Jedyny link prowadzi na `/`, czyli z powrotem na wizytówkę. „Zaloguj” znika, więc wylogowany właściciel nie ma linku na `/login`. | Własna granica `landing/error.tsx` ze zwykłym linkiem na `/login` i bez obietnicy wpisu w dzienniku. |
| OB-213 | `scripts/portal-local.sh` (asercja `>Zaloguj<`); `scripts/image-smoke.sh` (`includes(">Zaloguj<")`); fixture w `scripts/portal-local.test.ts` (`<a>Zaloguj</a>` bez href) | coverage-gap | medium | Link w nagłówku prowadzący gdzie indziej albo tekst `>Zaloguj<` poza linkiem (np. `login/verify/confirm-form.tsx`) przechodzi oba smoke. `href` sprawdza tylko E2E spoza bramki. | Dopasować dokładny link `href="/login"` z „Zaloguj” plus h1 wizytówki. Zaostrzyć fixture. |
| OB-214 | `src/proxy.ts` `proxy` (`cfg.ok ? cookie : ""`); komentarz w `scripts/image-smoke.sh` („bogus cookie makes the proxy open portal.db”) przy `config=invalid` | coverage-gap | medium | W obu smoke `signedIn` jest false, bo konfiguracja jest niepoprawna. `hasSession` i otwarcie `portal.db` nigdy się nie wykonują, a komentarz twierdzi inaczej. Regresja wychodzi dopiero na produkcji i wygląda jak wylogowanie. Rozszerza OB-200 i OB-201. | Smoke `/` z minimalną poprawną konfiguracją sesji i asercją linii `session_check`/`db=`. Opcjonalnie nagłówek ze stałym słowem przy rewrite. |
| OB-215 | `scripts/prod-verify.sh`; `deploy/ops/ad-ops-root` `cmd_status` (brak sprawdzenia `/`) | coverage-gap | medium | Zepsuty rewrite za Caddy, zgubiony nagłówek cache albo wizytówka podana zalogowanemu właścicielowi: verify i kontrola piątkowa zostają zielone. | Jeden loopback `GET /` w `ad-ops status`, słowo `portal_landing=ok\|status_<n>\|no_marker\|shared_cache`. |
| OB-216 | `scripts/portal-local.sh` (`cache_control` odrzuca tylko `public`/`s-maxage`); `tests/e2e/portal-landing.anon.spec.ts` (test HEAD) | coverage-gap | low | Brak nagłówka albo zgubione `no-store` przechodzi. Przeglądarka może trzymać wizytówkę pod `/`, więc po zalogowaniu właściciel ją widzi, co wygląda jak OB-39 i OB-200. | Asercja dokładnie `private, no-store` dla GET i HEAD `/`. |
| OB-217 | `src/app/landing/newsletter.tsx` `Newsletter` (`<form>` bez `action`/`method`, `<fieldset disabled>`, `name="email"`) | config / noise (prywatność) | low | Dziś nic nie wysyła, bo wyłączony fieldset blokuje niejawne wysłanie. Usunięcie samego `disabled` przed backendem da GET `/?email=…`: adres trafi do URL, historii i każdego przyszłego access logu. E2E tylko klika z `force`, nie naciska Enter. | Do czasu powstania endpointu bez elementu `<form>` i bez atrybutów `name`, plus test renderu, który to sprawdza. |
| OB-218 | `src/app/fonts.css` (URL `/fonts/*.woff2`); matcher w `src/proxy.ts` pomija `fonts/`; `public/fonts/manifest.json` | coverage-gap | low | Brakujący woff2 daje 404 bez logu, a strona po cichu przechodzi na font zastępczy. Smoke pobiera tylko arkusz `/login`. | Test Vitest: każdy URL z `fonts.css` istnieje w manifeście. Jeden GET fontu w smoke. |
| OB-219 | `scripts/ci-local.sh` (brak joba Playwright); `tests/e2e/signal-landing.anon.spec.ts`, `portal-landing.anon.spec.ts` | coverage-gap | medium | Zielony `ci-local` może wdrożyć wizytówkę z niedziałającymi zakładkami, jasnym motywem, włączonym newsletterem, złym linkiem logowania albo z ungated `/landing`. Tę samą lukę mają widoki portalu. | Projekt `anon` (albo dwie specyfikacje wizytówki) jako job `ci-local`. |

Publiczny mailto to zwykły link: nie ma tu nowego problemu z sygnałem. Jest jedynym dopuszczonym wyjątkiem od zasady „bez adresów w repo”, a żaden skaner tej zasady nie pilnuje.

### Portal po zalogowaniu: Przegląd, Materiały, szczegół z czatem

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-210 ✔ | `src/app/error.tsx` `ErrorPage`, `src/app/global-error.tsx` `GlobalError` (tekst „Błąd został zapisany w dzienniku serwera”); brak `src/instrumentation-client.ts` i jakiegokolwiek raportowania z klienta | coverage-gap | **critical** | Crash renderu albo efektu w komponencie klienckim (wizytówka, `ChatPane`, `ThreadPicker`, `ManualRun`, `ThumbImage`, `FilterToggle`, formularze `/settings`) zastępuje całą stronę razem z nawigacją. Tekst zapewnia, że błąd zapisano. W dzienniku nie ma nic, alarmu nie ma, bramki są zielone. Rozszerza zamknięte OB-23 na stronę klienta. | Mały `POST /api/client-error` ze stałymi słowami `portal: client_error route= digest= name=` (sesja dla portalu, limit dla wizytówki). Wywołanie z obu granic. Prefiks w `cmd_runs`. Do tego czasu prawdziwy tekst. |
| OB-211 ✔ | `node_modules/next/dist/server/app-render/action-handler.js` `handleUnrecognizedAction` (tylko `console.warn`); formularze `useActionState` w `src/app/settings/*` i `src/app/sources/add-source-form.tsx`; `src/components/reading-desk/confirm-delete.tsx` `catch` | config / logged-not-captured | high | Karta otwarta w trakcie automatycznego deployu wysyła nieznane id akcji. Na serwerze jest tylko `console.warn`, którego `cmd_runs` nie pokazuje, a `onRequestError` się nie odpala. Formularz przechodzi do `error.tsx` i niezapisany szkic promptu przepada. Okno „Usuń” pokazuje angielskie „Server Action … was not found”. | Wspólny wrapper akcji po stronie klienta: `unstable_isUnrecognizedActionError` → „Portal zaktualizowano — odśwież stronę”, plus raport `kind=action_skew` przez OB-210. |
| OB-220 | `error.tsx` / `global-error.tsx` (`error.digest` nie jest pokazywane); `src/core/portal/request-error.ts` `logRequestError` (`digest=`) | missing-context | medium | Dziennik ma `digest=<d>`, a strona go nie pokazuje. Właściciel nie ma czego zacytować, więc przy kilku błędach odpowiadający dopasowuje je tylko po czasie. | Wyświetlić zweryfikowany `digest` jako „kod: …”, a dla błędu klienta `none`. |
| OB-221 | `src/app/items/[id]/chat/thread-picker.tsx` `run` (`await task()` w `startTransition` bez try/catch); `src/app/dashboard/manual-run.tsx` `start` (`await startManualRun(kind)` bez try/catch) | swallowed | medium | 502 z proxy w trakcie restartu, zerwana sieć albo rozjazd wersji przy zmianie nazwy wątku lub „Pobierz teraz” zastępuje cały szczegół materiału albo Przegląd kartą błędu. Serwer nie loguje nic. | try/catch mapujący błąd na istniejące teksty (`ERRORS`, `REQUEST_REFUSAL_COPY`) plus raport `kind=action_reject`. |
| OB-222 | `src/app/items/[id]/chat/use-chat-stream.ts` `start` (`!res.ok \|\| !res.body` → `error` z `reason` null; goły `catch` → `interrupted`) | flattened-response | medium | 400 `bad_request`, 413, 502/504 z Caddy i 500 dają ten sam tekst „Nie udało się dokończyć odpowiedzi.”. 5xx z proxy nie zostawia żadnej linii portalu (Caddy nie ma access logu, OB-56). Wyjątek w kodzie klienta wygląda jak zerwane połączenie. Ten sam wzorzec ma podgląd (OB-174). | `reason = http_<n>` albo słowo `error` z JSON. Wyjątki klienta raportować przez OB-210. |
| OB-223 | `src/app/items/[id]/chat/sse-frames.ts` `takeFrames` (`catch` pomija zniekształconą ramkę); nieznane `event` w `use-chat-stream.ts` | swallowed | low | Gdy gramatyka ramek się rozjedzie (stary klient z cache, nowa trasa), zgubione `done` daje „Połączenie przerwane”, choć serwer turę skończył. Nikt się nie dowie, że gramatyka pękła. | Licznik pominiętych ramek, `interrupted reason=bad_frame`, raport przez OB-210. |
| OB-224 | `src/components/reading-desk/thumb-image.tsx` `ThumbImage` (`onError`, `onLoad` z `isPlaceholderThumbnail`, ref `check`); `tests/e2e/support/test.ts` (każdy kontekst odcina host miniatur) | coverage-gap | low | Każdy wiersz chowa obraz na własną rękę. Masowa awaria (zmieniona ścieżka, CSP, sieć właściciela) wygląda jak lista ikon. Placeholder 120 px, czyli usunięty albo prywatny film, to prawdziwy sygnał danych i przepada. Decyzja projektowa (offline E2E), ale niewykrywalna. | `data-thumb="ok\|error\|placeholder"` na pudełku. Opcjonalnie licznik wysyłany przez OB-210. |
| OB-225 ✔ | `src/core/status/dashboard.ts` `readEngineStatus` (`invalid: eligible.invalid.length`) — żaden widok w `src/app`/`src/components` nie czyta `counts.invalid`; `src/core/status/verdict.ts` `digestCounts` | flattened-response | medium | Nieważne streszczenia po cichu wypadają z liczb na Przeglądzie: z „N materiałów wartych Twojej uwagi”, z kafla „Do następnego digestu” i z nowych odznak w `QueueSentences`. W piątek `build-digest` kończy się exit 1, a Przegląd pokazuje czystą, mniejszą liczbę. Rozszerza OB-108. | „<n> nieczytelnych streszczeń” w `QueueSentences`, gdy `invalid > 0`. `invalid=` w linii stanu. |
| OB-226 | `tests/e2e/*`, brak testów renderu: `EngineState` („Stan jest niedostępny”, „Silnik właśnie pracuje”), „—” na kaflach, `Unavailable` na kartach `/settings`, „Stan źródeł jest niedostępny” (`src/app/sources/page.tsx`), pusty podgląd, granice błędów | coverage-gap | medium | Run przepisał `page.tsx`, `items/page.tsx`, `ItemRow`, karty ustawień i listę źródeł (`-mx-5 -mt-4 -mb-5` na `ul`). Stany zdegradowane przetrwały tylko dlatego, że ktoś przeczytał kod. Przyszły restyle, który wyrenderuje `busy` jako „Brak materiałów” albo „0”, przejdzie lint, Vitest, E2E i bramkę wizualną. | Jeden E2E albo test renderu serwera na widok z nieczytelnym silnikiem lub `settings.db`, z asercją `EngineState`/„—”, nigdy „0”. Jeden test crashu komponentu klienckiego. |
| OB-227 | `src/components/reading-desk/confirm-delete.tsx` `onClick` `catch` (`setError(e.message …)`); `src/app/sources/remove-source.tsx` | identity-lost | medium | Odrzucona akcja (sieć, 502, rozjazd wersji, `requireSession` na zepsutym `portal.db`) pokazuje w polskim oknie surowe „Failed to fetch” albo „An error occurred in the Server Components render…”, bez digestu. Przy błędzie sieci serwer nie ma żadnej linii. | Przepuszczać tylko błędy budowane celowo w `remove-source.tsx`. Resztę zamieniać na stałe zdanie plus `digest`. |

### Źródła i Ustawienia

| # | Lokalizacja | Kategoria | Waga | Co się dzieje na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-228 | `src/app/sources/remove-source.tsx` `onConfirm` (`unavailable` i `failed` → „Nie udało się usunąć”); `src/app/sources/actions.ts` `removeSourceAction` (brak roota → `result=failed` bez ogona) wobec `addSourceAction` (`result=unavailable`) | flattened-response | medium | Ten sam stan „root silnika nieskonfigurowany” ma dwa różne słowa w dzienniku, zależnie od akcji. W UI wygląda jak zwykła porażka. Odpowiadający szuka błędu zapisu, którego nie było. | `result=unavailable` w obu akcjach i `CODE.unavailable` w oknie. |
| OB-229 ✔ | `src/app/settings/settings-props.ts` `recipientsView` i `poolView` (gołe `catch` → `unavailable`) | swallowed | medium | Komentarze zakładają, że `settingsProps` już zalogował `settings_db=`. Tak jest tylko, gdy padł `readSettingsState`. Gdy pada drugi odczyt (`readRecipientsRow`/`readPoolSizes`, np. `SQLITE_BUSY` przy zapisie z CLI), karta mówi „Niedostępne”, a w dzienniku nie ma nic. Osobne od OB-166. | `portalLog("settings_db=error", { error: e })` w obu `catch`. |
| OB-230 | `src/app/settings/page.tsx` (odznaka „Wbudowany” przy `activeId === "default"`); `settings-props.ts` `promptView` (`effectiveId` dla usuniętej wersji) | missing-context | low | Wskaźnik na usuniętą wersję daje odznakę „Wbudowany”, a `settings.db` mówi co innego. Nic tego nie loguje. Widoczny wariant OB-173. | Jednorazowo `settings_db=dangling_active kind=<k>` albo inna odznaka. |
| OB-231 | `src/app/settings/copy.ts` `testMailText`, `formText` | flattened-response | low | Nowe słowo odmowy z core wyświetla się jako „Nie udało się wysłać” w kolorze ostrzeżenia. `partial` bez listy odrzuconych daje „…odrzucił część adresów: .”. | Neutralny tekst zastępczy dla każdego tonu i test, że każde słowo wyniku z core ma zdanie. |

## 6. Rekomendowana kolejność poprawek

1. **Kanał błędów klienta (OB-210, potem OB-221, OB-222, OB-223, OB-224, OB-227).**
   - Endpoint `POST /api/client-error` ze stałymi słowami: nazwa błędu, trasa, digest, rodzaj. Nigdy komunikat, URL z zapytaniem ani adres.
   - Wywołanie z `error.tsx`, `global-error.tsx` i `instrumentation-client.ts`. Do czasu wdrożenia prawdziwy tekst na stronie błędu.
   - Prefiks `client_error` w `cmd_runs`. Deduplikacja jak w `portalLog`, żeby crash w pętli nie zalał dziennika.
   - Wizytówka jest publiczna, więc endpoint dla niej potrzebuje limitu i nie może otwierać żadnej bazy (`landing-imports.test.ts`).
2. **Rozjazd wersji akcji (OB-211).** Wspólny wrapper akcji po stronie klienta: zachowuje szkic, prosi o odświeżenie i raportuje przez punkt 1.
3. **Bramki wizytówki (OB-213, OB-216, OB-214, OB-219).**
   - Najpierw dokładne asercje w smoke, bo to najtańsze.
   - Potem smoke z poprawną konfiguracją sesji.
   - Potem Playwright `anon` jako job `ci-local`.
4. **Testy stanów zdegradowanych (OB-226).** Jeden seed z nieczytelnym silnikiem i `settings.db` zamyka luki z trzech obszarów.
5. **Sprawdzenie `/` po deployu (OB-215).** Wymaga zmiany `deploy/`, więc działa dopiero po reinstalacji (runbook § 15).
6. **Lokalne poprawki:** OB-229, OB-228, OB-225, OB-220, potem drobne (OB-212, OB-217, OB-218, OB-230, OB-231).

## 7. Zmiany od ostatniego audytu

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-200 | still open, extended | Żaden smoke nie wchodzi w `hasSession`, bo konfiguracja jest niepoprawna. Komentarz w `image-smoke.sh` twierdzi inaczej (OB-214). |
| OB-201 | still open, extended | Bez zmian w `src/proxy.ts`. Odpowiedź wizytówki nadal nie mówi, dlaczego ją wybrano (OB-214). |
| OB-39 | still open | Bez zmian. Ryzyko z cache opisuje OB-216. |
| OB-171 | still open, extended | `src/app/settings/preview-pane.tsx` `PreviewPane` rysuje teraz pełną sekcję „Sprawdź na materiale” z tekstem „Brak materiałów z gotowym tekstem…”, gdy `candidatesFor` dostaje `!handle.ok`. Awaria bazy silnika wygląda jak zwykły pusty panel. |
| OB-173 | still open, extended | Teraz widoczne jako odznaka „Wbudowany” (OB-230). |
| OB-174 | still open | `use-preview-stream.ts` bez zmian, ten sam wzorzec w czacie (OB-222). |
| OB-108 | still open, extended | `counts.invalid` także na Przeglądzie (OB-225). |
| OB-102 | still open, slightly worse | „Następny digest” stoi teraz w pierwszej komórce `MetricStrip`, niezależnie od tego, czy timer jest włączony. |
| OB-198, OB-99 | still open | `ManualRun` `poll` i tekst `EngineState` bez zmian. |
| OB-23 | changed | Granice serwera istnieją. Strona klienta jest otwarta jako OB-210. |
| OB-165–OB-199, OB-202–OB-209 (poza wymienionymi) | not re-checked | Kod `src/core/` i `deploy/` nie zmienił się w tym runie. |

## 8. Metoda i ograniczenia

- **Agenci:** trzech równoległych audytorów obszarów, tylko do odczytu, w zakresie `89b3b8e..a136832`: wizytówka, portal po zalogowaniu, Źródła i Ustawienia.
  - Infrastrukturę przekrojową przejrzałem sam, bo run nie zmienił `src/core/`, `src/proxy.ts`, `src/instrumentation.ts`, `deploy/` ani `next.config.ts`. Model z 2026-11-18 obowiązuje.
  - Z 26 surowych pozycji po scaleniu zostały 22 ustalenia.
  - Scalone duplikaty:
    - „brak kanału klienta / fałszywy tekst” z trzech raportów to OB-210;
    - `ConfirmDelete` `e.message` z dwóch to OB-227;
    - „brak testów stanów zdegradowanych” z dwóch to OB-226;
    - miniatury z dwóch to OB-224.
  - Waga critical dla OB-210 jest moja. Audytorzy dali high, ale zgodnie z rubryką awaria jest **niewidoczna** (brak linii, brak alarmu) w krytycznych przepływach, w tym na publicznej wizytówce.
- **Sprawdzone ręcznie (oznaczone ✔):**
  - tekst w `error.tsx` `ErrorPage`, link „Przegląd”, brak `landing/error.tsx` i `instrumentation-client.ts` (OB-210, OB-212);
  - `action-handler.js` `handleUnrecognizedAction` → `console.warn(err)` (OB-211);
  - gołe `catch` w `recipientsView` i `e.message` w `confirm-delete.tsx` (OB-229, OB-227);
  - `counts.invalid` jest w `dashboard.ts`, a w `src/app`/`src/components` nikt go nie czyta (OB-225);
  - `thread-picker.tsx` `run` i `manual-run.tsx` `start` bez try/catch (OB-221);
  - asercja `>Zaloguj<` i `cache_control` w `portal-local.sh` (OB-213, OB-216);
  - `<form>` bez `method` z `<fieldset disabled>` w `newsletter.tsx` (OB-217).
- **Nie udowodnione (tylko statycznie):**
  - zachowanie strony błędu przy prawdziwym crashu klienta na produkcji;
  - to, co faktycznie trafia do journald przy rozjeździe wersji akcji: jak wygląda tam `console.warn` Nexta i czy `cmd_runs` go tnie;
  - rendering wizytówki za Caddy i jej nagłówki na produkcji;
  - to, czy miniatury ładują się w sieci właściciela;
  - to, czy Enter w formularzu newslettera jest zablokowany w każdej przeglądarce (sprawdzone tylko z kodu i specyfikacji HTML).

  Sond w runtime nie było (§ Autonomous decisions).
- **Przegląd repo (`src/`, bez testów, fixed-string):**

  | Wzorzec | `4eebd99` | `89b3b8e` | `a136832` |
  |---|---|---|---|
  | `catch {` | 89 | 90 | 90 |
  | `catch (` | 132 | 139 | 139 |
  | `.catch(() =>` | 10 | 10 | 10 |
  | `console.error` | 22 | 23 | 23 |
  | `Error(` | 101 | 101 | 101 |
  | `throw new …Error(` z `cause` | 0 | — | 0 |

  Run Signal nie dodał żadnego `catch`. Luki wynikają z braku kanału po stronie klienta i z bramek, a nie z nowych połknięć.

## Autonomous decisions

- **Obszary:** wzięte z argumentów kroku (trzy obszary), bez pytania. Rotacji nie było, bo to nowy kod tego runu. Zmieniłoby to polecenie audytu innych przepływów.
- **Dowód w runtime:** nie uruchomiony, bo polecenie kroku ustalało tryb statyczny (`--runtime` odrzucone). Zmieniłaby to decyzja maintainera o sondzie OB-210/OB-211 (crash klienta, akcja sprzed deployu) w izolowanym worktree przed slice'em poprawek.
- **Audytor infrastruktury:** pominięty, a przegląd przekrojowy zrobiony ręcznie, bo diff nie dotknął warstwy przekrojowej. Zmieniłaby to zmiana w `src/core/`, `src/proxy.ts`, `deploy/` albo `next.config.ts` w zakresie runu.
- **Wagi:**
  - OB-210 dostało critical (uzasadnienie w § 8).
  - OB-211 dostało high, nie critical, bo użytkownik widzi kartę albo tekst błędu (sygnał istnieje, tylko nie dla odpowiadającego).
  - OB-217 dostało low, bo dziś nic nie wysyła.
  - Zmieniłoby to: kanał błędów klienta (OB-210 spada) albo usunięcie `disabled` z newslettera przed backendem (OB-217 rośnie).
- **Numeracja:** nowe ustalenia od OB-210. Wcześniejsze otwarte id zostają pod starym numerem (§ 7) i nie są liczone we `findings`.

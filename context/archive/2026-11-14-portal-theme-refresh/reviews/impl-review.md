<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Nowy wygląd portalu (portal-theme-refresh)

- **Plan**: context/changes/portal-theme-refresh/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-11-15
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | WARNING |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | WARNING |
| Success Criteria | PASS |

Kryteria automatyczne uruchomione 2026-11-15 na `ceea0b4`:
- `pnpm lint`, typegen + `tsc --noEmit` i `pnpm format:check` przechodzą.
- Vitest: 80 plików, 1743 testy, wszystkie zielone.
- `pnpm build` przechodzi; `/login` i `/login/verify` mają nadal oznaczenie ◐.
- Kontrole grep (`max-w-[1440px]`, `top-nav`/`overflow-x-auto`, Source Serif/Sans) nie zwracają nic.
- Wszystkie 4 pliki czcionek to woff2, w folderze jest 68 zrzutów.
- Playwright nie był uruchamiany ponownie. Przy `7f6f00f` dał 25/25 i `ci-local` był zielony; `ceea0b4` zmienia tylko dokumentację.

Elementy Manual mają dowody w `visual-review.md` (akceptacja właściciela, macierz, kontrast).

## Findings

### F1 — „Usunięte źródło”: martwy warunek, zbędny odczyt `sources.yaml` i znaczenie inne niż nazwa

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/core/status/items.ts:98-108, 190-191, 246
- **Detail**:
  - Martwy warunek: `videoLabel` porównuje id kanału (`UC…`) z uchwytami z `sources.yaml`, a schemat wymusza dla uchwytów postać `^@…` (`src/core/config/sources.ts:10`). `handles.has(channelId)` nigdy więc nie jest prawdą.
  - Zbędny odczyt: `readItem` (:246) przy każdym wejściu na stronę materiału czyta i parsuje `sources.yaml` tylko po to, żeby zbudować ten nieużywany zbiór.
  - Znaczenie: `channels.json` nigdy nie jest czyszczony, bo `channel-cache.ts` tylko dopisuje. Kanał usunięty z `sources.yaml` zachowuje swoją etykietę. „Usunięte źródło” pojawia się więc tylko dla kanału, którego cache nigdy nie widział, czyli to „nieznany kanał”, a nie „usunięty”.
  - Plan (faza 3, § 5) definiował etykietę właśnie przez cache, więc kod jest z nim zgodny. Wadę miał już sam plan, a komentarz przy `REMOVED_SOURCE_LABEL` opisuje zachowanie błędnie.
- **Fix A ⭐ Recommended**: Usunąć `handles` i odczyt yaml z `videoLabel`/`build`/`readItem`, a komentarz poprawić na „kanał nieznany w cache uchwytów”.
  - Strength: mniej kodu i jedno I/O mniej na stronę; zachowanie widoczne dla użytkownika się nie zmienia, bo warunek i tak nie działał.
  - Tradeoff: etykieta dalej nie oznacza naprawdę „usuniętego” źródła.
  - Confidence: HIGH — warunek jest martwy na mocy schematu.
  - Blind spot: nie sprawdzono, czy `yamlSources` w `readItem` służy jeszcze czemuś innemu.
- **Fix B**: Zrobić z „usunięte” prawdę: zmapować uchwyty z yaml na id przez cache i oznaczać kanał, którego id nie ma w tym zbiorze.
  - Strength: etykieta mówi to, co obiecuje.
  - Tradeoff: większa zmiana; kanał dopisany do yaml przed pierwszym `fetch` też dostanie etykietę.
  - Confidence: MED — zależy od kompletności cache.
  - Blind spot: zachowanie listy filtrów przy mieszanych źródłach.
- **Decision**: FIXED (Fix A, częściowo) — warunek `handles.has` NIE jest martwy: przed bbbcf92 `collect` zapisywał `source_id` jako uchwyt, a test `items.test.ts:70` (`@other`) tego pilnuje. Kod bez zmian; poprawiony tylko komentarz przy `REMOVED_SOURCE_LABEL` (etykieta = kanał nieznany w cache; wiersze z uchwytem zachowują uchwyt).

### F2 — Test literałów nie łapie części zakazanych form

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: scripts/ui-literals.test.ts:12-17
- **Detail**: Test przepuszcza trzy rodzaje zakazanych literałów:
  - palety Tailwind 4.3: `mauve`, `mist`, `olive`, `taupe`;
  - funkcje kolorów: `lab(`, `lch(`, `hwb(`, `color(`;
  - gołe właściwości w nawiasach `[prop:value]`. Tak w widokach stoi `[overflow-wrap:anywhere]`: `primitives.tsx:72`, `item-row.tsx:48`, `item-detail.tsx:132,167`. Nie ma tu koloru ani długości, ale reguła AGENTS.md mówi „no bracketed arbitrary value”, a wyjątek nie ma zapisanego powodu.
- **Fix**: Dopisać brakujące palety i funkcje do wzorców, łapać gołe `[prop:value]`, a `[overflow-wrap:anywhere]` zamienić na `wrap-anywhere` (jeśli zainstalowany Tailwind go ma) albo dodać jako wyjątek z powodem.
- **Decision**: FIXED — wzorce rozszerzone (hwb/lab/lch/color, palety mauve/mist/olive/taupe, gołe `[prop:value]`); test był czerwony na 4 miejscach, które teraz używają `wrap-anywhere` (w zbudowanym CSS `.wrap-anywhere{overflow-wrap:anywhere}`).

### F3 — Nieopisane odstępstwa od planu (komentarz przełącznika, skrypt motywu, nowy formatter, `proxy.ts`)

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence / Scope Discipline
- **Location**: src/components/reading-desk/theme-toggle.tsx:2-6,21-28; src/components/reading-desk/theme-script.tsx:1,10-11; src/core/status/format.ts:26-33; src/proxy.ts:62
- **Detail**:
  - `theme-toggle.tsx`: `useLayoutEffect` działa przy każdym montowaniu, także w produkcji. Komentarz mówi „only on click and, in development…”, a plan mówił „JS tylko w handlerze kliknięcia”. Efekt jest nieszkodliwy (bez stanu React).
  - `ThemeScript`: wybrany wariant z przewodnika Next to komponent kliencki ze zmiennym `type`, który ma drugi `suppressHydrationWarning` na `<script>`. Plan dopuszczał tylko ten na `<html>`. Wariant jest uzasadniony, ale nigdzie niezapisany.
  - `format.ts`: nowy `formatWarsawShortDay` (z testem) zastępuje planowane `formatWarsawDay`.
  - `proxy.ts`: z matchera zniknął usunięty `reading-desk-mark.svg`, choć plan wyłączał `proxy.ts` z zakresu. Usunięcie zalecał `visual-review.md`; logika bramki się nie zmieniła.
- **Fix**: Poprawić komentarz w `theme-toggle.tsx` (efekt działa przy każdym montowaniu) i dopisać do `plan.md` krótką sekcję „Odstępstwa” z tymi czterema punktami.
- **Decision**: FIXED — komentarz w `theme-toggle.tsx` poprawiony, sekcja „Odstępstwa” dopisana do `plan.md`.

### F4 — Ogólne 404 pokazuje pełną powłokę z „Wyloguj” bez sesji

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/app/not-found.tsx:13-19
- **Detail**:
  - Plan chciał „Wyloguj” w powłoce zawsze, także na 404. Gość bez sesji dociera do tego 404 tylko na ścieżkach, które matcher pomija: brakujący `/fonts/*`, `/_next/static/*`, `/icon.svg`.
  - Żadne dane nie wyciekają. Klik „Wyloguj” przechodzi przez `requireSession` i kończy się przekierowaniem do logowania.
- **Fix**: Zaakceptować jako jest.
- **Decision**: ACCEPTED — zgodne z planem („Wyloguj” zawsze), brak danych; klik przechodzi przez `requireSession`.

### F5 — Dwa zestawy ikon

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/app/dashboard/icons.tsx, src/components/reading-desk/icons.tsx
- **Detail**: Oba pliki definiują trójkąt ostrzeżenia z nieco innym wrapperem `Icon`. Duplikat był już przed tą zmianą, ale gałąź rozbudowała oba pliki.
- **Fix**: Dopisać do follow-upów następnej zmiany (Materiały): scalić w `reading-desk/icons.tsx`.
- **Decision**: DEFERRED — follow-up zmiany Materiały w `change.md`.

### F6 — Przeskok nagłówków h1 → h3 w kartach stanów

- **Severity**: 💬 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/reading-desk/primitives.tsx (`EmptyState`); items/page.tsx, item-detail.tsx `StateCard`, oba not-found
- **Detail**: Karta bez tytułu owija `EmptyState`, którego `h3` stoi tuż pod `h1` strony. Problem był już wcześniej; karty go nie naprawiły.
- **Fix**: Dopisać do follow-upów następnej zmiany (poziom nagłówka `EmptyState` jako prop).
- **Decision**: DEFERRED — follow-up zmiany Materiały w `change.md`.

## Triage

- Fixed: F1 (tylko komentarz; warunek z uchwytami okazał się potrzebny), F2, F3
- Accepted: F4
- Deferred (follow-upy Materiałów): F5, F6

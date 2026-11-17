# Nowy wygląd portalu (portal-theme-refresh) — Implementation Plan

## Overview

Portal dostaje wygląd wybrany przez właściciela 2026-11-14 na tablicy https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco: dwa motywy (ciemny chłodny i jasny, oba z fioletowym akcentem) z przełącznikiem i zapamiętanym wyborem (domyślnie ciemny), Inter z nagłówkami Space Grotesk, karty 16 px, boczny pasek nawigacji i Przegląd z kafelkami. To świadome odejście od `designs/` (kit „biurko do czytania”), który zostaje nietknięty. Zmiana /10x-ui: globalne tokeny + jeden widok (Przegląd) + wspólna powłoka; „Materiały” dostają tylko tokeny i powłokę (ich karty to następna zmiana).

## Current State Analysis

Z `research.md` (zarzuty C1–C5):
- System projektowy istnieje i jest zdrowy: wartości w `src/app/globals.css:7-50`, aliasy `:52-69`, publikacja `@theme inline` `:71-111`; zero klas `dark:` w widokach, zero literalnych kolorów w 9 plikach widoku. Zmiana motywu to podmiana klasy na `<html>`.
- C1: wartości to stara paleta, `--radius: 0.25rem` (`:68`), szeryfy (`:104-105`), kontener `max-w-[1440px]` literałem w 6 miejscach.
- C2: powłoka (TopNav + „Wyloguj” + `<main>`) skopiowana w 5 plikach (`src/app/page.tsx:61-72`, `items/page.tsx:86-97`, `items/[id]/page.tsx:30`, `items/item-not-found.tsx:18`, `not-found.tsx:15`); brak karty i kafelka.
- C3: „Wyloguj” w przewijanym rzędzie (`top-nav.tsx:27,48`) znika przy 400 px (follow-up 9); 404 bez „Wyloguj”.
- C4: `src/app/layout.tsx:8` motyw na sztywno.
- C5: `AGENTS.md:76` każe iść za `designs/`.
- `next.config.ts:12` `cacheComponents: true`: ciasteczko w root layoucie zablokowałoby statyczną powłokę `/login` (`node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md`). Brak CSP (`deploy/caddy/sites/ai-digest-portal.caddy:6-12`), więc skrypt inline działa.

## Desired End State

Każdy ekran za sesją ma ten sam pasek boczny (marka, Przegląd, Materiały; na dole przełącznik motywu i „Wyloguj”), na telefonie pasek nad treścią bez przewijanego rzędu. Oba motywy działają z wartości z `theme-values.md`, wybór przeżywa przeładowanie bez mrugnięcia, domyślnie ciemny; `/login` podąża za zapisanym wyborem. Przegląd: nagłówek, 4 kafelki (Ostatni digest, Następny digest, Do następnego digestu, Źródła), pod nimi karty „Ostatnie przebiegi”, „Kolejka”, „Źródła”. `AGENTS.md` wskazuje nowy kontrakt. Weryfikacja: gate lokalny zielony, Playwright zielony (także nowy spec motywu), zrzuty 1280/400 w obu motywach w `screenshots/`, przegląd wizualny z okiem właściciela.

### Key Discoveries:

- `globals.css:5` wariant `dark` = `.dark` poza `.light` — klasa musi być podmieniana, nigdy dodawana obok.
- `src/core/status/dashboard.ts:43-45` daje `counts`, `lastDigest` (`week`, `sentAt`, `send`), a `page.tsx:25` `nextDigestAt` — kafelki bez zmian w silniku.
- `src/core/status/items.ts:99,109` — usunięty kanał pokazuje surowe id przez `labelFor` (`summarise/channel-label.ts:19-21`); `labelFor` używa też silnik (`run-summarise.ts:86`), więc poprawka 12 tylko w `items.ts`.
- Testy E2E szukają nawigacji i „Wyloguj” po rolach (`tests/e2e/auth.setup.ts`, `items.spec.ts`, `seed.spec.ts`, `portal-boundary.anon.spec.ts`, `run-and-source-status*.spec.ts`) — nazwy dostępne zostają: `nav` „Główna nawigacja”, w niej link marki „AI Digest” do `/` (`seed.spec.ts:17`), linki „Przegląd”/„Materiały”, przycisk „Wyloguj”.
- `tests/e2e/run-and-source-status.spec.ts:41-45` szuka listy przebiegów z „Dzienny” — zostaje.
- Vitest obejmuje `src/core/**`, `deploy/**`, `scripts/**` (`vitest.config.ts`); widoki React nie mają testów jednostkowych, więc zachowanie UI sprawdza Playwright.

## What We're NOT Doing

- Karty filtrów i wierszy „Materiałów” oraz strony materiału jak na tablicy — następna zmiana.
- Kafelek z liczbą całego archiwum („437 / 33 z podsumowaniem”) — decyzja właściciela: kafelki tylko z istniejących danych.
- Zmiany silnika, bazy, tras API, `proxy.ts`, logowania.
- Przełącznik na ekranie logowania; śledzenie motywu systemu (`prefers-color-scheme`).
- Edycja `designs/`, `context/foundation/*` (w tym `autonomous-run.md` — odświeży go `--setup`).
- Nowa zależność npm (czcionki trafiają jako pliki, jak dotąd).
- CSP — brak dziś; jego dodanie w przyszłości musi uwzględnić skrypt motywu (zapis w regule).

## Implementation Approach

Kolejność /10x-ui: środowisko → wartości tokenów → widok → stany → utrwalenie. Motyw: skrypt inline w `<head>` czyta `localStorage` (klucz `ai-digest-theme`, tylko `light`/`dark`), podmienia klasę przed malowaniem; serwer zawsze renderuje `dark`; przełącznik to liść `"use client"` bez Server Action (reguła `requireSession` nietknięta). `localStorage` zamiast ciasteczka: serwer motywu nie potrzebuje, nic nie jedzie z każdym żądaniem. Powłoka to jeden komponent serwerowy z jednym liściem klienckim.

## Critical Implementation Details

- **Timing & lifecycle** — skrypt musi być pierwszym dzieckiem `<head>` i działać synchronicznie; `suppressHydrationWarning` tylko na `<html>`. Ostrzeżenie Reacta o `<script>` w komponencie obejść jak w przewodniku Next (`preventing-flash-before-hydration.md`, wariant `useServerInsertedHTML` albo skrypt w layoucie serwerowym) — wybrać ten, który nie daje ostrzeżenia w `pnpm dev` i działa na `/login` (statyczna powłoka).
- **User experience spec** — przełącznik to przycisk z ikoną i tekstem dostępnym („Motyw jasny”/„Motyw ciemny” — nazwa mówi, na co przełącza) i `aria-pressed` nie jest używane (dwa stany nazwane tekstem); po kliknięciu fokus zostaje na przycisku. Na telefonie przełącznik i „Wyloguj” w rzędzie marki, linki pod nim zawijane (`flex-wrap`), nigdy `overflow-x-auto`.

## Phase 1: Czcionki i plik wartości

Driver: impl

### Overview

Pliki czcionek Inter i Space Grotesk obok obecnych, wartości obu palet zapisane w repo.

### Changes Required:

#### 1. Pliki czcionek

**File**: `public/fonts/`, `public/fonts/manifest.json`

**Intent**: Dodać zmienne woff2 Inter (wagi 400–600) i Space Grotesk (500–600), latin i latin-ext, z licencją OFL, tak jak dodano Source (pobranie paczek `@fontsource-variable/inter` i `@fontsource-variable/space-grotesk` przez `npm pack` do katalogu tymczasowego, skopiowanie tylko woff2 i licencji; bez zależności w `package.json`).

**Contract**: Nowe pliki `inter-{latin,latin-ext}-wght-normal.woff2`, `space-grotesk-{latin,latin-ext}-wght-normal.woff2`, `inter-LICENSE.txt`, `space-grotesk-LICENSE.txt`; `manifest.json` dostaje dwa wpisy z paczką i wersją. Pliki Source Sans 3 i Source Serif 4 zostają do fazy 5.

#### 2. `@font-face`

**File**: `src/app/fonts.css`

**Intent**: Reguły `@font-face` dla obu rodzin w tym samym wzorcu (`font-display: swap`, `unicode-range` latin/latin-ext, `font-weight` zakres zmiennej).

**Contract**: rodziny `"Inter"` i `"Space Grotesk"`.

#### 3. Plik wartości

**File**: `context/changes/portal-theme-refresh/theme-values.md`

**Intent**: Już zapisany przy planowaniu; faza tylko go weryfikuje względem tablicy.

**Contract**: tabela ról → wartości obu motywów.

### Success Criteria:

#### Automated Verification:

- Pliki istnieją i są woff2: `file public/fonts/inter-*.woff2 public/fonts/space-grotesk-*.woff2` pokazuje „Web Open Font Format (Version 2)”
- `pnpm build` przechodzi
- Lint i typecheck: `pnpm lint && pnpm exec next typegen && pnpm exec tsc --noEmit`

#### Manual Verification:

- Licencje OFL obecne i wpisy w `manifest.json` podają paczkę i wersję

---

## Phase 2: Tokeny obu motywów i zapamiętany motyw

Driver: impl

### Overview

Nowe wartości w `globals.css` (C1) i mechanizm motywu w layoucie (C4, część środowiskowa). Po tej fazie wszystkie ekrany mają nowe kolory, czcionki i zaokrąglenia; układ jeszcze stary.

### Changes Required:

#### 1. Wartości tokenów

**File**: `src/app/globals.css`

**Intent**: Wartości `:root,.light` i `.dark` z `theme-values.md`; nowe role `--sidebar`, `--success`, `--warning`, `--shadow-card` publikowane w `@theme inline` (`--color-sidebar`, `--color-success`, `--color-warning`, `--shadow-card`); `--font-sans`/`--font-display`; promienie (`--radius` 10 px, `--radius-lg` 12 px, `--radius-xl` i `--radius-2xl` 16 px); skala tekstu w `@theme`; `--container-page` i szerokość paska. Linia komentarza nad blokiem wartości wskazuje `context/changes/portal-theme-refresh/theme-values.md` jako źródło (po archiwizacji: ścieżka w `context/archive/`).

**Contract**: Nazwy istniejących ról bez zmian (komponenty ich nie zmieniają); `.reading-copy` dostaje własny rozmiar 1rem; `::selection` i focus nadal przez `--accent`/`--ring`.

#### 2. Kontener bez literału

**File**: `src/app/page.tsx:72`, `src/app/items/page.tsx:97`, `src/components/reading-desk/top-nav.tsx:27`, pozostałe wystąpienia `max-w-[1440px]`

**Intent**: `max-w-page` zamiast `max-w-[1440px]` (do fazy 3, gdzie powłoka przejmuje kontener).

**Contract**: zero `max-w-[1440px]` w `src/`.

#### 3. Skrypt motywu i layout

**File**: `src/app/layout.tsx`, nowy `src/components/reading-desk/theme.ts`

**Intent**: Stałe motywu (klucz `ai-digest-theme`, wartości `light|dark`, domyślny `dark`) w jednym module współdzielonym przez skrypt i przełącznik; layout wstawia skrypt w `<head>`, który przy wartości `light` podmienia klasę `dark` na `light`; tytuł strony „AI Digest”.

**Contract**: `<html lang="pl" className="dark" suppressHydrationWarning>`; skrypt w `try/catch` (brak `localStorage` = domyślny); akceptuje dokładnie `light` i `dark`, każda inna wartość = domyślny.

### Success Criteria:

#### Automated Verification:

- Lint, typecheck, Vitest: `pnpm lint && pnpm exec next typegen && pnpm exec tsc --noEmit && node_modules/.bin/vitest run --passWithNoTests`
- `pnpm build` przechodzi, `/login` nadal statyczny w wyniku builda (oznaczenie trasy jak przed zmianą)
- `grep -rn 'max-w-\[1440px\]' src` nic nie zwraca
- Istniejące E2E zielone: `pnpm exec playwright test`

#### Manual Verification:

- `localStorage.setItem("ai-digest-theme","light")` + przeładowanie: jasny motyw bez błysku ciemnego (nagranie albo zwolnione CPU w DevTools)
- Żadne ostrzeżenie hydratacji ani o `<script>` w konsoli `pnpm dev`

---

## Phase 3: Powłoka z paskiem bocznym i Przegląd

Driver: impl

### Overview

Wspólna powłoka zastępuje TopNav na 5 ekranach (C2, C3), przełącznik motywu (C4), Przegląd w kafelkach i kartach (C2), poprawki 9–12.

### Changes Required:

#### 1. Prymitywy

**File**: `src/components/reading-desk/primitives.tsx`

**Intent**: `Card` (sekcja z nagłówkiem, `bg-surface`, `rounded-2xl`, `border`, `shadow-card`) i `StatTile` (etykieta, wartość w `font-display text-display`, opcjonalny opis, ikona). `EmptyState` i `LoadingState` bez linii `border-y` (karta je obramowuje) — usuwa podwójne linie (follow-up 10).

**Contract**: `Card({ title, id?, children, ...section props })`, `StatTile({ label, value, detail? })` — komponenty serwerowe; tylko tokeny.

#### 2. Powłoka i pasek

**File**: nowy `src/components/reading-desk/app-shell.tsx`, nowy `src/components/reading-desk/theme-toggle.tsx`, usunięty `top-nav.tsx` (znak marki przeniesiony), `nav.ts`

**Intent**: `AppShell({ active, children })` renderuje pasek (`nav` „Główna nawigacja”: marka nowym znakiem z tablicy, linki z ikonami, aktywny z `aria-current`, na dole `ThemeToggle` i formularz „Wyloguj” z `logout`) i `<main>` z kontenerem; od `md` pasek po lewej (232 px, `bg-sidebar`, pełna wysokość), poniżej pasek nad treścią: rząd marki z przełącznikiem i „Wyloguj”, linki zawijane. `ThemeToggle` (`"use client"`) renderuje obie wersje etykiety i ikony („Motyw jasny” ze słońcem, „Motyw ciemny” z księżycem), a niewłaściwą ukrywa wariant klasy na `<html>` (`dark:hidden` / ukrycie w `.light`, czyli `display:none` — poza drzewem dostępności), więc render serwera i klienta jest identyczny; JS działa tylko w handlerze kliknięcia: podmienia klasę i zapisuje wybór z modułu `theme.ts`.

**Contract**: nazwy dostępne bez zmian (patrz Key Discoveries), marka to link „AI Digest” do `/`; brak `overflow-x-auto` w nawigacji; „Wyloguj” w powłoce zawsze (także 404); przełącznik bez stanu React w renderze (brak niezgodności hydratacji).

#### 3. Pięć ekranów na powłoce

**File**: `src/app/page.tsx`, `src/app/items/page.tsx`, `src/app/items/[id]/page.tsx`, `src/app/items/item-not-found.tsx`, `src/app/not-found.tsx`

**Intent**: Każdy ekran owija treść w `AppShell` zamiast własnej kopii TopNav, formularza i kontenera.

**Contract**: `<h1>` i `Suspense` zostają na miejscu; zero importów `top-nav`. Stany bez obramowania (po zmianie w prymitywach) na ekranach poza Przeglądem stoją w `Card`: pusta lista i ładowanie na `items/page.tsx`, stany w `items/[id]/page.tsx` i `items/[id]/item-detail.tsx`, `items/item-not-found.tsx`, `not-found.tsx` — żaden ekran nie zostaje z gołym stanem.

#### 4. Przegląd

**File**: `src/app/page.tsx`, `src/app/dashboard/*.tsx`

**Intent**: Nagłówek (etykieta nad `h1` „Przegląd”), rząd 4 kafelków: Ostatni digest (`lastDigest.week`, wysłany/niewysłany, brak = „Jeszcze nie zbudowano”), Następny digest (`formatWarsawDay(next)` · godzina), Do następnego digestu (`counts.total`, opis „<watch> warto obejrzeć”), Źródła (liczba, opis „<n> z błędem” albo „wszystkie OK”); pod spodem karty „Ostatnie przebiegi” (`RunSummary`), „Kolejka” (`QueueSentences`), „Źródła” (`SourceList`) w siatce 2 kolumn od `lg`. Ikony stanów kolorowane rolami `success`/`warning`/`destructive`. Kafelki zależne od `engine` pokazują `EngineState` w trybie busy/unavailable (kafelek Następny digest zawsze).

**Contract**: jeden region `role="status"` jak dziś (`run-summary.tsx:93`); dane tylko z istniejących funkcji `src/core/status/`.

#### 5. Poprawki 11 i 12

**File**: `src/app/dashboard/run-summary.tsx:40,52`; `src/core/status/items.ts:95-110,176-183` + test

**Intent**: 11 — wiersz przebiegu pokazuje tylko polskie słowo (bez `daily`/`friday`/`check`). 12 — wideo, którego id kanału brakuje w **niepustej** mapie cache uchwytów (`channelLabels`), pokazuje „Usunięte źródło” w liście i w opcji filtra źródła, a surowe id najwyżej w `title`; pusta mapa (brak lub uszkodzony `channels.json`) zostawia dzisiejsze zachowanie (id), żeby nie oznaczyć wszystkich filmów; `labelFor` silnika bez zmian. Kanał dodany do `sources.yaml` przed pierwszym `fetch` może do niego pokazać „Usunięte źródło” — akceptowane (fetch codziennie).

**Contract**: `ItemView.source` = „Usunięte źródło” w tym przypadku, `sourceKey` dalej id (wartość filtra działa); nowy przypadek w `src/core/status/items.test.ts`.

### Success Criteria:

#### Automated Verification:

- Lint, typecheck, Vitest (w tym nowy test „Usunięte źródło”): `pnpm lint && pnpm exec next typegen && pnpm exec tsc --noEmit && node_modules/.bin/vitest run --passWithNoTests`
- `pnpm format:check` i `pnpm build`
- `grep -rn 'top-nav\|overflow-x-auto' src` nic nie zwraca
- Skan literałów na plikach widoku (polecenie z /10x-ui, `src/app/**/*.tsx` i `src/components/reading-desk/*.tsx`) nie zwraca kolorów; liczba trafień ≤ stanu z research (7)
- Pełne E2E zielone: `pnpm exec playwright test`

#### Manual Verification:

- Przegląd i Materiały w obu motywach przy 1280 i 400 px wyglądają jak tablica (pasek, kafelki, karty); „Wyloguj” i przełącznik widoczne przy 400 px
- Przełącznik działa z klawiatury, fokus widoczny w obu motywach

---

## Phase 4: Stany i bramka wizualna

Driver: impl

### Overview

Macierz 7 stanów w obu motywach (kitchen sink = zrzuty istniejących ekranów w stanach z seeda E2E), test przeglądarkowy motywu, kontrast.

### Changes Required:

#### 1. Spec motywu

**File**: nowe `tests/e2e/theme.spec.ts` (z sesją) i `tests/e2e/theme.anon.spec.ts` (`/login`)

**Intent**: Po zalogowaniu: domyślnie `html.dark`; klik przełącznika → `html.light` (bez `dark`), przeładowanie → nadal `light` i klasa obecna przy `DOMContentLoaded` (bez mrugnięcia); `/login` w nowym kontekście z `localStorage` `light` (przez `addInitScript`) renderuje `light`; śmieciowa wartość → `dark`.

**Contract**: projekt `chromium` bierze `theme.spec.ts`, projekt `anon` (`*.anon.spec.ts`) bierze `theme.anon.spec.ts`; nazwy po rolach.

#### 2. Zrzuty i przegląd

**File**: `context/changes/portal-theme-refresh/screenshots/`, `reviews/visual-review.md`

**Intent**: Zrzuty Playwright na porcie 3101 (`scripts/portal-local.sh serve 3101`), 1280 i 400 px, oba motywy: Przegląd (pełne dane, brak przebiegów, silnik zajęty/niedostępny, ładowanie), Materiały, strona materiału, 404, logowanie; plus fokus na przełączniku i „Wyloguj”, hover linku. Opis w `visual-review.md` z macierzą 7 stanów.

**Contract**: macierz — default, hover, focus-visible, disabled (przycisk wysyłki logowania w trakcie; reszta N/A z powodem), error (`EngineState` unavailable, błąd przebiegu), empty (brak przebiegów, brak źródeł), loading (`LoadingState`) — każda komórka pokazana albo N/A z powodem, w obu motywach.

#### 3. Kontrast

**File**: `reviews/visual-review.md`

**Intent**: Pomiar kontrastu par tekst/tło, akcent/tekst na akcencie, werdyktów i ringu fokusu w obu motywach; wartości poniżej progu poprawione w `theme-values.md` i `globals.css` razem.

**Contract**: tekst ≥ 4.5:1, ring i obramowania pól ≥ 3:1.

### Success Criteria:

#### Automated Verification:

- `pnpm exec playwright test tests/e2e/theme.spec.ts tests/e2e/theme.anon.spec.ts` zielone, potem pełne `pnpm exec playwright test`
- Zrzuty istnieją: `ls context/changes/portal-theme-refresh/screenshots/*-{dark,light}-{desktop,mobile}.png`

#### Manual Verification:

- Właściciel ogląda zrzuty i żywy portal lokalnie i akceptuje wygląd obu motywów
- Każda komórka macierzy 7 stanów pokazana albo N/A z powodem w `visual-review.md`
- Kontrast w obu motywach spełnia progi

---

## Phase 5: Utrwalenie

Driver: impl

### Overview

Reguła dla agentów (C5), kontrola literałów, sprzątanie starych czcionek.

### Changes Required:

#### 1. Reguła UI

**File**: `AGENTS.md:20,76`, `README.md:21`

**Intent**: Zastąpić „The UI follows `designs/`…” blokiem UI: decyzja właściciela 2026-11-14 i `theme-values.md` jako źródło wartości; tokeny w `src/app/globals.css` (role, `:root,.light`/`.dark`, publikacja w `@theme inline`); komponenty w `src/components/ui/` i `src/components/reading-desk/` (sprawdź przed stworzeniem nowego; `AppShell`, `Card`, `StatTile`); żadnych literalnych kolorów ani wartości w nawiasach w widokach; motyw = podmiana klasy na `<html>` przez skrypt w `<head>` (CSP w przyszłości musi go dopuścić); `designs/` to historyczny kit tylko do odczytu, brakujący ekran nadal DESIGN-GAP. Opis komponentów w Project Structure zaktualizowany. `README.md` bez nieaktualnej wzmianki o Geist/`next/font`.

**Contract**: reguła poza blokiem zarządzanym przez `next dev`; `CLAUDE.md:10` bez zmian.

#### 2. Kontrola literałów

**File**: nowy `scripts/ui-literals.test.ts`

**Intent**: Test Vitest skanuje `src/app/**/*.tsx` i `src/components/reading-desk/*.tsx` wzorcem z /10x-ui (hex, `rgb(`, `oklch(`, klasy palety Tailwind, wartości `-[NNpx|rem]`) i pada z listą plik:linia; jawna lista wyjątków z powodem (np. siatka `item-row.tsx` do następnej zmiany).

**Contract**: wchodzi do gate'u przez istniejący Vitest (`scripts/**/*.test.ts`).

#### 3. Stare czcionki

**File**: `public/fonts/`, `src/app/fonts.css`, `manifest.json`

**Intent**: Usunąć Source Sans 3 i Source Serif 4 (pliki, reguły, licencje, wpisy), jeśli `grep` nie znajduje ich nazw poza tymi plikami.

**Contract**: IBM Plex Mono zostaje.

### Success Criteria:

#### Automated Verification:

- `node_modules/.bin/vitest run scripts/ui-literals.test.ts` zielony; ten sam test z wstawionym `bg-blue-500` w widoku czerwony (sprawdzone i cofnięte)
- `grep -rn 'Source Serif\|Source Sans' src public` nic nie zwraca
- Gate: `scripts/ci-local.sh --no-status <sha>` zielony

#### Manual Verification:

- Reguła w `AGENTS.md` czytelna i zgodna z decyzją właściciela

---

## Testing Strategy

### Unit Tests:

- `items.test.ts`: usunięty kanał przy niepustym cache → „Usunięte źródło” (także w opcji filtra), filtr po id działa; brak `channels.json` → id jak dziś.
- `scripts/ui-literals.test.ts`: skan widoków.

### Integration Tests:

- Pełne Playwright po fazach 2–4; nowy `theme.spec.ts`.

### Manual Testing Steps:

1. `pnpm build && scripts/portal-local.sh serve 3101`, zaloguj się, obejrzyj Przegląd i Materiały w obu motywach przy 1280 i 400 px.
2. Przełącz motyw, przeładuj, przejdź na Materiały i z powrotem — motyw zostaje.
3. Tabulatorem przejdź przez pasek: fokus widoczny na każdym linku, przełączniku i „Wyloguj”.

## Performance Considerations

Dwie nowe zmienne czcionki (~4 pliki woff2) zamiast dwóch starych; skrypt motywu to kilkaset bajtów inline. Bez wpływu na odczyty silnika.

## Migration Notes

Wdrożenie zwykłym deployem obrazu; brak danych do migracji. Wycofanie obrazu przywraca stary wygląd; zapisany `ai-digest-theme` w przeglądarce jest wtedy ignorowany.

## References

- Research: `context/changes/portal-theme-refresh/research.md`
- Wartości: `context/changes/portal-theme-refresh/theme-values.md`
- Tablica: https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco
- Follow-upy 9–12: `context/archive/2026-11-13-item-browse-and-page/follow-ups/review-fixes.md` na gałęzi `docs/human-decisions-2026-11-14` (PR #74)
- Wzorzec bramki: `context/archive/2026-11-13-item-browse-and-page/reviews/visual-review.md`

## Odstępstwa

Zapisane po przeglądzie implementacji (`reviews/impl-review.md`, F3):
- `src/components/reading-desk/theme-script.tsx`: wariant z przewodnika Next to komponent kliencki z `type` zależnym od środowiska (`text/javascript` na serwerze, `text/plain` u klienta). Dlatego ma drugi `suppressHydrationWarning`, na `<script>`. Plan dopuszczał wyjątek tylko na `<html>`.
- `src/components/reading-desk/theme-toggle.tsx`: poza kliknięciem przy każdym montowaniu działa `useLayoutEffect`, który ponownie nakłada zapisany motyw. W dev jest potrzebny po remoncie Strict Mode; w produkcji tylko powtarza skrypt w `<head>` i nie ustawia stanu React.
- `src/core/status/format.ts`: nowy `formatWarsawShortDay` („pt, 20 lis”) z testem dla kafelka „Następny digest” zamiast planowanego `formatWarsawDay`. To czysty formatter, nie logika silnika.
- `src/proxy.ts`: z matchera usunięty `reading-desk-mark.svg` razem z plikiem (zalecenie z `visual-review.md`). Logika bramki bez zmian.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Czcionki i plik wartości

#### Automated

- [x] 1.1 Pliki istnieją i są woff2 — 4b7bb79
- [x] 1.2 `pnpm build` przechodzi — 4b7bb79
- [x] 1.3 Lint i typecheck — 4b7bb79

#### Manual

- [x] 1.4 Licencje OFL obecne i wpisy w `manifest.json` podają paczkę i wersję — 4b7bb79

### Phase 2: Tokeny obu motywów i zapamiętany motyw

#### Automated

- [x] 2.1 Lint, typecheck, Vitest — 14e46d5
- [x] 2.2 `pnpm build` przechodzi, `/login` nadal statyczny — 14e46d5
- [x] 2.3 Zero `max-w-[1440px]` w `src` — 14e46d5
- [x] 2.4 Istniejące E2E zielone — 14e46d5

#### Manual

- [x] 2.5 Jasny motyw po przeładowaniu bez błysku ciemnego — 14e46d5
- [x] 2.6 Brak ostrzeżeń hydratacji i `<script>` w `pnpm dev` — 497c6d3

### Phase 3: Powłoka z paskiem bocznym i Przegląd

#### Automated

- [x] 3.1 Lint, typecheck, Vitest (w tym „Usunięte źródło”) — f1b5956
- [x] 3.2 `pnpm format:check` i `pnpm build` — f1b5956
- [x] 3.3 Zero `top-nav` i `overflow-x-auto` w `src` — f1b5956
- [x] 3.4 Skan literałów bez kolorów, trafień ≤ 7 — f1b5956
- [x] 3.5 Pełne E2E zielone — f1b5956

#### Manual

- [x] 3.6 Przegląd i Materiały w obu motywach 1280/400 jak tablica; „Wyloguj” i przełącznik widoczne przy 400 px — f1b5956
- [x] 3.7 Przełącznik z klawiatury, fokus widoczny w obu motywach — 497c6d3

### Phase 4: Stany i bramka wizualna

#### Automated

- [x] 4.1 Spece motywu (sesja i anon) zielone, potem pełne Playwright — 497c6d3
- [x] 4.2 Zrzuty w obu motywach i szerokościach istnieją — 497c6d3

#### Manual

- [x] 4.3 Właściciel akceptuje wygląd obu motywów — 497c6d3
- [x] 4.4 Macierz 7 stanów kompletna w `visual-review.md` — 497c6d3
- [x] 4.5 Kontrast w obu motywach spełnia progi — 497c6d3

### Phase 5: Utrwalenie

#### Automated

- [x] 5.1 `ui-literals.test.ts` zielony i czerwony na wstawionym literale — 7f6f00f
- [x] 5.2 Brak Source Serif/Sans w `src` i `public` — 7f6f00f
- [x] 5.3 Gate `scripts/ci-local.sh --no-status <sha>` zielony — 7f6f00f

#### Manual

- [x] 5.4 Reguła w `AGENTS.md` czytelna i zgodna z decyzją właściciela — 7f6f00f

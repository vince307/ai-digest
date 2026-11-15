---
date: 2026-11-14T00:00:00+01:00
researcher: Claude (Opus 5.5)
git_commit: f78356ffae607f1e04b99089f5dc3905140c01d1
branch: feat/portal-theme-refresh
repository: ai-digest
topic: "Audyt UI (/10x-ui) widoku „Przegląd” i wspólnej nawigacji przed nowym wyglądem z dwoma motywami"
tags: [research, ui, tokens, theme, navigation, dashboard]
status: complete
last_updated: 2026-11-14
last_updated_by: Claude (Opus 5.5)
---

# Research: audyt UI „Przegląd” i nawigacji pod nowy wygląd

**Git Commit**: f78356f (main) · **Branch**: feat/portal-theme-refresh

## Research Question

Dwukierunkowy audyt (/10x-ui) widoku „Przegląd” (`src/app/page.tsx`, `src/app/dashboard/`) i wspólnej nawigacji (`src/components/reading-desk/top-nav.tsx`) pod decyzję właściciela z `change.md`: dwa motywy z przełącznikiem, boczny pasek, Inter + Space Grotesk, karty 16 px. Do tego: jak dziś działa klasa motywu i jak przełączać motyw bez mrugnięcia w Next.js 16, hosting czcionek, reguły wskazujące `designs/`, follow-upy UI 9–12 z S-03.

## Summary

Repo ma zdrowy system projektowy w wariancie Tailwind 4: wartości w `src/app/globals.css:7-50` (`:root,.light` i `.dark`), aliasy ról w :52-69, publikacja przez `@theme inline` :71-111. Widoki odwołują się do ról; skan literałów na 9 plikach widoku (page, dashboard/*, reading-desk/*, items/page, layout) dał 7 trafień i żadne nie jest kolorem: 6 to szerokości/wysokości w nawiasach (`max-w-[1440px]` ×3 w tym zbiorze, `max-w-[68ch]`, `min-h-[76px]`, `h-[45px]`), 1 to `var(--accent)` w SVG znaku (`top-nav.tsx:17`). Nowy wygląd jest więc w większości zmianą **wartości** tokenów, czcionek i promienia, plus dwie rzeczy strukturalne: wspólna powłoka strony (dziś skopiowana w 5 plikach) i przełącznik motywu (dziś klasa na sztywno). Rekomendowany sposób przełączania: skrypt w `<head>` + liść kliencki, bez czytania ciasteczka w layoucie (Cache Components).

## Charges

| # | Kategoria | Dowód (plik:linia) | Wpływ na użytkownika | Naprawa | Faza |
|---|---|---|---|---|---|
| C1 | Brakujące tokeny (wartości) | `src/app/globals.css:10-49` paleta „biurko do czytania” (ciepłe tła, akcent brąz `#805522`/`#d5ac73`); `:68` `--radius: 0.25rem`; `:104-105` `--font-sans` Source Sans 3, `--font-display` Source Serif 4; kontener `max-w-[1440px]` literałem w `src/app/page.tsx:72`, `top-nav.tsx:27`, `items/page.tsx:97` (6 wystąpień w `src/`) | Właściciel widzi za ciemny, ciepły, szeryfowy portal, którego nie chce; szerokość treści zmieniana w 6 miejscach rozjedzie się przy pierwszej edycji | Nowe wartości w `:root,.light`/`.dark` z tablicy (plik wartości w folderze zmiany), `--radius` 16 px dla kart i 10–12 px dla kontrolek, `--font-sans` Inter, `--font-display` Space Grotesk, token szerokości kontenera | tokeny |
| C2 | Brakujący współdzielony komponent | Powłoka strony (TopNav + formularz „Wyloguj” + `<main>` z kontenerem) skopiowana w `src/app/page.tsx:61-72`, `items/page.tsx:86-97`, `items/[id]/page.tsx:30`, `items/item-not-found.tsx:18`, `not-found.tsx:15-16`; sekcje Przeglądu to gołe listy z liniami (`dashboard/run-summary.tsx:85`, `queue-sentences.tsx:87` `border-y`, `source-list.tsx:21`), brak karty i kafelka statystyk | Boczny pasek trzeba by wkleić 5 razy i ekrany się rozjadą; na Przeglądzie wszystkie informacje mają tę samą wagę, a stykające się linie dają podwójne kreski (follow-up 10) | Jeden komponent powłoki (`AppShell` w `src/components/reading-desk/`) z paskiem bocznym; prymitywy `Card` i `StatTile` w `primitives.tsx`; sekcje Przeglądu w kartach | widok |
| C3 | Przypadkowa architektura (nawigacja) | `top-nav.tsx:27` `overflow-x-auto` na całym rzędzie, a „Wyloguj” w slocie `end` w tym samym rzędzie (`:48`); `not-found.tsx:15` renderuje nawigację bez „Wyloguj” | Na telefonie (400 px) „Wyloguj” jest poza ekranem (follow-up 9); na stronie 404 nie da się wylogować | Pasek boczny: „Wyloguj” i przełącznik motywu w stałej stopce paska, na telefonie pasek nad treścią bez przewijanego rzędu; powłoka zawsze z „Wyloguj” na stronach za sesją | widok |
| C4 | Przypadkowa architektura (motyw) | `src/app/layout.tsx:8` `<html lang="pl" className="dark">` na sztywno; brak kontrolki i zapamiętania; `designs/DESIGN.md:22-23` przewidywał kontrolkę, która „replace the class” i zapamiętuje wybór | Nie da się wybrać jasnego motywu, o który prosi właściciel | Skrypt w `<head>` czyta zapisany wybór (`light`/`dark`, nic innego) i podmienia klasę przed malowaniem; przełącznik jako liść `"use client"` w pasku; `suppressHydrationWarning` tylko na `<html>` | stany/env |
| C5 | Przypadkowa architektura (reguła agenta) | `AGENTS.md:76` „The UI follows `designs/` (read-only); a missing screen or copy is a DESIGN-GAP, never invented”; `context/foundation/autonomous-run.md:102-104,190` bramka wizualna mierzy względem `designs/DESIGN.md`; komentarze „Copied from the Reading Desk kit” (`top-nav.tsx:1-3`, `primitives.tsx:1-3`) | Następny agent (lub autonomiczny run) przywróci starą paletę i szeryfy, bo reguła każe mu iść za `designs/` | Przepisać regułę UI w `AGENTS.md` (tokeny w `globals.css`, komponenty w `src/components/{ui,reading-desk}`, decyzja właściciela 2026-11-14 i plik wartości jako źródło, `designs/` jako historyczny kit tylko do odczytu); `autonomous-run.md` jest dokumentem skilla (`context/foundation/`) — zmiana przez `--setup`, nie ręcznie | utrwalenie |

Odroczone / poza zakresem:
- Follow-up 11 (słowo `daily` po „Dzienny”, `run-summary.tsx:40,52`) i 12 („Usunięte źródło” zamiast surowego id): czysto tekstowe, dotykają tylko Przeglądu — **kandydaci do włączenia** w fazę widoku (tani koszt, ten sam plik); decyzja w planie.
- Ekran „Materiały” i strona materiału: dostają tylko tokeny i powłokę; karty filtrów/wierszy jak na tablicy to następna zmiana (jeden widok na zmianę).
- Ekran logowania (`src/app/login/page.tsx:13`) nie ma nawigacji; podąża za zapisanym motywem, bez przełącznika.

## Detailed Findings

### Tokeny i ich czytelnicy (źródło → widoki)

- Wartości: `globals.css:7-28` (jasny, też `:root`), `:30-50` (ciemny); aliasy shadcn `:52-69`; publikacja `:71-111`. Wariant `dark` to `.dark` poza `.light` (`:5`), więc podmiana klasy na `<html>` z `dark` na `light` przełącza motyw bez zmiany CSS (warunek: stara klasa usunięta, nie dodana obok).
- Skala typografii w `@theme` `:113-133` (`text-display`, `text-h1`, `text-h2`, `text-body` 17 px, `text-small`, `text-mono`) — nazwy ról zostają, mogą dostać nowe wartości.
- Promień: wszystkie `rounded-*` czytają `--radius` (`:107-110`); 21 użyć `font-display`/`rounded-md`/`rounded-lg` w `src/**/*.tsx` dziedziczy nowe wartości bez edycji widoków.
- Focus: `:148-151` globalny `outline: 2px solid var(--ring)` i `--ring: var(--accent)` (`:67`); przycisk ma własny ring (`components/ui/button.tsx:14`). Nowy akcent przesuwa ring — kontrast ringu trzeba sprawdzić w obu motywach osobno.
- Kolory werdyktów: tokeny `--watch-*`, `--skim-*`, `--skip-*` (`:20-25`, `:42-47`) — tablica ma dla nich nowe wartości (fiolet / niebiesko-turkusowy / szary).

### Widok → źródło (Przegląd)

- `src/app/page.tsx:19-56` jeden serwerowy przebieg w `Suspense` (`:74`), `connection()` i `requireSession()` na początku; sekcje: „Następny digest” (`:30-41`), `RunSummary`, `QueueSentences`, `SourceList`, stany `EngineState`.
- Kafelki z tablicy (Ostatni digest, Następny digest, Materiały z podsumowaniem, Źródła) mapują się na dane już czytane: `nextDigestAt` (`:25`), `engine.counts` (`queue-sentences.tsx:24`), `engine.sources` (`page.tsx:47`). „Ostatni digest W46” i „Materiały 437 / 33 z podsumowaniem” trzeba sprawdzić w `src/core/status/dashboard.ts` w planie (czy pola istnieją; jeśli nie, kafelek pokazuje tylko istniejące dane — bez zmian w silniku w tej zmianie).
- Ikony stanów: `src/app/dashboard/icons.tsx` (lokalne SVG), znak marki `top-nav.tsx:13-20`.

### Przełączanie motywu bez mrugnięcia (Next.js 16, Cache Components)

- `next.config.ts:12` `cacheComponents: true`. Dokumentacja: `node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md` — czytanie ciasteczka w root layoucie „forces blocking every segment under the layout” pod Cache Components; zalecenie: odczyt w skrypcie inline w `<head>`, który „runs in `<head>`, so the correct theme is applied before any content is painted”; alternatywa `useServerInsertedHTML` w komponencie klienckim (skrypt tylko przy pierwszym dokumencie, co dla motywu wystarcza).
- Opcja (a) `cookies()` w layoucie: odpada — blokuje statyczną powłokę `/login`, `/login/verify` i not-found, a `<html>` nie da się owinąć w `Suspense`.
- Opcja (b) skrypt + liść kliencki: **rekomendowana**. Zapis wyboru po stronie klienta (`localStorage` albo ciasteczko bez `httpOnly`, `SameSite=Lax`); żadnej Server Action, więc reguła `requireSession` (`src/app/session.ts:15`) nie jest dotknięta i nic z `src/core` nie trafia do klienta.
- CSP: brak nagłówka CSP w `next.config.ts`, `src/proxy.ts` i `deploy/caddy/sites/ai-digest-portal.caddy:6-12`, więc skrypt inline dziś działa. Ryzyko: przyszły CSP bez `'unsafe-inline'`/hasha po cichu wyłączy zapamiętanie — zapisać w runbooku/regule.
- Ostrzeżenie Reacta o `<script>` w komponencie w dev — przewodnik pokazuje obejście; wybór w planie.

### Czcionki

- `src/app/fonts.css` — 12 reguł `@font-face`, `font-display: swap`, woff2 w `public/fonts/` (latin + latin-ext przez `unicode-range`), licencje `public/fonts/*-LICENSE.txt`, pochodzenie w `public/fonts/manifest.json` (np. `@fontsource-variable/source-serif-4` 5.3.1). `next/font` nie jest używany.
- Inter i Space Grotesk dodać tak samo: pliki woff2 zmiennych wersji z `@fontsource-variable/inter` i `@fontsource-variable/space-grotesk` (OFL), latin + latin-ext, licencje i wpis w `manifest.json`; `--font-sans`/`--font-display` w `globals.css:104-105`. IBM Plex Mono zostaje (identyfikatory, tagi). Stare pliki Source można usunąć, gdy nic ich nie czyta (w planie).

### Reguły i dokumenty wskazujące `designs/`

- `AGENTS.md:10` (read-only — zostaje), `AGENTS.md:20` (opis komponentów „copied from `designs/`” — zaktualizować), `AGENTS.md:76` (reguła UI — przepisać, C5), `CLAUDE.md:10` (opis katalogu — zostaje, ewentualnie dopisek o decyzji).
- `context/foundation/autonomous-run.md:102-104,190`, `stack-assessment.md:25,79`, `roadmap.md:71`, `shape-notes.md:188` — dokumenty skilli, nie edytować ręcznie; `autonomous-run.md` odświeżyć przez `/10x-autonomous-run --setup` (już w planach właściciela), reszta historyczna.
- `README.md:21` nieaktualny szablon (Geist, `next/font`) — drobna poprawka przy okazji.

### Follow-upy S-03 9–12

- Zapisane tylko na gałęzi `docs/human-decisions-2026-11-14` (PR #74, commit 3263ae4), plik `follow-ups/review-fixes.md` archiwum item-browse-and-page, sekcja „Added by the owner session (2026-11-14)”. Gałąź `main` (i ta) kończy się na pozycji 8.
- 9: „Wyloguj” poza ekranem przy 400 px — nawigacja (C3). 10: podwójne linie na styku bloków — znika z kartami (C2). 11 i 12: tekst — odroczone/kandydaci.

### Bramka wizualna

- Brak kitchen sinka, `toHaveScreenshot` i trasy styleguide w repo; `playwright.config.ts:33` tylko `screenshot: "only-on-failure"`.
- Poprzednie bramki: zrzuty Playwright na porcie 3101 (`scripts/portal-local.sh serve 3101`), szerokości 1280 i 400, logowanie przez `tests/e2e/auth.setup.ts`; PNG w `context/archive/<change>/screenshots/`, opis w `reviews/visual-review.md`.
- Motyw jasny w zrzutach: ustawić zapisany wybór przed nawigacją (`addInitScript` lub `context.addCookies`).

## Code References

- `src/app/layout.tsx:8` — klasa motywu na sztywno
- `src/app/globals.css:5,7-50,52-69,71-111,148-151` — wariant, wartości, aliasy, publikacja, focus
- `src/app/page.tsx:58-79` — powłoka Przeglądu; `:19-56` dane
- `src/components/reading-desk/top-nav.tsx:22-51` — nawigacja z przewijanym rzędem
- `src/components/reading-desk/primitives.tsx:21-41` — `EmptyState`, `LoadingState`
- `src/app/dashboard/{run-summary,queue-sentences,source-list}.tsx` — sekcje
- `next.config.ts:12` — `cacheComponents: true`
- `src/app/fonts.css`, `public/fonts/manifest.json` — czcionki

## Architecture Insights

- Wariant kontraktu: **istniejący system projektowy** — rozszerzamy `globals.css` i `src/components/{ui,reading-desk}`, bez drugiej palety i bez `shadcn init`.
- Motyw zmienia się wyłącznie na warstwie tokenów: zero klas `dark:` w `src/**/*.tsx` (sprawdzone grepem), więc przełącznik nie wymaga edycji komponentów.
- Strony za sesją ładują dane w `Suspense` po `connection()`; powłoka (pasek) jest statyczna i może zostać poza `Suspense`.

## Historical Context (from prior changes)

- `context/archive/2026-11-13-item-browse-and-page/` — follow-upy 1–8 na `main`, 9–12 na PR #74; `reviews/visual-review.md:31-32,100-102` (V3, V4, Q3, Q4).
- `context/archive/2026-11-13-owner-login-link/`, `2026-11-13-run-and-source-status/` — wcześniejsze bramki wizualne i DESIGN-GAP-y kitu (komentarze w `dashboard/*.tsx`).

## Related Research

- `context/archive/2026-11-13-run-and-source-status/research.md`, `context/archive/2026-11-13-item-browse-and-page/research.md`.

## Open Questions

- „Ostatni digest” jest w `EngineStatus.lastDigest` (`src/core/status/dashboard.ts:45`: `week`, `builtAt`, `sentAt`, `send`); liczniki to `counts` (`:43`, materiały następnego digestu wg werdyktu). Licznik „wszystkie materiały w archiwum / z podsumowaniem” z tablicy nie jest polem `EngineStatus` — w planie: kafelek z istniejących `counts` albo odczyt z istniejącego store'u przeglądania, bez zmiany silnika.
- `localStorage` czy ciasteczko — obie działają w opcji (b); serwer dziś motywu nie potrzebuje.
- Usunięcie starych plików Source Sans/Serif — gdy nic ich już nie czyta.

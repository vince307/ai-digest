<!-- PLAN-REVIEW-REPORT -->
# Plan Review: Nowy wygląd portalu (portal-theme-refresh)

- **Plan**: context/changes/portal-theme-refresh/plan.md
- **Mode**: Deep (ryzykowne twierdzenia sprawdzone grepem w głównym kontekście)
- **Date**: 2026-11-14
- **Verdict**: REVISE → SOUND po poprawkach
- **Findings**: 0 critical, 4 warnings, 1 observation

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| End-State Alignment | PASS |
| Lean Execution | PASS |
| Architectural Fitness | WARNING |
| Blind Spots | WARNING |
| Plan Completeness | WARNING |

## Grounding
Grounding: 7/7 paths ✓ (page, items/page, items/[id]/page, item-not-found, not-found, fonts.css, items.test.ts), symbols ✓ (`labelFor`, `channelLabels`, `EmptyState`, `LoadingState`, `pending`), Progress↔Phase 26/26 ✓, brief↔plan ✓

## Findings

### F1 — Etykieta przełącznika rozjedzie się z motywem przy hydratacji

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Phase 3 — 2. Powłoka i pasek
- **Detail**: Serwer zawsze renderuje `dark`, a `ThemeToggle` „czyta bieżącą klasę `<html>`”. Przy zapisanym `light` pierwszy render klienta musi zgadzać się z serwerem, więc etykieta/ikona albo wywoła błąd hydratacji, albo przez chwilę pokaże zły stan („Motyw jasny” w jasnym motywie).
- **Fix A ⭐ Recommended**: Etykieta i ikona sterowane CSS: przycisk renderuje obie wersje, wariant `dark:`/`.light` ukrywa niewłaściwą (`display:none` usuwa ją też z drzewa dostępności); stan JS tylko w handlerze kliknięcia.
  - Strength: Zero niezgodności hydratacji i zero mrugnięcia, bo o widoku decyduje ta sama klasa co o kolorach.
  - Tradeoff: Dwa elementy tekstu w kodzie przycisku.
  - Confidence: HIGH — wariant `dark` już działa na klasie `<html>` (`globals.css:5`).
  - Blind spot: Sprawdzić czytnikiem nazwy dostępnej po przełączeniu (spec po roli).
- **Fix B**: Render dopiero po zamontowaniu (`useSyncExternalStore` z wartością serwera `null` → neutralny placeholder).
  - Strength: Stan w jednym miejscu JS.
  - Tradeoff: Przycisk pojawia się po hydratacji (przesunięcie, krótki brak kontrolki).
  - Confidence: MED — typowy wzorzec, ale widoczny skok.
  - Blind spot: Zachowanie przy wolnym JS.
- **Decision**: FIXED (owner: zastosuj wszystkie, 2026-11-14)

### F2 — Warunek „Usunięte źródło” sprzeczny i groźny przy braku cache

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Completeness
- **Location**: Phase 3 — 5. Poprawki 11 i 12; Testing Strategy
- **Detail**: Plan każe sprawdzać „nie zna cache uchwytów i nie ma w `sources.yaml`”, ale `sources.yaml` zawiera uchwyty, nie id kanałów (`items.ts:165`), więc bez cache nie da się dopasować id do pliku. Test „kanał w `sources.yaml` bez wpisu w cache → uchwyt jak dziś” jest niewykonalny. Do tego `channelLabels` zwraca pustą mapę przy braku lub uszkodzeniu `channels.json` (`channel-label.ts:7-16`): reguła „brak w cache” nazwałaby wtedy WSZYSTKIE filmy „Usunięte źródło”.
- **Fix**: Warunek: film, którego id brakuje w **niepustej** mapie cache → „Usunięte źródło” (id w `title`); pusta mapa (brak/uszkodzony plik) → zachowanie jak dziś (id). Testy: usunięty kanał przy niepustym cache; brak `channels.json` → id bez zmian; filtr po id nadal działa.
  - Strength: Usuwa niewykonalny warunek i regresję przy braku pliku.
  - Tradeoff: Kanał dodany do `sources.yaml`, ale jeszcze bez wpisu w cache, też dostanie „Usunięte źródło” do pierwszego `fetch` (rzadkie, `fetch` codziennie).
  - Confidence: HIGH — `run-fetch.ts:58` zapisuje cache przy każdym pobraniu.
  - Blind spot: Czy `add-source` od razu wpisuje kanał do cache (`run-add-source.ts:102` sugeruje, że tak).
- **Decision**: FIXED (owner: zastosuj wszystkie, 2026-11-14)

### F3 — Usunięcie linii z `EmptyState`/`LoadingState` dotyka ekranów poza Przeglądem

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architectural Fitness
- **Location**: Phase 3 — 1. Prymitywy
- **Detail**: `EmptyState`/`LoadingState` są używane w 6 plikach poza `primitives.tsx` (`items/page.tsx`, `items/[id]/page.tsx`, `items/[id]/item-detail.tsx`, `items/item-not-found.tsx`, `not-found.tsx`, `engine-state.tsx`); na Materiałach i 404 nie stoją w kartach, więc stracą obramowanie bez zamiennika.
- **Fix**: W fazie 3 stany na ekranach poza Przeglądem owinąć w `Card` (404, brak materiału, pusta lista, ładowanie), żeby żaden ekran nie został z gołym stanem; wymienić te pliki w Changes Required.
- **Decision**: FIXED (owner: zastosuj wszystkie, 2026-11-14)

### F4 — Link marki „AI Digest” nie jest w kontrakcie nazw

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Key Discoveries; Phase 3 — 2. Powłoka i pasek
- **Detail**: `tests/e2e/seed.spec.ts:17` wymaga w nawigacji linku o nazwie „AI Digest”; plan wymienia tylko „Przegląd”, „Materiały”, „Wyloguj”.
- **Fix**: Dopisać do kontraktu: marka w pasku to link do `/` o nazwie dostępnej „AI Digest” wewnątrz `nav` „Główna nawigacja”.
- **Decision**: FIXED (owner: zastosuj wszystkie, 2026-11-14)

### F5 — Spec motywu musi być podzielony na projekt z sesją i `anon`

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Phase 4 — 1. Spec motywu
- **Detail**: Projekt `anon` uruchamia tylko `*.anon.spec.ts`, a `chromium` resztę; jeden plik `theme.spec.ts` nie pokryje `/login` bez sesji.
- **Fix**: `tests/e2e/theme.spec.ts` (sesja) + `tests/e2e/theme.anon.spec.ts` (`/login`); kryterium 4.1 obejmuje oba.
- **Decision**: FIXED (owner: zastosuj wszystkie, 2026-11-14)

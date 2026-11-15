---
change_id: portal-theme-refresh
title: Nowy wygląd portalu: dwa motywy z przełącznikiem i boczny pasek nawigacji
status: archived
created: 2026-11-14
updated: 2026-11-15
archived_at: 2026-11-15T18:15:43Z
---

## Notes

Decyzja właściciela 2026-11-14: portal dostaje dwa motywy, ciemny chłodny i jasny, oba z fioletowym akcentem, oraz przełącznik jasny/ciemny z zapamiętanym wyborem (domyślnie ciemny). Wzór: tablica https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco (ekrany Przegląd i Materiały w obu motywach; kierunek z projektu „Aivora” na Behance wskazanego przez właściciela). To świadome odejście od `designs/` (paleta „biurko do czytania”, szeryfowe nagłówki, domyślny ciemny ciepły); `designs/` zostaje nietknięty (read-only).

Kontrakt (/10x-ui):
- Wariant: istniejący system projektowy. Wartości w `src/app/globals.css` (`:root,.light` i `.dark`, publikowane przez `@theme inline`), komponenty w `src/components/ui/` i `src/components/reading-desk/`. Rozszerzamy, nie zakładamy drugiego systemu.
- Jeden widok: „Przegląd” (`src/app/page.tsx`, sekcje `src/app/dashboard/`), plus globalne tokeny, czcionki (Inter, Space Grotesk, hostowane lokalnie jak obecne), promień 16 px, przełącznik motywu i wspólna nawigacja (`TopNav` zastąpiona bocznym paskiem; używana też w `src/app/items/page.tsx`).
- „Materiały” (karty filtrów i wierszy jak na tablicy) to osobna, następna zmiana; tu dostają tylko nowe tokeny i pasek.
- Wartości obu palet zapisać w folderze zmiany (plik z wartościami i źródłem), regułę UI w `AGENTS.md` (dziś: „The UI follows `designs/`”) przepisać na nowy kontrakt z odnośnikiem do decyzji.
- Kandydaci do dołączenia: follow-upy UI 9–12 z S-03 (dotykają nawigacji).
- Kolejność: przed S-04, interaktywnie (nie w autonomicznym runie), bramka wizualna z okiem właściciela.

Follow-upy dla następnej zmiany (Materiały, decyzja właściciela 2026-11-15):
- `max-w-[68ch]` (szerokość czytanego tekstu, 7 miejsc: `item-detail.tsx` ×6, `primitives.tsx` ×1) → token kontenera; dziś wyjątek w `scripts/ui-literals.test.ts`.
- Siatka `item-row.tsx` (`min-h-[76px]`, `grid-cols-[80px_…]`, `h-[45px]`) → tokeny przy kartach wierszy; dziś wyjątki w tym samym teście.
- Dwa zestawy ikon (`src/app/dashboard/icons.tsx` i `src/components/reading-desk/icons.tsx`, oba z trójkątem ostrzeżenia) → scalić w `reading-desk/icons.tsx` (impl-review F5).
- `EmptyState` daje `h3` tuż pod `h1` strony w kartach bez tytułu → poziom nagłówka jako prop (impl-review F6).

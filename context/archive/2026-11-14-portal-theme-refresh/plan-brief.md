# Nowy wygląd portalu — Plan Brief

> Full plan: `context/changes/portal-theme-refresh/plan.md`
> Research: `context/changes/portal-theme-refresh/research.md`
> Wartości: `context/changes/portal-theme-refresh/theme-values.md`

## What & Why

Właściciel uznał obecny portal za zbyt ciemny i w złym kolorze i wybrał na tablicy (https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco) nowy kierunek: dwa motywy, ciemny chłodny i jasny, oba z fioletowym akcentem, z przełącznikiem. Zmiana odchodzi świadomie od kitu `designs/` i zapisuje to w regułach, żeby kolejny agent nie wrócił do starego wyglądu.

## Starting Point

Portal ma zdrowy system tokenów (`src/app/globals.css`), więc nowe kolory to głównie nowe wartości. Słabe punkty z audytu: motyw na sztywno w layoucie, nawigacja skopiowana w 5 plikach, „Wyloguj” znika na telefonie, Przegląd bez hierarchii (gołe listy z podwójnymi liniami), reguła `AGENTS.md` wiąże z `designs/`.

## Desired End State

Każdy ekran za sesją ma boczny pasek (Przegląd, Materiały, przełącznik motywu, „Wyloguj”), na telefonie nad treścią. Motyw jasny/ciemny działa i jest zapamiętany bez mrugnięcia, domyślnie ciemny. Przegląd ma 4 kafelki i karty sekcji. Materiały dostają nowe kolory i pasek (pełny układ z tablicy w następnej zmianie).

## Key Decisions

| Decyzja | Wybór | Dlaczego |
|---|---|---|
| Kafelki Przeglądu | Ostatni digest, Następny digest, Do następnego digestu, Źródła — tylko istniejące dane | właściciel: bez zmian w silniku; liczba całego archiwum poza zakresem |
| Poprawki 9–12 z S-03 | Wszystkie w tej zmianie | właściciel: te same pliki; 9 i 10 rozwiązuje sam nowy układ |
| Zapis motywu | `localStorage` + skrypt w `<head>`, serwer zawsze `dark` | ciasteczko w layoucie blokuje statyczny `/login` pod Cache Components; serwer motywu nie potrzebuje |
| Przełącznik | Liść kliencki, bez Server Action, brak na ekranie logowania | reguła `requireSession` nietknięta; logowanie podąża za zapisem |
| Czcionki | Inter + Space Grotesk jako pliki w `public/fonts` (OFL), bez zależności npm | ten sam wzorzec co dziś; stare Source usunięte na końcu |
| Zakres widoku | Przegląd + wspólna powłoka; karty Materiałów osobno | zasada /10x-ui: jeden widok na zmianę |
| Utrwalenie | Nowa reguła UI w `AGENTS.md` + test Vitest skanujący literały w widokach | test w gate łapie to, o czym agent zapomni |

## Phases

| # | Faza | Wynik |
|---|---|---|
| 1 | Czcionki i plik wartości | Inter, Space Grotesk w repo; wartości palet zapisane |
| 2 | Tokeny i zapamiętany motyw | Wszystkie ekrany w nowych kolorach; jasny działa po przeładowaniu |
| 3 | Powłoka i Przegląd | Pasek boczny na 5 ekranach, kafelki i karty, poprawki 9–12 |
| 4 | Stany i bramka wizualna | Spec motywu, zrzuty 1280/400 w obu motywach, kontrast, akceptacja właściciela |
| 5 | Utrwalenie | Reguła `AGENTS.md`, test literałów, sprzątanie starych czcionek, gate zielony |

**Prerequisites:** gałąź `feat/portal-theme-refresh`; sieć do rejestru npm na `npm pack` czcionek; port 3101 i 3102 wolne.
**Estimated effort:** średnia zmiana; fazy 3 i 4 największe. Deploy zwykłą ścieżką po scaleniu (przed S-04).

## Risks

- Przyszły CSP bez `'unsafe-inline'`/hasha wyłączy zapamiętanie motywu — zapisane w regule.
- Inter 15 px w czytanym tekście materiału — `.reading-copy` zostaje 1rem; ocenić na bramce.
- Nazwy dostępne nawigacji muszą zostać bez zmian, inaczej padną istniejące testy E2E.

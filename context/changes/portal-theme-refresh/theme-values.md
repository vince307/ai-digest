# Wartości motywów — portal-theme-refresh

Źródło: tablica właściciela https://claude.ai/artifact/RWMC8fw8gKQKguqDXQeMco (wersja 5, 2026-11-14), kierunek A „ciemny chłodny” i B „jasny z fioletem”, akcenty domyślne. Decyzja właściciela 2026-11-14: oba motywy, przełącznik, domyślnie ciemny. Te wartości są jedynym źródłem dla `src/app/globals.css`; zmiana wartości zaczyna się tutaj.

| Token (rola) | Ciemny (`.dark`) | Jasny (`:root, .light`) | Uwagi |
|---|---|---|---|
| `--background` | `#0c0d13` | `#f4f4f8` | tło strony |
| `--sidebar` | `#11121a` | `#ffffff` | nowy: pasek boczny |
| `--nav-active` / `-foreground` | `#1e2030` / `#ecebf5` | `#edeafa` / `#6b4fd8` | nowy: aktywny link paska (jasny: akcent 12% na białym) |
| `--surface` | `#161824` | `#ffffff` | karty |
| `--surface-raised` | `#1e2030` | `#f0eff6` | pola, kafelki ikon, aktywny link (ciemny) |
| `--border` | `#272a3b` | `#e2e1ec` | |
| `--border-strong` | `#686d8a` | `#85819e` | obramowanie pól (≥ 3:1 na `surface`; bramka fazy 4, decyzja właściciela 2026-11-15; było `#3a3e55` / `#cfcbe3`) |
| `--text` | `#ecebf5` | `#1c1b2b` | |
| `--text-muted` | `#a6a5bb` | `#5f5e75` | |
| `--text-faint` | `#a6a5bb` | `#5f5e75` | jak muted (kontrast tekstu) |
| `--accent` | `#b9a6ff` | `#6b4fd8` | fiolet; też `--ring` |
| `--accent-foreground` | `#14111f` | `#ffffff` | |
| `--watch-background` / `-foreground` | `#2a2347` / `#cfc3ff` | `#ece6ff` / `#4c32b5` | „Warto obejrzeć” |
| `--skim-background` / `-foreground` | `#17303a` / `#8fd0e6` | `#e0f0f6` / `#1d5c72` | „Przejrzeć” |
| `--skip-background` / `-foreground` | `#1e2030` / `#a6a5bb` | `#ebebf1` / `#5f5e75` | „Pomiń” |
| `--success` | `#6fd39a` | `#1b7a48` | nowy: stan OK |
| `--warning` | `#f0c46c` | `#8f5a00` | nowy: częściowo / brak wpisów |
| `--destructive` / `-foreground` | `#f29494` / `#14111f` | `#c23b3b` / `#ffffff` | błąd |
| `--shadow-card` | `0 0 #0000` (brak cienia; `none` psuje łączenie z ringami Tailwind) | `0 1px 2px rgba(28,27,43,.06), 0 4px 16px rgba(28,27,43,.04)` | nowy |

Wspólne:

| Token | Wartość | Uwagi |
|---|---|---|
| `--font-sans` | `"Inter", system-ui, sans-serif` | treść |
| `--font-display` | `"Space Grotesk", "Inter", sans-serif` | nagłówki, marka, liczby w kafelkach |
| `--font-mono` | `"IBM Plex Mono", …` | bez zmian |
| `--radius` (kontrolki) | `0.625rem` (10 px) | `rounded-md`; `rounded-lg` 12 px |
| promień kart | `1rem` (16 px) | `rounded-xl`/`rounded-2xl` → 16 px |
| `--container-page` | `1200px` | maks. szerokość treści obok paska (`max-w-page`) |
| pasek boczny | `232px` | `--spacing-sidebar` lub `w-sidebar` |
| `text-body` | `0.9375rem` / 1.6 | 15 px; `.reading-copy` zostaje 1rem |
| `text-small` | `0.8125rem` / 1.45 | 13 px |
| `text-h1` | `2rem` / 1.2, `-0.015em` | 32 px |
| `text-h2` | `1.25rem` / 1.3 | 20 px |
| `text-display` | `2rem` / 1.1 | liczby w kafelkach |

Kontrast (do potwierdzenia narzędziem w fazie 4, próg 4.5:1 dla tekstu, 3:1 dla ringu): ciemny `text-muted` na `background` ≈ 8:1, jasny `text-muted` na `background` ≈ 5.9:1, jasny akcent z białym tekstem ≈ 5.6:1.

# Visual review — `portal-theme-refresh`, phase 4, 2026-11-14 (recaptured 2026-11-15)

Scope: plan Phase 4 „Stany i bramka wizualna” — the 7-state matrix in both themes on the existing screens (Przegląd,
Materiały, strona materiału, 404, logowanie), the theme spec, and contrast against `theme-values.md`. Screenshots:
`../screenshots/<NN>-<screen-state>-<dark|light>-<desktop|mobile>.png` (68 files, desktop 1280 × 900, mobile 400 × 860;
full page unless noted). All 68 were recaptured on 2026-11-15, the same way and under the same names, after the
owner's three fixes (D1, U1, U2 below). The older `screenshots/p2/` and `screenshots/p3/` folders are from phases 2–3 and untouched.

## Method

- Portal: Playwright's own `webServer` (`pnpm build` + `scripts/portal-local.sh serve 3102`, SMTP sink on 3103; both
  free before and after). The plan named port 3101; the capture used the E2E server instead, so the login went through
  the real UI with the sink's link (project `setup`) and no second server was started.
- Engine states through `AI_DIGEST_ENGINE_ROOT` (merged into the `webServer` env), one scratchpad root per run, never
  `data/`, no product code changed:
  - **unavailable**: the engine root does not exist yet (`SQLITE_CANTOPEN`; a failed open is never cached, so the
    later states of the same server still read the root once it exists);
  - **busy**: the seeded populated root copied into place, its `ai-digest.db` held by a node script
    (`locking_mode=EXCLUSIVE` + `BEGIN EXCLUSIVE` + an insert, never committed, killed after; the method of the
    `run-and-source-status` and `item-browse-and-page` gates);
  - **populated**: the E2E seed (`tests/e2e/support/engine-seed.ts`), lock released;
  - **empty**: a second run on a root seeded with `engine-seed.ts <root> empty` (no items, no digest, no `runs.db`).
- Loading: the busy lock fails fast (no 1 s fallback window), so the capture fetched `/` in full through
  `page.route`, cut the HTML at the first `<script>` carrying the dashboard's flight data, and served the rest: the
  browser keeps the Suspense fallback (`LoadingState` „Wczytywanie…”) of the static shell. Viewport screenshot.
- Login pending: the Server Action POST was held in the browser (`page.route`, never continued, aborted with the
  context), so no link was requested and the throttle was untouched. Login error: `/login/verify?token=<43 zeros>` and
  „Zaloguj” → the „nieważny” alert.
- Focus: Tab from the top of the page until the target is focused (toggle, „Wyloguj”, nav link „Materiały”); hover:
  pointer on „Materiały”. Viewport screenshots.
- Theme: a context init script writes `ai-digest-theme` before load; every capture asserted `html` class exactly
  `dark` or `light`.
- The capture spec lived at `tests/e2e/zz-visual-capture.tmp.spec.ts` during the capture and is deleted.

## Screens

| NN | Screen / state | Root |
|---|---|---|
| 01 | `overview-full` — Przegląd, all data (run errors: Dzienny and Kontrola „Błąd”, failing and empty sources) | populated |
| 02 | `overview-no-runs` — Przegląd, no runs, no digest, nothing waiting | empty |
| 03 | `overview-unavailable` — `EngineState` unavailable, tiles „Niedostępne” | missing |
| 04 | `overview-busy` — `EngineState` busy, tiles „Silnik pracuje” | locked |
| 05 | `overview-loading` — Suspense fallback `LoadingState` (viewport) | populated, stream cut |
| 06 | `items` — Materiały, populated list | populated |
| 07 | `items-empty` — „Brak materiałów” | empty |
| 08 | `item-page` — `/items/e2eVidClaim01` | populated |
| 09 | `not-found` — root 404 („Nie ma takiej strony”) | populated |
| 10 | `item-not-found` — `/items/doesNotExist1` | populated |
| 11 | `focus-toggle` — theme toggle focus-visible (viewport) | populated |
| 12 | `focus-logout` — „Wyloguj” focus-visible (viewport) | populated |
| 13 | `focus-navlink` — nav link „Materiały” focus-visible (viewport) | populated |
| 14 | `hover-navlink` — nav link „Materiały” hovered (viewport) | populated |
| 15 | `login` — `/login` | — |
| 16 | `login-pending` — „Wysyłanie…”, button disabled | — |
| 17 | `login-error` — invalid link alert on `/login/verify` | — |

## 7-state matrix

Each cell names the files (`-desktop` and `-mobile` both exist for every name).

| State | Dark | Light |
|---|---|---|
| default | `01-overview-full-dark-*`, `06-items-dark-*`, `08-item-page-dark-*`, `15-login-dark-*` | `01-overview-full-light-*`, `06-items-light-*`, `08-item-page-light-*`, `15-login-light-*` |
| hover | `14-hover-navlink-dark-*` | `14-hover-navlink-light-*` |
| focus-visible | `11-focus-toggle-dark-*`, `12-focus-logout-dark-*`, `13-focus-navlink-dark-*` | `11-focus-toggle-light-*`, `12-focus-logout-light-*`, `13-focus-navlink-light-*` |
| disabled | `16-login-pending-dark-*` (login submit while sending); other controls N/A — the portal is read-only and no other control is ever disabled | `16-login-pending-light-*`; other controls N/A (same reason) |
| error | `03-overview-unavailable-dark-*` (`EngineState` unavailable), `01-overview-full-dark-*` (run „Błąd”, source „Błąd”), `17-login-error-dark-*`, `09-not-found-dark-*`, `10-item-not-found-dark-*` | `03-overview-unavailable-light-*`, `01-overview-full-light-*`, `17-login-error-light-*`, `09-not-found-light-*`, `10-item-not-found-light-*` |
| empty | `02-overview-no-runs-dark-*` (no runs, „Brak” digest), `07-items-empty-dark-*`; „brak źródeł” N/A — `sources.yaml` requires at least one channel (`src/core/config/sources.ts` `.min(1)`), a file without one is a config error and shows unavailable, so the dashboard never renders an empty source list | `02-overview-no-runs-light-*`, `07-items-empty-light-*`; „brak źródeł” N/A (same reason) |
| loading | `05-overview-loading-dark-*` (`LoadingState`); busy (`04-overview-busy-dark-*`) is the engine's own wait state | `05-overview-loading-light-*`; `04-overview-busy-light-*` |

## Contrast (WCAG 2.x relative luminance, values from `theme-values.md`)

Thresholds: text ≥ 4.5:1; focus ring and input borders ≥ 3:1. Computed with a node script over the hex values.

| Pair | Dark | Light |
|---|---|---|
| `text` on `background` | 16.41 ✓ | 15.42 ✓ |
| `text` on `surface` | 14.93 ✓ | 16.92 ✓ |
| `text` on `surface-raised` | 13.62 ✓ | 14.81 ✓ |
| `text` on `sidebar` | 15.79 ✓ | 16.92 ✓ |
| `text-muted` on `background` | 8.06 ✓ | 5.72 ✓ |
| `text-muted` on `surface` | 7.33 ✓ | 6.28 ✓ |
| `text-muted` on `surface-raised` | 6.69 ✓ | 5.50 ✓ |
| `text-muted` on `sidebar` | 7.75 ✓ | 6.28 ✓ |
| `accent-foreground` on `accent` | 8.82 ✓ | 5.62 ✓ |
| `accent` text on `background` (links) | 9.20 ✓ | 5.12 ✓ |
| `accent` text on `surface` | 8.37 ✓ | 5.62 ✓ |
| `nav-active-foreground` on `nav-active` | 13.62 ✓ | 4.75 ✓ |
| `watch-foreground` on `watch-background` | 9.02 ✓ | 7.13 ✓ |
| `skim-foreground` on `skim-background` | 8.11 ✓ | 6.36 ✓ |
| `skip-foreground` on `skip-background` | 6.69 ✓ | 5.29 ✓ |
| `success` on `surface` | 9.63 ✓ | 5.35 ✓ |
| `warning` on `surface` | 10.77 ✓ | 5.78 ✓ |
| `destructive` on `surface` | 7.93 ✓ | 5.27 ✓ |
| `success` on `surface-raised` (run rows) | 8.79 ✓ | 4.68 ✓ |
| `warning` on `surface-raised` | 9.83 ✓ | 5.06 ✓ |
| `destructive` on `surface-raised` | 7.24 ✓ | 4.62 ✓ |
| `destructive` on `background` (login error) | 8.72 ✓ | 4.81 ✓ |
| `destructive-foreground` on `destructive` | 8.36 ✓ | 5.27 ✓ |
| ring (`accent`) vs `background` | 9.20 ✓ | 5.12 ✓ |
| ring (`accent`) vs `surface` | 8.37 ✓ | 5.62 ✓ |
| ring (`accent`) vs `sidebar` | 8.85 ✓ | 5.62 ✓ |
| `border-strong` (`--input`) vs `surface` | 3.48 ✓ (`#686d8a`; was `#3a3e55` 1.68 ✗) | 3.73 ✓ (`#85819e`; was `#cfcbe3` 1.58 ✗) |
| `border-strong` (`--input`) vs `background` | 3.83 ✓ (was 1.85 ✗) | 3.40 ✓ (was 1.44 ✗) |
| `border-strong` (`--input`) vs `surface-raised` | 3.18 ✓ | 3.26 ✓ |

## Do decyzji

Every item was decided by the owner on 2026-11-15 and applied (product code by the coordinator; recaptured here).

- **D1 — obramowanie pól (`--border-strong`, przez `--input`) — zdecydowane 2026-11-15, wprowadzone.** Było poniżej
  3:1 w obu motywach (ciemny `#3a3e55`: 1.68 na `surface`, 1.85 na `background`; jasny `#cfcbe3`: 1.58 / 1.44).
  Wprowadzone propozycje, razem w `theme-values.md` i `src/app/globals.css`: ciemny `#686d8a` (3.48 / 3.83, 3.18 na
  `surface-raised`), jasny `#85819e` (3.73 / 3.40, 3.26 na `surface-raised`). Widoczne w `06-items-*` (pole szukania,
  selekty) i na ramce plakietki „Przejrzeć”.
- **U1 — kafelek „Źródła” — zdecydowane 2026-11-15, wprowadzone.** Bez błędów, ale z niesprawdzonymi źródłami kafelek
  pokazuje ikonę ostrzeżenia i „N bez sprawdzenia” (`02-overview-no-runs-*`: „4 bez sprawdzenia”).
- **U2 — ekran logowania — zdecydowane 2026-11-15, wprowadzone.** Oba formularze (`login-form.tsx`,
  `verify/confirm-form.tsx`) stoją w karcie (`rounded-2xl border bg-surface p-8 shadow-card`) ze wspólnym znakiem
  marki `src/components/reading-desk/brand-mark.tsx` (`15`–`17`).

## Uwagi

- U1 — **poprawione** (2026-11-15). Było: kafelek „Źródła” pokazywał „wszystkie OK” z ikoną sukcesu, gdy żadne
  źródło nie było jeszcze sprawdzone. Teraz `02-overview-no-runs-*`: ikona ostrzeżenia i „4 bez sprawdzenia”; przy
  błędach bez zmian („2 z błędem”, `01-overview-full-*`).
- U2 — **poprawione** (2026-11-15). Było: logowanie ze starym znakiem kitu i bez karty. Teraz `15`–`17` w obu motywach
  i przy 400 px: karta na `surface` z ramką i cieniem (jasny), fioletowy znak marki jak w pasku bocznym; stan
  „Wysyłanie…” (wyłączony) i alert „nieważny” mieszczą się w karcie.
- `public/reading-desk-mark.svg` (stary znak) nie jest już używany przez żadną stronę; usuwa go faza 5. Odwołuje się do
  niego jeszcze tylko wyjątek w `matcher` w `src/proxy.ts` (`reading-desk-mark\.svg$`), który warto usunąć razem z
  plikiem.
- U3 — w stanie „niedostępny” wywołanym brakiem całego katalogu silnika (`03`) karta przebiegów mówi „Brak zapisanych
  przebiegów”, bo brak `runs.db` to `none`. To artefakt sposobu wywołania: na serwerze nieczytelna `ai-digest.db` przy
  istniejącym `runs.db` pokaże przebiegi. Nie wada.
- U4 — w zrzutach pełnostronicowych długich stron (`06-items-*-desktop`) tło paska bocznego kończy się na wysokości
  okna (900 px). Pasek jest przyklejony (`sticky`, wysokość ekranu), więc w przeglądarce towarzyszy przewijaniu;
  to cecha zrzutu `fullPage`, nie układu.
- U5 — `12-focus-logout-*`: przełącznik motywu nad „Wyloguj” ma jeszcze lekko podświetloną ramkę — to 120 ms
  `transition-colors` po utracie fokusu (zrzut tuż po Tab). Ring fokusu sam nie animuje (`focus-visible:transition-none`).
- Fokus widoczny w obu motywach na przełączniku, „Wyloguj” i linku nawigacji (2 px akcent, odstęp 3 px; 9.20/5.12:1 do
  tła); hover linku nawigacji widoczny (`surface-raised`) w obu motywach. 400 px: przełącznik (sama ikona, nazwa
  dostępna zostaje) i „Wyloguj” w rzędzie marki, linki pod nim, bez poziomego przewijania.

## Theme spec

`tests/e2e/theme.spec.ts` (project `chromium`) and `tests/e2e/theme.anon.spec.ts` (project `anon`), risk
`theme-persists`: `pnpm exec playwright test tests/e2e/theme.spec.ts tests/e2e/theme.anon.spec.ts` → 7 passed
(engine-seed, setup, 3 chromium, 2 anon). The full E2E suite was not run in this step.

VISUAL: PASS — every matrix cell captured in both themes at 1280 and 400 px (recaptured 2026-11-15) or N/A with a
reason (disabled beyond the login button, „brak źródeł”); contrast passes everywhere, input borders included after D1;
U1 and U2 fixed and visible in `02`, `15`–`17`.

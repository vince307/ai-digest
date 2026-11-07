# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-11-06

## 1. Strategy

Testy podlegają trzem bezwzględnym zasadom:

1. **Koszt × sygnał.** Wygrywa najtańszy test dający rzeczywisty sygnał dla danego ryzyka. Nie przenosimy testu na wyższą warstwę tylko dlatego, że „wydaje się bezpieczniej”. Nie wywołujemy modelu tam, gdzie regresję wykrywa już deterministyczne sprawdzenie.
2. **Obawy użytkownika są dowodem.** Ryzyka wynikające z tego, czego autor się obawia lub co już go zawiodło, mają taką samą wagę jak linie PRD.
3. **Ryzyka to scenariusze, nie miejsca w kodzie.** Ten plan opisuje, *co może się zepsuć* i *dlaczego uważamy to za prawdopodobne*, na podstawie dokumentów, wywiadu i sygnałów z repozytorium. NIE twierdzi, która linia odpowiada za awarię. Tę wiedzę daje `/10x-research` w każdym etapie wdrożenia. Gdy plan i badanie się różnią, rację ma badanie.

Hot-spot scope used for likelihood weighting: `src/`. Skan pominięty: 1 commit z ostatnich 30 dni, przy progu 5. Prawdopodobieństwo opiera się na roadmapie i wywiadzie.

## 2. Risk Map

Scenariusze awarii, przed którymi projekt musi się chronić, w kolejności wpływ × prawdopodobieństwo. Kolumna Source cytuje dowód, nigdy miejsce w kodzie.

| # | Risk (failure scenario) | Impact | Likelihood | Source (evidence — not anchor) |
|---|-------------------------|--------|------------|--------------------------------|
| 1 | Digest przestaje przychodzić bez żadnego sygnału: wygasł token albo harmonogram nie przeżył restartu lub zmiany środowiska | High | High | wywiad Q1, Q2; PRD FR-012; roadmapa S-07, pytanie 6 |
| 2 | Pozycje giną albo się powtarzają: błędna granica „od poprzedniego digestu” lub kanał pokazujący tylko 15 ostatnich filmów | High | Medium | PRD Vision, FR-003, FR-009 |
| 3 | Błąd jednej pozycji zatrzymuje digest albo pozycja wraca bez końca | High | Medium | PRD NFR, Guardrails, FR-013 |
| 4 | Zewnętrzna zmiana (YouTube, format danych) masowo psuje pozycje, a run wygląda na udany | High | Medium | PRD FR-004, FR-005, Open Question 2 |
| 5 | Zmiana promptu po cichu przesuwa werdykty | Medium | High | wywiad Q3; PRD FR-007, Success Criteria Secondary |
| 6 | Powtórzony run streszcza lub wysyła drugi raz | Medium | Medium | PRD Guardrails, US-01, FR-011 |
| 7 | Token lub hasło skrzynki wycieka do logów, e-maila o błędzie albo repozytorium | High | Low | PRD FR-012; `AGENTS.md` Hard Rules |

Awarie dostawcy (np. niedostępny serwer) należą do monitoringu, nie do testów. Wykrywa je strażnik z ryzyka #1.

### Risk Response Guidance

| Risk | What would prove protection | Must challenge | Context `/10x-research` must ground | Likely cheapest layer | Anti-pattern to avoid |
|------|-----------------------------|----------------|-------------------------------------|-----------------------|-----------------------|
| #1 | Odrzucony token daje e-mail o błędzie; run działa w okrojonym środowisku jak z harmonogramu; brak digestu do piątku 9:00 uruchamia alarm niezależnego strażnika | „Działa ręcznie, więc działa z harmonogramu”; „strażnik żyje, skoro nie alarmuje” | Skąd run bierze środowisko; ścieżka błędu logowania; skąd strażnik wie o wysyłce i czy przeżywa awarię głównego runu | Integracja + smoke na serwerze | Mock, który zawsze się loguje |
| #2 | Każda pozycja trafia do dokładnie jednego digestu, także po nieudanym tygodniu | „Zakres dat wystarczy” | Co wyznacza granicę; moment oznaczenia pozycji jako wysłanej | Integracja na prawdziwej bazie | Oczekiwania skopiowane z kodu |
| #3 | Przy błędzie jednej pozycji digest wychodzi, a po limicie prób pozycja pojawia się raz | „Digest wyszedł, więc obsługa błędów działa” | Stany pozycji; licznik prób | Integracja | Tylko ścieżka bez błędów |
| #4 | Masowa porażka daje wyraźny sygnał, a nie pusty digest | „Pusta lista znaczy brak nowości” | Granice zewnętrzne; próg sygnału | Kontrakt na zapisanych próbkach + smoke | Próbki pisane ręcznie zamiast nagranych |
| #5 | Po zmianie promptu widać różnice werdyktów na stałym zestawie filmów; odpowiedź jest zawsze zgodna ze schematem | „Poprawny JSON to dobry werdykt”; „transkrypt to tylko dane” (może zawierać instrukcje) | Stały zestaw; koszt limitów subskrypcji | Schemat: unit; werdykty: ręczny przegląd na żądanie | Sprawdzanie dosłownego tekstu modelu; wywołania modelu w CI |
| #6 | Drugi run tego samego tygodnia nic nie wysyła, a jawne polecenie wysyła | „Zapis po wysyłce wystarczy” (przerwanie między krokami) | Kolejność wysyłki i zapisu | Integracja | Mock, który nie sprawdza stanu |
| #7 | E-mail o błędzie i logi nie zawierają wartości sekretów | „Komunikat błędu jest bezpieczny” | Co trafia do logów i e-maila | Unit lub integracja | Sprawdzanie tylko nazw zmiennych |

## 3. Phased Rollout

Każdy wiersz otwiera własny folder zmiany przez `/10x-new`. Kolejność wynika z roadmapy, bo testy potrzebują kodu, który chronią; dlatego ryzyko #1 jest na końcu mimo najwyższej oceny.

| # | Phase name | Goal (one line) | Risks covered | Test types | Status | Change folder |
|---|------------|-----------------|---------------|------------|--------|---------------|
| 1 | Fundament i granice pozycji | Runner testów i dowód, że pozycje nie giną ani się nie powtarzają; start od S-01, rozszerzenie przy S-05 | #2, #6 | unit + integration | not started | — |
| 2 | Bezpieczne strojenie promptu | Zmiana promptu pokazuje przesunięcia werdyktów; po S-04 | #5 | unit + manual review | not started | — |
| 3 | Odporność runu | Błędy pozycji i zewnętrzne zmiany nie gubią digestu ani nie są ciche; po S-05 | #3, #4 | integration + contract | not started | — |
| 4 | Sygnał awarii dostarczania | Awaria tokena lub harmonogramu jest widoczna, a sekrety nie wyciekają; przy S-07 i F-02 | #1, #7 | integration + server smoke | not started | — |

## 4. Stack

| Layer | Tool | Version | Notes |
|-------|------|---------|-------|
| unit + integration | Vitest — checked: 2026-11-06 | 5.1.0 | none yet — see Phase 1; lokalne hooki już go zakładają |
| external boundaries | zapisane próbki odpowiedzi | n/a | none yet — see Phase 3 |
| e2e | none | n/a | Faza 1 produktu to CLI bez E2E (`AGENTS.md`) |
| server smoke | none yet | n/a | none yet — see Phase 4 |

**Stack grounding tools (current session):**
- Docs: Context7 — dostępny, nie użyty, bo plan nie zależy od szczegółów API; do użycia przy planowaniu; checked: 2026-11-06
- Search: Exa — dostępny, nie użyty; wersję Vitest sprawdzono w rejestrze npm; checked: 2026-11-06
- Runtime/browser: Claude in Chrome, Playwright — not used; produkt nie ma UI w fazie 1; checked: 2026-11-06
- Provider/platform: GitHub przez `gh` — not used; bramka CI powstaje w roadmapie F-02; checked: 2026-11-06

## 5. Quality Gates

| Gate | Where | Required? | Catches |
|------|-------|-----------|---------|
| lint + typecheck | local; CI po roadmapie F-02 | required | błędy składni i typów |
| unit + integration | local; CI po roadmapie F-02 | required after §3 Phase 1 | regresje logiki |
| post-edit hook | local (agent loop) | recommended after §3 Phase 1 | regresje w czasie edycji |
| przegląd werdyktów na stałym zestawie | local, na żądanie | recommended after §3 Phase 2 | przesunięcia werdyktów po zmianie promptu |
| contract na zapisanych próbkach | local; CI po roadmapie F-02 | required after §3 Phase 3 | zmiana kształtu danych zewnętrznych |
| smoke na serwerze | po wdrożeniu | required after §3 Phase 4 | awarie zależne od środowiska |

## 6. Cookbook Patterns

Każda podsekcja wypełnia się po wdrożeniu danego etapu.

### 6.1 Adding a unit test

- TBD — see §3 Phase 1 for item-boundary pattern.

### 6.2 Adding an integration test

- TBD — see §3 Phase 1 for lost-or-duplicated item pattern on a real database.

### 6.3 Adding a test for a prompt change

- TBD — see §3 Phase 2 for verdict-shift review pattern.

### 6.4 Adding a test for an external boundary

- TBD — see §3 Phase 3 for mass-failure pattern on recorded samples.

### 6.5 Adding a delivery-failure check

- TBD — see §3 Phase 4 for expired-token and missing-digest alarm patterns.

### 6.6 Per-rollout-phase notes

(Uzupełniane po wdrożeniu etapów.)

## 7. What We Deliberately Don't Test

- **Szablon Next.js w `src/app/`** — faza 1 go nie używa. Re-evaluate, gdy ruszy faza 2. (Source: Phase 2 interview Q5.)

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-11-06
- Stack versions last verified: 2026-11-06
- AI-native tool references last verified: 2026-11-06

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive,
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.

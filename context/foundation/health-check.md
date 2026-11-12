---
project: ai-digest
checked_at: 2026-11-12T17:55:00Z
health_status: healthy
context_type: brownfield
language_family: js
stack_assessment_available: true
checks_run:
  - lockfile
  - dependency_audit
  - outdated_deps
  - test_runner
  - ci_cd
  - configuration
audit_findings:
  critical: 0
  high: 0
  moderate: 1
  low: 0
test_runner_detected: true
ci_provider: local CI (scripts/ci-local.sh) + GitHub Actions Deploy
recommended_fixes: 6
---

Kontekst: przed fazą 2 (`context/foundation/prd-v2.md`) — portal web nad istniejącym silnikiem. Faza 1 jest na produkcji (`main` da76ef1).

## Dependency Health

### Lockfile

Status: present (`pnpm-lock.yaml`, ostatnio zmieniony 2026-11-12)
Package manager: pnpm 12.18 (`packageManager` w `package.json`; CI instaluje `--frozen-lockfile`)

### Security Audit

Tool: `pnpm audit --json`
Summary: 0 CRITICAL, 0 HIGH, 1 MODERATE, 0 LOW
Direct vs transitive: jedyne ustalenie jest przechodnie, tylko w narzędziach deweloperskich (nie trafia do obrazu produkcyjnego).

- MODERATE — **minimatch** (przez `eslint-config-next` → `eslint-plugin-import` → `@typescript-eslint/typescript-estree`): potencjalny DoS przez rozdmuchanie globów. Tylko lint; naprawi się aktualizacją `eslint-config-next`.

### Outdated Dependencies

Packages with major version gaps: 3 (wszystkie deweloperskie)

- **typescript**: 5.9.3 → 7.0.2 (2 wersje główne) — TypeScript 7 to natywny kompilator; podnieść osobną zmianą, nie w trakcie fazy 2.
- **eslint**: 9.39.5 → 10.14.0 (1 wersja główna) — zależne od wsparcia `eslint-config-next`.
- **@types/node**: 20.19.43 → 26.6.6 — typy powinny odpowiadać Node 22 z obrazu (`@types/node@22`), nie najnowszemu.

Pozostałe (next 16.4.6, react 19.3.1, nodemailer 10.5.0, tailwindcss 4.3.5 i inne) to poprawki w obrębie wersji — do zrobienia w pierwszym slice'ie fazy 2, który i tak dotyka Next.js.

## Test Suite

Test runner: Vitest 5.1
Tests found: 1167 testów w 51 plikach (`src/core/**`, `deploy/**`, `scripts/**`)
Test execution: passing (ostatni zielony `ci-local` 2026-11-12 na 4d1b9f4 i 050cec5)

Configuration: `vitest.config.ts`
Framework: Vitest 5.1.0; uwaga: ostrzeżenie Vite o `configLoader: 'native'` (plik konfiguracji w ESM ładowany jako CommonJS) — nieszkodliwe dziś.

Brak testów dla `src/app/` (faza 1 nie ma UI) i brak Playwright — E2E dochodzi w fazie 2 razem z UI (CLAUDE.md, `/10x-e2e-setup`).

## CI/CD

Provider: lokalne CI (`scripts/ci-local.sh`, status `ci-local`) + GitHub Actions `Deploy` (po zielonym `ci-local` na `main`)
Configuration: `scripts/ci-local.sh`, `scripts/ci-local/*.sh`, `.github/workflows/{ci,deploy,image}.yml`

| Stage      | Status | Notes                                                       |
|------------|--------|-------------------------------------------------------------|
| Lint       | ✓      | `pnpm lint` (ESLint 9, `eslint-config-next`) + shellcheck, actionlint |
| Test       | ✓      | Vitest, cały zestaw                                         |
| Build      | ✓      | `pnpm build` + budowa i smoke obrazu Docker                 |
| Type check | ✓      | `tsc --noEmit` (z `next typegen`)                            |
| Security   | ✗      | brak `pnpm audit` w bramce i brak automatycznych aktualizacji zależności |

## Configuration

### Medium severity

- **Formatter (`.prettierrc` / `biome.json`)** — brak skonfigurowanego formatera; styl kodu agenta trzyma tylko ESLint. Przy portalu (JSX, Tailwind) rozjazdy formatowania rosną. Fix: dodać Prettier z `prettier-plugin-tailwindcss` i krok `prettier --check` w bramce.

### Low severity

- **`.editorconfig`** — brak; wygoda, nie blokada. Fix: dodać plik z `indent_style = space`, `indent_size = 2`, `end_of_line = lf`.

Obecne: `tsconfig.json` (`strict: true`), `eslint.config.mjs`, `.gitignore`, `.env.example`, `CLAUDE.md`, `AGENTS.md`.

## Stack Assessment Cross-Reference

Stack assessment: `context/foundation/stack-assessment.md`
Agent readiness (from stack-assess): ready-with-compensation

| Quality Gate Gap                     | Health-Check Finding                                                                 | Status      |
|--------------------------------------|--------------------------------------------------------------------------------------|-------------|
| Next.js 16 newer than training data  | AGENTS.md has the "NOT the Next.js you know" block; typecheck + build in the gate catch wrong APIs | Mitigated (partly) |
| Claude Agent SDK little known        | Adapter `src/core/summarise/agent.ts` + tests with a fake `query`; recommended "Claude Agent SDK" rules not yet in AGENTS.md | Gap — compensation not yet written |
| Tailwind 4 config change             | No `tailwind.config.js`; recommended rule not yet in AGENTS.md                       | Gap — compensation not yet written |
| SQLite from two processes            | All access through `src/core/db/` today (engine only); rule not yet in AGENTS.md     | Gap — compensation not yet written |

Werdykt stack-assess `ready-with-compensation` zakłada wpisy kompensacyjne, których jeszcze nie ma w AGENTS.md — patrz poprawka 1.

## Recommended Fixes

### Fix before agent work (Category A)

### 1. Wpisy kompensacyjne fazy 2 w AGENTS.md

**Impact**: bez nich agent przy portalu pisze pod starsze Next.js/Tailwind, zgaduje API Agent SDK i może otworzyć bazę z portalu w sposób, który blokuje przebieg z timera.
**Severity**: high
**Effort**: quick (< 5 min)
**Fix**:

Wklej trzy bloki z `context/foundation/stack-assessment.md` § Recommended Instruction File Additions do `AGENTS.md`. Zrobione 2026-11-12 w tej samej zmianie (sekcje „Phase 2 web app”, „Claude Agent SDK”, „Database access”).

### 2. Formatter dla portalu

**Impact**: kod JSX/Tailwind z kilku sesji agenta rozjeżdża się stylistycznie; recenzje tracą czas na formatowanie.
**Severity**: medium
**Effort**: moderate (15–30 min)
**Fix**:

```bash
pnpm add -D prettier prettier-plugin-tailwindcss
echo '{ "plugins": ["prettier-plugin-tailwindcss"] }' > .prettierrc.json
pnpm exec prettier --check src/app
```

Potem krok `pnpm exec prettier --check .` w `scripts/ci-local/gate.sh`.

### 3. Audyt zależności w bramce

**Impact**: nowa podatność w zależności produkcyjnej (portal wystawia publiczny adres) nie zatrzyma wdrożenia.
**Severity**: medium
**Effort**: quick (< 5 min)
**Fix**:

Dodać do `scripts/ci-local/gate.sh`: `pnpm audit --prod --audit-level high`.

### 4. Poprawki w obrębie wersji przed portalem

**Impact**: next/react/eslint-config-next 16.4.6/19.3.1 zamykają też przechodnie ustalenie minimatch; łatwiej zacząć portal na bieżących wersjach.
**Severity**: low
**Effort**: quick (< 5 min)
**Fix**:

```bash
pnpm up next react react-dom eslint-config-next tailwindcss @tailwindcss/turbopack nodemailer linkedom smtp-server
```

### 5. `@types/node` zgodne z runtime

**Impact**: typy Node 20 przy Node 22 w obrazie — agent może nie widzieć API, które działa, albo użyć takiego, którego nie ma.
**Severity**: low
**Effort**: quick (< 5 min)
**Fix**:

```bash
pnpm add -D @types/node@22
```

### 6. `.editorconfig`

**Impact**: wygoda przy edycji poza agentem.
**Severity**: low
**Effort**: quick (< 5 min)
**Fix**:

```ini
root = true
[*]
indent_style = space
indent_size = 2
end_of_line = lf
insert_final_newline = true
```

### Addressed in upcoming lessons (Category B)

### E2E dla portalu (Playwright)

**Lesson**: `/10x-e2e-setup` (moduł 3) — przy pierwszym slice'ie z UI.
**What you'll do there**: Playwright z `webServer`, seed test logowania i stanu, profil autonomicznego runu z `E2E=on`.

### Wdrożenie portalu

**Lesson**: Sprint Zero z Agentem: infrastruktura, walking skeleton i pierwszy deploy (M1L5) — https://platforma.przeprogramowani.pl/external/10xdevs-3/m1-l5
**What you'll do there**: sposób uruchomienia portalu na VPS obok silnika (publiczny adres z TLS, bez kolizji z drugim projektem), ta sama droga `ci-local` → `Deploy` → verify.

## Summary

Health status: healthy

Projekt jest w dobrej kondycji: lockfile, zero ustaleń HIGH/CRITICAL (jedno MODERATE w narzędziach lint), TypeScript strict, 1167 zielonych testów i bramka CI z lint, typecheck, testami, buildem i smoke obrazu. Główna luka przed fazą 2 to brak wpisów kompensacyjnych w AGENTS.md dla Next.js 16, Agent SDK, Tailwind 4 i dostępu do bazy z dwóch procesów; dochodzą formatter i audyt w bramce.

Next step: dopisać kompensację do AGENTS.md (poprawka 1), potem `/10x-roadmap @context/foundation/prd-v2.md`, żeby otworzyć M-2; poprawki 2–5 zmieszczą się w pierwszym slice'ie M-2.

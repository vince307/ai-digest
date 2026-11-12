---
project: ai-digest
assessed_at: 2026-11-12T17:42:23Z
agent_readiness: ready-with-compensation
context_type: brownfield
stack_components:
  language: TypeScript 5 (strict), Node 22
  framework: Next.js 16.4.5 (App Router) + React 19.3; engine CLI in src/core/ with Claude Agent SDK 0.3.x
  build_tool: next build (Turbopack), Tailwind CSS 4
  test_runner: Vitest 5.1
  package_manager: pnpm 12.18
  ci_provider: local CI (scripts/ci-local.sh, status ci-local) + GitHub Actions Deploy
  deployment_target: Docker image (GHCR) on a VPS, systemd timers
gates_passed: 14
gates_failed: 2
---

Ocena dla fazy 2 (`context/foundation/prd-v2.md`): portal web nad istniejącym silnikiem i bazą. W zakresie zmiany są głównie Next.js App Router (nowy portal), Agent SDK (rozmowa ze streamingiem) i warstwa danych SQLite (nowe tabele, czytanie z dwóch procesów).

## Stack Components

- **Język**: TypeScript 5 z `strict: true` (`tsconfig.json`), Node 22 (obraz i lokalnie). Silnik i portal w jednym repo.
- **Framework web**: Next.js 16.4.5, App Router, React 19.3 (`package.json`, `next.config.ts`). `src/app/` to dziś nieużywany szablon startowy; faza 2 buduje tu portal. Wersja nowsza niż dane treningowe modeli — dokumentacja wersji leży w `node_modules/next/dist/docs/`.
- **Silnik**: CLI w `src/core/` uruchamiany przez `tsx`; `@anthropic-ai/claude-agent-sdk` 0.3.322 (przypięty dokładnie), `better-sqlite3` 13, `zod` 4, `nodemailer` 10, `markdown-it` 15.
- **Style**: Tailwind CSS 4 (`@tailwindcss/turbopack`); shadcn/ui jeszcze niezainstalowany (plan § 8.1, projekt w `designs/`).
- **Build**: `next build` (Turbopack) dla portalu; silnik bez kroku build (`tsx`).
- **Testy**: Vitest 5.1 (`vitest.config.ts`), 51 plików / 1167 testów (`src/core/**`, `deploy/**`, `scripts/**`). Brak Playwright — E2E dochodzi w fazie 2 razem z UI (CLAUDE.md).
- **Menedżer pakietów**: pnpm 12.18 (`packageManager`, `pnpm-lock.yaml`).
- **CI/CD**: bramka `ci-local` (lint, typecheck, Vitest, build, ops-check, image smoke) z `scripts/ci-local.sh`; `Deploy` w GitHub Actions po zielonym `ci-local` na `main`; workflowy `CI`/`Image` tylko ręcznie.
- **Wdrożenie**: obraz Docker w GHCR, uruchamiany na VPS z timerów systemd; konto `ad-deploy`, weryfikacja `scripts/prod-verify.sh`.
- **Pliki instrukcji**: `CLAUDE.md`, `AGENTS.md` (z blokiem „This is NOT the Next.js you know”).

## Quality Gate Assessment

| Component                 | Typed | Convention | Training Data | Documented | Verdict |
|---------------------------|-------|------------|---------------|------------|---------|
| TypeScript 5 (strict)     | ✓     | —          | —             | —          | pass    |
| Next.js 16 App Router     | —     | ✓          | ~             | ✓          | pass (compensated) |
| Claude Agent SDK 0.3.x    | —     | ~          | ✗             | ✓          | pass (compensated) |
| better-sqlite3 13         | —     | —          | ✓             | ✓          | pass    |
| Tailwind CSS 4            | —     | ✓          | ~             | ✓          | pass    |
| Vitest 5                  | —     | —          | ✓             | ✓          | pass    |
| next build / Turbopack    | —     | ✓          | ✓             | ✓          | pass    |

Legend: ✓ = pass, ✗ = fail, ~ = partial, — = not applicable. Zliczenie: 14 spełnionych (w tym 3 częściowe liczone jako spełnione z uwagą), 2 niespełnione (Agent SDK: dane treningowe; Next.js 16: dane treningowe częściowo — liczone jako niespełnione z kompensacją).

### Gate Details

- **Typowanie — TypeScript**: `tsconfig.json` ma `"strict": true`; kod silnika używa `zod` na granicach (schemat streszczenia). Spełnione.
- **Konwencje — Next.js App Router**: routing plikowy w `src/app/`, server components, route handlers — silne konwencje frameworka. Spełnione.
- **Dane treningowe — Next.js 16**: Next.js jest najpopularniejszym frameworkiem React, ale 16.x ma zmiany łamiące względem wersji z danych treningowych (AGENTS.md mówi to wprost). Częściowo — kompensacja już istnieje (blok w AGENTS.md wskazuje `node_modules/next/dist/docs/`).
- **Dokumentacja — Next.js 16**: oficjalna, wersjonowana, dołączona do pakietu (`node_modules/next/dist/docs/01-app`, `02-pages`, `03-architecture`). Spełnione.
- **Konwencje — Agent SDK**: biblioteka, nie framework; silnik ma jeden adapter (`src/core/summarise/agent.ts`, `deps.query(...)` w pętli `for await`), który jest wzorcem. Częściowo.
- **Dane treningowe — Agent SDK**: młoda biblioteka (0.3.x, szybkie wydania); modele znają ją słabo, a rozmowa ze streamingiem i przerwaniem (FR-006) to nowe użycie. Niespełnione.
- **Dokumentacja — Agent SDK**: oficjalna dokumentacja jest aktualna; wersja przypięta w `package.json`. Spełnione.
- **better-sqlite3**: najpopularniejszy synchroniczny sterownik SQLite dla Node, dobra dokumentacja. Spełnione. Uwaga dla fazy 2: dwa procesy (silnik z timera i portal) na jednej bazie — patrz kompensacja.
- **Tailwind 4**: popularny, ale v4 zmienił konfigurację (CSS-first, bez `tailwind.config.js`) względem v3 z danych treningowych. Częściowo, z uwagą; dokumentacja oficjalna aktualna.
- **Vitest 5**: popularny runner z aktualną dokumentacją. Spełnione.

## Gaps & Compensation

1. **Next.js 16 nowszy niż dane treningowe.** Ryzyko: agent pisze kod pod Next 13–15 (stare API cache, `params` synchroniczne, przestarzałe eksporty). Kompensacja już jest w AGENTS.md; dochodzi reguła o konkretnych miejscach w dokumentacji i o tym, że portal nie importuje silnika do kodu klienta.
2. **Claude Agent SDK słabo znany modelom.** Ryzyko: agent wymyśla API, ustawia `ANTHROPIC_API_KEY` albo `--bare`, gubi przerwanie rozmowy lub zjada limit subskrypcji. Kompensacja: jeden adapter jako wzorzec, zakaz klucza API, reguła pierwszeństwa przebiegów silnika z PRD.
3. **Tailwind 4 (częściowo).** Ryzyko: agent tworzy `tailwind.config.js` w stylu v3. Kompensacja: reguła konfiguracji CSS-first.
4. **SQLite z dwóch procesów (uwaga, nie bramka).** Ryzyko: portal blokuje bazę w czasie przebiegu z timera (guardrail „piątkowy digest przychodzi sam”). Kompensacja: reguła o dostępie do bazy wyłącznie przez `src/core/db/`.

### Recommended Instruction File Additions

Do dopisania w `AGENTS.md` (sekcja dla fazy 2), gotowe do wklejenia:

```markdown
## Phase 2 web app (src/app/)

- Next.js 16 App Router only. Before using any Next.js API, read the matching page under `node_modules/next/dist/docs/01-app/` (routing, data fetching, route handlers, caching). Do not use the Pages Router or APIs marked deprecated there.
- Pages are server components by default; add `"use client"` only to leaf components that need state or browser APIs. Never import `src/core/**` into a client component: the engine (SQLite, Agent SDK, mail) runs only on the server.
- Every portal action calls the same engine operation as the CLI (a function exported from `src/core/`), never a copy of its logic (PRD FR-015).
- Every route except the login flow checks the session first; an unauthenticated request gets the login page or 401, never data (PRD Access Control).
- Tailwind CSS 4 is configured CSS-first in `src/app/globals.css` (`@import "tailwindcss"`, `@theme`); do not add `tailwind.config.js`.
- The UI follows `designs/` (read-only); a missing screen or copy is a DESIGN-GAP, never invented.
```

```markdown
## Claude Agent SDK (engine and chat)

- The SDK (`@anthropic-ai/claude-agent-sdk`, pinned exact) is used through one adapter per use; `src/core/summarise/agent.ts` is the pattern (injected `query`, `for await` over messages, errors classified as item vs environment). New uses (chat) get their own adapter beside it with the same shape and tests with a fake `query`.
- Authenticate only with the subscription (`CLAUDE_CODE_OAUTH_TOKEN` or the local login). Never set or read `ANTHROPIC_API_KEY`, never pass `--bare`.
- Chat never runs while a scheduled engine run is active, and stops before the subscription limit the nightly summarise needs (PRD Business Logic Changes); a usage/rate-limit reply ends the chat turn with a visible reason, it is never retried in a loop.
- Do not guess SDK options: read the installed package types (`node_modules/@anthropic-ai/claude-agent-sdk/*.d.ts`) for the pinned version.
```

```markdown
## Database access (engine + portal)

- All SQLite access goes through `src/core/db/` stores; the portal never opens its own connection with different pragmas or writes raw SQL in `src/app/`.
- The portal reads while the engine may be writing: keep portal transactions short, never hold a write transaction across an await, and treat `SQLITE_BUSY` as a visible "engine is running" state, not a crash.
- Schema changes are forward-only migrations in `src/core/db/` that the current and the previous image both tolerate (rollback safety, PRD Constraints).
```

## Summary

Werdykt: **ready-with-compensation**. Stos jest przyjazny agentom: TypeScript strict, Next.js App Router z silnymi konwencjami, Vitest i działająca bramka CI, która już łapie regresje silnika. Luki dotyczą wersji nowszych niż dane treningowe (Next.js 16, Tailwind 4) i młodego Agent SDK, którego faza 2 użyje w nowy sposób (rozmowa ze streamingiem); obie mają konkretną kompensację powyżej, a dla Next.js część już działa w AGENTS.md. Dodatkowa uwaga architektoniczna: portal i silnik dzielą jedną bazę z dwóch procesów — reguła dostępu przez `src/core/db/` chroni guardrail piątkowego digestu.

Następny krok: `/10x-health-check`.

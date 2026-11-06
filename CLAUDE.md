# AI Digest — zasady dla AI

Self-hosted, osobisty tygodniowy digest nowych filmów (YouTube) i wpisów (blogi) od wybranych twórców AI / dev-tooling: pobiera transkrypty, streszcza przez Claude Agent SDK (subskrypcja, bez API key), wysyła Markdown + e-mail. Faza 1 = silnik CLI uruchamiany z crona na VPS (TypeScript/Node). Faza 2 = mała aplikacja web (Next.js) nad tym samym silnikiem i tą samą bazą SQLite. Aplikacja powstaje od zera łańcuchem 10xDevs.

Zasady repo, komendy i konwencje stosu: @AGENTS.md (powstanie przez `/10x-agents-md` po bootstrapie).

## Źródła prawdy

- `ai-digest-2-PLAN.md` — roboczy plan: cele, architektura, moduły, model danych, format digestu, ops, kolejność implementacji (§7 faza 1, §8 faza 2). Główne wejście dla `/10x-shape` i `/10x-prd`.
- `designs/` — projekt UI/UX od designera (faza 2). **Read-only**, gdy się pojawi. Faza 1 nie ma UI.
- `context/foundation/` — PRD, tech-stack, roadmap, test-plan i inne dokumenty bazowe (tworzone i edytowane przez skille; nie pisz ich ręcznie).
- `context/changes/<id>/`, `context/archive/` — zmiany w toku i zarchiwizowane.
- `context/runs/` — dzienniki `/10x-autonomous-run` (gitignored).

## Workflow (10xDevs)

```
/10x-shape → /10x-prd → /10x-tech-stack-selector → /10x-bootstrapper → /10x-agents-md → /10x-roadmap
→ (per slice) /10x-new → /10x-research → /10x-plan → /10x-plan-review → /10x-implement | /10x-tdd → /10x-impl-review → /10x-archive
```

Moduł 3: `/10x-test-plan` → `/10x-tdd`, `/10x-configure-hook`, `/10x-e2e-setup` + `/10x-e2e`, `/10x-observability-audit`.
`/10x-autonomous-run` — stack-agnostic: wszystko projektowe (komendy, porty, DB, deploy) żyje w `context/foundation/autonomous-run.md` + `.env`, wypełnianych wywiadem `/10x-autonomous-run --setup`. Nie edytuj `references/` ani `scripts/` tego skilla pod projekt. Profil nie istnieje jeszcze; wywiad odpalić po `/10x-bootstrapper`, `/10x-configure-hook` i (dla fazy 2) `/10x-e2e-setup`; pierwszy run = dry run jednego slice'a.

## Hooki (`.claude/settings.json`, lokalne)

- PostToolUse Write|Edit: `lint-edited-file.sh` (ESLint na edytowanym pliku), `related-tests.sh` (`vitest related`).
- Stop: `end-of-turn.sh` (ESLint na zmienionych plikach, `tsc --noEmit`, cały Vitest).
- Każdy krok jest no-op, dopóki narzędzie nie istnieje w `node_modules/.bin` — przed bootstrapem hooki nic nie robią. `/10x-configure-hook` dostraja je po `/10x-test-plan`.

## Zasady

- `.claude/` jest lokalne i gitignored — nigdy go nie commituj.
- Commity Conventional Commits po polsku; kod i komentarze po angielsku. Treści dla użytkownika (digest, e-mail, prompty) po polsku, nazwy narzędzi po angielsku (plan §4).
- Faza 1 nie ma E2E (CLI); Playwright dochodzi w fazie 2 razem z UI.
- Jeśli skill pyta o coś, co da się wyczytać z repo — czytaj, nie pytaj.

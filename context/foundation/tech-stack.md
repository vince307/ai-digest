---
starter_id: next
package_manager: npm
project_name: ai-digest
hints:
  language_family: js
  team_size: solo
  deployment_target: self-host
  ci_provider: github-actions
  ci_default_flow: auto-deploy-on-merge
  bootstrapper_confidence: verified
  path_taken: custom
  quality_override: false
  self_check_answers:
    typed: true
    from_official_starter: true
    conventions: true
    docs_current: true
    can_judge_agent: true
  has_auth: false
  has_payments: false
  has_realtime: false
  has_ai: true
  has_background_jobs: true
---

## Why this stack

Rejestr nie ma startera TypeScript dla CLI, więc autor świadomie wybrał Next.js jako bazę repo zamiast minimalnego CLI poza rejestrem. Ten wybór zachowuje działający łańcuch i szkielet gotowy na fazę 2 z tym samym silnikiem i bazą. Kosztem są React, Tailwind i szablon UI, które faza 1 pomija, bo jej Non-Goals wykluczają UI; silnik CLI żyje obok nich, uruchamiany z crona. Next.js przechodzi wszystkie cztery bramki jakości i ma sprawdzone tworzenie szkieletu. Karta startera przewiduje `npm`, a plan projektu zakłada `pnpm`, więc menedżer trzeba nadpisać przy bootstrapie. Wdrożenie to własny VPS, z automatycznym wdrożeniem po scaleniu przez GitHub Actions. Uwierzytelnianie modelu i pozostałe biblioteki są opisane w blokach Forward w `shape-notes.md`.

---
change_id: prod-reinstall-path
title: Reinstalacja deploy/ na serwerze bez maintainera (prod-reinstall-local.sh)
status: archived
created: 2026-11-25
updated: 2026-11-25
archived_at: 2026-11-25T16:52:38Z
---

## Notes

— skrypt scripts/prod-reinstall-local.sh <sha>: reinstalacja deploy/ na serwerze bez maintainera (git archive deploy/ → /root/ai-digest-deploy, install-ops.sh, potem ad-ops status + prod-verify), z blokadami (sha = main = prod, brak aktywnych jednostek, okno piątkowe, timer < 15 min), testy z atrapami ssh/rsync; zgoda właściciela 2026-11-25 „masz zezwolenie na reinstalację deploy/ teraz i w następnych runach”; potem wiersz REINSTALL_CMD w profilu przez /10x-autonomous-run --setup

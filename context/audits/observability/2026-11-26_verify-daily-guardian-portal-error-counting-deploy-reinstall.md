---
type: observability-audit
date: 2026-11-26 02:02
mode: verify
commit: eb42cc2
branch: docs/observability-audit-2026-11-26-verdict-skim
dirty_tree: false
areas: [daily-guardian, portal-error-counting, deploy-reinstall-path]
area_source: verify
runtime_proof: not-run
error_tracker: none (journald + portalLog, onRequestError, process handlers, client channel, daily portal_errors line, daily 09:15 check, OnFailure= mail, ad-ops status/runs, prod-verify, prod-reinstall-local)
previous_report: context/audits/observability/2026-11-25_2039-daily-guardian-portal-error-counting-deploy-reinstall.md
findings: { critical: 0, high: 6, medium: 21, low: 12 }
---

# Weryfikacja audytu 2026-11-25_2039 (strażnik dzienny, liczenie błędów portalu, deploy i reinstalacja)

Ten raport sprawdza ustalenia OB-277–OB-315 z raportu 2026-11-25_2039 na commicie `eb42cc2`, po runie `2026-11-26-verdict-skim`. Run nie pracował nad tymi ustaleniami. Wydał jedną zmianę: `fix:verdict-skim-narrowing` (#126), która dotyka tylko promptów streszczeń i jednego testu.

## 1. TL;DR

- **Wszystkie 39 ustaleń pozostaje otwartych** (6 high, 21 medium, 12 low). Nic nie naprawiono i nic się nie pogorszyło.
- Dowód: `git diff --stat d0d4f63 eb42cc2 -- . ':!context'` zmienia tylko `src/core/prompts/summarise.md`, `src/core/prompts/summarise-post.md` i `src/core/summarise/input.test.ts`. Żaden plik cytowany w raporcie 2026-11-25_2039 się nie zmienił.
- Kolejność poprawek z raportu 2026-11-25_2039 § 6 obowiązuje bez zmian. Pierwsze są OB-300 + OB-301 + OB-303 + OB-304 (wynik i ślad reinstalacji), potem OB-302 (selftest wrappera).

## 2. Zmiany od ostatniego audytu

Sprawdzono ręcznie te miejsca (kod bez zmian od `d0d4f63`):

| Poprzednie id | Status | Dowód na `eb42cc2` |
|---|---|---|
| OB-277 (high) | otwarte | `deploy/ops/ad-ops-root` `cmd_runs`: `alert:6` w pętli `for spec in daily:40 check:48 friday:12 backup:8 alert:6 manual:10`; brak `last-alert-failed`. |
| OB-278 | otwarte | `ai-digest-run.sh` `record_run`: `rm -f "$APP_DIR/last-record-failed" 2>/dev/null \|\| true` przy każdym udanym zapisie. |
| OB-284 | otwarte | `src/core/run-record-run.ts` `MAX_REASONS = 16`, nadmiar powodów → `null` (odmowa). |
| OB-288 (high), OB-289 | otwarte | Brak `setInterval` w `src/core/portal/log.ts` i `process-handlers.ts`; opróżnianie tylko przy `exit`. |
| OB-290 (high) | otwarte | `deploy/engine-line-fixtures.ts` `PORTAL_ERROR_EREs.fault` zna `login_link … db error`, ale nie `login_link send failed`. |
| OB-291 | otwarte | Ta sama ERE: `(share_generate\|settings_preview)=failed reason=error`, bez `auth`. |
| OB-300 (high), OB-301 (high), OB-302 (high), OB-303–OB-307, OB-315 | otwarte | `scripts/prod-reinstall-local.sh`, `deploy/ops/install-ops.sh` bez zmian. |
| OB-279–OB-283, OB-285–OB-287 | otwarte | `deploy/systemd/ai-digest-run.sh` bez zmian. |
| OB-292–OB-299 | otwarte | Pliki portalu i ERE bez zmian. |
| OB-308–OB-314 | otwarte | `scripts/prod-deploy-local.sh`, `prod-verify.sh`, `ad-deploy-root`, `deploy.yml` bez zmian. |

Ustalenia z raportu 2026-11-24_0510, które raport 2026-11-25_2039 zostawił otwarte (OB-248 high, OB-253, OB-254, OB-263–OB-265, OB-267, OB-269, OB-270, OB-273–OB-276) oraz częściowe (OB-255, OB-257 high, OB-261, OB-262, OB-268, OB-177, OB-178 high), też się nie zmieniły. Kod jest ten sam.

## 3. Tabela przed/po

| Obszar | 2026-11-25 (d0d4f63) | 2026-11-26 (eb42cc2) |
|---|---|---|
| Strażnik dzienny (OB-277–OB-287) | 11 otwartych | 11 otwartych |
| Liczenie błędów portalu (OB-288–OB-299) | 12 otwartych | 12 otwartych |
| Deploy i reinstalacja (OB-300–OB-315) | 16 otwartych | 16 otwartych |

## 4. Metoda i ograniczenia

- Weryfikacja statyczna: diff kodu między commitami obu raportów, potem `grep` w pięciu cytowanych miejscach (tabela § 2).
- Harness sond nie istnieje (oba raporty bez `--runtime`), więc nie ma przebiegu przed/po.
- Nie czytano produkcji. Pierwsza linia dzienna z 12 polami (2026-11-26 05:00) nie była jeszcze dostępna w chwili weryfikacji.

## Autonomous decisions

- **Weryfikacja skrócona do diffu i próbki:** prompt kroku mówi „keep the verify brief”, a diff kodu nie dotyka żadnego cytowanego pliku. Pełne ponowne czytanie każdego miejsca byłoby potrzebne, gdyby diff dotknął `deploy/`, `scripts/` lub `src/core/portal/`.
- **Status „otwarte” zamiast „not re-checked”** dla ustaleń poza próbką: plik niezmieniony od commitu raportu to wystarczający dowód.

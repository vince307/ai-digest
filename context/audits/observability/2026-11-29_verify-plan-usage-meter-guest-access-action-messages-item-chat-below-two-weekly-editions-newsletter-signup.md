---
type: observability-audit
date: 2026-11-29 23:35
mode: verify
commit: 9069473
branch: docs/observability-audit-2026-11-29-audit-fixes
dirty_tree: true
areas: [plan-usage-meter, guest-access, action-messages, item-chat-below, two-weekly-editions, newsletter-signup]
area_source: arguments
runtime_proof: not-run
error_tracker: none (portalLog fixed words → journald, onRequestError, process handlers, /api/client-error, daily portal_errors line with the fault and door_failed EREs, engine steps classified by ai-digest-run.sh, OnFailure= → notify-failure mail, daily check, ad-ops status/runs, readiness)
previous_report: context/audits/observability/2026-11-29_plan-usage-meter-guest-access-action-messages-item-chat-below-two-weekly-editions-newsletter-signup.md
findings: { critical: 0, high: 0, medium: 0, low: 0 }
verify_result: { fixed: 8, partial: 12, still_open: 24, total: 44 }
---

# Weryfikacja audytu M-3 po zmianie `audit-m3-fixes` (2026-11-29)

Ten raport sprawdza ponownie 44 ustalenia (OB-345–OB-388) raportu
`2026-11-29_plan-usage-meter-…-newsletter-signup.md` (napisanego na `a6743ad`, PR #141). Między nimi wszedł run
`2026-11-29-audit-fixes`: jedna zmiana `audit-m3-fixes`, PR #144, merge `9069473`, na produkcji. Tryb statyczny, bez
sond w runtime. `dirty_tree: true` oznacza tylko nieskomitowane pliki raportów, kod jest równy `main`.

Nowe problemy, które wprowadziła sama poprawka, są w osobnym raporcie z tego samego kroku
(`2026-11-29_newsletter-unsubscribe-public-doors-store-words-readiness-edition-alarm-reasons.md`, OB-389–OB-406), więc ten
raport nie liczy żadnych nowych ustaleń (`findings` same zera).

## 1. TL;DR

- **Jedyne critical jest naprawione (OB-345).** Błąd magazynu przy wypisie loguje `newsletter_db=error | Name CODE`, a
  `newsletter_unsubscribe=failed` ma osobny licznik `door_failed=` z progiem 1. Jeden nieudany wypis daje doradczy mail
  `portal-errors`.
- **8 naprawionych, 12 częściowo, 24 otwarte.** Wszystkie 24 otwarte były poza zakresem zmiany, więc żadne nie jest regresją.
  Z jedenastu high zmiana w pełni zamknęła cztery (OB-353, OB-354, OB-360, OB-369). Sześć jest częściowo naprawionych:
  OB-346, OB-359, OB-376, OB-377, OB-382, OB-383.
- **Gotowość widzi cztery nowe magazyny (OB-347 naprawione).** Linie `plan_db`, `guests_db`, `newsletter_db`,
  `editions_db` są w readiness, w kluczach `portal_*_db` w `ssh ad-ops status` i w `prod-verify.sh`. Parsery są spójne.
- **Wykrywanie utraty `editions.db` (OB-376) działa tylko, gdy zostaje plik `digest/<w>-2.md`.** Odtworzenie z kopii
  usuwa ten plik, więc przypadek z ustalenia nadal jest cichy (nowe OB-389).
- **Piątek i wtorek nadal nie nazywają najczęstszej awarii.** Porażka SMTP (`failed stage=… marker=…`), błąd składania
  maila, `not tried` i timeout kroku wciąż dają mail bez powodu (OB-377 i OB-337 częściowo).

## 2. Model przechwytywania (bez zmian poza trzema punktami)

Jak w raporcie źródłowym § 2. Zmiany w `9069473`:
- `deploy/systemd/ai-digest-run.sh` `portal_errors_line` drukuje 13 pól (nowe `door_failed=`, próg
  `PORTAL_DOOR_FAILED_MAX=1`). `fault` ERE jest bajtowo równe `deploy/engine-line-fixtures.ts`
  `PORTAL_ERROR_EREs.fault` (sprawdzone ręcznie) i obejmuje teraz `plan|guests|editions_db=error`, `newsletter_*`,
  `guest_admin`, `source_(add|remove)` oraz `login_link send failed`.
- `src/core/portal/readiness.ts` `optionalStoreLines` daje cztery linie informacyjne. Kontrola dzienna alarmuje
  `<name>-db` na każde słowo poza `ok|absent|unknown|DB_TOO_OLD`, a `portal_lost_store` alarmuje `guests-lost` i
  `newsletter-lost` po stemplu `ok`.
- `friday_alerts`/`mode_friday` znają powody `send-not-built`, `send-error`, `edition-uncertain`, `edition-orphaned` i
  `build-failed`, każdy z `FRIDAY_SENTENCE` (`src/core/run-notify-failure.ts`). Test szwu pilnuje równości zbiorów.

## 3. Przed i po (statycznie)

| Kształt awarii | a6743ad | 9069473 |
|---|---|---|
| Błąd zapisu `newsletter.db` przy wypisie | `=failed` bez przyczyny, nieliczone | `newsletter_db=error \| Name CODE` + `door_failed` próg 1 → mail |
| Brak `newsletter.db` przy wypisie | „Adres usunięty”, `unknown` | to samo + `reason=no_store`; kontrola `newsletter-lost` po stemplu `ok` |
| SMTP przy zapisie: ECONNREFUSED/AUTH/TLS | gołe `failed` | `failed smtp= stage= \| Name CODE`, liczone |
| Odmowa przekaźnika na RCPT dla każdego | `rejected`, nieliczone | nadal `rejected`, nieliczone |
| Brak `guests.db` | nic | `guests_db=absent` w readiness; alarm tylko po stemplu `ok` |
| Błąd `plan.db` | „brak odczytu” | „Silnik pracuje”/„Niedostępne”, `plan_db=<state> \| CODE` |
| Zmiana kształtu `rate_limit_event` | nic | `plan_unparsed=` / `plan_db=unparsed`, ale nic ich nie czyta |
| Ucięta odpowiedź czatu | `complete` | `chat_turn=error cause=stop_max_tokens\|empty` |
| Utrata `editions.db` po wtorku (plik `-2.md` zostaje) | zwykły „already sent” | `by=week orphaned=1`, exit 1, `edition-orphaned` |
| To samo po odtworzeniu z kopii | zwykły „already sent” | bez zmian, cicho (OB-389) |
| Niepewne wydanie wtorkowe | exit 1 bez powodu | `edition-uncertain`, powtarza się co przebieg |
| SMTP przy piątkowej wysyłce | exit 1 bez powodu | bez zmian (OB-337) |

## 4. Systemowe przyczyny źródłowe: co się zmieniło

1. **Ręczna lista słów alarmu** (przyczyna 1 źródła): zmniejszona. Doszedł skan emiterów
   `src/core/portal/journal-emitters-scan.test.ts`, ale jego `CALL` pomija nagłówki z `$`, a słowa budowane w
   szablonach sprawdza tylko ręczna lista `TEMPLATES`. Lista nadal może zostać w tyle (OB-390).
2. **Wyjątek zamieniany na słowo wyniku** (przyczyna 2): naprawione dla drzwi newslettera, logowania gościa i odczytu
   planu. Ścieżki właściciela (`removeSubscriberAction`, CLI `remove`, `subscriberCounts`), `planFor` i
   `withUsageRead` nadal gubią przyczynę.
3. **„Brak” i „nieczytelny” jako stan normalny** (przyczyna 3): readiness i kontrola mają teraz słowa. Stemple
   `*-configured` uzbraja tylko kontrola o 09:15, a `editions.db` nie ma stempla.
4. **Stałe listy w readiness** (przyczyna 4): naprawione dla czterech magazynów. `tuesday_enabled` bez zmian (OB-378).
5. **„Gotowe” = `success` SDK** (przyczyna 5): naprawione po stronie serwera (`failedSuccess`). Klient (`runStream`,
   brak granicy panelu) bez zmian.
6. **Wspólne słowa i zbiorniki** (przyczyna 6): `withReadPass` ma parametr `head`, ale `usage.db` i `runs.db` nadal
   logują `engine_db=error`.

## 5. Ustalenia (bez nowych; zob. § 7)

## 6. Zalecana kolejność dalszych poprawek

1. OB-389 (nowe, high): sygnał utraty wydań, który przetrwa odtworzenie z kopii.
2. OB-377/OB-337: powody dla porażki SMTP piątku i wtorku (`send-failed`, `send-uncertain`, `compose-failed`, `timeout`).
3. OB-390: skan emiterów oparty na unii słów, nie na przykładach.
4. OB-383 (reszta) + OB-359 (reszta): próg dzienny dla `rejected`, linia przy `openGuests` → `null`.
5. Reszta otwartych z listy w § 7, w przeglądzie wszystkich audytów.

## 7. Zmiany od ostatniego audytu

| Poprzednie id | Waga | Status | Dowód (stan na `9069473`) |
|---|---|---|---|
| OB-345 | critical | **fixed** | `newsletter/operations.ts` `withWriter` woła `deps.onFault?.(e)`; `door.ts` `handleDoor` podaje `onStoreFault` → `newsletter_db=busy` albo `=error \| Name CODE`; `door_failed` próg 1 (`ai-digest-run.sh` `PORTAL_DOOR_FAILED_MAX`). |
| OB-346 | high | partial | `fault` obejmuje prawie wszystkie emitery. Skan nie widzi emiterów szablonowych (`settings_preview=${outcome}`, `share_generate=${outcome}`, `engine_db=${state}`, `settings_db=${state.state}`); `failed reason=auth\|limit` podglądu i udostępnienia nieliczone (OB-390). |
| OB-347 | medium | **fixed** | `readiness.ts` `optionalStoreLines`; `ad-ops-root` cztery klucze `portal_*_db`; `prod-verify.sh` pętla `mkeys` z `chat_class`; `deploy/readiness-fixtures.ts` `M3Words`. |
| OB-348 | medium | still open | `door.ts` `doorLog`/`signupLog` `dedup:false`; ogon `cmd_runs` bez zmian. |
| OB-349 | low | still open | `public-form.ts` `readBoundedBody` bez zmian. |
| OB-350 | low | still open | Brak `client_guest=`. |
| OB-351 | low | still open | Każde rc `newsletter-prune` doradcze. |
| OB-352 | medium | partial | `withReadPass` ma `head`; plan, guests, newsletter, editions go podają. `db/usage.ts` `withUsageRead` i `status/runs.ts` nadal domyślne `engine_db=error`. |
| OB-353 | high | **fixed** | `usage-card.tsx` `planDetail` czyta `plan.state`, `PLACEHOLDER`, `data-plan-store`. |
| OB-354 | high | **fixed** | `usage/plan.ts` `parsePlanEvent` liczy `unparsed`; `plan_events= plan_unparsed=` w linii `summarise:`; `plan_db=unparsed` w portalu. Konsumenta brak (OB-394), luka przy innych oknach (OB-393). |
| OB-355 | medium | **fixed** | `db/plan.ts` `withPlanRead` zwraca `code`; `status/plan.ts` `readPlanStatus` loguje `plan_db=<state> \| CODE`. |
| OB-356 | medium | still open | `run-summarise.ts` `planFor` nadal `catch { planFailed = true }`. |
| OB-357 | medium | **fixed** | `usage/plan.ts` `usable()` odrzuca złą datę i `utilization > 1.5`. |
| OB-358 | low | still open | `classifyPlanReading` nadal `fresh` dla NaN `observedAt`; uchwyt zapisu przeżywa usunięcie pliku. |
| OB-359 | high | partial | `guests_db=` w readiness, `guests-db` i `guests-lost` w kontroli. `login.ts` `openGuests` → `null` nadal bez linii; magazyn utracony przed pierwszym stemplem `ok` nie alarmuje. |
| OB-360 | high | **fixed** | `login.ts` `guestsFailed` → `guests_db=error op=… \| Name CODE` i `dropGuestsHandle`; osobne `try` w `confirmLoginLink`. |
| OB-361 | medium | partial | Słowa liczone (`login_link send failed`, `guests_db=error`). `login/actions.ts` `after(() => requestLinkForAddress(...))` nadal bez `.catch`. |
| OB-362 | medium | still open | `guests/operations.ts` bez zmian. |
| OB-363 | medium | still open | `db/guests.ts` `guestLinkAllowed` bez zmian. |
| OB-364 | medium | still open | `login.ts` `requestLinkForAddress` nadal jedno `result=ignored role=none`. |
| OB-365 | low | still open | `guests-props.ts`, `session.ts` bez zmian (nieklasyfikowany błąd odczytu ma teraz `guests_db=error`). |
| OB-366 | medium | still open | `settle-action.ts`, `confirm-outcome.ts` bez zmian. |
| OB-367 | medium | still open | `problem-sources.tsx` nie czyta `lastCheckedAt`. |
| OB-368 | low | still open | `status/dashboard.ts` `root === null` bez linii. |
| OB-369 | high | **fixed** | `chat/agent.ts` `failedSuccess` (błąd ostatniej wiadomości asystenta, `stop_reason` `max_tokens\|model_context_window_exceeded\|refusal`, pusty tekst); dziedziczą `share.ts` (`createChatAgent`) i `settings/preview-agent.ts`. |
| OB-370 | medium | still open | `run-stream.ts` `runStream` bez `reader.cancel()` przy `ClientFault`. |
| OB-371 | medium | still open | `chat/status-copy.ts` bez zmian. |
| OB-372 | medium | still open | `turn.ts` `finish` bez `catch` wokół `finishAssistantMessage`. |
| OB-373 | medium | still open | Brak `src/app/items/[id]/error.tsx` i granicy panelu. |
| OB-374 | low | still open | Brak wspólnego id tury. |
| OB-375 | low | partial | Pusty tekst → `error cause=empty`. `run-stream.ts` `bad_frame` nadal nadpisuje `cut`. |
| OB-376 | high | partial | `digest/edition.ts` `orphanedEditions` + `by=week orphaned=1` (build, send, check, exit 1) + `edition-orphaned`. Nie wykrywa odtworzenia z kopii (OB-389), nie odzyskuje pozycji, w kontroli spłaszczone (OB-391). |
| OB-377 | high | partial | Nowe powody `send-not-built`, `send-error`, `edition-uncertain`, `edition-orphaned`, `build-failed`. Bez powodu nadal: `failed stage=… marker=…`, `not tried`, `cannot compose the mail`, `sent but not recorded`, `marker restore failed`, brak konfiguracji poczty, `missed:` z `weekday_gate`, ścieżki `die`, timeout 124/137 kroku wysyłki. |
| OB-378 | medium | still open | `tuesday_enabled` bez zmian. |
| OB-379 | medium | still open | `mode_check` nadal `check-sent-tuesday-exit$LAST_RC`. |
| OB-380 | medium | partial | `editions_db=` w readiness i alarm `editions-db`; `status/dashboard.ts` nadal cichy fallback. |
| OB-381 | low | still open | Brak `check_previous` wt.–czw.; `weekday_gate` exit 1. |
| OB-382 | high | partial | Brak korzenia → `failed reason=no_root` (liczone); brak pliku → `unknown reason=no_store` (nieliczone) + `newsletter-lost` po stemplu `ok`. Magazyn utracony przed stemplem i strona „Adres usunięty” bez zmian. |
| OB-383 | high | partial | `operations.ts`: `rejected` tylko dla `RCPT TO` 550–554; reszta `failed smtp= stage= \| Name CODE` liczona. Odmowa polityki przekaźnika na RCPT dla każdego adresu nadal `rejected`, bez progu. |
| OB-384 | medium | still open | `recordSignup` nadal zapisuje przed wysyłką. |
| OB-385 | medium | still open | Każde `capped` nadal `reason=global`. |
| OB-386 | medium | still open | `public-form.ts` bez zmian. |
| OB-387 | medium | partial | `newsletter_db=(error\|unavailable)` w `fault`; `settings-props.ts` linia bez przyczyny, `confirm=full` nieliczone (OB-395). |
| OB-388 | low | partial | Busy drzwi ma własne słowo. `removeSubscriberAction` bez `onFault`; `reason=config` nadal jako odmowa; brak `backup-people-off`. |
| OB-290 (2026-11-25_2039) | — | **fixed** | `login_link send failed( \|$)` w `fault` (obie kopie), seam. |
| OB-288 (2026-11-25_2039) | — | still open | `portal/log.ts` bez zmian, brak timera opróżniania. |
| OB-333 (2026-11-26) | — | still open | `run-summarise.ts` `catch { usageFailed = true }`; `summarise/agent.ts` gołe `catch {}`. |
| OB-337 (2026-11-26) | — | partial | Jak OB-377. |
| OB-338 (2026-11-26) | — | still open | `digest/render.ts` nadal „Brak nowych pozycji od poprzedniego digestu.” dla pustego wydania. |
| OB-344 (2026-11-26) | — | not changed | Rytm bez zmian. |

Liczby dla OB-345–OB-388: **fixed 8** (345, 347, 353, 354, 355, 357, 360, 369), **partial 12** (346, 352, 359,
361, 375, 376, 377, 380, 382, 383, 387, 388), **still open 24**. Otwarte critical: brak. Otwarte częściowo high:
OB-346, OB-359, OB-376, OB-377, OB-382, OB-383.

## 8. Metoda i ograniczenia

- **Agenci:** trzej weryfikatorzy (5.1–5.3; 5.4–5.5; 5.6–5.7), tylko odczyt, równolegle, na kodzie `9069473`; plan zmiany
  traktowany jako twierdzenie, nie dowód.
- **Sprawdzone ręcznie:** bajtowa równość `fault` ERE w fixtures i wrapperze oraz `PORTAL_DOOR_FAILED_MAX=1` (OB-345);
  regex `CALL` i lista `TEMPLATES` skanu (OB-346/OB-390); `run-backup.ts` `WEEK_FILE` i `orphanedEditions` (OB-376/OB-389).
- **Czego nie udowodniono:** brak sond w runtime. Nie sprawdzono, czy SDK naprawdę zwraca `success` z `stop_reason`
  `max_tokens` (OB-369 wynika z typów). Dziennika produkcji nie czytano. Nie uruchomiono kontroli ani wrappera na
  serwerze; nowe powody `guests-lost`/`newsletter-lost` nie były jeszcze uzbrojone (magazyny `absent` na produkcji).
- **Harness sond:** brak (tryb statyczny).

## Autonomous decisions

- **Tryb:** `--verify` statyczny, bez `--runtime` (prompt kroku, profil § 11 `RUN_AUDIT=static`). Zmieniłoby się
  przy `--runtime`.
- **Nowe ustalenia poprawki** zapisane w osobnym raporcie audytu wąskiego z tego samego kroku, nie tutaj, żeby `findings`
  tego raportu nie mieszały weryfikacji z nowymi lukami. Zmieniłoby się, gdyby następny run czytał tylko raporty `verify`.
- **„Partial” zamiast „fixed”** wszędzie tam, gdzie poprawka zamknęła zakres planu, ale ustalenie w całości nadal ma
  produkcyjną konsekwencję (np. OB-352 „narrow as planned”, OB-383 RCPT). Zmieniłoby się, gdyby właściciel uznał
  zawężony zakres za zamknięcie.
- **`previous_report`** wskazuje weryfikowany raport z PR #141, skopiowany na tę gałąź z
  `docs/observability-audit-2026-11-28-m3`.

---
type: observability-audit
date: 2026-11-12 23:42
mode: audit
commit: 011d6a7
branch: docs/observability-audit-2026-11-12-f01-f02
dirty_tree: false
areas: [portal, db-backup]
area_source: arguments
runtime_proof: not-run
error_tracker: none (kody wyjścia → systemd OnFailure= → ai-digest-alert@ → notify-failure mail z dziennikiem; klasyfikator wrappera; stemple last-daily-ok / last-backup-ok / pull stamp czytane przez piątkową kontrolę; journald; ad-ops status|runs; prod-verify po deployu)
previous_report: context/audits/observability/2026-11-12_1317-source-health-blog-collection-daily-alert.md
findings: { critical: 0, high: 4, medium: 9, low: 11 }
---

# Audyt obserwowalności: portal i kopia bazy (2026-11-12)

Obszary (z argumentów), zamknięcie runu `2026-11-12-f01-f02`:

- **portal** (F-01 `portal-walking-skeleton`, PR #57, merge `544f14e`): pusty portal na serwerze (Next.js standalone, `/api/health`, `ai-digest-portal.service`, Caddy, try-restart w deployu, `ad-ops status portal=`, prod-verify). Kod: `src/app/`, `next.config.ts`, `Dockerfile` (etap portal-build), `deploy/systemd/ai-digest-portal.service`, `deploy/systemd/ai-digest-run.sh` `mode_portal`, `deploy/caddy/`, `deploy/ops/ad-deploy-root` `portal_restart`, `deploy/ops/ad-ops-root` `portal_state`, `scripts/prod-verify.sh`, `scripts/image-smoke.sh`, `scripts/portal-local.sh`.
- **db-backup** (F-02 `db-offsite-backup`, PR #58, merge `011d6a7`): komenda `backup`, tryb `backup` wrappera i timer, publikacja przez roota, konto `ad-backup` (list/get/ack), pull na urządzeniu domowym, bramkowany check backup/pull. Kod: `src/core/run-backup.ts`, `src/core/db/backup.ts`, `deploy/systemd/ai-digest-run.sh` (`mode_backup`, `publish_backup`, `prune_backups`, `mode_check`, `stamp_line`), `deploy/systemd/ai-digest-backup.{service,timer}`, `deploy/ops/ad-backup`, `deploy/ops/install-ops.sh`, `deploy/home/ai-digest-pull.{sh,service,timer}`, `src/core/run-notify-failure.ts`.

Tryb statyczny (polecenie kroku zamykającego, profil `RUN_AUDIT=static`). Nic nie było uruchamiane na serwerze, na `data/`, w Dockerze ani przeciw prawdziwemu SMTP.

## 1. TL;DR

- **Zdrowie portalu jest mierzone, ale między deployami nikt go nie czyta.** Docker ustawia `State.Health`. Czytają go tylko `portal_restart` w deployu, `ad-ops status` na żądanie i `prod-verify` po deployu. Zawieszony Next (proces żyje, `unhealthy`) nie restartuje się, nie wysyła maila i nie trafia do kontroli. Pierwszym i jedynym sygnałem jest rollback przy następnym deployu, a ten cofa też silnik (OB-15).
- **Czyste wyjście 143 wyłącza portal po cichu.** `SuccessExitStatus=130 143` razem z `Restart=on-failure` i bez `PartOf=docker.service`: `docker stop` albo restart dockerd daje jednostkę `inactive (dead)` bez restartu i bez `OnFailure=` (OB-16).
- **Kopia bazy alarmuje głośno na serwerze.** Każda ścieżka wyjścia ≥ 1 kończy się mailem (brak `SuccessExitStatus=1`, `lock busy` = exit 3, stempel zapisywany dopiero po publikacji). Monitoring da się jednak wyłączyć ruchem operatora: `systemctl disable` timera kopii wyłącza naraz `timer_line`, `backup_ok` i `pull_ok`, a piątkowa kontrola drukuje tylko `backup=not-enabled` z kodem 0 (OB-28, rozszerza FU-1).
- **Przyczyna zostaje tam, gdzie osoba reagująca nie patrzy.** Pi zapisuje przyczynę tylko w swoim dzienniku użytkownika. `ad-backup` loguje wyłącznie odrzucenia, a `ad-ops runs` odfiltrowuje wiersz przyczyny silnika (OB-29, OB-31). Mail kontroli przy przeterminowanej kopii nazywa niewłaściwą przyczynę (OB-33).
- **Kopia „poprawna” nie znaczy „użyteczna”.** Sprawdzane są integralność, wersja schematu, sumy i nazwy plików. Pusty albo skurczony DB i brak `digest/` przechodzą jako sukces, a rotacja wypycha dobre kopie (OB-30).
- **0 CRITICAL.** Portal jest dziś pustą stroną, jeszcze niewłączoną na serwerze. Każda awaria kopii po stronie serwera wysyła mail. Cztery HIGH dotyczą sygnałów, które znikają bez awarii procesu.

## 2. Model przechwytywania

Bez zmian względem `2026-11-12_0239` § 2 i `2026-11-12_1317` § 2 (brak trackera; kod wyjścia → `OnFailure=ai-digest-alert@%n.service` → `ai-digest-run alert` → `notify-failure` z dziennikiem wywołania; journald jako jedyny magazyn logów; piątkowa `ai-digest-check` jako watchdog na tym samym hoście). Dodatki z tego runu:

- **Portal.** `ai-digest-portal.service`: `ExecStart=/usr/local/sbin/ai-digest-run portal`, `Restart=on-failure`, `RestartSec=5`, `StartLimitBurst=5`/`StartLimitIntervalSec=300`, `SuccessExitStatus=130 143`, `ExecStopPost=-docker rm -f ai-digest-portal`, `OnFailure=` jak reszta jednostek, `SyslogIdentifier=ai-digest-portal`. `mode_portal` wywołuje `exec docker run --rm` z `--health-cmd` (fetch `/api/health` w kontenerze, co 30 s, 3 próby) i publikuje port na `127.0.0.1:3100`. Nie drukuje wiersza `run: mode=portal`. `mode_alert` i `notify-failure` (`UNIT` regex) przyjmują jednostkę portalu.
- **Odczyt zdrowia.** `ad-deploy-root` `portal_restart` wywołuje `try-restart` tylko przy `active`, potem odpytuje `docker inspect … Health.Status`. Raportuje `portal=restarted health=…` i zawsze kończy się kodem 0, z linią audytu `portal_unhealthy` lub `portal_restart_failed`. `ad-ops-root` `portal_state` daje `portal=`, `portal_active=`, `portal_tag=`, `portal_health=` (wartości ze stałych zbiorów). `scripts/prod-verify.sh` odrzuca portal tylko wtedy, gdy `portal=enabled` i nie jest `active`, `healthy` albo jest na złym sha. To kończy się exit 1, czyli rollbackiem całego obrazu.
- **Caddy** (`deploy/caddy/`): reverse proxy na `127.0.0.1:3100`, `/api/health*` publicznie zwraca 404, bez dyrektywy `log`. Żaden check nie przechodzi przez Caddy, DNS ani TLS.
- **Kopia na serwerze.** `ai-digest-backup.timer` (03:30 Europe/Warsaw, `Persistent=true`) uruchamia `ai-digest-backup.service` (`OnFailure=`, bez `SuccessExitStatus=1`), a ta `mode_backup`: `lock 600` i dalej `step backup`. Silnik (`runBackup`) wykonuje `snapshotDatabase` (VACUUM INTO z połączenia read-only, `integrity_check`, `user_version`), kopiuje `sources.yaml`, `digest/*.md` i `meta`, zapisuje `SHA256SUMS` i drukuje wiersz `backup: name=… integrity=ok db_bytes= files=`. Exit 1 oznacza błąd weryfikacji, exit 2 każdy inny błąd. Wrapper (root) przenosi kopię przez `publish_backup` (nazwy, typy plików, `sha256sum -c`; odmowa daje `publish refused: <reason>` i exit 3), wywołuje `prune_backups` (zostawia 7), a stempel `last-backup-ok` zapisuje atomowo dopiero na końcu.
- **Pull.** `ad-backup` to wymuszona komenda: `list`/`get`/`ack`. Do `logger -t ad-backup` trafiają tylko odrzucenia. `ack` zapisuje stempel pull. `deploy/home/ai-digest-pull.sh` działa jako jednostka użytkownika systemd z linger na urządzeniu domowym (04:15, bez `OnFailure=`). Weryfikuje sumy, odrzuca dowiązania symboliczne i potwierdza (`ack`) tylko najnowszą kopię serwera, którą sam trzyma. Własnej ścieżki alarmu nie ma.
- **Kontrola.** `ai-digest-check.timer` uruchamia się tylko w piątek o 09:15. `mode_check` sprawdza `backup_ok` (48 h) i `pull_ok` (72 h) przez `stamp_line` (`missing|invalid|NNh stale`), ale tylko wtedy, gdy `systemctl is-enabled ai-digest-backup.timer` zwraca dziś `enabled`. W przeciwnym razie drukuje `run: mode=check backup=not-enabled` i nie alarmuje.

## 3. Co dociera do człowieka (statycznie, bez dowodu w runtime)

| Kształt awarii | Jednostka / kod | Journald / ad-ops | Mail | Werdykt |
|---|---|---|---|---|
| Portal: crash-loop przy starcie (zły obraz, brak APP_TAG) | `failed` po 5 startach w 300 s | `ai-digest-portal` (poza `ad-ops runs`) | 1× przez `OnFailure=` | widoczne raz; potem cisza (OB-17) |
| Portal: zawieszony Next, `unhealthy`, proces żyje | `active` | `portal_health=unhealthy` tylko na żądanie | brak | **ślepe do następnego deployu** (OB-15) |
| Portal: `docker stop` / restart dockerd (exit 143) | `inactive (dead)`, sukces | brak wiersza | brak | **ślepe** (OB-16), potem rollback przy deployu |
| Portal: Caddy padł, certyfikat wygasł, DNS lub firewall | portal `healthy` | brak (Caddy bez `log`) | brak | ślepe na hoście (OB-18; częściowo OB-10) |
| Portal: nieobsłużony błąd serwera Next | 200/500 dla użytkownika | `console.error` z digestem w journald | brak | dziś nieosiągalne (strona statyczna, OB-23) |
| Portal: `try-restart` w deployu nie przechodzi | deploy exit 0 | `portal=restarted health=none` + ostrzeżenie na stderr | brak; verify odrzuca → rollback | mylący wiersz (OB-21) |
| Kopia: VACUUM, dysk, integralność, timeout | exit 1/2 | `backup: failed \| …` (poza `ad-ops runs`) | 1× z dziennikiem | dobre; przyczyna tylko w mailu (OB-31) |
| Kopia: lock zajęty przez daily | exit 3 | `lock busy` | 1× | dobre; bez wskazania, kto trzyma lock (OB-36) |
| Kopia: odmowa publikacji przez roota | exit 3 | `publish refused: <reason>` (bez nazwy pliku) | 1× | dobre; dowód kasowany następnej nocy (OB-37) |
| Kopia „udana”, ale pusta / bez `digest/` | exit 0 | `backup: … files=N` | brak | **niewykryte** (OB-30) |
| Timer kopii wyłączony po wdrożeniu | — | `backup=not-enabled` w piątek | brak | **ślepe** (OB-28) |
| Pi wyłączone, klucz cofnięty, pełny dysk w domu | — (Pi bez alarmu) | brak na serwerze (OB-29) | piątkowa kontrola: `pull_ok=…h stale` → mail z intro o digeście (OB-33) | widoczne po 3–10 dniach (FU-2), niediagnozowalne z serwera |

## 4. Systemowe przyczyny źródłowe

1. **Zdrowie bez odbiorcy w runtime.** Docker health, `portal_health=` i poll w deployu są czytane tylko w deployu albo na żądanie. Ścieżka alarmu reaguje wyłącznie na „proces skończył się kodem ≠ 0”. Zawieszenie, czyste wyjście 143, trwały `failed` po jednym mailu i wszystko poza kontenerem (Caddy, TLS, DNS) nie mają sygnału. Wyjaśnia: OB-15, OB-16, OB-17, OB-18, OB-19.
2. **Monitoring zależy od stanu, który operator może zmienić.** Kontrola kopii jest bramkowana bieżącym `is-enabled`, a kontrola portalu nie istnieje (FU-4 portalu). Proste działanie administracyjne wyłącza nadzór bez śladu. Wyjaśnia: OB-28, OB-17, OB-26.
3. **Przyczyna zostaje poza oknem osoby reagującej.** Wiersze przyczyny silnika (`backup: failed | …`) i portal (`SyslogIdentifier=ai-digest-portal`) nie przechodzą filtra `ad-ops runs`. Stderr Pi zostaje na Pi, `ad-backup` nie loguje udanych ani nieudanych operacji poza odrzuceniami, a wiersze `mode=alert` nie nazywają jednostki. Jeśli mail nie dojdzie (OB-1), przyczyny nie widać nigdzie. Wyjaśnia: OB-20, OB-29, OB-31, OB-33.
4. **Spłaszczanie błędów do stałej etykiety.** `>/dev/null 2>&1` i `2>/dev/null` przy `try-restart`, `docker inspect`, `tar`, `sha256sum` i `ssh`, `.message` bez `cause` oraz `wrapper error (exit N)` bez komendy zamieniają przyczynę na `none`, `other`, „server unreachable” albo „extract failed”. Bezpieczne pod kątem wstrzyknięć, ale gubią diagnozę. Wyjaśnia: OB-21, OB-22, OB-25, OB-32, OB-34, OB-35, OB-37.
5. **„Poprawne” zamiast „użyteczne”.** Weryfikacja kopii jest strukturalna. Nic nie porównuje treści z poprzednią kopią, a rotacja (7 dni na serwerze, 30 na Pi) usuwa dobre kopie. Wyjaśnia: OB-30.

## 5. Ustalenia według obszaru

### portal

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-15 | `deploy/systemd/ai-digest-run.sh` `mode_portal` (`--health-cmd`, `--health-retries 3`); jedyni czytelnicy: `deploy/ops/ad-deploy-root` `portal_restart`, `deploy/ops/ad-ops-root` `portal_state`, `scripts/prod-verify.sh` | coverage-gap | high | Next się zawiesza (pętla zdarzeń, okolice limitu 512 MB bez OOM). Kontener jest `unhealthy`, proces żyje, jednostka `active`. Nie ma restartu, `OnFailure=` ani maila, a użytkownik dostaje timeout lub 502. Osoba reagująca dowiaduje się dopiero przy następnym deployu: `prod-verify` exit 1 i rollback całego obrazu, razem z silnikiem (6.9(d)), bez wcześniejszego sygnału. | Dać zdrowiu odbiorcę: health-cmd kończy kontener po N porażkach (wtedy `Restart=` i `OnFailure=` przejmują), albo kontrola czyta `portal_health` przy `portal=enabled` i alarmuje przy `unhealthy`. |
| OB-16 | `deploy/systemd/ai-digest-portal.service` `SuccessExitStatus=130 143` + `Restart=on-failure`; `Wants=`/`After=docker.service` bez `PartOf=`/`BindsTo=` | swallowed | high | 143 jest sukcesem dla każdego SIGTERM, nie tylko stopu przez systemd. `docker stop`, restart lub aktualizacja dockerd albo zewnętrzny `kill` dają `inactive (dead)` bez restartu i bez maila. Portal leży. Przy następnym deployu `portal_restart` drukuje `portal=not-active`, a `prod-verify` odrzuca `portal_active=inactive`, więc release jest cofany bez historii wyjaśniającej. Dotyczy follow-upu #6 (tam `failed`; tu cicha ścieżka `inactive`). | `PartOf=docker.service`, żeby restart dockera przywracał portal, albo `Restart=always` z `RestartPreventExitStatus=`. Kontrola i status oznaczają `enabled` + `inactive`. |
| OB-17 | `ai-digest-portal.service` `StartLimitBurst=5`/`StartLimitIntervalSec=300`; `ai-digest-run.sh` `mode_check` (bez portalu) | coverage-gap | medium | Po limicie startów jednostka zostaje w `failed` na stałe. Idzie co najwyżej jeden mail (przez ten sam SMTP, OB-1) i nic go nie powtarza: kontrola nie patrzy na portal, a `ad-ops runs` pokazuje tylko timery. Portal może leżeć tygodniami. Rozszerza follow-up #4 (tam portal wyłączony). | `mode_check`: przy `portal=enabled` wymagać `active`, `healthy` i tagu równego `APP_TAG`, inaczej exit ≥ 1. |
| OB-18 | `deploy/caddy/Caddyfile`, `deploy/caddy/sites/ai-digest-portal.caddy`; brak sondy ścieżki publicznej w `ad-ops-root`, `mode_check`, `prod-verify.sh` | coverage-gap | medium (high od S-01) | Wszystkie sondy pytają `127.0.0.1:3000` w kontenerze. Caddy zatrzymany, zła konfiguracja po reinstalacji, nieodnowiony certyfikat ACME (wygasa w 90 dni), DNS albo firewall: portal jest `healthy`, a użytkownik dostaje błąd połączenia lub TLS. Brak `log` w bloku strony oznacza brak access logu i brak śladu 502. Częściowo OB-10 (watchdog spoza serwera). | Sonda hosta `curl --resolve <domena>:443:<bind> /` plus dni do wygaśnięcia certyfikatu w `ad-ops status` i kontroli. `log` w bloku strony. |
| OB-19 | `ad-ops-root` `portal_state`; `ai-digest-portal.service` `Restart=on-failure` | coverage-gap | medium | Portal, który padł i wstał w ramach limitu, wygląda jak stabilny (`active` + `healthy`). Status nie pokazuje liczby restartów. Czy pojedynczy crash z udanym restartem wysyła mail, zależy od wersji systemd na serwerze (niesprawdzone). Częstotliwości crashy nie widać. | `portal_restarts=` z `systemctl show -p NRestarts` i czas wejścia w `active` w statusie; wersja systemd w runbooku § 16. |
| OB-20 | `ai-digest-run.sh` `mode_portal` (brak wiersza startu przed `exec`), `mode_alert` (`run: mode=alert app_tag=… start` bez jednostki); `ad-ops-root` `cmd_runs` (`-t ai-digest-run`, regex bez `portal`) | identity-lost | medium | Brak `run: mode=portal tag=<sha>`. Przez `--rm` i `ExecStopPost` sha padniętej instancji znika. Błędy wrappera w trybie portalu (`die` exit 3) idą pod `ai-digest-portal`, więc `ad-ops runs` ich nie widzi. Wiersze alertu nie mówią, która jednostka padła. | `run: mode=portal start tag=$TAG` przed `exec`; `unit=$unit` w wierszach `mode=alert`; `runs` bierze też `-t ai-digest-portal` z prefiksem `run: mode=portal `. |
| OB-21 | `ad-deploy-root` `portal_restart` (`systemctl try-restart … >/dev/null 2>&1`) | flattened-response | low | Nieudany restart drukuje na stdout `portal=restarted health=none`, czyli odwrotność tego, co się stało. Przyczyna z systemd jest wyrzucona; zostaje tylko ogólne `warning: portal restart failed`. | Pierwszy wiersz stderr (jak `first_line` przy pull); `portal=restart-failed reason=…`. |
| OB-22 | `ad-ops-root` `portal_state`, `ad-deploy-root` `portal_restart` (`docker inspect … 2>/dev/null` → `none`; `portal_active=other`) | flattened-response | low | `portal_health=none` znaczy naraz: brak kontenera, brak healthchecka, błąd demona i odmowę inspect. `other` ukrywa `deactivating` i błędy systemctl. Verify je odrzuca, ale nie mówi który przypadek. | Rozdzielić `none`, `no-healthcheck`, `error` w ramach stałego zbioru. |
| OB-23 | `src/app/` (brak `error.tsx`, `global-error.tsx`, `instrumentation.ts` `onRequestError`) | logged-not-captured | low (high od S-01) | Nieobsłużony błąd serwera daje domyślną stronę błędu Next i `console.error` z digestem w journald pod `ai-digest-portal`. Nic na to nie alarmuje, a bez access logu digestu nie da się powiązać z żądaniem. Dziś strona i `/api/health` są prerenderowane, bez ścieżki danych. | Przy S-01: `instrumentation.ts` `onRequestError` z jednym wierszem `portal: error digest=… path=…` i licznikiem czytanym przez kontrolę; `error.tsx` pokazujący digest. |
| OB-24 | `src/app/api/health/route.ts` przy `cacheComponents: true` (`next.config.ts`) | coverage-gap | low | Handler GET jest prerenderowany (statyczne ciało z buildu). Health dowodzi tylko, że serwer HTTP odpowiada, nie że render działa, a po S-01 nie że baza się otwiera. Dla liveness poprawne. | Przy S-01 osobny readiness (otwarcie bazy, krótki odczyt) dla verify i kontroli, nie dla restartu kontenera. |
| OB-25 | `mode_portal` (`--rm`) + `ExecStopPost=-docker rm -f`; `mode_alert` status | missing-context | low | OOM przy `--memory 512m` dociera do maila tylko jako `exit 137`. `State.OOMKilled` znika z kontenerem, więc OOM, SIGKILL i błąd demona (125) są nierozróżnialne. | W `ExecStopPost` zalogować `docker inspect -f '{{.State.OOMKilled}} {{.State.ExitCode}}'` przed usunięciem. |
| OB-26 | `scripts/prod-verify.sh` (gałąź portalu); mapowanie `enabled` w `ad-ops-root` `portal_state` | config | low | Sprawdzany jest tylko `portal=enabled`. `other` (np. `enabled-runtime`, `linked`, błąd systemctl) i portal uruchomiony ręcznie przy `disabled` przechodzą z samą uwagą, więc portal na złym sha może być publiczny przy zielonym verify. | Odrzucać (lub ostrzegać) przy `portal_active=active` niezależnie od `enabled`; `other` jako błąd. |
| OB-27 | `scripts/image-smoke.sh` blok portalu (gałąź `portal client failed`) | missing-context | low | Gdy klient nie dostaje odpowiedzi, logi kontenera nie są dołączane (są tylko przy błędzie stanu health). Crash przy starcie w CI pokazuje objaw bez przyczyny. | Dołączyć `docker logs "$pname" \| tail` także do tego `fail`. |

### db-backup

| # | Lokalizacja | Kategoria | Ważność | Co dzieje się na produkcji | Kierunek poprawki |
|---|---|---|---|---|---|
| OB-28 | `deploy/systemd/ai-digest-run.sh` `mode_check`: `[[ "$(systemctl is-enabled ai-digest-backup.timer 2>/dev/null \|\| true)" == enabled ]]` | coverage-gap | high (rozszerza FU-1) | Bramka patrzy, czy timer jest włączony teraz, a nie czy kopia była kiedykolwiek ustawiona. Późniejszy `systemctl disable --now ai-digest-backup.timer` (debugowanie, pomyłka) albo zniknięcie pliku jednostki wyłącza naraz `timer_line`, `backup_ok` i `pull_ok`. Co piątek pojawia się `backup=not-enabled` z kodem 0 i nikt nie dostaje sygnału. Kopie stają po cichu, a rotacja na Pi (30) wyczerpuje historię. FU-1 obejmuje tylko „nigdy nie włączony”. | Alarm przy `not-enabled`, gdy istnieje `$APP_DIR/last-backup-ok` lub stempel pull (ustawienie się odbyło), albo wprost FU-1. |
| OB-29 | `deploy/ops/ad-backup`: `logger` tylko w `reject()`; `need_store` exit 3 bez logu; sukcesy `list`/`get`/`ack` nielogowane; błąd `ack` (`mktemp`/`mv`) to goły exit `set -e` ze stderr tylko na Pi | logged-not-captured | high | Mail z piątku mówi `pull_ok=200h stale`, a serwer nie ma żadnego zapisu tego, co robiło Pi. Nie da się odróżnić: Pi wyłączone lub klucz cofnięty (brak połączenia), Pi odrzuciło najnowszą kopię (suma, tar), nieudany `get`, nieudany `ack` przy pełnym `/var`. Przyczyna jest tylko w dzienniku użytkownika na Pi. | `logger -t ad-backup` dla każdego czasownika z wynikiem (`list n=`, `get name= rc=`, `ack name=`, `store missing`, błąd ack); nazwa potwierdzonej kopii obok stempla; `pull_acked=` i ostatnia próba w kontroli i `ad-ops status` (FU-4). |
| OB-30 | `src/core/run-backup.ts` `runBackup` (`if (existsSync(digestDir))`, inaczej cicho pominięte; liczniki tylko w `meta`); `src/core/db/backup.ts` `verifyCopy` (tylko integralność i wersja) | coverage-gap | medium | Brak `digest/` (zły mount, usunięcie) daje kopię bez plików tygodni i exit 0. Pusty lub skurczony DB (świeży plik po złym mountcie; migracje go „uprawniają”) przechodzi `integrity_check` i `user_version`. Rotacja usuwa dobre kopie po 7 dniach na serwerze i 30 na Pi. Wiersz `backup:` nie ma liczników wierszy, więc spadku nie widać nawet w dzienniku. | Liczniki w wierszu `backup:`; exit 1 (mail), gdy brak `digest/` przy niepustej tabeli `digests` albo gdy liczniki spadają ostro względem `meta` poprzedniej kopii. |
| OB-31 | `deploy/ops/ad-ops-root` `cmd_runs` (`grep -E '^run: mode=(…backup…) '`) | missing-context | medium | W oknie read-only nieudana kopia to tylko `run: mode=backup step=backup exit=2`. Wiersz przyczyny silnika `backup: failed \| SqliteError: … \| SQLITE_FULL` nie przechodzi filtra. Jeśli mail nie dotarł (OB-1), przyczyny z `ad-ops` nie widać wcale. | Jeden zsanityzowany wiersz silnika na run (`^backup: (name=\|failed \| )`, ≤ 300 znaków) albo `run: mode=backup cause=…` z wrappera. |
| OB-32 | `deploy/systemd/ai-digest-run.sh` `cleanup` (`run: mode=$MODE wrapper error (exit $rc)`, brak pułapki ERR) | missing-context | medium | Każdy nieplanowany błąd `set -e` w trybie kopii (`find … -exec rm -rf` w sweepie, `rm -rf` w `prune_backups`, `rm -rf "$src"` po udanej publikacji, czyli kopia opublikowana bez stempla) to tylko `wrapper error (exit 1)`, bez komendy i wiersza. | `trap 'ERR_AT="$LINENO:$BASH_COMMAND"' ERR` i druk w `cleanup` (znaki drukowalne, przycięte). |
| OB-33 | `src/core/run-notify-failure.ts` `INTRO` | missing-context | medium | Alarm kontroli z powodu `backup_ok`/`pull_ok` przychodzi z intro „digest nie wyszedł, codzienny run bez sukcesu od ponad 2 dni, timer wyłączony”, które nie wymienia kopii i kieruje właściciela w złą stronę. Awaria `ai-digest-backup.service` dostaje ogólne „Jednostka … zakończyła się błędem.” bez wskazówki (runbook § 17). | Intro kontroli rozszerzone o „kopia zapasowa lub pobranie kopii nieaktualne”; własne intro dla `ai-digest-backup.service` ze wskazaniem § 17. |
| OB-34 | `deploy/home/ai-digest-pull.sh` `fetch_one` (`tar … 2>/dev/null` → „not a readable tar”/„extract failed”), `verify_snapshot` (`sha256sum -c … >/dev/null 2>&1` → „checksum mismatch”), ssh rc 255 → „server unreachable” | flattened-response | medium | Pełny dysk w domu lub `$TMPDIR` przy `get` wygląda jak „extract failed” albo „not a readable tar” (ENOSPC zgubione). Błąd sumy nie nazywa pliku. Cofnięty klucz lub zmieniony klucz hosta to „server unreachable”, tak samo jak wyłączone Pi. Nic z tego nie dociera na serwer (OB-29). | Pierwszy wiersz stderr tar w przyczynie; nazwy plików z `sha256sum -c`; klasyfikacja rc 255 po stderr ssh (`Permission denied` vs `timed out`); sprawdzenie wolnego miejsca przed `get`. |
| OB-35 | `src/core/db/backup.ts` `verifyCopy` (`new SnapshotVerifyError(\`… ${(err as Error).message}\`)` bez `cause`; pusty `catch {}` przy licznikach) | identity-lost | low | `describeError` nie pokaże kodu SQLite (`SQLITE_NOTADB`, `SQLITE_CORRUPT`, `SQLITE_IOERR`) kopii, która się nie otwiera. Pusty `catch` ukrywa każdy błąd liczenia, nie tylko „no such table”. | `{ cause: err }`; w pętli liczników ignorować tylko `no such table`, inaczej `count_error=<tabela>`. |
| OB-36 | `deploy/systemd/ai-digest-backup.timer` + `ai-digest-daily.timer` (oba `Persistent=true`), `mode_backup` `lock 600` | noise | low | Po restarcie serwera albo dłuższej przerwie oba zaległe runy startują przy boot. Jeśli daily weźmie lock, kopia ginie po 600 s z `lock busy`. Przychodzi mail exit 3 bez informacji, kto trzymał lock. Następnej nocy kopia się udaje. | Druk właściciela locka (tryb z pliku pod lockiem) albo dłuższe czekanie, gdy trzyma go daily. |
| OB-37 | `ai-digest-run.sh` `publish_backup` (`sha256sum -c --strict … >/dev/null 2>&1`, „unexpected staged file”, „a required file is missing”) | flattened-response | low | Odmowa mówi, która reguła zawiodła, ale nie który plik. Staging kasuje następny run silnika (`rmSync(staging)` w `runBackup`), więc dowód znika do następnej nocy. | Nazwa pliku w przyczynie (drukowalna, przycięta); jednorazowe zachowanie odrzuconego stagingu (`backup-staging.refused`). |
| OB-38 | `deploy/home/ai-digest-pull.sh` (`mkdir -p "$DEST"`, `mktemp` bez sprawdzenia; `fetch_one` w `$(…)` bez errexit, niesprawdzony `mkdir "$PARTIAL"`) | missing-throw | low | Wczesny błąd na Pi (DEST niezapisywalny, pełny dysk) kończy się exit 1 bez wiersza `pull:` w udokumentowanym formacie. Nieudany `mkdir` partiala wychodzi później jako „extract failed”. | Jawne sprawdzenia z `pull: setup failed \| <przyczyna>`; sprawdzenie `mkdir` w `fetch_one`. |

## 6. Rekomendowana kolejność poprawek

1. **OB-28 + OB-17 (+ FU-1, FU-4 portalu): kontrola nadzoruje to, co zostało ustawione.** Alarm przy `backup=not-enabled` po pierwszym stemplu, a przy `portal=enabled` wymagany `active`/`healthy`/tag. Jedna funkcja w `mode_check` zamyka dwie ciche ścieżki. Ograniczenie: kontrola biegnie tylko w piątek (FU-2), więc częstsza kontrola albo osobny dzienny timer to decyzja ownera.
2. **OB-16 + OB-15: portal wraca i alarmuje sam.** `PartOf=docker.service` (lub `Restart=always`) oraz health, który kończy kontener po N porażkach. Wtedy istniejąca ścieżka `Restart=` → limit → `OnFailure=` obejmuje zawieszenie i SIGTERM spoza systemd. Ograniczenie: nie fałszować alarmów przy planowym stopie (`SuccessExitStatus` dalej dla stopu przez systemd).
3. **OB-29 + OB-31 + OB-20: przyczyna w oknie `ad-ops`.** `logger -t ad-backup` dla każdego czasownika, jeden wiersz przyczyny silnika i `mode=portal` w `cmd_runs`, `unit=` w `mode=alert`. Ograniczenie: tylko wartości ze stałych zbiorów lub przycięte drukowalne znaki (jak dotąd), bez sekretów.
4. **OB-33: intro maila.** Tanie, kieruje właściciela do § 17 zamiast do digestu.
5. **OB-30: test użyteczności kopii** (liczniki w wierszu, porównanie z poprzednią `meta`, wymagany `digest/`).
6. **OB-18: sonda ścieżki publicznej i certyfikatu.** Przed S-01 (pierwsze dane za loginem).
7. Reszta (low, OB-21–27, OB-32, OB-34–38) przy najbliższej edycji danego pliku.

## 7. Zmiany od ostatniego audytu

Poprzedni raport: `2026-11-12_1317-source-health-blog-collection-daily-alert.md` (commit `7356ece`). Obszary tego runu (portal, kopia bazy) są nowe, więc żadne wcześniejsze ustalenie nie było w nich objęte.

| Poprzednie id | Status | Dowód |
|---|---|---|
| OB-1 | still open (poza zakresem; decyzja ownera #7) | Alarm portalu i kopii idzie tym samym `notify-failure` przez ten sam SMTP; OB-29/OB-31 zwiększają zależność od tego maila. |
| OB-10 | still open, zakres rośnie | Pi bez własnej ścieżki alarmu; brak sondy ścieżki publicznej portalu z zewnątrz (OB-18). |
| OB-9, OB-12, OB-13, OB-14 | not re-checked | Poza obszarami runu (kod `collect-blogs.ts`, `source-health.ts` niezmieniony). |

## 8. Metoda i ograniczenia

- **Agenci.** Dwóch audytorów obszarów równolegle, tylko do odczytu: portal i kopia bazy. Model przechwytywania i znane problemy (OB-1, OB-10, follow-upy `context/archive/2026-11-12-portal-walking-skeleton/follow-ups/review-fixes.md` #1–#10 i `context/archive/2026-11-12-db-offsite-backup/follow-ups/review-fixes.md` FU-1–FU-7, `[human]` 5.14) były wklejone do briefów. Audytor infrastruktury pominięty (patrz „Autonomous decisions”).
- **Sprawdzone ręcznie** (każde potwierdzone):
  - `ai-digest-portal.service`: `SuccessExitStatus=130 143`, `Restart=on-failure`, `Wants=`/`After=docker.service` bez `PartOf=` (OB-16).
  - `mode_portal`: `--health-cmd`, `exec docker run --rm`, brak wiersza `run:` przed `exec` (OB-15, OB-20).
  - `ad-deploy-root` `portal_restart`: `try-restart … >/dev/null 2>&1`, a po błędzie `echo "portal=restarted health=none"` (OB-21).
  - `mode_check`: bramka `is-enabled` i progi 48/72 h. `ai-digest-check.timer` to `OnCalendar=Fri *-*-* 09:15` (OB-28, FU-2).
  - `ad-backup`: `logger` tylko w `reject()`, `need_store` exit 3 bez logu (OB-29).
  - `runBackup`: `if (existsSync(digestDir))` bez gałęzi `else` (OB-30).
  - `run-notify-failure.ts` `INTRO["ai-digest-check.service"]` bez słowa o kopii (OB-33).
  - Wszystkie jednostki serwera mają `OnFailure=ai-digest-alert@%n.service`, a `mode_alert` przyjmuje `ai-digest-portal.service` i `ai-digest-backup.service`. `ai-digest-pull.service` (Pi) nie ma `OnFailure=` (zgodnie z OB-10).
- **Ocena ważności.** P-7 audytora („low–medium”) zapisane jako low (OB-21). Pozostałe ważności bez zmian.
- **Sweep obszarów.** Nowy kod produkcyjny ma liczne `2>/dev/null` i `>/dev/null 2>&1` w skryptach ops (zgodnie z regułą „stałe zbiory wartości”). Każde, które gubi przyczynę, jest wyżej (OB-21, OB-22, OB-34, OB-37). Jeden pusty `catch {}` w `verifyCopy` (OB-35). Brak nowych `|| true` przy krokach, których wynik wpływa na kod wyjścia.
- **Nieudowodnione (tylko statycznie):**
  - Zachowanie `docker run` przy restarcie dockerd (czy klient zwraca 143) oraz moment wywołania `OnFailure=` przy auto-restarcie w wersji systemd na serwerze (OB-16, OB-19).
  - Portal nie jest jeszcze włączony na serwerze (`portal=missing`). Caddy, DNS i certyfikat to kroki `[human]` (6.9–6.17).
  - Pierwszy prawdziwy run `ai-digest-backup.timer`, pull z Pi i `ack` na produkcji (`[human]` 5.8–5.15). Live restore drill (`[human]` 5.14).
  - Doręczenie maila alarmu (OB-1).
- **Dowód w runtime:** nieuruchomiony; brak harnessu sond.

## Autonomous decisions

- **Obszary.** Wzięte z argumentów polecenia kroku zamykającego (`area_source: arguments`), bez AskUserQuestion.
  - Odrzucono: rotację z dokumentów bazowych.
  - Zmieniłoby to: brak argumentów.
- **Dowód w runtime (Krok 4).** Nieuruchomiony; tryb statyczny zgodnie z poleceniem i profilem (`RUN_AUDIT=static`).
  - Odrzucono: `--runtime`.
  - Zmieniłoby to: `--runtime`. Na przykład kontener portalu z `docker stop` i `systemd-run` w kontenerze testowym (OB-16), albo `runBackup` na tymczasowym `AI_DIGEST_ROOT` bez `digest/` (OB-30).
- **Fan-out (Krok 3).** Dwóch audytorów obszarów. Audytor infrastruktury pominięty: brak trackera, a model przechwytywania jest niezmieniony od dwóch poprzednich raportów, które go opisują. Przekrojowe elementy nowe w tym runie (`OnFailure=` i `mode_alert` dla nowych jednostek, `cmd_runs`) sprawdzono ręcznie.
  - Zmieniłoby to: pojawienie się trackera albo nowa granica przechwytywania (np. `instrumentation.ts` przy S-01).
- **Ważność.** 0 CRITICAL. Portal jest pusty i niewłączony, więc żadna awaria nie dotyka dziś danych ani użytkownika. Każda awaria kopii po stronie serwera wysyła mail. OB-28 to high, nie critical, bo wymaga działania operatora (wyłączenie timera), a nie awarii.
  - Zmieniłoby to na critical: włączenie portalu z danymi (S-01) bez poprawki OB-15 i OB-16 albo dowód, że timer kopii wyłącza się sam (np. przez instalator).
- **Krok 7 (kolejne kroki).** Zastąpiony opisem PR. Ustalenia trafiają do okresowego slice'a poprawek (zasada „audit findings batched”), bez poprawek w tym runie.

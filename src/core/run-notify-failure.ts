import { describeError } from "./fatal";
import { scrubUserinfo } from "./transcripts/types";
import { createTransport, readMailConfig, type MailConfig, type MailTransport } from "./mail/smtp";

export interface RunNotifyFailureDeps {
  env: Record<string, string | undefined>;
  transport: (config: MailConfig) => MailTransport;
  /** Reads the failed invocation's journal to its end. */
  readStdin: () => Promise<string>;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunNotifyFailureDeps(): RunNotifyFailureDeps {
  return {
    env: process.env,
    transport: (config) => createTransport(config),
    readStdin: async () => {
      const chunks: Buffer[] = [];
      for await (const c of process.stdin) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      return Buffer.concat(chunks).toString("utf8");
    },
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const USAGE = "usage: notify-failure --unit <ai-digest-*.service> --status <text>";
const UNIT = /^ai-digest-[a-z]+\.service$/;
const STATUS = /^[\x20-\x7e]{1,32}$/;
const MAX_LINES = 500;
/** A long journal keeps up to this many `run: …` lines (the wrapper's own lines) of its dropped head besides the last MAX_LINES. */
const HEAD_LINES = 50;
/** One journal line is cut to this many characters, so a single huge line cannot push the mail past an SMTP size limit. */
const MAX_LINE_CHARS = 2000;
const SECRET_ENV = ["YOUTUBE_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY"] as const;

const INTRO: Record<string, string> = {
  "ai-digest-daily.service": "Codzienny run (check-mail → fetch → transcripts → summarise) zakończył się błędem.",
  "ai-digest-friday.service": "Piątkowy run (build-digest → send) zakończył się błędem.",
  "ai-digest-tuesday.service": "Wtorkowy run (build-digest → send) zakończył się błędem.",
  // DESIGN-GAP: sentence proposed by the plan (owner accepts it in a [human] row).
  "ai-digest-newsletter.service":
    "Wysyłka wydania do subskrybentów zakończyła się błędem. Twój mail wydania wyszedł wcześniej i nie jest tym dotknięty; linia `newsletter: send` poniżej mówi, ile adresów zostało — następne uruchomienie następne uruchomienie wznowi wysyłkę: po liście z 06:00 ponowi ją przebieg 07:30, w każdym innym wypadku uruchom `systemctl start ai-digest-newsletter.service` w ciągu 36 h od wysłania wydania.",
  "ai-digest-check.service": "Kontrola: wydanie digestu nie wyszło, brak udanego codziennego runu od ponad 2 dni, wyłączony timer, kopia zapasowa, portal, baza silnika albo produkcja na starszym obrazie niż ostatnio wdrożony — powody w linii `run: mode=check` poniżej.",
};

/**
 * Reasons that only advise: the daily run completed and wrote its stamp. Must equal the `only_advisory_reasons` case of
 * deploy/systemd/ai-digest-run.sh (a test reads the script). Defined here, never in deploy/: the engine image ships no
 * deploy/ directory, so a runtime import of it would break this mail.
 */
export const ADVISORY_REASONS = ["settings-store", "verdict-skew", "summarise-exhausted", "pull-stamp", "settings-lost", "systemctl-unknown", "backup-stamp", "portal-errors", "stamp-failed", "guardian-timer", "newsletter-prune", "demo-prune"] as const;
/** The wrapper's daily alert line, the only source of the daily subject's tokens. */
export const DAILY_ALERT_LINE_RE = /^run: mode=daily alert=yes reasons=([a-z0-9-]{1,40}(?:,[a-z0-9-]{1,40})*)$/;
/** The wrapper's Friday or Tuesday line (`alert=no reasons=…` is an exit-0 run that fell back and still sent). */
export const FRIDAY_REASONS_LINE_RE = /^run: mode=(?:friday|tuesday) alert=(?:yes|no)(?: reasons=([a-z0-9-]{1,40}(?:,[a-z0-9-]{1,40})*))?$/;

const ADVISORY_SENTENCE: Record<string, string> = {
  "settings-store":
    "summarise użył promptu i modelu z obrazu, bo root/data/settings.db jest nieczytelny albo nowszy niż kod; przyczyna na końcu nagłówka `summarise:` (` | Name CODE`).",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "verdict-skew":
    "Wszystkie streszczenia filmów z ostatnich 7 dni (co najmniej 8) dostały ten sam werdykt — sprawdź prompt i model streszczeń (linia `summarise: … recent_watch=`); digest i tak pokazuje jedną pozycję w sekcji „⭐ Wybór automatyczny”.",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "summarise-exhausted":
    "Co najmniej jedna pozycja wyczerpała limit prób streszczenia i trafi do digestu bez streszczenia („nie udało się streścić”); przyczyna w liniach `failed … reason=`.",
  "pull-stamp": "Urządzenie domowe nie pobrało kopii od ponad 30 h (linia `run: mode=daily pull_ok=`); runbook § 17.",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "settings-lost":
    "summarise wrócił do promptu i modelu z obrazu, bo root/data/settings.db zniknął po wcześniejszej konfiguracji (stempel /opt/ai-digest/settings-configured); runbook § 15.",
  // Widened wording accepted by the owner on 2026-11-25 (daily-guardian row 1.10).
  "systemctl-unknown":
    "systemctl nie odpowiedział o stanie timera lub jednostki (linia z `unknown`) — stan timerów, portalu, kopii albo ręcznego przebiegu nieznany.",
  "backup-stamp": "Serwer nie zrobił nowej kopii od ponad 30 h (linia `run: mode=daily backup_ok=`); runbook § 17.",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "portal-errors":
    "Portal zapisał w ostatnich 24 h błędy ponad próg (linia `run: mode=daily portal_errors=`); szczegóły: `ssh ad-ops runs`, runbook § 16.",
  // Accepted by the owner on 2026-11-25 (daily-guardian row 1.9).
  "stamp-failed":
    "Nie udało się zapisać stempla w /opt/ai-digest (linia `stamp=failed`) — pełny dysk albo system plików tylko do odczytu; kolejne alarmy mogą milczeć.",
  // Accepted by the owner on 2026-11-25 (daily-guardian row 2.8).
  "guardian-timer":
    "Timer kontroli (`ai-digest-check.timer`) albo piątkowego lub wtorkowego runu nie jest włączony i aktywny (linia `run: mode=daily timer=`) — codzienna kontrola albo wysyłka digestu nie ruszy; runbook § 15.",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "newsletter-prune":
    "Dzienne czyszczenie zapisów na newsletter (`newsletter prune`) nie powiodło się — baza zapisów jest nieczytelna albo zajęta; digest nie zależy od tego kroku (linia `run: mode=daily step=newsletter-prune`); runbook § 15.",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "demo-prune":
    "Dzienne czyszczenie kontaktów demo (`demo prune`) nie powiodło się — baza demo jest nieczytelna albo zajęta, albo obraz jeszcze nie zna polecenia; digest nie zależy od tego kroku (linia `run: mode=daily step=demo-prune`); runbook § 15.",
};
export const FRIDAY_SENTENCE: Record<string, string> = {
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "digest-skipped": "build-digest pominął pozycję z nieczytelnym streszczeniem (linie `item=… skipped`); digest wyszedł bez niej.",
  "recipients-store":
    "send wysłał digest na MAIL_TO, bo zapisana lista adresów jest nieczytelna — przyczyna na końcu linii `send: recipients=`.",
  "recipients-rejected": "Serwer odrzucił adres wysłanego wydania (`rejected=<n>` na końcu linii `sent`).",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "recipients-ignored":
    "send nie wypisał listy odbiorców (obraz sprzed listy adresów?) — digest mógł pójść tylko na MAIL_TO; sprawdź `deploy=` w kontroli i wyślij `send <wydanie>` po powrocie na bieżący obraz.",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "build-failed": "build-digest nie zbudował wydania (exit ≥ 2), więc send nie ruszył; przyczyna w linii `build-digest:` lub w błędzie nad nią.",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "send-not-built": "send nie znalazł zbudowanego wydania (`not built` albo `has no edition row`); uruchom `build-digest`, potem `send <wydanie>`. Po ręcznym `send` uruchom listę: `systemctl start ai-digest-newsletter.service` (runbook § 15).",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  "send-error": "send nie mógł zacząć wysyłki albo przerwał ją błędem (`cannot start the send` / `error:`); przyczyna na końcu linii `send:`. Po ręcznym `send` uruchom listę: `systemctl start ai-digest-newsletter.service` (runbook § 15).",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row); audit-165 appends the list hint.
  "edition-uncertain": "Wydanie (bieżące lub wcześniejsze) ma niepotwierdzoną wysyłkę (`uncertain:`); sprawdź skrzynkę: jeśli mail doszedł, `send --confirm <wydanie>`, jeśli nie, `send <wydanie>` (runbook § 7). Po `send --confirm` albo ręcznym `send` uruchom listę w ciągu 36 h: `systemctl start ai-digest-newsletter.service` (runbook § 15).",
  // DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
  // DESIGN-GAP: rewritten by plan review F1 of audit-s09-fixes (replaces the text accepted in H-280…H-292; the owner accepts it in a [human] row).
  "edition-orphaned":
    "Tydzień jest oznaczony jako wysłany we wtorek (albo ma plik wtorkowego wydania), ale w root/data/editions.db nie ma jego wierszy (`by=week orphaned=`): magazyn wydań zniknął, np. po odtworzeniu kopii, i wydanie piątkowe nie zostanie zbudowane — sprawdź skrzynkę i runbook § 7.",
  // DESIGN-GAP: sentence proposed by the plan (owner accepts it in a [human] row).
  "newsletter-start":
    "Jednostka wysyłki wydania do subskrybentów (`ai-digest-newsletter.service`) nie wystartowała (`newsletter=start_failed`), więc subskrybenci nie dostali wydania; uruchom `systemctl start ai-digest-newsletter.service` w ciągu 36 h od wysyłki (runbook § 15).",
};
/**
 * One sentence per reason that only the 09:15 check records (the check mail adds the sentence of each token present, after
 * „Powody: …”). Every key is a literal `check_fail` word of the wrapper's check code (a test reads the script).
 */
export const CHECK_SENTENCE: Record<string, string> = {
  // DESIGN-GAP: new sentence proposed by the plan audit-batch-2026-12 (owner accepts it in a [human] row).
  "portal-url":
    "Adres `PORTAL_PUBLIC_URL` z portal.env wskazuje inną domenę niż ta, którą serwuje Caddy (`portal_url=mismatch`): formularze, potwierdzenia i link wypisu w mailu listy nie działają — popraw `PORTAL_PUBLIC_URL` i zrestartuj portal (runbook § 16).",
  // DESIGN-GAP: new sentence proposed by the plan audit-batch-2026-12 (owner accepts it in a [human] row).
  "newsletter-missing":
    "Wydanie wysłane w ciągu ostatnich 36 h ma potwierdzonych subskrybentów, ale lista nie została do nich wysłana (`newsletter_check=missing`) — uruchom `systemctl start ai-digest-newsletter.service` (runbook § 15).",
  // DESIGN-GAP: new sentence proposed by the plan audit-165-newsletter-demo-fixes (owner accepts it in a [human] row).
  "newsletter-partial":
    "Wysyłka listy dla wydania z ostatnich 36 h nie objęła wszystkich potwierdzonych subskrybentów (`newsletter_check=partial reason=left`) albo ma niepotwierdzone doręczenia (`reason=started`) — przy `left` uruchom `systemctl start ai-digest-newsletter.service` (wznowi od brakujących), przy `started` sprawdź linię `run: mode=newsletter detail started=` w `ssh ad-ops runs` (runbook § 15).",
  // DESIGN-GAP: new sentence proposed by the plan audit-165-newsletter-demo-fixes (owner accepts it in a [human] row).
  "demo-db":
    "Magazyn kontaktów demo (root/data/demo.db) jest nieczytelny albo ma wersję spoza obrazu (`run: mode=check demo_db=<słowo>`): wejścia demo i „Kontakty demo” nie działają — sprawdź `ssh ad-ops status` (`portal_demo_db=`) i runbook § 16.",
  // DESIGN-GAP: replaces the Friday sentence in the check mail (plan audit-batch-2026-12; the owner accepts it in a [human] row).
  "edition-orphaned":
    "Tydzień jest oznaczony jako wysłany, ale w root/data/editions.db nie ma jego wierszy (`by=week orphaned=`), np. po odtworzeniu kopii — sprawdź w skrzynce, czy wyszły oba wydania tego tygodnia (runbook § 7).",
};
/** The wrapper's fourteen-field daily line; the clauses below read it, never the journal tail (which may be cut). */
const PORTAL_ERRORS_LINE_RE = /^run: mode=daily portal_errors=[0-9]/;
const DOOR_FAILED_RE = / door_failed=([1-9][0-9]*)(?= |$)/;
/** Mismatches per 24 h that alarm; equal to `PORTAL_ORIGIN_MISMATCH_MAX` of the wrapper (a test keeps them equal). */
export const ORIGIN_MISMATCH_MAX = 3;
const ORIGIN_MISMATCH_RE = / origin_mismatch=([0-9]+)(?= |$)/;
// DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
const DOOR_FAILED_CLAUSE =
  "`door_failed=` powyżej 0: wypis z newslettera nie przeszedł (`newsletter_unsubscribe=failed|busy`) albo prośba testera mogła nie dotrzeć do skrzynki (`tester_request=failed|uncertain`; odwiedzający widział „Prośba wysłana”, adresu nie zapisujemy) albo link demo mógł nie dotrzeć (`demo_request=failed`; odwiedzający widział potwierdzenie) — sprawdź skrzynkę i `ssh ad-ops runs`. Jeśli po `newsletter_unsubscribe=busy via=one_click` jest późniejsza linia `newsletter_unsubscribe=ok via=one_click`, dostawca poczty ponowił wypis i nic nie zginęło.";
// DESIGN-GAP: new sentence proposed by the plan (owner accepts it in a [human] row).
const ORIGIN_MISMATCH_CLAUSE =
  "`origin_mismatch=` co najmniej 3: formularz zapisu, prośby testera lub demo odrzucił w ciągu doby co najmniej 3 żądania z adresu strony innego niż `PORTAL_PUBLIC_URL` (`reason=origin cause=mismatch`) — porównaj `PORTAL_PUBLIC_URL` w portal.env z adresem, którego używają odwiedzający (runbook § 16).";
/** Clauses D and O for the `portal-errors` token, from the LAST daily `portal_errors=` line (none for `unknown`, zero or a thirteen-field line). */
function portalErrorClauses(lines: string[]): string[] {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]!;
    if (!PORTAL_ERRORS_LINE_RE.test(l)) continue;
    return [DOOR_FAILED_RE.test(l) ? DOOR_FAILED_CLAUSE : "", Number(ORIGIN_MISMATCH_RE.exec(l)?.[1] ?? 0) >= ORIGIN_MISMATCH_MAX ? ORIGIN_MISMATCH_CLAUSE : ""].filter((c) => c !== "");
  }
  return [];
}
const ADVISORY_INTRO = "Codzienny run się wykonał i stempel last-daily-ok jest świeży; ten alarm jest doradczy.";

/** The check's own end line (`run: mode=check alert=<yes|no>[ reasons=<list>]`), the only source of „Powody:” in the check mail. */
export const CHECK_REASONS_LINE_RE = /^run: mode=check alert=(?:yes|no)(?: reasons=([a-z0-9-]{1,40}(?:,[a-z0-9-]{1,40})*))?$/;
/** Tokens of the LAST line matching `re` (empty when none). */
function lastTokens(lines: string[], re: RegExp): string[] {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = re.exec(lines[i]!);
    if (m) return m[1] ? m[1].split(",") : [];
  }
  return [];
}

function parseArgs(args: string[]): { unit: string; status: string } | undefined {
  if (args.length !== 4) return undefined;
  const map = new Map<string, string>();
  for (let i = 0; i < 4; i += 2) {
    const k = args[i]!;
    if ((k !== "--unit" && k !== "--status") || map.has(k)) return undefined;
    map.set(k, args[i + 1]!);
  }
  const unit = map.get("--unit");
  const status = map.get("--status");
  if (unit === undefined || status === undefined || !UNIT.test(unit) || !STATUS.test(status)) return undefined;
  return { unit, status };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Exit codes: 0 sent, 1 the send failed, 2 usage or configuration. Secret values never reach the mail or output. */
export async function runNotifyFailure(deps: RunNotifyFailureDeps, args: string[]): Promise<number> {
  const parsed = parseArgs(args);
  if (!parsed) {
    deps.err(USAGE);
    return 2;
  }
  const cfg = readMailConfig(deps.env);
  if (!cfg.ok) {
    deps.err(`notify-failure: mail configuration missing or invalid: ${cfg.problems.join(", ")}`);
    return 2;
  }
  const config = cfg.config;
  // One pass over every secret value, longest first: two separate passes could cut a token apart at a shorter mail
  // value inside it and leave the rest of the token readable.
  const values = [config.host, config.user, config.pass, config.from, config.to, ...SECRET_ENV.map((n) => deps.env[n])]
    .filter((v): v is string => v !== undefined && v !== "")
    .sort((a, b) => b.length - a.length);
  const re = new RegExp(values.map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gi");
  // Userinfo of any URL is hidden even when it is no configured value.
  const redact = (s: string): string => scrubUserinfo(s.replace(re, "***"));

  try {
    const raw = redact(await deps.readStdin()).replace(/\r\n/g, "\n").replace(/\n+$/, "");
    let lines = (raw === "" ? [] : raw.split("\n")).map((l) =>
      l.length > MAX_LINE_CHARS ? `${l.slice(0, MAX_LINE_CHARS)} … (obcięto ${l.length - MAX_LINE_CHARS} znaków)` : l,
    );
    const allLines = lines;
    const head: string[] = [];
    let cut = 0;
    if (lines.length > MAX_LINES) {
      const dropped = lines.slice(0, lines.length - MAX_LINES);
      head.push(...dropped.filter((l) => l.startsWith("run: ")).slice(0, HEAD_LINES));
      cut = dropped.length - head.length;
      lines = lines.slice(-MAX_LINES);
    }
    const journal =
      lines.length === 0
        ? "(brak wpisów w dzienniku)"
        : [...head, ...(cut > 0 ? [`(pominięto ${cut} wcześniejszych linii dziennika)`] : []), ...lines].join("\n");
    let intro = INTRO[parsed.unit] ?? `Jednostka ${parsed.unit} zakończyła się błędem.`;
    let subject =
      parsed.unit === "ai-digest-check.service"
        ? `AI Digest — alarm kontroli (exit ${parsed.status})`
        : `AI Digest — błąd: ${parsed.unit} (exit ${parsed.status})`;
    if (parsed.unit === "ai-digest-daily.service" && parsed.status === "2") {
      const tokens = lastTokens(allLines, DAILY_ALERT_LINE_RE);
      if (tokens.length > 0 && tokens.every((t) => (ADVISORY_REASONS as readonly string[]).includes(t))) {
        subject = `AI Digest — ostrzeżenie: ${tokens.join(", ")} (dzienny run wykonany)`;
        intro = [
          ADVISORY_INTRO,
          ...tokens.flatMap((t) => [ADVISORY_SENTENCE[t]!, ...(t === "portal-errors" ? portalErrorClauses(allLines) : [])]),
        ].join(" ");
      }
    } else if (parsed.unit === "ai-digest-check.service") {
      // „Powody:” accepted by the owner on 2026-11-25 (daily-guardian row 4.8); the INTRO text stays unchanged.
      const tokens = lastTokens(allLines, CHECK_REASONS_LINE_RE);
      if (tokens.length > 0) {
        intro = `${intro} Powody: ${tokens.join(", ")}.`;
        // audit-s09-fixes OB-415 and audit-batch-2026-12 OB-426: the sentence of each token that has one, in the map's order
        // (the check no longer quotes the Friday sentence for edition-orphaned: it speaks of a Tuesday send the check does not know).
        for (const [token, sentence] of Object.entries(CHECK_SENTENCE)) if (tokens.includes(token)) intro = `${intro} ${sentence}`;
      }
    } else if (parsed.unit === "ai-digest-friday.service" || parsed.unit === "ai-digest-tuesday.service") {
      const known = lastTokens(allLines, FRIDAY_REASONS_LINE_RE).filter((t) => t in FRIDAY_SENTENCE);
      if (known.length > 0) intro = [intro, ...known.map((t) => FRIDAY_SENTENCE[t]!)].join(" ");
    }
    subject = redact(subject);
    const text = `${intro}\n\n${journal}\n`;
    const html = `<p>${escapeHtml(intro)}</p>\n<pre>${escapeHtml(journal)}</pre>\n`;
    await deps.transport(config).sendMail({ from: config.from, to: config.to, subject, text, html });
  } catch (err) {
    deps.err(`notify-failure: failed unit=${parsed.unit} | ${describeError(err, redact)}`);
    return 1;
  }
  deps.out(`notify-failure: sent unit=${parsed.unit}`);
  return 0;
}
